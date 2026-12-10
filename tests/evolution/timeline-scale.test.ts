import { describe, expect, it } from 'vitest';
import {
  buildTimeTicks,
  createCollapsedTimeScale,
  REAL_TIME_SCALE,
} from 'explorviz-frontend/src/utils/timeline/timeline-scale';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('createCollapsedTimeScale', () => {
  const scale = createCollapsedTimeScale(
    [
      { from: 100, to: 1_100 },
      { from: 2_000, to: 2_050 },
      { from: 3_000, to: 13_000 },
    ],
    100
  );

  it('draws every gap at the given width and the time between gaps to scale', () => {
    expect(scale.toPosition(50)).toBe(50);
    expect(scale.toPosition(100)).toBe(100);
    expect(scale.toPosition(600)).toBe(150);
    expect(scale.toPosition(1_100)).toBe(200);
    expect(scale.toPosition(1_500)).toBe(600);
    expect(scale.toPosition(3_000)).toBe(2_100);
    expect(scale.toPosition(13_000)).toBe(2_200);
    expect(scale.toPosition(13_500)).toBe(2_700);
  });

  it('keeps gaps that are not longer than the width', () => {
    expect(scale.collapsedGaps).toHaveLength(2);
    expect(scale.toPosition(2_050) - scale.toPosition(2_000)).toBe(50);
  });

  it('gives the time of every position', () => {
    for (const time of [-500, 0, 100, 350, 1_100, 1_234, 2_025, 3_000, 8_000, 13_000, 99_999]) {
      expect(scale.toTime(scale.toPosition(time))).toBeCloseTo(time, 6);
    }
  });

  it('is to scale without gaps to collapse', () => {
    expect(createCollapsedTimeScale([], 100)).toBe(REAL_TIME_SCALE);
    expect(createCollapsedTimeScale([{ from: 0, to: 50 }], 100)).toBe(REAL_TIME_SCALE);
  });
});

describe('buildTimeTicks', () => {
  // In the time zone that the tests run in, as the chart shows local time
  const tenOClock = new Date(2026, 11, 1, 10, 0, 0).getTime();

  it('labels round local times and names the date once', () => {
    const { positions, labels } = buildTimeTicks(REAL_TIME_SCALE, tenOClock + 30_000, tenOClock + 5 * MINUTE, 5);

    expect(positions).toEqual([1, 2, 3, 4, 5].map((minutes) => tenOClock + minutes * MINUTE));
    expect(labels).toEqual(['10:01<br>Dec 1, 2026', '10:02', '10:03', '10:04', '10:05']);
  });

  it('is as exact as the distance between labels asks for', () => {
    expect(buildTimeTicks(REAL_TIME_SCALE, tenOClock, tenOClock + 20_000, 2).labels).toEqual([
      '10:00:00<br>Dec 1, 2026',
      '10:00:10',
      '10:00:20',
    ]);
    expect(buildTimeTicks(REAL_TIME_SCALE, tenOClock, tenOClock + 1_000, 2).labels).toEqual([
      '10:00:00.000<br>Dec 1, 2026',
      '10:00:00.500',
      '10:00:01.000',
    ]);
  });

  it('names the date where the day changes', () => {
    const elevenAtNight = new Date(2026, 11, 1, 23, 0, 0).getTime();

    expect(buildTimeTicks(REAL_TIME_SCALE, elevenAtNight, elevenAtNight + 2 * HOUR, 2).labels).toEqual([
      '23:00<br>Dec 1, 2026',
      '00:00<br>Dec 2, 2026',
      '01:00',
    ]);
  });

  it('labels days at local midnight', () => {
    const { positions, labels } = buildTimeTicks(REAL_TIME_SCALE, tenOClock, tenOClock + 72 * HOUR, 3);

    expect(positions).toEqual([2, 3, 4].map((day) => new Date(2026, 11, day).getTime()));
    expect(labels).toEqual(['Dec 2<br>2026', 'Dec 3', 'Dec 4']);
  });

  it('labels the first time after a collapsed gap, and no times within gaps', () => {
    // Timestamps until 10:02:30 and again from 14:07:10 on
    const gap = { from: tenOClock + 2.5 * MINUTE, to: tenOClock + 4 * HOUR + 7 * MINUTE + 10_000 };
    const scale = createCollapsedTimeScale([gap], 10_000);
    const { positions, labels } = buildTimeTicks(
      scale,
      scale.toPosition(tenOClock),
      scale.toPosition(gap.to + 2 * MINUTE),
      5
    );

    expect(labels).toEqual(['10:00<br>Dec 1, 2026', '10:01', '14:07:10', '14:08', '14:09']);
    expect(positions[2] - positions[1]).toBe(100_000);
  });

  it('prefers the time after a gap to a round time right before it', () => {
    const gap = { from: tenOClock + 3 * MINUTE + 10_000, to: tenOClock + 2 * HOUR + 3 * MINUTE + 20_000 };
    const scale = createCollapsedTimeScale([gap], 10_000);
    const { labels } = buildTimeTicks(scale, scale.toPosition(tenOClock), scale.toPosition(gap.to + 2 * MINUTE), 6);

    expect(labels).toEqual(['10:00<br>Dec 1, 2026', '10:01', '10:02', '12:03:20', '12:05']);
  });

  it('has labels for a margin to either side, and names the date within the two positions', () => {
    const { positions, labels } = buildTimeTicks(REAL_TIME_SCALE, tenOClock, tenOClock + 2 * MINUTE, 2, 2 * MINUTE);

    expect(positions[0]).toBe(tenOClock - 2 * MINUTE);
    expect(labels).toEqual(['09:58', '09:59', '10:00<br>Dec 1, 2026', '10:01', '10:02', '10:03', '10:04']);
  });

  it('has no labels for an empty part of the axis', () => {
    expect(buildTimeTicks(REAL_TIME_SCALE, 10, 10, 5)).toEqual({ positions: [], labels: [] });
  });
});
