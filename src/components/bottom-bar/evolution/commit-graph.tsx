import {
  ADD_TO_SELECTION_KEY_LABEL,
  isAddToSelectionClick,
  selectionAfterCommitClick,
} from 'explorviz-frontend/src/components/bottom-bar/evolution/commit-click-selection';
import CommitStatisticsWindow from 'explorviz-frontend/src/components/bottom-bar/evolution/commit-statistics-window';
import {
  buildCommitMenuActions,
  shortCommitHash,
} from 'explorviz-frontend/src/components/bottom-bar/evolution/commit-menu-actions';
import StarPointMenu, {
  StarPointMenuTarget,
} from 'explorviz-frontend/src/components/bottom-bar/starred/star-point-menu';
import {
  findCommitStar,
  getCurrentLandscapeStars,
  getCurrentLandscapeTokenValue,
  useLandscapeStars,
  useStarredPointsStore,
} from 'explorviz-frontend/src/stores/evolution/starred-points';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useEvolutionDataRepositoryStore } from 'explorviz-frontend/src/stores/repos/evolution-data-repository';
import { CommitTree } from 'explorviz-frontend/src/schemes/evolution-data';
import {
  commitMatchesSearch,
  formatCommitDate,
  getCommitAuthorLabel,
  getCommitSubject,
} from 'explorviz-frontend/src/utils/evolution/commits';
import {
  CommitGraphEdge,
  CommitGraphNode,
  layoutCommitGraph,
} from 'explorviz-frontend/src/utils/evolution/commit-graph';
import { fetchCommitTreeForRepoName } from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Button, Form, Spinner } from 'react-bootstrap';

const ROW_HEIGHT = 28;
const LANE_WIDTH = 16;
const GRAPH_PADDING = 10;
const NODE_RADIUS = 4.5;
const SELECTED_NODE_RADIUS = 6.5;
// Mid-tone colors that stay legible on light and dark surfaces
const BRANCH_COLORS = [
  '#4682b4',
  '#e07b39',
  '#3a9d5d',
  '#c2477a',
  '#8a63d2',
  '#b8962e',
  '#2a9fb0',
  '#d1503f',
  '#6f8f2f',
  '#9c6b4e',
];

const laneX = (lane: number) => GRAPH_PADDING + lane * LANE_WIDTH + LANE_WIDTH / 2;
const rowY = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

/** Bends smoothly from one point down into another within one row. */
function bend(fromX: number, fromY: number, toX: number, toY: number): string {
  const middleY = (fromY + toY) / 2;
  return `C ${fromX} ${middleY} ${toX} ${middleY} ${toX} ${toY}`;
}

function edgePath(edge: CommitGraphEdge): string {
  const fromX = laneX(edge.fromLane);
  const fromY = rowY(edge.fromRow);
  const laneLineX = laneX(edge.lane);
  const toX = laneX(edge.toLane);
  const toY = rowY(edge.toRow);

  if (edge.toRow - edge.fromRow <= 1) {
    return `M ${fromX} ${fromY} ${bend(fromX, fromY, toX, toY)}`;
  }

  // Into the line's lane right below the child, down the lane and into the parent at its row
  const laneStartY = rowY(edge.fromRow + 1);
  const laneEndY = rowY(edge.toRow - 1);
  return [
    `M ${fromX} ${fromY}`,
    bend(fromX, fromY, laneLineX, laneStartY),
    `L ${laneLineX} ${laneEndY}`,
    bend(laneLineX, laneEndY, toX, toY),
  ].join(' ');
}

type CommitMenuState = StarPointMenuTarget & { node: CommitGraphNode };

/**
 * All commits of all branches of the selected repository as one graph, newest first, like GitLab's
 * repository graph. Clicking a commit selects it for the visualization like in the commit chart.
 */
export default function CommitGraph() {
  const selectedRepoName = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);
  const selectedCommits = useCommitTreeStateStore((state) => state._selectedCommits);
  const setSelectedCommits = useCommitTreeStateStore((state) => state.setSelectedCommits);
  const storedRepoNameCommitTreeMap = useEvolutionDataRepositoryStore((state) => state._repoNameCommitTreeMap);
  const triggerRenderingForSelectedCommits = useRenderingServiceStore(
    (state) => state.triggerRenderingForSelectedCommits
  );

  const [tree, setTree] = useState<CommitTree | undefined>();
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showStatisticsWindow, setShowStatisticsWindow] = useState(false);
  const [commitMenu, setCommitMenu] = useState<CommitMenuState | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const landscapeStars = useLandscapeStars();

  // The commit chart's tree may be sampled or reduced to first parents, so the graph fetches every
  // commit with its parents itself. It does so again whenever the chart's data is refreshed.
  useEffect(() => {
    if (!selectedRepoName) {
      setTree(undefined);
      return;
    }
    let isCurrent = true;
    setIsLoading(true);
    setLoadError(null);
    fetchCommitTreeForRepoName(selectedRepoName, { firstParentOnly: false, sampling: 'none' })
      .then((fetchedTree) => {
        if (isCurrent) {
          setTree(fetchedTree);
        }
      })
      .catch((error) => {
        if (isCurrent) {
          setTree(undefined);
          setLoadError(`Could not load the commits of ${selectedRepoName}: ${error}`);
        }
      })
      .finally(() => {
        if (isCurrent) {
          setIsLoading(false);
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [selectedRepoName, storedRepoNameCommitTreeMap]);

  const graph = useMemo(() => layoutCommitGraph(tree), [tree]);

  const isSearching = searchQuery.trim() !== '';
  // Matching commits keep their lane but move up into consecutive rows
  const visibleNodes = useMemo(
    () => (isSearching ? graph.nodes.filter((node) => commitMatchesSearch(node.commit, searchQuery)) : graph.nodes),
    [graph, isSearching, searchQuery]
  );

  const branchColors = useMemo(() => {
    const colors = new Map<string, string>();
    tree?.branches.forEach((branch, index) => colors.set(branch.name, BRANCH_COLORS[index % BRANCH_COLORS.length]));
    return colors;
  }, [tree]);
  const colorOf = (branchName: string) => branchColors.get(branchName) ?? BRANCH_COLORS[0];

  const selectedHashes = useMemo(
    () => new Set((selectedCommits.get(selectedRepoName) ?? []).map((commit) => commit.commitId)),
    [selectedCommits, selectedRepoName]
  );

  const selectCommit = (commitId: string, branchName: string, addToSelection: boolean) => {
    const currentSelection = useCommitTreeStateStore.getState()._selectedCommits;
    const commit = { commitId, branchName };
    const newSelection = selectionAfterCommitClick(
      currentSelection,
      selectedRepoName,
      commit,
      addToSelection,
      storedRepoNameCommitTreeMap,
      useCommitTreeStateStore.getState().getXAxisPlacement()
    );
    setSelectedCommits(newSelection);
    triggerRenderingForSelectedCommits();
  };

  const starsByHash = useMemo(
    () =>
      new Map(
        landscapeStars.commits
          .filter((star) => star.repoName === selectedRepoName)
          .map((star) => [star.commitHash, star] as const)
      ),
    [landscapeStars.commits, selectedRepoName]
  );

  const handleCommitClick = (event: MouseEvent, commitId: string, branchName: string) =>
    selectCommit(commitId, branchName, isAddToSelectionClick(event));

  const openCommitMenu = (event: MouseEvent, node: CommitGraphNode) => {
    event.preventDefault();
    const star = findCommitStar(getCurrentLandscapeStars(), selectedRepoName, node.commit.hash);
    setCommitMenu({
      x: event.clientX,
      y: event.clientY,
      title: `Commit ${shortCommitHash(node.commit.hash)}`,
      isStarred: star !== undefined,
      note: star?.note ?? '',
      node,
    });
  };

  const rowByHash = useMemo(() => new Map(graph.nodes.map((node) => [node.commit.hash, node.row] as const)), [graph]);

  const commitMenuActions = (node: CommitGraphNode) =>
    buildCommitMenuActions({
      commitHash: node.commit.hash,
      branchName: node.branchName,
      tags: node.commit.tags,
      remoteUrl: tree?.remoteUrl,
      selectedCommitsForRepo: selectedCommits.get(selectedRepoName) ?? [],
      // Rows are ordered newest first, so the commit further down is the older one
      isOlderThanCommit: (otherHash) => (rowByHash.get(otherHash) ?? Infinity) > node.row,
      selectCommit: (addToSelection) => selectCommit(node.commit.hash, node.branchName, addToSelection),
    });

  if (isLoading && !tree) {
    return (
      <div className="commit-graph-message">
        <Spinner animation="border" size="sm" /> Loading commits...
      </div>
    );
  }
  if (loadError) {
    return <div className="commit-graph-message">{loadError}</div>;
  }
  if (!selectedRepoName || graph.nodes.length === 0) {
    return null;
  }

  const graphWidth = GRAPH_PADDING * 2 + graph.laneCount * LANE_WIDTH;
  const graphHeight = visibleNodes.length * ROW_HEIGHT;

  return (
    <div className="commit-graph">
      <div className="commit-graph-toolbar">
        <span className="commit-graph-hint">
          {isSearching
            ? `${visibleNodes.length} of ${graph.nodes.length} commits match.`
            : `${graph.nodes.length} commits on ${tree?.branches.length ?? 0} branches.`}{' '}
          Click a commit to show it; {ADD_TO_SELECTION_KEY_LABEL} + click a second one to compare both.
        </span>
        <Form.Control
          type="search"
          size="sm"
          className="commit-graph-search"
          placeholder="Search hash, message or tag..."
          aria-label="Search commits by hash, message or tag"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          onKeyDown={(event) => {
            // A first Escape clears the search, a second one collapses the bottom bar
            if (event.key === 'Escape' && searchQuery !== '') {
              event.preventDefault();
              setSearchQuery('');
            }
          }}
        />
        <Button
          variant="outline-secondary"
          size="sm"
          onClick={() => setShowStatisticsWindow(true)}
          title="Open commit statistics"
        >
          Statistics
        </Button>
      </div>
      {showStatisticsWindow && (
        <CommitStatisticsWindow initialRepoName={selectedRepoName} onClose={() => setShowStatisticsWindow(false)} />
      )}
      {isSearching && visibleNodes.length === 0 && (
        <div className="commit-graph-message">No commit hash, message or tag contains “{searchQuery.trim()}”.</div>
      )}
      <div
        className="commit-graph-body"
        style={{ height: graphHeight }}
        role="list"
        aria-label={`Commits of ${selectedRepoName}`}
      >
        <svg className="commit-graph-lines" width={graphWidth} height={graphHeight} aria-hidden="true">
          {/* Lines between the matches of a search would show parents that are not theirs */}
          {!isSearching &&
            graph.edges.map((edge) => (
              <path
                key={`${edge.fromRow}-${edge.toRow}-${edge.isFirstParent}`}
                d={edgePath(edge)}
                stroke={colorOf(edge.branchName)}
                strokeWidth={2}
                fill="none"
              />
            ))}
          {!isSearching &&
            graph.nodes
              .filter((node) => node.hasMissingParents)
              .map((node) => (
                <line
                  key={`missing-${node.commit.hash}`}
                  x1={laneX(node.lane)}
                  y1={rowY(node.row)}
                  x2={laneX(node.lane)}
                  y2={rowY(node.row) + ROW_HEIGHT / 2}
                  stroke={colorOf(node.branchName)}
                  strokeWidth={2}
                  strokeDasharray="2 3"
                />
              ))}
          {visibleNodes.map((node, visibleRow) => {
            const isSelected = selectedHashes.has(node.commit.hash);
            return (
              <circle
                key={node.commit.hash}
                cx={laneX(node.lane)}
                cy={rowY(visibleRow)}
                r={isSelected ? SELECTED_NODE_RADIUS : NODE_RADIUS}
                fill={node.commit.hasAccumulatedMetrics ? colorOf(node.branchName) : 'var(--eviz-surface)'}
                stroke={isSelected ? 'var(--eviz-text, currentColor)' : colorOf(node.branchName)}
                strokeWidth={isSelected ? 2.5 : 2}
              />
            );
          })}
        </svg>

        {visibleNodes.map((node) => {
          const isSelected = selectedHashes.has(node.commit.hash);
          const author = getCommitAuthorLabel(node.commit.author);
          const star = starsByHash.get(node.commit.hash);
          const subject = getCommitSubject(node.commit.message);
          return (
            <div
              key={node.commit.hash}
              role="listitem"
              className={`commit-graph-row${isSelected ? ' selected' : ''}`}
              style={{ height: ROW_HEIGHT, paddingLeft: graphWidth }}
              title={`${node.commit.hash}\nBranch: ${node.branchName}${
                node.commit.message ? `\n\n${node.commit.message.trim()}\n` : ''
              }${node.commit.hasAccumulatedMetrics ? '' : '\nMetrics are still being analyzed'}`}
              onClick={(event) => handleCommitClick(event, node.commit.hash, node.branchName)}
              onContextMenu={(event) => openCommitMenu(event, node)}
            >
              {star && (
                <span className="commit-graph-star" title={star.note || 'Starred'} aria-label="Starred">
                  ★
                </span>
              )}
              {node.branchTips.map((branchName) => (
                <span key={branchName} className="commit-graph-ref" style={{ borderColor: colorOf(branchName) }}>
                  {branchName}
                </span>
              ))}
              {node.commit.tags?.map((tag) => (
                <span key={`tag-${tag}`} className="commit-graph-ref commit-graph-tag">
                  {tag}
                </span>
              ))}
              <code className="commit-graph-hash">{shortCommitHash(node.commit.hash)}</code>
              {/* Rendered even without a message so that the author stays in its column */}
              <span className="commit-graph-subject">{subject ?? ''}</span>
              {author && <span className="commit-graph-author">{author}</span>}
              <span className="commit-graph-date">{formatCommitDate(node.commit) ?? ''}</span>
            </div>
          );
        })}
      </div>
      {commitMenu && (
        <StarPointMenu
          target={commitMenu}
          actions={commitMenuActions(commitMenu.node)}
          onClose={() => setCommitMenu(null)}
          onStar={(note) =>
            useStarredPointsStore.getState().starCommit(
              getCurrentLandscapeTokenValue(),
              {
                repoName: selectedRepoName,
                branchName: commitMenu.node.branchName,
                commitHash: commitMenu.node.commit.hash,
              },
              note
            )
          }
          onUnstar={() =>
            useStarredPointsStore
              .getState()
              .unstarCommit(getCurrentLandscapeTokenValue(), selectedRepoName, commitMenu.node.commit.hash)
          }
          onSaveNote={(note) =>
            useStarredPointsStore
              .getState()
              .setCommitNote(getCurrentLandscapeTokenValue(), selectedRepoName, commitMenu.node.commit.hash, note)
          }
        />
      )}
    </div>
  );
}
