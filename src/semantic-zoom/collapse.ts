/*
 * Which Districts semantic zoom shows as collapsed: those that are smaller on
 * screen than the collapse size, walking the District tree from the Cities
 * down, so a District is only looked at while its parent is expanded. This is
 * the level of detail of a map: the country before its cities, a city before
 * its streets.
 */

export type DistrictNode = { id: string; districtIds: readonly string[] };

export type CollapseInput = {
  /** The top-level Districts of every City. */
  rootDistrictIds: Iterable<string>;
  getDistrict: (id: string) => DistrictNode | undefined;
  /** On-screen size in pixels; undefined while a District has no layout (never collapsed). */
  screenSize: (id: string) => number | undefined;
  /** The result of the previous run, for hysteresis. */
  previous: ReadonlySet<string>;
  /** A District narrower than this is collapsed. */
  collapseSize: number;
  /**
   * 0..1: an expanded District is only collapsed once it is smaller than
   * `collapseSize * (1 - hysteresis)`; a collapsed one expands at `collapseSize`.
   */
  hysteresis: number;
  /** Closed by the user (or the Room): left alone, with everything in it. */
  userClosed: ReadonlySet<string>;
  /** Never collapsed, e.g. the ancestors of highlighted entities. */
  keepExpanded: ReadonlySet<string>;
};

export type CollapseResult = {
  /** Every collapsed District: the outermost ones and everything in them. */
  collapsed: Set<string>;
  /** The collapsed Districts inside another collapsed District. */
  hidden: Set<string>;
};

export function computeCollapsedDistricts(input: CollapseInput): CollapseResult {
  const collapsed = new Set<string>();
  const hidden = new Set<string>();
  const expandAt = input.collapseSize;
  const collapseBelow = input.collapseSize * (1 - Math.min(Math.max(input.hysteresis, 0), 1));

  const collapseSubtree = (id: string, isOutermost: boolean) => {
    if (input.userClosed.has(id)) return;
    collapsed.add(id);
    if (!isOutermost) hidden.add(id);
    input.getDistrict(id)?.districtIds.forEach((childId) => collapseSubtree(childId, false));
  };

  const visit = (id: string) => {
    if (input.userClosed.has(id)) return;
    const district = input.getDistrict(id);
    if (!district) return;
    const size = input.screenSize(id);
    const threshold = input.previous.has(id) ? expandAt : collapseBelow;
    if (size !== undefined && size < threshold && !input.keepExpanded.has(id)) {
      collapseSubtree(id, true);
    } else {
      district.districtIds.forEach(visit);
    }
  };

  for (const id of input.rootDistrictIds) visit(id);
  return { collapsed, hidden };
}

/** The ancestors of the given entities, which must stay expanded so the entities can be seen. */
export function collectAncestorDistrictIds(
  entityIds: Iterable<string>,
  getParentDistrictId: (entityId: string) => string | undefined
): Set<string> {
  const ancestors = new Set<string>();
  for (const entityId of entityIds) {
    let parentId = getParentDistrictId(entityId);
    while (parentId && !ancestors.has(parentId)) {
      ancestors.add(parentId);
      parentId = getParentDistrictId(parentId);
    }
  }
  return ancestors;
}

export function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}
