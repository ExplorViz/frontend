import { SearchIcon } from '@primer/octicons-react';
import AttributesTable from 'explorviz-frontend/src/components/ui/attributes-table';
import DualRangeSlider from 'explorviz-frontend/src/components/ui/dual-range-slider';
import EntitySelect from 'explorviz-frontend/src/components/ui/entity-select';
import {
  SearchChoice,
  SearchField,
  SearchGroup,
  SearchOption,
  SearchResults,
  SearchSubmit,
} from 'explorviz-frontend/src/components/left-panel/search/search-form';
import useLogFetch, { LogSearchParams } from 'explorviz-frontend/src/hooks/fetch/useLogFetch';
import useLogSeverityFetch from 'explorviz-frontend/src/hooks/fetch/useLogSeverityFetch';
import useLatestRequestSignal from 'explorviz-frontend/src/hooks/useLatestRequestSignal';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import {
  datetimeLocalToUnixNano,
  unixNanosecondsToDatetimeLocal,
} from 'explorviz-frontend/src/utils/datetime/datetime-local-convert';
import { Log } from 'explorviz-frontend/src/schemes/telemetry/logs';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import React, { use, useCallback, useEffect, useState } from 'react';
import { Accordion, Badge, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { List, RowComponentProps, useDynamicRowHeight } from 'react-window';
import { useInfiniteLoader } from 'react-window-infinite-loader';
import { LeftPanelContext } from 'explorviz-frontend/src/components/left-panel/left-panel-context';

function severityNumberToName(severityNumber: number) {
  const labels = ['unspecified', 'trace', 'debug', 'info', 'warn', 'error', 'fatal'];

  return labels[Math.ceil(severityNumber / 4)] ?? 'invalid';
}

function severityNameToBsColor(severityName: string): string {
  const colors: Record<string, string> = {
    unspecified: 'secondary',
    trace: 'primary',
    debug: 'success',
    info: 'info',
    warn: 'warning',
    error: 'danger',
    fatal: 'danger',
  };

  return colors[severityName] ?? 'secondary';
}

const defaultSearchParams: LogSearchParams = {
  includeAttributeValues: true,
  sortBy: 'newest',
};

const PAGINATION_SIZE = 50;

export default function LogSearch() {
  const cities = Object.values(useModelStore((state) => state.cities)).toSorted((a, b) => a.name.localeCompare(b.name));
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const leftPanelContext = use(LeftPanelContext);
  const searchRequest = leftPanelContext.searchState.logSearchRequest;

  const [logs, setLogs] = useState<Log[] | null>(null);
  const [searchParams, setSearchParams] = useState<LogSearchParams>(defaultSearchParams);
  const [lastSubmittedParams, setLastSubmittedParams] = useState<LogSearchParams | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [allItemsLoaded, setAllItemsLoaded] = useState<boolean>(false);
  const [prevSearchRequest, setPrevSearchRequest] = useState<LogSearchParams | null>(null);
  const [isSeverityAsNumber, setIsSeverityAsNumber] = useState<boolean>(true);
  const [severityTextValues, setSeverityTextValues] = useState<string[] | null>(null);

  const fetchLogs = useLogFetch();
  const searchSignal = useLatestRequestSignal();
  const fetchLogSeverities = useLogSeverityFetch();

  const updateSearchParams = (newParams: Partial<LogSearchParams>) =>
    setSearchParams((state) => ({ ...state, ...newParams }));

  const loadLogs = useCallback(
    async (params: LogSearchParams, signal?: AbortSignal) => {
      if (!landscapeToken) {
        return;
      }

      try {
        const receivedLogs = await fetchLogs(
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

        setLogs((state) => (state === null ? receivedLogs : [...state, ...receivedLogs]));

        setIsLoading(false);
        if (receivedLogs.length < PAGINATION_SIZE) {
          setAllItemsLoaded(true);
        }
      } catch (error) {
        if (signal?.aborted) {
          return;
        }
        setIsLoading(false);
        setAllItemsLoaded(true);
        showErrorToastMessage(`Failed to retrieve logs: ${error instanceof Error ? error.message : error}`);
      }
    },
    [landscapeToken, fetchLogs, showErrorToastMessage]
  );

  const onRowsRendered = useInfiniteLoader({
    rowCount: (logs?.length ?? 0) + (allItemsLoaded ? 0 : 1),
    isRowLoaded: (index) => index < (logs?.length ?? 0),
    loadMoreRows: async () => {
      if (isLoading || allItemsLoaded || !lastSubmittedParams || !logs) {
        return;
      }

      setIsLoading(true);

      const lastSeenLog = logs[logs.length - 1];
      const params = { ...lastSubmittedParams };
      params.cursor = {
        cursorId: lastSeenLog.id,
        cursorTimestamp: lastSeenLog.timeUnixNano,
        cursorSeverity: lastSeenLog.severity,
      };
      return loadLogs(params, searchSignal.current());
    },
  });

  const rowHeight = useDynamicRowHeight({
    defaultRowHeight: 50,
  });

  const handleSubmit: React.SubmitEventHandler<HTMLFormElement> = async (e) => {
    e.preventDefault();
    setLogs(null);
    setIsLoading(true);
    setAllItemsLoaded(false);
    loadLogs(searchParams, searchSignal.supersede());
    setLastSubmittedParams(searchParams);
  };

  const handleSeverityTextSelectFocus: React.FocusEventHandler = async () => {
    if (!landscapeToken || (severityTextValues !== null && severityTextValues.length > 0)) {
      return;
    }

    try {
      const receivedSeverities = await fetchLogSeverities(landscapeToken.value);
      setSeverityTextValues(receivedSeverities);
    } catch (error) {
      setSeverityTextValues([]);
      showErrorToastMessage(
        `Failed to retrieve log severity levels: ${error instanceof Error ? error.message : error}`
      );
    }
  };

  if (searchRequest !== prevSearchRequest) {
    if (searchRequest) {
      const params = { ...defaultSearchParams, ...searchRequest };
      setSearchParams(params);
      setLastSubmittedParams(params);
      setLogs(null);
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
        await loadLogs({ ...defaultSearchParams, ...searchRequest }, signal);
        leftPanelContext.searchLogs(null); // Reset request to prevent repeated triggering
      };

      load();
    },
    [searchRequest, leftPanelContext, loadLogs, searchSignal]
  );

  return (
    <div className="panel-stack">
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isLoading}>
          <SearchGroup title="Search Logs">
            <SearchField
              label="Message Body"
              help="Only match logs where the message text contains all of the provided tokens. Search is case-insensitive."
            >
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  name="messageBody"
                  value={searchParams.messageBody ?? ''}
                  onChange={(e) => updateSearchParams({ messageBody: e.target.value })}
                  placeholder='e.g. "successful", "network error", &hellip;'
                />
              )}
            </SearchField>
            <SearchOption
              label="Include attribute keys"
              help="Also search the log, scope, and resource attributes' keys for the provided search tokens. This can be useful to ensure a specific attribute is present."
              checked={searchParams.includeAttributeKeys ?? false}
              onChange={(checked) => updateSearchParams({ includeAttributeKeys: checked })}
            />
            <SearchOption
              label="Include attribute values"
              help="Also search the log, scope, and resource attributes' values for the provided search tokens."
              checked={searchParams.includeAttributeValues ?? false}
              onChange={(checked) => updateSearchParams({ includeAttributeValues: checked })}
            />

            <SearchField
              inline
              label="Service"
              help="Only match logs originating from a specific application or service."
            >
              {(id) => (
                <select
                  id={id}
                  className="panel-select"
                  name="serviceName"
                  value={searchParams.serviceName ?? ''}
                  onChange={(e) => updateSearchParams({ serviceName: e.target.value })}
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
              help="Only match logs produced by a particular visualization entity. Note that entities which are known to have no associated telemetry data are hidden."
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
              label="Severity"
              help="Only match logs with a certain severity level. The severity can be specified as either a numeric value range in accordance with the OpenTelemetry Logs data model (0-24), or as a text string from the list of available severity strings."
            >
              {(id) => (
                <>
                  <SearchChoice
                    label="Severity format"
                    value={isSeverityAsNumber ? 'number' : 'text'}
                    options={SEVERITY_FORMAT_OPTIONS}
                    onChange={(format) => {
                      if (format === 'number') {
                        setIsSeverityAsNumber(true);
                        updateSearchParams({ severityText: undefined });
                      } else {
                        setIsSeverityAsNumber(false);
                        updateSearchParams({
                          minSeverity: undefined,
                          maxSeverity: undefined,
                        });
                      }
                    }}
                  />
                  {isSeverityAsNumber ? (
                    <DualRangeSlider
                      min={0}
                      max={24}
                      lowerFormName="minSeverity"
                      upperFormName="maxSeverity"
                      value={[searchParams.minSeverity, searchParams.maxSeverity]}
                      onChange={([min, max]) => updateSearchParams({ minSeverity: min, maxSeverity: max })}
                      disabled={isLoading}
                      getTooltipText={(val) => `${val} (${severityNumberToName(val)})`}
                    />
                  ) : (
                    <select
                      id={id}
                      className="panel-select grow"
                      name="severityText"
                      onFocus={handleSeverityTextSelectFocus}
                      value={searchParams.severityText ?? ''}
                      onChange={(e) => updateSearchParams({ severityText: e.target.value })}
                    >
                      <option value="">Any</option>
                      {severityTextValues && severityTextValues.length > 0 && <option disabled>────────</option>}
                      {severityTextValues ? (
                        severityTextValues.map((severity) => <option key={severity}>{severity}</option>)
                      ) : (
                        <option disabled>Loading &hellip;</option>
                      )}
                    </select>
                  )}
                </>
              )}
            </SearchField>

            <SearchField
              label="Date start"
              help="Only match logs with a timestamp after the given point in time. Should be specified in your local timezone. Leave empty for no lower bound on the timestamp."
            >
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  type="datetime-local"
                  name="from"
                  step={1}
                  value={unixNanosecondsToDatetimeLocal(searchParams.from)}
                  onChange={(e) =>
                    updateSearchParams({
                      from: datetimeLocalToUnixNano(e.target.value),
                    })
                  }
                />
              )}
            </SearchField>

            <SearchField
              label="Date end"
              help="Only match logs with a timestamp before the given point in time. Should be specified in your local timezone. Leave empty for no upper bound on the timestamp."
            >
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  type="datetime-local"
                  name="to"
                  step={1}
                  value={unixNanosecondsToDatetimeLocal(searchParams.to)}
                  onChange={(e) =>
                    updateSearchParams({
                      to: datetimeLocalToUnixNano(e.target.value),
                    })
                  }
                />
              )}
            </SearchField>

            <SearchField label="Trace ID" help="Only match logs that are associated with a specific trace.">
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  name="traceId"
                  value={searchParams.traceId ?? ''}
                  onChange={(e) => updateSearchParams({ traceId: e.target.value })}
                  placeholder="e.g. 5b8aa5a2d2c872e8321cf37308d69df2"
                />
              )}
            </SearchField>

            <SearchField label="Span ID" help="Only match logs that are associated with a specific span.">
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  name="spanId"
                  value={searchParams.spanId ?? ''}
                  onChange={(e) => updateSearchParams({ spanId: e.target.value })}
                  placeholder="e.g. 051581bf3cb55c13"
                />
              )}
            </SearchField>

            <SearchField
              label="Sort by"
              help="Determines the order in which matching logs are retrieved and displayed."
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

            <SearchSubmit label="Search Logs" loading={isLoading} />
          </SearchGroup>
        </fieldset>
      </form>

      {logs && (
        <SearchResults
          loading={isLoading}
          empty={logs.length === 0}
          emptyText="No logs found for the current search criteria."
        >
          <Accordion alwaysOpen={true}>
            <List
              rowComponent={LogItem}
              rowCount={logs.length}
              rowHeight={rowHeight}
              rowProps={{ logs }}
              rowKey={(index, { logs }) => logs[index].id}
              onRowsRendered={onRowsRendered}
              className="search-results-list"
            />
          </Accordion>
        </SearchResults>
      )}
    </div>
  );
}

const SEVERITY_FORMAT_OPTIONS = [
  { value: 'number', label: 'Number Range' },
  { value: 'text', label: 'Text' },
] as const;

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'severity', label: 'Severity' },
] as const;

function LogItem({
  index,
  logs,
  style,
}: RowComponentProps<{
  logs: Log[];
}>) {
  const cities = useModelStore((state) => state.cities);
  const buildings = useModelStore((state) => state.buildings);
  const telemetryKeyToEntityId = useModelStore((state) => state.telemetryKeyToEntityId);
  const lookAtEntity = useCameraControlsStore((state) => state.lookAtEntity);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const leftPanelContext = use(LeftPanelContext);

  const log = logs[index];
  const severityName = severityNumberToName(log.severity);
  const entityId = telemetryKeyToEntityId.get(log.telemetryKey);
  const entity = entityId ? buildings[entityId] : undefined;

  const handleServiceNameClick = () => {
    if (!log.serviceName) {
      console.error('Service name of log is undefined in handler');
      return;
    }

    const city = Object.values(cities).find((c) => c.name === log.serviceName);
    if (!city) {
      showErrorToastMessage('The service could not be found in the current visualization');
      return;
    }

    lookAtEntity(city.id);
    pingByModelId(city.id);
  };

  const handleSearchServiceClick = () =>
    leftPanelContext.searchLogs({
      serviceName: log.serviceName,
      sortBy: 'oldest',
    });

  const handleEntityClick = () => {
    if (!entity) {
      console.error('Entity related to log is undefined in handler');
      return;
    }

    lookAtEntity(entity.id);
    pingByModelId(entity.id);
  };

  const handleSearchEntityClick = () => {
    leftPanelContext.searchLogs({
      telemetryKey: log.telemetryKey,
      sortBy: 'oldest',
    });
  };

  const handleTraceIdClick = () => {
    leftPanelContext.searchLogs({ traceId: log.traceId, sortBy: 'oldest' });
  };

  const handleSpanIdClick = () => {
    leftPanelContext.searchLogs({ spanId: log.spanId, sortBy: 'oldest' });
  };

  return (
    <div className="search-result-slot" style={style}>
      <Accordion.Item className="search-result" eventKey={log.id}>
        <Accordion.Button className="search-result-header">
          <Badge pill bg={severityNameToBsColor(severityName)} className="search-result-badge">
            <samp>{severityName.at(0)?.toUpperCase()}</samp>
          </Badge>
          <span className="search-result-summary">
            <code>{unixNanosecondsToDatetimeLocal(log.timeUnixNano)}</code> {`${log.messageBody}`}
          </span>
        </Accordion.Button>
        <Accordion.Body className="search-result-body">
          <dl className="search-details">
            <dt>Message Body</dt>
            <dd>
              <pre className="search-details-pre">
                <samp>{log.messageBody}</samp>
              </pre>
            </dd>

            <dt>Severity</dt>
            <dd>
              <Badge bg={severityNameToBsColor(severityName)}>
                {log.severity} <code className="text-light">({severityName.toUpperCase()})</code>
              </Badge>
            </dd>

            {log.severityText && (
              <>
                <dt>Severity Text</dt>
                <dd>
                  <code>{log.severityText}</code>
                </dd>
              </>
            )}

            {log.eventName && (
              <>
                <dt>Event Name</dt>
                <dd>
                  <code>{log.eventName}</code>
                </dd>
              </>
            )}

            {entity && (
              <>
                <dt>Entity</dt>
                <dd>
                  <OverlayTrigger
                    placement={'top'}
                    trigger={['hover', 'focus']}
                    overlay={<Tooltip>Highlight entity in visualization</Tooltip>}
                  >
                    <small>
                      <a href="#" onClick={handleEntityClick}>
                        {entity.fqn ?? entity.name}
                      </a>
                    </small>
                  </OverlayTrigger>

                  <OverlayTrigger
                    placement={'top'}
                    trigger={['hover', 'focus']}
                    overlay={<Tooltip>Search all logs for this entity</Tooltip>}
                  >
                    <button
                      type="button"
                      className="panel-icon-button"
                      aria-label="Search all logs for this entity"
                      onClick={handleSearchEntityClick}
                    >
                      <SearchIcon size={14} />
                    </button>
                  </OverlayTrigger>
                </dd>
              </>
            )}

            {log.serviceName && (
              <>
                <dt>Service Name</dt>
                <dd>
                  <OverlayTrigger
                    placement={'top'}
                    trigger={['hover', 'focus']}
                    overlay={<Tooltip>Highlight service in visualization</Tooltip>}
                  >
                    <small>
                      <a href="#" onClick={handleServiceNameClick}>
                        {log.serviceName}
                      </a>
                    </small>
                  </OverlayTrigger>

                  <OverlayTrigger
                    placement={'top'}
                    trigger={['hover', 'focus']}
                    overlay={<Tooltip>Search all logs for this service</Tooltip>}
                  >
                    <button
                      type="button"
                      className="panel-icon-button"
                      aria-label="Search all logs for this service"
                      onClick={handleSearchServiceClick}
                    >
                      <SearchIcon size={14} />
                    </button>
                  </OverlayTrigger>
                </dd>
              </>
            )}

            {log.traceId && (
              <>
                <dt>Trace ID</dt>
                <dd>
                  <OverlayTrigger
                    placement={'top'}
                    trigger={['hover', 'focus']}
                    overlay={<Tooltip>Search all logs for this trace</Tooltip>}
                  >
                    <small>
                      <a href="#" onClick={handleTraceIdClick}>
                        <samp>{log.traceId}</samp>
                      </a>
                    </small>
                  </OverlayTrigger>
                </dd>
              </>
            )}

            {log.spanId && (
              <>
                <dt>Span ID</dt>
                <dd>
                  <OverlayTrigger
                    placement={'top'}
                    trigger={['hover', 'focus']}
                    overlay={<Tooltip>Search all logs for this trace</Tooltip>}
                  >
                    <small>
                      <a href="#" onClick={handleSpanIdClick}>
                        <samp>{log.spanId}</samp>
                      </a>
                    </small>
                  </OverlayTrigger>
                </dd>
              </>
            )}

            <dt>Log Attributes</dt>
            <dd>
              <AttributesTable attributes={log.logAttributes} />
            </dd>

            <dt>Resource Attributes</dt>
            <dd>
              <AttributesTable attributes={log.resourceAttributes} />
            </dd>
          </dl>
        </Accordion.Body>
      </Accordion.Item>
    </div>
  );
}
