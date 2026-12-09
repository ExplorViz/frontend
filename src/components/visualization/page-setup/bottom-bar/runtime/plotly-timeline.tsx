import { isSecondaryClick } from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/starred/is-secondary-click';
import StarPointMenu, {
  StarPointMenuTarget,
} from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/starred/star-point-menu';
import StarredPointsDropdown, {
  StarredPointListItem,
} from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/starred/starred-points-dropdown';
import { LeftPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/left-panel-context';
import useDisabledMetrics from 'explorviz-frontend/src/hooks/useDisabledMetrics';
import { usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useDebugSnapshotRepositoryStore } from 'explorviz-frontend/src/stores/repos/debug-snapshot-repository';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import {
  findTimestampForStar,
  findTimestampStar,
  getCurrentLandscapeStars,
  getCurrentLandscapeTokenValue,
  StarredTimestamp,
  useLandscapeStars,
  useStarredPointsStore,
} from 'explorviz-frontend/src/stores/evolution/starred-points';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import { nanosecondsToMilliseconds } from 'explorviz-frontend/src/utils/landscape-http-request-util';
import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import { TimelineDataObject } from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import {
  DEFAULT_TIMELINE_METRIC,
  formatTimelineMetricValue,
  getSelectableTimelineMetrics,
  getTimelineMetric,
  TimelineMetricId,
} from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import {
  getCategoryIndices,
  getMarkerPointIndices,
  getPointIndicesInRange,
} from 'explorviz-frontend/src/utils/timeline/timeline-marker-window';
import Plotly from 'plotly.js-dist';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'react-bootstrap';
import { create } from 'zustand';
import * as THREE from 'three';
// const Plotly = require('plotly.js-dist');

export interface IMarkerStates {
  [timestampId: string]: {
    color: string;
    size: number;
    text: string;
    symbol: string;
    /** Hover line describing the star on this Timestamp, if it has one. */
    starText: string;
    emberModel: Timestamp;
  };
}

const MAX_TIMESTAMP_SELECTION = 1;
const STARRED_MARKER_COLOR = '#e0a800';
const STARRED_MIN_SIZE = 15;
const DEFAULT_MARKER_SYMBOL = 'circle';
const STARRED_MARKER_SYMBOL = 'star';
/** Same distance from which on Plotly treats a mouse movement as a drag instead of a click. */
const MIN_DRAG_SELECTION_PX = 8;
/** Bucket size that is applied if the entered one is not a number greater than 0. */
const DEFAULT_BUCKET_SIZE_MS = 10000;

type TimestampStarMenuState = StarPointMenuTarget & { commitId: string; timestamp: Timestamp };

function getStarredTimestampKey(star: Pick<StarredTimestamp, 'commitId' | 'fromUnixNano'>): string {
  return `${star.commitId}\u0000${star.fromUnixNano}`;
}

/** Category label of a Timestamp on the x-axis, e.g. "2026-12-01<br>10:20:30". */
function getTimestampTickLabel(timestampEpochNanos: bigint) {
  // Convert nanoseconds to milliseconds for Date object
  const timestampEpochMillis = nanosecondsToMilliseconds(timestampEpochNanos);

  if (isNaN(timestampEpochMillis)) {
    return '';
  }

  const timestampDate = new Date(timestampEpochMillis);

  if (isNaN(timestampDate.getTime())) {
    return '';
  }

  return timestampDate.toISOString().replace('T', '<br>').replace('.000Z', '');
}

/** Plotly renders hover text as HTML, so user-provided values must be escaped. */
function escapeHoverHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const useTimelineMetricStore = create<{ selectedMetricId: TimelineMetricId }>(() => ({
  selectedMetricId: DEFAULT_TIMELINE_METRIC,
}));

interface PlotlyTimelineArgs {
  timelineDataObject: TimelineDataObject;
  clicked(selectedTimestamps: Map<string, Timestamp[]>): void;
}

export default function PlotlyTimeline({ timelineDataObject, clicked }: PlotlyTimelineArgs) {
  //#region Store picks

  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const landscapeTokenToDebugSnapshotMap = useDebugSnapshotRepositoryStore(
    (state) => state.landscapeTokenToDebugSnapshotMap
  );

  const debugSnapshots = Array.from(landscapeTokenToDebugSnapshotMap.get(landscapeToken?.value ?? '')?.values() ?? []);

  const timelineUpdateVersion = useRenderingServiceStore((state) => state.timelineUpdateVersion);

  //#endregion

  //#region Refs and Effects

  const markerStateMap = useRef<Map<string, IMarkerStates>>(new Map());
  const setSelectedTimestamps = useTimestampStore((state) => state.setSelectedTimestamps);
  const resetSelectedTimestamps = useTimestampStore((state) => state.resetSelectedTimestamps);

  const oldPlotlySlidingWindow = useRef({ min: 0, max: 0 });
  const userSlidingWindow = useRef<any>(null);
  // Set when the Timestamps are replaced, as the visible part then refers to positions that no longer exist
  const discardsSlidingWindow = useRef(false);

  const timelineDiv = useRef<any>(null);
  const plotlyDivRef = useRef<HTMLDivElement>(null);
  const plotlyDivDummyRef = useRef<HTMLDivElement>(null);

  const plotlyTimestampsWithoutNullValues = useRef<any>(null);

  // One line trace per commit with all its Timestamps, as last given to Plotly
  const lineTraces = useRef<any[]>([]);
  const drawnMarkerWindow = useRef<string>('');

  // Bounds (inclusive) for the values of the selected metric
  const minValueFilter = useRef<number>(0);
  const maxValueFilter = useRef<number>(Number.MAX_SAFE_INTEGER);

  // Kept across switching between the charts of the bottom bar
  const selectedMetricId = useTimelineMetricStore((state) => state.selectedMetricId);
  // Read by the Plotly listeners, which are set up during an earlier render
  const selectedMetricRef = useRef(getTimelineMetric(selectedMetricId));
  const disabledMetrics = useDisabledMetrics();

  const defaultMarkerColor = useRef<string>('#1f77b4');
  const debugSnapshotMarkerColor = useRef<string>('#000000');
  const defaultMarkerSize = useRef<number>(8);
  const highlightedMarkerSize = useRef<number>(15);

  const renderingServiceVisualizationPaused = useRenderingServiceStore((state) => state._visualizationPaused);
  const bucketSize = useTimestampPollingStore((state) => state.bucketSize);
  const setBucketSize = useTimestampPollingStore((state) => state.setBucketSize);
  const restartPolling = useTimestampPollingStore((state) => state.restartPolling);

  const [localBucketSize, setLocalBucketSize] = useState(String(bucketSize));

  const landscapeStars = useLandscapeStars();
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const showStarredOnlyRef = useRef(false);
  const [starMenu, setStarMenu] = useState<TimestampStarMenuState | null>(null);

  // Set right after a drag selection, as Plotly reports the end of that drag as a click
  const hasJustDragSelected = useRef(false);

  const showDummyTimeline = (() => {
    if (!timelineDataObject || timelineDataObject.size === 0) {
      return true;
    }

    for (const [, data] of timelineDataObject) {
      if (data.timestamps.length > 0) {
        return false;
      }
    }
    return true;
  })();

  // #endregion

  const getHighlightedMarkerColorForCommitId = (commitId: string) => {
    const timelineDataForCommit = timelineDataObject.get(commitId);
    return timelineDataForCommit?.highlightedMarkerColor || 'red';
  };

  const getSelectedTimestampsForCommitId = (commitId: string) => {
    const timelineDataForCommit = timelineDataObject.get(commitId);
    return timelineDataForCommit?.selectedTimestamps;
  };

  const getTimestampsForCommitIndex = (index: number) => {
    return getTimestampsForCommitId(getCommitIdBasedForMapIndex(index));
  };

  const getTimestampsForCommitId = (commitId: string) => {
    const timelineDataForCommit = timelineDataObject.get(commitId);
    return timelineDataForCommit?.timestamps;
  };

  const getCommitIdBasedForMapIndex = (index: number) => {
    return Array.from(timelineDataObject.keys())[index];
  };

  // #endregion

  // #region Div Events
  const handleMouseEnter = () => {
    // if user hovers over plotly, save his
    // sliding window, so that updating the
    // plot won't modify his current viewport
    const plotlyDiv = timelineDiv.current;
    if (plotlyDiv && plotlyDiv.layout) {
      userSlidingWindow.current = plotlyDiv.layout;
    }
  };

  const handleMouseLeave = () => {
    //userSlidingWindow = null;
  };

  const setupPlotlyTimelineChart = (plotlyDiv: any) => {
    timelineDiv.current = plotlyDiv;
    discardSlidingWindowIfOutdated();

    updateMarkerStates();

    if (timelineDataObject.size === 1 && getTimestampsForCommitIndex(0)?.length === 0) {
      createDummyTimeline();
      return;
    }

    const data: any[] = [];
    let shapes: any[] = [];
    let plotlyTimestampsWithoutNullValuesTemp: number = 0;

    for (const [gitCommitId, timelineDataForCommit] of timelineDataObject.entries()) {
      // init inner representation of selected timestamps
      // timestamps might be selected upon first rendering

      setSelectedTimestamps(timelineDataForCommit.selectedTimestamps, gitCommitId);

      const trace = buildPlotlyDataObjectForCommit(
        timelineDataForCommit.timestamps,
        markerStateMap.current.get(gitCommitId) || {},
        gitCommitId
      );

      data.push(trace);

      plotlyTimestampsWithoutNullValuesTemp += trace.x.filter((x: any) => !!x).length;

      shapes = [...shapes, ...trace.shapes];
    }

    plotlyTimestampsWithoutNullValues.current = plotlyTimestampsWithoutNullValuesTemp;

    let layout = userSlidingWindow.current
      ? userSlidingWindow.current
      : getPlotlyLayoutObject(
          plotlyTimestampsWithoutNullValues.current - 30,
          plotlyTimestampsWithoutNullValues.current
        );

    oldPlotlySlidingWindow.current = {
      min: plotlyTimestampsWithoutNullValues.current - 30,
      max: plotlyTimestampsWithoutNullValues.current,
    };

    layout = { ...layout, shapes: [...shapes, ...getSelectedRangeShapes(data)] };

    plotTimeline(Plotly.newPlot, data, layout);

    setupPlotlyListener();
  };

  const setupPlotlyListener = () => {
    const dragLayer: any = document.getElementsByClassName('nsewdrag')[0];
    const plotlyDiv: any = timelineDiv.current;

    if (!plotlyDiv || !plotlyDiv.layout) return;

    // single click
    plotlyDiv.on('plotly_click', (data: any) => {
      // https://plot.ly/javascript/reference/#scatter-marker
      const pn = data.points[0].pointNumber;

      const selectedTimeline = data.points[0].curveNumber;
      const commitId = getCommitIdBasedForMapIndex(selectedTimeline);

      const timestampId = data.points[0].data.timestampId[pn];

      if (hasJustDragSelected.current) {
        return;
      }

      if (isSecondaryClick(data.event)) {
        const timestamp = markerStateMap.current.get(commitId)?.[timestampId?.toString()]?.emberModel;
        if (timestamp) {
          openStarMenu(commitId, timestamp, data.event);
        }
        return;
      }

      const commitToSelectedTimestamps = useTimestampStore.getState().commitToSelectedTimestamps;

      let selectedTimestampsForCommit = [...(commitToSelectedTimestamps.get(commitId) || [])];

      const isAlreadySelected = selectedTimestampsForCommit.some((ts) => ts.fromUnixNano === timestampId);

      if (isAlreadySelected) {
        selectedTimestampsForCommit = selectedTimestampsForCommit.filter((ts) => ts.fromUnixNano !== timestampId);
      } else {
        // A time range selected by dragging has two Timestamps
        while (selectedTimestampsForCommit.length >= MAX_TIMESTAMP_SELECTION) {
          selectedTimestampsForCommit.shift();
        }
        const markerStatesForCommit = markerStateMap.current.get(commitId) || {};
        selectedTimestampsForCommit.push(markerStatesForCommit[timestampId].emberModel);
      }

      setSelectedTimestamps(selectedTimestampsForCommit, commitId);

      clicked(new Map(commitToSelectedTimestamps).set(commitId, selectedTimestampsForCommit));
    });

    // The visible part of the timeline has changed, e.g. by dragging or zooming
    plotlyDiv.on('plotly_relayout', updateMarkersToVisibleRange);

    // double click
    plotlyDiv.on('plotly_doubleclick', () => {
      userSlidingWindow.current = null;
      const min = plotlyTimestampsWithoutNullValues.current - 30;
      const max = plotlyTimestampsWithoutNullValues.current;
      const update = getPlotlyAxisXObject(min, max);
      Plotly.relayout(plotlyDiv, update);
    });

    // Show cursor when hovering data point
    if (dragLayer) {
      plotlyDiv.on('plotly_hover', () => {
        dragLayer.style.cursor = 'pointer';
      });

      plotlyDiv.on('plotly_unhover', () => {
        dragLayer.style.cursor = '';
      });

      plotlyDiv.on('plotly_relayouting', () => {
        // if user drags the plot, save his
        // sliding window, so that updating the
        // plot won't modify his current viewport
        if (plotlyDiv && plotlyDiv.layout) {
          userSlidingWindow.current = plotlyDiv.layout;
        }
      });
    }
  };

  const discardSlidingWindowIfOutdated = () => {
    const hasTimestamps = Array.from(timelineDataObject.values()).some((data) => data.timestamps.length > 0);
    if (discardsSlidingWindow.current && hasTimestamps) {
      discardsSlidingWindow.current = false;
      userSlidingWindow.current = null;
      markerStateMap.current = new Map();
    }
  };

  const updateMarkerStates = () => {
    if (timelineDataObject.size === 0) return;

    // Read from the store, as this also runs in Plotly listeners set up during an earlier render
    const landscapeStarsForMarkers = getCurrentLandscapeStars();

    for (const [commitId, timelineDataForCommit] of timelineDataObject.entries()) {
      let markerStates = markerStateMap.current.get(commitId) || {};

      // 1. Create markers for all timestamps
      for (const timestamp of timelineDataForCommit.timestamps) {
        const tsId = timestamp.fromUnixNano.toString();

        if (!markerStates[tsId]) {
          const isDebugTs = debugSnapshots?.some((ds) => ds.timestamp.fromUnixNano === timestamp.fromUnixNano);
          const defaultColor = isDebugTs ? debugSnapshotMarkerColor.current : defaultMarkerColor.current;

          markerStates[tsId] = {
            color: defaultColor,
            size: defaultMarkerSize.current,
            text: '',
            symbol: DEFAULT_MARKER_SYMBOL,
            starText: '',
            emberModel: timestamp,
          };
        } else {
          const isDebugTs = debugSnapshots?.some((ds) => ds.timestamp.fromUnixNano === timestamp.fromUnixNano);
          const defaultColor = isDebugTs ? debugSnapshotMarkerColor.current : defaultMarkerColor.current;

          markerStates[tsId].color = defaultColor;
          markerStates[tsId].size = defaultMarkerSize.current;
          markerStates[tsId].text = '';
          markerStates[tsId].symbol = DEFAULT_MARKER_SYMBOL;
          markerStates[tsId].starText = '';
          markerStates[tsId].emberModel = timestamp;
        }

        // Starred Timestamps are drawn as stars
        const star = findTimestampStar(landscapeStarsForMarkers, commitId, timestamp);
        if (star) {
          const state = markerStates[tsId];
          state.color = STARRED_MARKER_COLOR;
          state.size = Math.max(state.size, STARRED_MIN_SIZE);
          state.symbol = STARRED_MARKER_SYMBOL;
          state.starText = star.note ? `★ Starred: ${escapeHoverHtml(star.note)}` : '★ Starred';
        }
      }

      // 2. highlight selected timestamps
      timelineDataForCommit.selectedTimestamps.forEach((selectedTimestamp, index) => {
        const tsId = selectedTimestamp.fromUnixNano.toString();
        const state = markerStates[tsId];
        if (state) {
          state.color = timelineDataForCommit.highlightedMarkerColor;
          state.text = (index + 1).toString();
          state.size = highlightedMarkerSize.current;
        }
      });

      // 3. If NO selection, show newest as default
      if (timelineDataForCommit.selectedTimestamps.length === 0) {
        const newestTimestamp = timelineDataForCommit.timestamps[timelineDataForCommit.timestamps.length - 1];
        if (newestTimestamp) {
          const state = markerStates[newestTimestamp.fromUnixNano.toString()];
          if (state) {
            state.color = state.symbol === STARRED_MARKER_SYMBOL ? STARRED_MARKER_COLOR : defaultMarkerColor.current;
            state.text = '';
            state.size = highlightedMarkerSize.current;
          }
        }
      }
      markerStateMap.current.set(commitId, markerStates);
    }
  };

  // #endregion

  // #region Plot Logic

  const updatePlotlyTimelineChart = () => {
    if (!timelineDataObject || timelineDataObject.size == 0) {
      return;
    }

    // If chart hasn't been initialized yet, initialize it first
    if (!timelineDiv.current && plotlyDivRef.current) {
      setupPlotlyTimelineChart(plotlyDivRef.current);
      return;
    }

    if (!timelineDiv.current) {
      return;
    }

    discardSlidingWindowIfOutdated();

    const commitToSelectedTimestamps = useTimestampStore.getState().commitToSelectedTimestamps;

    for (const [commitId, timelineDataForCommit] of timelineDataObject.entries()) {
      const hasNewTimestamp = timelineDataForCommit.selectedTimestamps.some(
        (ts) => !(commitToSelectedTimestamps.get(commitId) ?? []).some((ts2) => ts2.fromUnixNano === ts.fromUnixNano)
      );

      if (!renderingServiceVisualizationPaused && hasNewTimestamp) {
        // mark new incoming timestamp from polling as the only one selected
        resetSelectedTimestamps();
        markerStateMap.current = new Map();
        setSelectedTimestamps(timelineDataForCommit.selectedTimestamps, commitId);
      }
    }

    updateMarkerStates();

    const data: any[] = [];
    const shapez: any[] = [];
    let plotlyTimestampsWithoutNullValuesTemp: number = 0;

    for (const [commitId, timelineDataForCommit] of timelineDataObject.entries()) {
      data.push(
        buildPlotlyDataObjectForCommit(
          timelineDataForCommit.timestamps,
          markerStateMap.current.get(commitId) || {},
          commitId
        )
      );

      const { shapes } = data[data.length - 1];
      shapez.push(...shapes);
      plotlyTimestampsWithoutNullValuesTemp += data.at(-1).x.filter((x: any) => !!x).length;
    }

    if (data.length === 0) {
      return;
    }

    plotlyTimestampsWithoutNullValues.current = plotlyTimestampsWithoutNullValuesTemp;

    let layout = userSlidingWindow.current
      ? userSlidingWindow.current
      : getPlotlyLayoutObject(
          plotlyTimestampsWithoutNullValues.current - 30,
          plotlyTimestampsWithoutNullValues.current
        );

    oldPlotlySlidingWindow.current = {
      min: plotlyTimestampsWithoutNullValues.current - 30,
      max: plotlyTimestampsWithoutNullValues.current,
    };

    layout = { ...layout, ...{ shapes: [...shapez, ...getSelectedRangeShapes(data)] } };

    plotTimeline(Plotly.react, data, layout);
  };

  /** Shades the time range between the two selected Timestamps of each commit, see selectTimestampsInRange. */
  const getSelectedRangeShapes = (newLineTraces: any[]) => {
    return newLineTraces.flatMap((lineTrace) => {
      const timelineDataForCommit = timelineDataObject.get(lineTrace.commit);
      const selectedTimestamps = timelineDataForCommit?.selectedTimestamps ?? [];
      if (selectedTimestamps.length < 2) {
        return [];
      }

      const from = getTimestampTickLabel(selectedTimestamps[0].fromUnixNano);
      const to = getTimestampTickLabel(selectedTimestamps.at(-1)!.fromUnixNano);
      // Both may be hidden by a filter and are then not on the axis
      if (!lineTrace.x.includes(from) || !lineTrace.x.includes(to)) {
        return [];
      }

      return [
        {
          layer: 'below',
          type: 'rect',
          xref: 'x',
          yref: 'paper',
          x0: from,
          x1: to,
          y0: 0,
          y1: 1,
          fillcolor: timelineDataForCommit!.highlightedMarkerColor,
          opacity: 0.1,
          line: { width: 0 },
        },
      ];
    });
  };

  /**
   * Selects the time range that covers the Timestamps between two positions on the x-axis, for every commit
   * that has Timestamps there. A time range is selected as its first and its last Timestamp.
   */
  const selectTimestampsInRange = (fromCategoryIndex: number, toCategoryIndex: number) => {
    const categoryIndices = getCategoryIndices(lineTraces.current.map((lineTrace) => lineTrace.x));
    const commitToSelectedTimestamps = new Map(useTimestampStore.getState().commitToSelectedTimestamps);
    let hasNewSelection = false;

    lineTraces.current.forEach((lineTrace, traceIndex) => {
      const commitId: string = lineTrace.commit;
      const markerStates = markerStateMap.current.get(commitId) ?? {};
      const timestampsInRange = getPointIndicesInRange(categoryIndices[traceIndex], fromCategoryIndex, toCategoryIndex)
        .map((pointIndex) => markerStates[lineTrace.timestampId[pointIndex]?.toString()]?.emberModel)
        .filter((timestamp): timestamp is Timestamp => timestamp !== undefined);
      if (timestampsInRange.length === 0) {
        return;
      }

      const selectedTimestamps =
        timestampsInRange.length === 1 ? timestampsInRange : [timestampsInRange[0], timestampsInRange.at(-1)!];
      setSelectedTimestamps(selectedTimestamps, commitId);
      commitToSelectedTimestamps.set(commitId, selectedTimestamps);
      hasNewSelection = true;
    });

    if (hasNewSelection) {
      clicked(commitToSelectedTimestamps);
    }
  };

  /**
   * Markers are drawn only for the Timestamps near the visible part of the timeline (and the emphasized ones),
   * in a trace of their own on top of each line trace. Hovering and clicking act on the line traces.
   */
  const buildMarkerTraces = (visibleRange: [number, number]) => {
    const categoryIndices = getCategoryIndices(lineTraces.current.map((lineTrace) => lineTrace.x));
    const markerWindow: string[] = [];

    const markerTraces = lineTraces.current.map((lineTrace, traceIndex) => {
      const { colors, sizes, texts, symbols, isEmphasized } = lineTrace.markerStates;
      const pointIndices = getMarkerPointIndices(categoryIndices[traceIndex], isEmphasized, visibleRange);
      markerWindow.push(`${pointIndices.length}:${pointIndices[0]}:${pointIndices.at(-1)}`);

      return {
        hoverinfo: 'skip',
        showlegend: false,
        marker: {
          color: pointIndices.map((i) => colors[i]),
          size: pointIndices.map((i) => sizes[i]),
          symbol: pointIndices.map((i) => symbols[i]),
        },
        mode: 'markers+text',
        text: pointIndices.map((i) => texts[i]),
        texttemplate: '%{text}',
        cliponaxis: false,
        textposition: 'middle center',
        textfont: {
          color: 'white',
          size: 10,
          family: 'Arial, sans-serif',
        },
        x: pointIndices.map((i) => lineTrace.x[i]),
        y: pointIndices.map((i) => lineTrace.y[i]),
      };
    });

    return { markerTraces, markerWindow: markerWindow.join('|') };
  };

  const getVisibleRange = (xaxis: any): [number, number] => {
    if (!xaxis?.range || xaxis.autorange === true) {
      return [-Infinity, Infinity];
    }
    return [Number(xaxis.range[0]), Number(xaxis.range[1])];
  };

  const plotTimeline = (plot: typeof Plotly.react, newLineTraces: any[], layout: any) => {
    lineTraces.current = newLineTraces;
    const { markerTraces, markerWindow } = buildMarkerTraces(getVisibleRange(layout.xaxis));
    drawnMarkerWindow.current = markerWindow;

    // As before the markers had traces of their own, a legend is shown only for several commits.
    // The layout may be the one that was drawn for another metric.
    const layoutWithLegend = {
      ...layout,
      showlegend: newLineTraces.length > 1,
      yaxis: { ...layout.yaxis, title: { ...layout.yaxis?.title, text: selectedMetricRef.current.label } },
    };

    // Plotly may have chosen the visible range itself (autorange), which is known only after drawing
    void plot(
      timelineDiv.current,
      [...newLineTraces, ...markerTraces],
      layoutWithLegend,
      getPlotlyOptionsObject()
    ).then(updateMarkersToVisibleRange);
  };

  /** Redraws the markers if the visible part of the timeline has moved away from the ones that are drawn. */
  const updateMarkersToVisibleRange = () => {
    const plotlyDiv = timelineDiv.current;
    if (!plotlyDiv?._fullLayout?.xaxis || lineTraces.current.length === 0) {
      return;
    }

    const { markerTraces, markerWindow } = buildMarkerTraces(
      getVisibleRange({ range: plotlyDiv._fullLayout.xaxis.range })
    );
    if (markerWindow === drawnMarkerWindow.current) {
      return;
    }
    drawnMarkerWindow.current = markerWindow;

    void Plotly.react(plotlyDiv, [...lineTraces.current, ...markerTraces], plotlyDiv.layout, getPlotlyOptionsObject());
  };

  const createDummyTimeline = () => {
    const minRange = 0;
    const maxRange = 90;
    Plotly.newPlot(timelineDiv.current, null, getPlotlyLayoutObject(minRange, maxRange), getPlotlyOptionsObject());
  };

  // #endregion Plot Logic

  // #region Helper functions

  const getPlotlyAxisXObject = (minRange: number, maxRange: number) => {
    return {
      xaxis: {
        type: 'category',
        tickmode: 'auto',
        nticks: 5,
        tickangle: 0,
        range: [minRange, maxRange],
        title: {
          font: {
            color: '#7f7f7f',
            size: 16,
          },
          text: 'Time',
        },
      },
      xaxis2: {
        type: 'category',
        tickmode: 'auto',
        nticks: 5,
        tickangle: 0,
        range: [minRange, maxRange],
        tickfont: {
          font: {
            size: 6,
          },
        },
        title: {
          font: {
            color: '#7f7f7f',
            size: 16,
          },
          text: 'Time',
        },
        overlaying: 'x',
        side: 'top',
      },
    };
  };

  const autoScale = () => {
    Plotly.relayout(timelineDiv.current, {
      'xaxis.autorange': true,
      'yaxis.autorange': true,
    });
  };

  const setMinValueFilter = (event: any) => {
    minValueFilter.current = Number.parseFloat(event.target.value) || 0;
    updatePlotlyTimelineChart();
    autoScale();
  };

  const selectMetric = (metricId: TimelineMetricId) => {
    useTimelineMetricStore.setState({ selectedMetricId: metricId });
    selectedMetricRef.current = getTimelineMetric(metricId);
    updatePlotlyTimelineChart();
    // The visible time range is kept, while the values of the new metric have a range of their own
    void Plotly.relayout(timelineDiv.current, { 'yaxis.autorange': true });
  };

  const applyBucketSize = () => {
    // The input is free text while typing, so that it is only validated here
    const parsedBucketSize = Number(localBucketSize.trim());
    // Whole milliseconds, as the bucket size is converted to a BigInt when reloading
    const newBucketSize =
      Number.isFinite(parsedBucketSize) && parsedBucketSize > 0
        ? Math.max(1, Math.round(parsedBucketSize))
        : DEFAULT_BUCKET_SIZE_MS;
    setLocalBucketSize(String(newBucketSize));
    setBucketSize(newBucketSize);
    // The Timestamps of the old bucket size are discarded, and with them the selection
    discardsSlidingWindow.current = true;
    restartPolling();
  };

  const setMaxValueFilter = (event: any) => {
    maxValueFilter.current = Number.parseFloat(event.target.value) || Number.MAX_SAFE_INTEGER;
    updatePlotlyTimelineChart();
    autoScale();
  };

  const hoverText = (x: (string | null)[], y: (number | null)[], commit: string, starTexts: string[]) => {
    return x.map(
      (xi, i) =>
        `<b>Commit</b>: ${commit}<br><b>Time</b>: ${xi}<br><b>${selectedMetricRef.current.label}</b>: ${formatTimelineMetricValue(y[i])}<br>${starTexts[i] ? `${starTexts[i]}<br>` : ''}`
    );
  };

  const getPlotlyLayoutObject = (minRange: number, maxRange: number) => {
    // Regarding minRange and maxRange for category type
    // https://plotly.com/javascript/reference/layout/xaxis/#layout-xaxis-range
    return {
      ...{
        // Dragging moves the visible part, dragging with Shift selects a time range (see the drag selection effect)
        dragmode: 'pan',
        hoverdistance: 3,
        hovermode: 'closest',
        margin: {
          b: 50,
          pad: 0,
          t: 0,
          r: 20,
        },
        yaxis: {
          fixedrange: true,
          title: {
            font: {
              color: '#7f7f7f',
              size: 16,
            },
            text: selectedMetricRef.current.label,
          },
        },
      },
      ...getPlotlyAxisXObject(minRange, maxRange),
    };
  };

  const buildPlotlyDataObjectForCommit = (
    unfilteredTimestampsOfOneCommit: Timestamp[],
    markerStatesOfOneCommit: IMarkerStates,
    commitId: string
  ) => {
    function getDashedLine() {
      return {
        layer: 'below',
        type: 'line',
        xref: 'x',
        yref: 'y',
        x0: '0',
        y0: 0.1,
        x1: '0',
        y1: 1,
        fillcolor: '#d3d3d3',
        opacity: 0.4,
        line: {
          width: 1,
          dash: 'dot',
        },
      };
    }

    function styleNewDayIndicator(gapIndicator: any) {
      gapIndicator.type = 'rect';
      gapIndicator.yref = 'paper';
      gapIndicator.y0 = 0.05;
      gapIndicator.y1 = 1;
      gapIndicator.fillcolor = '#ff0000';
    }

    const getValue = selectedMetricRef.current.getValue;

    const timestampsOfOneCommit = unfilteredTimestampsOfOneCommit.filter(
      (timestamp) =>
        getValue(timestamp) >= minValueFilter.current &&
        getValue(timestamp) <= maxValueFilter.current &&
        (!showStarredOnlyRef.current ||
          markerStatesOfOneCommit[timestamp.fromUnixNano.toString()]?.symbol === STARRED_MARKER_SYMBOL)
    );

    const colors: string[] = [];
    const sizes: number[] = [];
    const texts: string[] = [];
    const symbols: string[] = [];
    const starTexts: string[] = [];
    const isEmphasized: boolean[] = [];

    const x: (string | null)[] = [];
    const y: (number | null)[] = [];

    const timestampIds: bigint[] = [];

    const shapes = [];

    let tempGapIndicator = null;

    let nextExpectedTimestamp = 0n;
    let i = 0;

    // 10 seconds in nanoseconds = 10_000_000_000 nanoseconds
    const TIMESTAMP_INTERVAL = 10_000_000_000n;

    while (i < timestampsOfOneCommit.length) {
      const timestamp = timestampsOfOneCommit[i];
      const timestampId = timestamp.fromUnixNano;

      // Only add real timestamps and shapes in the data arrays
      let addCurrentTimestampToDataObject = false;

      if (nextExpectedTimestamp === 0n) {
        // First timestamp, must exist do to while loop condition
        x.push(getTimestampTickLabel(timestampId));
        y.push(getValue(timestamp));
        nextExpectedTimestamp = timestampId + TIMESTAMP_INTERVAL;
        i++;
        addCurrentTimestampToDataObject = true;
      } else if (nextExpectedTimestamp >= timestampId) {
        // Next timestamp is within expected time frame
        x.push(getTimestampTickLabel(timestampId));
        y.push(getValue(timestamp));
        i++;
        // Add missing coordinates to gap indicator
        if (tempGapIndicator) {
          tempGapIndicator.x1 = getTimestampTickLabel(timestampId);
          tempGapIndicator.y1 = getValue(timestamp);
          const END_OF_ISO_DATE = 10;
          if (tempGapIndicator.x0.substring(0, END_OF_ISO_DATE) != tempGapIndicator.x1.substring(0, END_OF_ISO_DATE)) {
            styleNewDayIndicator(tempGapIndicator);
          }

          shapes.push(tempGapIndicator);
          tempGapIndicator = null;
        }
        addCurrentTimestampToDataObject = true;
        nextExpectedTimestamp = timestampId + TIMESTAMP_INTERVAL;
      } else if (timestamp.fromUnixNano === null || timestamp.fromUnixNano === undefined) {
        // Edge case if API will return null values in the future
        x.push(null);
        y.push(null);
        i++;
      } else {
        // Gap fills for missing timestamps (outside of expected timestamp interval)
        if (!tempGapIndicator) {
          addCurrentTimestampToDataObject = true;
          x.push(null);
          y.push(null);
          tempGapIndicator = getDashedLine();
          const lastNonNullTimestamp = nextExpectedTimestamp - TIMESTAMP_INTERVAL;
          tempGapIndicator.x0 = getTimestampTickLabel(lastNonNullTimestamp);
          // Get last non-null value
          tempGapIndicator.y0 = y.filter((y) => y != null).at(-1)!;
        }
        nextExpectedTimestamp = timestampsOfOneCommit[i].fromUnixNano || timestampId + TIMESTAMP_INTERVAL;
      }

      const markerState = markerStatesOfOneCommit[timestampId.toString()];

      if (addCurrentTimestampToDataObject) {
        if (!markerState) {
          console.warn('Missing markerState for timestamp', commitId, timestampId);
          continue;
        }
        colors.push(markerState.color);
        sizes.push(markerState.size);
        texts.push(markerState.text);
        symbols.push(markerState.symbol);
        starTexts.push(markerState.starText);
        isEmphasized.push(
          markerState.color !== defaultMarkerColor.current ||
            markerState.size !== defaultMarkerSize.current ||
            markerState.symbol !== DEFAULT_MARKER_SYMBOL ||
            markerState.text !== ''
        );
        timestampIds.push(timestampId);
      }
    }
    const updatedPlotlyDataObject = {
      ...getPlotlyDataObject(x, y, starTexts, timestampIds, commitId),
      ...{ shapes: shapes },
      markerStates: { colors, sizes, texts, symbols, isEmphasized },
    };

    return updatedPlotlyDataObject;
  };

  const getPlotlyDataObject = (
    dates: (string | null)[],
    values: (number | null)[],
    starTexts: string[],
    timestampIds: bigint[],
    commit: string
  ) => {
    return {
      hoverinfo: 'text',
      hoverlabel: {
        align: 'left',
      },
      // The markers of the Timestamps are drawn by a trace of their own, see buildMarkerTraces
      mode: 'lines',
      connectgaps: false,
      hovertext: hoverText(dates, values, commit, starTexts),
      timestampId: timestampIds,
      x: dates,
      y: values,
      commit: commit,
    };
  };

  const getPlotlyOptionsObject = () => {
    return {
      displayModeBar: false,
      doubleClick: false,
      responsive: true,
      scrollZoom: true,
    };
  };

  // #endregion

  useEffect(() => {
    // Initialize chart when div is available

    const targetDiv = showDummyTimeline ? plotlyDivDummyRef.current : plotlyDivRef.current;

    if (!targetDiv) return;

    if (!timelineDiv.current || timelineDiv.current !== targetDiv) {
      setupPlotlyTimelineChart(targetDiv);
    }
  }, [showDummyTimeline]);

  useEffect(() => {
    // Update chart when data changes, but only if chart is already initialized
    if (
      plotlyDivRef.current &&
      timelineDiv.current &&
      !showDummyTimeline &&
      timelineDataObject &&
      timelineDataObject.size > 0
    ) {
      updatePlotlyTimelineChart();
    }
  }, [timelineDataObject, timelineUpdateVersion, showDummyTimeline]);

  // Redraw the markers when stars change
  useEffect(() => {
    if (plotlyDivRef.current && timelineDiv.current && !showDummyTimeline && timelineDataObject.size > 0) {
      updatePlotlyTimelineChart();
    }
  }, [landscapeStars]);

  // #region Drag selection

  const selectTimestampsInRangeRef = useRef(selectTimestampsInRange);
  useEffect(() => {
    selectTimestampsInRangeRef.current = selectTimestampsInRange;
  });

  // Dragging in the chart pans it, dragging with Shift selects the time range that is dragged over
  useEffect(() => {
    const plotDiv: any = plotlyDivRef.current;
    if (showDummyTimeline || !plotDiv) {
      return;
    }

    let stopDragging: (() => void) | null = null;

    const handleMouseDown = (event: MouseEvent) => {
      const dragLayer = event.target as Element;
      if (event.button !== 0 || event.ctrlKey || !dragLayer.classList?.contains('nsewdrag') || !plotDiv._fullLayout) {
        return;
      }

      // Plotly reads the drag mode when a drag starts, which is right after this listener.
      // Without a drag mode it leaves the drag to this listener, as Shift would turn its panning into zooming.
      plotDiv._fullLayout.dragmode = event.shiftKey ? false : 'pan';
      if (!event.shiftKey) {
        return;
      }

      // Otherwise dragging selects the text of the axis labels
      event.preventDefault();

      const plotArea = dragLayer.getBoundingClientRect();
      const clampToPlotArea = (clientX: number) => THREE.MathUtils.clamp(clientX, plotArea.left, plotArea.right);
      const startX = clampToPlotArea(event.clientX);
      let selectionBox: HTMLDivElement | null = null;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const currentX = clampToPlotArea(moveEvent.clientX);
        if (!selectionBox) {
          if (Math.abs(currentX - startX) < MIN_DRAG_SELECTION_PX) {
            return;
          }
          selectionBox = document.createElement('div');
          selectionBox.className = 'runtime-timeline-drag-selection';
          selectionBox.style.top = `${plotArea.top}px`;
          selectionBox.style.height = `${plotArea.height}px`;
          document.body.appendChild(selectionBox);
        }
        selectionBox.style.left = `${Math.min(startX, currentX)}px`;
        selectionBox.style.width = `${Math.abs(currentX - startX)}px`;
      };

      const handleMouseUp = (upEvent: MouseEvent) => {
        const hasDragged = selectionBox !== null;
        stopDragging?.();
        if (!hasDragged) {
          return;
        }

        hasJustDragSelected.current = true;
        window.setTimeout(() => {
          hasJustDragSelected.current = false;
        }, 0);

        const range = plotDiv._fullLayout?.xaxis?.range;
        if (!range || plotArea.width === 0) {
          return;
        }
        const rangeStart = Number(range[0]);
        const rangeWidth = Number(range[1]) - rangeStart;
        const toCategoryIndex = (clientX: number) =>
          rangeStart + ((clientX - plotArea.left) / plotArea.width) * rangeWidth;
        const endX = clampToPlotArea(upEvent.clientX);
        selectTimestampsInRangeRef.current(
          toCategoryIndex(Math.min(startX, endX)),
          toCategoryIndex(Math.max(startX, endX))
        );
      };

      stopDragging = () => {
        document.removeEventListener('mousemove', handleMouseMove, true);
        document.removeEventListener('mouseup', handleMouseUp, true);
        selectionBox?.remove();
        selectionBox = null;
        stopDragging = null;
      };

      // In the capture phase, to mark the drag as a selection before Plotly reports its end as a click
      document.addEventListener('mousemove', handleMouseMove, true);
      document.addEventListener('mouseup', handleMouseUp, true);
    };

    plotDiv.addEventListener('mousedown', handleMouseDown, true);

    return () => {
      plotDiv.removeEventListener('mousedown', handleMouseDown, true);
      stopDragging?.();
    };
  }, [showDummyTimeline]);

  // #endregion

  // #region Stars

  const openStarMenu = (commitId: string, timestamp: Timestamp, event: MouseEvent) => {
    const star = findTimestampStar(getCurrentLandscapeStars(), commitId, timestamp);
    const time = getTimestampTickLabel(timestamp.fromUnixNano).replace('<br>', ' ');
    setStarMenu({
      x: event.clientX,
      y: event.clientY,
      title: `Timestamp ${time}`,
      isStarred: star !== undefined,
      note: star?.note ?? '',
      commitId,
      timestamp,
    });
  };

  const applyShowStarredOnly = (value: boolean) => {
    showStarredOnlyRef.current = value;
    setShowStarredOnly(value);
    userSlidingWindow.current = null;
    updatePlotlyTimelineChart();
    autoScale();
  };

  const starredTimestampItems = useMemo<StarredPointListItem[]>(() => {
    const hasSeveralCommits = new Set(landscapeStars.timestamps.map((star) => star.commitId)).size > 1;
    return [...landscapeStars.timestamps]
      .sort((a, b) => (BigInt(a.fromUnixNano) < BigInt(b.fromUnixNano) ? -1 : 1))
      .map((star) => {
        const loadedTimestamp = findTimestampForStar(star, timelineDataObject.get(star.commitId)?.timestamps ?? []);
        const detail =
          hasSeveralCommits || star.commitId !== CROSS_COMMIT_IDENTIFIER ? `Commit ${star.commitId}` : undefined;
        return {
          key: getStarredTimestampKey(star),
          label: getTimestampTickLabel(BigInt(star.fromUnixNano)).replace('<br>', ' '),
          ...(detail ? { detail } : {}),
          note: star.note,
          ...(loadedTimestamp ? {} : { unavailableReason: 'Not in the loaded runtime data' }),
        };
      });
  }, [landscapeStars.timestamps, timelineDataObject, timelineUpdateVersion]);

  const panToTimestamp = (timestamp: Timestamp) => {
    const plotlyDiv = timelineDiv.current;
    const categories: string[] | undefined = plotlyDiv?._fullLayout?.xaxis?._categories;
    const range = plotlyDiv?.layout?.xaxis?.range;
    if (!categories || !range) {
      return;
    }
    const index = categories.indexOf(getTimestampTickLabel(timestamp.fromUnixNano));
    if (index === -1) {
      return;
    }
    const span = Number(range[1]) - Number(range[0]) || 30;
    const newRange = [index - span / 2, index + span / 2];
    void Plotly.relayout(plotlyDiv, { 'xaxis.range': newRange, 'xaxis2.range': newRange }).then(() => {
      userSlidingWindow.current = plotlyDiv.layout;
    });
  };

  const handleSelectStarredTimestamp = (key: string) => {
    const star = landscapeStars.timestamps.find((candidate) => getStarredTimestampKey(candidate) === key);
    if (!star) {
      return;
    }
    const timestamp = findTimestampForStar(star, timelineDataObject.get(star.commitId)?.timestamps ?? []);
    if (!timestamp) {
      return;
    }

    const commitToSelectedTimestamps = useTimestampStore.getState().commitToSelectedTimestamps;
    const isAlreadySelected = (commitToSelectedTimestamps.get(star.commitId) ?? []).some(
      (selected) => selected.fromUnixNano === timestamp.fromUnixNano
    );
    if (!isAlreadySelected) {
      setSelectedTimestamps([timestamp], star.commitId);
      clicked(new Map(commitToSelectedTimestamps).set(star.commitId, [timestamp]));
    }
    panToTimestamp(timestamp);
  };

  const handleUnstarTimestamp = (key: string) => {
    const star = landscapeStars.timestamps.find((candidate) => getStarredTimestampKey(candidate) === key);
    if (star) {
      useStarredPointsStore
        .getState()
        .unstarTimestampStar(getCurrentLandscapeTokenValue(), star.commitId, star.fromUnixNano);
    }
  };

  // #endregion

  // Chart fills the resizable bottom bar, but Plotly's responsive option only
  // reacts to window resizes, so redraw whenever the plot's own size changes
  useEffect(() => {
    const plotDiv = showDummyTimeline ? plotlyDivDummyRef.current : plotlyDivRef.current;
    if (!plotDiv) {
      return;
    }

    const resizeObserver = new ResizeObserver(() => {
      if (timelineDiv.current === plotDiv && timelineDiv.current.layout) {
        void Plotly.Plots.resize(plotDiv);
      }
    });
    resizeObserver.observe(plotDiv);

    return () => resizeObserver.disconnect();
  }, [showDummyTimeline]);

  const loadedTimestamps = Array.from(timelineDataObject.values()).flatMap((data) => data.timestamps);
  const selectableMetrics = getSelectableTimelineMetrics(loadedTimestamps, disabledMetrics, selectedMetricId);

  return (
    <>
      {showDummyTimeline ? (
        <>
          <div className="timeline-no-timestamps-outer">
            <div className="timeline-no-timestamps-inner">No timestamps available!</div>
          </div>
          <div className="runtime-timeline-plot timeline-blur-effect" ref={plotlyDivDummyRef}></div>
        </>
      ) : (
        <div className="runtime-timeline">
          <div style={{ width: '130px', marginLeft: '5px' }}>
            <div style={{ fontWeight: 'bold' }}>Metric</div>
            <select
              className="form-select"
              aria-label="Select metric of the runtime chart"
              title="Telemetry metrics are enabled in the settings (Metrics)"
              value={selectedMetricId}
              onChange={(event) => selectMetric(event.target.value as TimelineMetricId)}
            >
              {selectableMetrics.map((metric) => (
                <option key={metric.id} value={metric.id}>
                  {metric.label}
                </option>
              ))}
            </select>
            <div style={{ fontWeight: 'bold', marginTop: '5px' }}>Filter</div>
            <div>Max:</div>
            <input
              id="maxRequestFilter"
              className="form-control input-lg"
              placeholder="∞"
              onInput={setMaxValueFilter}
            />
            <div>Min:</div>
            <input
              id="minRequestFilter"
              className="form-control input-lg"
              placeholder="0"
              onInput={setMinValueFilter}
            />
          </div>
          <div
            className="runtime-timeline-plot"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onContextMenu={(event) => event.preventDefault()}
            ref={plotlyDivRef}
          ></div>
          <div style={{ width: '110px', marginRight: '5px' }}>
            <StarredPointsDropdown
              pointName="timestamps"
              items={starredTimestampItems}
              showStarredOnly={showStarredOnly}
              onShowStarredOnlyChange={applyShowStarredOnly}
              onSelect={handleSelectStarredTimestamp}
              onUnstar={handleUnstarTimestamp}
            />
            <div style={{ fontWeight: 'bold' }}>Bucket Size</div>
            <div>in ms</div>
            <input
              id="bucketSize"
              value={localBucketSize}
              className="form-control input-lg"
              placeholder={String(DEFAULT_BUCKET_SIZE_MS)}
              onChange={(e) => setLocalBucketSize(e.target.value)}
            />
            <Button
              variant="primary"
              style={{ width: '100%', marginTop: '5px' }}
              className="align-self-center pt-2 px-3"
              onClick={() => applyBucketSize()}
            >
              Apply
            </Button>
            <Button
              variant="outline-secondary"
              size="sm"
              style={{ width: '100%', marginTop: '5px' }}
              onClick={() => usePanelsStore.getState().open('left', LeftPanelComponent.TracePlayer)}
              title="Open the Trace Player with the traces of the selected Timestamp or time range"
            >
              Trace Player
            </Button>
          </div>
        </div>
      )}
      {starMenu && (
        <StarPointMenu
          target={starMenu}
          onClose={() => setStarMenu(null)}
          onStar={(note) =>
            useStarredPointsStore
              .getState()
              .starTimestamp(
                getCurrentLandscapeTokenValue(),
                { commitId: starMenu.commitId, ...starMenu.timestamp },
                note
              )
          }
          onUnstar={() =>
            useStarredPointsStore
              .getState()
              .unstarTimestamp(getCurrentLandscapeTokenValue(), { commitId: starMenu.commitId, ...starMenu.timestamp })
          }
          onSaveNote={(note) =>
            useStarredPointsStore
              .getState()
              .setTimestampNote(
                getCurrentLandscapeTokenValue(),
                { commitId: starMenu.commitId, ...starMenu.timestamp },
                note
              )
          }
        />
      )}
    </>
  );
}
