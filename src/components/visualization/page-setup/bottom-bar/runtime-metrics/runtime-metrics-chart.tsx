import HelpTooltip from 'explorviz-frontend/src/components/help-tooltip';
import NestedDropdownButton from 'explorviz-frontend/src/components/nested-dropdown-button';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { getTelemetryServiceUrl } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import { isCity } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { isMetricValues, MetricValues } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/metrics';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import pluralize from 'pluralize';
import { use, useEffect, useState } from 'react';
import { Dropdown, DropdownButton, Form } from 'react-bootstrap';
import { BottomBarContext } from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/bottom-bar-context';
import { GaugeMetricChart } from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/runtime-metrics/gauge-metric-chart';
import HistogramMetricChart from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/runtime-metrics/histogram-metric-chart';

export type MetricsWindow = '1h' | '4h' | '24h';

const METRICS_AGGREGATIONS = ['avg', 'sum', 'min', 'max'] as const;
type MetricsAggregation = (typeof METRICS_AGGREGATIONS)[number];

function getAggregationLabel(aggregation: MetricsAggregation): string {
  switch (aggregation) {
    case 'avg':
      return 'Average';
    case 'sum':
      return 'Sum';
    case 'min':
      return 'Minimum';
    case 'max':
      return 'Maximum';
  }
}

/** A panel with a chart and visualiziation options for visualizing an OpenTelemetry metric. */
export default function RuntimeMetricsChart() {
  const bottomBarContext = use(BottomBarContext);
  const metric = bottomBarContext.runtimeMetricsState.selectedMetric;
  const selectedEntity = bottomBarContext.runtimeMetricsState.selectedEntity;
  const setSelectedEntity = bottomBarContext.setSelectedMetricEntity;

  const isSum = metric?.pointKind === 'sum';
  const isHistogram = metric?.pointKind === 'histogram' || metric?.pointKind === 'exp_histogram';

  const cities = useModelStore((state) => state.cities);
  const buildings = useModelStore((state) => state.buildings);
  const telemetryKeyToEntityId = useModelStore((state) => state.telemetryKeyToEntityId);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const accessToken = useAuthStore((state) => state.accessToken);
  const lookAtEntity = useCameraControlsStore((state) => state.lookAtEntity);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const [metricValues, setMetricValues] = useState<MetricValues | null | undefined>(undefined);
  const [window, setWindow] = useState<MetricsWindow>('1h');
  const [aggregation, setAggregation] = useState<MetricsAggregation>(isSum || isHistogram ? 'sum' : 'avg');
  const [alwaysShowZero, setAlwaysShowZero] = useState<boolean>(true);
  const [isLogScale, setIsLogScale] = useState<boolean>(false);

  const services =
    metric?.services
      .toSorted()
      .map((name) => Object.values(cities).find((c) => c.name === name))
      .filter((c) => c !== undefined) ?? [];

  const entities = (
    metric?.entities
      .map((telemetryKey) => {
        const entityId = telemetryKeyToEntityId.get(telemetryKey);
        return entityId ? buildings[entityId] : undefined;
      })
      .filter((e) => e !== undefined) ?? []
  ).sort((a, b) => (a.fqn ?? a.name).localeCompare(b.fqn ?? b.name));

  const entitiesByServiceName = Map.groupBy(entities, (entity) => cities[entity.parentCityId].name);

  useEffect(() => {
    const request = new AbortController();

    const fetchMetricValues = async () => {
      if (!metric) {
        showErrorToastMessage('No metric is currently selected');
        setMetricValues(null);
        return;
      }

      const telemetryServiceUrl = getTelemetryServiceUrl();
      if (telemetryServiceUrl === '') {
        showErrorToastMessage('Metrics service URL not configured');
        setMetricValues(null);
        return;
      }

      if (!landscapeToken) {
        showErrorToastMessage('No landscape token selected');
        setMetricValues(null);
        return;
      }

      const requestUrl = new URL(`${telemetryServiceUrl}/v3/landscapes/${landscapeToken.value}/metric`);

      const queryParams = new URLSearchParams();
      queryParams.set('name', metric.name);
      queryParams.set('pointKind', metric.pointKind);
      queryParams.set('window', window);
      queryParams.set('aggregation', aggregation);
      if (selectedEntity) {
        if (isCity(selectedEntity)) {
          queryParams.set('service', selectedEntity.name);
        } else if (selectedEntity.telemetryKey) {
          queryParams.set('telemetryKey', selectedEntity.telemetryKey);
        } else {
          console.warn('Selected entity does not have telemetry key');
        }
      }

      requestUrl.search = queryParams.toString();

      let response: Response;
      try {
        response = await fetch(requestUrl, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          signal: request.signal,
        });
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        console.error(error);
        showErrorToastMessage('A network error has occurred');
        setMetricValues(null);
        return;
      }

      if (!response.ok) {
        showErrorToastMessage(`Received non-ok response status ${response.status}`);
        setMetricValues(null);
        return;
      }

      let receivedMetricValues: unknown;
      try {
        receivedMetricValues = await response.json();
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        throw error;
      }

      if (!isMetricValues(receivedMetricValues)) {
        console.error(`JSON fails type guard ${isMetricValues.name}`);
        showErrorToastMessage('Received invalid response');
        setMetricValues(null);
        return;
      }

      setMetricValues(receivedMetricValues);
    };

    fetchMetricValues();

    return () => request.abort();
  }, [metric, selectedEntity, window, aggregation, landscapeToken, accessToken, showErrorToastMessage]);

  const handleEntitySelect = (selectedEntityId: string | null) => {
    const entity = entities.find((e) => e.id === selectedEntityId) ?? services.find((s) => s.id === selectedEntityId);
    setSelectedEntity(entity ?? null);

    if (entity) {
      lookAtEntity(entity.id);
      pingByModelId(entity.id);
    }
  };

  if (!metric) {
    return (
      <div className="timeline-no-timestamps-outer">
        <div className="timeline-no-timestamps-inner">No metric is selected</div>
      </div>
    );
  }

  /**
   * In OpenTelemetry, units may use curly braces to denote they are non-standard,
   * e.g. "{connection}". For display, we want to discard the braces.
   */
  const regexDestructureUnitName = /^\{([^}]+)\}(\/.*)?$/;
  const match = metric.unit.match(regexDestructureUnitName);

  let formattedUnit: string;

  if (!match) {
    // Do not display the OpenTelemetry 'unity' unit as string
    formattedUnit = metric.unit === '1' ? '' : metric.unit;
  } else {
    const [, prefix = '', suffix = ''] = match;
    formattedUnit = pluralize(prefix) + suffix;
    formattedUnit = formattedUnit.replaceAll('_', ' ');
  }
  formattedUnit = (formattedUnit !== '%' ? ' ' : '') + formattedUnit;

  return (
    <div className="mx-3">
      <div className="d-flex flex-column align-items-center justify-content-center">
        <h5 className="mb-0">
          <code>{metric.name}</code>
        </h5>
        <span className="text-muted text-truncate">{metric.description}</span>
      </div>

      <div className="d-grid" style={{ gridTemplateColumns: 'max-content 1fr' }}>
        <div
          className="d-grid align-self-center align-items-center row-gap-2 column-gap-2 pe-3"
          style={{
            gridTemplateColumns: 'max-content auto',
          }}
        >
          {services.length > 0 && (
            <>
              <span>Entity:</span>
              <NestedDropdownButton
                key={metric?.name}
                options={services.map((service) => {
                  const entities = entitiesByServiceName.get(service.name);
                  return {
                    id: service.id,
                    label: service.name,
                    children: entities?.map((e) => ({
                      id: e.id,
                      label: e.name,
                    })),
                  };
                })}
                selectedOptionId={selectedEntity?.id}
                placeholder="All"
                onSelect={handleEntitySelect}
              />
            </>
          )}

          <span className={isHistogram ? 'text-muted' : undefined}>Window:</span>
          <DropdownButton id="metric-window-dropdown" title={window} disabled={isHistogram}>
            <Dropdown.Item onClick={() => setWindow('1h')}>1h</Dropdown.Item>
            <Dropdown.Item onClick={() => setWindow('4h')}>4h</Dropdown.Item>
            <Dropdown.Item onClick={() => setWindow('24h')}>24h</Dropdown.Item>
          </DropdownButton>

          <span className={isSum || isHistogram ? 'text-muted' : undefined}>Aggregation:</span>
          <div className="d-flex align-items-center">
            <DropdownButton
              id="metric-window-dropdown"
              title={getAggregationLabel(aggregation)}
              disabled={isSum || isHistogram}
            >
              {METRICS_AGGREGATIONS.map((agg) => (
                <Dropdown.Item key={agg} onClick={() => setAggregation(agg)}>
                  {getAggregationLabel(agg)}
                </Dropdown.Item>
              ))}
            </DropdownButton>
            <HelpTooltip
              title="Combines datapoints from multiple time series (e.g. service instances) into a single datapoint. Some aggregations may not be meaningful for all point kinds."
              placement="top"
            />
          </div>

          <span className="align-self-start">y-Axis:</span>
          <div>
            <Form.Check
              type="switch"
              id="y-axis-log-switch"
              label="Use logarithmic scale"
              checked={isLogScale}
              onChange={() => setIsLogScale((state) => !state)}
            />
            <Form.Check
              type="switch"
              id="y-axis-zero-switch"
              label="Always show zero"
              checked={alwaysShowZero}
              onChange={() => setAlwaysShowZero((state) => !state)}
              disabled={isHistogram}
            />
          </div>
        </div>
        {metricValues && (
          <>
            {(metricValues.pointKind === 'gauge' || metricValues.pointKind === 'sum') && (
              <GaugeMetricChart
                values={metricValues}
                window={window}
                unit={formattedUnit}
                alwaysShowZero={alwaysShowZero}
                isLogScale={isLogScale}
              />
            )}
            {metricValues.pointKind === 'histogram' && (
              <HistogramMetricChart values={metricValues} unit={formattedUnit} isLogScale={isLogScale} />
            )}
          </>
        )}
        {metricValues === null && (
          <div className="timeline-no-timestamps-outer mt-3">
            <div className="timeline-no-timestamps-inner">No data for metric available</div>
          </div>
        )}
      </div>
    </div>
  );
}
