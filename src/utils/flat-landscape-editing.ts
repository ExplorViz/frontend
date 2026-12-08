import {
  Building,
  City,
  District,
  FlatLandscape,
  TypeOfAnalysis,
} from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

/*
 * Edits of a flat landscape made in editing mode (e.g. by the chatbot). Each edit returns a new
 * landscape and leaves the given one untouched, so the editing history can keep every version.
 */

/** A class to add, given by its fully qualified name. Its package path becomes nested districts. */
export interface SimpleClass {
  fqn: string;
}

function generateId(): string {
  return Array.from({ length: 4 }, () => Math.random().toString(16).slice(2)).join('');
}

/** Adds a city with the given classes as buildings. Returns the new landscape and the city's id. */
export function insertCityToFlatLandscape(
  landscape: FlatLandscape,
  name: string,
  classes: SimpleClass[]
): readonly [FlatLandscape, string] {
  const edited = structuredClone(landscape);
  const cityId = generateId();
  const city: City = {
    id: cityId,
    name,
    fqn: name,
    type: 'code',
    originOfData: TypeOfAnalysis.Editing,
    editingState: 'added',
    buildingIds: [],
    districtIds: [],
    allContainedBuildingIds: [],
    allContainedDistrictIds: [],
  };
  edited.cities[cityId] = city;
  addBuildingsToCity(edited, city, classes);
  return [edited, cityId] as const;
}

/** Adds the given classes as buildings to a city, creating the districts of their packages as needed. */
export function insertBuildingsToFlatLandscape(
  landscape: FlatLandscape,
  cityId: string,
  classes: SimpleClass[]
): FlatLandscape {
  const edited = structuredClone(landscape);
  const city = edited.cities[cityId];
  if (city) {
    addBuildingsToCity(edited, city, classes);
  }
  return edited;
}

function addBuildingsToCity(landscape: FlatLandscape, city: City, classes: SimpleClass[]): void {
  for (const { fqn } of classes) {
    const parts = fqn.split('.').filter((part) => part.length > 0);
    if (parts.length === 0) {
      continue;
    }

    let parentDistrict: District | undefined;
    for (let i = 0; i < parts.length - 1; i++) {
      const siblingIds = parentDistrict ? parentDistrict.districtIds : city.districtIds;
      const existing = siblingIds.map((id) => landscape.districts[id]).find((d) => d?.name === parts[i]);
      if (existing) {
        parentDistrict = existing;
        continue;
      }

      const district: District = {
        id: generateId(),
        name: parts[i],
        fqn: parts.slice(0, i + 1).join('.'),
        type: 'code',
        originOfData: TypeOfAnalysis.Editing,
        editingState: 'added',
        parentCityId: city.id,
        ...(parentDistrict ? { parentDistrictId: parentDistrict.id } : {}),
        districtIds: [],
        buildingIds: [],
      };
      landscape.districts[district.id] = district;
      siblingIds.push(district.id);
      city.allContainedDistrictIds.push(district.id);
      parentDistrict = district;
    }

    const building: Building = {
      id: generateId(),
      name: parts[parts.length - 1],
      fqn: parts.join('.'),
      type: 'code',
      originOfData: TypeOfAnalysis.Editing,
      editingState: 'added',
      language: 'JAVA',
      parentCityId: city.id,
      ...(parentDistrict ? { parentDistrictId: parentDistrict.id } : {}),
    };
    landscape.buildings[building.id] = building;
    (parentDistrict ? parentDistrict.buildingIds : city.buildingIds).push(building.id);
    city.allContainedBuildingIds.push(building.id);
  }
}

/**
 * Removes a city, district, or building together with everything it contains.
 * Returns the new landscape and the ids of all removed entities (empty if the id is unknown).
 */
export function removeEntityFromFlatLandscape(
  landscape: FlatLandscape,
  id: string
): readonly [FlatLandscape, Set<string>] {
  const removedIds = new Set<string>();
  if (!(id in landscape.cities) && !(id in landscape.districts) && !(id in landscape.buildings)) {
    return [landscape, removedIds] as const;
  }

  const edited = structuredClone(landscape);

  const collectDistrict = (districtId: string) => {
    const district = edited.districts[districtId];
    if (!district) return;
    removedIds.add(districtId);
    district.buildingIds.forEach((buildingId) => removedIds.add(buildingId));
    district.districtIds.forEach(collectDistrict);
  };

  const city = edited.cities[id];
  if (city) {
    removedIds.add(id);
    city.buildingIds.forEach((buildingId) => removedIds.add(buildingId));
    city.districtIds.forEach(collectDistrict);
  } else if (id in edited.districts) {
    collectDistrict(id);
  } else {
    removedIds.add(id);
  }

  for (const removedId of removedIds) {
    delete edited.cities[removedId];
    delete edited.districts[removedId];
    delete edited.buildings[removedId];
  }

  const isKept = (entityId: string) => !removedIds.has(entityId);
  for (const district of Object.values(edited.districts)) {
    district.districtIds = district.districtIds.filter(isKept);
    district.buildingIds = district.buildingIds.filter(isKept);
  }
  for (const remainingCity of Object.values(edited.cities)) {
    remainingCity.districtIds = remainingCity.districtIds.filter(isKept);
    remainingCity.buildingIds = remainingCity.buildingIds.filter(isKept);
    remainingCity.allContainedDistrictIds = remainingCity.allContainedDistrictIds.filter(isKept);
    remainingCity.allContainedBuildingIds = remainingCity.allContainedBuildingIds.filter(isKept);
  }

  return [edited, removedIds] as const;
}
