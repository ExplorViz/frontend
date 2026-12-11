import { SortAscIcon, SortDescIcon } from '@primer/octicons-react';
import useTraceCatalogFetch from 'explorviz-frontend/src/hooks/fetch/useTraceCatalogFetch';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { formatDuration } from 'explorviz-frontend/src/utils/datetime/format-duration';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/schemes/evolution-data';
import { TraceOverview } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { Timestamp } from 'explorviz-frontend/src/schemes/timestamp';
import React, { use, useEffect, useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { BottomBarContext } from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-context';
import TraceDetails from 'explorviz-frontend/src/components/left-panel/trace-player/trace-details';

export default function TracePlayer() {
  const [traceData, setTraceData] = useState<{
    traces: TraceOverview[];
    timestamps: Timestamp[];
  } | null>(null);

  const [selectedTrace, setSelectedTrace] = useState<TraceOverview | null>(null);

  const commitToSelectedTimestamps = useTimestampStore((state) => state.commitToSelectedTimestamps);
  const selectedRepository = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);
  const repositoryToSelectedCommits = useCommitTreeStateStore((state) => state._selectedCommits);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const selectedCommits = repositoryToSelectedCommits.get(selectedRepository);

  const selectedTimestamps = commitToSelectedTimestamps.get(selectedCommits?.[0].commitId ?? CROSS_COMMIT_IDENTIFIER);

  const bottomBarContext = use(BottomBarContext);

  const fetchTraceCatalog = useTraceCatalogFetch();

  useEffect(() => {
    if (!landscapeToken || !selectedTimestamps || selectedTimestamps.length === 0) {
      return;
    }

    const [from, to] = selectedTimestamps.reduce(
      ([min, max], ts) => [min <= ts.fromUnixNano ? min : ts.fromUnixNano, max >= ts.toUnixNano ? max : ts.toUnixNano],
      [selectedTimestamps[0]?.fromUnixNano, selectedTimestamps[0]?.toUnixNano]
    );

    const request = new AbortController();

    const fetchTraces = async () => {
      try {
        const traceOverview = await fetchTraceCatalog(
          {
            landscapeTokenId: landscapeToken.value,
            from: from,
            to: to,
          },
          request.signal
        );
        if (request.signal.aborted) {
          return;
        }
        setTraceData({ traces: traceOverview, timestamps: selectedTimestamps });
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        console.error(error);
        showErrorToastMessage('Failed to fetch traces for timestamp');
        setTraceData({ traces: [], timestamps: selectedTimestamps });
      }
      setSelectedTrace(null);
    };

    fetchTraces();

    return () => request.abort();
  }, [selectedTimestamps, landscapeToken, fetchTraceCatalog, showErrorToastMessage]);

  const handleTraceClick = (trace: TraceOverview) => {
    setSelectedTrace(trace);
  };

  const handleNoTimestampSelectedClick = () => {
    bottomBarContext.setIsExpanded(true);
    bottomBarContext.setSelectedChart('runtime-chart');
  };

  return (
    <div className="panel-stack">
      <p className="panel-hint mb-0">Follow traces for the current timestamp step-by-step.</p>

      {selectedCommits && selectedCommits.length > 1 ? (
        <TraceStatus>Multiple commits are selected, no traces available</TraceStatus>
      ) : !selectedTimestamps || selectedTimestamps.length === 0 ? (
        <TraceStatus>
          Select a{' '}
          <a href="#" onClick={handleNoTimestampSelectedClick}>
            timestamp
          </a>{' '}
          to show available traces
        </TraceStatus>
      ) : traceData === null || traceData.timestamps !== selectedTimestamps ? (
        <TraceStatus>
          <Spinner size="sm" /> Loading traces for timestamp &hellip;
        </TraceStatus>
      ) : selectedTrace ? (
        <TraceDetails traceOverview={selectedTrace} onBackClick={() => setSelectedTrace(null)} />
      ) : (
        <TraceSelection traces={traceData.traces} onTraceClick={handleTraceClick} />
      )}
    </div>
  );
}

/** The Traces group showing a message instead of the traces. */
function TraceStatus({ children }: { children: React.ReactNode }) {
  return (
    <section className="panel-group" aria-labelledby="trace-player-traces-title">
      <header className="panel-group-header">
        <h6 className="panel-group-title" id="trace-player-traces-title">
          Traces
        </h6>
      </header>
      <div className="panel-group-body">
        <div className="panel-row">
          <span className="panel-hint">{children}</span>
        </div>
      </div>
    </section>
  );
}

type TraceSorting = 'name' | 'service' | 'spancount' | 'duration';

const traceDuration = (trace: TraceOverview) => trace.endUnixNano - trace.startUnixNano;

interface TraceSelectionProps {
  traces: TraceOverview[];
  onTraceClick(trace: TraceOverview): void;
}

function TraceSelection({ traces, onTraceClick }: TraceSelectionProps) {
  const [sorting, setSorting] = useState<TraceSorting>('spancount');
  const [sortAscending, setSortAscending] = useState<boolean>(false);

  if (traces.length === 0) {
    return <TraceStatus>No traces available for current timestamp</TraceStatus>;
  }

  const sortedTraces = traces.toSorted((a, b) => {
    let res: number;
    switch (sorting) {
      case 'name':
        res = a.name.localeCompare(b.name);
        break;
      case 'service':
        res = a.entrypointService.localeCompare(b.entrypointService);
        break;
      case 'spancount':
        res = a.spanCount - b.spanCount;
        break;
      case 'duration': {
        const durationA = traceDuration(a);
        const durationB = traceDuration(b);
        res = durationA < durationB ? -1 : durationA > durationB ? 1 : 0;
      }
    }
    return sortAscending ? res : -res;
  });

  const changeSorting = (newSorting: TraceSorting) => {
    if (sorting === newSorting) {
      setSortAscending((state) => !state);
      return;
    }
    setSorting(newSorting);
    setSortAscending(true);
  };

  const sortIcon = sortAscending ? <SortAscIcon size={14} /> : <SortDescIcon size={14} />;

  const sortableHeader = (column: TraceSorting, label: string) => (
    <th
      role="button"
      tabIndex={0}
      aria-sort={sorting === column ? (sortAscending ? 'ascending' : 'descending') : undefined}
      onClick={() => changeSorting(column)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          changeSorting(column);
        }
      }}
    >
      <span className="trace-table-heading">
        {label}
        <span className={sorting === column ? undefined : 'invisible'}>{sortIcon}</span>
      </span>
    </th>
  );

  return (
    <section className="panel-group" aria-labelledby="trace-player-traces-title">
      <header className="panel-group-header">
        <h6 className="panel-group-title" id="trace-player-traces-title">
          Traces
        </h6>
        <span className="panel-badge">{traces.length}</span>
      </header>
      <div className="panel-group-body trace-table-scroll">
        <table className="trace-table">
          <thead>
            <tr>
              {sortableHeader('service', 'Service')}
              {sortableHeader('name', 'Name')}
              {sortableHeader('spancount', 'Spans')}
              {sortableHeader('duration', 'Duration')}
            </tr>
          </thead>

          <tbody>
            {sortedTraces.map((trace) => (
              <tr
                key={trace.traceId}
                role="button"
                tabIndex={0}
                onClick={() => onTraceClick(trace)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onTraceClick(trace);
                }}
              >
                <td>{trace.entrypointService}</td>
                <td>{trace.name}</td>
                <td className="numeric">{trace.spanCount}</td>
                <td className="numeric">{formatDuration(traceDuration(trace))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
