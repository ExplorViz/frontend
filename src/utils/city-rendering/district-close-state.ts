import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';

export function isDistrictClosed(districtId: string, closedDistrictIds: Set<string>): boolean {
  return closedDistrictIds.has(districtId);
}

export function isDistrictOpen(districtId: string, closedDistrictIds: Set<string>): boolean {
  return !closedDistrictIds.has(districtId);
}

export function isCityClosed(cityId: string, closedCityIds: Set<string>): boolean {
  return closedCityIds.has(cityId);
}

export function cityHasClosedDistricts(cityId: string, closedDistrictIds: Set<string>): boolean {
  const city = useModelStore.getState().getCity(cityId);
  if (!city) {
    return false;
  }

  return city.allContainedDistrictIds.some((districtId) => closedDistrictIds.has(districtId));
}
