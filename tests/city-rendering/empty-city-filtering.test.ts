// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import {
  type EntityVisibilityContext,
  isCityVisible,
} from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import {
  pruneFlatLandscapeByRemainingBuildings,
  removeCitiesWithoutBuildings,
} from 'explorviz-frontend/src/utils/city-rendering/flat-landscape-filter';
import type { City, FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { building, city, district } from 'explorviz-frontend/tests/fixtures/landscape';

const emptyCity: City = {
  ...city,
  id: 'empty',
  districtIds: [],
  allContainedBuildingIds: [],
  allContainedDistrictIds: [],
};

const context = (overrides: Partial<EntityVisibilityContext> = {}): EntityVisibilityContext => ({
  closedDistrictIds: new Set(),
  hiddenDistrictIds: new Set(),
  closedCityIds: new Set(),
  removedDistrictIds: new Set(),
  hiddenBuildingIds: new Set(),
  hiddenModelTypes: new Set(),
  hiddenLanguages: new Set(),
  hideEmptyDistricts: false,
  hideEmptyCities: true,
  evoConfig: { renderStatic: true, renderDynamic: true, renderOnlyDifferences: false },
  isDiffMode: false,
  ...overrides,
});

const animation = { totalCount: 0, buildingVisualStates: new Map() };

describe('hiding cities without buildings', () => {
  beforeEach(() => {
    useModelStore.getState().setCities([city, emptyCity]);
    useModelStore.getState().setDistricts([district]);
    useModelStore.getState().setBuildings([building]);
  });

  it('hides a city without buildings and keeps one with buildings', () => {
    const ctx = context();
    expect(isCityVisible(city.id, ctx, animation)).toBe(true);
    expect(isCityVisible(emptyCity.id, ctx, animation)).toBe(false);
  });

  it('treats a city whose buildings are all filtered out as empty', () => {
    expect(isCityVisible(city.id, context({ hiddenBuildingIds: new Set([building.id]) }), animation)).toBe(false);
  });

  it('keeps a city whose buildings are only collapsed into a closed district', () => {
    expect(isCityVisible(city.id, context({ closedDistrictIds: new Set([district.id]) }), animation)).toBe(true);
  });
});

describe('removing cities without buildings', () => {
  it('removes only the cities left without buildings', () => {
    const landscape: FlatLandscape = structuredClone({
      landscapeToken: 'token',
      cities: { [city.id]: city, [emptyCity.id]: emptyCity },
      districts: { [district.id]: district },
      buildings: { [building.id]: building },
    });

    removeCitiesWithoutBuildings(landscape);
    expect(Object.keys(landscape.cities)).toEqual([city.id]);

    delete landscape.buildings[building.id];
    pruneFlatLandscapeByRemainingBuildings(landscape);
    removeCitiesWithoutBuildings(landscape);
    expect(Object.keys(landscape.cities)).toEqual([]);
  });
});
