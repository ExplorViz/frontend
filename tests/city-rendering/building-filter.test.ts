import { describe, expect, it } from 'vitest';
import { ALL_BUILDING_COMPARISONS_VISIBLE } from 'explorviz-frontend/src/utils/city-rendering/building-comparison-visibility';
import {
  collectFilteredBuildings,
  compileBuildingFilter,
  countRemainingBuildings,
  getBuildingIdsWithCommunication,
  getMetricFilterBounds,
  type BuildingFilterCriteria,
} from 'explorviz-frontend/src/utils/city-rendering/building-filter';
import {
  filterFlatLandscapeByBuildingComparisonVisibility,
  pruneFlatLandscapeByRemainingBuildings,
} from 'explorviz-frontend/src/utils/city-rendering/flat-landscape-filter';
import type { Building, FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { BUILDING_METRIC_NAMES } from 'explorviz-frontend/src/utils/settings/settings-schemas';
import { building, city, district } from 'explorviz-frontend/tests/fixtures/landscape';

const criteria = (overrides: Partial<BuildingFilterCriteria> = {}): BuildingFilterCriteria => ({
  filterMode: 'Remove',
  hiddenModelTypes: new Set(),
  hiddenLanguages: new Set(),
  inclusionExpressions: [],
  exclusionExpressions: [],
  metricRanges: {},
  ...overrides,
});

describe('building filter pipeline', () => {
  it('keeps all buildings when no filters are active', () => {
    const filter = compileBuildingFilter(criteria());
    expect(filter.isActive).toBe(false);
    expect(filter.isFiltered(building)).toBe(false);
    expect(collectFilteredBuildings({ building }, filter)).toEqual([]);
    expect(countRemainingBuildings({ building }, filter)).toBe(1);
  });

  it.each(['Hide', 'Remove'] as const)('applies type and language removal only in Remove mode (%s)', (filterMode) => {
    const byType = compileBuildingFilter(criteria({ filterMode, hiddenModelTypes: new Set(['code']) }));
    const byLanguage = compileBuildingFilter(criteria({ filterMode, hiddenLanguages: new Set(['JAVA']) }));
    expect(byType.isFiltered(building)).toBe(filterMode === 'Remove');
    expect(byLanguage.isFiltered({ ...building, language: 'JAVA' })).toBe(filterMode === 'Remove');
    expect(byLanguage.isFiltered({ ...building, language: 'PYTHON' })).toBe(false);
  });

  it('uses inclusive lower metric bounds', () => {
    const key = BUILDING_METRIC_NAMES[0];
    const filter = compileBuildingFilter(criteria({ metricRanges: { [key]: { min: 10, max: Infinity } } }));
    expect(filter.isFiltered(building)).toBe(true);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: 9 } } })).toBe(true);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: 10 } } })).toBe(false);
  });

  it('uses inclusive upper metric bounds', () => {
    const key = BUILDING_METRIC_NAMES[0];
    const filter = compileBuildingFilter(criteria({ metricRanges: { [key]: { min: 0, max: 20 } } }));
    expect(filter.isActive).toBe(true);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: 0 } } })).toBe(false);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: 20 } } })).toBe(false);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: 21 } } })).toBe(true);
  });

  it.each([
    { min: 1, max: Infinity },
    { min: 0, max: 20 },
  ])('excludes buildings without the metric from the range %o', (range) => {
    const key = BUILDING_METRIC_NAMES[0];
    const filter = compileBuildingFilter(criteria({ metricRanges: { [key]: range } }));
    expect(filter.isFiltered(building)).toBe(true);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: null } } })).toBe(true);
    expect(filter.isFiltered({ ...building, metrics: { [key]: { current: null, previous: 5 } } })).toBe(true);
  });

  it('filters removed buildings by their previous value', () => {
    const key = BUILDING_METRIC_NAMES[0];
    const filter = compileBuildingFilter(criteria({ metricRanges: { [key]: { min: 0, max: 20 } } }));
    const removed = (previous: number) =>
      ({ ...building, commitComparison: 'REMOVED', metrics: { [key]: { current: null, previous } } }) as Building;
    expect(filter.isFiltered(removed(20))).toBe(false);
    expect(filter.isFiltered(removed(21))).toBe(true);
  });

  it('derives the bounds from the buildings that have the metric', () => {
    const [key, other] = BUILDING_METRIC_NAMES;
    const bounds = getMetricFilterBounds({
      a: { ...building, metrics: { [key]: { current: 7 }, [other]: { current: null } } },
      b: building,
    });
    expect(bounds[key]).toEqual({ min: 0, max: 7 });
    expect(bounds[other]).toEqual({ min: 0, max: 0 });
  });

  it('treats the default unbounded range as inactive', () => {
    const key = BUILDING_METRIC_NAMES[0];
    const filter = compileBuildingFilter(criteria({ metricRanges: { [key]: { min: 0, max: Infinity } } }));
    expect(filter.isActive).toBe(false);
  });

  it('combines inclusion and exclusion, falling back to names without FQNs', () => {
    const buildings = {
      kept: { ...building, id: 'kept', fqn: 'src/App.ts' },
      excluded: { ...building, id: 'excluded', fqn: 'src/App.test.ts' },
      other: { ...building, id: 'other', name: 'README.md' },
    };
    const filter = compileBuildingFilter(
      criteria({
        inclusionExpressions: ['**/*.ts'],
        exclusionExpressions: ['**/*.test.ts'],
      })
    );
    expect(collectFilteredBuildings(buildings, filter).map((b) => b.id)).toEqual(['excluded', 'other']);
    expect(countRemainingBuildings(buildings, filter)).toBe(1);
  });
});

function landscape(): FlatLandscape {
  return structuredClone({
    landscapeToken: 'test',
    cities: {
      city: {
        ...city,
        allContainedDistrictIds: ['district', 'nested', 'empty'],
        allContainedBuildingIds: ['building', 'removed'],
        buildingIds: ['removed'],
        districtIds: ['district', 'empty', 'missing'],
      },
    },
    districts: {
      district: { ...district, buildingIds: [], districtIds: ['nested'] },
      nested: {
        ...district,
        id: 'nested',
        parentDistrictId: 'district',
        districtIds: [],
      },
      empty: { ...district, id: 'empty', buildingIds: [], districtIds: [] },
    },
    buildings: {
      building: {
        ...building,
        parentDistrictId: 'nested',
        commitComparison: 'ADDED',
      },
      removed: { ...building, id: 'removed', commitComparison: 'REMOVED' },
    },
  });
}

describe('comparison filtering and hierarchy pruning', () => {
  it('returns the original landscape when all comparison categories are visible', () => {
    const input = landscape();
    expect(filterFlatLandscapeByBuildingComparisonVisibility(input, ALL_BUILDING_COMPARISONS_VISIBLE)).toBe(input);
  });
  it('preserves ancestors of surviving buildings and leaves source data untouched', () => {
    const input = landscape();
    const original = structuredClone(input);
    const filtered = filterFlatLandscapeByBuildingComparisonVisibility(input, {
      ...ALL_BUILDING_COMPARISONS_VISIBLE,
      REMOVED: false,
    });
    expect(Object.keys(filtered.buildings)).toEqual(['building']);
    expect(Object.keys(filtered.districts)).toEqual(['district', 'nested']);
    expect(filtered.cities.city.districtIds).toEqual(['district']);
    expect(filtered.cities.city.allContainedDistrictIds).toEqual(['district', 'nested']);
    expect(filtered.cities.city.allContainedBuildingIds).toEqual(['building']);
    expect(filtered.cities.city.buildingIds).toEqual([]);
    expect(input).toEqual(original);
  });
  it('prunes empty district trees but retains city foundations', () => {
    const input = landscape();
    pruneFlatLandscapeByRemainingBuildings(input, new Set());
    expect(input.districts).toEqual({});
    expect(input.cities.city.districtIds).toEqual([]);
    expect(input.cities.city.allContainedBuildingIds).toEqual([]);
  });
});

describe('filtering by communication', () => {
  const idle: Building = { ...building, id: 'idle', name: 'Idle', telemetryKey: 'shop.checkout.Idle' };
  const cart: Building = { ...building, id: 'cart', name: 'Cart', telemetryKey: 'shop.checkout.Cart' };
  const landscape = {
    cities: { [city.id]: { ...city, allContainedBuildingIds: [building.id, idle.id, cart.id] } },
    districts: { [district.id]: { ...district, buildingIds: [building.id, idle.id, cart.id] } },
    buildings: { [building.id]: building, [idle.id]: idle, [cart.id]: cart },
  } as FlatLandscape;
  const summary = (...ends: [source: string, target: string][]) => ({
    communications: ends.map(([sourceEntityKey, targetEntityKey], index) => ({
      id: `call-${index}`,
      sourceEntityKey,
      targetEntityKey,
      isBidirectional: false,
      fromUnixNano: 0n,
      toUnixNano: 1n,
      metrics: {},
    })),
    fromUnixNano: 0n,
    toUnixNano: 1n,
    metrics: {},
  });

  it('finds the buildings at both ends of a communication', () => {
    const ids = getBuildingIdsWithCommunication(landscape, summary([building.telemetryKey!, cart.telemetryKey!]));
    expect([...ids].sort()).toEqual([building.id, cart.id].sort());
  });

  it('ignores a communication with an end outside the landscape, as it is not drawn', () => {
    expect(getBuildingIdsWithCommunication(landscape, summary([building.telemetryKey!, 'db'])).size).toBe(0);
  });

  it('counts a communication that ends at a district for all buildings in it', () => {
    const ids = getBuildingIdsWithCommunication(landscape, summary([district.telemetryKey!, district.telemetryKey!]));
    expect(ids.size).toBe(3);
  });

  it.each(['Hide', 'Remove'] as const)('filters buildings without communication in %s mode', (filterMode) => {
    const filter = compileBuildingFilter(criteria({ filterMode, communicatingBuildingIds: new Set([cart.id]) }));
    expect(filter.isActive).toBe(true);
    expect(collectFilteredBuildings(landscape.buildings, filter).map(({ id }) => id)).toEqual([building.id, idle.id]);
  });
});
