import { SortAscIcon, SortDescIcon } from '@primer/octicons-react';
import useTraceCatalogFetch from 'explorviz-frontend/src/hooks/fetch/useTraceCatalogFetch';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { formatDuration } from 'explorviz-frontend/src/utils/datetime/format-duration';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import { TraceOverview } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/traces';
import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import { use, useEffect, useState } from 'react';
import { Spinner, Table } from 'react-bootstrap';
import { BottomBarContext } from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/bottom-bar-context';
import TraceDetails from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/trace-player/trace-details';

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
    <>
      <p className="text-center text-muted">Follow traces for the current timestamp step-by-step.</p>

      {selectedCommits && selectedCommits.length > 1 ? (
        <>Multiple commits are selected, no traces available</>
      ) : !selectedTimestamps || selectedTimestamps.length === 0 ? (
        <span>
          Select a{' '}
          <a href="#" onClick={handleNoTimestampSelectedClick}>
            timestamp
          </a>{' '}
          to show available traces
        </span>
      ) : traceData === null || traceData.timestamps !== selectedTimestamps ? (
        <div className="inline">
          <Spinner size="sm" /> Loading traces for timestamp &hellip;
        </div>
      ) : selectedTrace ? (
        <TraceDetails traceOverview={selectedTrace} onBackClick={() => setSelectedTrace(null)} />
      ) : (
        <TraceSelection traces={traceData.traces} onTraceClick={handleTraceClick} />
      )}
    </>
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
    return <span>No traces available for current timestamp</span>;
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

  const sortIcon = sortAscending ? <SortAscIcon /> : <SortDescIcon />;

  return (
    <div className="overflow-x-auto">
      <Table>
        <thead>
          <tr>
            <th role="button" onClick={() => changeSorting('service')} className="clickable user-select-none">
              Service
              <div className={`inline ms-2 ${sorting === 'service' ? '' : 'invisible'}`}>{sortIcon}</div>
            </th>
            <th role="button" onClick={() => changeSorting('name')} className="clickable user-select-none">
              Name
              <div className={`inline ms-2 ${sorting === 'name' ? '' : 'invisible'}`}>{sortIcon}</div>
            </th>
            <th role="button" onClick={() => changeSorting('spancount')} className="clickable user-select-none">
              Spans
              <div className={`inline ms-2 ${sorting === 'spancount' ? '' : 'invisible'}`}>{sortIcon}</div>
            </th>
            <th role="button" onClick={() => changeSorting('duration')} className="clickable user-select-none">
              Duration
              <div className={`inline ms-2 ${sorting === 'duration' ? '' : 'invisible'}`}>{sortIcon}</div>
            </th>
          </tr>
        </thead>

        <tbody>
          {sortedTraces.map((trace) => (
            <tr
              key={trace.traceId}
              role="button"
              onClick={() => onTraceClick(trace)}
              className="clickable user-select-none"
            >
              <td>{trace.entrypointService}</td>
              <td>{trace.name}</td>
              <td>{trace.spanCount}</td>
              <td className="text-nowrap">{formatDuration(traceDuration(trace))}</td>
            </tr>
          ))}
        </tbody>
      </Table>

      <style>
        {`
          .clickable {
            cursor: pointer;
          }

          .clickable:hover {
            background: var(--bs-gray-100);
          }

          .clickable:active {
            background: var(--bs-gray-200);
          }

          .clickable td {
            background: none;
          }
        `}
      </style>
    </div>
  );
}
