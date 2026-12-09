import { useEffect, useRef } from 'react';

import {
  getLanguageCountsFromBuildings,
  getLanguageFileExtensionStatsFromBuildings,
  MetricRange,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import {
  beginLandscapeRenderTask,
  waitForNextPaint,
} from 'explorviz-frontend/src/stores/landscape/landscape-render-progress';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  collectFilteredBuildings,
  compileBuildingFilter,
  getBuildingIdsWithCommunication,
  getMetricFilterBounds,
} from 'explorviz-frontend/src/utils/city-rendering/building-filter';
import { markFilteredFrom } from 'explorviz-frontend/src/utils/city-rendering/filtered-landscapes';
import {
  collapseDistrictsWithoutBuildings,
  pruneFlatLandscapeByRemainingBuildings,
  removeCitiesWithoutBuildings,
} from 'explorviz-frontend/src/utils/city-rendering/flat-landscape-filter';
import {
  FlatLandscape,
  getFlatLandscapeEntityType,
} from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { LandscapeData } from 'explorviz-frontend/src/utils/landscape-schemes/landscape-data';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { useShallow } from 'zustand/react/shallow';

interface EntityFilteringApplierProps {
  readonly landscapeData: LandscapeData;
}

const getDefaultMetricRanges = (
  metricBounds: Record<string, { min: number; max: number }>
): Record<string, MetricRange> =>
  Object.fromEntries(
    Object.entries(metricBounds).map(([metricName, bounds]) => [
      metricName,
      { min: bounds.min, max: Number.POSITIVE_INFINITY },
    ])
  );

function syncLayoutStoreWithFlatLandscape(flatLandscape: FlatLandscape): void {
  const layoutState = useLayoutStore.getState();
  const prunedLayoutMap = new Map<string, BoxLayout>();

  layoutState.fullLayoutMap.forEach((layout, entityId) => {
    if (entityId === 'landscape') {
      prunedLayoutMap.set(entityId, layout);
      return;
    }

    const entityType = getFlatLandscapeEntityType(entityId, flatLandscape);
    if (entityType === 'city' && flatLandscape.cities[entityId]) {
      prunedLayoutMap.set(entityId, layout);
    } else if (entityType === 'district' && flatLandscape.districts[entityId]) {
      prunedLayoutMap.set(entityId, layout);
    } else if (entityType === 'building' && flatLandscape.buildings[entityId]) {
      prunedLayoutMap.set(entityId, layout);
    }
  });

  layoutState.updateLayouts(prunedLayoutMap, flatLandscape);
}

/**
 * Shows the filtered landscape at once, before the landscape watcher has laid it out again. That only
 * works for a landscape whose buildings all have a place in the current layout, i.e. one filtered from
 * what is on screen. Any other (e.g. that of another commit) is left to the watcher, which sets the
 * models together with their layout.
 */
function syncModelStoreToFlatLandscape(flatLandscape: FlatLandscape): void {
  const { buildingLayouts } = useLayoutStore.getState();
  for (const buildingId in flatLandscape.buildings) {
    if (!buildingLayouts.has(buildingId)) {
      return;
    }
  }

  useModelStore.getState().setCities(Object.values(flatLandscape.cities));
  useModelStore.getState().setDistricts(Object.values(flatLandscape.districts));
  useModelStore.getState().setBuildings(Object.values(flatLandscape.buildings));
  syncLayoutStoreWithFlatLandscape(flatLandscape);
}

export default function EntityFilteringApplier({ landscapeData }: EntityFilteringApplierProps) {
  const { flatLandscapeData } = landscapeData;
  const triggerRenderingForGivenLandscapeData = useRenderingServiceStore(
    (state) => state.triggerRenderingForGivenLandscapeData
  );
  const hiddenModelTypes = useVisualizationStore((state) => state.hiddenModelTypes);
  const hiddenLanguages = useVisualizationStore((state) => state.hiddenLanguages);
  const setFilterHiddenBuildingIds = useVisualizationStore((state) => state.actions.setFilterHiddenBuildingIds);
  const commitToSelectedTimestamp = useTimestampStore((state) => state.commitToSelectedTimestamps);

  const {
    filterMode,
    inclusionExpressions,
    exclusionExpressions,
    metricRanges,
    hideEmptyDistricts,
    hideEmptyCities,
    hideEntitiesWithoutCommunication,
  } = useEntityFilteringStore(
    useShallow((state) => ({
      filterMode: state.filterMode,
      inclusionExpressions: state.inclusionExpressions,
      exclusionExpressions: state.exclusionExpressions,
      metricRanges: state.metricRanges,
      hideEmptyDistricts: state.hideEmptyDistricts,
      hideEmptyCities: state.hideEmptyCities,
      hideEntitiesWithoutCommunication: state.hideEntitiesWithoutCommunication,
    }))
  );
  const setMetricRanges = useEntityFilteringStore((state) => state.actions.setMetricRanges);
  const setBaselineLanguageStats = useEntityFilteringStore((state) => state.actions.setBaselineLanguageStats);
  const setBaselineLanguageFileExtensionStats = useEntityFilteringStore(
    (state) => state.actions.setBaselineLanguageFileExtensionStats
  );
  const setBaselineFlatLandscape = useEntityFilteringStore((state) => state.actions.setBaselineFlatLandscape);
  const setBaselineCommunicatingBuildingIds = useEntityFilteringStore(
    (state) => state.actions.setBaselineCommunicatingBuildingIds
  );

  const latestLandscapeDataRef = useRef<LandscapeData>(landscapeData);
  const latestFlatLandscapeDataRef = useRef<FlatLandscape>(flatLandscapeData);
  // The landscape this applier rendered last. Every other landscape that arrives (another commit
  // selection, a commit comparison, the commit-chart comparison categories, new runtime data) is
  // what the entity filters apply to from then on.
  const renderedByApplierRef = useRef<FlatLandscape | null>(null);
  const hiddenBuildingIdsByFilterRef = useRef<Set<string>>(new Set());
  const removeModePrunedRenderedRef = useRef<boolean>(false);
  const initialLandscapeData = useRef<LandscapeData>(landscapeData);
  const initialFlatLandscapeData = useRef<FlatLandscape>(flatLandscapeData);

  const inclusionExpressionValues = inclusionExpressions.map((option) => option.value);
  const exclusionExpressionValues = exclusionExpressions.map((option) => option.value);

  const applyFilters = (ranges: Record<string, MetricRange> = metricRanges) => {
    const baselineFlatLandscape = initialFlatLandscapeData.current;
    const compiledFilter = compileBuildingFilter({
      filterMode,
      hiddenModelTypes,
      hiddenLanguages,
      inclusionExpressions: inclusionExpressionValues,
      exclusionExpressions: exclusionExpressionValues,
      metricRanges: ranges,
      communicatingBuildingIds: hideEntitiesWithoutCommunication
        ? useEntityFilteringStore.getState().baselineCommunicatingBuildingIds
        : undefined,
    });
    const buildingIdsToFilter = collectFilteredBuildings(baselineFlatLandscape.buildings, compiledFilter);
    const renderedFlatLandscape = useRenderingServiceStore.getState()._landscapeData?.flatLandscapeData;

    const restoreBaselineLandscape = () => {
      syncLayoutStoreWithFlatLandscape(baselineFlatLandscape);
      renderedByApplierRef.current = baselineFlatLandscape;
      triggerRenderingForGivenLandscapeData(
        baselineFlatLandscape,
        initialLandscapeData.current.dynamicLandscapeData,
        initialLandscapeData.current.aggregatedFileCommunication
      );
      removeModePrunedRenderedRef.current = false;
    };

    // In Hide mode, districts and cities without buildings are hidden by the
    // visibility checks; in Remove mode they are removed from the landscape here.
    const removesDistrictsWithoutBuildings = filterMode === 'Remove' && hideEmptyDistricts;
    const removesCitiesWithoutBuildings = filterMode === 'Remove' && hideEmptyCities;

    if (!compiledFilter.isActive && !removesDistrictsWithoutBuildings && !removesCitiesWithoutBuildings) {
      if (hiddenBuildingIdsByFilterRef.current.size > 0) {
        setFilterHiddenBuildingIds([]);
        hiddenBuildingIdsByFilterRef.current = new Set();
      }

      if (filterMode === 'Hide') {
        // With no entity filters active, leave externally filtered landscapes
        // (e.g. commit-chart building comparison categories) untouched.
        if (removeModePrunedRenderedRef.current && renderedFlatLandscape !== baselineFlatLandscape) {
          restoreBaselineLandscape();
        }
        return;
      }

      if (removeModePrunedRenderedRef.current && renderedFlatLandscape !== baselineFlatLandscape) {
        syncModelStoreToFlatLandscape(baselineFlatLandscape);

        renderedByApplierRef.current = baselineFlatLandscape;
        triggerRenderingForGivenLandscapeData(
          baselineFlatLandscape,
          initialLandscapeData.current.dynamicLandscapeData,
          initialLandscapeData.current.aggregatedFileCommunication
        );
        removeModePrunedRenderedRef.current = false;
      }

      // Otherwise the landscape that is rendered is the unfiltered one, whose models the landscape
      // watcher sets.
      return;
    }

    if (filterMode === 'Hide') {
      const idsToHide = new Set(buildingIdsToFilter.map((building) => building.id));
      setFilterHiddenBuildingIds([...idsToHide]);
      hiddenBuildingIdsByFilterRef.current = idsToHide;

      if (renderedFlatLandscape === baselineFlatLandscape) {
        return;
      }

      // Only restore the full baseline when a previous Remove-mode pass pruned
      // the rendered landscape. Otherwise keep external subset filters intact.
      if (!removeModePrunedRenderedRef.current) {
        return;
      }

      restoreBaselineLandscape();
      return;
    }

    if (hiddenBuildingIdsByFilterRef.current.size > 0) {
      setFilterHiddenBuildingIds([]);
      hiddenBuildingIdsByFilterRef.current = new Set();
    }

    const deepCopyFlatLandscape = structuredClone(baselineFlatLandscape);
    for (const building of buildingIdsToFilter) {
      delete deepCopyFlatLandscape.buildings[building.id];
    }

    pruneFlatLandscapeByRemainingBuildings(deepCopyFlatLandscape);
    if (removesDistrictsWithoutBuildings) {
      collapseDistrictsWithoutBuildings(deepCopyFlatLandscape);
    }
    if (removesCitiesWithoutBuildings) {
      removeCitiesWithoutBuildings(deepCopyFlatLandscape);
    }
    markFilteredFrom(deepCopyFlatLandscape, baselineFlatLandscape);

    syncModelStoreToFlatLandscape(deepCopyFlatLandscape);

    renderedByApplierRef.current = deepCopyFlatLandscape;
    triggerRenderingForGivenLandscapeData(
      deepCopyFlatLandscape,
      initialLandscapeData.current.dynamicLandscapeData,
      initialLandscapeData.current.aggregatedFileCommunication
    );
    removeModePrunedRenderedRef.current = true;
  };

  const updateBaseline = ({ flatLandscapeData: baselineFlatLandscape, aggregatedFileCommunication }: LandscapeData) => {
    const buildings = Object.values(baselineFlatLandscape.buildings);
    setBaselineFlatLandscape(baselineFlatLandscape);
    setBaselineCommunicatingBuildingIds(
      getBuildingIdsWithCommunication(baselineFlatLandscape, aggregatedFileCommunication)
    );
    setBaselineLanguageStats(getLanguageCountsFromBuildings(buildings));
    setBaselineLanguageFileExtensionStats(getLanguageFileExtensionStatsFromBuildings(buildings));
  };

  const refreshFilterBaseline = (nextLandscapeData: LandscapeData, nextFlatLandscapeData: FlatLandscape) => {
    initialLandscapeData.current = nextLandscapeData;
    initialFlatLandscapeData.current = nextFlatLandscapeData;
    updateBaseline({ ...nextLandscapeData, flatLandscapeData: nextFlatLandscapeData });
  };

  const resetStateForData = (nextLandscapeData: LandscapeData, nextFlatLandscapeData: FlatLandscape) => {
    if (hiddenBuildingIdsByFilterRef.current.size > 0) {
      setFilterHiddenBuildingIds([]);
      hiddenBuildingIdsByFilterRef.current = new Set();
    }
    latestLandscapeDataRef.current = nextLandscapeData;
    latestFlatLandscapeDataRef.current = nextFlatLandscapeData;

    // The new landscape replaces the baseline even when it has fewer buildings
    // (e.g. a commit comparison of older commits, or comparison categories
    // hidden in the commit chart), so the entity filters always apply to what
    // was rendered last and never restore a landscape that is out of date.
    refreshFilterBaseline(nextLandscapeData, nextFlatLandscapeData);
    removeModePrunedRenderedRef.current = false;
    applyFilters();
  };

  useEffect(() => {
    refreshFilterBaseline(landscapeData, flatLandscapeData);
    // Seed the filter baseline before filter/landscape effects run.
  }, []);

  useEffect(() => {
    if (flatLandscapeData === renderedByApplierRef.current) {
      // The communication can change below the landscape this applier rendered (e.g. when a trace
      // is selected), which changes the buildings that have one.
      const { aggregatedFileCommunication } = landscapeData;
      if (aggregatedFileCommunication !== initialLandscapeData.current.aggregatedFileCommunication) {
        initialLandscapeData.current = { ...initialLandscapeData.current, aggregatedFileCommunication };
        latestLandscapeDataRef.current = { ...latestLandscapeDataRef.current, aggregatedFileCommunication };
        updateBaseline(initialLandscapeData.current);
        if (hideEntitiesWithoutCommunication) {
          applyFilters();
        }
      }
      return;
    }
    latestLandscapeDataRef.current = landscapeData;
    latestFlatLandscapeDataRef.current = flatLandscapeData;
    resetStateForData(landscapeData, flatLandscapeData);
  }, [landscapeData, flatLandscapeData]);

  useEffect(() => {
    // Filtering can rebuild the whole landscape synchronously. Show the
    // rendering indicator and let it paint first, so its animation keeps
    // running while the main thread is busy.
    const endRenderTask = beginLandscapeRenderTask();
    let superseded = false;
    waitForNextPaint()
      .then(() => {
        if (!superseded) {
          applyFilters();
        }
      })
      // Released after the next paint, by which time the landscape watcher holds
      // its own task for laying out the filtered landscape.
      .finally(endRenderTask);

    return () => {
      superseded = true;
    };
  }, [
    filterMode,
    hiddenModelTypes,
    hiddenLanguages,
    inclusionExpressions,
    exclusionExpressions,
    metricRanges,
    hideEmptyDistricts,
    hideEmptyCities,
    hideEntitiesWithoutCommunication,
  ]);

  useEffect(
    function resetForNewTimestamp() {
      if (hiddenBuildingIdsByFilterRef.current.size > 0) {
        setFilterHiddenBuildingIds([]);
        hiddenBuildingIdsByFilterRef.current = new Set();
      }
      initialLandscapeData.current = latestLandscapeDataRef.current;
      initialFlatLandscapeData.current = latestFlatLandscapeDataRef.current;
      removeModePrunedRenderedRef.current = false;
      updateBaseline(latestLandscapeDataRef.current);
      const defaultRanges = getDefaultMetricRanges(getMetricFilterBounds(latestFlatLandscapeDataRef.current.buildings));
      setMetricRanges(defaultRanges);
      applyFilters(defaultRanges);
    },
    [commitToSelectedTimestamp]
  );

  return null;
}
