import { Building } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';

/*
 * Which buildings of a city can show a label at all.
 *
 * A label decides for itself whether it is shown, which takes several store
 * subscriptions. A large landscape has close to 100,000 buildings and shows
 * the labels of a few hundred, so a city only mounts the labels worked out
 * here: every building whose label may be shown, and as few others as that
 * takes without asking each building.
 */

/** Stands in as the cluster of buildings that have none (yet). */
const UNCLUSTERED = -1;

/** The buildings of one cluster, with the largest distance at which one of their labels is still shown. */
export type ClusterLabelGroup = { buildingIds: string[]; maxThreshold: number };

/** Up to which distance of its cluster to the camera the label of a building is shown: larger buildings from further away. */
export function getBuildingLabelDistanceThreshold(layout: BoxLayout | undefined, labelDistanceThreshold: number) {
  return labelDistanceThreshold * (1.0 + (layout?.area ?? 0) / 10000.0);
}

export function groupBuildingsByCluster(
  buildingIds: readonly string[],
  entityIdToCluster: ReadonlyMap<string, number>,
  buildingLayouts: ReadonlyMap<string, BoxLayout>,
  labelDistanceThreshold: number
): Map<number, ClusterLabelGroup> {
  const groups = new Map<number, ClusterLabelGroup>();
  for (const buildingId of buildingIds) {
    const clusterId = entityIdToCluster.get(buildingId) ?? UNCLUSTERED;
    let group = groups.get(clusterId);
    if (!group) {
      group = { buildingIds: [], maxThreshold: -Infinity };
      groups.set(clusterId, group);
    }
    group.buildingIds.push(buildingId);
    const threshold = getBuildingLabelDistanceThreshold(buildingLayouts.get(buildingId), labelDistanceThreshold);
    if (threshold > group.maxThreshold) group.maxThreshold = threshold;
  }
  return groups;
}

/**
 * The clusters near enough to the camera for one of their labels to be shown,
 * as one string, so it can be compared by value. A cluster whose distance is
 * unknown counts as near if `fallback`.
 */
export function getNearClusterKey(
  groups: ReadonlyMap<number, ClusterLabelGroup>,
  centroidDistances: ReadonlyMap<number, number>,
  fallback: boolean
): string {
  let key = '';
  groups.forEach((group, clusterId) => {
    const distance = centroidDistances.get(clusterId);
    if (distance !== undefined ? distance <= group.maxThreshold : fallback) {
      key += key === '' ? clusterId : ',' + clusterId;
    }
  });
  return key;
}

export function getBuildingIdsOfClusters(groups: ReadonlyMap<number, ClusterLabelGroup>, nearClusterKey: string) {
  const buildingIds = new Set<string>();
  if (nearClusterKey === '') return buildingIds;
  for (const clusterId of nearClusterKey.split(',')) {
    groups.get(Number(clusterId))?.buildingIds.forEach((buildingId) => buildingIds.add(buildingId));
  }
  return buildingIds;
}

/** The buildings directly inside each district, or directly inside their city. */
export function groupBuildingsByParent(buildingIds: readonly string[], buildings: Record<string, Building>) {
  const byParent = new Map<string, string[]>();
  for (const buildingId of buildingIds) {
    const building = buildings[buildingId];
    const parentId = building?.parentDistrictId || building?.parentCityId;
    if (!parentId) continue;
    const siblings = byParent.get(parentId);
    if (siblings) siblings.push(buildingId);
    else byParent.set(parentId, [buildingId]);
  }
  return byParent;
}

/**
 * The buildings whose label is shown because of the given hovered or
 * highlighted entities: such a building itself, and the buildings directly
 * inside such a district or city. May contain ids that are no buildings.
 */
export function getBuildingIdsLabelledBy(
  entityIds: Iterable<string | null | undefined>,
  buildingsByParent: ReadonlyMap<string, readonly string[]>
) {
  const buildingIds = new Set<string>();
  for (const entityId of entityIds) {
    if (!entityId) continue;
    buildingIds.add(entityId);
    buildingsByParent.get(entityId)?.forEach((buildingId) => buildingIds.add(buildingId));
  }
  return buildingIds;
}
