import {
  minimizesClosedCities,
  minimizesClosedDistricts,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { getDistricts, useDistricts } from 'explorviz-frontend/src/utils/collaboration/districts';

/*
 * Minimized Districts and Cities: closed ones that only get the room their
 * label needs, while the filter option "Minimize closed districts" or
 * "Minimize closed cities" takes effect.
 */

const NONE: Set<string> = new Set();

/** The Districts the layout minimizes, for reading outside of rendering. */
export function getMinimizedDistrictIds(): Set<string> {
  return minimizesClosedDistricts(useEntityFilteringStore.getState()) ? getDistricts().closedDistrictIds : NONE;
}

/** The Cities the layout minimizes, for reading outside of rendering. */
function getMinimizedCityIds(): Set<string> {
  return minimizesClosedCities(useEntityFilteringStore.getState()) ? getDistricts().closedCityIds : NONE;
}

// The last union, so the same Districts and Cities give the same set
let lastUnion: { districtIds: Set<string>; cityIds: Set<string>; all: Set<string> } | undefined;

/** Both sets as one; the same set as long as neither changes. */
function union(districtIds: Set<string>, cityIds: Set<string>): Set<string> {
  if (cityIds.size === 0) return districtIds;
  if (districtIds.size === 0) return cityIds;
  if (lastUnion?.districtIds !== districtIds || lastUnion.cityIds !== cityIds) {
    lastUnion = { districtIds, cityIds, all: new Set([...districtIds, ...cityIds]) };
  }
  return lastUnion.all;
}

/** The Districts and Cities the layout minimizes, for reading outside of rendering. */
export function getMinimizedEntityIds(): Set<string> {
  return union(getMinimizedDistrictIds(), getMinimizedCityIds());
}

/** The Districts and Cities the layout minimizes; the same set as long as it holds the same entities. */
export function useMinimizedEntityIds(): Set<string> {
  const minimizesDistricts = useEntityFilteringStore(minimizesClosedDistricts);
  const minimizesCities = useEntityFilteringStore(minimizesClosedCities);
  const closedDistrictIds = useDistricts((districts) => districts.closedDistrictIds);
  const closedCityIds = useDistricts((districts) => districts.closedCityIds);
  return union(minimizesDistricts ? closedDistrictIds : NONE, minimizesCities ? closedCityIds : NONE);
}
