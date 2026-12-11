// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Building } from 'explorviz-frontend/src/schemes/flat-landscape';
import { getMetricBoundsForHeatmap } from 'explorviz-frontend/src/settings/building-metrics';
import { building } from 'explorviz-frontend/tests/fixtures/landscape';

function withActivity(values: Array<number | null>): Building[] {
  return values.map((value, index) => ({
    ...building,
    id: `building-${index}`,
    metrics: value === null ? {} : { commitActivity: { current: value } },
  }));
}

describe('heatmap anchor', () => {
  // 100 files with activity, one of which is an outlier, and some files without any activity.
  const buildings = withActivity([...Array.from({ length: 99 }, (_, i) => i + 1), 10_000, 0, 0, null]);

  it('is the maximum by default', () => {
    expect(getMetricBoundsForHeatmap(buildings, 'commitActivity')).toEqual({ min: 0, max: 10_000, anchor: 10_000 });
  });

  it('cuts off outliers at the chosen quantile of the files with activity', () => {
    expect(getMetricBoundsForHeatmap(buildings, 'commitActivity', 0.99).anchor).toBe(99);
    expect(getMetricBoundsForHeatmap(buildings, 'commitActivity', 0.95).anchor).toBe(95);
    expect(getMetricBoundsForHeatmap(buildings, 'commitActivity', 0.9).anchor).toBe(90);
  });

  it('falls back to the maximum without any activity', () => {
    expect(getMetricBoundsForHeatmap(withActivity([0, 0, null]), 'commitActivity', 0.95)).toEqual({
      min: 0,
      max: 0,
      anchor: 0,
    });
  });

  it('is zero without any values', () => {
    expect(getMetricBoundsForHeatmap(withActivity([null]), 'commitActivity', 0.95)).toEqual({
      min: 0,
      max: 0,
      anchor: 0,
    });
  });
});
