// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  useEntityFilteringStore,
  UNBOUNDED_METRIC_RANGE,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import {
  BuildingMetricIds,
  ORDERED_BUILDING_METRIC_IDS,
  useHeatmapStore,
} from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { formatMetricValue } from 'explorviz-frontend/src/components/visualization/rendering/popups/city-popups/building-metrics-utils';
import { getMetricValues } from 'explorviz-frontend/src/utils/heatmap/building-heatmap-helper';
import type { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import {
  haveSameTelemetryMetrics,
  isEntityMetricsSummary,
  mergeTelemetryMetricsIntoFlatLandscape,
  TELEMETRY_METRICS,
} from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/entity-metrics';
import { BUILDING_CONFIG_METRIC_OPTIONS } from 'explorviz-frontend/src/utils/settings/building-config-settings';
import { getMetricMappingMultiplier } from 'explorviz-frontend/src/utils/settings/building-metrics';
import { TOGGLEABLE_METRICS } from 'explorviz-frontend/src/utils/settings/metric-settings';
import { BuildingMetricMapping, SelectedBuildingMetric } from 'explorviz-frontend/src/utils/settings/settings-schemas';
import { building } from 'explorviz-frontend/tests/fixtures/landscape';

const landscape: FlatLandscape = {
  landscapeToken: 'token',
  cities: {},
  districts: {},
  buildings: {
    busy: { ...building, id: 'busy', telemetryKey: 'busy', metrics: { sloc: { current: 10 } } },
    idle: { ...building, id: 'idle', telemetryKey: 'idle' },
    static: { ...building, id: 'static', telemetryKey: undefined, metrics: { sloc: { current: 5 } } },
  },
};

const summary = {
  entities: [
    {
      entityKey: 'busy',
      metrics: { spanCount: 4, traceCount: 2, logCount: 7, metricCount: 1, averageSpanDuration: 1.5 },
    },
    { entityKey: 'unknown', metrics: { spanCount: 9 } },
  ],
};

describe('telemetry metrics of a landscape', () => {
  const merged = mergeTelemetryMetricsIntoFlatLandscape(landscape, summary);

  it('become metrics of the buildings with the same telemetry key', () => {
    expect(merged.buildings.busy.metrics).toMatchObject({
      sloc: { current: 10 },
      spanCount: { current: 4 },
      traceCount: { current: 2 },
      logCount: { current: 7 },
      metricCount: { current: 1 },
      averageSpanDuration: { current: 1.5 },
    });
  });

  it('count zero for buildings without telemetry in the time range', () => {
    expect(merged.buildings.idle.metrics).toMatchObject({ spanCount: { current: 0 }, logCount: { current: 0 } });
    expect(merged.buildings.busy.metrics?.errorLogCount).toEqual({ current: 0 });
    expect(merged.buildings.idle.metrics?.averageSpanDuration).toBeUndefined();
  });

  it('are unknown for buildings that cannot have telemetry', () => {
    expect(merged.buildings.static).toBe(landscape.buildings.static);
  });

  it('replace those of an earlier time range', () => {
    const later = mergeTelemetryMetricsIntoFlatLandscape(merged, { entities: [] });
    expect(later.buildings.busy.metrics).toMatchObject({ sloc: { current: 10 }, spanCount: { current: 0 } });
    expect(later.buildings.busy.metrics?.averageSpanDuration).toBeUndefined();
  });

  it('are compared to tell whether the landscape has to be rendered again', () => {
    expect(haveSameTelemetryMetrics(merged, mergeTelemetryMetricsIntoFlatLandscape(landscape, summary))).toBe(true);
    expect(haveSameTelemetryMetrics(merged, mergeTelemetryMetricsIntoFlatLandscape(landscape, { entities: [] }))).toBe(
      false
    );
    expect(haveSameTelemetryMetrics(merged, landscape)).toBe(false);
  });

  it('are only accepted in the format of the telemetry service', () => {
    expect(isEntityMetricsSummary(summary)).toBe(true);
    expect(isEntityMetricsSummary({ entities: [] })).toBe(true);
    expect(isEntityMetricsSummary({ entities: [{ entityKey: 'a', metrics: { spanCount: '4' } }] })).toBe(false);
    expect(isEntityMetricsSummary({})).toBe(false);
  });
});

describe.each([...TELEMETRY_METRICS])('telemetry metric %s', (metric) => {
  const buildings = {
    low: { ...building, id: 'low', metrics: { [metric]: { current: 2 } } },
    high: { ...building, id: 'high', metrics: { [metric]: { current: 8 } } },
  };

  beforeEach(() => {
    useModelStore.setState({ buildings });
  });

  it('can be mapped to the dimensions of buildings', () => {
    expect(BUILDING_CONFIG_METRIC_OPTIONS).toContain(metric);
    for (const mapping of Object.values(BuildingMetricMapping)) {
      expect(getMetricMappingMultiplier(metric as SelectedBuildingMetric, mapping)).toBeGreaterThan(0);
    }
  });

  it('can be shown in the heatmap', () => {
    expect(ORDERED_BUILDING_METRIC_IDS).toContain(metric);
    useHeatmapStore.getState().setSelectedBuildingMetric(metric as BuildingMetricIds);

    const selected = useHeatmapStore.getState().selectedBuildingMetric;
    expect(selected).toMatchObject({ name: metric, min: 2, max: 8, anchor: 8 });
    expect(getMetricValues(buildings.high, selected).current).toBe(8);
  });

  it('can be filtered and toggled', () => {
    expect(useEntityFilteringStore.getState().metricRanges[metric]).toEqual(UNBOUNDED_METRIC_RANGE);
    expect(TOGGLEABLE_METRICS).toContain(metric);
  });
});

describe('values of telemetry metrics', () => {
  it('shows decimals of the span duration only', () => {
    expect(formatMetricValue('averageSpanDuration', 1.2345)).toBe('1.23');
    expect(formatMetricValue('spanCount', 1200)).toBe('1,200');
  });
});
