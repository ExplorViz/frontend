import SpanKindBadge from 'explorviz-frontend/src/components/ui/badges/span-kind-badge';
import EntitySelect from 'explorviz-frontend/src/components/ui/entity-select';
import {
  SearchChoice,
  SearchField,
  SearchGroup,
  SearchOption,
  SearchResults,
  SearchSubmit,
} from 'explorviz-frontend/src/components/left-panel/search/search-form';
import SpanDetailsCard from 'explorviz-frontend/src/components/canvas/popups/span-details-card';
import useSpanFetch, { SpanSearchParams } from 'explorviz-frontend/src/hooks/fetch/useSpanFetch';
import useLatestRequestSignal from 'explorviz-frontend/src/hooks/useLatestRequestSignal';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import {
  datetimeLocalToUnixNano,
  unixNanosecondsToDatetimeLocal,
} from 'explorviz-frontend/src/utils/datetime/datetime-local-convert';
import { Span } from 'explorviz-frontend/src/schemes/telemetry/traces';
import React, { use, useCallback, useEffect, useState } from 'react';
import { Accordion } from 'react-bootstrap';
import { List, RowComponentProps, useDynamicRowHeight } from 'react-window';
import { useInfiniteLoader } from 'react-window-infinite-loader';
import { LeftPanelContext } from 'explorviz-frontend/src/components/left-panel/left-panel-context';

const defaultSearchParams: SpanSearchParams = {
  includeAttributeValues: true,
  sortBy: 'newest',
};

const PAGINATION_SIZE = 50;

export default function SpanSearch() {
  const cities = Object.values(useModelStore((state) => state.cities)).toSorted((a, b) => a.name.localeCompare(b.name));
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const leftPanelContext = use(LeftPanelContext);
  const searchRequest = leftPanelContext.searchState.spanSearchRequest;

  const [spans, setSpans] = useState<Span[] | null>(null);
  const [searchParams, setSearchParams] = useState<SpanSearchParams>(defaultSearchParams);
  const [lastSubmittedParams, setLastSubmittedParams] = useState<SpanSearchParams | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [allItemsLoaded, setAllItemsLoaded] = useState<boolean>(false);
  const [prevSearchRequest, setPrevSearchRequest] = useState<SpanSearchParams | null>(null);

  const fetchSpans = useSpanFetch();
  const searchSignal = useLatestRequestSignal();

  const updateSearchParams = (newParams: Partial<SpanSearchParams>) =>
    setSearchParams((state) => ({ ...state, ...newParams }));

  const loadSpans = useCallback(
    async (params: SpanSearchParams, signal?: AbortSignal) => {
      if (!landscapeToken) {
        return;
      }
      try {
        const receivedSpans = await fetchSpans(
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

        setSpans((state) => (state === null ? receivedSpans : [...state, ...receivedSpans]));
        setIsLoading(false);
        if (receivedSpans.length < PAGINATION_SIZE) {
          setAllItemsLoaded(true);
        }
      } catch (error) {
        if (signal?.aborted) {
          return;
        }
        setIsLoading(false);
        setAllItemsLoaded(true);
        showErrorToastMessage(`Failed to retrieve spans: ${error instanceof Error ? error.message : error}`);
      }
    },
    [landscapeToken, fetchSpans, showErrorToastMessage]
  );

  const onRowsRendered = useInfiniteLoader({
    rowCount: (spans?.length ?? 0) + (allItemsLoaded ? 0 : 1),
    isRowLoaded: (index) => index < (spans?.length ?? 0),
    loadMoreRows: async () => {
      if (isLoading || allItemsLoaded || !lastSubmittedParams || !spans) {
        return;
      }

      setIsLoading(true);

      const lastSeenSpan = spans[spans.length - 1];
      const params = { ...lastSubmittedParams };
      params.cursor = {
        cursorId: lastSeenSpan.spanId,
        cursorTimestamp: lastSeenSpan.startUnixNano,
        cursorDuration: lastSeenSpan.endUnixNano - lastSeenSpan.startUnixNano,
      };
      return loadSpans(params, searchSignal.current());
    },
  });

  const rowHeight = useDynamicRowHeight({
    defaultRowHeight: 50,
  });

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault();
    setSpans(null);
    setIsLoading(true);
    setAllItemsLoaded(false);
    loadSpans(searchParams, searchSignal.supersede());
    setLastSubmittedParams(searchParams);
  };

  if (searchRequest !== prevSearchRequest) {
    if (searchRequest) {
      const params = { ...defaultSearchParams, ...searchRequest };
      setSearchParams(params);
      setLastSubmittedParams(params);
      setSpans(null);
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
        await loadSpans({ ...defaultSearchParams, ...searchRequest }, signal);
        leftPanelContext.searchSpans(null); // Reset request to prevent repeated triggering
      };

      load();
    },
    [searchRequest, leftPanelContext, loadSpans, searchSignal]
  );

  return (
    <div className="panel-stack">
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isLoading}>
          <SearchGroup title="Search Spans">
            <SearchField
              label="Text Search"
              help="Only match spans whose name contains all of the provided tokens. Search is case-insensitive."
            >
              {(id) => (
                <input
                  id={id}
                  className="panel-input"
                  name="name"
                  value={searchParams.searchString ?? ''}
                  onChange={(e) => updateSearchParams({ searchString: e.target.value })}
                  placeholder='e.g. "GET", "resolveBoolean", &hellip;'
                />
              )}
            </SearchField>
            <SearchOption
              label="Include attribute keys"
              help="Also search the span and resource attributes' keys for the provided search tokens. This can be useful to ensure a specific attribute is present."
              checked={searchParams.includeAttributeKeys ?? false}
              onChange={(checked) => updateSearchParams({ includeAttributeKeys: checked })}
            />
            <SearchOption
              label="Include attribute values"
              help="Also search the span and resource attributes' values for the provided search tokens."
              checked={searchParams.includeAttributeValues ?? false}
              onChange={(checked) => updateSearchParams({ includeAttributeValues: checked })}
            />

            <SearchField
              inline
              label="Span Kind"
              help="Only match spans of a certain kind. The kind describes the role of a span in a request, such as whether it represents an incoming request or an outgoing call being made."
            >
              {(id) => (
                <select
                  id={id}
                  className="panel-select"
                  name="kind"
                  value={searchParams.kind ?? ''}
                  onChange={(e) => updateSearchParams({ kind: e.target.value })}
                >
                  <option value="">Any</option>
                  <option disabled>────────</option>
                  <option>Client</option>
                  <option>Server</option>
                  <option>Internal</option>
                  <option>Producer</option>
                  <option>Consumer</option>
                </select>
              )}
            </SearchField>

            <SearchField label="Trace ID" help="Only match spans that belong to a specific trace.">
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

            <SearchField inline label="Service" help="Only match spans belonging to a specific application or service.">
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
              help="Only match spans belonging to a particular visualization entity. Note that entities which are known to have no associated telemetry data are hidden."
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
              label="Date start"
              help="Only match spans starting at or after the given point in time. Should be specified in your local timezone. Leave empty for no lower bound on the starting timestamp."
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
              help="Only match spans starting before the given point in time. Should be specified in your local timezone. Leave empty for no upper bound on the starting timestamp."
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

            <SearchField
              label="Sort by"
              help="Determines the order in which matching spans are retrieved and displayed."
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

            <SearchSubmit label="Search Spans" loading={isLoading} />
          </SearchGroup>
        </fieldset>
      </form>

      {spans && (
        <SearchResults
          loading={isLoading}
          empty={spans.length === 0}
          emptyText="No spans found for the current search criteria."
        >
          <Accordion alwaysOpen={true}>
            <List
              rowComponent={SpanItem}
              rowCount={spans.length}
              rowHeight={rowHeight}
              rowProps={{ spans: spans }}
              rowKey={(index, { spans }) => spans[index].spanId}
              onRowsRendered={onRowsRendered}
              className="search-results-list"
            />
          </Accordion>
        </SearchResults>
      )}
    </div>
  );
}

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'duration', label: 'Duration' },
] as const;

function SpanItem({
  index,
  spans,
  style,
}: RowComponentProps<{
  spans: Span[];
}>) {
  const span = spans[index];

  return (
    <div className="search-result-slot" style={style}>
      <Accordion.Item className="search-result" eventKey={span.spanId}>
        <Accordion.Button className="search-result-header">
          <SpanKindBadge kind={span.kind} className="search-result-badge" />
          <span className="search-result-summary">
            <code>{`${unixNanosecondsToDatetimeLocal(span.startUnixNano)}`}</code> {`${span.name}`}
          </span>
        </Accordion.Button>
        <Accordion.Body className="search-result-body">
          <SpanDetailsCard span={span} />
        </Accordion.Body>
      </Accordion.Item>
    </div>
  );
}
