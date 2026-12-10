import { describe, expect, it } from 'vitest';
import type { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import {
  formatTimelineMetricValue,
  getSelectableTimelineMetrics,
  getTimelineMetric,
} from 'explorviz-frontend/src/utils/timeline/timeline-metrics';

const oldTimestamp: Timestamp = { fromUnixNano: 0n, toUnixNano: 10n, traceIds: ['a', 'b'], spanCount: 5 };
const timestamp: Timestamp = {
  ...oldTimestamp,
  errorSpanCount: 1,
  averageSpanDuration: 12.3456,
  logCount: 7,
  errorLogCount: 0,
  metricCount: 3,
  metricDataPointCount: 30,
};

const ids = (timestamps: Timestamp[], disabled: string[] = [], selected = 'spanCount' as const) =>
  getSelectableTimelineMetrics(timestamps, new Set(disabled), selected).map((metric) => metric.id);

describe('metrics of the runtime chart', () => {
  it('read their value from a Timestamp', () => {
    expect(getTimelineMetric('spanCount').read(timestamp)).toBe(5);
    expect(getTimelineMetric('traceCount').read(timestamp)).toBe(2);
    expect(getTimelineMetric('logCount').read(timestamp)).toBe(7);
    expect(getTimelineMetric('averageSpanDuration').read(timestamp)).toBe(12.3456);
  });

  it('have no value for a Timestamp that was loaded without them', () => {
    expect(getTimelineMetric('logCount').read(oldTimestamp)).toBeUndefined();
  });

  it('can be chosen if the loaded Timestamps have them', () => {
    expect(ids([timestamp])).toHaveLength(8);
    expect(ids([oldTimestamp])).toEqual(['spanCount', 'traceCount']);
    expect(ids([oldTimestamp, timestamp])).toHaveLength(8);
  });

  it('cannot be chosen while disabled, except for the requests and the selected metric', () => {
    const disabled = ['spanCount', 'traceCount', 'logCount', 'errorLogCount'];
    expect(ids([timestamp], disabled)).toEqual([
      'spanCount',
      'errorSpanCount',
      'averageSpanDuration',
      'metricCount',
      'metricDataPointCount',
    ]);
    expect(getSelectableTimelineMetrics([timestamp], new Set(disabled), 'logCount').map(({ id }) => id)).toContain(
      'logCount'
    );
  });

  it('show counts as they are and round durations', () => {
    expect(formatTimelineMetricValue(42)).toBe('42');
    expect(formatTimelineMetricValue(12.3456)).toBe('12.35');
    expect(formatTimelineMetricValue(null)).toBe('');
  });
});
