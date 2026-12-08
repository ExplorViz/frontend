import { BuildingMetric, BuildingMetricIds } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { Building } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { getBuildingMetricValueForHeatmap } from 'explorviz-frontend/src/utils/settings/building-metrics';

export function getMetricValues(
  building: Building,
  classHeatmapMetric: BuildingMetric
): { min: number; max: number; anchor: number; current: number | null } {
  switch (classHeatmapMetric.name) {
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
    case BuildingMetricIds.metricDataPointCount:
      return {
        min: classHeatmapMetric.min,
        max: classHeatmapMetric.max,
        anchor: classHeatmapMetric.anchor,
        current: getBuildingMetricValueForHeatmap(building, classHeatmapMetric.name),
      };

    default:
      return {
        min: 0,
        max: 0,
        anchor: 0,
        current: null,
      };
  }
}
