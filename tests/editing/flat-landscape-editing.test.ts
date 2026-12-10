import { describe, expect, it } from 'vitest';
import {
  insertBuildingsToFlatLandscape,
  insertCityToFlatLandscape,
  removeEntityFromFlatLandscape,
} from 'explorviz-frontend/src/utils/landscape/flat-landscape-editing';
import type { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

function emptyLandscape(): FlatLandscape {
  return { landscapeToken: 'token', cities: {}, districts: {}, buildings: {} };
}

describe('flat landscape editing', () => {
  it('adds a city with districts for packages and buildings for classes', () => {
    const original = emptyLandscape();
    const [landscape, cityId] = insertCityToFlatLandscape(original, 'shop', [
      { fqn: 'shop.checkout.Cart' },
      { fqn: 'shop.checkout.Payment' },
      { fqn: 'shop.Main' },
      { fqn: 'Root' },
    ]);

    expect(original.cities).toEqual({});
    const city = landscape.cities[cityId];
    expect(city.name).toBe('shop');
    expect(Object.keys(landscape.buildings)).toHaveLength(4);
    expect(Object.keys(landscape.districts)).toHaveLength(2);
    expect(city.allContainedBuildingIds).toHaveLength(4);
    expect(city.allContainedDistrictIds).toHaveLength(2);

    const [shopId] = city.districtIds;
    const shop = landscape.districts[shopId];
    expect(shop.name).toBe('shop');
    expect(shop.buildingIds.map((id) => landscape.buildings[id].name)).toEqual(['Main']);
    const checkout = landscape.districts[shop.districtIds[0]];
    expect(checkout.parentDistrictId).toBe(shopId);
    expect(checkout.buildingIds.map((id) => landscape.buildings[id].fqn)).toEqual([
      'shop.checkout.Cart',
      'shop.checkout.Payment',
    ]);
    expect(city.buildingIds.map((id) => landscape.buildings[id].name)).toEqual(['Root']);
  });

  it('adds buildings to an existing city and reuses its districts', () => {
    const [withCity, cityId] = insertCityToFlatLandscape(emptyLandscape(), 'shop', [{ fqn: 'shop.Main' }]);
    const landscape = insertBuildingsToFlatLandscape(withCity, cityId, [{ fqn: 'shop.Other' }]);

    expect(Object.keys(withCity.buildings)).toHaveLength(1);
    expect(Object.keys(landscape.districts)).toHaveLength(1);
    expect(landscape.cities[cityId].allContainedBuildingIds).toHaveLength(2);
  });

  it('removes a district with everything inside it', () => {
    const [withCity, cityId] = insertCityToFlatLandscape(emptyLandscape(), 'shop', [
      { fqn: 'shop.checkout.Cart' },
      { fqn: 'shop.Main' },
    ]);
    const shopId = withCity.cities[cityId].districtIds[0];
    const checkoutId = withCity.districts[shopId].districtIds[0];

    const [landscape, removedIds] = removeEntityFromFlatLandscape(withCity, checkoutId);

    expect(removedIds.size).toBe(2);
    expect(Object.keys(landscape.districts)).toEqual([shopId]);
    expect(landscape.districts[shopId].districtIds).toEqual([]);
    expect(Object.values(landscape.buildings).map((b) => b.name)).toEqual(['Main']);
    expect(landscape.cities[cityId].allContainedBuildingIds).toHaveLength(1);
    expect(landscape.cities[cityId].allContainedDistrictIds).toEqual([shopId]);
    expect(Object.keys(withCity.buildings)).toHaveLength(2);
  });

  it('removes a whole city', () => {
    const [withCity, cityId] = insertCityToFlatLandscape(emptyLandscape(), 'shop', [{ fqn: 'shop.Main' }]);
    const [landscape] = removeEntityFromFlatLandscape(withCity, cityId);

    expect(landscape).toEqual(emptyLandscape());
  });
});
