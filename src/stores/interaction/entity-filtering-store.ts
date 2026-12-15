import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { FlatLandscape, Language } from 'explorviz-frontend/src/schemes/flat-landscape';
import { normalizeLanguage, sortLanguages } from 'explorviz-frontend/src/utils/landscape/languages';
import { BUILDING_METRIC_NAMES } from 'explorviz-frontend/src/settings/settings-schemas';
import { FilterSettings } from 'explorviz-frontend/src/utils/filter/filter-presets';
import { create } from 'zustand';

export type EntityFilterMode = 'Hide' | 'Remove';

export type FqnFilterOption = {
  label: string;
  value: string;
};

export type LanguageCount = readonly [language: Language, count: number];
type FileExtensionCount = readonly [extension: string, count: number];
/** Only languages that occur have an entry. */
export type LanguageFileExtensionStats = Readonly<Partial<Record<Language, readonly FileExtensionCount[]>>>;

function getFileExtensionFromPath(path: string): string {
  const fileName = path.split(/[/\\]/).pop() ?? path;
  const lastDotIndex = fileName.lastIndexOf('.');

  if (lastDotIndex <= 0) {
    return '(no extension)';
  }

  return fileName.slice(lastDotIndex).toLowerCase();
}

export type FileExtensionGroup = {
  extension: string;
  count: number;
  buildingIds: readonly string[];
};

export function getFileExtensionGroupsFromBuildings(
  buildings: Iterable<{ id: string; fqn?: string; name: string }>
): readonly FileExtensionGroup[] {
  const buildingIdsByExtension = new Map<string, string[]>();

  for (const building of buildings) {
    const extension = getFileExtensionFromPath(building.fqn ?? building.name);
    const buildingIds = buildingIdsByExtension.get(extension) ?? [];

    buildingIds.push(building.id);
    buildingIdsByExtension.set(extension, buildingIds);
  }

  return [...buildingIdsByExtension.entries()]
    .sort(([extensionA, idsA], [extensionB, idsB]) => {
      if (idsB.length !== idsA.length) {
        return idsB.length - idsA.length;
      }

      return extensionA.localeCompare(extensionB);
    })
    .map(([extension, buildingIds]) => ({
      extension,
      count: buildingIds.length,
      buildingIds,
    }));
}

export function getLanguageCountsFromBuildings(buildings: Iterable<{ language?: Language }>): LanguageCount[] {
  const counts = new Map<Language, number>();

  for (const building of buildings) {
    const lang = normalizeLanguage(building.language);
    counts.set(lang, (counts.get(lang) ?? 0) + 1);
  }

  return sortLanguages(Array.from(counts.keys())).map((language) => [language, counts.get(language)!] as const);
}

export function getLanguageFileExtensionStatsFromBuildings(
  buildings: Iterable<{ language?: Language; fqn?: string; name: string }>
): LanguageFileExtensionStats {
  const countsByLanguage = new Map<Language, Map<string, number>>();

  for (const building of buildings) {
    const language = normalizeLanguage(building.language);
    const extension = getFileExtensionFromPath(building.fqn ?? building.name);
    const extensionCounts = countsByLanguage.get(language) ?? new Map<string, number>();

    extensionCounts.set(extension, (extensionCounts.get(extension) ?? 0) + 1);
    countsByLanguage.set(language, extensionCounts);
  }

  const stats: Partial<Record<Language, readonly FileExtensionCount[]>> = {};

  for (const [language, extensionCounts] of countsByLanguage) {
    stats[language] = [...extensionCounts.entries()]
      .sort(([extensionA, countA], [extensionB, countB]) => {
        if (countB !== countA) {
          return countB - countA;
        }

        return extensionA.localeCompare(extensionB);
      })
      .map(([extension, count]) => [extension, count] as const);
  }

  return stats;
}

/**
 * Inclusive range of metric values a building must lie in to pass the filter.
 * An upper bound of `Infinity` means the range is open at the top, so it keeps
 * admitting buildings when a later landscape contains larger values.
 */
export type MetricRange = { readonly min: number; readonly max: number };

export const UNBOUNDED_METRIC_RANGE: MetricRange = { min: 0, max: Number.POSITIVE_INFINITY };

const getDefaultMetricRanges = (): Record<string, MetricRange> =>
  Object.fromEntries(BUILDING_METRIC_NAMES.map((name) => [name, UNBOUNDED_METRIC_RANGE]));

interface EntityFilteringStoreState {
  filterMode: EntityFilterMode;
  inclusionExpressions: readonly FqnFilterOption[];
  exclusionExpressions: readonly FqnFilterOption[];
  metricRanges: Record<string, MetricRange>;
  // Districts without direct buildings: in Hide mode open ones become invisible
  // (layout unchanged); in Remove mode they are removed and their inner
  // districts move up to the parent, compacting the layout.
  hideEmptyDistricts: boolean;
  // Cities without buildings: in Hide mode they become invisible (layout
  // unchanged); in Remove mode they are removed, compacting the layout.
  hideEmptyCities: boolean;
  // Closed districts shrink to the room their label needs. Only takes effect
  // in Remove mode (see `minimizesClosedDistricts`).
  minimizeClosedDistricts: boolean;
  // Closed cities shrink to the room their label needs. Only takes effect
  // in Remove mode (see `minimizesClosedCities`).
  minimizeClosedCities: boolean;
  // Buildings that take part in no communication: hidden in Hide mode, removed
  // in Remove mode. Districts and cities follow from their buildings.
  hideEntitiesWithoutCommunication: boolean;
  baselineFlatLandscape: FlatLandscape | null;
  /** Buildings of the baseline landscape that take part in a communication. */
  baselineCommunicatingBuildingIds: ReadonlySet<string>;
  baselineLanguageStats: readonly LanguageCount[];
  baselineLanguageFileExtensionStats: LanguageFileExtensionStats;
  actions: {
    setFilterMode: (mode: EntityFilterMode) => void;
    setInclusionExpressions: (expressions: readonly FqnFilterOption[]) => void;
    setExclusionExpressions: (expressions: readonly FqnFilterOption[]) => void;
    setMetricRange: (metric: string, range: MetricRange) => void;
    setMetricRanges: (ranges: Record<string, MetricRange>) => void;
    setMinMethodCount: (value: number) => void;
    setHideEmptyDistricts: (hide: boolean) => void;
    setHideEmptyCities: (hide: boolean) => void;
    setMinimizeClosedDistricts: (minimize: boolean) => void;
    setMinimizeClosedCities: (minimize: boolean) => void;
    setHideEntitiesWithoutCommunication: (hide: boolean) => void;
    setBaselineCommunicatingBuildingIds: (buildingIds: ReadonlySet<string>) => void;
    setBaselineFlatLandscape: (flatLandscape: FlatLandscape) => void;
    setBaselineLanguageStats: (stats: readonly LanguageCount[]) => void;
    setBaselineLanguageFileExtensionStats: (stats: LanguageFileExtensionStats) => void;
    resetFilters: () => void;
  };
}

/** Whether closed districts are minimized: the option is ticked and the filter mode lets it take effect. */
export function minimizesClosedDistricts(state: {
  filterMode: EntityFilterMode;
  minimizeClosedDistricts: boolean;
}): boolean {
  return state.filterMode === 'Remove' && state.minimizeClosedDistricts;
}

/** Whether closed cities are minimized: the option is ticked and the filter mode lets it take effect. */
export function minimizesClosedCities(state: { filterMode: EntityFilterMode; minimizeClosedCities: boolean }): boolean {
  return state.filterMode === 'Remove' && state.minimizeClosedCities;
}

export const useEntityFilteringStore = create<EntityFilteringStoreState>((set) => ({
  filterMode: 'Remove',
  inclusionExpressions: [],
  exclusionExpressions: [],
  metricRanges: getDefaultMetricRanges(),
  hideEmptyDistricts: false,
  hideEmptyCities: false,
  minimizeClosedDistricts: false,
  minimizeClosedCities: false,
  hideEntitiesWithoutCommunication: false,
  baselineFlatLandscape: null,
  baselineCommunicatingBuildingIds: new Set(),
  baselineLanguageStats: [],
  baselineLanguageFileExtensionStats: {},
  actions: {
    setFilterMode: (mode) => set({ filterMode: mode }),
    setInclusionExpressions: (expressions) => set({ inclusionExpressions: expressions ?? [] }),
    setExclusionExpressions: (expressions) => set({ exclusionExpressions: expressions ?? [] }),
    setMetricRange: (metric, range) =>
      set((state) => ({
        metricRanges: { ...state.metricRanges, [metric]: range },
      })),
    setMetricRanges: (ranges) => set({ metricRanges: ranges }),
    setMinMethodCount: (value) =>
      set((state) => ({
        metricRanges: {
          ...state.metricRanges,
          functionCount: { ...(state.metricRanges.functionCount ?? UNBOUNDED_METRIC_RANGE), min: value },
        },
      })),
    setHideEmptyDistricts: (hide) => set({ hideEmptyDistricts: hide }),
    setHideEmptyCities: (hide) => set({ hideEmptyCities: hide }),
    setMinimizeClosedDistricts: (minimize) => set({ minimizeClosedDistricts: minimize }),
    setMinimizeClosedCities: (minimize) => set({ minimizeClosedCities: minimize }),
    setHideEntitiesWithoutCommunication: (hide) => set({ hideEntitiesWithoutCommunication: hide }),
    setBaselineCommunicatingBuildingIds: (buildingIds) => set({ baselineCommunicatingBuildingIds: buildingIds }),
    setBaselineFlatLandscape: (flatLandscape) => set({ baselineFlatLandscape: flatLandscape }),
    setBaselineLanguageStats: (stats) => set({ baselineLanguageStats: stats }),
    setBaselineLanguageFileExtensionStats: (stats) => set({ baselineLanguageFileExtensionStats: stats }),
    resetFilters: () => {
      const visualizationActions = useVisualizationStore.getState().actions;
      visualizationActions.resetModelTypeFilter();
      visualizationActions.resetLanguageFilter();
      set({
        filterMode: 'Remove',
        inclusionExpressions: [],
        exclusionExpressions: [],
        metricRanges: getDefaultMetricRanges(),
        hideEmptyDistricts: false,
        hideEmptyCities: false,
        minimizeClosedDistricts: false,
        minimizeClosedCities: false,
        hideEntitiesWithoutCommunication: false,
      });
    },
  },
}));

/** The current settings of all filters, including the model type and language filters. */
export function captureFilterSettings(): FilterSettings {
  const state = useEntityFilteringStore.getState();
  const { hiddenModelTypes, hiddenLanguages } = useVisualizationStore.getState();
  return {
    filterMode: state.filterMode,
    inclusionExpressions: state.inclusionExpressions.map((expression) => expression.value),
    exclusionExpressions: state.exclusionExpressions.map((expression) => expression.value),
    metricRanges: state.metricRanges,
    hideEmptyDistricts: state.hideEmptyDistricts,
    hideEmptyCities: state.hideEmptyCities,
    minimizeClosedDistricts: state.minimizeClosedDistricts,
    minimizeClosedCities: state.minimizeClosedCities,
    hideEntitiesWithoutCommunication: state.hideEntitiesWithoutCommunication,
    hiddenModelTypes: [...hiddenModelTypes],
    hiddenLanguages: [...hiddenLanguages],
  };
}

/** Replaces the settings of all filters, e.g. by those of a Filter Preset or a Snapshot. */
export function applyFilterSettings(settings: FilterSettings): void {
  const toOption = (value: string): FqnFilterOption => ({ label: value, value });
  useVisualizationStore
    .getState()
    .actions.setHiddenModelTypesAndLanguages(settings.hiddenModelTypes, settings.hiddenLanguages);
  useEntityFilteringStore.setState({
    filterMode: settings.filterMode,
    inclusionExpressions: settings.inclusionExpressions.map(toOption),
    exclusionExpressions: settings.exclusionExpressions.map(toOption),
    metricRanges: { ...getDefaultMetricRanges(), ...settings.metricRanges },
    hideEmptyDistricts: settings.hideEmptyDistricts,
    hideEmptyCities: settings.hideEmptyCities,
    minimizeClosedDistricts: settings.minimizeClosedDistricts,
    minimizeClosedCities: settings.minimizeClosedCities,
    hideEntitiesWithoutCommunication: settings.hideEntitiesWithoutCommunication,
  });
}
