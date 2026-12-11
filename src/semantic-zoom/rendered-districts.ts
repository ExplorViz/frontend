import { useMemo } from 'react';
import { getDistricts, useDistricts, type DistrictState } from 'explorviz-frontend/src/collaboration/districts';
import { useSemanticZoomStore } from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-store';

/*
 * The Districts as the 3D view shows them: the shown Districts (the person's
 * or the Room's, see collaboration/districts) plus those that semantic zoom
 * collapses for this camera.
 *
 * Use these for drawing (district boxes, building visibility, labels,
 * communication routes and aggregation). Keep using `useDistricts` /
 * `getDistricts` for anything that is about the exploration state itself:
 * context menus, toggling, snapshots, the Room, and the layout (collapsing
 * by zoom must never move anything, so "minimize closed districts" ignores it).
 */

const unionCache = new WeakMap<Set<string>, WeakMap<Set<string>, Set<string>>>();

/** `a ∪ b`, the same Set for the same two Sets so selectors and memos stay stable. */
function union(a: Set<string>, b: Set<string>): Set<string> {
  if (b.size === 0) return a;
  if (a.size === 0) return b;
  let byB = unionCache.get(a);
  if (!byB) {
    byB = new WeakMap();
    unionCache.set(a, byB);
  }
  let result = byB.get(b);
  if (!result) {
    result = new Set(a);
    b.forEach((id) => result!.add(id));
    byB.set(b, result);
  }
  return result;
}

/** The Districts as drawn, for reading outside of rendering. */
export function getRenderedDistricts(): DistrictState {
  const shown = getDistricts();
  const zoom = useSemanticZoomStore.getState();
  return {
    closedDistrictIds: union(shown.closedDistrictIds, zoom.collapsedDistrictIds),
    hiddenDistrictIds: union(shown.hiddenDistrictIds, zoom.hiddenDistrictIds),
    closedCityIds: shown.closedCityIds,
  };
}

/** All sets of the Districts as drawn, for rendering. */
export function useRenderedDistrictState(): DistrictState {
  const closed = useDistricts((districts) => districts.closedDistrictIds);
  const hidden = useDistricts((districts) => districts.hiddenDistrictIds);
  const closedCityIds = useDistricts((districts) => districts.closedCityIds);
  const zoomCollapsed = useSemanticZoomStore((state) => state.collapsedDistrictIds);
  const zoomHidden = useSemanticZoomStore((state) => state.hiddenDistrictIds);
  return useMemo(
    () => ({
      closedDistrictIds: union(closed, zoomCollapsed),
      hiddenDistrictIds: union(hidden, zoomHidden),
      closedCityIds,
    }),
    [closed, zoomCollapsed, hidden, zoomHidden, closedCityIds]
  );
}

/**
 * Like `useDistricts`, but for the Districts as drawn. `select` must return a
 * primitive or one of the sets, not a new object.
 */
export function useRenderedDistricts<T>(select: (districts: DistrictState) => T): T {
  return select(useRenderedDistrictState());
}

/** Whether the District is collapsed by semantic zoom (and not closed by the user). */
export function useIsZoomCollapsed(districtId: string): boolean {
  return useSemanticZoomStore((state) => state.collapsedDistrictIds.has(districtId));
}
