import { getMarkerPointIndices } from 'explorviz-frontend/src/utils/timeline/timeline-marker-window';
import { describe, expect, it } from 'vitest';

const range = (length: number) => Array.from({ length }, (_, i) => i);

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
});
