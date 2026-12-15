import { useEffect, useRef, useState } from 'react';

import 'explorviz-frontend/src/utils/prototype-extensions/instancedmesh2.js';

import BrowserRendering from 'explorviz-frontend/src/components/canvas/browser-rendering';
import PausedIndicator from 'explorviz-frontend/src/components/canvas/overlays/paused-indicator';
import PlayPauseButton from 'explorviz-frontend/src/components/canvas/overlays/play-pause-button';
import XrRendering from 'explorviz-frontend/src/components/canvas/xr-rendering';
import { useOwnTileIndex, useXrAllowed } from 'explorviz-frontend/src/collaboration/screen-wall-tile';
import OnboardingTour from 'explorviz-frontend/src/components/onboarding/onboarding-tour';
import WhatsThis from 'explorviz-frontend/src/components/onboarding/whats-this';
import { useOnboardingStore } from 'explorviz-frontend/src/stores/ui/onboarding';
import { hasSeenTour } from 'explorviz-frontend/src/utils/onboarding/tour';
import { useLocalUserStore } from 'explorviz-frontend/src/stores/collaboration/local-user';
import { useAnnotationHandlerStore } from 'explorviz-frontend/src/stores/ui/annotation-handler';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import {
  EvolutionModeRenderingConfiguration,
  useRenderingServiceStore,
} from 'explorviz-frontend/src/stores/rendering-service';
import { useEvolutionDataRepositoryStore } from 'explorviz-frontend/src/stores/repos/evolution-data-repository';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { requestLandscapeToken } from 'explorviz-frontend/src/utils/landscape/landscape-token-requests';
import { requestSnapshot } from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import {
  pollIntervalMs,
  pollTimestampsNow,
  TIMESTAMP_POLLING_START_EVENT,
} from 'explorviz-frontend/src/utils/landscape/timestamp-polling';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import useTimestampPolling from 'explorviz-frontend/src/hooks/useTimestampPolling';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useVisibilityServiceStore } from 'explorviz-frontend/src/stores/evolution/visibility-service';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { ALL_BUILDING_COMPARISONS_VISIBLE } from 'explorviz-frontend/src/utils/city-rendering/building-comparison-visibility';
import {
  applyNewestCommitSelectionToState,
  markNewestCommitAutoSelectedForCurrentLandscape,
} from 'explorviz-frontend/src/utils/code-analysis/code-analysis-reload';
import eventEmitter from 'explorviz-frontend/src/utils/event-emitter';
import { currentRoom, useRoomConnectionStore } from 'explorviz-frontend/src/collaboration/room-connection';
import { joinRoomFromLink, ROOM_PARAM } from 'explorviz-frontend/src/collaboration/room-link';
import { leaveRoomToOpenSnapshot, onSnapshotClosedForRoom } from 'explorviz-frontend/src/collaboration/snapshots';
import { restoreSnapshotFromToken } from 'explorviz-frontend/src/utils/snapshot/snapshots';
import { onSnapshotSwitch, SnapshotSwitch } from 'explorviz-frontend/src/utils/snapshot/switch-snapshot';
import TimelineDataObjectHandler from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import { forceDirectedBundling } from 'explorviz-frontend/src/view-objects/communication/edge-bundling/force-directed-bundling';
import { clearHAPTreeCache } from 'explorviz-frontend/src/view-objects/communication/edge-bundling/hap-tree-builder';
import { Button } from 'react-bootstrap';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import BottomBar from 'explorviz-frontend/src/components/bottom-bar/bottom-bar';
import {
  BottomBarActions,
  BottomBarChartView,
  BottomBarContext,
  BottomBarState,
} from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-context';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { usePopupHandlerStore } from 'explorviz-frontend/src/stores/ui/popup-handler';

/** Time for the bottom bar and the panels to settle after the Landscape is shown, before the tour starts. */
const TOUR_START_DELAY_MS = 800;

const RUNTIME_VISUALIZATION_DEFAULTS: EvolutionModeRenderingConfiguration = {
  renderDynamic: true,
  renderStatic: true,
  renderOnlyDifferences: false,
  buildingComparisonVisibility: ALL_BUILDING_COMPARISONS_VISIBLE,
};

function applyRuntimeVisualizationDefaults() {
  useVisibilityServiceStore.getState().applyEvolutionModeRenderingConfiguration(RUNTIME_VISUALIZATION_DEFAULTS);
  useRenderingServiceStore.getState().setAnalysisModeFromEvolutionRenderingConfig(RUNTIME_VISUALIZATION_DEFAULTS);
}

/** The search params for showing this Landscape, keeping the joined Room's code. */
function landscapeSearchParams(landscapeToken: string): Record<string, string> {
  const roomCode = currentRoom()?.roomId;
  return roomCode ? { landscapeToken, [ROOM_PARAM]: roomCode } : { landscapeToken };
}

function resetVisualizationSessionState(options?: { clearModels?: boolean }) {
  useLayoutStore.getState().clearLayouts();
  useVisualizationStore.getState().actions.resetVisualizationState();
  useVisualizationStore.getState().actions.setRemovedDistricts(new Set());
  useTimestampStore.getState().resetState();
  applyRuntimeVisualizationDefaults();
  useEntityFilteringStore.getState().actions.resetFilters();
  useCommitTreeStateStore.getState().resetCommitTreeFilters();
  usePopupHandlerStore.getState().clearPopups();
  useHeatmapStore.getState().setHeatmapEnabled(false);

  if (options?.clearModels) {
    useModelStore.getState().clearAll();
  }

  clearHAPTreeCache();
  forceDirectedBundling.reset();
}

export default function Visualization() {
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();

  // A room code in the URL the page was opened with is a Room to join; true until that was tried.
  const joiningRoomFromLink = useRef(searchParams.get(ROOM_PARAM) !== null);
  const unmounted = useRef(false);

  // #region States
  const [timelineDataObjectHandler] = useState<TimelineDataObjectHandler>(() => new TimelineDataObjectHandler());

  const [selectedChartOverride, setSelectedChartOverride] = useState<BottomBarChartView>();
  const [bottomBarState, setBottomBarState] = useState<Omit<BottomBarState, 'selectedChart'>>({
    isExpanded: true,
    runtimeMetricsState: {
      selectedMetric: null,
      selectedEntity: null,
    },
  });

  const bottomBarActions: BottomBarActions = {
    setIsExpanded: (isExpanded) => setBottomBarState((state) => ({ ...state, isExpanded: isExpanded })),

    setSelectedChart: setSelectedChartOverride,

    setSelectedMetric: (metric, entity) =>
      setBottomBarState((state) => ({
        ...state,
        runtimeMetricsState: {
          ...state.runtimeMetricsState,
          selectedMetric: metric,
          selectedEntity: entity ?? null,
        },
      })),

    setSelectedMetricEntity: (entity) =>
      setBottomBarState((state) => ({
        ...state,
        runtimeMetricsState: {
          ...state.runtimeMetricsState,
          selectedEntity: entity,
        },
      })),
  };

  const pollIntervalSeconds = useTimestampPollingStore((state) => Math.round(pollIntervalMs(state.bucketSize) / 1000));
  const [countdown, setCountdown] = useState<number>(pollIntervalSeconds);
  // Counts switches from one Landscape to another while the page is open (in a Room, the Host's switch).
  const [landscapeSwitches, setLandscapeSwitches] = useState(0);
  // The Snapshot chosen in the right panel that the next switch opens. Kept here rather than read from the URL,
  // since the router applies the new search params only after the switch has started loading.
  const snapshotToOpenOnSwitch = useRef<SnapshotSwitch>(null);

  // # endregion

  // #region Store state declaration
  const renderingServiceToggleVisualizationUpdating = useRenderingServiceStore(
    (state) => state.toggleVisualizationUpdating
  );
  const renderingServiceLandscapeData = useRenderingServiceStore((state) => state._landscapeData);
  const setLandscapeDataRenderingService = useRenderingServiceStore((state) => state.setLandscapeData);
  const setVisualizationPausedRenderingService = useRenderingServiceStore((state) => state.setVisualizationPaused);
  const renderingServiceTriggerRenderingForSelectedCommits = useRenderingServiceStore(
    (state) => state.triggerRenderingForSelectedCommits
  );
  const xrAllowed = useXrAllowed();
  const isScreenWallTile = useOwnTileIndex() !== undefined;
  const storedVisualizationMode = useLocalUserStore((state) => state.visualizationMode);
  const localUserVisualizationMode = xrAllowed ? storedVisualizationMode : 'browser';
  const setVisualizationMode = useLocalUserStore((state) => state.setVisualizationMode);
  const restartTimestampPollingAndVizUpdate = useTimestampRepositoryStore(
    (state) => state.restartTimestampPollingAndVizUpdate
  );
  const hasCommitData = useEvolutionDataRepositoryStore((state) =>
    Array.from(state._repoNameCommitTreeMap.values()).some((tree) =>
      tree.branches.some((branch) => branch.commits.length > 0)
    )
  );
  const hasRuntimeData = useTimestampRepositoryStore(
    (state) =>
      state.timestampsForDebugSnapshots.size > 0 ||
      Array.from(state.commitToTimestampMap.values()).some((timestamps) => timestamps.size > 0)
  );
  const setDefaultState = useCommitTreeStateStore((state) => state.setDefaultState);
  const snapshotToken = useSnapshotTokenStore((state) => state.snapshotToken);
  const landscapeTokenServiceToken = useLandscapeTokenStore((state) => state.token);
  const landscapeTokenRemoveToken = useLandscapeTokenStore((state) => state.removeToken);
  const snapshotSelected = useSnapshotTokenStore((state) => state.snapshotSelected);
  const joinedRoomCode = useRoomConnectionStore((state) => state.room?.roomId);

  // # endregion

  // #region Computed values
  const selectedChart = selectedChartOverride ?? (hasRuntimeData && !hasCommitData ? 'runtime-chart' : 'commit-chart');

  const isLandscapeExistentAndEmpty =
    renderingServiceLandscapeData !== null &&
    (!renderingServiceLandscapeData.flatLandscapeData ||
      Object.keys(renderingServiceLandscapeData.flatLandscapeData.cities).length === 0);

  const allLandscapeDataExistsAndNotEmpty =
    renderingServiceLandscapeData !== null &&
    renderingServiceLandscapeData.flatLandscapeData &&
    Object.keys(renderingServiceLandscapeData.flatLandscapeData.cities).length > 0;

  const { mode } = useParams();

  const showAR = localUserVisualizationMode === 'ar' || mode === 'ar';
  const showVR = localUserVisualizationMode === 'vr' || mode === 'vr';

  const isSingleLandscapeMode =
    import.meta.env.VITE_ONLY_SHOW_TOKEN.length > 0 && import.meta.env.VITE_ONLY_SHOW_TOKEN !== 'change-token';

  const shouldDisplayBottomBar = !showAR && !showVR && !isSingleLandscapeMode;

  // # endregion

  // #region useEffects

  useTimestampPolling();

  // Leaving the visualization leaves the Room. Declared first, so the Room's last state becomes the own state
  // before the cleanups below reset it.
  useEffect(
    () => () => {
      unmounted.current = true;
      void useRoomConnectionStore.getState().leaveRoom();
    },
    []
  );

  // The URL carries the joined Room's code, so it can be shared as a link to the Room.
  useEffect(() => {
    if (joiningRoomFromLink.current || searchParams.get(ROOM_PARAM) === (joinedRoomCode ?? null)) return;
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        if (joinedRoomCode) next.set(ROOM_PARAM, joinedRoomCode);
        else next.delete(ROOM_PARAM);
        return next;
      },
      { replace: true }
    );
  }, [joinedRoomCode, searchParams, setSearchParams]);

  useEffect(() => {
    if (
      landscapeTokenServiceToken === null &&
      !searchParams.get('landscapeToken') &&
      !searchParams.get(ROOM_PARAM) &&
      snapshotToken === null &&
      !snapshotSelected
    ) {
      navigate('/landscapes');
    }
  }, [landscapeTokenServiceToken, navigate, searchParams, snapshotToken, snapshotSelected]);

  useEffect(() => {
    return () => {
      landscapeTokenRemoveToken();
    };
  }, [landscapeTokenRemoveToken]);

  useEffect(() => {
    const handleToggleVisualizationUpdating = () => {
      renderingServiceToggleVisualizationUpdating();
    };

    eventEmitter.on('toggleVisualization', handleToggleVisualizationUpdating);

    return () => {
      eventEmitter.off('toggleVisualization', handleToggleVisualizationUpdating);
    };
  }, [renderingServiceToggleVisualizationUpdating]);

  // Another Landscape was opened while this one is shown (in a Room, the Host switched it): load it as if
  // the page was opened anew. Restoring a Snapshot sets the token of its own Landscape; that is no switch.
  useEffect(
    () =>
      useLandscapeTokenStore.subscribe((state, previous) => {
        const next = state.token?.value;
        const before = previous.token?.value;
        if (!next || !before || next === before || useSnapshotTokenStore.getState().snapshotSelected) return;
        setSearchParams(landscapeSearchParams(next), { replace: true });
        setLandscapeSwitches((switches) => switches + 1);
      }),
    [setSearchParams]
  );

  // Another Snapshot (or the live Landscape) was chosen in the right panel: load it as if the page was opened anew.
  useEffect(
    () =>
      onSnapshotSwitch((target) => {
        // Annotations are not part of the session reset; the next Snapshot restores its own.
        useAnnotationHandlerStore.getState().cleanup();
        if (target) {
          const { snapshot, isShared } = target;
          useSnapshotTokenStore.setState({ snapshotToken: null, snapshotSelected: true });
          snapshotToOpenOnSwitch.current = target;
          setSearchParams({
            landscapeToken: snapshot.landscapeToken.value,
            sharedSnapshot: String(isShared),
            owner: snapshot.owner,
            createdAt: snapshot.createdAt.toString(),
          });
        } else {
          const landscapeToken = useLandscapeTokenStore.getState().token?.value;
          useSnapshotTokenStore.setState({ snapshotToken: null, snapshotSelected: false });
          snapshotToOpenOnSwitch.current = null;
          if (landscapeToken) setSearchParams(landscapeSearchParams(landscapeToken));
        }
        setLandscapeSwitches((switches) => switches + 1);
      }),
    [setSearchParams]
  );

  // Entering a Room closed the open Snapshot: load the Landscape's live data, as after a switch.
  useEffect(
    () =>
      onSnapshotClosedForRoom(() => {
        const landscapeToken = useLandscapeTokenStore.getState().token?.value;
        if (landscapeToken) setSearchParams(landscapeSearchParams(landscapeToken), { replace: true });
        setLandscapeSwitches((switches) => switches + 1);
      }),
    [setSearchParams]
  );

  useEffect(() => {
    const initRenderingAndSetupListeners = async () => {
      // Opened from a Room link: join the Room first, which loads its Landscape like joining from the Rooms tab.
      if (joiningRoomFromLink.current) {
        const roomCode = searchParams.get(ROOM_PARAM)!;
        const roomLandscape = await joinRoomFromLink(roomCode);
        joiningRoomFromLink.current = false;
        if (unmounted.current) {
          // The page was left while joining.
          void useRoomConnectionStore.getState().leaveRoom();
          return;
        }
        if (!roomLandscape) {
          // Nothing to show: joining failed (the refusal is shown) or the Room has no Landscape.
          // Leaving the page leaves the Room again.
          if (roomLandscape === '') {
            useToastHandlerStore
              .getState()
              .showInfoToastMessage('The room has no Landscape open yet, so you left it again.', 'Collaboration');
          }
          navigate('/landscapes');
          return;
        }
        // The code as the Room has it (links may carry it in lower case).
        setSearchParams(landscapeSearchParams(roomLandscape), { replace: true });
      }

      resetVisualizationSessionState({ clearModels: true });

      const tokenFromUrl = searchParams.get('landscapeToken');
      if (!useLandscapeTokenStore.getState().token && tokenFromUrl) {
        const token = await requestLandscapeToken(tokenFromUrl);
        if (token) {
          useLandscapeTokenStore.getState().setToken(token);
        }
      }

      setLandscapeDataRenderingService(null);

      // set timelineDataObjectHandler where necessary
      useRenderingServiceStore.setState({
        _timelineDataObjectHandler: timelineDataObjectHandler,
      });

      useTimestampRepositoryStore.setState({
        _timelineDataObjectHandler: timelineDataObjectHandler,
      });

      setVisualizationPausedRenderingService(false);

      const switchedTo = snapshotToOpenOnSwitch.current;
      snapshotToOpenOnSwitch.current = null;
      const snapshotOwner = switchedTo ? switchedTo.snapshot.owner : searchParams.get('owner');
      const snapshotCreatedAt = switchedTo ? switchedTo.snapshot.createdAt.toString() : searchParams.get('createdAt');
      const isSharedSnapshot = switchedTo ? switchedTo.isShared : searchParams.get('sharedSnapshot') === 'true';
      // After a Landscape switch the new Landscape is loaded, not the Snapshot of the old one,
      // unless the switch was to another Snapshot.
      const openSnapshot = landscapeSwitches === 0 || switchedTo !== null;
      const shouldRestoreSnapshot =
        openSnapshot &&
        (useSnapshotTokenStore.getState().snapshotSelected || (snapshotOwner !== null && snapshotCreatedAt !== null));

      if (shouldRestoreSnapshot) {
        // A Snapshot is opened alone, never in a Room.
        if (!(await leaveRoomToOpenSnapshot())) {
          useSnapshotTokenStore.setState({ snapshotToken: null, snapshotSelected: false });
          navigate('/landscapes');
          return;
        }

        let loadedSnapshot = useSnapshotTokenStore.getState().snapshotToken;

        // Ignore a stale token that belongs to another snapshot than the one requested via URL.
        if (
          loadedSnapshot &&
          snapshotOwner &&
          snapshotCreatedAt &&
          (loadedSnapshot.owner !== snapshotOwner || loadedSnapshot.createdAt !== Number(snapshotCreatedAt))
        ) {
          loadedSnapshot = null;
        }

        if (!loadedSnapshot && snapshotOwner && snapshotCreatedAt) {
          loadedSnapshot = await requestSnapshot(snapshotOwner, Number(snapshotCreatedAt), isSharedSnapshot);
        }

        if (loadedSnapshot === null) {
          useToastHandlerStore.getState().showErrorToastMessage('Snapshot could not be loaded');
          navigate('/landscapes');
          return;
        }

        useSnapshotTokenStore.setState({
          snapshotToken: loadedSnapshot,
          snapshotSelected: true,
        });
        useLandscapeTokenStore.setState({
          token: loadedSnapshot.landscapeToken,
        });

        await restoreSnapshotFromToken(loadedSnapshot);
        return;
      }

      restartTimestampPollingAndVizUpdate([]);

      // Fetch repositories for evolution mode
      const fetchedCommitTrees = await useEvolutionDataRepositoryStore.getState().fetchRepositoryCommitTrees();

      // Storing the commit trees makes React draw the commit chart before anything that is awaited from here
      // on continues. So they are stored only now, and everything up to the request for the landscape of the
      // selected commits below runs without an await in between: the request is on its way before the chart
      // is drawn, instead of waiting for it.
      useEvolutionDataRepositoryStore.getState().storeRepositoryCommitTrees(fetchedCommitTrees);

      const repoNameCommitTreeMap = useEvolutionDataRepositoryStore.getState()._repoNameCommitTreeMap;

      const commitTreeState = useCommitTreeStateStore.getState();
      if (commitTreeState.getSelectedCommits().size === 0 && applyNewestCommitSelectionToState()) {
        markNewestCommitAutoSelectedForCurrentLandscape();
      }

      let showEvolutionVisualization = false;

      const updatedCommitTreeState = useCommitTreeStateStore.getState();
      const selectedRepo = updatedCommitTreeState._currentSelectedRepositoryName;
      const selectedCommitsForCurrentSelectedRepo = updatedCommitTreeState.getSelectedCommits().get(selectedRepo);
      const initialCommit1 =
        selectedCommitsForCurrentSelectedRepo && selectedCommitsForCurrentSelectedRepo.length > 0
          ? selectedCommitsForCurrentSelectedRepo[0].commitId
          : undefined;
      const initialCommit2 =
        selectedCommitsForCurrentSelectedRepo && selectedCommitsForCurrentSelectedRepo.length > 1
          ? selectedCommitsForCurrentSelectedRepo[1].commitId
          : undefined;

      // check what kind of rendering we should start
      if (initialCommit1 && initialCommit1.length > 0) {
        showEvolutionVisualization = setDefaultState(repoNameCommitTreeMap, initialCommit1, initialCommit2);
      }

      if (showEvolutionVisualization) {
        await renderingServiceTriggerRenderingForSelectedCommits();
      } else {
        applyRuntimeVisualizationDefaults();
        // Polling was already started above, so that the runtime data is requested without waiting for the
        // commit trees. Starting it again would request all Timestamps and the landscape a second time, so
        // that is done only if polling has been stopped since.
        if (!useTimestampPollingStore.getState().isPolling) {
          restartTimestampPollingAndVizUpdate([]);
        }
      }
    };

    initRenderingAndSetupListeners();

    return () => {
      useCommitTreeStateStore.getState().resetSelectedCommits();
      resetVisualizationSessionState({ clearModels: true });

      useEvolutionDataRepositoryStore.getState().resetAllEvolutionData();
      useImmersiveViewStore.getState().exitImmersive();
      usePopupHandlerStore.getState().cleanup();
      useRenderingServiceStore.getState().resetAllRenderingStates();
      useTimestampPollingStore.getState().resetState();
      useTimestampRepositoryStore.getState().resetState();

      setVisualizationMode('browser');
    };
  }, [landscapeSwitches]);

  // The first visit starts the onboarding tour once the Landscape is shown. A Tile of a Screen Wall has nobody
  // in front of it to take the tour.
  const showsBrowserVisualization = localUserVisualizationMode === 'browser' && !showAR && !showVR;
  useEffect(() => {
    if (!allLandscapeDataExistsAndNotEmpty || !showsBrowserVisualization || isScreenWallTile || hasSeenTour()) {
      return;
    }
    const timeout = setTimeout(() => useOnboardingStore.getState().startTour(), TOUR_START_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [allLandscapeDataExistsAndNotEmpty, showsBrowserVisualization, isScreenWallTile]);

  // Leaving the page ends the tour and "What's this?" mode. The tour isn't marked as seen then.
  useEffect(
    () => () => {
      useOnboardingStore.setState({ tourOpen: false, whatsThis: false });
    },
    []
  );

  // Countdown timer for loading screen - syncs with actual fetch intervals
  useEffect(() => {
    if (!allLandscapeDataExistsAndNotEmpty && !isLandscapeExistentAndEmpty) {
      // Start the countdown anew when the loading screen appears
      setCountdown(pollIntervalSeconds);
      const countdownTick = () => setCountdown((c) => (c <= 0 ? pollIntervalSeconds : c - 1));
      const interval = setInterval(countdownTick, 1000);

      return () => clearInterval(interval);
    }
  }, [allLandscapeDataExistsAndNotEmpty, isLandscapeExistentAndEmpty, pollIntervalSeconds]);

  // Reset countdown when timestamp polling actually starts
  useEffect(() => {
    const handlePollingStart = () => {
      setCountdown(pollIntervalSeconds);
    };

    eventEmitter.on(TIMESTAMP_POLLING_START_EVENT, handlePollingStart);

    return () => {
      eventEmitter.off(TIMESTAMP_POLLING_START_EVENT, handlePollingStart);
    };
  }, [pollIntervalSeconds]);

  // #endregion

  // #region Rendering

  // Use minimal setup for AR/VR
  if (localUserVisualizationMode === 'vr' || localUserVisualizationMode === 'ar') {
    return (
      <div id="vizspace">
        <XrRendering landscapeData={renderingServiceLandscapeData} />{' '}
      </div>
    );
  }

  // Browser mode
  return (
    <BottomBarContext value={{ ...bottomBarState, ...bottomBarActions, selectedChart }}>
      <div id="vizspace">
        {/* Loading screen  */}
        {!allLandscapeDataExistsAndNotEmpty && (
          <div className="loading-screen-container">
            <div className="loading-screen-content">
              {isLandscapeExistentAndEmpty ? (
                <h2 className="loading-screen-title">Received empty Landscape from Landscape Service.</h2>
              ) : (
                <>
                  <h2 className="loading-screen-title">Loading Landscape Data ...</h2>
                  <p className="loading-screen-message">Landscape data is being fetched every 10 seconds.</p>
                  <div className="loading-screen-countdown">Next fetch in: {countdown}s</div>
                  <div className="loading-screen-spinner" role="status" aria-label="Loading"></div>
                  <Button
                    variant="primary"
                    onClick={() => void pollTimestampsNow()}
                    className="loading-screen-poll-button"
                  >
                    Fetch Now
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        <BrowserRendering />
      </div>

      {shouldDisplayBottomBar && <BottomBar timelineDataObjectHandler={timelineDataObjectHandler} />}

      <PlayPauseButton />
      <PausedIndicator />

      <OnboardingTour />
      <WhatsThis />
    </BottomBarContext>
  );

  // #endregion
}
