import { describe, expect, it } from 'vitest';
import type { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import { getTimelineMetric } from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import {
  buildStepLine,
  buildTimelineSeries,
  createTimeRangeSelection,
  findGaps,
  formatTime,
  formatTimeWindow,
  formatUtcOffset,
  getFullRange,
  getLatestVisibleRange,
  getSelectedTimeRange,
} from 'explorviz-frontend/src/utils/timeline/timeline-traces';
import { createCollapsedTimeScale } from 'explorviz-frontend/src/utils/timeline/timeline-scale';

const SECOND = 1_000_000_000n;

/** A Timestamp that starts at the given second and lasts for the given number of seconds. */
const timestampAt = (second: number, spanCount: number, windowSeconds = 10, more: Partial<Timestamp> = {}) =>
  ({
    fromUnixNano: BigInt(second) * SECOND,
    toUnixNano: BigInt(second + windowSeconds) * SECOND,
    traceIds: [],
    spanCount,
    ...more,
  }) satisfies Timestamp;

const options = {
  metric: getTimelineMetric('spanCount'),
  bucketSizeMs: 10_000,
};

describe('buildTimelineSeries', () => {
  it('places every Timestamp at its Time Window', () => {
    const { points } = buildTimelineSeries([timestampAt(0, 5), timestampAt(10, 7)], options);

    expect(points.map(({ from, center, to, value }) => ({ from, center, to, value }))).toEqual([
      { from: 0, center: 5_000, to: 10_000, value: 5 },
      { from: 10_000, center: 15_000, to: 20_000, value: 7 },
    ]);
  });
});

describe('findGaps', () => {
  it('finds gaps by the length of the Time Windows instead of a fixed interval', () => {
    const everyMinute = [timestampAt(0, 1, 60), timestampAt(60, 1, 60), timestampAt(180, 1, 60)];
    expect(findGaps([everyMinute], 60_000)).toEqual([{ from: 120_000, to: 180_000 }]);

    const everySecond = [timestampAt(0, 1, 1), timestampAt(1, 1, 1), timestampAt(5, 1, 1)];
    expect(findGaps([everySecond], 1_000)).toEqual([{ from: 2_000, to: 5_000 }]);
  });

  it('takes no time for a gap in which another commit has Timestamps', () => {
    const first = [timestampAt(0, 1), timestampAt(60, 1)];
    const second = [timestampAt(10, 1), timestampAt(20, 1), timestampAt(100, 1)];

    expect(findGaps([first, second], 10_000)).toEqual([
      { from: 30_000, to: 60_000 },
      { from: 70_000, to: 100_000 },
    ]);
    expect(findGaps([[], []], 10_000)).toEqual([]);
  });
});

describe('buildTimelineSeries with filters', () => {
  it('uses the bucket size for Timestamps without a Time Window', () => {
    const withoutWindow = { ...timestampAt(0, 1), toUnixNano: 0n };
    const { points, windowMs } = buildTimelineSeries([withoutWindow], { ...options, bucketSizeMs: 30_000 });

    expect(points[0].to).toBe(30_000);
    expect(windowMs).toBe(30_000);
  });

  it('has no value for a Timestamp that was loaded without the metric', () => {
    const { points } = buildTimelineSeries([timestampAt(0, 5), timestampAt(10, 5, 10, { logCount: 0 })], {
      ...options,
      metric: getTimelineMetric('logCount'),
      comparedMetric: getTimelineMetric('errorLogCount'),
    });

    expect(points.map((point) => point.value)).toEqual([null, 0]);
    expect(points.map((point) => point.comparedValue)).toEqual([null, null]);
  });

  it('hides Timestamps outside of the bounds', () => {
    const timestamps = [timestampAt(0, 5), timestampAt(10, 50), timestampAt(20, 6)];
    const { points } = buildTimelineSeries(timestamps, { ...options, maxValue: 10 });

    expect(points.map((point) => point.value)).toEqual([5, 6]);
    expect(buildTimelineSeries(timestamps, { ...options, minValue: 6 }).points.map((point) => point.value)).toEqual([
      50, 6,
    ]);
  });

  it('hides Timestamps that the further filter rejects', () => {
    const timestamps = [timestampAt(0, 5), timestampAt(10, 7)];
    const { points } = buildTimelineSeries(timestamps, { ...options, isShown: (timestamp) => timestamp.spanCount > 5 });

    expect(points.map((point) => point.timestamp)).toEqual([timestamps[1]]);
  });
});

describe('buildStepLine', () => {
  it('is level over every Time Window and reaches from the start of a run to its end', () => {
    const series = buildTimelineSeries([timestampAt(0, 5), timestampAt(10, 7)], options);

    expect(buildStepLine(series)).toEqual({
      x: [0, 5_000, 15_000, 20_000],
      y: [5, 5, 7, 7],
      pointIndices: [0, 0, 1, 1],
    });
  });

  it('is broken at gaps, hidden Timestamps and Timestamps without a value', () => {
    const atGap = buildTimelineSeries([timestampAt(0, 5), timestampAt(30, 7)], options);
    expect(buildStepLine(atGap)).toEqual({
      x: [0, 5_000, 10_000, null, 30_000, 35_000, 40_000],
      y: [5, 5, 5, null, 7, 7, 7],
      pointIndices: [0, 0, 0, -1, 1, 1, 1],
    });

    const withHidden = buildTimelineSeries([timestampAt(0, 5), timestampAt(10, 50), timestampAt(20, 6)], {
      ...options,
      maxValue: 10,
    });
    expect(buildStepLine(withHidden).y).toEqual([5, 5, 5, null, 6, 6, 6]);

    const withoutValue = buildTimelineSeries(
      [timestampAt(0, 1, 10, { logCount: 2 }), timestampAt(10, 1), timestampAt(20, 1, 10, { logCount: 3 })],
      { ...options, metric: getTimelineMetric('logCount') }
    );
    expect(buildStepLine(withoutValue).y).toEqual([2, 2, 2, null, 3, 3, 3]);
  });

  it('can start and end every run at zero, for the area below it', () => {
    const atGap = buildTimelineSeries([timestampAt(0, 5), timestampAt(30, 7)], options);

    expect(buildStepLine(atGap, (point) => point.value, true)).toMatchObject({
      x: [0, 0, 5_000, 10_000, 10_000, null, 30_000, 30_000, 35_000, 40_000, 40_000],
      y: [0, 5, 5, 5, 0, null, 0, 7, 7, 7, 0],
    });
  });

  it('is empty without Timestamps', () => {
    expect(buildStepLine({ points: [] })).toEqual({ x: [], y: [], pointIndices: [] });
  });
});

describe('visible time ranges', () => {
  const series = buildTimelineSeries(
    Array.from({ length: 100 }, (_, i) => timestampAt(i * 10, i)),
    options
  );

  it('follow the newest Timestamp with a fixed number of Time Windows', () => {
    expect(getLatestVisibleRange([series])).toEqual([1_000_000 - 30 * 10_000, 1_005_000]);
    expect(getLatestVisibleRange([])).toBeUndefined();
  });

  it('reach back over collapsed gaps', () => {
    const withGap = buildTimelineSeries([timestampAt(0, 1), timestampAt(1000, 1)], options);
    const scale = createCollapsedTimeScale([{ from: 10_000, to: 1_000_000 }], 10_000);

    // One Time Window after the gap, the gap as wide as one, and 28 more Time Windows before it
    expect(getLatestVisibleRange([withGap], scale)).toEqual([10_000 - 28 * 10_000, 1_015_000]);
  });

  it('cover all Timestamps of all commits', () => {
    const later = buildTimelineSeries([timestampAt(2000, 1)], options);
    expect(getFullRange([series, later])).toEqual([-5_000, 2_015_000]);
    expect(getFullRange([buildTimelineSeries([], options)])).toBeUndefined();
  });
});

describe('times of the runtime chart', () => {
  // In the time zone that the tests run in, as the chart shows local time
  const noon = new Date(2026, 11, 1, 12, 0, 0).getTime();

  it('are formatted as local time', () => {
    expect(formatTime(noon)).toBe('2026-12-01 12:00:00');
    expect(formatTime(noon + 250)).toBe('2026-12-01 12:00:00.250');
    expect(formatTime(NaN)).toBe('');
  });

  it('name a Time Window by its start and end', () => {
    expect(formatTimeWindow({ from: noon, to: noon + 10_000 })).toBe('2026-12-01 12:00:00 – 12:00:10');
    expect(formatTimeWindow({ from: noon, to: noon + 12 * 3_600_000 })).toBe(
      '2026-12-01 12:00:00 – 2026-12-02 00:00:00'
    );
  });

  it('name the time zone of the axis', () => {
    expect(formatUtcOffset(0)).toBe('UTC');
    expect(formatUtcOffset(-60)).toBe('UTC+1');
    expect(formatUtcOffset(-330)).toBe('UTC+5:30');
    expect(formatUtcOffset(480)).toBe('UTC−8');
  });
});

describe('selected time ranges', () => {
  it('start and end at any time', () => {
    const selection = createTimeRangeSelection(12_345, 3_210);

    expect(selection.map(({ fromUnixNano, toUnixNano }) => [fromUnixNano, toUnixNano])).toEqual([
      [3_210_000_000n, 3_210_000_000n],
      [12_345_000_000n, 12_345_000_000n],
    ]);
    expect(getSelectedTimeRange(selection)).toEqual({ from: 3_210, to: 12_345 });
  });

  it('include the Time Window of their last Timestamp', () => {
    expect(getSelectedTimeRange([timestampAt(10, 1), timestampAt(50, 1)])).toEqual({ from: 10_000, to: 60_000 });
  });

  it('take two Timestamps', () => {
    expect(getSelectedTimeRange([timestampAt(10, 1)])).toBeUndefined();
    expect(getSelectedTimeRange([])).toBeUndefined();
  });
});
