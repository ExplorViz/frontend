import {
  minimizesClosedDistricts,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/entity-filtering-store';
import { getDistricts, useDistricts } from 'explorviz-frontend/src/utils/collaboration/districts';

/*
 * Minimized Districts: closed Districts that only get the room their label
 * needs, while the filter option "Minimize closed districts" takes effect.
 */

const NONE: Set<string> = new Set();

/** The Districts the layout minimizes, for reading outside of rendering. */
export function getMinimizedDistrictIds(): Set<string> {
  return minimizesClosedDistricts(useEntityFilteringStore.getState()) ? getDistricts().closedDistrictIds : NONE;
}

/** The Districts the layout minimizes; the same (empty) set while none are minimized. */
export function useMinimizedDistrictIds(): Set<string> {
  const minimizes = useEntityFilteringStore(minimizesClosedDistricts);
  const closedDistrictIds = useDistricts((districts) => districts.closedDistrictIds);
  return minimizes ? closedDistrictIds : NONE;
}
