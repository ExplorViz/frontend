import type * as THREE from 'three';
import { create } from 'zustand';
import { sameSet } from 'explorviz-frontend/src/semantic-zoom/collapse';
import type { Viewport } from 'explorviz-frontend/src/semantic-zoom/screen-size';

/*
 * The state of semantic zoom: what the camera currently sees in how much
 * detail. It is the person's own view, like the camera itself, and never part
 * of the Room's state (see docs/adr/0007-semantic-zoom-is-a-view.md): two
 * Participants looking from different distances see different detail.
 *
 * Only what changes rarely is reactive (the collapsed Districts). The sizes on
 * screen change with every camera movement, so they are read on demand and
 * announced by a tick (see `onSemanticZoomTick`).
 */

const EMPTY = new Set<string>();

type SemanticZoomState = {
  /** Every District collapsed by zoom: the outermost ones and everything in them. */
  collapsedDistrictIds: Set<string>;
  /** The collapsed Districts inside another collapsed District. */
  hiddenDistrictIds: Set<string>;
};

export const useSemanticZoomStore = create<SemanticZoomState>()(() => ({
  collapsedDistrictIds: EMPTY,
  hiddenDistrictIds: EMPTY,
}));

/** Replaces the collapsed Districts, keeping the sets (and so re-renders) when nothing changed. */
export function setCollapsedDistricts(collapsed: Set<string>, hidden: Set<string>) {
  const state = useSemanticZoomStore.getState();
  const next: Partial<SemanticZoomState> = {};
  if (!sameSet(state.collapsedDistrictIds, collapsed)) next.collapsedDistrictIds = collapsed.size ? collapsed : EMPTY;
  if (!sameSet(state.hiddenDistrictIds, hidden)) next.hiddenDistrictIds = hidden.size ? hidden : EMPTY;
  if (Object.keys(next).length) useSemanticZoomStore.setState(next);
}

export function resetSemanticZoom() {
  setCollapsedDistricts(EMPTY, EMPTY);
  screenSizes = new Map();
  lastFrame = undefined;
}

// ---------------------------------------------------------------------------
// Sizes on screen, refreshed by the SemanticZoomDriver
// ---------------------------------------------------------------------------

let screenSizes = new Map<string, number>();

/**
 * How wide the footprint of a City, District or Building is on screen, in
 * CSS pixels, as of the last tick; undefined while semantic zoom is off or
 * the entity has no layout.
 */
export function getScreenSize(entityId: string): number | undefined {
  return screenSizes.get(entityId);
}

/** For the driver only. */
export function setScreenSizes(sizes: Map<string, number>) {
  screenSizes = sizes;
}

// ---------------------------------------------------------------------------
// Tick
// ---------------------------------------------------------------------------

/** What a tick hands its listeners to work out their own on-screen decisions. */
export type SemanticZoomFrame = {
  camera: THREE.Camera;
  viewport: Viewport;
  /** World units per layout unit (the landscape scale). */
  landscapeScale: number;
  /** Seconds since the previous tick. */
  delta: number;
};

type TickListener = (frame: SemanticZoomFrame) => void;
const tickListeners = new Set<TickListener>();
let lastFrame: SemanticZoomFrame | undefined;

/**
 * Calls `listener` after every tick of semantic zoom (a few times a second
 * while it is on), once the sizes on screen and the collapsed Districts are
 * up to date. Returns the unsubscribe function.
 */
export function onSemanticZoomTick(listener: TickListener): () => void {
  tickListeners.add(listener);
  return () => tickListeners.delete(listener);
}

/** The frame of the last tick; undefined before the first one or while semantic zoom is off. */
export function getLastSemanticZoomFrame(): SemanticZoomFrame | undefined {
  return lastFrame;
}

/** For the driver only. */
export function emitSemanticZoomTick(frame: SemanticZoomFrame) {
  lastFrame = frame;
  tickListeners.forEach((listener) => listener(frame));
}
