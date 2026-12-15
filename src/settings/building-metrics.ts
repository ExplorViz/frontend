import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { Building, MetricValue } from 'explorviz-frontend/src/schemes/flat-landscape';
import {
  BuildingMetricAnchor,
  BuildingMetricMapping,
  getBuildingMetricAnchorQuantile,
  SelectedBuildingMetric,
} from 'explorviz-frontend/src/settings/settings-schemas';
import * as THREE from 'three';

export type MetricBounds = {
  min: number;
  max: number;
  /** The value that maps to the largest size: `max`, or a lower quantile that cuts off outliers. */
  anchor?: number;
  sortedValues?: number[];
};
const DEFAULT_METRIC_BUCKETS = 3;

export type MetricKey = SelectedBuildingMetric;

/** Expands mid-range normalized values so metric differences read more clearly. */
const LOGARITHMIC_MAPPING_CONTRAST = 2.5;

/** Scales logarithmic output to produce taller/shorter building dimensions. */
const LOGARITHMIC_MAPPING_SCALE = 2.5;

/**
 * What the highest rank bucket maps to; lower buckets get an equal share of it each.
 * The tallest building thus stays the same however many buckets there are.
 */
const BUCKET_COUNT_MAPPING_SCALE = 10;

const metricMappingMultipliers = {
  [BuildingMetricMapping.Linear]: {
    [SelectedBuildingMetric.None]: 1,
    [SelectedBuildingMetric.size]: 0.001,
    [SelectedBuildingMetric.lineCount]: 1,
    [SelectedBuildingMetric.sloc]: 1,
    [SelectedBuildingMetric.cloc]: 1,
    [SelectedBuildingMetric.importCount]: 10,
    [SelectedBuildingMetric.classCount]: 10,
    [SelectedBuildingMetric.functionCount]: 10,
    [SelectedBuildingMetric.variableCount]: 10,
    [SelectedBuildingMetric.cyclomaticComplexity]: 10,
    [SelectedBuildingMetric.averageCyclomaticComplexity]: 50,
    [SelectedBuildingMetric.npathComplexity]: 0.1,
    [SelectedBuildingMetric.nestedBlockDepth]: 50,
    [SelectedBuildingMetric.lcom4]: 10,
    [SelectedBuildingMetric.unmaintainabilityIndex]: 5,
    [SelectedBuildingMetric.commitCount]: 10,
    [SelectedBuildingMetric.commitActivity]: 10,
    [SelectedBuildingMetric.coreContributorActivity]: 10,
    [SelectedBuildingMetric.knowledgeSilo]: 10,
    [SelectedBuildingMetric.issueActivity]: 10,
    [SelectedBuildingMetric.reviewFriction]: 10,
    [SelectedBuildingMetric.knowledgeStaleness]: 10,
    [SelectedBuildingMetric.abandonedKnowledgeSilo]: 10,
    [SelectedBuildingMetric.spanCount]: 1,
    [SelectedBuildingMetric.traceCount]: 1,
    [SelectedBuildingMetric.logCount]: 1,
    [SelectedBuildingMetric.metricCount]: 1,
    [SelectedBuildingMetric.errorSpanCount]: 1,
    [SelectedBuildingMetric.errorLogCount]: 1,
    [SelectedBuildingMetric.averageSpanDuration]: 1,
    [SelectedBuildingMetric.metricDataPointCount]: 1,
  },
  [BuildingMetricMapping.Logarithmic]: {
    [SelectedBuildingMetric.None]: 1,
    [SelectedBuildingMetric.size]: 10,
    [SelectedBuildingMetric.lineCount]: 20,
    [SelectedBuildingMetric.sloc]: 20,
    [SelectedBuildingMetric.cloc]: 20,
    [SelectedBuildingMetric.importCount]: 20,
    [SelectedBuildingMetric.classCount]: 20,
    [SelectedBuildingMetric.functionCount]: 25,
    [SelectedBuildingMetric.variableCount]: 20,
    [SelectedBuildingMetric.cyclomaticComplexity]: 20,
    [SelectedBuildingMetric.averageCyclomaticComplexity]: 20,
    [SelectedBuildingMetric.npathComplexity]: 20,
    [SelectedBuildingMetric.nestedBlockDepth]: 20,
    [SelectedBuildingMetric.lcom4]: 20,
    [SelectedBuildingMetric.unmaintainabilityIndex]: 20,
    [SelectedBuildingMetric.commitCount]: 20,
    [SelectedBuildingMetric.commitActivity]: 20,
    [SelectedBuildingMetric.coreContributorActivity]: 20,
    [SelectedBuildingMetric.knowledgeSilo]: 10,
    [SelectedBuildingMetric.issueActivity]: 10,
    [SelectedBuildingMetric.reviewFriction]: 10,
    [SelectedBuildingMetric.knowledgeStaleness]: 10,
    [SelectedBuildingMetric.abandonedKnowledgeSilo]: 10,
    [SelectedBuildingMetric.spanCount]: 20,
    [SelectedBuildingMetric.traceCount]: 20,
    [SelectedBuildingMetric.logCount]: 20,
    [SelectedBuildingMetric.metricCount]: 20,
    [SelectedBuildingMetric.errorSpanCount]: 20,
    [SelectedBuildingMetric.errorLogCount]: 20,
    [SelectedBuildingMetric.averageSpanDuration]: 20,
    [SelectedBuildingMetric.metricDataPointCount]: 20,
  },
  [BuildingMetricMapping.BucketCount]: {
    [SelectedBuildingMetric.None]: 1,
    [SelectedBuildingMetric.size]: 10,
    [SelectedBuildingMetric.lineCount]: 10,
    [SelectedBuildingMetric.sloc]: 10,
    [SelectedBuildingMetric.cloc]: 10,
    [SelectedBuildingMetric.importCount]: 10,
    [SelectedBuildingMetric.classCount]: 10,
    [SelectedBuildingMetric.functionCount]: 10,
    [SelectedBuildingMetric.variableCount]: 10,
    [SelectedBuildingMetric.cyclomaticComplexity]: 10,
    [SelectedBuildingMetric.averageCyclomaticComplexity]: 10,
    [SelectedBuildingMetric.npathComplexity]: 10,
    [SelectedBuildingMetric.nestedBlockDepth]: 10,
    [SelectedBuildingMetric.lcom4]: 10,
    [SelectedBuildingMetric.unmaintainabilityIndex]: 10,
    [SelectedBuildingMetric.commitCount]: 20,
    [SelectedBuildingMetric.commitActivity]: 20,
    [SelectedBuildingMetric.coreContributorActivity]: 20,
    [SelectedBuildingMetric.knowledgeSilo]: 10,
    [SelectedBuildingMetric.issueActivity]: 10,
    [SelectedBuildingMetric.reviewFriction]: 10,
    [SelectedBuildingMetric.knowledgeStaleness]: 10,
    [SelectedBuildingMetric.abandonedKnowledgeSilo]: 10,
    [SelectedBuildingMetric.spanCount]: 10,
    [SelectedBuildingMetric.traceCount]: 10,
    [SelectedBuildingMetric.logCount]: 10,
    [SelectedBuildingMetric.metricCount]: 10,
    [SelectedBuildingMetric.errorSpanCount]: 10,
    [SelectedBuildingMetric.errorLogCount]: 10,
    [SelectedBuildingMetric.averageSpanDuration]: 10,
    [SelectedBuildingMetric.metricDataPointCount]: 10,
  },
} as const;

/** Without a value, the metric could not be computed, which is not the same as a value of zero. */
function toSafeMetricValue(value: number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? Math.max(0, numericValue) : null;
}

let cachedDiffModeCommits: Map<string, unknown[]> | null = null;
let cachedDiffModeRepository: string | null = null;
let cachedDiffMode = false;

/**
 * Called once per building in the sizing hot paths, so the result is memoized
 * on the identity of the underlying store state.
 */
function isCommitComparisonDiffMode(): boolean {
  const repositoryName = useCommitTreeStateStore.getState()._currentSelectedRepositoryName;
  const selectedCommits = useCommitTreeStateStore.getState().getSelectedCommits();

  if (cachedDiffModeCommits === selectedCommits && cachedDiffModeRepository === repositoryName) {
    return cachedDiffMode;
  }

  cachedDiffModeCommits = selectedCommits;
  cachedDiffModeRepository = repositoryName;
  cachedDiffMode = (selectedCommits.get(repositoryName)?.length ?? 0) === 2;
  return cachedDiffMode;
}

/** Returns null if the building does not have the metric. */
export function getBuildingMetricValueForSizing(
  building: Building,
  metricKey: string,
  useCommitComparisonDiff = isCommitComparisonDiffMode()
): number | null {
  const metric = building.metrics?.[metricKey];
  if (!metric) {
    return null;
  }

  const shouldUseComparisonDiff = useCommitComparisonDiff && building.commitComparison !== undefined;

  return getMetricValueForSizing(metric, shouldUseComparisonDiff);
}

export function getMetricValueForSizing(
  metric: MetricValue,
  useCommitComparisonDiff = isCommitComparisonDiffMode()
): number | null {
  const current = toSafeMetricValue(metric.current);

  if (!useCommitComparisonDiff) {
    return current;
  }

  const previous = toSafeMetricValue(metric.previous);
  if (current === null && previous === null) {
    return null;
  }
  // A value that only exists in one of the commits has changed as a whole, e.g. for added files.
  return Math.abs((current ?? 0) - (previous ?? 0));
}

export function getBuildingMetricValueForHeatmap(building: Building, metricKey: string): number | null {
  return getBuildingMetricValueForSizing(building, metricKey);
}

export function formatBuildingMetricDisplayName(metric: string, useDiffSuffix: boolean): string {
  if (!useDiffSuffix || metric === SelectedBuildingMetric.None) {
    return metric;
  }

  return `${metric} diff`;
}

export type HeatmapMetricBounds = {
  min: number;
  max: number;
  /** The value the top of the color range stands for: `max`, or a lower quantile that cuts off outliers. */
  anchor: number;
};

/**
 * Bounds of the metric over the buildings that have it. The anchor is the given quantile of the positive
 * values, since files without any of the measured activity would otherwise pull it down to zero.
 */
export function getMetricBoundsForHeatmap(
  buildings: Building[],
  metricKey: string,
  anchorQuantile = 1
): HeatmapMetricBounds {
  let min = Infinity;
  let max = -Infinity;
  const positiveValues: number[] = [];

  for (const building of buildings) {
    const value = getBuildingMetricValueForHeatmap(building, metricKey);
    if (value === null) {
      continue;
    }
    min = Math.min(min, value);
    max = Math.max(max, value);
    if (value > 0) {
      positiveValues.push(value);
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: 0, max: 0, anchor: 0 };
  }

  return {
    min,
    max,
    anchor: getAnchor(
      positiveValues.sort((a, b) => a - b),
      max,
      anchorQuantile
    ),
  };
}

/**
 * The given quantile of the positive values, since values of zero (e.g. files without any of the measured
 * activity) would otherwise pull it down to zero. Falls back to the maximum without positive values.
 */
function getAnchor(sortedPositiveValues: number[], max: number, quantile: number): number {
  if (quantile >= 1 || sortedPositiveValues.length === 0) {
    return max;
  }
  // Nearest-rank quantile
  const rank = Math.ceil(Math.max(0, quantile) * sortedPositiveValues.length);
  return sortedPositiveValues[THREE.MathUtils.clamp(rank - 1, 0, sortedPositiveValues.length - 1)];
}

const cachedEdgesBySource = new WeakMap<number[], { buckets: number; edges: number[] }>();

function getBucketEdges(sorted: number[], buckets: number): number[] {
  const cached = cachedEdgesBySource.get(sorted);
  if (cached && cached.buckets === buckets) {
    return cached.edges;
  }

  const edges: number[] = [];
  for (let i = 1; i <= buckets; i++) {
    const index = THREE.MathUtils.clamp(Math.ceil((i / buckets) * sorted.length) - 1, 0, sorted.length - 1);
    edges.push(sorted[index]);
  }

  cachedEdgesBySource.set(sorted, { buckets, edges });
  return edges;
}

/** A metric without a value does not contribute to the size. */
export function applyMetricMapping(
  value: number | null,
  mapping: BuildingMetricMapping,
  bounds?: MetricBounds,
  buckets: number = DEFAULT_METRIC_BUCKETS
): number {
  const safeValue = toSafeMetricValue(value);
  if (safeValue === null) {
    return 0;
  }

  if (mapping === BuildingMetricMapping.BucketCount) {
    const sorted = bounds?.sortedValues;
    if (!sorted || sorted.length === 0) {
      return 0;
    }
    const bucketCount = Math.max(2, Math.round(buckets));
    const edges = getBucketEdges(sorted, bucketCount);
    let bucket = 0;
    while (bucket < edges.length - 1 && safeValue > edges[bucket]) {
      bucket++;
    }
    return ((bucket + 1) / bucketCount) * BUCKET_COUNT_MAPPING_SCALE;
  }

  // Rank buckets are not affected by outliers, so only the other mappings size values above the anchor like it.
  if (mapping === BuildingMetricMapping.Logarithmic) {
    const max = bounds?.anchor ?? bounds?.max ?? safeValue;
    const min = Math.min(bounds?.min ?? 0, max);
    const clampedValue = THREE.MathUtils.clamp(safeValue, min, max);
    const logMin = Math.log1p(Math.max(0, min));
    const logMax = Math.log1p(Math.max(0, max));
    const logValue = Math.log1p(clampedValue);
    const logRange = logMax - logMin;
    if (logRange <= 0) {
      return 0;
    }
    const normalized = (logValue - logMin) / logRange;
    const contrasted = THREE.MathUtils.clamp(0.5 + (normalized - 0.5) * LOGARITHMIC_MAPPING_CONTRAST, 0, 1);
    return contrasted * logMax * LOGARITHMIC_MAPPING_SCALE;
  }

  return bounds?.anchor === undefined ? safeValue : Math.min(safeValue, bounds.anchor);
}

export function getMetricMappingMultiplier(metric: MetricKey, mapping: BuildingMetricMapping): number {
  return metricMappingMultipliers[mapping][metric];
}

/** `anchorQuantile` is the quantile of the positive values that maps to the largest size, see {@link MetricBounds}. */
export function getMetricBoundsForBuildings(
  buildings: Building[],
  metricKey: string,
  anchorQuantile = 1
): MetricBounds {
  if (!metricKey || metricKey === SelectedBuildingMetric.None || buildings.length === 0) {
    return { min: 0, max: 0, anchor: 0, sortedValues: [] };
  }
  const useCommitComparisonDiff = isCommitComparisonDiffMode();
  const values: number[] = [];
  let min = Infinity;
  let max = -Infinity;

  for (const building of buildings) {
    const safeValue = getBuildingMetricValueForSizing(building, metricKey, useCommitComparisonDiff);
    if (safeValue === null) {
      continue;
    }
    values.push(safeValue);
    if (safeValue < min) min = safeValue;
    if (safeValue > max) max = safeValue;
  }

  if (values.length === 0) {
    return { min: 0, max: 0, anchor: 0, sortedValues: [] };
  }

  values.sort((a, b) => a - b);
  const firstPositiveIndex = values.findIndex((value) => value > 0);
  const sortedPositiveValues = firstPositiveIndex === -1 ? [] : values.slice(firstPositiveIndex);
  return { min, max, anchor: getAnchor(sortedPositiveValues, max, anchorQuantile), sortedValues: values };
}
let cachedBoundsBuildingsRef: Record<string, Building> | null = null;
let cachedBoundsUseCommitComparisonDiff = false;
let cachedBoundsBuildingList: Building[] = [];
// Width, depth and height usually map to different metrics, and each of them is
// queried repeatedly while layouting and rendering. A single-slot cache would be
// evicted on every alternating lookup and re-sort all metric values each time.
const cachedMetricBounds = new Map<string, MetricBounds>();

export function invalidateBuildingMetricBoundsCache(): void {
  cachedBoundsBuildingsRef = null;
  cachedBoundsUseCommitComparisonDiff = false;
  cachedBoundsBuildingList = [];
  cachedMetricBounds.clear();
}

export function getCachedBuildingMetricBounds(
  buildings: Record<string, Building>,
  metricKey: string,
  anchor: BuildingMetricAnchor
): MetricBounds {
  const useCommitComparisonDiff = isCommitComparisonDiffMode();

  if (cachedBoundsBuildingsRef !== buildings || cachedBoundsUseCommitComparisonDiff !== useCommitComparisonDiff) {
    cachedBoundsBuildingsRef = buildings;
    cachedBoundsUseCommitComparisonDiff = useCommitComparisonDiff;
    cachedBoundsBuildingList = Object.values(buildings);
    cachedMetricBounds.clear();
  }

  const cacheKey = `${metricKey}@${anchor}`;
  const cachedBounds = cachedMetricBounds.get(cacheKey);
  if (cachedBounds) {
    return cachedBounds;
  }

  const bounds = getMetricBoundsForBuildings(
    cachedBoundsBuildingList,
    metricKey,
    getBuildingMetricAnchorQuantile(anchor)
  );
  cachedMetricBounds.set(cacheKey, bounds);
  return bounds;
}

export function computeMappedBuildingHeight(
  building: Building,
  heightMetric: string,
  metricMapping: BuildingMetricMapping,
  buildingFootprint: number,
  buildingHeightMultiplier: number,
  bounds?: MetricBounds,
  metricBuckets: number = DEFAULT_METRIC_BUCKETS
): number {
  const metricValue = getBuildingMetricValueForSizing(building, heightMetric);

  return (
    buildingFootprint +
    getMetricMappingMultiplier(heightMetric as MetricKey, metricMapping) *
      buildingHeightMultiplier *
      applyMetricMapping(metricValue, metricMapping, bounds, metricBuckets)
  );
}
