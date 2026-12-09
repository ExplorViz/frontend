import { SelectedCommit, useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useReloadHandlerStore } from 'explorviz-frontend/src/stores/landscape/reload-handler';
import { useEvolutionDataRepositoryStore } from 'explorviz-frontend/src/stores/repos/evolution-data-repository';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useVisibilityServiceStore } from 'explorviz-frontend/src/stores/evolution/visibility-service';
import { animatePlayPauseIcon } from 'explorviz-frontend/src/utils/animate';
import { BuildingComparisonVisibility } from 'explorviz-frontend/src/utils/city-rendering/building-comparison-visibility';
import { filterFlatLandscapeByBuildingComparisonVisibility } from 'explorviz-frontend/src/utils/city-rendering/flat-landscape-filter';
import { areArraysEqual } from 'explorviz-frontend/src/utils/helpers/array-helpers';
import { combineDynamicLandscapeData } from 'explorviz-frontend/src/utils/landscape-dynamic-helpers';
import { CommSummary } from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/communication';
import { FlatLandscape, getAllIdsOfFlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { LandscapeData } from 'explorviz-frontend/src/utils/landscape-schemes/landscape-data';
import { haveSameTelemetryMetrics } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/entity-metrics';
import { DynamicLandscapeData } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/traces';
import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import TimelineDataObjectHandler from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import { create } from 'zustand';

type AnalysisMode = 'evolution' | 'runtime' | 'evolution+runtime' | 'evolution comparison';

export type EvolutionModeRenderingConfiguration = {
  renderDynamic: boolean;
  renderStatic: boolean;
  renderOnlyDifferences: boolean;
  buildingComparisonVisibility: BuildingComparisonVisibility;
};

interface RenderingServiceState {
  previousFlatLandscapeIds: string[];
  currentRuntimeLandscapeData: Map<string, LandscapeData>;
  _timelineDataObjectHandler: TimelineDataObjectHandler | null;
  _landscapeData: LandscapeData | null;
  _visualizationPaused: boolean;
  _analysisMode: AnalysisMode;
  _userInitiatedStaticDynamicCombination: boolean;
  timelineUpdateVersion: number;
  triggerRenderingForGivenTimestamps: (commitToSelectedTimestampMap: Map<string, Timestamp[]>) => Promise<void>;
  triggerRenderingForGivenLandscapeData: (
    flatData: FlatLandscape,
    dynamicData: DynamicLandscapeData,
    aggregatedFileCommunication: CommSummary
  ) => void;
  triggerRenderingForSelectedCommits: () => Promise<void>;
  rerenderEvolutionLandscapeWithCurrentFilter: () => void;
  refreshCurrentEvolutionLandscape: () => void;
  _applyEvolutionLayoutFilter: (flatLandscape: FlatLandscape) => FlatLandscape;
  _mapTimestampsToEpochs: (commitToSelectedTimestampMap: Map<string, Timestamp[]>) => Map<string, bigint[]>;
  _fetchRuntimeLandscapeData: (
    commitToSelectedTimestampMap: Map<string, Timestamp[]>,
    signal?: AbortSignal
  ) => Promise<Map<string, LandscapeData>>;
  _combineLandscapeData: (
    prevLandscapeData: LandscapeData | undefined,
    newLandscapeData: LandscapeData
  ) => LandscapeData;
  _getCombineDynamicLandscapeData: (commitToLandscapeDataMap: Map<string, LandscapeData>) => DynamicLandscapeData;
  _requiresRerendering: (
    newFlatLandscape: FlatLandscape,
    newDynamicLandscapeData: DynamicLandscapeData,
    newAggregatedCommunication: CommSummary
  ) => boolean;
  _updateTimelineData: (commitToSelectedTimestampMap: Map<string, Timestamp[]>) => void;
  _setEvolutionModeActiveAndHandleRendering: (
    repositoryName: string,
    repoNameToSelectedCommits: Map<string, SelectedCommit[]>
  ) => Promise<void>;
  _setRuntimeModeActive: () => void;
  setAnalysisModeFromEvolutionRenderingConfig: (config: EvolutionModeRenderingConfiguration) => void;
  _handleError: (e: any) => void;
  toggleVisualizationUpdating: () => void;
  resumeVisualizationUpdating: () => void;
  /** Resumes updating and shows the newest Timestamp of every commit right away. */
  resumeVisualizationAtNewestTimestamps: () => void;
  pauseVisualizationUpdating: (forceTimelineUpdate?: boolean) => void;
  resetAllRenderingStates: () => void;
  setLandscapeData: (data: LandscapeData | null) => void;
  /** Updates a city's name in the currently rendered flat landscape snapshot. */
  updateCityName: (cityId: string, name: string) => void;
  setVisualizationPaused: (data: boolean) => void;
}

/**
 * Aborts the runtime landscape request in flight once a newer one starts,
 * so that a slow response cannot overwrite the landscape of a later selection.
 */
let runtimeLandscapeRequest: AbortController | null = null;

export const useRenderingServiceStore = create<RenderingServiceState>((set, get) => ({
  previousFlatLandscapeIds: [],
  currentRuntimeLandscapeData: new Map<string, LandscapeData>(),
  _timelineDataObjectHandler: null,
  _landscapeData: null, // tracked
  _visualizationPaused: false, // tracked
  _analysisMode: 'runtime', // tracked
  _userInitiatedStaticDynamicCombination: false, // private
  timelineUpdateVersion: 0,

  setLandscapeData: (data: LandscapeData | null) => {
    set({ _landscapeData: data });
  },

  updateCityName: (cityId, name) => {
    const landscapeData = get()._landscapeData;
    const city = landscapeData?.flatLandscapeData?.cities[cityId];
    if (!landscapeData?.flatLandscapeData || !city) {
      return;
    }
    set({
      _landscapeData: {
        ...landscapeData,
        flatLandscapeData: {
          ...landscapeData.flatLandscapeData,
          cities: {
            ...landscapeData.flatLandscapeData.cities,
            [cityId]: { ...city, name },
          },
        },
      },
    });
  },

  setVisualizationPaused: (data: boolean) => {
    set({ _visualizationPaused: data });
  },

  triggerRenderingForGivenTimestamps: async (commitToSelectedTimestampMap: Map<string, Timestamp[]>) => {
    if (!get()._timelineDataObjectHandler) {
      throw new Error('Timestamp Repository needs TimelineDataObjectHandler');
    }

    if (
      (get()._analysisMode === 'evolution' || get()._analysisMode === 'evolution comparison') &&
      !get()._userInitiatedStaticDynamicCombination
    ) {
      return;
    }

    runtimeLandscapeRequest?.abort();
    const request = new AbortController();
    runtimeLandscapeRequest = request;

    try {
      const fetchedRuntimeLandscapeData = await get()._fetchRuntimeLandscapeData(
        commitToSelectedTimestampMap,
        request.signal
      );
      if (request.signal.aborted) {
        return;
      }

      let combinedRuntimeLandscapeData: LandscapeData = {
        dynamicLandscapeData: [],
        aggregatedFileCommunication: {
          metrics: {},
          communications: [],
          fromUnixNano: BigInt(0),
          toUnixNano: BigInt(0),
        },
        flatLandscapeData: {} as FlatLandscape,
      };

      if (fetchedRuntimeLandscapeData.size > 0) {
        fetchedRuntimeLandscapeData.forEach((landscapeData) => {
          combinedRuntimeLandscapeData = get()._combineLandscapeData(combinedRuntimeLandscapeData, landscapeData);
        });

        const dynamicToRender = combinedRuntimeLandscapeData.dynamicLandscapeData;

        const flatToRender = combinedRuntimeLandscapeData.flatLandscapeData;

        const aggregatedToRender = combinedRuntimeLandscapeData.aggregatedFileCommunication;

        if (get()._requiresRerendering(flatToRender, dynamicToRender, aggregatedToRender)) {
          get().triggerRenderingForGivenLandscapeData(flatToRender, dynamicToRender, aggregatedToRender);
        }
      }

      get()._updateTimelineData(commitToSelectedTimestampMap);

      useTimestampStore.getState().updateSelectedTimestamp(get()._mapTimestampsToEpochs(commitToSelectedTimestampMap));

      set({
        currentRuntimeLandscapeData: fetchedRuntimeLandscapeData ?? new Map(),
      });
    } catch (e) {
      if (request.signal.aborted) {
        return;
      }
      get()._handleError(e);
    }
  },

  triggerRenderingForGivenLandscapeData: (
    flatData: FlatLandscape,
    dynamicData: DynamicLandscapeData,
    aggregatedFileCommunication: CommSummary
  ) => {
    set({
      _landscapeData: {
        dynamicLandscapeData: dynamicData,
        aggregatedFileCommunication: aggregatedFileCommunication,
        flatLandscapeData: flatData,
      },
    });
  },

  _applyEvolutionLayoutFilter: (flatLandscape: FlatLandscape): FlatLandscape => {
    const repositoryName = useCommitTreeStateStore.getState()._currentSelectedRepositoryName;
    const selectedCommits = useCommitTreeStateStore.getState().getSelectedCommits();
    const isDiffMode = (selectedCommits.get(repositoryName)?.length || 0) === 2;

    if (!isDiffMode) {
      return flatLandscape;
    }

    const { buildingComparisonVisibility } = useVisibilityServiceStore
      .getState()
      .getCloneOfEvolutionModeRenderingConfiguration();

    return filterFlatLandscapeByBuildingComparisonVisibility(flatLandscape, buildingComparisonVisibility);
  },

  rerenderEvolutionLandscapeWithCurrentFilter: (): void => {
    if (get()._analysisMode !== 'evolution comparison') {
      return;
    }
    get().refreshCurrentEvolutionLandscape();
  },

  refreshCurrentEvolutionLandscape: (): void => {
    if (get()._analysisMode === 'runtime') {
      return;
    }

    const repositoryName = useCommitTreeStateStore.getState()._currentSelectedRepositoryName;
    const evolutionLandscapeMap = useEvolutionDataRepositoryStore.getState().getRepoNameToFlatLandscapeMap();
    const selectedFlatLandscape =
      evolutionLandscapeMap.get(repositoryName) ?? evolutionLandscapeMap.values().next().value;

    if (selectedFlatLandscape === undefined) {
      return;
    }

    const filteredFlatLandscape = get()._applyEvolutionLayoutFilter(selectedFlatLandscape);

    get().triggerRenderingForGivenLandscapeData(
      filteredFlatLandscape,
      get()._landscapeData?.dynamicLandscapeData ?? [],
      get()._landscapeData?.aggregatedFileCommunication ?? {
        metrics: {},
        communications: [],
        fromUnixNano: BigInt(0),
        toUnixNano: BigInt(0),
      }
    );
  },

  triggerRenderingForSelectedCommits: async (): Promise<void> => {
    try {
      const repoNameToSelectedCommits: Map<string, SelectedCommit[]> = useCommitTreeStateStore
        .getState()
        .getSelectedCommits();
      const currentSelectedRepo = useCommitTreeStateStore.getState()._currentSelectedRepositoryName;

      // Always pause when the selected commits change
      get().pauseVisualizationUpdating(false);
      useTimestampRepositoryStore.getState().stopTimestampPolling();

      if (repoNameToSelectedCommits.size > 0) {
        await get()._setEvolutionModeActiveAndHandleRendering(currentSelectedRepo, repoNameToSelectedCommits);
      } else {
        get()._setRuntimeModeActive();
      }
    } catch (error) {
      get()._handleError(error);
    }
  },

  // private
  _mapTimestampsToEpochs: (commitToSelectedTimestampMap: Map<string, Timestamp[]>): Map<string, bigint[]> => {
    const commitToSelectedEpochMap: Map<string, bigint[]> = new Map();
    for (const [commitId, selectedTimestampsForACommit] of commitToSelectedTimestampMap.entries()) {
      commitToSelectedEpochMap.set(
        commitId,
        selectedTimestampsForACommit.map((timestamp) => timestamp.fromUnixNano)
      );
    }
    return commitToSelectedEpochMap;
  },

  // private
  _fetchRuntimeLandscapeData: async (
    commitToSelectedTimestampMap: Map<string, Timestamp[]>,
    signal?: AbortSignal
  ): Promise<Map<string, LandscapeData>> => {
    const commitToRuntimeLandscapeDataMap = new Map<string, LandscapeData>();

    for (const [commitId, timestamps] of commitToSelectedTimestampMap) {
      let timestampsToFetch = timestamps;
      if (timestampsToFetch.length === 0) {
        const timelineData = get()._timelineDataObjectHandler?.timelineDataObject.get(commitId);
        if (timelineData && timelineData.timestamps.length > 0) {
          timestampsToFetch = [timelineData.timestamps[timelineData.timestamps.length - 1]];
        } else {
          continue;
        }
      }

      const sortedTimestamps = [...timestampsToFetch].sort((a, b) => {
        const diff = a.fromUnixNano - b.fromUnixNano;
        return diff > 0n ? 1 : diff < 0n ? -1 : 0;
      });

      const timestampFrom = sortedTimestamps[0].fromUnixNano;
      let timestampTo = undefined;
      if (sortedTimestamps.length > 1) {
        // A selected time range includes the Time Window of its last Timestamp
        const lastTimestamp = sortedTimestamps[sortedTimestamps.length - 1];
        timestampTo =
          lastTimestamp.toUnixNano > lastTimestamp.fromUnixNano ? lastTimestamp.toUnixNano : lastTimestamp.fromUnixNano;
      }

      const [latestFetchedFlatLandscapeData, latestFetchedDynamicLandscapeData, latestFetchedAggregatedCommunication] =
        await useReloadHandlerStore.getState().loadLandscapeByTimestamp(timestampFrom, timestampTo, signal);

      commitToRuntimeLandscapeDataMap.set(commitId, {
        dynamicLandscapeData: latestFetchedDynamicLandscapeData,
        aggregatedFileCommunication: latestFetchedAggregatedCommunication,
        flatLandscapeData: latestFetchedFlatLandscapeData,
      });
    }
    return commitToRuntimeLandscapeDataMap;
  },

  // private
  _combineLandscapeData: (
    prevLandscapeData: LandscapeData | undefined,
    newLandscapeData: LandscapeData
  ): LandscapeData => {
    if (prevLandscapeData) {
      const newFlatLandscapeData = newLandscapeData.flatLandscapeData ?? prevLandscapeData.flatLandscapeData;
      return {
        dynamicLandscapeData: combineDynamicLandscapeData(
          prevLandscapeData.dynamicLandscapeData,
          newLandscapeData.dynamicLandscapeData
        ),
        aggregatedFileCommunication: newLandscapeData.aggregatedFileCommunication, // For now, just take the new one or merge them if needed
        flatLandscapeData: newFlatLandscapeData,
      };
    } else {
      return newLandscapeData;
    }
  },

  // private
  _getCombineDynamicLandscapeData: (commitToLandscapeDataMap: Map<string, LandscapeData>): DynamicLandscapeData => {
    const combinedDynamicLandscapeData: DynamicLandscapeData = [];

    commitToLandscapeDataMap.forEach((landscapeData) => {
      combinedDynamicLandscapeData.push(...landscapeData.dynamicLandscapeData);
    });
    return combinedDynamicLandscapeData;
  },

  // private
  _requiresRerendering: (
    newFlatLandscapeData: FlatLandscape,
    newDynamicLandscapeData: DynamicLandscapeData,
    newAggregatedCommunication: CommSummary
  ) => {
    let requiresRerendering = false;
    const latestFlatLandscapeIds = getAllIdsOfFlatLandscape(newFlatLandscapeData);
    const previousFlatLandscapeData = get()._landscapeData?.flatLandscapeData;

    if (
      get()._landscapeData === null ||
      !areArraysEqual(latestFlatLandscapeIds, get().previousFlatLandscapeIds) ||
      // Telemetry metrics can change without the communication, e.g. with new logs.
      (previousFlatLandscapeData !== undefined &&
        !haveSameTelemetryMetrics(newFlatLandscapeData, previousFlatLandscapeData)) ||
      !areArraysEqual(
        newDynamicLandscapeData,
        get()._getCombineDynamicLandscapeData(get().currentRuntimeLandscapeData)
      ) ||
      (newAggregatedCommunication &&
        !areArraysEqual(
          newAggregatedCommunication.communications,
          get()._landscapeData?.aggregatedFileCommunication?.communications ?? []
        ))
    ) {
      requiresRerendering = true;
    }
    set({ previousFlatLandscapeIds: latestFlatLandscapeIds });
    return requiresRerendering;
  },

  // private
  _updateTimelineData: (commitToSelectedTimestampMap: Map<string, Timestamp[]>) => {
    if (commitToSelectedTimestampMap.size > 0) {
      for (const [commitId, selectedTimestamps] of commitToSelectedTimestampMap.entries()) {
        get()._timelineDataObjectHandler?.updateSelectedTimestampsForCommit(selectedTimestamps, commitId);
      }
      set((state) => {
        const next = state.timelineUpdateVersion + 1;

        return { timelineUpdateVersion: next };
      });
    }
  },

  _setEvolutionModeActiveAndHandleRendering: async (
    repositoryName: string,
    repoNameToSelectedCommits: Map<string, SelectedCommit[]>
  ) => {
    if (get()._analysisMode === 'runtime') {
      useToastHandlerStore.getState().showInfoToastMessage('Switching to evolution mode.');
      // Reset all timestamp data upon first change to evolution mode
      useTimestampRepositoryStore.getState().resetState();
    }

    const hasTwoCommitsInAnyRepository = Array.from(repoNameToSelectedCommits.values()).some(
      (commits) => commits.length >= 2
    );
    set({
      _analysisMode: hasTwoCommitsInAnyRepository ? 'evolution comparison' : 'evolution',
    });

    // The social metrics do not depend on the structure, so both are requested at once.
    const structureStored = useEvolutionDataRepositoryStore
      .getState()
      .fetchAndStoreEvolutionDataForSelectedCommits(repoNameToSelectedCommits);
    const socialMetricsLoaded = useSocialMetricsStore
      .getState()
      .loadForSelection(repositoryName, repoNameToSelectedCommits.get(repositoryName) ?? []);

    await structureStored;

    // Social metrics that are there already become part of the landscape before it is rendered. Later
    // ones are merged into the rendered landscape when they arrive, which the landscape does not wait for.
    const hasStructure = useEvolutionDataRepositoryStore.getState().getRepoNameToFlatLandscapeMap().size > 0;
    const socialMetricsApplied = hasStructure && useSocialMetricsStore.getState().applyLoadedMetrics({ render: false });

    const evolutionLandscapeMap = useEvolutionDataRepositoryStore.getState().getRepoNameToFlatLandscapeMap();

    const selectedFlatLandscape =
      evolutionLandscapeMap.get(repositoryName) ?? evolutionLandscapeMap.values().next().value;

    const flattenedSelectedCommits: SelectedCommit[] = Array.from(repoNameToSelectedCommits.values()).flat();

    if (selectedFlatLandscape !== undefined) {
      let combinedDynamicLandscapeData: DynamicLandscapeData = [];

      for (const commit of flattenedSelectedCommits) {
        const potentialRuntimeData = get().currentRuntimeLandscapeData.get(commit.commitId);

        if (potentialRuntimeData) {
          combinedDynamicLandscapeData = combineDynamicLandscapeData(
            combinedDynamicLandscapeData,
            potentialRuntimeData.dynamicLandscapeData
          );
        }
      }

      // Remove timestamp and landscape data with commits that are not selected anymore
      let notSelectedCommitIds: string[] = Array.from(get().currentRuntimeLandscapeData.keys()).flat();

      notSelectedCommitIds = notSelectedCommitIds.filter(
        (commitId1) => !flattenedSelectedCommits.some(({ commitId: id2 }) => id2 === commitId1)
      );

      for (const commitIdToBeRemoved of notSelectedCommitIds) {
        const newCRLD = get().currentRuntimeLandscapeData;
        const newTDOH = get()._timelineDataObjectHandler;
        newCRLD.delete(commitIdToBeRemoved);
        useTimestampRepositoryStore.getState().commitToTimestampMap.delete(commitIdToBeRemoved);
        newTDOH?.timelineDataObject.delete(commitIdToBeRemoved);
        set({
          currentRuntimeLandscapeData: newCRLD,
          _timelineDataObjectHandler: newTDOH,
        });
      }

      get().triggerRenderingForGivenLandscapeData(
        get()._applyEvolutionLayoutFilter(selectedFlatLandscape),
        combinedDynamicLandscapeData,
        { metrics: {}, communications: [], fromUnixNano: 0n, toUnixNano: 0n } // Default for evolution mode for now
      );
      if (!socialMetricsApplied) {
        void socialMetricsLoaded.then((loaded) => {
          if (loaded) {
            useSocialMetricsStore.getState().applyLoadedMetrics({ render: true });
          }
        });
      }
    }

    useTimestampRepositoryStore.getState().restartTimestampPollingAndVizUpdate(flattenedSelectedCommits);
  },

  // private
  _setRuntimeModeActive: () => {
    if (
      get()._analysisMode === 'evolution' ||
      get()._analysisMode === 'evolution comparison' ||
      get()._analysisMode === 'evolution+runtime'
    ) {
      useToastHandlerStore.getState().showInfoToastMessage('Switching to cross-commit runtime visualization.');
      set({ _analysisMode: 'runtime' });

      set({ _userInitiatedStaticDynamicCombination: false });
    }

    get().resetAllRenderingStates();
    useTimestampRepositoryStore.getState().resetState();
    useTimestampRepositoryStore.getState().restartTimestampPollingAndVizUpdate([]);
  },

  setAnalysisModeFromEvolutionRenderingConfig: (config: EvolutionModeRenderingConfiguration) => {
    if (config.renderOnlyDifferences) {
      set({ _analysisMode: 'evolution comparison' });
    } else if (config.renderStatic && config.renderDynamic) {
      set({ _analysisMode: 'evolution+runtime' });
    } else if (config.renderStatic) {
      set({ _analysisMode: 'evolution' });
    } else {
      set({ _analysisMode: 'runtime' });
    }
  },

  // private
  _handleError: (e: any) => {
    useToastHandlerStore.getState().showErrorToastMessage('An error occured for the rendering!');
    console.error(e);

    get().resumeVisualizationUpdating();
  },

  toggleVisualizationUpdating: () => {
    if (get()._visualizationPaused) {
      get().resumeVisualizationUpdating();
    } else {
      get().pauseVisualizationUpdating(false);
    }
  },

  resumeVisualizationUpdating: () => {
    if (get()._visualizationPaused) {
      set({ _visualizationPaused: false });

      get()._timelineDataObjectHandler?.updateHighlightedMarkerColorForSelectedCommits(false);
      animatePlayPauseIcon(false);
    }
  },

  resumeVisualizationAtNewestTimestamps: () => {
    get().resumeVisualizationUpdating();

    // Polling would continue with the Timestamp after the selected one, and only when the next one arrives
    const newestTimestamps = new Map<string, Timestamp[]>();
    for (const [commitId, timelineData] of get()._timelineDataObjectHandler?.timelineDataObject ?? []) {
      const newest = timelineData.timestamps.at(-1);
      if (newest) {
        newestTimestamps.set(commitId, [newest]);
      }
    }
    if (newestTimestamps.size > 0) {
      // Selects them in the runtime chart as well, once they are loaded
      void get().triggerRenderingForGivenTimestamps(newestTimestamps);
    }
  },

  pauseVisualizationUpdating: () => {
    if (!get()._visualizationPaused) {
      set({ _visualizationPaused: true });

      get()._timelineDataObjectHandler?.updateHighlightedMarkerColorForSelectedCommits(true);
      animatePlayPauseIcon(true);
    }
  },

  resetAllRenderingStates: () => {
    runtimeLandscapeRequest?.abort();
    runtimeLandscapeRequest = null;
    useSocialMetricsStore.getState().reset();
    set({
      _userInitiatedStaticDynamicCombination: false,
      _landscapeData: null,
      currentRuntimeLandscapeData: new Map(),
    });
  },
}));
