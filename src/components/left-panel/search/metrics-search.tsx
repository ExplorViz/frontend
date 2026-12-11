import EntitySelect from 'explorviz-frontend/src/components/ui/entity-select';
import {
  SearchChoice,
  SearchField,
  SearchGroup,
  SearchOption,
  SearchResults,
  SearchSubmit,
} from 'explorviz-frontend/src/components/left-panel/search/search-form';
import useRuntimeMetricsFetch, { MetricsSearchParams } from 'explorviz-frontend/src/hooks/fetch/useRuntimeMetricsFetch';
import useLatestRequestSignal from 'explorviz-frontend/src/hooks/useLatestRequestSignal';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { Building, City } from 'explorviz-frontend/src/schemes/flat-landscape';
import { MetricOverview, MetricsPointKind } from 'explorviz-frontend/src/schemes/telemetry/metrics';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import React, { use, useCallback, useEffect, useState } from 'react';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';
import { List, RowComponentProps, useDynamicRowHeight } from 'react-window';
import { useInfiniteLoader } from 'react-window-infinite-loader';
import { BottomBarContext } from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-context';
import { LeftPanelContext } from 'explorviz-frontend/src/components/left-panel/left-panel-context';

const POINT_KIND_TO_LABEL = new Map<MetricsPointKind, string>([
  ['sum', 'Sum'],
  ['gauge', 'Gauge'],
  ['histogram', 'Histogram'],
  ['exp_histogram', 'Exponential Histogram'],
]);

/**
 * Returns a human-friendly textual representation for the given metrics datapoint kind.
 * If the input is not a valid model type according to {@link MetricsPointKind}, undefined is returned.
 */
function getLabelForPointKind(pointKind: MetricsPointKind) {
  return POINT_KIND_TO_LABEL.get(pointKind);
}

const defaultSearchParams: MetricsSearchParams = {
  includeDescription: true,
  includeAttributeKeys: false,
  includeAttributeValues: true,
  sortBy: 'nameAsc',
};

const PAGINATION_SIZE = 50;

export default function MetricsSearch() {
  const cities = Object.values(useModelStore((state) => state.cities)).toSorted((a, b) => a.name.localeCompare(b.name));
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const leftPanelContext = use(LeftPanelContext);
  const bottomBarContext = use(BottomBarContext);
  const searchRequest = leftPanelContext.searchState.metricsSearchRequest;

  const [metrics, setMetrics] = useState<MetricOverview[] | null>(null);
  const [searchParams, setSearchParams] = useState<MetricsSearchParams>(defaultSearchParams);
  const [lastSubmittedParams, setLastSubmittedParams] = useState<MetricsSearchParams | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [allItemsLoaded, setAllItemsLoaded] = useState<boolean>(false);
  const [prevSearchRequest, setPrevSearchRequest] = useState<MetricsSearchParams | null>(null);

  const fetchMetrics = useRuntimeMetricsFetch();
  const searchSignal = useLatestRequestSignal();

  const updateSearchParams = (newParams: Partial<MetricsSearchParams>) =>
    setSearchParams((state) => ({ ...state, ...newParams }));

  const loadMetrics = useCallback(
    async (params: MetricsSearchParams, signal?: AbortSignal) => {
      if (!landscapeToken) {
        return;
      }

      try {
        const receivedMetrics = await fetchMetrics(
          {
            ...params,
            landscapeTokenId: landscapeToken.value,
            limit: PAGINATION_SIZE,
          },
          signal
        );
        if (signal?.aborted) {
          return;
        }

        setMetrics((state) => (state === null ? receivedMetrics : [...state, ...receivedMetrics]));
        setIsLoading(false);
        if (receivedMetrics.length < PAGINATION_SIZE) {
          setAllItemsLoaded(true);
        }
      } catch (error) {
        if (signal?.aborted) {
          return;
        }
        setIsLoading(false);
        setAllItemsLoaded(true);
        showErrorToastMessage(`Failed to retrieve metrics: ${error instanceof Error ? error.message : error}`);
      }
    },
    [landscapeToken, fetchMetrics, showErrorToastMessage]
  );

  const onRowsRendered = useInfiniteLoader({
    rowCount: (metrics?.length ?? 0) + (allItemsLoaded ? 0 : 1),
    isRowLoaded: (index) => index < (metrics?.length ?? 0),
    loadMoreRows: async () => {
      if (isLoading || allItemsLoaded || !lastSubmittedParams || !metrics) {
        return;
      }

      setIsLoading(true);

      const lastSeenMetric = metrics[metrics.length - 1];
      const params = { ...lastSubmittedParams };
      params.cursor = {
        cursorName: lastSeenMetric.name,
        cursorPointKind: lastSeenMetric.pointKind,
      };
      return loadMetrics(params, searchSignal.current());
    },
  });

  const rowHeight = useDynamicRowHeight({
    defaultRowHeight: 50,
  });

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault();
    setMetrics(null);
    setIsLoading(true);
    setAllItemsLoaded(false);
    loadMetrics(searchParams, searchSignal.supersede());
    setLastSubmittedParams(searchParams);
  };

  const handleMetricSelect = (metric: MetricOverview) => {
    leftPanelContext.closePanel();
    bottomBarContext.setIsExpanded(true);
    bottomBarContext.setSelectedChart('runtime-metrics');

    // If the user searched for a specific service or entity,
    // then the data for that service / entity should be shown
    // upon selecting the metric.
    let entity: Building | City | null = null;

    const telemetryKeyToEntityId = useModelStore.getState().telemetryKeyToEntityId;
    const buildings = useModelStore.getState().buildings;
    const cities = useModelStore.getState().cities;

    const params = lastSubmittedParams ?? searchParams;
    if (params.telemetryKey) {
      const entityId = telemetryKeyToEntityId.get(params.telemetryKey);
      entity = entityId ? buildings[entityId] : null;
    }
    if (entity === null && params.serviceName) {
      entity = Object.values(cities).find((s) => s.name === params.serviceName) ?? null;
    }

    bottomBarContext.setSelectedMetric(metric, entity);
  };

  if (searchRequest !== prevSearchRequest) {
    if (searchRequest) {
      const params = { ...defaultSearchParams, ...searchRequest };
      setSearchParams(params);
      setLastSubmittedParams(params);
      setMetrics(null);
      setIsLoading(true);
      setAllItemsLoaded(false);
    }
    setPrevSearchRequest(searchRequest);
  }

  useEffect(
    function handleExternalSearchRequest() {
      if (!searchRequest) {
        return;
      }

      const signal = searchSignal.supersede();

      const load = async () => {
        await loadMetrics({ ...defaultSearchParams, ...searchRequest }, signal);
        leftPanelContext.searchMetrics(null); // Reset request to prevent repeated triggering
      };

      load();
    },
    [searchRequest, leftPanelContext, loadMetrics, searchSignal]
  );

  return (
    <div className="panel-stack">
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isLoading}>
          <SearchGroup title="Search Metrics">
            <SearchField
              label="Text Search"
              help="Only match metrics whose name contains all of the provided tokens. Search is case-insensitive."
            >
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  name="name"
                  value={searchParams.searchString ?? ''}
                  onChange={(e) => updateSearchParams({ searchString: e.target.value })}
                  placeholder='e.g. "http.client.open_connections", "jvm", &hellip;'
                />
              )}
            </SearchField>
            <SearchOption
              label="Include description"
              help="Also search the metric description for the provided search tokens."
              checked={searchParams.includeDescription ?? false}
              onChange={(checked) => updateSearchParams({ includeDescription: checked })}
            />
            <SearchOption
              label="Include attribute keys"
              help="Also search the metric, scope and resource attribute keys for the provided search tokens."
              checked={searchParams.includeAttributeKeys ?? false}
              onChange={(checked) => updateSearchParams({ includeAttributeKeys: checked })}
            />
            <SearchOption
              label="Include attribute values"
              help="Also search the metric, scope and resource attribute values for the provided search tokens."
              checked={searchParams.includeAttributeValues ?? false}
              onChange={(checked) => updateSearchParams({ includeAttributeValues: checked })}
            />

            <SearchField
              inline
              label="Datapoint Kind"
              help="Only match metrics where the datapoints are of a specific type."
            >
              {(id) => (
                <select
                  id={id}
                  className="panel-select"
                  name="pointKind"
                  value={searchParams.pointKind ?? ''}
                  onChange={(e) =>
                    updateSearchParams({
                      pointKind: e.target.value as MetricsPointKind,
                    })
                  }
                >
                  <option value="">Any</option>
                  <option disabled>────────</option>
                  <option value="sum">Sum</option>
                  <option value="gauge">Gauge</option>
                  <option value="histogram">Histogram</option>
                  <option value="exp_histogram">Exponential Histogram</option>
                </select>
              )}
            </SearchField>

            <SearchField
              inline
              label="Service"
              help="Only match metrics that are present for a specific application or service."
            >
              {(id) => (
                <select
                  id={id}
                  className="panel-select"
                  name="serviceName"
                  value={searchParams.serviceName ?? ''}
                  onChange={(e) =>
                    updateSearchParams({
                      serviceName: e.target.value != '' ? e.target.value : undefined,
                    })
                  }
                >
                  <option value="">Any</option>
                  {cities.length > 0 && (
                    <>
                      <option disabled>────────</option>
                      {cities.map((city) => (
                        <option key={city.id} value={city.name}>
                          {city.name}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              )}
            </SearchField>

            <SearchField
              label="Entity"
              help="Only match metrics that are present for a particular visualization entity. Note that entities which are known to have no associated telemetry data are hidden."
            >
              {() => (
                <EntitySelect
                  name={'telemetryKey'}
                  excludeCities
                  excludeDistricts
                  value={searchParams.telemetryKey ?? null}
                  getFormValue={(e) => e.telemetryKey}
                  onChange={(e) =>
                    updateSearchParams({
                      telemetryKey: e?.telemetryKey ?? undefined,
                    })
                  }
                />
              )}
            </SearchField>

            <SearchField
              label="Sort by"
              help="Determines the order in which matching metrics are retrieved and displayed."
            >
              {() => (
                <SearchChoice
                  name="sortBy"
                  label="Sort by"
                  value={searchParams.sortBy}
                  options={SORT_OPTIONS}
                  onChange={(sortBy) => updateSearchParams({ sortBy })}
                />
              )}
            </SearchField>

            <SearchSubmit label="Search Metrics" loading={isLoading} />
          </SearchGroup>
        </fieldset>
      </form>

      {metrics && (
        <SearchResults
          loading={isLoading}
          empty={metrics.length === 0}
          emptyText="No metrics found for the current search criteria."
        >
          <List
            rowComponent={MetricItem}
            rowCount={metrics.length}
            rowHeight={rowHeight}
            rowProps={{ metrics: metrics, onSelect: handleMetricSelect }}
            rowKey={(index, { metrics }) => `${metrics[index].pointKind}_${metrics[index].name}`}
            onRowsRendered={onRowsRendered}
            className="search-results-list"
          />
        </SearchResults>
      )}
    </div>
  );
}

const SORT_OPTIONS = [
  { value: 'nameAsc', label: 'Name (Ascending)' },
  { value: 'nameDesc', label: 'Name (Descending)' },
] as const;

function MetricItem({
  index,
  metrics,
  style,
  onSelect,
}: RowComponentProps<{
  metrics: MetricOverview[];
  onSelect(metric: MetricOverview): void;
}>) {
  const metric = metrics[index];

  const unit = metric.unit.startsWith('{') && metric.unit.endsWith('}') ? metric.unit.slice(1, -1) : metric.unit;

  const telemetryKeyToEntityId = useModelStore((state) => state.telemetryKeyToEntityId);
  const buildings = useModelStore((state) => state.buildings);
  const buildingsWithMetric = metric.entities.flatMap((k) => {
    const id = telemetryKeyToEntityId.get(k);
    const building = id !== undefined ? buildings[id] : undefined;
    return building === undefined ? [] : [building];
  });

  const handleEntitiesClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    buildingsWithMetric.forEach((b) => pingByModelId(b.id));
  };

  return (
    <div className="search-result-slot" style={style}>
      <div className="search-result search-result-card" onClick={() => onSelect(metric)}>
        <code className="search-result-title">{metric.name}</code>
        {metric.description && <p className="search-result-description">{metric.description}</p>}
        <div className="search-result-meta">
          <span className="search-result-kind">{getLabelForPointKind(metric.pointKind) ?? metric.pointKind}</span>
          {unit != '' && <span>{unit}</span>}
          <OverlayTrigger
            placement={'top'}
            trigger={['hover', 'focus']}
            overlay={<Tooltip>{metric.services.toSorted().join(', ')}</Tooltip>}
          >
            <span>{metric.services.length} Services</span>
          </OverlayTrigger>
          <OverlayTrigger
            placement={'top'}
            trigger={['hover', 'focus']}
            overlay={
              <Tooltip>
                {buildingsWithMetric
                  .map((b) => b.name)
                  .toSorted()
                  .join(', ')}
              </Tooltip>
            }
          >
            <span role="button" className="search-result-link" onClick={handleEntitiesClick}>
              {metric.entities.length} Entities
            </span>
          </OverlayTrigger>
        </div>
      </div>
    </div>
  );
}
