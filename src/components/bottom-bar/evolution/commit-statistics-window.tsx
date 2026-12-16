import { DownloadIcon, SyncIcon, XIcon } from '@primer/octicons-react';
import { buildCommitStatisticsPlotlyFigure } from 'explorviz-frontend/src/utils/evolution/commit-statistics-chart';
import {
  aggregateCommitStatistics,
  COMMIT_STATISTICS_VIEW_OPTIONS,
  commitsHaveAuthorData,
  CommitStatisticsView,
  filterCommitsByDateRange,
  filterCommitStatisticsByAuthors,
  getBranchesWithCommits,
  getCommitsForReposAndBranches,
} from 'explorviz-frontend/src/utils/evolution/commit-statistics';
import {
  fetchCommitTreeForRepoName,
  fetchRepositories,
} from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { CommitTree, RepoNameCommitTreeMap } from 'explorviz-frontend/src/schemes/evolution-data';
import Plotly from 'plotly.js-dist';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { closeOnEscape } from 'explorviz-frontend/src/utils/close-on-escape';
import { createPortal } from 'react-dom';
import * as THREE from 'three';

const BAR_COLOR = 'rgba(70, 130, 180, 0.85)';
const DEFAULT_WINDOW_POSITION = { left: 120, top: 80 };

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'unknown';
}

function buildCommitStatisticsImageFilename(
  repoNames: string[],
  branchNames: string[],
  statisticsView: CommitStatisticsView
): string {
  const viewLabel =
    COMMIT_STATISTICS_VIEW_OPTIONS.find((option) => option.value === statisticsView)?.label ?? statisticsView;

  const repoPart =
    repoNames.length === 0
      ? 'unknown'
      : repoNames.length === 1
        ? repoNames[0]
        : repoNames.length <= 3
          ? repoNames.join('_')
          : `${repoNames.length}-repositories`;

  const uniqueBranchNames = [...new Set(branchNames)].sort((left, right) => left.localeCompare(right));
  const branchPart =
    uniqueBranchNames.length === 0
      ? 'unknown'
      : uniqueBranchNames.length === 1
        ? uniqueBranchNames[0]
        : uniqueBranchNames.length <= 3
          ? uniqueBranchNames.join('_')
          : `${uniqueBranchNames.length}-branches`;

  return [
    'commit-statistics',
    sanitizeFilenamePart(repoPart),
    sanitizeFilenamePart(branchPart),
    sanitizeFilenamePart(viewLabel),
  ].join('-');
}

type CommitStatisticsWindowProps = {
  initialRepoName: string;
  onClose: () => void;
};

/**
 * Every commit of every branch of every repository of the landscape. The statistics load them on
 * their own, so that only their own filters decide which commits they count, never the commit
 * chart's.
 */
async function fetchCompleteCommitTrees(): Promise<RepoNameCommitTreeMap> {
  let repoNames: string[];
  try {
    repoNames = await fetchRepositories();
  } catch (error) {
    console.error('Failed to fetch the repositories for the commit statistics:', error);
    return new Map();
  }
  const trees = await Promise.all(
    repoNames.map(async (repoName): Promise<[string, CommitTree | undefined]> => {
      try {
        return [repoName, await fetchCommitTreeForRepoName(repoName, { firstParentOnly: false, sampling: 'none' })];
      } catch (error) {
        console.error(`Failed to fetch the commits of ${repoName} for the commit statistics:`, error);
        return [repoName, undefined];
      }
    })
  );
  return new Map(trees.filter((entry): entry is [string, CommitTree] => entry[1] !== undefined));
}

export default function CommitStatisticsWindow({ initialRepoName, onClose }: CommitStatisticsWindowProps) {
  const windowRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const lastPointerPosition = useRef({ x: 0, y: 0 });

  const [repoNameCommitTreeMap, setRepoNameCommitTreeMap] = useState<RepoNameCommitTreeMap>(() => new Map());
  const [isLoading, setIsLoading] = useState(true);
  // Counts the reloads requested with the window's reload button
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    void fetchCompleteCommitTrees().then((trees) => {
      if (isCurrent) {
        setRepoNameCommitTreeMap(trees);
        setIsLoading(false);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [reloadCount]);

  // Branches are included unless deselected, so that branches of refreshed data are included, too
  const [excludedBranchNamesByRepo, setExcludedBranchNamesByRepo] = useState<Map<string, Set<string>>>(() => new Map());

  const repositoryNames = useMemo(
    () => [...repoNameCommitTreeMap.keys()].sort((left, right) => left.localeCompare(right)),
    [repoNameCommitTreeMap]
  );

  const [selectedRepoNames, setSelectedRepoNames] = useState<Set<string>>(() => {
    const initialSelection = repositoryNames.includes(initialRepoName) ? initialRepoName : (repositoryNames[0] ?? '');
    return initialSelection ? new Set([initialSelection]) : new Set();
  });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statisticsView, setStatisticsView] = useState<CommitStatisticsView>('timeOfDay');
  const [colorByAuthor, setColorByAuthor] = useState(false);
  const [selectedAuthorKeys, setSelectedAuthorKeys] = useState<Set<string>>(() => new Set());
  const [isDownloadingImage, setIsDownloadingImage] = useState(false);

  const selectedRepoNamesList = useMemo(() => {
    const selected = repositoryNames.filter((repoName) => selectedRepoNames.has(repoName));

    if (selected.length > 0) {
      return selected;
    }

    if (repositoryNames.length === 0) {
      return [];
    }

    const fallback = repositoryNames.includes(initialRepoName) ? initialRepoName : repositoryNames[0];
    return [fallback];
  }, [repositoryNames, selectedRepoNames, initialRepoName]);

  const selectedRepoNamesSet = useMemo(() => new Set(selectedRepoNamesList), [selectedRepoNamesList]);

  const reposWithBranches = useMemo(
    () =>
      selectedRepoNamesList
        .map((repoName) => ({
          repoName,
          branches: getBranchesWithCommits(repoNameCommitTreeMap.get(repoName)),
        }))
        .filter(({ branches }) => branches.length > 0),
    [selectedRepoNamesList, repoNameCommitTreeMap]
  );

  const isBranchIncluded = (repoName: string, branchName: string) =>
    !excludedBranchNamesByRepo.get(repoName)?.has(branchName);

  const includedBranches = useMemo(
    () =>
      reposWithBranches.flatMap(({ repoName, branches }) =>
        branches
          .filter((branch) => !excludedBranchNamesByRepo.get(repoName)?.has(branch.name))
          .map((branch) => branch.name)
      ),
    [reposWithBranches, excludedBranchNamesByRepo]
  );
  const branchCount = reposWithBranches.reduce((count, { branches }) => count + branches.length, 0);

  const toggleBranch = (repoName: string, branchName: string) => {
    setExcludedBranchNamesByRepo((current) => {
      const next = new Map(current);
      const excluded = new Set(next.get(repoName));
      if (excluded.has(branchName)) {
        excluded.delete(branchName);
      } else {
        excluded.add(branchName);
      }
      next.set(repoName, excluded);
      return next;
    });
  };

  const setAllBranchesIncluded = (included: boolean) => {
    setExcludedBranchNamesByRepo(
      included
        ? new Map()
        : new Map(
            reposWithBranches.map(({ repoName, branches }) => [
              repoName,
              new Set(branches.map((branch) => branch.name)),
            ])
          )
    );
  };

  const filteredCommits = useMemo(() => {
    const branchCommits = getCommitsForReposAndBranches(
      repoNameCommitTreeMap,
      selectedRepoNamesList,
      excludedBranchNamesByRepo
    );
    return filterCommitsByDateRange(branchCommits, dateFrom, dateTo);
  }, [repoNameCommitTreeMap, selectedRepoNamesList, excludedBranchNamesByRepo, dateFrom, dateTo]);

  const toggleRepository = (repoName: string) => {
    const nextSelection = new Set(selectedRepoNamesList);

    if (nextSelection.has(repoName)) {
      if (nextSelection.size === 1) {
        return;
      }
      nextSelection.delete(repoName);
    } else {
      nextSelection.add(repoName);
    }

    setSelectedRepoNames(nextSelection);
  };

  const selectAllRepositories = () => {
    setSelectedRepoNames(new Set(repositoryNames));
  };

  const selectOnlyInitialRepository = () => {
    const fallback = repositoryNames.includes(initialRepoName) ? initialRepoName : (repositoryNames[0] ?? '');
    setSelectedRepoNames(fallback ? new Set([fallback]) : new Set());
  };

  const chartData = useMemo(
    () =>
      aggregateCommitStatistics(filteredCommits, statisticsView, {
        dateFrom: statisticsView === 'day' ? dateFrom : undefined,
        dateTo: statisticsView === 'day' ? dateTo : undefined,
      }),
    [filteredCommits, statisticsView, dateFrom, dateTo]
  );

  const hasAuthorData = useMemo(() => commitsHaveAuthorData(filteredCommits), [filteredCommits]);

  const authorSeriesKey = useMemo(
    () => chartData.authorSeries?.map((series) => series.authorKey).join('|') ?? '',
    [chartData.authorSeries]
  );

  useEffect(() => {
    setSelectedAuthorKeys(new Set(chartData.authorSeries?.map((series) => series.authorKey) ?? []));
  }, [authorSeriesKey]);

  const displayChartData = useMemo(() => {
    if (!colorByAuthor) {
      return chartData;
    }

    return filterCommitStatisticsByAuthors(chartData, selectedAuthorKeys);
  }, [chartData, colorByAuthor, selectedAuthorKeys]);

  const toggleAuthor = (authorKey: string) => {
    setSelectedAuthorKeys((currentKeys) => {
      const nextKeys = new Set(currentKeys);
      if (nextKeys.has(authorKey)) {
        nextKeys.delete(authorKey);
      } else {
        nextKeys.add(authorKey);
      }
      return nextKeys;
    });
  };

  const selectAllAuthors = () => {
    setSelectedAuthorKeys(new Set(chartData.authorSeries?.map((series) => series.authorKey) ?? []));
  };

  const deselectAllAuthors = () => {
    setSelectedAuthorKeys(new Set());
  };

  useLayoutEffect(() => {
    const windowElement = windowRef.current;
    if (!windowElement) {
      return;
    }

    windowElement.style.left = `${DEFAULT_WINDOW_POSITION.left}px`;
    windowElement.style.top = `${DEFAULT_WINDOW_POSITION.top}px`;
  }, []);

  useEffect(() => {
    const chartElement = chartRef.current;
    if (!chartElement) {
      return;
    }

    const renderChart = () => {
      const { data, layout, config } = buildCommitStatisticsPlotlyFigure(
        displayChartData,
        chartElement.offsetWidth,
        chartElement.offsetHeight,
        BAR_COLOR,
        colorByAuthor
      );

      Plotly.react(chartElement, data, layout, config);
    };

    renderChart();

    const resizeObserver = new ResizeObserver(renderChart);
    resizeObserver.observe(chartElement);

    return () => {
      resizeObserver.disconnect();
    };
  }, [displayChartData, colorByAuthor]);

  useEffect(() => {
    const chartElement = chartRef.current;
    return () => {
      if (chartElement) {
        Plotly.purge(chartElement);
      }
    };
  }, []);

  const dragMove = (event: PointerEvent) => {
    event.preventDefault();
    const windowElement = windowRef.current;
    if (!windowElement) {
      return;
    }

    const diffX = lastPointerPosition.current.x - event.clientX;
    const diffY = lastPointerPosition.current.y - event.clientY;
    lastPointerPosition.current = { x: event.clientX, y: event.clientY };

    const nextLeft = THREE.MathUtils.clamp(
      windowElement.offsetLeft - diffX,
      0,
      window.innerWidth - windowElement.offsetWidth
    );
    const nextTop = THREE.MathUtils.clamp(
      windowElement.offsetTop - diffY,
      0,
      window.innerHeight - windowElement.offsetHeight
    );

    windowElement.style.left = `${nextLeft}px`;
    windowElement.style.top = `${nextTop}px`;
  };

  const dragEnd = () => {
    document.onpointerup = null;
    document.onpointermove = null;
  };

  const dragStart = (event: React.PointerEvent) => {
    if ((event.target as HTMLElement).closest('button')) {
      return;
    }

    lastPointerPosition.current = { x: event.clientX, y: event.clientY };
    document.onpointerup = dragEnd;
    document.onpointermove = dragMove;
  };

  const downloadChartImage = async () => {
    const chartElement = chartRef.current;
    if (!chartElement || filteredCommits.length === 0 || isDownloadingImage) {
      return;
    }

    setIsDownloadingImage(true);

    try {
      await Plotly.downloadImage(chartElement, {
        format: 'png',
        filename: buildCommitStatisticsImageFilename(selectedRepoNamesList, includedBranches, statisticsView),
        width: Math.max(chartElement.offsetWidth, 800),
        height: Math.max(chartElement.offsetHeight, 320),
      });
    } catch (error) {
      console.error('Failed to download commit statistics chart:', error);
    } finally {
      setIsDownloadingImage(false);
    }
  };

  return createPortal(
    <div
      ref={windowRef}
      className="commit-statistics-window"
      role="dialog"
      aria-labelledby="commit-statistics-window-title"
      aria-modal="false"
      // Focusable without being in the tab order, so a click on its plain text or background
      // also focuses it and Escape there closes it, like its close button
      tabIndex={-1}
      onKeyDown={closeOnEscape(onClose)}
    >
      <div className="commit-statistics-window-header" onPointerDown={dragStart}>
        <h2 id="commit-statistics-window-title" className="commit-statistics-window-title">
          Commit Statistics
        </h2>
        <div className="commit-statistics-window-header-actions">
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="commit-statistics-window-close"
            onClick={() => setReloadCount((count) => count + 1)}
            disabled={isLoading}
            title="Reload the commits of all repositories"
            aria-label="Reload commits"
          >
            <SyncIcon className={`align-middle${isLoading ? ' spinning' : ''}`} />
          </Button>
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="commit-statistics-window-close"
            onClick={onClose}
            title="Close statistics window"
            aria-label="Close statistics window"
          >
            <XIcon className="align-middle" />
          </Button>
        </div>
      </div>

      <div className="commit-statistics-window-controls">
        <div className="commit-statistics-window-repo-panel commit-statistics-window-control--full">
          <div className="commit-statistics-window-repo-toolbar">
            <span className="commit-statistics-window-control-label">Repositories</span>
            <div className="commit-statistics-window-repo-actions">
              <Button
                type="button"
                size="sm"
                variant="outline-secondary"
                onClick={selectAllRepositories}
                disabled={selectedRepoNamesSet.size === repositoryNames.length}
              >
                Select All
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline-secondary"
                onClick={selectOnlyInitialRepository}
                disabled={
                  selectedRepoNamesSet.size === 1 &&
                  selectedRepoNamesSet.has(
                    repositoryNames.includes(initialRepoName) ? initialRepoName : (repositoryNames[0] ?? '')
                  )
                }
              >
                Reset
              </Button>
            </div>
          </div>
          <div className="commit-statistics-window-repo-list" role="group" aria-label="Select repositories">
            {repositoryNames.map((repoName) => (
              <Form.Check
                key={repoName}
                type="checkbox"
                id={`commit-statistics-repo-${repoName}`}
                checked={selectedRepoNamesSet.has(repoName)}
                disabled={selectedRepoNamesSet.has(repoName) && selectedRepoNamesSet.size === 1}
                onChange={() => toggleRepository(repoName)}
                label={repoName}
              />
            ))}
          </div>
        </div>

        {reposWithBranches.length > 0 && (
          <div className="commit-statistics-window-repo-panel commit-statistics-window-control--full">
            <div className="commit-statistics-window-repo-toolbar">
              <span className="commit-statistics-window-control-label">Branches</span>
              <div className="commit-statistics-window-repo-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={() => setAllBranchesIncluded(true)}
                  disabled={includedBranches.length === branchCount}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={() => setAllBranchesIncluded(false)}
                  disabled={includedBranches.length === 0}
                >
                  Deselect All
                </Button>
              </div>
            </div>
            <div className="commit-statistics-window-branch-list" role="group" aria-label="Select branches">
              {reposWithBranches.map(({ repoName, branches }) => (
                <div key={repoName} className="commit-statistics-window-branch-group">
                  {selectedRepoNamesList.length > 1 && (
                    <span className="commit-statistics-window-branch-repo">{repoName}</span>
                  )}
                  {branches.map((branch) => (
                    <Form.Check
                      key={branch.name}
                      type="checkbox"
                      id={`commit-statistics-branch-${repoName}-${branch.name}`}
                      checked={isBranchIncluded(repoName, branch.name)}
                      onChange={() => toggleBranch(repoName, branch.name)}
                      label={`${branch.name} (${branch.commits.length.toLocaleString('en-US')})`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <label className="commit-statistics-window-control">
          <span className="commit-statistics-window-control-label">From</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => setDateFrom(event.target.value)}
            aria-label="Filter commits from date"
            className="commit-statistics-window-control-input"
          />
        </label>

        <label className="commit-statistics-window-control">
          <span className="commit-statistics-window-control-label">To</span>
          <input
            type="date"
            value={dateTo}
            onChange={(event) => setDateTo(event.target.value)}
            aria-label="Filter commits to date"
            className="commit-statistics-window-control-input"
          />
        </label>

        <label className="commit-statistics-window-control commit-statistics-window-control--full">
          <span className="commit-statistics-window-control-label">Chart</span>
          <select
            value={statisticsView}
            onChange={(event) => setStatisticsView(event.target.value as CommitStatisticsView)}
            aria-label="Select statistics chart"
            className="commit-statistics-window-control-input"
          >
            {COMMIT_STATISTICS_VIEW_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="commit-statistics-window-control commit-statistics-window-control--full commit-statistics-window-control--checkbox">
          <span className="commit-statistics-window-control-label">Authors</span>
          <span className="commit-statistics-window-checkbox">
            <input
              type="checkbox"
              checked={colorByAuthor}
              onChange={(event) => setColorByAuthor(event.target.checked)}
              aria-label="Color bars by commit author"
            />
            <span>
              Color bars by author
              {!hasAuthorData ? ' (author data unavailable)' : ''}
            </span>
          </span>
        </label>

        {colorByAuthor && hasAuthorData && chartData.authorSeries && (
          <div className="commit-statistics-window-author-panel commit-statistics-window-control--full">
            <div className="commit-statistics-window-author-toolbar">
              <span className="commit-statistics-window-control-label">Filter</span>
              <div className="commit-statistics-window-author-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={selectAllAuthors}
                  disabled={selectedAuthorKeys.size === chartData.authorSeries.length}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={deselectAllAuthors}
                  disabled={selectedAuthorKeys.size === 0}
                >
                  Deselect All
                </Button>
              </div>
            </div>
            <div className="commit-statistics-window-author-list">
              {chartData.authorSeries.map((series) => {
                const totalCommits = series.values.reduce((sum, value) => sum + value, 0);

                return (
                  <Form.Check
                    key={series.authorKey}
                    type="checkbox"
                    id={`commit-statistics-author-${series.authorKey}`}
                    checked={selectedAuthorKeys.has(series.authorKey)}
                    onChange={() => toggleAuthor(series.authorKey)}
                    label={
                      <span className="commit-statistics-window-author-row">
                        <span
                          className="commit-statistics-window-author-swatch"
                          style={{ backgroundColor: series.color }}
                          aria-hidden="true"
                        />
                        <span className="commit-statistics-window-author-name">{series.label}</span>
                        <span className="commit-statistics-window-author-count">
                          {totalCommits.toLocaleString('en-US')}
                        </span>
                      </span>
                    }
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="commit-statistics-window-summary">
        <span>
          {selectedRepoNamesList.length === 0
            ? 'Select at least one repository.'
            : isLoading
              ? 'Loading commits...'
              : includedBranches.length === 0
                ? 'Select at least one branch.'
                : filteredCommits.length === 0
                  ? 'No commits with dates match the current filters.'
                  : [
                      `${filteredCommits.length.toLocaleString('en-US')} commits in selection`,
                      `${selectedRepoNamesList.length.toLocaleString('en-US')} of ${repositoryNames.length.toLocaleString('en-US')} repositories`,
                      `${includedBranches.length.toLocaleString('en-US')} of ${branchCount.toLocaleString('en-US')} branches`,
                      colorByAuthor && hasAuthorData && chartData.authorSeries
                        ? `${selectedAuthorKeys.size.toLocaleString('en-US')} of ${chartData.authorSeries.length.toLocaleString('en-US')} authors selected`
                        : hasAuthorData && chartData.authorSeries
                          ? `${chartData.authorSeries.length.toLocaleString('en-US')} authors`
                          : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
        </span>
        <Button
          type="button"
          variant="outline-secondary"
          size="sm"
          className="commit-statistics-window-download"
          onClick={() => void downloadChartImage()}
          disabled={filteredCommits.length === 0 || isDownloadingImage}
          title="Download chart as PNG image"
        >
          <DownloadIcon className="align-middle me-1" size={14} />
          Download
        </Button>
      </div>

      <div ref={chartRef} className="commit-statistics-window-chart" />
    </div>,
    document.body
  );
}
