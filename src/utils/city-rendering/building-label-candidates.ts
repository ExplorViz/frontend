import { Building } from 'explorviz-frontend/src/schemes/flat-landscape';

/*
 * Which Buildings of a City show a label because something is hovered or
 * highlighted.
 *
 * A label decides for itself whether it is shown, which takes several store
 * subscriptions. A large landscape has close to 100,000 Buildings and shows
 * the labels of a few hundred, so a City only mounts the labels that may be
 * shown (see CodeBuildingLabels); these are some of them.
 */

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
