import { findTimestampStar, type LandscapeStars } from 'explorviz-frontend/src/stores/evolution/starred-points';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import type {
  TimelineDataForCommit,
  TimelineDataObject,
} from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import { getMarkerPointIndices } from 'explorviz-frontend/src/utils/timeline/timeline-marker-window';
import { formatTimelineMetricValue, TimelineMetric } from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import {
  buildTimeTicks,
  createCollapsedTimeScale,
  REAL_TIME_SCALE,
  TimelineGap,
  TimeScale,
  TimeTicks,
} from 'explorviz-frontend/src/utils/timeline/timeline-scale';
import {
  buildStepLine,
  buildTimelineSeries,
  findGaps,
  formatTimeWindow,
  formatUtcOffset,
  getFullRange,
  getLatestVisibleRange,
  getSelectedTimeRange,
  nanosToEpochMillis,
  StepLine,
  TimelinePoint,
  TimelineSeries,
} from 'explorviz-frontend/src/utils/timeline/timeline-traces';

/**
 * What the runtime chart gives to Plotly: the traces and the layout for the Timestamps of each commit.
 *
 * It is built in two steps. `buildDrawing` computes everything that does not depend on the visible part of the
 * time axis, which is costly for a Landscape with many Timestamps. `buildFigure` adds what does, and is called
 * again whenever the view is dragged or zoomed.
 */

const STARRED_MARKER_COLOR = '#e0a800';
const DEFAULT_MARKER_SIZE = 8;
const HIGHLIGHTED_MARKER_SIZE = 15;
const DEFAULT_MARKER_SYMBOL = 'circle';
const STARRED_MARKER_SYMBOL = 'star';
/** With more gaps than this near the view, they are too narrow to tell apart and only the line shows them. */
const MAX_GAPS_IN_VIEW = 300;
/** Smallest distance in pixels from which the mouse hovers a Timestamp, which is that of Plotly. */
const MIN_HOVER_DISTANCE_PX = 20;
/** Colors of the commits after the first one, which has the primary color of the application. */
const FURTHER_COMMIT_COLORS = ['#eb6834', '#1baf7a', '#6250d6'];
/** Width in pixels that a label of the time axis has room for. */
const TICK_DISTANCE_PX = 140;
/** Share of the largest value up to which the value axis reaches, which leaves room for the marker on top of it. */
const VALUE_AXIS_HEADROOM = 1.1;

/** Start and end, in milliseconds since the Unix epoch. */
export type TimeRange = [number, number];

/** Start and end on the time axis, see TimeScale. */
export type PositionRange = [number, number];

/** Colors of the application's theme, as Plotly understands them. */
export type TimelineTheme = {
  text: string;
  mutedText: string;
  border: string;
  surface: string;
  primary: string;
  danger: string;
};

/** A commit as it is drawn: its line with all Timestamps, and how each of them looks as a marker. */
export type DrawnCommit = {
  commitId: string;
  color: string;
  series: TimelineSeries;
  line: StepLine;
  /** Where the center of the Time Window of every point is on the time axis. */
  positions: number[];
  markers: {
    colors: string[];
    sizes: number[];
    symbols: string[];
    texts: string[];
    isEmphasized: boolean[];
  };
};

/** Everything of a drawing that does not depend on the visible part of the time axis. */
export type Drawing = {
  commits: DrawnCommit[];
  /** The lines of the commits come first, so that the trace of a commit has its index. */
  traces: any[];
  layout: any;
  /** The selected time ranges. */
  shapes: any[];
  theme: TimelineTheme;
  scale: TimeScale;
  /** Time ranges without a Timestamp of any commit. */
  gaps: TimelineGap[];
  /** Length of the Time Windows in milliseconds. */
  windowMs: number;
};

export type DrawingInput = {
  timelines: TimelineDataObject;
  stars: LandscapeStars;
  /** Start of the Timestamps that have a debug snapshot. */
  debugTimestampIds: ReadonlySet<bigint>;
  metric: TimelineMetric;
  /** Metric that is drawn in a panel of its own below the other one. */
  comparedMetric?: TimelineMetric;
  bucketSizeMs: number;
  /** Bounds (inclusive) for the value of the metric. Timestamps outside of them are not drawn. */
  minValue?: number;
  maxValue?: number;
  showStarredOnly: boolean;
  /** Whether time ranges without Timestamps are drawn at a short fixed width instead of to scale. */
  collapsesGaps: boolean;
  theme: TimelineTheme;
};

/** What Plotly draws for a visible part of the time axis. */
export type Figure = {
  data: any[];
  layout: any;
  positions: PositionRange;
  /** Differs from that of another figure of the same drawing if the two do not look the same. */
  key: string;
};

/**
 * Reads the colors of the theme from an element, because custom properties may refer to each other
 * and Plotly cannot resolve that.
 */
export function readTheme(element: HTMLElement): TimelineTheme {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  element.appendChild(probe);
  const resolve = (color: string) => {
    probe.style.color = color;
    return getComputedStyle(probe).color;
  };
  const theme = {
    text: resolve('var(--bs-body-color, #212529)'),
    mutedText: resolve('var(--bs-secondary-color, #6c757d)'),
    border: resolve('var(--bs-border-color, #adb5bd)'),
    surface: resolve('var(--bs-body-bg, #f8f9fa)'),
    primary: resolve('var(--bs-primary, #0d6efd)'),
    danger: resolve('var(--bs-danger, #dc3545)'),
  };
  probe.remove();
  return theme;
}

/** A color with another opacity, given as a computed one ("rgb(1, 2, 3)") or as "#rrggbb". */
function withOpacity(color: string, opacity: number): string {
  const hex = color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  const channels = hex ? hex.slice(1).map((channel) => Number.parseInt(channel, 16)) : color.match(/[\d.]+/g);
  if ((!hex && !color.startsWith('rgb')) || !channels || channels.length < 3) {
    return color;
  }
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${opacity})`;
}

/** Plotly renders hover text as HTML, so user-provided values must be escaped. */
function escapeHoverHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getCommitName(commitId: string): string {
  return commitId === CROSS_COMMIT_IDENTIFIER ? 'Cross-commit' : commitId.slice(0, 7);
}

/** The selection is red while the visualization is paused, and has the primary color while it is live. */
function getSelectionColor(timelineData: TimelineDataForCommit, theme: TimelineTheme): string {
  return timelineData.highlightedMarkerColor === 'red' ? theme.danger : theme.primary;
}

function formatValue(value: number | null): string {
  return value === null ? 'not recorded' : formatTimelineMetricValue(value);
}

function buildDrawnCommit(
  input: DrawingInput,
  commitId: string,
  commitIndex: number,
  scale: TimeScale
): DrawnCommit & { hoverTexts: string[] } {
  const { stars, metric, comparedMetric, theme } = input;
  const timelineData = input.timelines.get(commitId)!;
  const hasStars = stars.timestamps.length > 0;
  const hasSeveralCommits = input.timelines.size > 1;
  const color =
    commitIndex === 0 ? theme.primary : FURTHER_COMMIT_COLORS[(commitIndex - 1) % FURTHER_COMMIT_COLORS.length];

  const series = buildTimelineSeries(timelineData.timestamps, {
    metric,
    comparedMetric,
    bucketSizeMs: input.bucketSizeMs,
    minValue: input.minValue,
    maxValue: input.maxValue,
    isShown: input.showStarredOnly
      ? (timestamp) => findTimestampStar(stars, commitId, timestamp) !== undefined
      : undefined,
  });

  const selectedIds = timelineData.selectedTimestamps.map((timestamp) => timestamp.fromUnixNano);
  // Without a selection, the newest Timestamp is the one that is shown
  const newestId = selectedIds.length === 0 ? timelineData.timestamps.at(-1)?.fromUnixNano : undefined;

  const markers: DrawnCommit['markers'] = { colors: [], sizes: [], symbols: [], texts: [], isEmphasized: [] };
  const hoverTexts: string[] = [];

  for (const point of series.points) {
    const id = point.timestamp.fromUnixNano;
    const isDebugSnapshot = input.debugTimestampIds.has(id);
    let markerColor = isDebugSnapshot ? theme.text : color;
    let size = DEFAULT_MARKER_SIZE;
    let symbol = DEFAULT_MARKER_SYMBOL;
    let text = '';
    let isEmphasized = isDebugSnapshot;

    // Starred Timestamps are drawn as stars
    const star = hasStars ? findTimestampStar(stars, commitId, point.timestamp) : undefined;
    if (star) {
      markerColor = STARRED_MARKER_COLOR;
      size = HIGHLIGHTED_MARKER_SIZE;
      symbol = STARRED_MARKER_SYMBOL;
      isEmphasized = true;
    }

    const selectionIndex = selectedIds.indexOf(id);
    if (selectionIndex !== -1) {
      markerColor = getSelectionColor(timelineData, theme);
      size = HIGHLIGHTED_MARKER_SIZE;
      // A time range that starts and ends with a Timestamp is selected as these two
      text = (selectionIndex + 1).toString();
      isEmphasized = true;
    } else if (id === newestId) {
      size = HIGHLIGHTED_MARKER_SIZE;
      isEmphasized = true;
    }

    markers.colors.push(markerColor);
    markers.sizes.push(size);
    markers.symbols.push(symbol);
    markers.texts.push(text);
    markers.isEmphasized.push(isEmphasized);

    const hoverLines = [`<b>${formatTimeWindow(point)}</b>`, `${metric.label}: ${formatValue(point.value)}`];
    if (comparedMetric) {
      hoverLines.push(`${comparedMetric.label}: ${formatValue(point.comparedValue)}`);
    }
    if (hasSeveralCommits) {
      hoverLines.push(`Commit: ${escapeHoverHtml(getCommitName(commitId))}`);
    }
    if (star) {
      hoverLines.push(star.note ? `★ Starred: ${escapeHoverHtml(star.note)}` : '★ Starred');
    }
    hoverTexts.push(hoverLines.join('<br>'));
  }

  return {
    commitId,
    color,
    series,
    line: buildStepLine(series),
    positions: series.points.map((point) => scale.toPosition(point.center)),
    markers,
    hoverTexts,
  };
}

/** Shades the selected time range of each commit. */
function buildSelectedRangeShapes({ timelines, theme }: DrawingInput, scale: TimeScale) {
  return Array.from(timelines.values()).flatMap((timelineData) => {
    const selectedRange = getSelectedTimeRange(timelineData.selectedTimestamps);
    if (!selectedRange) {
      return [];
    }
    const color = getSelectionColor(timelineData, theme);
    return [
      {
        layer: 'below',
        type: 'rect',
        xref: 'x',
        yref: 'paper',
        x0: scale.toPosition(selectedRange.from),
        x1: scale.toPosition(selectedRange.to),
        y0: 0,
        y1: 1,
        fillcolor: withOpacity(color, 0.12),
        // Shows where exactly the range starts and ends, which may be within a Time Window
        line: { width: 1, color: withOpacity(color, 0.6) },
      },
    ];
  });
}

function buildLayout(
  { timelines, metric, comparedMetric, theme }: DrawingInput,
  maxValues: { value: number; comparedValue: number }
) {
  const hasSeveralCommits = timelines.size > 1;
  const axisStyle = {
    color: theme.mutedText,
    gridcolor: withOpacity(theme.text, 0.08),
    linecolor: theme.border,
    zerolinecolor: theme.border,
    tickfont: { size: 11 },
  };
  const valueAxis = (label: string, domain: [number, number], maxValue: number) => ({
    ...axisStyle,
    domain,
    // Zooming is along the time only, and the values start at zero so that their heights compare
    fixedrange: true,
    // Not left to Plotly, which makes room for the markers: the axis would change with the selection
    autorange: false,
    range: [0, maxValue > 0 ? maxValue * VALUE_AXIS_HEADROOM : 1],
    title: { text: label, font: { size: 12 }, standoff: 8 },
  });
  // The time zone at the newest Timestamp, as daylight saving time may differ along the axis
  const newestMillis = Math.max(
    0,
    ...Array.from(timelines.values()).map((timelineData) => {
      const newest = timelineData.timestamps.at(-1);
      return newest ? nanosToEpochMillis(newest.fromUnixNano) : 0;
    })
  );
  const timezoneOffset = new Date(newestMillis || Date.now()).getTimezoneOffset();

  return {
    // Dragging moves the visible part, dragging with Shift selects a time range (see useShiftDragSelection)
    dragmode: 'pan',
    // The Timestamp at the time of the mouse is hovered, at whatever height the mouse is
    hovermode: 'x',
    paper_bgcolor: 'rgba(0, 0, 0, 0)',
    plot_bgcolor: 'rgba(0, 0, 0, 0)',
    font: { color: theme.text },
    hoverlabel: { align: 'left' },
    margin: { l: 64, r: 44, t: hasSeveralCommits ? 28 : 8, b: 36, pad: 0 },
    showlegend: hasSeveralCommits,
    legend: { orientation: 'h', x: 1, xanchor: 'right', y: 1, yanchor: 'bottom' },
    // Names the time zone below the times of the axis, where the title of the axis would take a row of its own
    annotations: [
      {
        text: formatUtcOffset(timezoneOffset),
        xref: 'paper',
        yref: 'paper',
        x: 1,
        y: 0,
        xanchor: 'right',
        yanchor: 'top',
        yshift: -18,
        showarrow: false,
        font: { size: 11, color: theme.mutedText },
      },
    ],
    xaxis: {
      ...axisStyle,
      // Positions on the axis are not always times, so the axis is labeled by buildTimeTicks
      type: 'linear',
      tickmode: 'array',
      // A label at the edge of the chart is left out if there is no room for all of it
      ticklabeloverflow: 'hide past div',
      // Below the metric that is compared to, which is drawn under the selected one
      anchor: comparedMetric ? 'y2' : 'y',
      showspikes: true,
      spikemode: 'across',
      spikesnap: 'hovered data',
      spikethickness: 1,
      spikedash: 'dot',
      spikecolor: theme.mutedText,
    },
    // Two metrics have a panel each: on two axes in one panel, their heights would seem to compare
    yaxis: valueAxis(metric.label, comparedMetric ? [0.5, 1] : [0, 1], maxValues.value),
    ...(comparedMetric ? { yaxis2: valueAxis(comparedMetric.label, [0, 0.4], maxValues.comparedValue) } : {}),
  };
}

export function buildDrawing(input: DrawingInput): Drawing {
  const { timelines, metric, comparedMetric, bucketSizeMs } = input;
  const hasSeveralCommits = timelines.size > 1;

  const gaps = findGaps(
    Array.from(timelines.values()).map((timelineData) => timelineData.timestamps),
    bucketSizeMs
  );
  // A collapsed gap is as wide as a Time Window, which is narrow but still to be seen
  const scale = input.collapsesGaps ? createCollapsedTimeScale(gaps, bucketSizeMs) : REAL_TIME_SCALE;
  const toPositions = (times: (number | null)[]) =>
    times.map((time) => (time === null ? null : scale.toPosition(time)));

  const commits = Array.from(timelines.keys()).map((commitId, commitIndex) =>
    buildDrawnCommit(input, commitId, commitIndex, scale)
  );

  // Level over the Time Window of each Timestamp, see buildStepLine
  const stepTrace = (commit: DrawnCommit, line: StepLine, yaxis: string) => ({
    type: 'scatter',
    mode: 'lines',
    line: { shape: 'hvh', width: 2, color: commit.color },
    connectgaps: false,
    name: hasSeveralCommits ? getCommitName(commit.commitId) : metric.label,
    legendgroup: commit.commitId,
    showlegend: false,
    hoverinfo: 'skip',
    x: toPositions(line.x),
    y: line.y,
    yaxis,
  });
  // The area below a line, which makes its height easier to read. It has a trace of its own, see buildStepLine.
  const areaTrace = (commit: DrawnCommit, getValue: (point: TimelinePoint) => number | null, yaxis: string) => ({
    ...stepTrace(commit, buildStepLine(commit.series, getValue, true), yaxis),
    line: { shape: 'hvh', width: 0 },
    fill: 'tozeroy',
    fillcolor: withOpacity(commit.color, 0.14),
  });

  // Hovering and clicking act on these traces
  const lineTraces = commits.map((commit) => ({
    ...stepTrace(commit, commit.line, 'y'),
    showlegend: true,
    hoverinfo: 'text',
    hovertext: commit.line.pointIndices.map((pointIndex) => commit.hoverTexts[pointIndex] ?? ''),
  }));
  const areaTraces = commits.map((commit) => areaTrace(commit, (point) => point.value, 'y'));
  // The values of the metric that is compared to are part of the hover text of the lines above
  const comparedTraces = comparedMetric
    ? commits.flatMap((commit) => [
        stepTrace(
          commit,
          buildStepLine(commit.series, (point) => point.comparedValue),
          'y2'
        ),
        areaTrace(commit, (point) => point.comparedValue, 'y2'),
      ])
    : [];

  // Of all drawn Timestamps, so that the heights do not change with the part that is visible
  const maxValues = { value: 0, comparedValue: 0 };
  for (const { series } of commits) {
    for (const point of series.points) {
      maxValues.value = Math.max(maxValues.value, point.value ?? 0);
      maxValues.comparedValue = Math.max(maxValues.comparedValue, point.comparedValue ?? 0);
    }
  }

  return {
    commits,
    traces: [...lineTraces, ...areaTraces, ...comparedTraces],
    layout: buildLayout(input, maxValues),
    shapes: buildSelectedRangeShapes(input, scale),
    theme: input.theme,
    scale,
    gaps,
    windowMs: Math.max(bucketSizeMs, ...commits.map((commit) => commit.series.windowMs)),
  };
}

/**
 * Markers are drawn only for the Timestamps near the visible part of the time axis (and the emphasized ones),
 * in a trace of their own on top of each line trace, see `timeline-marker-window.ts`.
 */
function buildMarkerTraces({ commits, theme }: Drawing, visiblePositions: PositionRange) {
  const markerWindow: string[] = [];

  const markerTraces = commits.map(({ series, positions, markers }) => {
    const pointIndices = getMarkerPointIndices(positions, markers.isEmphasized, visiblePositions);
    markerWindow.push(`${pointIndices.length}:${pointIndices[0]}:${pointIndices.at(-1)}`);

    return {
      type: 'scatter',
      hoverinfo: 'skip',
      showlegend: false,
      marker: {
        color: pointIndices.map((i) => markers.colors[i]),
        size: pointIndices.map((i) => markers.sizes[i]),
        symbol: pointIndices.map((i) => markers.symbols[i]),
        opacity: 1,
        // Sets the markers apart from the line and from each other
        line: { color: theme.surface, width: 1.5 },
      },
      mode: 'markers+text',
      text: pointIndices.map((i) => markers.texts[i]),
      texttemplate: '%{text}',
      cliponaxis: false,
      textposition: 'middle center',
      textfont: { color: 'white', size: 10, family: 'Arial, sans-serif' },
      x: pointIndices.map((i) => positions[i]),
      // An emphasized Timestamp without a value is still marked, at the bottom
      y: pointIndices.map((i) => series.points[i].value ?? (markers.isEmphasized[i] ? 0 : null)),
    };
  });

  return { markerTraces, markerWindow: markerWindow.join('|') };
}

/** Gaps near the visible part of the time axis, as a band each. Like a marker, a band is an SVG element. */
function buildGapShapes({ gaps, scale, theme }: Drawing, [from, to]: PositionRange) {
  const width = to - from;
  const nearFrom = scale.toTime(from - width);
  const nearTo = scale.toTime(to + width);
  const gapsNearView = gaps.filter((gap) => gap.to >= nearFrom && gap.from <= nearTo);
  if (gapsNearView.length > MAX_GAPS_IN_VIEW) {
    return [];
  }
  // A collapsed gap is as wide as a Time Window, so its band is edged to tell it from a Timestamp without value
  const isCollapsed = scale.collapsedGaps.length > 0;
  return gapsNearView.map((gap) => ({
    layer: 'below',
    type: 'rect',
    xref: 'x',
    yref: 'paper',
    x0: scale.toPosition(gap.from),
    x1: scale.toPosition(gap.to),
    y0: 0,
    y1: 1,
    fillcolor: withOpacity(theme.text, isCollapsed ? 0.1 : 0.06),
    line: isCollapsed ? { width: 1, dash: 'dot', color: withOpacity(theme.text, 0.35) } : { width: 0 },
  }));
}

/**
 * Distance in pixels from which the mouse hovers a Timestamp: from anywhere above its Time Window,
 * however far the view is zoomed in.
 */
function getHoverDistance({ windowMs }: Drawing, [from, to]: PositionRange, plotWidth: number): number {
  const halfWindowPx = to > from ? ((windowMs / 2) * plotWidth) / (to - from) : 0;
  return Math.max(MIN_HOVER_DISTANCE_PX, Math.ceil(halfWindowPx) + 2);
}

/**
 * Labels of the time axis for a visible part of it, and for one width of the view to either side,
 * so that labels are there when the view starts to be dragged.
 */
export function buildAxisTicks({ scale }: Drawing, [from, to]: PositionRange, plotWidth: number): TimeTicks {
  return buildTimeTicks(scale, from, to, Math.max(2, Math.floor(plotWidth / TICK_DISTANCE_PX)), to - from);
}

/** What Plotly draws of a drawing while the given time range is visible in a plot of the given width. */
export function buildFigure(drawing: Drawing, visibleRange: TimeRange, plotWidth: number): Figure {
  const positions: PositionRange = [
    drawing.scale.toPosition(visibleRange[0]),
    drawing.scale.toPosition(visibleRange[1]),
  ];
  const { markerTraces, markerWindow } = buildMarkerTraces(drawing, positions);
  const gapShapes = buildGapShapes(drawing, positions);
  const hoverDistance = getHoverDistance(drawing, positions, plotWidth);
  const ticks = buildAxisTicks(drawing, positions, plotWidth);

  return {
    data: [...drawing.traces, ...markerTraces],
    layout: {
      ...drawing.layout,
      hoverdistance: hoverDistance,
      shapes: [...gapShapes, ...drawing.shapes],
      xaxis: {
        ...drawing.layout.xaxis,
        range: positions,
        autorange: false,
        tickvals: ticks.positions,
        ticktext: ticks.labels,
      },
    },
    positions,
    key: [
      markerWindow,
      `${gapShapes.length}:${gapShapes[0]?.x0}`,
      hoverDistance,
      `${ticks.positions.join(',')}:${ticks.labels.findIndex((label) => label.includes('<br>'))}`,
    ].join('|'),
  };
}

/** The Timestamp that a point of a trace stands for, as Plotly reports a hovered or clicked point. */
export function findDrawnPoint(
  drawing: Drawing,
  curveNumber: number,
  pointNumber: number
): { commitId: string; point: TimelinePoint } | undefined {
  const commit: DrawnCommit | undefined = drawing.commits[curveNumber];
  const point = commit?.series.points[commit.line.pointIndices[pointNumber]];
  return point ? { commitId: commit.commitId, point } : undefined;
}

/** The time range that is visible while the chart follows the newest Timestamp, undefined without Timestamps. */
export function getLatestRange({ commits, scale }: Drawing): TimeRange | undefined {
  return getLatestVisibleRange(
    commits.map((commit) => commit.series),
    scale
  );
}

/** The time range of all drawn Timestamps, undefined without Timestamps. */
export function getFullDrawnRange({ commits }: Drawing): TimeRange | undefined {
  return getFullRange(commits.map((commit) => commit.series));
}
