import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import {
  calculateLineThickness,
  computeCommunicationLayout,
  findFirstEntityWithOpenedParent,
} from 'explorviz-frontend/src/utils/city-rendering/communication-layouter';
import { useRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';
import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { useMemo } from 'react';
import * as THREE from 'three';
import { CommunicationSettings } from 'explorviz-frontend/src/view-objects/3d/city/communication/communication-settings';
import { useForceDirectedControlPoints } from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/force-directed-bundling';
import {
  hapControlPoints,
  HAPNode,
} from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/hap-tree';
import { getCityHAPTree } from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/hap-tree-builder';

/** The path a communication is drawn along, in landscape coordinates. */
export type CommunicationRoute = {
  start: THREE.Vector3;
  end: THREE.Vector3;
  curve: THREE.Curve<THREE.Vector3>;
  /** Number of tube segments along the curve */
  segments: number;
  thickness: number;
  /** How far the curve rises above the straight line */
  height: number;
  /** Whether the route is shaped by edge bundling rather than a plain arc */
  isBundled: boolean;
};

/**
 * Where the communication runs: between the shown entities it connects, as an
 * arc or, with edge bundling, through the control points of the chosen algorithm.
 */
export function useCommunicationRoute(
  communication: AggregatedCommunication,
  layoutMap: Map<string, BoxLayout>,
  settings: CommunicationSettings
): CommunicationRoute | undefined {
  // Opening or closing Districts and Cities, by the user or by semantic zoom,
  // changes which entities are shown. Semantic zoom changes the closed
  // Districts often while zooming, mostly far from this communication, so the
  // route only follows the entities it ends at: otherwise its geometry would
  // be built anew on every change.
  const closedDistrictIds = useRenderedDistricts((districts) => districts.closedDistrictIds);
  const closedCityIds = useRenderedDistricts((districts) => districts.closedCityIds);
  const shownEntityIds = useMemo(
    () =>
      `${findFirstEntityWithOpenedParent(communication.sourceEntity.id)} ${findFirstEntityWithOpenedParent(communication.targetEntity.id)}`,
    [communication, closedDistrictIds, closedCityIds]
  );
  const endpoints = useMemo(() => {
    const layout = computeCommunicationLayout(communication, layoutMap);
    return layout && { start: layout.startPoint, end: layout.endPoint };
  }, [communication, layoutMap, shownEntityIds, closedCityIds]);

  const algorithm = settings.edgeBundlingAlgorithm;
  const hapNodes = useHAPNodes(communication, layoutMap, settings, algorithm === '3D-HAP');
  const forceDirectedPoints = useForceDirectedControlPoints(
    communication.id,
    endpoints?.start,
    endpoints?.end,
    algorithm === 'Force-directed'
  );

  const {
    thickness: thicknessSetting,
    curveHeight,
    curveHeightDependsOnDistance,
    beta,
    scatterRadius,
    streamline,
    leafPackagesOnly,
  } = settings;

  return useMemo(() => {
    if (!endpoints) return undefined;
    const { start, end } = endpoints;

    const thickness = calculateLineThickness(communication, thicknessSetting);
    const baseHeight = curveHeightDependsOnDistance ? Math.hypot(end.x - start.x, end.z - start.z) * 0.1 : 50;
    // Edges between higher levels of the hierarchy arc higher
    const levelFactor = hapNodes ? 1 + Math.max(hapNodes.origin.level, hapNodes.destination.level) * 0.3 : 1;
    const height = baseHeight * curveHeight * levelFactor;

    if (algorithm === 'None') {
      const middle = start.clone().lerp(end, 0.5);
      middle.y += height;
      const curve = new THREE.QuadraticBezierCurve3(start, middle, end);
      return { start, end, curve, segments: height === 0 ? 1 : 20, thickness, height, isBundled: false };
    }

    let controlPoints: THREE.Vector3[];
    if (hapNodes) {
      controlPoints = hapControlPoints(start, end, hapNodes.origin, hapNodes.destination, {
        beta,
        scatterRadius,
        streamline,
        leafPackagesOnly,
      });
    } else if (forceDirectedPoints.length > 0) {
      controlPoints = forceDirectedPoints;
    } else {
      // Not bundled (yet): a single arc
      const middle = start.clone().lerp(end, 0.5);
      middle.y += start.distanceTo(end) * 0.15;
      controlPoints = [middle];
    }

    const raised = controlPoints.map((point) => point.clone().setY(point.y + height));
    const curve = new THREE.CatmullRomCurve3([start, ...raised, end]);
    return { start, end, curve, segments: 20, thickness, height, isBundled: true };
  }, [
    endpoints,
    communication,
    algorithm,
    hapNodes,
    forceDirectedPoints,
    thicknessSetting,
    curveHeight,
    curveHeightDependsOnDistance,
    beta,
    scatterRadius,
    streamline,
    leafPackagesOnly,
  ]);
}

/**
 * The HAPs of the communication's source and target with 3D-HAP bundling.
 * Communication between Cities has none: each City has its own HAP tree.
 */
function useHAPNodes(
  communication: AggregatedCommunication,
  layoutMap: Map<string, BoxLayout>,
  settings: CommunicationSettings,
  enabled: boolean
): { origin: HAPNode; destination: HAPNode } | undefined {
  const { isCircleLayout, leafPackagesOnly, classElevation, packageElevation, applicationElevation } = settings;
  const { useRelativeElevation } = settings;

  return useMemo(() => {
    if (!enabled) return undefined;

    const { getCityForModel } = useModelStore.getState();
    const city = getCityForModel(communication.sourceEntity.id);
    if (!city || getCityForModel(communication.targetEntity.id)?.id !== city.id) return undefined;

    const tree = getCityHAPTree(city, layoutMap, {
      isCircleLayout,
      leafPackagesOnly,
      classElevation,
      packageElevation,
      applicationElevation,
      useRelativeElevation,
    });
    const origin = tree.getNode(communication.sourceEntity.id);
    const destination = tree.getNode(communication.targetEntity.id);
    return origin && destination ? { origin, destination } : undefined;
  }, [
    enabled,
    communication,
    layoutMap,
    isCircleLayout,
    leafPackagesOnly,
    classElevation,
    packageElevation,
    applicationElevation,
    useRelativeElevation,
  ]);
}
