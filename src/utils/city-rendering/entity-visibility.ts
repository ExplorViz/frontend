import { useEvolutionAnimationStore } from 'explorviz-frontend/src/stores/evolution/evolution-animation-store';
import { EvolutionBuildingVisualState } from 'explorviz-frontend/src/utils/evolution/evolution-frame-visuals';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import {
  type EntityFilterMode,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { EvolutionModeRenderingConfiguration } from 'explorviz-frontend/src/stores/rendering-service';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useVisibilityServiceStore } from 'explorviz-frontend/src/stores/evolution/visibility-service';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { isDistrictOpen } from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import { isBuildingHiddenByClosedDistricts } from 'explorviz-frontend/src/utils/city-rendering/district-tree';
import { Building, Language, ModelType } from 'explorviz-frontend/src/schemes/flat-landscape';
import { TypeOfAnalysis } from 'explorviz-frontend/src/schemes/flat-landscape';
import { normalizeLanguage } from 'explorviz-frontend/src/utils/landscape/languages';
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { getDistricts, useDistrictState, type DistrictState } from 'explorviz-frontend/src/collaboration/districts';
import { useRenderedDistrictState } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';

export type EntityVisibilityContext = {
  closedDistrictIds: Set<string>;
  hiddenDistrictIds: Set<string>;
  /** The closed Cities: each stands in for its Districts and Buildings, which are not visible. */
  closedCityIds: Set<string>;
  removedDistrictIds: Set<string>;
  hiddenBuildingIds: Set<string>;
  hiddenModelTypes: Set<ModelType>;
  hiddenLanguages: Set<Language>;
  hideEmptyDistricts: boolean;
  hideEmptyCities: boolean;
  evoConfig: EvolutionModeRenderingConfiguration;
  isDiffMode: boolean;
};

export type EvolutionAnimationSnapshot = {
  totalCount: number;
  buildingVisualStates: Map<string, EvolutionBuildingVisualState>;
};

// In Remove mode the entity filter applier removes these districts from the
// landscape instead, so they only need to be hidden in Hide mode.
function shouldHideEmptyDistricts(state: { filterMode: EntityFilterMode; hideEmptyDistricts: boolean }): boolean {
  return state.filterMode === 'Hide' && state.hideEmptyDistricts;
}

// Like districts, empty cities are removed by the entity filter applier in Remove mode.
function shouldHideEmptyCities(state: { filterMode: EntityFilterMode; hideEmptyCities: boolean }): boolean {
  return state.filterMode === 'Hide' && state.hideEmptyCities;
}

function computeIsDiffMode(): boolean {
  const selectedCommits = useCommitTreeStateStore.getState()._selectedCommits;
  const currentSelectedRepositoryName = useCommitTreeStateStore.getState()._currentSelectedRepositoryName;
  return (selectedCommits.get(currentSelectedRepositoryName)?.length || 0) === 2;
}

let cachedAnimationSnapshot: EvolutionAnimationSnapshot | null = null;

/**
 * Used as a default argument throughout the per-building visibility checks, so
 * the snapshot object is reused as long as the underlying store is unchanged.
 */
export function getEvolutionAnimationSnapshot(): EvolutionAnimationSnapshot {
  const { totalCount, buildingVisualStates } = useEvolutionAnimationStore.getState();

  if (
    cachedAnimationSnapshot === null ||
    cachedAnimationSnapshot.totalCount !== totalCount ||
    cachedAnimationSnapshot.buildingVisualStates !== buildingVisualStates
  ) {
    cachedAnimationSnapshot = { totalCount, buildingVisualStates };
  }

  return cachedAnimationSnapshot;
}

function buildEntityVisibilityContext(
  visualizationState: Pick<
    EntityVisibilityContext,
    | 'closedDistrictIds'
    | 'hiddenDistrictIds'
    | 'closedCityIds'
    | 'removedDistrictIds'
    | 'hiddenBuildingIds'
    | 'hiddenModelTypes'
    | 'hiddenLanguages'
    | 'hideEmptyDistricts'
    | 'hideEmptyCities'
  >,
  evoConfig: EvolutionModeRenderingConfiguration,
  isDiffMode: boolean
): EntityVisibilityContext {
  return {
    closedDistrictIds: visualizationState.closedDistrictIds,
    hiddenDistrictIds: visualizationState.hiddenDistrictIds,
    closedCityIds: visualizationState.closedCityIds,
    removedDistrictIds: visualizationState.removedDistrictIds,
    hiddenBuildingIds: visualizationState.hiddenBuildingIds,
    hiddenModelTypes: visualizationState.hiddenModelTypes,
    hiddenLanguages: visualizationState.hiddenLanguages,
    hideEmptyDistricts: visualizationState.hideEmptyDistricts,
    hideEmptyCities: visualizationState.hideEmptyCities,
    evoConfig,
    isDiffMode,
  };
}

export function getEntityVisibilityContext(): EntityVisibilityContext {
  return buildEntityVisibilityContext(
    {
      ...useVisualizationStore.getState(),
      ...getDistricts(),
      hideEmptyDistricts: shouldHideEmptyDistricts(useEntityFilteringStore.getState()),
      hideEmptyCities: shouldHideEmptyCities(useEntityFilteringStore.getState()),
    },
    useVisibilityServiceStore.getState()._evolutionModeRenderingConfiguration,
    computeIsDiffMode()
  );
}

function getBuildingVisualOverlay(
  buildingId: string,
  animation: EvolutionAnimationSnapshot
): EvolutionBuildingVisualState | undefined {
  if (animation.totalCount === 0) {
    return undefined;
  }

  return animation.buildingVisualStates.get(buildingId);
}

export function resolveBuildingForVisibility(
  buildingId: string,
  context: EntityVisibilityContext,
  building?: Building,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): Building | undefined {
  const baseBuilding = building ?? useModelStore.getState().getBuilding(buildingId);
  if (!baseBuilding) {
    return undefined;
  }

  const visual = getBuildingVisualOverlay(buildingId, animation);
  if (!visual) {
    return baseBuilding;
  }

  return { ...baseBuilding, ...visual };
}

function isBuildingVisibleExceptClosedDistrictCollapse(
  buildingId: string,
  context: EntityVisibilityContext,
  building?: Building,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): boolean {
  const baseBuilding = resolveBuildingForVisibility(buildingId, context, building, animation);
  if (!baseBuilding) {
    return false;
  }

  const visual = getBuildingVisualOverlay(buildingId, animation);
  if (visual !== undefined ? visual.isPlaceholder : baseBuilding.isPlaceholder) {
    return false;
  }

  const language = normalizeLanguage(baseBuilding.language);

  if (
    context.hiddenBuildingIds.has(buildingId) ||
    context.removedDistrictIds.has(buildingId) ||
    context.hiddenModelTypes.has(baseBuilding.type) ||
    context.hiddenLanguages.has(language)
  ) {
    return false;
  }

  const commitComparison = visual?.commitComparison ?? baseBuilding.commitComparison;

  if (context.isDiffMode || context.evoConfig.renderOnlyDifferences) {
    return commitComparison != null;
  }

  if (
    baseBuilding.originOfData === TypeOfAnalysis.Static ||
    baseBuilding.originOfData === TypeOfAnalysis.StaticAndRuntime
  ) {
    return context.evoConfig.renderStatic;
  }

  if (baseBuilding.originOfData === TypeOfAnalysis.Runtime) {
    return context.evoConfig.renderDynamic;
  }

  return true;
}

function districtSubtreeHasRelevantBuilding(
  districtId: string,
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot
): boolean {
  const district = useModelStore.getState().getDistrict(districtId);
  if (!district) {
    return false;
  }

  for (const buildingId of district.buildingIds) {
    if (isBuildingVisibleExceptClosedDistrictCollapse(buildingId, context, undefined, animation)) {
      return true;
    }
  }

  for (const childDistrictId of district.districtIds) {
    if (districtSubtreeHasRelevantBuilding(childDistrictId, context, animation)) {
      return true;
    }
  }

  return false;
}

export function isDistrictVisible(
  districtId: string,
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): boolean {
  if (context.hiddenDistrictIds.has(districtId) || context.removedDistrictIds.has(districtId)) {
    return false;
  }

  const district = useModelStore.getState().getDistrict(districtId);
  if (!district || context.closedCityIds.has(district.parentCityId)) {
    return false;
  }

  // A closed district stands in for its whole subtree, so it is never hidden as empty.
  if (
    context.hideEmptyDistricts &&
    isDistrictOpen(districtId, context.closedDistrictIds) &&
    !district.buildingIds.some((buildingId) =>
      isBuildingVisibleExceptClosedDistrictCollapse(buildingId, context, undefined, animation)
    )
  ) {
    return false;
  }

  return districtSubtreeHasRelevantBuilding(districtId, context, animation);
}

export function isCityVisible(
  cityId: string,
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): boolean {
  if (context.removedDistrictIds.has(cityId)) {
    return false;
  }

  const city = useModelStore.getState().getCity(cityId);
  if (!city) {
    return false;
  }

  // A closed district or city stands in for the buildings it collapses, so they still count.
  return city.allContainedBuildingIds.some((buildingId) =>
    isBuildingVisibleExceptClosedDistrictCollapse(buildingId, context, undefined, animation)
  );
}

export function isBuildingVisible(
  buildingId: string,
  context: EntityVisibilityContext,
  building?: Building,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): boolean {
  const baseBuilding = building ?? useModelStore.getState().getBuilding(buildingId);
  if (!baseBuilding) {
    return false;
  }

  if (
    context.closedCityIds.has(baseBuilding.parentCityId) ||
    isBuildingHiddenByClosedDistricts(buildingId, context.closedDistrictIds, baseBuilding)
  ) {
    return false;
  }

  const visual = getBuildingVisualOverlay(buildingId, animation);
  const isPlaceholder = visual !== undefined ? visual.isPlaceholder : baseBuilding.isPlaceholder === true;
  if (isPlaceholder) {
    return false;
  }

  const language = normalizeLanguage(baseBuilding.language);

  if (
    context.hiddenBuildingIds.has(buildingId) ||
    context.removedDistrictIds.has(buildingId) ||
    context.hiddenModelTypes.has(baseBuilding.type) ||
    context.hiddenLanguages.has(language)
  ) {
    return false;
  }

  const commitComparison = visual?.commitComparison ?? baseBuilding.commitComparison;

  if (context.isDiffMode || context.evoConfig.renderOnlyDifferences) {
    return commitComparison != null;
  }

  if (
    baseBuilding.originOfData === TypeOfAnalysis.Static ||
    baseBuilding.originOfData === TypeOfAnalysis.StaticAndRuntime
  ) {
    return context.evoConfig.renderStatic;
  }

  if (baseBuilding.originOfData === TypeOfAnalysis.Runtime) {
    return context.evoConfig.renderDynamic;
  }

  return true;
}

export function countVisibleDistrictIds(
  districtIds: readonly string[],
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): number {
  let count = 0;
  for (const districtId of districtIds) {
    if (isDistrictVisible(districtId, context, animation)) {
      count++;
    }
  }
  return count;
}

export function countVisibleBuildingIds(
  buildingIds: readonly string[],
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): number {
  let count = 0;
  for (const buildingId of buildingIds) {
    if (isBuildingVisible(buildingId, context, undefined, animation)) {
      count++;
    }
  }
  return count;
}

export function filterVisibleDistrictIds(
  districtIds: readonly string[],
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): string[] {
  const visibleDistrictIds: string[] = [];
  for (const districtId of districtIds) {
    if (isDistrictVisible(districtId, context, animation)) {
      visibleDistrictIds.push(districtId);
    }
  }
  return visibleDistrictIds;
}

export function filterVisibleBuildingIds(
  buildingIds: readonly string[],
  context: EntityVisibilityContext,
  animation: EvolutionAnimationSnapshot = getEvolutionAnimationSnapshot()
): string[] {
  const visibleBuildingIds: string[] = [];
  for (const buildingId of buildingIds) {
    if (isBuildingVisible(buildingId, context, undefined, animation)) {
      visibleBuildingIds.push(buildingId);
    }
  }
  return visibleBuildingIds;
}

/**
 * Visibility by the shown Districts, the exploration state. For what is
 * reported about the landscape, e.g. the counts in popups, which the Room
 * shares and which must not change as this camera zooms.
 */
export function useEntityVisibilityContext(): EntityVisibilityContext {
  return useVisibilityContextFor(useDistrictState());
}

/**
 * Visibility of what the 3D view draws: the shown Districts plus those that
 * semantic zoom collapses for this camera (see semantic-zoom/rendered-districts).
 */
export function useRenderedEntityVisibilityContext(): EntityVisibilityContext {
  return useVisibilityContextFor(useRenderedDistrictState());
}

function useVisibilityContextFor({
  closedDistrictIds,
  hiddenDistrictIds,
  closedCityIds,
}: DistrictState): EntityVisibilityContext {
  const { removedDistrictIds, hiddenBuildingIds, hiddenModelTypes, hiddenLanguages } = useVisualizationStore(
    useShallow((state) => ({
      removedDistrictIds: state.removedDistrictIds,
      hiddenBuildingIds: state.hiddenBuildingIds,
      hiddenModelTypes: state.hiddenModelTypes,
      hiddenLanguages: state.hiddenLanguages,
    }))
  );

  const hideEmptyDistricts = useEntityFilteringStore(shouldHideEmptyDistricts);
  const hideEmptyCities = useEntityFilteringStore(shouldHideEmptyCities);
  const evoConfig = useVisibilityServiceStore((state) => state._evolutionModeRenderingConfiguration);

  const selectedCommits = useCommitTreeStateStore((state) => state._selectedCommits);
  const currentSelectedRepositoryName = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);

  const isDiffMode = (selectedCommits.get(currentSelectedRepositoryName)?.length || 0) === 2;

  return useMemo(
    () =>
      buildEntityVisibilityContext(
        {
          closedDistrictIds,
          hiddenDistrictIds,
          closedCityIds,
          removedDistrictIds,
          hiddenBuildingIds,
          hiddenModelTypes,
          hiddenLanguages,
          hideEmptyDistricts,
          hideEmptyCities,
        },
        evoConfig,
        isDiffMode
      ),
    [
      closedDistrictIds,
      hiddenDistrictIds,
      closedCityIds,
      removedDistrictIds,
      hiddenBuildingIds,
      hiddenModelTypes,
      hiddenLanguages,
      hideEmptyDistricts,
      hideEmptyCities,
      evoConfig,
      isDiffMode,
    ]
  );
}
