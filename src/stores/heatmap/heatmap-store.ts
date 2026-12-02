import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { getMetricBoundsForHeatmap, HeatmapMetricBounds } from 'explorviz-frontend/src/utils/settings/building-metrics';
import { create } from 'zustand';

function getMetricBounds(metricName: BuildingMetricIds, anchor: HeatmapAnchor): HeatmapMetricBounds {
  const buildings = Object.values(useModelStore.getState().buildings);
  return getMetricBoundsForHeatmap(buildings, metricName, anchor);
}

export enum SelectedBuildingHeatmapMetric {
  None = 'None',
  size = 'size',
  lineCount = 'lineCount',
  sloc = 'sloc',
  cloc = 'cloc',
  importCount = 'importCount',
  classCount = 'classCount',
  functionCount = 'functionCount',
  variableCount = 'variableCount',
  cyclomaticComplexity = 'cyclomaticComplexity',
  averageCyclomaticComplexity = 'averageCyclomaticComplexity',
  npathComplexity = 'npathComplexity',
  nestedBlockDepth = 'nestedBlockDepth',
  lcom4 = 'lcom4',
  unmaintainabilityIndex = 'unmaintainabilityIndex',
  commitCount = 'commitCount',
  commitActivity = 'commitActivity',
  coreContributorActivity = 'coreContributorActivity',
  knowledgeSilo = 'knowledgeSilo',
  issueActivity = 'issueActivity',
  reviewFriction = 'reviewFriction',
  knowledgeStaleness = 'knowledgeStaleness',
  abandonedKnowledgeSilo = 'abandonedKnowledgeSilo',
  spanCount = 'spanCount',
  traceCount = 'traceCount',
  logCount = 'logCount',
  metricCount = 'metricCount',
  errorSpanCount = 'errorSpanCount',
  errorLogCount = 'errorLogCount',
  averageSpanDuration = 'averageSpanDuration',
  metricDataPointCount = 'metricDataPointCount',
}

export enum BuildingMetricIds {
  None = 'None',
  size = 'size',
  lineCount = 'lineCount',
  sloc = 'sloc',
  cloc = 'cloc',
  importCount = 'importCount',
  classCount = 'classCount',
  functionCount = 'functionCount',
  variableCount = 'variableCount',
  cyclomaticComplexity = 'cyclomaticComplexity',
  averageCyclomaticComplexity = 'averageCyclomaticComplexity',
  npathComplexity = 'npathComplexity',
  nestedBlockDepth = 'nestedBlockDepth',
  lcom4 = 'lcom4',
  unmaintainabilityIndex = 'unmaintainabilityIndex',
  commitCount = 'commitCount',
  commitActivity = 'commitActivity',
  coreContributorActivity = 'coreContributorActivity',
  knowledgeSilo = 'knowledgeSilo',
  issueActivity = 'issueActivity',
  reviewFriction = 'reviewFriction',
  knowledgeStaleness = 'knowledgeStaleness',
  abandonedKnowledgeSilo = 'abandonedKnowledgeSilo',
  spanCount = 'spanCount',
  traceCount = 'traceCount',
  logCount = 'logCount',
  metricCount = 'metricCount',
  errorSpanCount = 'errorSpanCount',
  errorLogCount = 'errorLogCount',
  averageSpanDuration = 'averageSpanDuration',
  metricDataPointCount = 'metricDataPointCount',
}

export const ORDERED_BUILDING_METRIC_IDS: BuildingMetricIds[] = [
  BuildingMetricIds.None,
  BuildingMetricIds.size,
  BuildingMetricIds.lineCount,
  BuildingMetricIds.sloc,
  BuildingMetricIds.cloc,
  BuildingMetricIds.importCount,
  BuildingMetricIds.classCount,
  BuildingMetricIds.functionCount,
  BuildingMetricIds.variableCount,
  BuildingMetricIds.cyclomaticComplexity,
  BuildingMetricIds.averageCyclomaticComplexity,
  BuildingMetricIds.npathComplexity,
  BuildingMetricIds.nestedBlockDepth,
  BuildingMetricIds.lcom4,
  BuildingMetricIds.unmaintainabilityIndex,
  BuildingMetricIds.commitCount,
  BuildingMetricIds.commitActivity,
  BuildingMetricIds.coreContributorActivity,
  BuildingMetricIds.knowledgeSilo,
  BuildingMetricIds.issueActivity,
  BuildingMetricIds.reviewFriction,
  BuildingMetricIds.knowledgeStaleness,
  BuildingMetricIds.abandonedKnowledgeSilo,
  BuildingMetricIds.spanCount,
  BuildingMetricIds.traceCount,
  BuildingMetricIds.logCount,
  BuildingMetricIds.metricCount,
  BuildingMetricIds.errorSpanCount,
  BuildingMetricIds.errorLogCount,
  BuildingMetricIds.averageSpanDuration,
  BuildingMetricIds.metricDataPointCount,
];

const NO_SELECTED_METRIC: BuildingMetric = {
  name: BuildingMetricIds.None,
  description: 'No metric selected',
  min: 0,
  max: 0,
  anchor: 0,
};

export enum HeatmapGradient {
  DEFAULT_GRADIENT = 'Default',
  TEMPERATURE_GRADIENT = 'Temperature',
  MONOCHROME_GRADIENT = 'Monochrome',
  /** Especially suitable for color blind people. */
  VIRIDIS_GRADIENT = 'Viridis',
}

export enum HeatmapValueMapping {
  LINEAR = 'Linear Mapping',
  LOGARITHMIC = 'Logarithmic Mapping',
}

/**
 * The quantile of the metric values that maps to the top of the color range. Values above it share the top
 * color, so that a few outliers do not squeeze all other values into the bottom of the range.
 */
export enum HeatmapAnchor {
  P95 = 0.95,
  P99 = 0.99,
  MAX = 1,
}

export type BuildingMetric = {
  name: string;
  description: string;
  min: number;
  max: number;
  /** The value that maps to the top of the color range, see {@link HeatmapAnchor}. */
  anchor: number;
};

interface HeatmapConfigurationState {
  // Whether the heatmap is shown. Not a user setting: every visit of the visualization starts without it.
  heatmapEnabled: boolean;
  setHeatmapEnabled: (enabled: boolean) => void;
  heatmapShared: boolean; // tracked
  legendActive: boolean;
  selectedBuildingMetric: BuildingMetric; //tracked
  selectedGradient: HeatmapGradient;
  selectedValueMapping: HeatmapValueMapping;
  selectedAnchor: HeatmapAnchor;
  opacityValue: number;
  showLegendValues: boolean;
  toggleShared: () => void;
  isActive: () => boolean;
  getSelectedBuildingMetric: () => BuildingMetric | undefined;
  setSelectedBuildingMetric: (metricName: BuildingMetricIds) => void;
  getSelectedGradient: () => HeatmapGradient;
  setSelectedGradient: (gradient: HeatmapGradient) => void;
  getSelectedValueMapping: () => HeatmapValueMapping;
  setSelectedValueMapping: (mapping: HeatmapValueMapping) => void;
  setSelectedAnchor: (anchor: HeatmapAnchor) => void;
  refreshSelectedMetricBounds: () => void;
  toggleLegend: () => void;
  cleanup: () => void;
  setShowLegendValues: (show: boolean) => void;
}
export const useHeatmapStore = create<HeatmapConfigurationState>((set, get) => ({
  heatmapEnabled: false,
  heatmapShared: false,
  legendActive: true,
  selectedBuildingMetric: {
    name: BuildingMetricIds.None,
    description: 'No metric selected',
    min: 0,
    max: 0,
    anchor: 0,
  },
  selectedGradient: HeatmapGradient.DEFAULT_GRADIENT,
  selectedValueMapping: HeatmapValueMapping.LINEAR,
  selectedAnchor: HeatmapAnchor.MAX,
  opacityValue: 0.03,
  showLegendValues: true,

  setHeatmapEnabled: (enabled: boolean) => {
    set({ heatmapEnabled: enabled });
  },

  setShowLegendValues: (show: boolean) => {
    set({ showLegendValues: show });
  },

  toggleShared: () => {
    set({ heatmapShared: !get().heatmapShared });
  },

  isActive: () => {
    return get().heatmapEnabled && get().selectedBuildingMetric.name !== BuildingMetricIds.None;
  },

  getSelectedBuildingMetric: () => {
    return get().selectedBuildingMetric;
  },

  setSelectedBuildingMetric: (metricName: BuildingMetricIds) => {
    switch (metricName) {
      case BuildingMetricIds.size:
      case BuildingMetricIds.lineCount:
      case BuildingMetricIds.sloc:
      case BuildingMetricIds.cloc:
      case BuildingMetricIds.importCount:
      case BuildingMetricIds.classCount:
      case BuildingMetricIds.functionCount:
      case BuildingMetricIds.variableCount:
      case BuildingMetricIds.cyclomaticComplexity:
      case BuildingMetricIds.averageCyclomaticComplexity:
      case BuildingMetricIds.npathComplexity:
      case BuildingMetricIds.nestedBlockDepth:
      case BuildingMetricIds.lcom4:
      case BuildingMetricIds.unmaintainabilityIndex:
      case BuildingMetricIds.commitCount:
      case BuildingMetricIds.commitActivity:
      case BuildingMetricIds.coreContributorActivity:
      case BuildingMetricIds.knowledgeSilo:
      case BuildingMetricIds.issueActivity:
      case BuildingMetricIds.reviewFriction:
      case BuildingMetricIds.knowledgeStaleness:
      case BuildingMetricIds.abandonedKnowledgeSilo:
      case BuildingMetricIds.spanCount:
      case BuildingMetricIds.traceCount:
      case BuildingMetricIds.logCount:
      case BuildingMetricIds.metricCount:
      case BuildingMetricIds.errorSpanCount:
      case BuildingMetricIds.errorLogCount:
      case BuildingMetricIds.averageSpanDuration:
      case BuildingMetricIds.metricDataPointCount: {
        const { min, max, anchor } = getMetricBounds(metricName, get().selectedAnchor);
        set({
          selectedBuildingMetric: {
            name: metricName,
            description: `${metricName} of building's data model`,
            min,
            max,
            anchor,
          },
        });
        break;
      }

      default:
        set({
          selectedBuildingMetric: NO_SELECTED_METRIC,
        });
        break;
    }
  },
  getSelectedGradient: () => {
    return get().selectedGradient;
  },
  setSelectedGradient: (gradient: HeatmapGradient) => {
    set({ selectedGradient: gradient });
  },
  getSelectedValueMapping: () => {
    return get().selectedValueMapping;
  },
  setSelectedValueMapping: (mapping: HeatmapValueMapping) => {
    set({ selectedValueMapping: mapping });
  },
  setSelectedAnchor: (anchor: HeatmapAnchor) => {
    set({ selectedAnchor: anchor });
    get().refreshSelectedMetricBounds();
  },
  refreshSelectedMetricBounds: () => {
    const metricName = get().selectedBuildingMetric.name;
    if (metricName === BuildingMetricIds.None) {
      return;
    }

    get().setSelectedBuildingMetric(metricName as BuildingMetricIds);
  },
  toggleLegend: () => {
    set({ legendActive: !get().legendActive });
  },

  /**
   * Reset all attribute values to null;
   */
  cleanup: () => {
    set({
      heatmapEnabled: false,
      selectedBuildingMetric: NO_SELECTED_METRIC,
      legendActive: true,
      heatmapShared: false,
      selectedValueMapping: HeatmapValueMapping.LINEAR,
      selectedAnchor: HeatmapAnchor.MAX,
    });
  },
}));

// The bounds of the selected metric belong to the buildings on screen, so they follow them.
useModelStore.subscribe((state, previous) => {
  if (state.buildings !== previous.buildings) {
    useHeatmapStore.getState().refreshSelectedMetricBounds();
  }
});
