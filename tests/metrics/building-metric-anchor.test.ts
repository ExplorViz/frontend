// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Building } from 'explorviz-frontend/src/schemes/flat-landscape';
import { applyMetricMapping, getMetricBoundsForBuildings } from 'explorviz-frontend/src/settings/building-metrics';
import { BuildingMetricMapping } from 'explorviz-frontend/src/settings/settings-schemas';
import { building } from 'explorviz-frontend/tests/fixtures/landscape';

function withLines(values: Array<number | null>): Building[] {
  return values.map((value, index) => ({
    ...building,
    id: `building-${index}`,
    metrics: value === null ? {} : { lineCount: { current: value } },
  }));
}

describe('building metric anchor', () => {
  // 100 files with lines, one of which is an outlier, and some empty files.
  const buildings = withLines([...Array.from({ length: 99 }, (_, i) => i + 1), 10_000, 0, 0, null]);

  it('is the maximum by default', () => {
    expect(getMetricBoundsForBuildings(buildings, 'lineCount').anchor).toBe(10_000);
  });

  it('is the chosen quantile of the positive values', () => {
    expect(getMetricBoundsForBuildings(buildings, 'lineCount', 0.99).anchor).toBe(99);
    expect(getMetricBoundsForBuildings(buildings, 'lineCount', 0.9).anchor).toBe(90);
  });

  it('falls back to the maximum without positive values', () => {
    expect(getMetricBoundsForBuildings(withLines([0, 0, null]), 'lineCount', 0.9).anchor).toBe(0);
  });

  it('sizes larger values like the anchor with the linear mapping', () => {
    const bounds = getMetricBoundsForBuildings(buildings, 'lineCount', 0.9);
    expect(applyMetricMapping(50, BuildingMetricMapping.Linear, bounds)).toBe(50);
    expect(applyMetricMapping(10_000, BuildingMetricMapping.Linear, bounds)).toBe(90);
  });

  it('maps the anchor to the top of the logarithmic range', () => {
    const anchored = getMetricBoundsForBuildings(buildings, 'lineCount', 0.9);
    const unanchored = getMetricBoundsForBuildings(buildings, 'lineCount');
    const log = (value: number, bounds: typeof anchored) =>
      applyMetricMapping(value, BuildingMetricMapping.Logarithmic, bounds);

    expect(log(10_000, anchored)).toBe(log(90, anchored));
    // Without the outlier stretching the range, the other values spread over more of it.
    expect(log(10, anchored) / log(90, anchored)).toBeGreaterThan(log(10, unanchored) / log(90, unanchored));
  });

  it('does not change the rank buckets', () => {
    const anchored = getMetricBoundsForBuildings(buildings, 'lineCount', 0.9);
    expect(applyMetricMapping(10_000, BuildingMetricMapping.BucketCount, anchored)).toBe(
      applyMetricMapping(10_000, BuildingMetricMapping.BucketCount, getMetricBoundsForBuildings(buildings, 'lineCount'))
    );
  });
});
