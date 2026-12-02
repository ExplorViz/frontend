import {
  BuildingMetric,
  BuildingMetricIds,
  SelectedBuildingHeatmapMetric,
} from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { Building } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { Class } from 'explorviz-frontend/src/utils/landscape-schemes/structure-data';
import { getBuildingMetricValueForHeatmap } from 'explorviz-frontend/src/utils/settings/building-metrics';

export type RGB = { r: number; g: number; b: number };

export function hexToRgb(hex: string): RGB {
  const sanitized = hex.replace('#', '');
  const bigint = parseInt(sanitized, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export function interpolateColor(c1: RGB, c2: RGB, t: number): RGB {
  return {
    r: Math.round(c1.r + (c2.r - c1.r) * t),
    g: Math.round(c1.g + (c2.g - c1.g) * t),
    b: Math.round(c1.b + (c2.b - c1.b) * t),
  };
}

export function getMetricValues(
  dataModel: Class | Building,
  classHeatmapMetric: BuildingMetric
): { min: number; max: number; anchor: number; current: number | null } {
  const isBuildingModel = (x: Class | Building): x is Building =>
    Object.prototype.hasOwnProperty.call(x, 'parentCityId');

  const getMetricValueFromModel = (model: Class | Building, metricName: string): number | null => {
    if (isBuildingModel(model)) {
      return getBuildingMetricValueForHeatmap(model, metricName);
    }

    return (model as Class & Record<string, number | null | undefined>)[metricName] ?? null;
  };

  switch (classHeatmapMetric.name) {
    case BuildingMetricIds.size:
    case SelectedBuildingHeatmapMetric.size:
    case BuildingMetricIds.lineCount:
    case SelectedBuildingHeatmapMetric.lineCount:
    case BuildingMetricIds.sloc:
    case SelectedBuildingHeatmapMetric.sloc:
    case BuildingMetricIds.cloc:
    case SelectedBuildingHeatmapMetric.cloc:
    case BuildingMetricIds.importCount:
    case SelectedBuildingHeatmapMetric.importCount:
    case BuildingMetricIds.classCount:
    case SelectedBuildingHeatmapMetric.classCount:
    case BuildingMetricIds.functionCount:
    case SelectedBuildingHeatmapMetric.functionCount:
    case BuildingMetricIds.variableCount:
    case SelectedBuildingHeatmapMetric.variableCount:
    case BuildingMetricIds.cyclomaticComplexity:
    case SelectedBuildingHeatmapMetric.cyclomaticComplexity:
    case BuildingMetricIds.averageCyclomaticComplexity:
    case SelectedBuildingHeatmapMetric.averageCyclomaticComplexity:
    case BuildingMetricIds.npathComplexity:
    case SelectedBuildingHeatmapMetric.npathComplexity:
    case BuildingMetricIds.nestedBlockDepth:
    case SelectedBuildingHeatmapMetric.nestedBlockDepth:
    case BuildingMetricIds.lcom4:
    case SelectedBuildingHeatmapMetric.lcom4:
    case BuildingMetricIds.unmaintainabilityIndex:
    case SelectedBuildingHeatmapMetric.unmaintainabilityIndex:
    case BuildingMetricIds.commitCount:
    case SelectedBuildingHeatmapMetric.commitCount:
    case BuildingMetricIds.commitActivity:
    case SelectedBuildingHeatmapMetric.commitActivity:
    case BuildingMetricIds.coreContributorActivity:
    case SelectedBuildingHeatmapMetric.coreContributorActivity:
    case BuildingMetricIds.knowledgeSilo:
    case SelectedBuildingHeatmapMetric.knowledgeSilo:
    case BuildingMetricIds.issueActivity:
    case SelectedBuildingHeatmapMetric.issueActivity:
    case BuildingMetricIds.reviewFriction:
    case SelectedBuildingHeatmapMetric.reviewFriction:
    case BuildingMetricIds.knowledgeStaleness:
    case SelectedBuildingHeatmapMetric.knowledgeStaleness:
    case BuildingMetricIds.abandonedKnowledgeSilo:
    case SelectedBuildingHeatmapMetric.abandonedKnowledgeSilo:
    case BuildingMetricIds.spanCount:
    case SelectedBuildingHeatmapMetric.spanCount:
    case BuildingMetricIds.traceCount:
    case SelectedBuildingHeatmapMetric.traceCount:
    case BuildingMetricIds.logCount:
    case SelectedBuildingHeatmapMetric.logCount:
    case BuildingMetricIds.metricCount:
    case SelectedBuildingHeatmapMetric.metricCount:
    case BuildingMetricIds.errorSpanCount:
    case SelectedBuildingHeatmapMetric.errorSpanCount:
    case BuildingMetricIds.errorLogCount:
    case SelectedBuildingHeatmapMetric.errorLogCount:
    case BuildingMetricIds.averageSpanDuration:
    case SelectedBuildingHeatmapMetric.averageSpanDuration:
    case BuildingMetricIds.metricDataPointCount:
    case SelectedBuildingHeatmapMetric.metricDataPointCount:
      return {
        min: classHeatmapMetric.min,
        max: classHeatmapMetric.max,
        anchor: classHeatmapMetric.anchor,
        current: getMetricValueFromModel(dataModel, classHeatmapMetric.name),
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

export function getHeatmapColor(
  dataModel: Class | Building,
  classHeatmapMetric: BuildingMetric,
  minColor: string,
  avgColor: string,
  maxColor: string
): string {
  const { min, anchor: max, current } = getMetricValues(dataModel, classHeatmapMetric);
  if (current === null) {
    return '#ffffff';
  }
  // Edge cases for min and max
  if (current <= min) {
    return minColor;
  }
  if (current >= max) {
    return maxColor;
  }
  const avg = (min + max) / 2;

  const minRGB = hexToRgb(minColor);
  const avgRGB = hexToRgb(avgColor);
  const maxRGB = hexToRgb(maxColor);

  if (current <= avg) {
    const t = (current - min) / (avg - min || 1); // Avoid divide by 0
    return rgbToHex(interpolateColor(minRGB, avgRGB, t));
  } else {
    const t = (current - avg) / (max - avg || 1);
    return rgbToHex(interpolateColor(avgRGB, maxRGB, t));
  }
}
