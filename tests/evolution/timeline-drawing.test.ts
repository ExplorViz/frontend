// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  buildDrawing,
  buildFigure,
  type DrawingInput,
  findDrawnPoint,
  getLatestRange,
} from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/runtime/timeline-drawing';
import type { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import type { TimelineDataForCommit } from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import { getTimelineMetric } from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import { createTimeRangeSelection } from 'explorviz-frontend/src/utils/timeline/timeline-traces';

const SECOND = 1_000_000_000n;

/** A Timestamp that starts at the given second and lasts for ten seconds. */
const timestampAt = (second: number, spanCount: number, more: Partial<Timestamp> = {}): Timestamp => ({
  fromUnixNano: BigInt(second) * SECOND,
  toUnixNano: BigInt(second + 10) * SECOND,
  traceIds: [],
  spanCount,
  ...more,
});

const timeline = (timestamps: Timestamp[], more: Partial<TimelineDataForCommit> = {}): TimelineDataForCommit => ({
  timestamps,
  highlightedMarkerColor: 'blue',
  selectedTimestamps: [],
  applicationNameAndBranchNameToColorMap: new Map(),
  ...more,
});

const theme = { text: '#111', mutedText: '#666', border: '#ccc', surface: '#fff', primary: '#00f', danger: '#f00' };

const input = (timelines: [string, TimelineDataForCommit][], more: Partial<DrawingInput> = {}): DrawingInput => ({
  timelines: new Map(timelines),
  stars: { commits: [], timestamps: [] },
  debugTimestampIds: new Set(),
  metric: getTimelineMetric('spanCount'),
  bucketSizeMs: 10_000,
  showStarredOnly: false,
  collapsesGaps: false,
  theme,
  ...more,
});

// Two Timestamps, 100 seconds without one, and two more
const timestamps = [timestampAt(0, 5), timestampAt(10, 8), timestampAt(120, 3), timestampAt(130, 4)];

describe('buildDrawing', () => {
  it('draws one line per commit first, so that a point of the line leads back to its Timestamp', () => {
    const other = [timestampAt(200, 1)];
    const drawing = buildDrawing(
      input([
        ['abcdef1234', timeline(timestamps)],
        ['9876543210', timeline(other)],
      ])
    );

    expect(drawing.traces.slice(0, 2).map((trace) => trace.name)).toEqual(['abcdef1', '9876543']);
    expect(drawing.traces.slice(0, 2).map((trace) => trace.hoverinfo)).toEqual(['text', 'text']);
    expect(drawing.traces.slice(2).every((trace) => trace.hoverinfo === 'skip')).toBe(true);
    expect(drawing.layout.showlegend).toBe(true);

    // The line of the first commit: start and center of the first Timestamp, center of the second one, ...
    expect(findDrawnPoint(drawing, 0, 2)).toEqual({
      commitId: 'abcdef1234',
      point: expect.objectContaining({ timestamp: timestamps[1] }),
    });
    expect(findDrawnPoint(drawing, 1, 0)?.point.timestamp).toBe(other[0]);
    // The break of the line at the gap, and a trace that is not the line of a commit
    expect(findDrawnPoint(drawing, 0, 4)).toBeUndefined();
    expect(findDrawnPoint(drawing, 2, 0)).toBeUndefined();
  });

  it('keeps the value axis at the values, whatever is selected', () => {
    const range = (more: Partial<TimelineDataForCommit>) =>
      buildDrawing(input([['c', timeline(timestamps, more)]])).layout.yaxis.range;

    expect(range({})[0]).toBe(0);
    expect(range({})[1]).toBeCloseTo(8.8);
    expect(range({ selectedTimestamps: [timestamps[1]] })).toEqual(range({}));
    expect(range({ selectedTimestamps: createTimeRangeSelection(3_000, 12_000) })).toEqual(range({}));
  });

  it('draws the metric that is compared to in a panel of its own', () => {
    const withErrors = timestamps.map((timestamp, i) => ({ ...timestamp, errorSpanCount: i }));
    const drawing = buildDrawing(
      input([['c', timeline(withErrors)]], { comparedMetric: getTimelineMetric('errorSpanCount') })
    );

    expect(drawing.traces.map((trace) => trace.yaxis)).toEqual(['y', 'y', 'y2', 'y2']);
    expect(drawing.layout.yaxis2.title.text).toBe('Error spans');
    expect(drawing.layout.yaxis2.range[1]).toBeCloseTo(3.3);
    expect(drawing.traces[0].hovertext[0]).toContain('Requests: 5<br>Error spans: 0');
  });

  it('emphasizes the selected Timestamps, or the newest one without a selection', () => {
    const emphasized = (more: Partial<TimelineDataForCommit>) =>
      buildDrawing(input([['c', timeline(timestamps, more)]])).commits[0].markers;

    expect(emphasized({}).isEmphasized).toEqual([false, false, false, true]);
    const paused = emphasized({ selectedTimestamps: [timestamps[1]], highlightedMarkerColor: 'red' });
    expect(paused.isEmphasized).toEqual([false, true, false, false]);
    expect(paused.colors[1]).toBe(theme.danger);
    expect(paused.texts[1]).toBe('1');
  });

  it('draws starred Timestamps as stars, and only them if asked to', () => {
    const stars = {
      commits: [],
      timestamps: [
        { commitId: 'c', fromUnixNano: '10000000000', toUnixNano: '20000000000', note: 'a <b>', starredAt: 0 },
      ],
    };
    const drawing = buildDrawing(input([['c', timeline(timestamps)]], { stars }));

    expect(drawing.commits[0].markers.symbols).toEqual(['circle', 'star', 'circle', 'circle']);
    expect(drawing.traces[0].hovertext[2]).toContain('★ Starred: a &lt;b&gt;');

    const starredOnly = buildDrawing(input([['c', timeline(timestamps)]], { stars, showStarredOnly: true }));
    expect(starredOnly.commits[0].series.points.map((point) => point.timestamp)).toEqual([timestamps[1]]);
  });

  it('shades a selected time range from where it starts to where it ends', () => {
    const drawing = buildDrawing(
      input([['c', timeline(timestamps, { selectedTimestamps: createTimeRangeSelection(3_000, 12_000) })]])
    );

    expect(drawing.shapes).toHaveLength(1);
    expect(drawing.shapes[0]).toMatchObject({ x0: 3_000, x1: 12_000 });
    expect(buildDrawing(input([['c', timeline(timestamps, { selectedTimestamps: [timestamps[0]] })]])).shapes).toEqual(
      []
    );
  });

  it('places the Timestamps after a collapsed gap right behind it', () => {
    const toScale = buildDrawing(input([['c', timeline(timestamps)]]));
    const collapsed = buildDrawing(input([['c', timeline(timestamps)]], { collapsesGaps: true }));

    expect(toScale.gaps).toEqual([{ from: 20_000, to: 120_000 }]);
    expect(toScale.commits[0].positions).toEqual([5_000, 15_000, 125_000, 135_000]);
    // The gap is as wide as a Time Window
    expect(collapsed.commits[0].positions).toEqual([5_000, 15_000, 35_000, 45_000]);
    expect(collapsed.traces[0].x).toEqual([0, 5_000, 15_000, 20_000, null, 30_000, 35_000, 45_000, 50_000]);
  });
});

describe('buildFigure', () => {
  const drawing = buildDrawing(input([['c', timeline(timestamps)]], { collapsesGaps: true }));

  it('adds what depends on the visible part of the time axis', () => {
    const figure = buildFigure(drawing, [0, 140_000], 1_000);

    // On the axis with the collapsed gap, the 140 seconds take 50
    expect(figure.positions).toEqual([0, 50_000]);
    expect(figure.layout.xaxis.range).toEqual([0, 50_000]);
    expect(figure.layout.xaxis.tickvals.length).toBe(figure.layout.xaxis.ticktext.length);
    // The markers of the Timestamps on top of the traces of the drawing, and the band of the gap
    expect(figure.data).toHaveLength(drawing.traces.length + 1);
    expect(figure.data.at(-1).x).toEqual([5_000, 15_000, 35_000, 45_000]);
    expect(figure.layout.shapes).toHaveLength(1);
    expect(figure.layout.shapes[0]).toMatchObject({ x0: 20_000, x1: 30_000 });
    // Half a Time Window of 10 seconds, which is 200 pixels wide
    expect(figure.layout.hoverdistance).toBe(102);
  });

  it('has the same key as long as it looks the same', () => {
    const key = (visibleRange: [number, number], plotWidth = 1_000) =>
      buildFigure(drawing, visibleRange, plotWidth).key;

    expect(key([0, 140_000])).toBe(key([0, 140_000]));
    expect(key([0, 140_000])).not.toBe(key([0, 140_000], 500));
    expect(key([0, 140_000])).not.toBe(key([-600_000, 140_000]));
  });

  it('follows the newest Timestamp over collapsed gaps', () => {
    // 30 Time Windows back from the end of the newest Timestamp, of which the gap takes one
    expect(getLatestRange(drawing)).toEqual([140_000 - 100_000 + 10_000 - 300_000, 145_000]);
  });
});
