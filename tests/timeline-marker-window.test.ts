import {
  getCategoryIndices,
  getMarkerPointIndices,
  getPointIndicesInRange,
} from 'explorviz-frontend/src/utils/timeline/timeline-marker-window';
import { describe, expect, it } from 'vitest';

const range = (length: number) => Array.from({ length }, (_, i) => i);

describe('getCategoryIndices', () => {
  it('numbers labels in order of first appearance across traces and skips gaps', () => {
    expect(
      getCategoryIndices([
        ['a', null, 'b'],
        ['b', 'c', 'a'],
      ])
    ).toEqual([
      [0, -1, 1],
      [1, 2, 0],
    ]);
  });
});

describe('getMarkerPointIndices', () => {
  it('draws markers only near the view, however many points the trace has', () => {
    const pointCount = 100_000;
    const indices = getMarkerPointIndices(range(pointCount), new Array(pointCount).fill(false), [
      pointCount - 30,
      pointCount,
    ]);

    // The view and one width of the view before it; there are no points after it.
    expect(indices).toEqual(range(pointCount).slice(pointCount - 60));
  });

  it('keeps emphasized points outside the view', () => {
    const isEmphasized = new Array(1000).fill(false);
    isEmphasized[3] = true;

    const indices = getMarkerPointIndices(range(1000), isEmphasized, [900, 910]);

    expect(indices).toEqual([3, ...range(1000).slice(890, 921)]);
  });

  it('draws only emphasized points when too many are in view to tell markers apart', () => {
    const isEmphasized = new Array(1000).fill(false);
    isEmphasized[500] = true;

    expect(getMarkerPointIndices(range(1000), isEmphasized, [0, 999], 300)).toEqual([500]);
    expect(getMarkerPointIndices(range(1000), isEmphasized, [-Infinity, Infinity], 300)).toEqual([500]);
  });

  it('never draws a marker for a gap', () => {
    expect(getMarkerPointIndices([0, -1, 1], [false, false, false], [-5, 5])).toEqual([0, 2]);
  });
});

describe('getPointIndicesInRange', () => {
  it('returns the points within the range, including its ends, and skips gaps', () => {
    expect(getPointIndicesInRange([0, 1, -1, 2, 3, 4], 0.5, 3)).toEqual([1, 3, 4]);
  });

  it('returns no points for a range between two points', () => {
    expect(getPointIndicesInRange([0, 1, 2], 1.2, 1.8)).toEqual([]);
  });
});
