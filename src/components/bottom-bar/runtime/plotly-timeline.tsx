import {
  buildAxisTicks,
  buildDrawing,
  buildFigure,
  Drawing,
  findDrawnPoint,
  getFullDrawnRange,
  getLatestRange,
  PositionRange,
  readTheme,
  TimeRange,
} from 'explorviz-frontend/src/utils/timeline/timeline-drawing';
import TimelineToolbar from 'explorviz-frontend/src/components/bottom-bar/runtime/timeline-toolbar';
import useShiftDragSelection from 'explorviz-frontend/src/components/bottom-bar/runtime/use-shift-drag-selection';
import { isSecondaryClick } from 'explorviz-frontend/src/components/bottom-bar/starred/is-secondary-click';
import StarPointMenu, {
  StarPointMenuTarget,
} from 'explorviz-frontend/src/components/bottom-bar/starred/star-point-menu';
import StarredPointsDropdown, {
  StarredPointListItem,
} from 'explorviz-frontend/src/components/bottom-bar/starred/starred-points-dropdown';
import { LeftPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import useDisabledMetrics from 'explorviz-frontend/src/hooks/useDisabledMetrics';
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
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/schemes/evolution-data';
import { Timestamp } from 'explorviz-frontend/src/schemes/timestamp';
import { TimelineDataObject } from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import {
  DEFAULT_TIMELINE_METRIC,
  getSelectableTimelineMetrics,
  getTimelineMetric,
  TimelineMetricId,
} from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import { REAL_TIME_SCALE } from 'explorviz-frontend/src/utils/timeline/timeline-scale';
import {
  createTimeRangeSelection,
  DEFAULT_VISIBLE_WINDOWS,
  formatTime,
  getTimeWindow,
  nanosToEpochMillis,
  TimelinePoint,
} from 'explorviz-frontend/src/utils/timeline/timeline-traces';
import Plotly from 'plotly.js-dist';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';

const PLOTLY_OPTIONS: Partial<Plotly.Config> = {
  displayModeBar: false,
  doubleClick: false,
  responsive: true,
  scrollZoom: true,
};

type TimestampStarMenuState = StarPointMenuTarget & { commitId: string; timestamp: Timestamp };

function getStarredTimestampKey(star: Pick<StarredTimestamp, 'commitId' | 'fromUnixNano'>): string {
  return `${star.commitId}\u0000${star.fromUnixNano}`;
}

/** Local time at which a Timestamp starts, e.g. "2026-12-01 10:20:30". */
function formatTimestampStart(fromUnixNano: bigint): string {
  return formatTime(nanosToEpochMillis(fromUnixNano));
}

/** Bound of the value filter, undefined while there is no number in its input. */
function parseBound(text: string): number | undefined {
  const value = Number.parseFloat(text.trim());
  return Number.isFinite(value) ? value : undefined;
}

// Kept across switching between the charts of the bottom bar
const useTimelineViewStore = create<{
  selectedMetricId: TimelineMetricId;
  comparedMetricId: TimelineMetricId | null;
  /** Whether time ranges without Timestamps are drawn at a short fixed width instead of to scale. */
  collapsesGaps: boolean;
}>(() => ({
  selectedMetricId: DEFAULT_TIMELINE_METRIC,
  comparedMetricId: null,
  collapsesGaps: false,
}));

interface PlotlyTimelineArgs {
  timelineDataObject: TimelineDataObject;
  clicked(selectedTimestamps: Map<string, Timestamp[]>): void;
}

/**
 * The runtime chart: a metric of the Timestamps of each commit over time.
 *
 * This component holds the state of the chart, hands what `timeline-drawing.ts` builds to Plotly and handles
 * the interaction. Where a time is on the time axis is up to the TimeScale of the drawing: the component keeps
 * time ranges as times and turns them into positions on the axis only where it talks to Plotly.
 */
export default function PlotlyTimeline({ timelineDataObject, clicked }: PlotlyTimelineArgs) {
  //#region Stores and state

  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const landscapeTokenToDebugSnapshotMap = useDebugSnapshotRepositoryStore(
    (state) => state.landscapeTokenToDebugSnapshotMap
  );
  const debugSnapshots = landscapeTokenToDebugSnapshotMap.get(landscapeToken?.value ?? '');

  const timelineUpdateVersion = useRenderingServiceStore((state) => state.timelineUpdateVersion);
  const isVisualizationPaused = useRenderingServiceStore((state) => state._visualizationPaused);
  const setSelectedTimestamps = useTimestampStore((state) => state.setSelectedTimestamps);
  const resetSelectedTimestamps = useTimestampStore((state) => state.resetSelectedTimestamps);

  const bucketSize = useTimestampPollingStore((state) => state.bucketSize);
  const setBucketSize = useTimestampPollingStore((state) => state.setBucketSize);
  const restartPolling = useTimestampPollingStore((state) => state.restartPolling);

  const selectedMetricId = useTimelineViewStore((state) => state.selectedMetricId);
  const comparedMetricId = useTimelineViewStore((state) => state.comparedMetricId);
  const collapsesGaps = useTimelineViewStore((state) => state.collapsesGaps);
  const disabledMetrics = useDisabledMetrics();

  // Bounds (inclusive) for the values of the selected metric, as entered
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');

  const landscapeStars = useLandscapeStars();
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [starMenu, setStarMenu] = useState<TimestampStarMenuState | null>(null);

  const plotDivRef = useRef<any>(null);
  const drawing = useRef<Drawing | null>(null);
  // What was last given to Plotly: the visible part of the time axis, and the key of the figure
  const drawnView = useRef<{ positions: PositionRange; key: string } | null>(null);
  const hasListeners = useRef(false);
  const hasSyncedSelection = useRef(false);

  // The visible time range that the user has chosen. Without one, the chart follows the newest Timestamp.
  const userRange = useRef<TimeRange | null>(null);
  const [isFollowingLatest, setIsFollowingLatest] = useState(true);
  // Set when all Timestamps are to be shown, but which ones there are is known only after the next drawing
  const showsAllAfterDrawing = useRef(false);

  // The functions of the latest render, for the Plotly listeners and promises that are set up during an earlier one
  const latest = useRef({
    draw: () => {},
    render: (_visibleRange: TimeRange, _isNewDrawing: boolean) => {},
    handlePlotlyClick: (_data: any) => {},
  });

  const hasTimestamps = Array.from(timelineDataObject.values()).some((data) => data.timestamps.length > 0);

  //#endregion

  //#region View

  const getPlotWidth = (): number => plotDivRef.current?._fullLayout?._size?.w ?? plotDivRef.current?.clientWidth ?? 0;

  /** The visible part of the time axis as Plotly has it, which the user may have changed. */
  const getVisiblePositions = (): PositionRange | null => {
    const range = plotDivRef.current?._fullLayout?.xaxis?.range;
    const positions: PositionRange = [Number(range?.[0]), Number(range?.[1])];
    return positions.every(Number.isFinite) ? positions : null;
  };

  const getVisibleRange = (): TimeRange | null => {
    const positions = getVisiblePositions();
    const scale = drawing.current?.scale;
    return positions && scale ? [scale.toTime(positions[0]), scale.toTime(positions[1])] : null;
  };

  /** The time at a position on the screen, NaN if the chart is not drawn. */
  const clientXToTime = (clientX: number): number => {
    const plotArea = plotDivRef.current?.querySelector('.nsewdrag')?.getBoundingClientRect();
    const positions = getVisiblePositions();
    const scale = drawing.current?.scale;
    if (!plotArea || plotArea.width === 0 || !positions || !scale) {
      return NaN;
    }
    return scale.toTime(positions[0] + ((clientX - plotArea.left) / plotArea.width) * (positions[1] - positions[0]));
  };

  /** Shows a time range, or follows the newest Timestamp if there is none. */
  const showRange = (range: TimeRange | null) => {
    userRange.current = range;
    setIsFollowingLatest(range === null);
    latest.current.draw();
  };

  const showLatest = () => showRange(null);

  /**
   * Stops following the newest Timestamp and keeps the part that is shown, so that what the user has just
   * selected there stays visible when newer Timestamps arrive.
   */
  const keepVisibleRange = () => {
    const visibleRange = getVisibleRange();
    if (userRange.current === null && visibleRange) {
      userRange.current = visibleRange;
      setIsFollowingLatest(false);
    }
  };

  const showAll = () => {
    const fullRange = drawing.current && getFullDrawnRange(drawing.current);
    if (fullRange) {
      showRange(fullRange);
    }
  };

  /** Moves the visible part of the time axis to a Timestamp, at the same zoom. */
  const panToTimestamp = (timestamp: Timestamp) => {
    const scale = drawing.current?.scale ?? REAL_TIME_SCALE;
    const { from, to } = getTimeWindow(timestamp, bucketSize);
    const positions = getVisiblePositions();
    const width = positions ? positions[1] - positions[0] : DEFAULT_VISIBLE_WINDOWS * bucketSize;
    const center = scale.toPosition((from + to) / 2);
    showRange([scale.toTime(center - width / 2), scale.toTime(center + width / 2)]);
  };

  //#endregion

  //#region Drawing

  /** Plotly reports events only once it has drawn the chart, so the listeners are set up after the first drawing. */
  const setupPlotlyListeners = () => {
    const plotDiv = plotDivRef.current;
    if (hasListeners.current || !plotDiv?.on) {
      return;
    }
    hasListeners.current = true;

    plotDiv.on('plotly_click', (data: any) => latest.current.handlePlotlyClick(data));

    // The visible part of the timeline has changed, e.g. by dragging or by zooming
    plotDiv.on('plotly_relayout', () => {
      const visibleRange = getVisibleRange();
      const positions = getVisiblePositions();
      if (!visibleRange || !positions) {
        return;
      }
      const drawn = drawnView.current?.positions;
      const isChangedByUser = !drawn || Math.abs(drawn[0] - positions[0]) > 1 || Math.abs(drawn[1] - positions[1]) > 1;
      if (isChangedByUser) {
        // Updating the chart then keeps the part that the user looks at
        userRange.current = visibleRange;
        setIsFollowingLatest(false);
        if (drawnView.current) {
          drawnView.current.positions = positions;
        }
      }
      latest.current.render(visibleRange, false);
    });

    // While the view is dragged or zoomed, Plotly keeps drawing the labels that it was last given: after zooming
    // out they would overlap, and there would be none for the parts that come into view. Plotly reads the labels
    // from the axis whenever it redraws it during the gesture, so they are replaced there.
    plotDiv.on('plotly_relayouting', (update: any) => {
      const axis = plotDiv._fullLayout?.xaxis;
      const from = Number(update?.['xaxis.range[0]']);
      const to = Number(update?.['xaxis.range[1]']);
      if (!axis || !drawing.current || !Number.isFinite(from) || !Number.isFinite(to)) {
        return;
      }
      const ticks = buildAxisTicks(drawing.current, [from, to], getPlotWidth());
      axis.tickvals = ticks.positions;
      axis.ticktext = ticks.labels;
    });

    plotDiv.on('plotly_doubleclick', showLatest);

    // Shows that a hovered Timestamp can be clicked. Only on this chart, as other charts have drag layers too.
    const setCursor = (cursor: string) => {
      plotDiv.querySelectorAll('.nsewdrag').forEach((dragLayer: HTMLElement) => {
        dragLayer.style.cursor = cursor;
      });
    };
    plotDiv.on('plotly_hover', () => setCursor('pointer'));
    plotDiv.on('plotly_unhover', () => setCursor(''));
  };

  /** Draws the last drawing for a visible time range, unless it is drawn for that range already. */
  const render = (visibleRange: TimeRange, isNewDrawing: boolean) => {
    const plotDiv = plotDivRef.current;
    if (!plotDiv || !drawing.current) {
      return;
    }

    const figure = buildFigure(drawing.current, visibleRange, getPlotWidth());
    if (!isNewDrawing && figure.key === drawnView.current?.key) {
      return;
    }
    drawnView.current = { positions: figure.positions, key: figure.key };

    void Plotly.react(plotDiv, figure.data, figure.layout, PLOTLY_OPTIONS).then(() => {
      setupPlotlyListeners();
      // The width of the plot, which the figure depends on, is known only after drawing
      if (isNewDrawing) {
        latest.current.render(visibleRange, false);
      }
    });
  };

  const draw = () => {
    const plotDiv = plotDivRef.current;
    if (!plotDiv) {
      return;
    }

    const newDrawing = buildDrawing({
      timelines: timelineDataObject,
      // Read from the store, as this is also called by listeners that are set up during an earlier render
      stars: getCurrentLandscapeStars(),
      debugTimestampIds: new Set(
        Array.from(debugSnapshots?.values() ?? []).map((snapshot) => snapshot.timestamp.fromUnixNano)
      ),
      metric: getTimelineMetric(selectedMetricId),
      comparedMetric:
        comparedMetricId && comparedMetricId !== selectedMetricId ? getTimelineMetric(comparedMetricId) : undefined,
      bucketSizeMs: bucketSize,
      minValue: parseBound(minValue),
      maxValue: parseBound(maxValue),
      showStarredOnly,
      collapsesGaps,
      theme: readTheme(plotDiv),
    });
    drawing.current = newDrawing;

    if (showsAllAfterDrawing.current) {
      showsAllAfterDrawing.current = false;
      userRange.current = getFullDrawnRange(newDrawing) ?? null;
    }

    const now = Date.now();
    render(
      userRange.current ??
        getLatestRange(newDrawing) ??
          // Without Timestamps that would give a time range
          [now - DEFAULT_VISIBLE_WINDOWS * bucketSize, now],
      true
    );
  };

  /** The selection that the chart was opened with, and the one that polling makes while it is not paused. */
  const syncSelectedTimestamps = () => {
    const commitToSelectedTimestamps = useTimestampStore.getState().commitToSelectedTimestamps;

    for (const [commitId, timelineData] of timelineDataObject.entries()) {
      if (!hasSyncedSelection.current) {
        // Timestamps might be selected upon first rendering
        setSelectedTimestamps(timelineData.selectedTimestamps, commitId);
        continue;
      }

      const hasNewTimestamp = timelineData.selectedTimestamps.some(
        (timestamp) =>
          !(commitToSelectedTimestamps.get(commitId) ?? []).some(
            (selected) => selected.fromUnixNano === timestamp.fromUnixNano
          )
      );
      if (!isVisualizationPaused && hasNewTimestamp) {
        // Mark new incoming timestamp from polling as the only one selected
        resetSelectedTimestamps();
        setSelectedTimestamps(timelineData.selectedTimestamps, commitId);
      }
    }
    hasSyncedSelection.current = timelineDataObject.size > 0;
  };

  useEffect(() => {
    syncSelectedTimestamps();
    draw();
  }, [
    timelineDataObject,
    timelineUpdateVersion,
    landscapeStars,
    debugSnapshots,
    isVisualizationPaused,
    selectedMetricId,
    comparedMetricId,
    minValue,
    maxValue,
    showStarredOnly,
    bucketSize,
    collapsesGaps,
  ]);

  useEffect(() => {
    const plotDiv = plotDivRef.current;
    return () => {
      if (plotDiv) {
        Plotly.purge(plotDiv);
      }
    };
  }, []);

  // Chart fills the resizable bottom bar, but Plotly's responsive option only
  // reacts to window resizes, so redraw whenever the plot's own size changes
  useEffect(() => {
    const plotDiv = plotDivRef.current;
    if (!plotDiv) {
      return;
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!plotDiv.layout) {
        return;
      }
      void Promise.resolve(Plotly.Plots.resize(plotDiv)).then(() => {
        // The labels of the time axis and the hover distance depend on the width of the plot
        const visibleRange = getVisibleRange();
        if (visibleRange) {
          latest.current.render(visibleRange, false);
        }
      });
    });
    resizeObserver.observe(plotDiv);

    return () => resizeObserver.disconnect();
  }, []);

  // Once the visualization is resumed, here or elsewhere, the chart follows the newest Timestamp again
  const wasPaused = useRef(isVisualizationPaused);
  useEffect(() => {
    if (wasPaused.current && !isVisualizationPaused) {
      showLatest();
    }
    wasPaused.current = isVisualizationPaused;
  }, [isVisualizationPaused]);

  //#endregion

  //#region Selection

  const openStarMenu = (commitId: string, timestamp: Timestamp, event: MouseEvent) => {
    const star = findTimestampStar(getCurrentLandscapeStars(), commitId, timestamp);
    setStarMenu({
      x: event.clientX,
      y: event.clientY,
      title: `Timestamp ${formatTimestampStart(timestamp.fromUnixNano)}`,
      isStarred: star !== undefined,
      note: star?.note ?? '',
      commitId,
      timestamp,
    });
  };

  /** The Timestamp that a click is on: of those that Plotly hovers, one per commit, the closest in time. */
  const findClickedPoint = (data: any): { commitId: string; point: TimelinePoint } | undefined => {
    if (!drawing.current) {
      return undefined;
    }
    const clickedTime = clientXToTime(data.event?.clientX);
    let closest: { commitId: string; point: TimelinePoint } | undefined;

    for (const hovered of data.points ?? []) {
      const drawn = findDrawnPoint(drawing.current, hovered.curveNumber, hovered.pointNumber);
      if (
        drawn &&
        (!closest || Math.abs(drawn.point.center - clickedTime) < Math.abs(closest.point.center - clickedTime))
      ) {
        closest = drawn;
      }
    }
    return closest;
  };

  /**
   * Selects a time range, for every commit that has Timestamps in it. The range starts and ends where it was
   * dragged to, which may be within a Time Window.
   */
  const selectTimeRange = (from: number, to: number) => {
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      return;
    }
    const commitToSelectedTimestamps = new Map(useTimestampStore.getState().commitToSelectedTimestamps);
    let hasNewSelection = false;

    for (const { commitId, series } of drawing.current?.commits ?? []) {
      if (!series.points.some((point) => point.to > from && point.from < to)) {
        continue;
      }
      const selectedTimestamps = createTimeRangeSelection(from, to);
      setSelectedTimestamps(selectedTimestamps, commitId);
      commitToSelectedTimestamps.set(commitId, selectedTimestamps);
      hasNewSelection = true;
    }

    if (hasNewSelection) {
      keepVisibleRange();
      clicked(commitToSelectedTimestamps);
    }
  };

  // Dragging in the chart pans it, dragging with Shift selects the time range that is dragged over
  // Whether that has just been done is to be known, as Plotly reports the end of the drag as a click.
  const hasJustDragSelected = useShiftDragSelection(plotDivRef, (fromClientX, toClientX) =>
    selectTimeRange(clientXToTime(fromClientX), clientXToTime(toClientX))
  );

  /** Selects the clicked Timestamp instead of the selection so far, or deselects it if it is selected. */
  const handlePlotlyClick = (data: any) => {
    if (hasJustDragSelected.current) {
      return;
    }
    const clickedPoint = findClickedPoint(data);
    if (!clickedPoint) {
      return;
    }
    const { commitId } = clickedPoint;
    const timestamp = clickedPoint.point.timestamp;

    if (isSecondaryClick(data.event)) {
      openStarMenu(commitId, timestamp, data.event);
      return;
    }

    const commitToSelectedTimestamps = useTimestampStore.getState().commitToSelectedTimestamps;
    const selectedSoFar = commitToSelectedTimestamps.get(commitId) ?? [];
    const isSelected = (selected: Timestamp) => selected.fromUnixNano === timestamp.fromUnixNano;
    const selectedTimestamps = selectedSoFar.some(isSelected)
      ? selectedSoFar.filter((selected) => !isSelected(selected))
      : [timestamp];

    setSelectedTimestamps(selectedTimestamps, commitId);
    if (selectedTimestamps.length > 0) {
      keepVisibleRange();
    }
    clicked(new Map(commitToSelectedTimestamps).set(commitId, selectedTimestamps));
  };

  useEffect(() => {
    latest.current = { draw, render, handlePlotlyClick };
  });

  //#endregion

  //#region Controls

  const loadedTimestamps = Array.from(timelineDataObject.values()).flatMap((data) => data.timestamps);
  const selectableMetrics = getSelectableTimelineMetrics(loadedTimestamps, disabledMetrics, selectedMetricId);

  const selectMetric = (metricId: TimelineMetricId) => {
    useTimelineViewStore.setState((state) => ({
      selectedMetricId: metricId,
      comparedMetricId: state.comparedMetricId === metricId ? null : state.comparedMetricId,
    }));
    // The bounds were entered for the values of the previous metric
    setMinValue('');
    setMaxValue('');
  };

  const applyBucketSize = (newBucketSize: number) => {
    setBucketSize(newBucketSize);
    // The Timestamps of the old bucket size are discarded, and with them the selection and the part that is shown
    userRange.current = null;
    setIsFollowingLatest(true);
    restartPolling();
  };

  /** Pauses the visualization, or resumes it with the newest Timestamp of every commit. */
  const setPaused = (isPaused: boolean) => {
    if (isPaused) {
      useRenderingServiceStore.getState().pauseVisualizationUpdating();
    } else {
      useRenderingServiceStore.getState().resumeVisualizationAtNewestTimestamps();
    }
  };

  const applyShowStarredOnly = (value: boolean) => {
    // The starred Timestamps may be anywhere, so the chart shows all that is left
    showsAllAfterDrawing.current = true;
    setIsFollowingLatest(false);
    setShowStarredOnly(value);
  };

  //#endregion

  //#region Stars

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
          label: formatTimestampStart(BigInt(star.fromUnixNano)),
          ...(detail ? { detail } : {}),
          note: star.note,
          ...(loadedTimestamp ? {} : { unavailableReason: 'Not in the loaded runtime data' }),
        };
      });
  }, [landscapeStars.timestamps, timelineDataObject, timelineUpdateVersion]);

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

  //#endregion

  return (
    <div className="runtime-timeline">
      <TimelineToolbar
        metrics={selectableMetrics}
        selectedMetricId={selectedMetricId}
        onSelectMetric={selectMetric}
        comparedMetricId={comparedMetricId}
        onSelectComparedMetric={(metricId) => useTimelineViewStore.setState({ comparedMetricId: metricId })}
        minValue={minValue}
        maxValue={maxValue}
        onMinValueChange={setMinValue}
        onMaxValueChange={setMaxValue}
        bucketSize={bucketSize}
        onApplyBucketSize={applyBucketSize}
        collapsesGaps={collapsesGaps}
        onCollapsesGapsChange={(value) => useTimelineViewStore.setState({ collapsesGaps: value })}
        isPaused={isVisualizationPaused}
        onPausedChange={setPaused}
        isFollowingLatest={isFollowingLatest}
        onShowLatest={showLatest}
        onShowAll={showAll}
        onOpenTracePlayer={() => usePanelsStore.getState().open('left', LeftPanelComponent.TracePlayer)}
      >
        <StarredPointsDropdown
          pointName="timestamps"
          items={starredTimestampItems}
          showStarredOnly={showStarredOnly}
          onShowStarredOnlyChange={applyShowStarredOnly}
          onSelect={handleSelectStarredTimestamp}
          onUnstar={handleUnstarTimestamp}
        />
      </TimelineToolbar>
      <div className="runtime-timeline-chart">
        {!hasTimestamps && (
          <div className="timeline-no-timestamps-outer">
            <div className="timeline-no-timestamps-inner">No timestamps available!</div>
          </div>
        )}
        <div
          className={`runtime-timeline-plot${hasTimestamps ? '' : ' timeline-blur-effect'}`}
          onContextMenu={(event) => event.preventDefault()}
          ref={plotDivRef}
        ></div>
      </div>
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
    </div>
  );
}
