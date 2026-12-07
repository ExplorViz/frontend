import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';

/**
 * A number on the telemetry of a whole Landscape within the Time Window of a Timestamp, which the runtime
 * chart can show over time. The ids are those of the Telemetry Metrics of Buildings, and of their settings.
 */
export type TimelineMetric = {
  id: TimelineMetricId;
  label: string;
  /** Undefined if the Timestamp was loaded without the metric, e.g. from an older Snapshot. */
  read(timestamp: Timestamp): number | undefined;
  /** Value to draw, which is zero for a Timestamp without the metric. */
  getValue(timestamp: Timestamp): number;
};

export type TimelineMetricId =
  | 'spanCount'
  | 'traceCount'
  | 'errorSpanCount'
  | 'averageSpanDuration'
  | 'logCount'
  | 'errorLogCount'
  | 'metricCount'
  | 'metricDataPointCount';

/** Every Timestamp has it, and it is what the runtime chart has always shown. */
export const DEFAULT_TIMELINE_METRIC: TimelineMetricId = 'spanCount';

function metric(id: TimelineMetricId, label: string, read: TimelineMetric['read']): TimelineMetric {
  return { id, label, read, getValue: (timestamp) => read(timestamp) ?? 0 };
}

export const TIMELINE_METRICS: readonly TimelineMetric[] = [
  metric('spanCount', 'Requests', (timestamp) => timestamp.spanCount),
  metric('traceCount', 'Traces', (timestamp) => timestamp.traceIds.length),
  metric('errorSpanCount', 'Error spans', (timestamp) => timestamp.errorSpanCount),
  metric('averageSpanDuration', 'Avg. span duration (ms)', (timestamp) => timestamp.averageSpanDuration),
  metric('logCount', 'Logs', (timestamp) => timestamp.logCount),
  metric('errorLogCount', 'Error logs', (timestamp) => timestamp.errorLogCount),
  metric('metricCount', 'Runtime metrics', (timestamp) => timestamp.metricCount),
  metric('metricDataPointCount', 'Metric data points', (timestamp) => timestamp.metricDataPointCount),
];

export function getTimelineMetric(id: TimelineMetricId): TimelineMetric {
  return TIMELINE_METRICS.find((candidate) => candidate.id === id) ?? TIMELINE_METRICS[0];
}

/**
 * Metrics to choose from: those that the user has not disabled and that the loaded Timestamps have.
 * The default and the selected metric are always listed.
 */
export function getSelectableTimelineMetrics(
  timestamps: readonly Timestamp[],
  disabledMetrics: ReadonlySet<string>,
  selectedMetricId: TimelineMetricId
): TimelineMetric[] {
  return TIMELINE_METRICS.filter(
    ({ id, read }) =>
      id === DEFAULT_TIMELINE_METRIC ||
      id === selectedMetricId ||
      (!disabledMetrics.has(id) && timestamps.some((timestamp) => read(timestamp) !== undefined))
  );
}

/** Counts are shown as they are, fractional values (durations) with two decimals at most. */
export function formatTimelineMetricValue(value: number | null): string {
  if (value === null) {
    return '';
  }
  return Number.isInteger(value) ? value.toString() : (Math.round(value * 100) / 100).toString();
}
