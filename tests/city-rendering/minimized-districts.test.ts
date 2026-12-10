// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  minimizesClosedCities,
  minimizesClosedDistricts,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  getMinimizedDistrictIds,
  getMinimizedEntityIds,
} from 'explorviz-frontend/src/utils/city-rendering/minimized-districts';
import type { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { getMinimizedCitySize, getMinimizedDistrictSize } from 'explorviz-frontend/src/utils/layout/layout-dimensions';
import layoutLandscapeWithMaxRects, {
  resetMaxRectsLayout,
} from 'explorviz-frontend/src/utils/layout/maxrects-layouter';
import layoutLandscapeWithTreemap from 'explorviz-frontend/src/utils/layout/treemap-layouter';
import { defaultVizSettings } from 'explorviz-frontend/src/utils/settings/default-settings';
import { createLandscape, expectValidNesting, snapshot, SPEC } from 'explorviz-frontend/tests/fixtures/layout';

const NONE = new Set<string>();

const engines = [
  ['stable', layoutLandscapeWithMaxRects],
  ['treemap', layoutLandscapeWithTreemap],
] as const;

const allEntityIds = (landscape: FlatLandscape) =>
  [
    'landscape',
    ...Object.keys(landscape.cities),
    ...Object.keys(landscape.districts),
    ...Object.keys(landscape.buildings),
  ].sort();

describe('minimized districts', () => {
  beforeEach(() => {
    useUserSettingsStore.setState({ visualizationSettings: structuredClone(defaultVizSettings) });
    useEntityFilteringStore.getState().actions.resetFilters();
    useVisualizationStore.setState({ closedDistrictIds: new Set(), closedCityIds: new Set() });
    resetMaxRectsLayout();
  });

  describe.each(engines)('in the %s layout', (_, layout) => {
    it.each(['top', 'left'])('are as large as their label placed at the %s', (placement) => {
      useUserSettingsStore.getState().updateSetting('districtLabelPlacement', placement);
      const landscape = createLandscape(SPEC);
      const vs = useUserSettingsStore.getState().visualizationSettings;
      const full = layout(landscape, NONE);
      const layoutMap = layout(landscape, NONE, new Set(['shop.checkout', 'billing.taxes']));

      for (const districtId of ['shop.checkout', 'billing.taxes']) {
        const box = layoutMap.get(districtId)!;
        const size = getMinimizedDistrictSize(landscape.districts[districtId], vs);
        expect(box.width).toBeCloseTo(size.width);
        expect(box.depth).toBeCloseTo(size.depth);
      }
      // The label runs along the side it is placed on
      const checkout = layoutMap.get('shop.checkout')!;
      expect(placement === 'top' ? checkout.width > checkout.depth : checkout.depth > checkout.width).toBe(true);
      expect(checkout.width * checkout.depth).toBeLessThan(
        full.get('shop.checkout')!.width * full.get('shop.checkout')!.depth
      );
      expect(layoutMap.get('shop')!.area).toBeLessThan(full.get('shop')!.area);
    });

    it('keep everything else apart and inside its parent', () => {
      const landscape = createLandscape(SPEC);
      const minimized = new Set(['shop.checkout', 'shop.search', 'auth.login']);
      const layoutMap = layout(landscape, NONE, minimized);

      // What is inside a minimized district has no room of its own
      const shown = structuredClone(landscape);
      for (const district of Object.values(shown.districts)) {
        if ([...minimized].some((id) => district.id === id || district.id.startsWith(`${id}.`))) {
          district.districtIds = [];
          district.buildingIds = [];
        }
      }
      expectValidNesting(shown, layoutMap);
    });

    it('give their contents a layout within them, at the usual level', () => {
      const landscape = createLandscape(SPEC);
      const full = layout(landscape, NONE);
      const layoutMap = layout(landscape, NONE, new Set(['shop.checkout']));

      expect([...layoutMap.keys()].sort()).toEqual(allEntityIds(landscape));
      const checkout = layoutMap.get('shop.checkout')!;
      for (const id of ['shop.checkout.payment', 'shop.checkout.b0', 'shop.checkout.payment.b0']) {
        const box = layoutMap.get(id)!;
        expect(box.level).toBe(full.get(id)!.level);
        expect(box.positionY).toBe(full.get(id)!.positionY);
        expect(box.center.x).toBeCloseTo(checkout.center.x);
        expect(box.center.z).toBeCloseTo(checkout.center.z);
      }
    });

    it('get their room back once they are no longer minimized', () => {
      const landscape = createLandscape(SPEC);
      const full = snapshot(layout(landscape, NONE));
      layout(landscape, NONE, new Set(['shop.checkout', 'billing.invoices']));
      expect(snapshot(layout(landscape, NONE))).toEqual(full);
    });
  });

  it('are the closed districts, but only in Remove mode with the option ticked', () => {
    const closed = new Set(['shop.checkout']);
    useVisualizationStore.setState({ closedDistrictIds: closed });
    const { setMinimizeClosedDistricts, setFilterMode } = useEntityFilteringStore.getState().actions;

    expect(getMinimizedDistrictIds().size).toBe(0);
    setMinimizeClosedDistricts(true);
    expect(getMinimizedDistrictIds()).toBe(closed);
    setFilterMode('Hide');
    expect(minimizesClosedDistricts(useEntityFilteringStore.getState())).toBe(false);
    expect(getMinimizedDistrictIds().size).toBe(0);
  });

  describe.each(engines)('minimized cities in the %s layout', (_, layout) => {
    it.each(['top', 'left'])('are as large as their label placed at the %s', (placement) => {
      useUserSettingsStore.getState().updateSetting('districtLabelPlacement', placement);
      const landscape = createLandscape(SPEC);
      const vs = useUserSettingsStore.getState().visualizationSettings;
      const full = layout(landscape, NONE);
      const layoutMap = layout(landscape, NONE, new Set(['shop']));

      const shop = layoutMap.get('shop')!;
      const size = getMinimizedCitySize(landscape.cities.shop, vs);
      expect(shop.width).toBeCloseTo(size.width);
      expect(shop.depth).toBeCloseTo(size.depth);
      expect(shop.area).toBeLessThan(full.get('shop')!.area);
      expect(layoutMap.get('landscape')!.area).toBeLessThan(full.get('landscape')!.area);
    });

    it('keep the other cities apart and inside the landscape', () => {
      const landscape = createLandscape(SPEC);
      const layoutMap = layout(landscape, NONE, new Set(['shop', 'auth.login']));

      // What is inside a minimized city or district has no room of its own
      const shown = structuredClone(landscape);
      shown.cities.shop.districtIds = [];
      shown.cities.shop.buildingIds = [];
      shown.districts['auth.login'].districtIds = [];
      shown.districts['auth.login'].buildingIds = [];
      for (const district of Object.values(shown.districts)) {
        if (district.parentCityId === 'shop') delete shown.districts[district.id];
      }
      for (const building of Object.values(shown.buildings)) {
        if (building.parentCityId === 'shop') delete shown.buildings[building.id];
      }
      expectValidNesting(shown, layoutMap);
    });

    it('give their contents a layout in their middle, relative to the city and at the usual level', () => {
      const landscape = createLandscape(SPEC);
      const full = layout(landscape, NONE);
      const layoutMap = layout(landscape, NONE, new Set(['shop']));

      expect([...layoutMap.keys()].sort()).toEqual(allEntityIds(landscape));
      const shop = layoutMap.get('shop')!;
      for (const id of ['shop.checkout', 'shop.checkout.payment', 'shop.checkout.b0', 'shop.checkout.payment.b0']) {
        const box = layoutMap.get(id)!;
        expect(box.level).toBe(full.get(id)!.level);
        expect(box.positionY).toBe(full.get(id)!.positionY);
        expect(box.center.x).toBeCloseTo(shop.width / 2);
        expect(box.center.z).toBeCloseTo(shop.depth / 2);
      }
    });

    it('get their room back once they are no longer minimized', () => {
      const landscape = createLandscape(SPEC);
      const full = snapshot(layout(landscape, NONE));
      layout(landscape, NONE, new Set(['shop', 'billing']));
      expect(snapshot(layout(landscape, NONE))).toEqual(full);
    });
  });

  it('include the closed cities, but only in Remove mode with the option ticked', () => {
    const closedDistricts = new Set(['auth.login']);
    const closedCities = new Set(['shop']);
    useVisualizationStore.setState({ closedDistrictIds: closedDistricts, closedCityIds: closedCities });
    const { setMinimizeClosedCities, setMinimizeClosedDistricts, setFilterMode } =
      useEntityFilteringStore.getState().actions;

    expect(getMinimizedEntityIds().size).toBe(0);
    setMinimizeClosedCities(true);
    expect(getMinimizedEntityIds()).toBe(closedCities);
    setMinimizeClosedDistricts(true);
    expect([...getMinimizedEntityIds()].sort()).toEqual(['auth.login', 'shop']);
    // The same closed districts and cities give the same set, so nothing is laid out again
    expect(getMinimizedEntityIds()).toBe(getMinimizedEntityIds());
    setFilterMode('Hide');
    expect(minimizesClosedCities(useEntityFilteringStore.getState())).toBe(false);
    expect(getMinimizedEntityIds().size).toBe(0);
  });
});
