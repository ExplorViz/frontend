/**
 * How the runtime chart places times on its time axis.
 *
 * Times are milliseconds since the Unix epoch. The axis is to scale by default: a position on it is the time itself.
 * It can instead collapse the gaps, i.e. the time ranges without any Timestamp, to a short fixed width, so that
 * Timestamps which are far apart in time can be seen next to each other. Positions then no longer are times,
 * which is why the chart labels the axis itself, see `buildTimeTicks`.
 */

/** A time range without any Timestamp. */
export type TimelineGap = { from: number; to: number };

export type TimeScale = {
  toPosition(time: number): number;
  toTime(position: number): number;
  /** The gaps that are drawn shorter than they are, in order of time. Empty if the axis is to scale. */
  collapsedGaps: readonly TimelineGap[];
};

export const REAL_TIME_SCALE: TimeScale = {
  toPosition: (time) => time,
  toTime: (position) => position,
  collapsedGaps: [],
};

/** Index of the last element that is not greater than the value, -1 if there is none. The array is sorted. */
function findLastAtMost(sorted: readonly number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] <= value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low - 1;
}

/**
 * A time axis on which every gap takes the given width only. Time passes evenly within a gap, so that every
 * position still is a time. Gaps that are not longer than the width stay as they are.
 */
export function createCollapsedTimeScale(gaps: readonly TimelineGap[], collapsedGapMs: number): TimeScale {
  const collapsedGaps = gaps.filter((gap) => gap.to - gap.from > collapsedGapMs);
  if (collapsedGaps.length === 0) {
    return REAL_TIME_SCALE;
  }

  const gapFroms = collapsedGaps.map((gap) => gap.from);
  // Position at which each gap starts, which is its time less what the gaps before it are shortened by
  const gapPositions: number[] = [];
  let shortenedBy = 0;
  for (const gap of collapsedGaps) {
    gapPositions.push(gap.from - shortenedBy);
    shortenedBy += gap.to - gap.from - collapsedGapMs;
  }

  return {
    collapsedGaps,
    toPosition: (time) => {
      const index = findLastAtMost(gapFroms, time);
      if (index === -1) {
        return time;
      }
      const gap = collapsedGaps[index];
      if (time >= gap.to) {
        return gapPositions[index] + collapsedGapMs + (time - gap.to);
      }
      return gapPositions[index] + ((time - gap.from) / (gap.to - gap.from)) * collapsedGapMs;
    },
    toTime: (position) => {
      const index = findLastAtMost(gapPositions, position);
      if (index === -1) {
        return position;
      }
      const gap = collapsedGaps[index];
      const positionInGap = position - gapPositions[index];
      if (positionInGap >= collapsedGapMs) {
        return gap.to + (positionInGap - collapsedGapMs);
      }
      return gap.from + (positionInGap / collapsedGapMs) * (gap.to - gap.from);
    },
  };
}

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Distances between the labels of the time axis, which are round in local time. */
const TICK_STEPS = [
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500],
  ...[1, 2, 5, 10, 15, 30].map((seconds) => seconds * SECOND),
  ...[1, 2, 5, 10, 15, 30].map((minutes) => minutes * MINUTE),
  ...[1, 2, 3, 6, 12].map((hours) => hours * HOUR),
  ...[1, 2, 7, 14, 30, 90, 365].map((days) => days * DAY),
];

/** Labels closer to the one before them than this share of their usual distance are left out. */
const MIN_TICK_DISTANCE = 0.75;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** The first time at or after the given one that is a multiple of the step in local time. */
function alignToStep(time: number, step: number): number {
  if (step < DAY) {
    // A multiple of the step counted from local midnight, for all time zones with an offset of whole minutes
    const offset = new Date(time).getTimezoneOffset() * MINUTE;
    return Math.ceil((time - offset) / step) * step + offset;
  }
  const days = step / DAY;
  const date = new Date(time);
  let midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Days are counted by the calendar, as a day with a change of daylight saving time is not 24 hours long
  const dayNumber = () => Math.round(Date.UTC(midnight.getFullYear(), midnight.getMonth(), midnight.getDate()) / DAY);
  while (midnight.getTime() < time || dayNumber() % days !== 0) {
    midnight = new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() + 1);
  }
  return midnight.getTime();
}

function nextTick(time: number, step: number): number {
  if (step < DAY) {
    return time + step;
  }
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + step / DAY).getTime();
}

/**
 * Label of a time on the axis. Its second line gives what the first one leaves out, the date or the year,
 * where it differs from the label before.
 */
function formatTick(time: number, step: number, previousTime: number | undefined): string {
  const date = new Date(time);
  const previous = previousTime === undefined ? undefined : new Date(previousTime);
  const day = `${MONTHS[date.getMonth()]} ${date.getDate()}`;

  if (step >= DAY) {
    const isNewYear = !previous || previous.getFullYear() !== date.getFullYear();
    return isNewYear ? `${day}<br>${date.getFullYear()}` : day;
  }

  let label = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  // Labels between the round times, which follow a gap, are as exact as they need to be
  if (step < MINUTE || date.getSeconds() !== 0 || date.getMilliseconds() !== 0) {
    label += `:${pad(date.getSeconds())}`;
  }
  if (step < SECOND || date.getMilliseconds() !== 0) {
    label += `.${pad(date.getMilliseconds(), 3)}`;
  }
  const isNewDay = !previous || previous.toDateString() !== date.toDateString();
  return isNewDay ? `${label}<br>${day}, ${date.getFullYear()}` : label;
}

export type TimeTicks = { positions: number[]; labels: string[] };

/**
 * Labels of the time axis between two positions: round local times, about as many as asked for.
 * On an axis with collapsed gaps, the first Timestamp after a gap is labeled too, as the time jumps there.
 *
 * With a margin, there are also labels for that much of the axis to either side, e.g. for dragging the view.
 * The date is still named by the first label between the two positions.
 */
export function buildTimeTicks(
  scale: TimeScale,
  fromPosition: number,
  toPosition: number,
  count: number,
  margin = 0
): TimeTicks {
  if (!(toPosition > fromPosition) || count < 1) {
    return { positions: [], labels: [] };
  }

  // The gaps take hardly any room, so the distance between two labels is that of their positions
  const distance = (toPosition - fromPosition) / count;
  let step = TICK_STEPS.find((candidate) => candidate >= distance) ?? TICK_STEPS.at(-1)!;
  while (step < distance) {
    step *= 2;
  }

  const ticks: { time: number; position: number; followsGap: boolean }[] = [];
  const addTick = (time: number, followsGap: boolean) => {
    const position = scale.toPosition(time);
    const previous = ticks.at(-1);
    if (previous && position - previous.position < MIN_TICK_DISTANCE * step) {
      // Where the time jumps matters more than the round time just before it
      if (!followsGap || previous.followsGap) {
        return;
      }
      ticks.pop();
    }
    ticks.push({ time, position, followsGap });
  };

  const fromTime = scale.toTime(fromPosition - margin);
  const toTime = scale.toTime(toPosition + margin);
  const addTicksBetween = (from: number, to: number, followsGap: boolean) => {
    if (followsGap && from >= fromTime && from <= toTime) {
      addTick(from, true);
    }
    for (let time = alignToStep(Math.max(from, fromTime), step); time <= Math.min(to, toTime);) {
      addTick(time, false);
      time = nextTick(time, step);
    }
  };

  // The stretches of time between the gaps, which are the only ones that have round times worth a label
  let stretchFrom = -Infinity;
  let followsGap = false;
  for (const gap of scale.collapsedGaps) {
    if (gap.to <= fromTime) {
      stretchFrom = gap.to;
      followsGap = true;
      continue;
    }
    if (gap.from >= toTime) {
      break;
    }
    addTicksBetween(stretchFrom, gap.from, followsGap);
    stretchFrom = gap.to;
    followsGap = true;
  }
  addTicksBetween(stretchFrom, Infinity, followsGap);

  let previousTime: number | undefined;
  return {
    positions: ticks.map((tick) => tick.position),
    labels: ticks.map((tick) => {
      const label = formatTick(tick.time, step, tick.position < fromPosition ? tick.time : previousTime);
      previousTime = tick.position < fromPosition ? undefined : tick.time;
      return label;
    }),
  };
}
