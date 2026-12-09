import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import { TimelineMetric } from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import { REAL_TIME_SCALE, TimelineGap, TimeScale } from 'explorviz-frontend/src/utils/timeline/timeline-scale';

/**
 * What the runtime chart draws, computed from the Timestamps of a commit.
 *
 * Times are milliseconds since the Unix epoch. Where they are on the time axis is up to `timeline-scale.ts`.
 */

const NANOSECONDS_PER_MILLISECOND = 1_000_000n;

/** Timestamps further apart than this share of a Time Window have a gap between them. */
const GAP_TOLERANCE = 0.5;

/** Number of Time Windows that are visible while the chart follows the newest Timestamp. */
export const DEFAULT_VISIBLE_WINDOWS = 30;

/** A Timestamp as drawn: its Time Window on the time axis and the values within it. */
export type TimelinePoint = {
  timestamp: Timestamp;
  /** Start of the Time Window, in milliseconds since the Unix epoch. */
  from: number;
  /** End of the Time Window, in milliseconds since the Unix epoch. */
  to: number;
  center: number;
  /** Null if the Timestamp was loaded without the metric, which differs from a value of zero. */
  value: number | null;
  /** Value of the metric that is compared to, null without one or if the Timestamp was loaded without it. */
  comparedValue: number | null;
};

export type TimelineSeries = {
  /** The Timestamps that are drawn, in order of time. */
  points: TimelinePoint[];
  /** Length of the Time Windows in milliseconds. */
  windowMs: number;
};

export type TimelineSeriesOptions = {
  metric: TimelineMetric;
  comparedMetric?: TimelineMetric;
  /** Length of a Time Window, for Timestamps that do not give one. */
  bucketSizeMs: number;
  /** Bounds (inclusive) for the value of the metric. Timestamps outside of them are not drawn. */
  minValue?: number;
  maxValue?: number;
  /** Further filter on the Timestamps to draw, e.g. only the starred ones. */
  isShown?(timestamp: Timestamp): boolean;
};

export function nanosToEpochMillis(unixNano: bigint): number {
  return Number(unixNano / NANOSECONDS_PER_MILLISECOND);
}

/** Names the time zone of the time axis, e.g. "UTC+1" for an offset of -60 as `Date.getTimezoneOffset` gives it. */
export function formatUtcOffset(timezoneOffsetMinutes: number): string {
  const minutesAhead = -timezoneOffsetMinutes;
  if (minutesAhead === 0) {
    return 'UTC';
  }
  const hours = Math.floor(Math.abs(minutesAhead) / 60);
  const minutes = Math.abs(minutesAhead) % 60;
  return `UTC${minutesAhead > 0 ? '+' : '−'}${hours}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function formatDate(epochMillis: number): string {
  const date = new Date(epochMillis);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatTimeOfDay(epochMillis: number): string {
  const date = new Date(epochMillis);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  const milliseconds = date.getMilliseconds();
  return milliseconds === 0 ? time : `${time}.${pad(milliseconds, 3)}`;
}

/** Local time, e.g. "2026-12-01 10:20:30", with milliseconds only if there are any. */
export function formatTime(epochMillis: number): string {
  if (!Number.isFinite(epochMillis)) {
    return '';
  }
  return `${formatDate(epochMillis)} ${formatTimeOfDay(epochMillis)}`;
}

/** E.g. "2026-12-01 10:20:30 – 10:20:40". The date is repeated only if the Time Window ends on another day. */
export function formatTimeWindow(point: Pick<TimelinePoint, 'from' | 'to'>): string {
  const end = formatDate(point.from) === formatDate(point.to) ? formatTimeOfDay(point.to) : formatTime(point.to);
  return `${formatTime(point.from)} – ${end}`;
}

function isWithinBounds(value: number | null, minValue?: number, maxValue?: number): boolean {
  if (minValue === undefined && maxValue === undefined) {
    return true;
  }
  // A Timestamp without the metric has no value that could be within bounds
  return value !== null && value >= (minValue ?? -Infinity) && value <= (maxValue ?? Infinity);
}

/** The Time Window of a Timestamp on the time axis. */
export function getTimeWindow(
  timestamp: Pick<Timestamp, 'fromUnixNano' | 'toUnixNano'>,
  bucketSizeMs: number
): { from: number; to: number } {
  const fromMillis = nanosToEpochMillis(timestamp.fromUnixNano);
  const givenWindowMs = nanosToEpochMillis(timestamp.toUnixNano) - fromMillis;
  return { from: fromMillis, to: fromMillis + (givenWindowMs > 0 ? givenWindowMs : bucketSizeMs) };
}

/** The Timestamps of a commit that are drawn, with their Time Windows and values. */
export function buildTimelineSeries(timestamps: readonly Timestamp[], options: TimelineSeriesOptions): TimelineSeries {
  const points: TimelinePoint[] = [];
  let windowMs = options.bucketSizeMs;

  for (const timestamp of timestamps) {
    const { from, to } = getTimeWindow(timestamp, options.bucketSizeMs);
    windowMs = to - from;

    const value = options.metric.read(timestamp) ?? null;
    if (isWithinBounds(value, options.minValue, options.maxValue) && (options.isShown?.(timestamp) ?? true)) {
      points.push({
        timestamp,
        from,
        to,
        center: from + windowMs / 2,
        value,
        comparedValue: options.comparedMetric?.read(timestamp) ?? null,
      });
    }
  }

  return { points, windowMs };
}

/**
 * The time ranges without a Timestamp of any commit, between the first and the last Timestamp.
 * They are those of all loaded Timestamps, also of the ones that a filter hides. The Timestamps of a commit
 * are in order of time.
 */
export function findGaps(timestampsOfCommits: readonly (readonly Timestamp[])[], bucketSizeMs: number): TimelineGap[] {
  const windows = timestampsOfCommits.flatMap((timestamps) =>
    timestamps.map((timestamp) => getTimeWindow(timestamp, bucketSizeMs))
  );
  if (timestampsOfCommits.filter((timestamps) => timestamps.length > 0).length > 1) {
    windows.sort((a, b) => a.from - b.from);
  }

  const gaps: TimelineGap[] = [];
  let coveredTo = -Infinity;
  let previousWindowMs = bucketSizeMs;
  for (const { from, to } of windows) {
    if (Number.isFinite(coveredTo) && from - coveredTo > GAP_TOLERANCE * previousWindowMs) {
      gaps.push({ from: coveredTo, to: from });
    }
    if (to > coveredTo) {
      coveredTo = to;
      previousWindowMs = to - from;
    }
  }
  return gaps;
}

/**
 * A selected time range that does not start and end with a Timestamp. Like any time range, it is selected as
 * two Timestamps, which here are without a Time Window and mark the start and the end.
 */
export function createTimeRangeSelection(from: number, to: number): Timestamp[] {
  const mark = (time: number): Timestamp => {
    const unixNano = BigInt(Math.round(time)) * NANOSECONDS_PER_MILLISECOND;
    return { fromUnixNano: unixNano, toUnixNano: unixNano, traceIds: [], spanCount: 0 };
  };
  return [mark(Math.min(from, to)), mark(Math.max(from, to))];
}

/**
 * The time range that two or more selected Timestamps stand for: from the start of the first one to the end
 * of the Time Window of the last one, which is its start if it has no Time Window.
 */
export function getSelectedTimeRange(
  selectedTimestamps: readonly Timestamp[]
): { from: number; to: number } | undefined {
  if (selectedTimestamps.length < 2) {
    return undefined;
  }
  let from = selectedTimestamps[0].fromUnixNano;
  let to = from;
  for (const { fromUnixNano, toUnixNano } of selectedTimestamps) {
    from = fromUnixNano < from ? fromUnixNano : from;
    const end = toUnixNano > fromUnixNano ? toUnixNano : fromUnixNano;
    to = end > to ? end : to;
  }
  return { from: nanosToEpochMillis(from), to: nanosToEpochMillis(to) };
}

/**
 * Vertices of a line that Plotly draws with the shape "hvh": it is level over the Time Window of every point
 * and steps at the border to the next one, as a value counts for a whole Time Window and not for an instant.
 */
export type StepLine = {
  x: (number | null)[];
  y: (number | null)[];
  /** Index of the point that a vertex belongs to, -1 for the break between two runs. */
  pointIndices: number[];
};

/**
 * The line is broken wherever Timestamps do not follow each other directly: at gaps, at Timestamps that
 * a filter hides and at Timestamps without a value.
 *
 * Plotly fills the area below a line across its breaks. For a line that is only there to be filled,
 * every run therefore starts and ends at zero (`startsRunsAtZero`).
 */
export function buildStepLine(
  series: Pick<TimelineSeries, 'points'>,
  getValue: (point: TimelinePoint) => number | null = (point) => point.value,
  startsRunsAtZero = false
): StepLine {
  const line: StepLine = { x: [], y: [], pointIndices: [] };
  const addVertex = (x: number | null, y: number | null, pointIndex: number) => {
    line.x.push(x);
    line.y.push(y);
    line.pointIndices.push(pointIndex);
  };

  let previous: TimelinePoint | undefined;
  let previousIndex = -1;

  const endRun = () => {
    if (previous) {
      addVertex(previous.to, getValue(previous), previousIndex);
      if (startsRunsAtZero) {
        addVertex(previous.to, 0, previousIndex);
      }
      addVertex(null, null, -1);
      previous = undefined;
    }
  };

  series.points.forEach((point, pointIndex) => {
    const value = getValue(point);
    if (value === null) {
      endRun();
      return;
    }
    const followsPrevious =
      previous !== undefined && point.from - previous.to <= GAP_TOLERANCE * (point.to - point.from);
    if (!followsPrevious) {
      endRun();
      if (startsRunsAtZero) {
        addVertex(point.from, 0, pointIndex);
      }
      addVertex(point.from, value, pointIndex);
    }
    addVertex(point.center, value, pointIndex);
    previous = point;
    previousIndex = pointIndex;
  });
  endRun();

  // Without the break after the last run
  line.x.pop();
  line.y.pop();
  line.pointIndices.pop();
  return line;
}

/**
 * The time range that is visible while the chart follows the newest Timestamp, undefined without Timestamps.
 * It has room for a fixed number of Time Windows, which on an axis with collapsed gaps reach further back in time.
 */
export function getLatestVisibleRange(
  seriesOfCommits: readonly TimelineSeries[],
  scale: TimeScale = REAL_TIME_SCALE
): [number, number] | undefined {
  let newestTo = -Infinity;
  let windowMs = 0;
  for (const series of seriesOfCommits) {
    const newest = series.points.at(-1);
    if (newest && newest.to > newestTo) {
      newestTo = newest.to;
      windowMs = series.windowMs;
    }
  }
  if (!Number.isFinite(newestTo)) {
    return undefined;
  }
  // Half a Time Window of room, so that the marker of the newest Timestamp is not cut off
  return [scale.toTime(scale.toPosition(newestTo) - DEFAULT_VISIBLE_WINDOWS * windowMs), newestTo + windowMs / 2];
}

/** The time range of all drawn Timestamps, undefined without Timestamps. */
export function getFullRange(seriesOfCommits: readonly TimelineSeries[]): [number, number] | undefined {
  let from = Infinity;
  let to = -Infinity;
  let windowMs = 0;
  for (const series of seriesOfCommits) {
    const first = series.points[0];
    const last = series.points.at(-1);
    if (first && last) {
      from = Math.min(from, first.from);
      to = Math.max(to, last.to);
      windowMs = Math.max(windowMs, series.windowMs);
    }
  }
  if (!Number.isFinite(from)) {
    return undefined;
  }
  return [from - windowMs / 2, to + windowMs / 2];
}
