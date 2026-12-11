import { useFrame, useThree } from '@react-three/fiber';
import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';
import { getDistricts } from 'explorviz-frontend/src/collaboration/districts';
import { getHighlightedEntityIds } from 'explorviz-frontend/src/collaboration/highlights';
import { collectAncestorDistrictIds, computeCollapsedDistricts } from 'explorviz-frontend/src/semantic-zoom/collapse';
import { screenSizeOf } from 'explorviz-frontend/src/semantic-zoom/screen-size';
import {
  emitSemanticZoomTick,
  resetSemanticZoom,
  setCollapsedDistricts,
  setScreenSizes,
  useSemanticZoomStore,
} from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-store';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { getWorldPositionsForEntities } from 'explorviz-frontend/src/utils/city-rendering/world-positions';
import { useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';

/**
 * The world footprints of all Cities, Districts and Buildings, packed for a
 * fast pass every tick: [centerX, centerY, centerZ, halfWidth, halfDepth, size].
 * The landscape rotation settings are not taken into account (as in
 * world-positions); they are meant for VR setups.
 */
type Footprints = { ids: string[]; data: Float32Array };
const STRIDE = 6;

function computeFootprints(landscapeScale: number): Footprints {
  const { cities, districts, buildings } = useModelStore.getState();
  const layouts = useLayoutStore.getState();
  const entityIds = [...Object.keys(cities), ...Object.keys(districts), ...Object.keys(buildings)];
  const { positions, validEntityIds } = getWorldPositionsForEntities(entityIds);
  const data = new Float32Array(validEntityIds.length * STRIDE);
  validEntityIds.forEach((id, i) => {
    const layout = layouts.getLayout(id);
    const width = (layout?.width ?? 0) * landscapeScale;
    const depth = (layout?.depth ?? 0) * landscapeScale;
    data[i * STRIDE] = positions[i * 3];
    data[i * STRIDE + 1] = positions[i * 3 + 1];
    data[i * STRIDE + 2] = positions[i * 3 + 2];
    data[i * STRIDE + 3] = width / 2;
    data[i * STRIDE + 4] = depth / 2;
    // The side of a square of the same area: long and thin is not "large".
    data[i * STRIDE + 5] = Math.sqrt(width * depth);
  });
  return { ids: validEntityIds, data };
}

function getParentDistrictId(entityId: string): string | undefined {
  const { buildings, districts } = useModelStore.getState();
  return buildings[entityId]?.parentDistrictId ?? districts[entityId]?.parentDistrictId;
}

/**
 * The entities that must stay visible: highlighted ones, and for a highlighted
 * communication the two entities it connects (a communication has no parent
 * District, but collapsing an ancestor of its ends would merge it away).
 */
function expandPinnedEntityIds(highlightedIds: Iterable<string>): string[] {
  const { getCommunication } = useModelStore.getState();
  const pinned: string[] = [];
  for (const id of highlightedIds) {
    const communication = getCommunication(id);
    if (communication instanceof AggregatedCommunication) {
      pinned.push(communication.sourceEntity.id, communication.targetEntity.id);
    } else {
      pinned.push(id);
    }
  }
  return pinned;
}

/**
 * Drives semantic zoom while it is on: a few times a second it works out how
 * large every City, District and Building is on screen, collapses the
 * Districts that are too small (see collapse.ts) and then lets the labels and
 * everything else that listens to the tick decide for themselves.
 */
export default function SemanticZoomDriver() {
  const { updateFrequency, hysteresis, collapseSmallDistricts, collapseSize, landscapeScale } = useUserSettingsStore(
    useShallow((state) => ({
      updateFrequency: state.visualizationSettings.semanticZoomUpdateFrequency.value,
      hysteresis: state.visualizationSettings.semanticZoomHysteresis.value,
      collapseSmallDistricts: state.visualizationSettings.collapseSmallDistricts.value,
      collapseSize: state.visualizationSettings.districtCollapseScreenSize.value,
      landscapeScale: state.visualizationSettings.landscapeScalar.value,
    }))
  );
  // Everything computeFootprints reads, so the footprints follow every change.
  const { positionX, positionY, positionZ, openedDistrictHeight } = useUserSettingsStore(
    useShallow((state) => ({
      positionX: state.visualizationSettings.landscapePositionX.value,
      positionY: state.visualizationSettings.landscapePositionY.value,
      positionZ: state.visualizationSettings.landscapePositionZ.value,
      openedDistrictHeight: state.visualizationSettings.openedDistrictHeight.value,
    }))
  );
  const layouts = useLayoutStore(
    useShallow((state) => ({
      landscape: state.landscapeLayout,
      cities: state.cityLayouts,
      districts: state.districtLayouts,
      buildings: state.buildingLayouts,
    }))
  );
  const models = useModelStore(
    useShallow((state) => ({ cities: state.cities, districts: state.districts, buildings: state.buildings }))
  );

  const footprints = useMemo(() => {
    return computeFootprints(landscapeScale);
  }, [landscapeScale, positionX, positionY, positionZ, openedDistrictHeight, layouts, models]);

  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const lastTick = useRef(-Infinity);
  const forceTick = useRef(true);

  // Anything that changes the answer without moving the camera.
  useEffect(() => {
    forceTick.current = true;
  }, [footprints, hysteresis, collapseSmallDistricts, collapseSize, size]);

  useEffect(() => () => resetSemanticZoom(), []);

  useFrame(() => {
    const now = performance.now();
    const interval = 1000 / Math.max(updateFrequency, 0.1);
    if (!forceTick.current && now - lastTick.current < interval) return;
    const delta = Number.isFinite(lastTick.current) ? (now - lastTick.current) / 1000 : 0;
    lastTick.current = now;
    forceTick.current = false;

    const viewport = { width: size.width, height: size.height };
    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    const { ids, data } = footprints;
    const sizes = new Map<string, number>();
    for (let i = 0; i < ids.length; i++) {
      const o = i * STRIDE;
      // Distance to the closest point of the footprint, so a large District
      // the camera hovers over counts as near.
      const dx = Math.max(Math.abs(camX - data[o]) - data[o + 3], 0);
      const dz = Math.max(Math.abs(camZ - data[o + 2]) - data[o + 4], 0);
      const dy = camY - data[o + 1];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      sizes.set(ids[i], screenSizeOf(data[o + 5], distance, camera, viewport));
    }
    setScreenSizes(sizes);

    if (collapseSmallDistricts) {
      const { cities, districts } = useModelStore.getState();
      const shown = getDistricts();
      const pinned = expandPinnedEntityIds(getHighlightedEntityIds());
      const immersive = useImmersiveViewStore.getState().immersiveLabelBuildingId;
      if (immersive) pinned.push(immersive);

      const rootDistrictIds = Object.values(cities)
        .filter((city) => !shown.closedCityIds.has(city.id))
        .flatMap((city) => city.districtIds);
      const { collapsed, hidden } = computeCollapsedDistricts({
        rootDistrictIds,
        getDistrict: (id) => districts[id],
        screenSize: (id) => sizes.get(id),
        previous: useSemanticZoomStore.getState().collapsedDistrictIds,
        collapseSize,
        hysteresis,
        userClosed: shown.closedDistrictIds,
        keepExpanded: collectAncestorDistrictIds(pinned, getParentDistrictId),
      });
      setCollapsedDistricts(collapsed, hidden);
    } else {
      setCollapsedDistricts(new Set(), new Set());
    }

    emitSemanticZoomTick({ camera, viewport, landscapeScale, delta });
  });

  return null;
}
