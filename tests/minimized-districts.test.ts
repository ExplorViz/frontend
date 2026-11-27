// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { minimizesClosedDistricts, useEntityFilteringStore } from '../src/stores/entity-filtering-store';
import { useUserSettingsStore } from '../src/stores/user-settings';
import { useVisualizationStore } from '../src/stores/visualization-store';
import { getMinimizedDistrictIds } from '../src/utils/city-rendering/minimized-districts';
import type { FlatLandscape } from '../src/utils/landscape-schemes/flat-landscape';
import { getMinimizedDistrictSize } from '../src/utils/layout/layout-dimensions';
import layoutLandscapeWithMaxRects, { resetMaxRectsLayout } from '../src/utils/layout/maxrects-layouter';
import layoutLandscapeWithTreemap from '../src/utils/layout/treemap-layouter';
import { defaultVizSettings } from '../src/utils/settings/default-settings';
import { createLandscape, expectValidNesting, snapshot, SPEC } from './fixtures/layout';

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
    useVisualizationStore.setState({ closedDistrictIds: new Set() });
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
});
