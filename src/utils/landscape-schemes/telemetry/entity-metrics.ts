import { Building, FlatLandscape, MetricValue } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

/**
 * Metrics that count the telemetry of an entity. An entity without such telemetry has a count of zero.
 */
export const TELEMETRY_COUNT_METRICS = [
  'spanCount',
  'traceCount',
  'logCount',
  'metricCount',
  'errorSpanCount',
  'errorLogCount',
  'metricDataPointCount',
] as const;

/** Average duration of the spans of an entity in milliseconds. Entities without spans do not have it. */
export const AVERAGE_SPAN_DURATION_METRIC = 'averageSpanDuration';

/** Metrics that the telemetry service derives from the telemetry of an entity within a time range. */
export const TELEMETRY_METRICS: ReadonlySet<string> = new Set([
  ...TELEMETRY_COUNT_METRICS,
  AVERAGE_SPAN_DURATION_METRIC,
]);

/** Telemetry metrics whose values are not integers. */
export const FRACTIONAL_TELEMETRY_METRICS: ReadonlySet<string> = new Set([AVERAGE_SPAN_DURATION_METRIC]);

export interface EntityMetrics {
  /** Telemetry lookup key of the entity */
  entityKey: string;

  metrics: Record<string, number>;
}

/** The telemetry metrics of every entity of a landscape for which telemetry was found. */
export interface EntityMetricsSummary {
  entities: EntityMetrics[];
}

export function isEntityMetrics(x: any): x is EntityMetrics {
  return (
    isObject(x) &&
    typeof x.entityKey === 'string' &&
    isObject(x.metrics) &&
    Object.values(x.metrics).every((v) => typeof v === 'number')
  );
}

export function isEntityMetricsSummary(x: any): x is EntityMetricsSummary {
  return isObject(x) && Array.isArray(x.entities) && x.entities.every(isEntityMetrics);
}

function isObject(x: any): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

function withoutTelemetryMetrics(metrics: Record<string, MetricValue> | undefined): Record<string, MetricValue> {
  const result: Record<string, MetricValue> = {};

  for (const [name, value] of Object.entries(metrics ?? {})) {
    if (!TELEMETRY_METRICS.has(name)) {
      result[name] = value;
    }
  }
  return result;
}

/**
 * Replaces the telemetry metrics of the buildings by those of the summary. A building that can have
 * telemetry (it has a telemetry key) but is not part of the summary had none, so its counts are zero.
 */
export function mergeTelemetryMetricsIntoFlatLandscape(
  flatLandscape: FlatLandscape,
  summary: EntityMetricsSummary
): FlatLandscape {
  const metricsByKey = new Map(summary.entities.map((entity) => [entity.entityKey, entity.metrics]));
  const buildings: Record<string, Building> = {};

  for (const [buildingId, building] of Object.entries(flatLandscape.buildings)) {
    if (!building.telemetryKey) {
      buildings[buildingId] = building;
      continue;
    }

    const metrics = withoutTelemetryMetrics(building.metrics);
    const telemetryMetrics = metricsByKey.get(building.telemetryKey);

    for (const name of TELEMETRY_COUNT_METRICS) {
      metrics[name] = { current: telemetryMetrics?.[name] ?? 0 };
    }
    const averageSpanDuration = telemetryMetrics?.[AVERAGE_SPAN_DURATION_METRIC];
    if (averageSpanDuration !== undefined) {
      metrics[AVERAGE_SPAN_DURATION_METRIC] = { current: averageSpanDuration };
    }

    buildings[buildingId] = { ...building, metrics };
  }

  return { ...flatLandscape, buildings };
}

/** Whether the buildings that both landscapes have in common have the same telemetry metrics. */
export function haveSameTelemetryMetrics(a: FlatLandscape, b: FlatLandscape): boolean {
  for (const [buildingId, building] of Object.entries(a.buildings ?? {})) {
    const other = b.buildings?.[buildingId];
    if (!other) {
      continue;
    }
    for (const name of TELEMETRY_METRICS) {
      if (building.metrics?.[name]?.current !== other.metrics?.[name]?.current) {
        return false;
      }
    }
  }
  return true;
}
