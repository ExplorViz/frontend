import { useCallback, useEffect, useId, useSyncExternalStore } from 'react';
import type * as THREE from 'three';
import { getDistricts } from 'explorviz-frontend/src/collaboration/districts';
import { getHighlightedEntityIds } from 'explorviz-frontend/src/collaboration/highlights';
import { computeLabelBox, type GeometryContext } from 'explorviz-frontend/src/semantic-zoom/label-geometry';
import type { LabelKind } from 'explorviz-frontend/src/semantic-zoom/label-placement';
import {
  decideLabelVisibility,
  EMPTY_LABEL_VISIBILITY,
  type LabelEntry,
  type LabelVisibilityState,
} from 'explorviz-frontend/src/semantic-zoom/label-visibility';
import { getRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';
import {
  getScreenSize,
  onSemanticZoomTick,
  useSemanticZoomStore,
  type SemanticZoomFrame,
} from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-store';
import {
  minimizesClosedCities,
  minimizesClosedDistricts,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { getLandscapeCenterPosition } from 'explorviz-frontend/src/utils/city-rendering/world-positions';

/*
 * The labels of semantic zoom, decided outside of React.
 *
 * A large landscape has tens of thousands of Buildings and the answer changes
 * with every camera movement, so the decision is made here once per tick for
 * all labels at once (see label-visibility.ts), and React only hears of it
 * where an answer changed: a label listens to its own id, a City to the set of
 * its labels to mount. Hidden labels stay mounted (in that set) as long as they
 * take to fade out.
 *
 * The labels to consider are registered by the components that know which
 * entities are drawn at all (see useLabelSource): one registration per City
 * and kind, not one per label.
 */

type Source = { kind: LabelKind; ids: readonly string[] };

const sources = new Map<string, Source>();
let sourcesVersion = 0;

let state: LabelVisibilityState = EMPTY_LABEL_VISIBILITY;
/** Hidden labels that are still fading out, with the time they were hidden at. */
const fading = new Map<string, number>();

const idListeners = new Map<string, Set<() => void>>();
const sourceListeners = new Map<string, Set<() => void>>();
/** Per source, the labels to mount: shown or fading out. Replaced, never changed, when it changes. */
const mountedBySource = new Map<string, ReadonlySet<string>>();
const EMPTY_SET: ReadonlySet<string> = new Set();

/**
 * Registers the labels of one kind that may be shown, as one source. Returns
 * the unregister function. Re-registering a key replaces its ids.
 */
export function setLabelSource(key: string, kind: LabelKind, ids: readonly string[]): () => void {
  sources.set(key, { kind, ids });
  sourcesVersion++;
  return () => {
    if (sources.get(key)?.ids !== ids) return;
    sources.delete(key);
    sourcesVersion++;
  };
}

/** Whether semantic zoom currently shows the label (always false while it has not ticked). */
export function isLabelVisible(id: string): boolean {
  return state.visible.has(id);
}

/** The labels of a source to mount (shown or fading out). */
export function getMountedLabelIds(sourceKey: string): ReadonlySet<string> {
  return mountedBySource.get(sourceKey) ?? EMPTY_SET;
}

/** Forgets every decision, e.g. when semantic zoom is switched on again. */
export function resetLabelVisibility() {
  const changed = [...state.visible, ...fading.keys()];
  state = EMPTY_LABEL_VISIBILITY;
  fading.clear();
  const changedSources = [...mountedBySource.keys()];
  mountedBySource.clear();
  lastInputs = [];
  changed.forEach((id) => idListeners.get(id)?.forEach((listener) => listener()));
  changedSources.forEach((key) => sourceListeners.get(key)?.forEach((listener) => listener()));
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

function addListener(map: Map<string, Set<() => void>>, key: string, listener: () => void) {
  let listeners = map.get(key);
  if (!listeners) {
    listeners = new Set();
    map.set(key, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) map.delete(key);
  };
}

const noSubscription = () => () => {};

/** Whether semantic zoom shows the label; re-renders only when that answer changes. False while not `enabled`. */
export function useLabelVisible(id: string, enabled: boolean): boolean {
  const subscribe = useCallback((notify: () => void) => addListener(idListeners, id, notify), [id]);
  return useSyncExternalStore(enabled ? subscribe : noSubscription, () => enabled && state.visible.has(id));
}

/**
 * Registers `ids` as labels of `kind` while `enabled` and returns the ones to
 * mount, which change only when one of them comes or goes.
 */
export function useLabelSource(kind: LabelKind, ids: readonly string[], enabled: boolean): ReadonlySet<string> {
  const key = useId();
  useEffect(() => (enabled ? setLabelSource(key, kind, ids) : undefined), [key, kind, ids, enabled]);
  const subscribe = useCallback((notify: () => void) => addListener(sourceListeners, key, notify), [key]);
  return useSyncExternalStore(enabled ? subscribe : noSubscription, () =>
    enabled ? getMountedLabelIds(key) : EMPTY_SET
  );
}

// ---------------------------------------------------------------------------
// Tick
// ---------------------------------------------------------------------------

type Cache = { deps: unknown[]; entries: LabelEntry[] };
let buildingCache: Cache = { deps: [], entries: [] };
let areaCache: Cache = { deps: [], entries: [] };
let combined: { building: Cache; area: Cache; entries: LabelEntry[] } | undefined;
let lastInputs: unknown[] = [];
const lastCamera = new Float64Array(32);

function sameDeps(a: unknown[], b: unknown[]) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/** The label boxes of the registered sources of the given kinds, recomputed only when what they depend on changes. */
function getEntries(
  cache: Cache,
  kinds: LabelKind[],
  deps: unknown[],
  context: () => GeometryContext | undefined
): Cache {
  if (sameDeps(cache.deps, deps)) return cache;
  const geometry = context();
  const entries: LabelEntry[] = [];
  if (!geometry) return { deps, entries };
  sources.forEach((source) => {
    if (!kinds.includes(source.kind)) return;
    for (const id of source.ids) {
      const box = computeLabelBox(source.kind, id, geometry);
      if (box) entries.push({ id, box });
    }
  });
  return { deps, entries };
}

/** The boxes of all labels; copied together only when one of the kinds changed, not every tick. */
function getAllEntries(): LabelEntry[] {
  if (combined?.building !== buildingCache || combined.area !== areaCache) {
    combined = {
      building: buildingCache,
      area: areaCache,
      entries: areaCache.entries.length ? [...areaCache.entries, ...buildingCache.entries] : buildingCache.entries,
    };
  }
  return combined.entries;
}

/** Whether the camera moved since the last call (and remembers where it is now). */
function cameraMoved(camera: THREE.Camera): boolean {
  const world = camera.matrixWorld.elements;
  const projection = camera.projectionMatrix.elements;
  let moved = false;
  for (let i = 0; i < 16; i++) {
    if (lastCamera[i] !== world[i] || lastCamera[16 + i] !== projection[i]) moved = true;
    lastCamera[i] = world[i];
    lastCamera[16 + i] = projection[i];
  }
  return moved;
}

/** Runs one decision for the given frame; called by every tick of semantic zoom. */
export function updateLabelVisibility(frame: SemanticZoomFrame, now = performance.now()) {
  // The first tick after semantic zoom was switched on starts afresh.
  if (frame.delta === 0) resetLabelVisibility();

  const settings = useUserSettingsStore.getState().visualizationSettings;
  const layouts = useLayoutStore.getState();
  const models = useModelStore.getState();
  const rendered = getRenderedDistricts();
  const shown = getDistricts();
  const zoomCollapsed = useSemanticZoomStore.getState().collapsedDistrictIds;
  const filtering = useEntityFilteringStore.getState();
  const minimizeDistricts = minimizesClosedDistricts(filtering);
  const minimizeCities = minimizesClosedCities(filtering);
  const hovered = useVisualizationStore.getState().hoveredEntityId;
  const highlighted = getHighlightedEntityIds();
  const immersive = useImmersiveViewStore.getState().immersiveLabelBuildingId;

  // Semantic zoom ticks from the first frame on, the layout arrives later:
  // until then there is nothing to put a label on.
  const laidOut = !!layouts.landscapeLayout;
  const context = (): GeometryContext | undefined => {
    if (!laidOut) return undefined;
    const origin = getLandscapeCenterPosition();
    return {
      landscapeScale: frame.landscapeScale,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      getLayout: (id) => layouts.fullLayoutMap.get(id),
      cities: models.cities,
      districts: models.districts,
      buildings: models.buildings,
      closedDistrictIds: rendered.closedDistrictIds,
      closedCityIds: shown.closedCityIds,
      zoomCollapsedDistrictIds: zoomCollapsed,
      showCollapsedDistrictSummary: settings.showCollapsedDistrictSummary.value,
      minimizesClosedDistricts: minimizeDistricts,
      minimizesClosedCities: minimizeCities,
      settings: {
        buildingLabelFontSize: settings.buildingLabelFontSize.value,
        buildingLabelLength: settings.buildingLabelLength.value,
        buildingMargin: settings.buildingMargin.value,
        buildingLabelOrientation: settings.buildingLabelOrientation.value,
        labelOffset: settings.labelOffset.value,
        districtLabelMargin: settings.districtLabelMargin.value,
        districtLabelPlacement: settings.districtLabelPlacement.value,
        districtPadding: settings.districtPadding.value,
        openedDistrictHeight: settings.openedDistrictHeight.value,
        closedDistrictHeight: settings.closedDistrictHeight.value,
        cityLabelMargin: settings.cityLabelMargin.value,
      },
    };
  };
  // Building labels do not depend on which Districts are closed, so collapsing
  // by zoom (which changes that all the time) does not work them all out again.
  const baseDeps = [sourcesVersion, settings, layouts.fullLayoutMap, laidOut, frame.landscapeScale];
  buildingCache = getEntries(buildingCache, ['building'], [...baseDeps, models.buildings], context);
  areaCache = getEntries(
    areaCache,
    ['district', 'city'],
    [
      ...baseDeps,
      models.cities,
      models.districts,
      rendered.closedDistrictIds,
      shown.closedCityIds,
      zoomCollapsed,
      minimizeDistricts,
      minimizeCities,
    ],
    context
  );

  const fadeDuration = settings.labelFadeDuration.value;
  // Nothing to do while neither the camera nor anything the decision reads changed.
  const inputs = [
    buildingCache,
    areaCache,
    rendered.hiddenDistrictIds,
    hovered,
    highlighted,
    immersive,
    frame.viewport.width,
    frame.viewport.height,
  ];
  const moved = cameraMoved(frame.camera);
  if (!moved && fading.size === 0 && sameDeps(inputs, lastInputs)) return;
  lastInputs = inputs;

  const isPinnedId = (id: string | undefined) => !!id && (id === hovered || highlighted.has(id));
  const next = decideLabelVisibility({
    entries: getAllEntries(),
    camera: frame.camera,
    viewport: frame.viewport,
    minLabelScreenSize: settings.minLabelScreenSize.value,
    hysteresis: settings.semanticZoomHysteresis.value,
    declutter: settings.declutterLabels.value,
    showAllBuildingLabels: settings.showAllBuildingLabels.value,
    isPinned: (id, box) =>
      isPinnedId(id) || (box.kind === 'building' && (id === immersive || isPinnedId(box.parentId))),
    isHidden: (id, box) => {
      if (box.kind === 'city') return false;
      if (shown.closedCityIds.has(box.cityId)) return true;
      if (box.kind === 'district') return rendered.hiddenDistrictIds.has(id);
      const parent = box.parentDistrictId;
      return !!parent && (rendered.closedDistrictIds.has(parent) || rendered.hiddenDistrictIds.has(parent));
    },
    screenSize: getScreenSize,
    previous: state,
  });

  applyVisibility(next, fadeDuration, now);
}

/** Takes over a decision and tells the labels and sources whose answer changed. */
function applyVisibility(next: LabelVisibilityState, fadeDuration: number, now: number) {
  const previous = state;
  state = next;

  const changedIds: string[] = [];
  const mountChanges = new Map<string, { add: string[]; remove: string[] }>();
  const sourceOf = getSourceOfId();
  const changeMount = (id: string, mounted: boolean) => {
    const key = sourceOf.get(id);
    if (key === undefined) return;
    let change = mountChanges.get(key);
    if (!change) {
      change = { add: [], remove: [] };
      mountChanges.set(key, change);
    }
    (mounted ? change.add : change.remove).push(id);
  };

  next.visible.forEach((id) => {
    if (previous.visible.has(id)) return;
    changedIds.push(id);
    if (!fading.delete(id)) changeMount(id, true);
  });
  previous.visible.forEach((id) => {
    if (next.visible.has(id)) return;
    changedIds.push(id);
    if (fadeDuration > 0) fading.set(id, now);
    else changeMount(id, false);
  });
  // A faded out label can go; a little later than its fade so it surely finished.
  fading.forEach((hiddenAt, id) => {
    if (now - hiddenAt <= fadeDuration * 1000) return;
    fading.delete(id);
    changeMount(id, false);
  });

  mountChanges.forEach((change, key) => {
    const mounted = new Set(mountedBySource.get(key));
    change.add.forEach((id) => mounted.add(id));
    change.remove.forEach((id) => mounted.delete(id));
    mountedBySource.set(key, mounted);
  });

  changedIds.forEach((id) => idListeners.get(id)?.forEach((listener) => listener()));
  mountChanges.forEach((_, key) => sourceListeners.get(key)?.forEach((listener) => listener()));
}

let sourceOfIdCache: { version: number; map: Map<string, string> } = { version: -1, map: new Map() };

function getSourceOfId(): Map<string, string> {
  if (sourceOfIdCache.version === sourcesVersion) return sourceOfIdCache.map;
  const map = new Map<string, string>();
  sources.forEach((source, key) => source.ids.forEach((id) => map.set(id, key)));
  // Sources that went away keep nothing mounted.
  mountedBySource.forEach((_, key) => {
    if (!sources.has(key)) mountedBySource.delete(key);
  });
  sourceOfIdCache = { version: sourcesVersion, map };
  return map;
}

onSemanticZoomTick((frame) => updateLabelVisibility(frame));
