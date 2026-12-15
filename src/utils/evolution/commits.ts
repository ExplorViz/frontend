import {
  Branch,
  Commit,
  CommitAuthor,
  CommitNode,
  CommitTree,
  CommitXAxisPlacement,
  FilteredCommitMetrics,
  MetricAggregation,
  NONE_METRIC,
  RepoNameCommitTreeMap,
} from 'explorviz-frontend/src/schemes/evolution-data';

export type CommitSearchResult = {
  commitId: string;
  branchName: string;
  commitDate?: string;
  tags?: string[];
  /** First line of the commit message. */
  subject?: string;
};

const DEFAULT_MAX_COMMIT_SELECTION = 2;
const DEFAULT_COMMIT_SEARCH_LIMIT = 20;
const COMMIT_SEARCH_SUBJECT_MAX_LENGTH = 60;

/** Commit hash to use for source-file links in the current repository selection. */
export function getSourceReferenceCommitHash(
  selectedCommits: Map<string, Commit[]>,
  repositoryName: string
): string | undefined {
  const commitsForRepo = selectedCommits.get(repositoryName);
  if (!commitsForRepo?.length) {
    return undefined;
  }

  if (commitsForRepo.length >= 2) {
    return commitsForRepo[1].commitId;
  }

  return commitsForRepo[0].commitId;
}

export function findRepoNameAndBranchNameForCommit(
  repoCommitMap: RepoNameCommitTreeMap,
  targetCommit: string
): { repoName: string; branchName: string } | undefined {
  for (const [repoName, commitTree] of repoCommitMap.entries()) {
    for (const branch of commitTree.branches) {
      if (branch.commits.some((commit) => commit.hash === targetCommit)) {
        return { repoName, branchName: branch.name };
      }
    }
  }
  return undefined;
}

export function getCommitDateMs(commit: CommitNode): number | null {
  if (commit.commitDate == null) {
    return null;
  }

  const ms = Date.parse(commit.commitDate);
  return Number.isNaN(ms) ? null : ms;
}

export function getCommitAuthorLabel(author: CommitAuthor | null | undefined): string {
  if (author == null) {
    return 'Unknown author';
  }

  return (
    author.githubLogin ||
    author.gitUsername ||
    author.email ||
    (author.contributorId != null ? `#${author.contributorId}` : 'Unknown author')
  );
}

export function getCommitAuthorKey(commit: CommitNode): string {
  if (commit.author?.contributorId != null) {
    return `id:${commit.author.contributorId}`;
  }

  const label = getCommitAuthorLabel(commit.author);
  return label === 'Unknown author' ? 'unknown' : `name:${label}`;
}

export function commitsHaveAuthorData(commits: CommitNode[]): boolean {
  return commits.some((commit) => commit.author != null);
}

export function removeCommitsNotInCommitTrees(
  selectedCommits: Map<string, Commit[]>,
  repoNameCommitTreeMap: RepoNameCommitTreeMap
): Map<string, Commit[]> {
  let changed = false;
  const updatedSelectedCommits = new Map<string, Commit[]>();

  for (const [repoName, commits] of selectedCommits.entries()) {
    const commitTree = repoNameCommitTreeMap.get(repoName);
    const visibleCommits = commits.filter((commit) =>
      commitTree?.branches.some(
        (branch) =>
          branch.name === commit.branchName && branch.commits.some((commitNode) => commitNode.hash === commit.commitId)
      )
    );

    if (visibleCommits.length !== commits.length) {
      changed = true;
    }

    if (visibleCommits.length > 0) {
      updatedSelectedCommits.set(repoName, visibleCommits);
    } else if (commits.length > 0) {
      changed = true;
    }
  }

  return changed ? updatedSelectedCommits : selectedCommits;
}

function calculateCommitOffset(
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  selectedRepoName: string,
  branch: Branch
): number {
  let counter = 0;
  const commitTreeForSelectedRepoName = repoNameCommitTreeMap.get(selectedRepoName);

  if (commitTreeForSelectedRepoName) {
    const fromCommit = branch.branchPoint.commit;
    const fromBranch = branch.branchPoint.name;

    if (fromBranch !== 'NONE') {
      for (const b of commitTreeForSelectedRepoName.branches) {
        if (b.name === fromBranch) {
          for (const commit of b.commits) {
            counter++;
            if (commit.hash === fromCommit) {
              counter += calculateCommitOffset(repoNameCommitTreeMap, selectedRepoName, b);
              break;
            }
          }
          break;
        }
      }
    }
  }
  return counter;
}

export function getCommitXPosition(
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  repoName: string,
  branchName: string,
  commitId: string,
  placement: CommitXAxisPlacement = 'equidistant'
): number {
  const commitTree = repoNameCommitTreeMap.get(repoName);
  if (!commitTree) return -1;

  const branch = commitTree.branches.find((b) => b.name === branchName);
  if (!branch) return -1;

  const pointNumber = branch.commits.findIndex((commit) => commit.hash === commitId);
  if (pointNumber === -1) return -1;

  if (placement === 'time') {
    const commitDateMs = getCommitDateMs(branch.commits[pointNumber]);
    return commitDateMs ?? pointNumber;
  }

  return pointNumber + calculateCommitOffset(repoNameCommitTreeMap, repoName, branch);
}

export type BranchChartSeries = {
  commits: CommitNode[];
  xValues: number[];
  yValues: Array<number | null>;
  /** Index of each chart point in the branch's full commit list. */
  originalIndices: number[];
};

export type BranchChartSeriesOptions = {
  metricChangeThreshold?: number;
  authorKeys?: string[];
  aggregation?: MetricAggregation;
  /** When set, only commits with these hashes are shown on the chart. */
  commitHashes?: ReadonlySet<string>;
};

export type CommitAuthorOption = {
  authorKey: string;
  label: string;
  commitCount: number;
};

export function getCommitAuthorOptionsFromCommitTree(commitTree: CommitTree | undefined): CommitAuthorOption[] {
  if (!commitTree) {
    return [];
  }

  const counts = new Map<string, { label: string; commitCount: number }>();

  for (const branch of commitTree.branches) {
    for (const commit of branch.commits) {
      if (!commitHasAnalyzedMetrics(commit)) {
        continue;
      }

      const authorKey = getCommitAuthorKey(commit);
      const label = getCommitAuthorLabel(commit.author);
      const existing = counts.get(authorKey);

      if (existing) {
        existing.commitCount += 1;
      } else {
        counts.set(authorKey, { label, commitCount: 1 });
      }
    }
  }

  return [...counts.entries()]
    .map(([authorKey, entry]) => ({
      authorKey,
      label: entry.label,
      commitCount: entry.commitCount,
    }))
    .sort((left, right) => {
      const countDiff = right.commitCount - left.commitCount;
      if (countDiff !== 0) {
        return countDiff;
      }

      return left.label.localeCompare(right.label);
    });
}

export function isCommitVisibleWithAuthorFilter(commit: CommitNode, authorKeys: string[] | undefined): boolean {
  if (authorKeys === undefined) {
    return true;
  }

  return authorKeys.includes(getCommitAuthorKey(commit));
}

function getMetricChangeMagnitude(
  commit: CommitNode,
  previousCommit: CommitNode | undefined,
  metricName: string,
  aggregation: MetricAggregation = 'sum'
): number {
  if (!previousCommit) {
    return Number.POSITIVE_INFINITY;
  }

  const current = getMetricValue(commit, metricName, aggregation);
  const previous = getMetricValue(previousCommit, metricName, aggregation);

  if (current == null && previous == null) {
    return 0;
  }
  if (current == null || previous == null) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.abs(current - previous);
}

function meetsMetricChangeThreshold(
  commit: CommitNode,
  previousCommit: CommitNode | undefined,
  metricName: string,
  threshold: number,
  aggregation: MetricAggregation = 'sum'
): boolean {
  if (!previousCommit) {
    return true;
  }

  const magnitude = getMetricChangeMagnitude(commit, previousCommit, metricName, aggregation);

  if (!Number.isFinite(magnitude)) {
    return true;
  }

  return magnitude >= threshold;
}

function isMetricChangeTriggerAtIndex(
  branch: Branch,
  index: number,
  metricName: string,
  threshold: number,
  aggregation: MetricAggregation = 'sum'
): boolean {
  if (index <= 0) {
    return false;
  }

  return meetsMetricChangeThreshold(
    branch.commits[index],
    branch.commits[index - 1],
    metricName,
    threshold,
    aggregation
  );
}

/**
 * For each metric change >= threshold between consecutive commits, keep the
 * commit before and after the change (the pair surrounding the jump).
 */
export function commitHasAnalyzedMetrics(commit: CommitNode): boolean {
  return commit.hasAccumulatedMetrics === true;
}

function getCommitIndicesWithAnalyzedMetrics(branch: Branch): number[] {
  return branch.commits.reduce<number[]>((indices, commit, index) => {
    if (commitHasAnalyzedMetrics(commit)) {
      indices.push(index);
    }
    return indices;
  }, []);
}

function getCommitIndicesMeetingMetricChangeThreshold(
  branch: Branch,
  metricName: string,
  threshold: number,
  aggregation: MetricAggregation = 'sum'
): number[] {
  const visibleIndices = new Set<number>();

  for (let index = 1; index < branch.commits.length; index++) {
    const commit = branch.commits[index];
    const previousCommit = branch.commits[index - 1];
    if (!commitHasAnalyzedMetrics(commit) || !commitHasAnalyzedMetrics(previousCommit)) {
      continue;
    }

    if (!isMetricChangeTriggerAtIndex(branch, index, metricName, threshold, aggregation)) {
      continue;
    }

    visibleIndices.add(index - 1);
    visibleIndices.add(index);
  }

  return [...visibleIndices].sort((left, right) => left - right);
}

function isCommitVisibleWithMetricChangeFilter(
  branch: Branch,
  commitId: string,
  metricName: string,
  threshold: number,
  aggregation: MetricAggregation = 'sum'
): boolean {
  const commitIndex = branch.commits.findIndex((commit) => commit.hash === commitId);
  if (commitIndex === -1 || !commitHasAnalyzedMetrics(branch.commits[commitIndex])) {
    return false;
  }

  if (threshold <= 0 || metricName === NONE_METRIC) {
    return true;
  }

  return getCommitIndicesMeetingMetricChangeThreshold(branch, metricName, threshold, aggregation).includes(commitIndex);
}

export function removeFilteredCommitsFromSelection(
  selectedCommits: Map<string, Commit[]>,
  repoName: string,
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  metricName: string,
  threshold: number,
  authorKeys?: string[],
  aggregation: MetricAggregation = 'sum'
): Map<string, Commit[]> {
  const commitTree = repoNameCommitTreeMap.get(repoName);
  if (!commitTree) {
    return selectedCommits;
  }

  const selectedForRepo = selectedCommits.get(repoName) ?? [];
  if (selectedForRepo.length === 0) {
    return selectedCommits;
  }

  const visibleSelectedCommits = selectedForRepo.filter((commit) => {
    const branch = commitTree.branches.find((candidate) => candidate.name === commit.branchName);
    if (!branch) {
      return true;
    }

    const commitNode = branch.commits.find((candidate) => candidate.hash === commit.commitId);
    if (commitNode && !isCommitVisibleWithAuthorFilter(commitNode, authorKeys)) {
      return false;
    }

    return isCommitVisibleWithMetricChangeFilter(branch, commit.commitId, metricName, threshold, aggregation);
  });

  if (visibleSelectedCommits.length === selectedForRepo.length) {
    return selectedCommits;
  }

  const newSelectedCommits = new Map(selectedCommits);
  if (visibleSelectedCommits.length === 0) {
    newSelectedCommits.delete(repoName);
  } else {
    newSelectedCommits.set(repoName, visibleSelectedCommits);
  }

  return newSelectedCommits;
}

function buildBranchChartSeriesForIndices(
  branch: Branch,
  placement: CommitXAxisPlacement,
  metricName: string,
  indices: number[],
  aggregation: MetricAggregation
): BranchChartSeries {
  const commits = indices.map((index) => branch.commits[index]);

  if (placement === 'equidistant') {
    return {
      commits,
      originalIndices: indices,
      xValues: commits.map((_, chartIndex) => chartIndex),
      yValues:
        metricName === NONE_METRIC
          ? commits.map(() => 0)
          : commits.map((commit) => getMetricValue(commit, metricName, aggregation)),
    };
  }

  return {
    commits,
    originalIndices: indices,
    xValues: commits.map((commit, chartIndex) => {
      const dateMs = getCommitDateMs(commit);
      return dateMs ?? indices[chartIndex];
    }),
    yValues:
      metricName === NONE_METRIC
        ? commits.map(() => 0)
        : commits.map((commit) => getMetricValue(commit, metricName, aggregation)),
  };
}

/** Chart points use branch order; in time mode the x-axis uses commit dates without re-sorting. */
export function buildBranchChartSeries(
  branch: Branch,
  placement: CommitXAxisPlacement,
  metricName: string,
  options: BranchChartSeriesOptions = {}
): BranchChartSeries {
  const aggregation = options.aggregation ?? 'sum';
  const shouldFilterByMetricChange =
    options.metricChangeThreshold != null && options.metricChangeThreshold > 0 && metricName !== NONE_METRIC;
  const indices = shouldFilterByMetricChange
    ? getCommitIndicesMeetingMetricChangeThreshold(branch, metricName, options.metricChangeThreshold!, aggregation)
    : getCommitIndicesWithAnalyzedMetrics(branch);

  const filteredIndices =
    options.authorKeys === undefined
      ? indices
      : indices.filter((index) => isCommitVisibleWithAuthorFilter(branch.commits[index], options.authorKeys));

  const commitHashes = options.commitHashes;
  const visibleIndices =
    commitHashes === undefined
      ? filteredIndices
      : filteredIndices.filter((index) => commitHashes.has(branch.commits[index].hash));

  return buildBranchChartSeriesForIndices(branch, placement, metricName, visibleIndices, aggregation);
}

export type BranchChartLineSegments = {
  solid: { x: Array<number | null>; y: Array<number | null> };
  dashed: { x: Array<number | null>; y: Array<number | null> };
};

type BranchChartLineSegment = {
  x: number[];
  y: Array<number | null>;
  dashed: boolean;
};

function appendSegmentToTrace(
  traceX: Array<number | null>,
  traceY: Array<number | null>,
  segment: BranchChartLineSegment
) {
  if (traceX.length > 0) {
    traceX.push(null);
    traceY.push(null);
  }

  traceX.push(...segment.x);
  traceY.push(...segment.y);
}

export function buildBranchChartLineSegments(
  xValues: number[],
  yValues: Array<number | null>,
  originalIndices: number[]
): BranchChartLineSegments {
  const segments: BranchChartLineSegment[] = [];

  for (let chartIndex = 1; chartIndex < originalIndices.length; chartIndex++) {
    const previousOriginalIndex = originalIndices[chartIndex - 1];
    const currentOriginalIndex = originalIndices[chartIndex];

    segments.push({
      x: [xValues[chartIndex - 1], xValues[chartIndex]],
      y: [yValues[chartIndex - 1], yValues[chartIndex]],
      dashed: previousOriginalIndex + 1 !== currentOriginalIndex,
    });
  }

  const solid = {
    x: [] as Array<number | null>,
    y: [] as Array<number | null>,
  };
  const dashed = {
    x: [] as Array<number | null>,
    y: [] as Array<number | null>,
  };

  let currentSolidSegment: BranchChartLineSegment | undefined;

  const flushSolidSegment = () => {
    if (!currentSolidSegment) {
      return;
    }

    appendSegmentToTrace(solid.x, solid.y, currentSolidSegment);
    currentSolidSegment = undefined;
  };

  for (const segment of segments) {
    if (segment.dashed) {
      flushSolidSegment();
      appendSegmentToTrace(dashed.x, dashed.y, segment);
      continue;
    }

    if (!currentSolidSegment) {
      currentSolidSegment = {
        x: [...segment.x],
        y: [...segment.y],
        dashed: false,
      };
      continue;
    }

    currentSolidSegment.x.push(segment.x[1]);
    currentSolidSegment.y.push(segment.y[1]);
  }

  flushSolidSegment();

  return { solid, dashed };
}

/** Latest commit on the chart for each repo (maximum Plotly x position). */
export function buildNewestCommitSelectionMap(
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  placement: CommitXAxisPlacement = 'equidistant'
): Map<string, Commit[]> {
  const result = new Map<string, Commit[]>();

  for (const repoName of repoNameCommitTreeMap.keys()) {
    const commitTree = repoNameCommitTreeMap.get(repoName);
    if (!commitTree?.branches?.length) continue;

    let best: Commit | undefined;
    let bestX = -Infinity;

    for (const branch of commitTree.branches) {
      for (const commit of branch.commits) {
        if (!commitHasAnalyzedMetrics(commit)) {
          continue;
        }

        const x = getCommitXPosition(repoNameCommitTreeMap, repoName, branch.name, commit.hash, placement);
        if (x !== -1 && x >= bestX) {
          bestX = x;
          best = { commitId: commit.hash, branchName: branch.name };
        }
      }
    }

    if (best) {
      result.set(repoName, [best]);
    }
  }

  return result;
}

/**
 * The branch the commit chart shows initially: of the branches with analyzed commits, the one with the
 * most commits; on a tie, the one listed first.
 */
export function getBranchWithMostCommits(commitTree: { branches: Branch[] } | undefined): Branch | undefined {
  let branchWithMostCommits: Branch | undefined;
  for (const branch of commitTree?.branches ?? []) {
    if (
      branchHasAnalyzedCommits(branch) &&
      (!branchWithMostCommits || branch.commits.length > branchWithMostCommits.commits.length)
    ) {
      branchWithMostCommits = branch;
    }
  }
  return branchWithMostCommits;
}

export function branchHasAnalyzedCommits(branch: Branch): boolean {
  return branch.commits.some((commit) => commitHasAnalyzedMetrics(commit));
}

export function hasSkippedCommitsBetweenVisiblePoints(originalIndices: number[]): boolean {
  return originalIndices.some((index, chartIndex) => chartIndex > 0 && originalIndices[chartIndex - 1] + 1 !== index);
}

/**
 * Value of a metric for a commit, which is missing if none of its files has the metric. Averages
 * only consider the files that have the metric.
 */
export function getMetricValue(
  commit: CommitNode,
  metricName: string,
  aggregation: MetricAggregation = 'sum'
): number | null {
  const sum = commit.metrics?.[metricName];
  if (sum == null || Number.isNaN(sum)) {
    return null;
  }
  const fileCount = commit.metricFileCounts?.[metricName];
  if (aggregation === 'sum') {
    // The file counts are unknown for older commits.
    return fileCount === 0 ? null : sum;
  }

  return fileCount ? sum / fileCount : null;
}

/** Some metrics have no average, e.g. the number of files and metrics of older data. */
export function hasAverageMetric(branch: Branch, metricName: string): boolean {
  return branch.commits.some((commit) => getMetricValue(commit, metricName, 'average') !== null);
}

export function getMetricLabel(metricName: string, aggregation: MetricAggregation): string {
  return aggregation === 'average' ? `${metricName} (avg)` : metricName;
}

/**
 * The first line of a commit message, as git shows it in one-line logs. Cut off with an ellipsis
 * after `maxLength` characters when given. Undefined for missing or blank messages.
 */
export function getCommitSubject(message: string | undefined, maxLength?: number): string | undefined {
  const subject = message?.trim().split('\n', 1)[0].trim();
  if (!subject) {
    return undefined;
  }
  if (maxLength !== undefined && subject.length > maxLength) {
    return `${subject.slice(0, maxLength - 1).trimEnd()}…`;
  }
  return subject;
}

/**
 * Whether a commit matches a commit search, the same in the commit tree and the commit chart: the
 * query, ignoring case and surrounding whitespace, is part of its hash, its message or one of its
 * tags. Blank queries match every commit.
 */
export function commitMatchesSearch(commit: CommitNode, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }
  return (
    commit.hash.toLowerCase().includes(normalizedQuery) ||
    (commit.message?.toLowerCase().includes(normalizedQuery) ?? false) ||
    (commit.tags?.some((tag) => tag.toLowerCase().includes(normalizedQuery)) ?? false)
  );
}

export function formatCommitDate(commit: CommitNode): string | undefined {
  const commitDateMs = getCommitDateMs(commit);
  if (commitDateMs == null) {
    return undefined;
  }

  return new Date(commitDateMs).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function searchCommitsInRepository(
  commitTree: CommitTree,
  query: string,
  maxResults = DEFAULT_COMMIT_SEARCH_LIMIT
): CommitSearchResult[] {
  if (!query.trim()) {
    return [];
  }

  const results: CommitSearchResult[] = [];

  for (const branch of commitTree.branches) {
    for (const commit of branch.commits) {
      if (!commitHasAnalyzedMetrics(commit)) {
        continue;
      }

      if (!commitMatchesSearch(commit, query)) {
        continue;
      }

      const subject = getCommitSubject(commit.message, COMMIT_SEARCH_SUBJECT_MAX_LENGTH);
      results.push({
        commitId: commit.hash,
        branchName: branch.name,
        commitDate: formatCommitDate(commit),
        ...(commit.tags?.length && { tags: commit.tags }),
        ...(subject && { subject }),
      });
    }
  }

  return results.slice(0, maxResults);
}

function sortSelectedCommitsForRepo(
  selectedCommitsForRepo: Commit[],
  repoName: string,
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  xAxisPlacement: CommitXAxisPlacement
): Commit[] {
  if (selectedCommitsForRepo.length !== 2) {
    return selectedCommitsForRepo;
  }

  return [...selectedCommitsForRepo].sort((a, b) => {
    const xA = getCommitXPosition(repoNameCommitTreeMap, repoName, a.branchName, a.commitId, xAxisPlacement);
    const xB = getCommitXPosition(repoNameCommitTreeMap, repoName, b.branchName, b.commitId, xAxisPlacement);
    return xA - xB;
  });
}

function updateRepoCommitSelection(
  selectedCommits: Map<string, Commit[]>,
  repoName: string,
  selectedCommitsForRepo: Commit[]
): Map<string, Commit[]> {
  const newSelectedCommits = new Map(selectedCommits);

  if (selectedCommitsForRepo.length === 0) {
    newSelectedCommits.delete(repoName);
  } else {
    newSelectedCommits.set(repoName, selectedCommitsForRepo);
  }

  return newSelectedCommits;
}

export function toggleCommitInSelection(
  selectedCommits: Map<string, Commit[]>,
  repoName: string,
  commit: Commit,
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  xAxisPlacement: CommitXAxisPlacement,
  maxSelection = DEFAULT_MAX_COMMIT_SELECTION
): Map<string, Commit[]> {
  let selectedCommitsForRepo = [...(selectedCommits.get(repoName) || [])];

  const isAlreadySelected = selectedCommitsForRepo.some(
    (selectedCommit) => selectedCommit.commitId === commit.commitId
  );

  if (isAlreadySelected) {
    selectedCommitsForRepo = selectedCommitsForRepo.filter(
      (selectedCommit) => selectedCommit.commitId !== commit.commitId
    );
  } else {
    if (selectedCommitsForRepo.length >= maxSelection) {
      selectedCommitsForRepo.shift();
    }
    selectedCommitsForRepo.push(commit);
  }

  selectedCommitsForRepo = sortSelectedCommitsForRepo(
    selectedCommitsForRepo,
    repoName,
    repoNameCommitTreeMap,
    xAxisPlacement
  );

  return updateRepoCommitSelection(selectedCommits, repoName, selectedCommitsForRepo);
}

/** Makes the commit the only selected commit of the repository. */
export function selectOnlyCommit(
  selectedCommits: Map<string, Commit[]>,
  repoName: string,
  commit: Commit
): Map<string, Commit[]> {
  return updateRepoCommitSelection(selectedCommits, repoName, [commit]);
}

export function addCommitToSelection(
  selectedCommits: Map<string, Commit[]>,
  repoName: string,
  commit: Commit,
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  xAxisPlacement: CommitXAxisPlacement,
  maxSelection = DEFAULT_MAX_COMMIT_SELECTION
): Map<string, Commit[]> {
  let selectedCommitsForRepo = [...(selectedCommits.get(repoName) || [])];

  const isAlreadySelected = selectedCommitsForRepo.some(
    (selectedCommit) => selectedCommit.commitId === commit.commitId
  );

  if (isAlreadySelected) {
    return selectedCommits;
  }

  if (selectedCommitsForRepo.length >= maxSelection) {
    selectedCommitsForRepo.shift();
  }
  selectedCommitsForRepo.push(commit);

  selectedCommitsForRepo = sortSelectedCommitsForRepo(
    selectedCommitsForRepo,
    repoName,
    repoNameCommitTreeMap,
    xAxisPlacement
  );

  return updateRepoCommitSelection(selectedCommits, repoName, selectedCommitsForRepo);
}

/**
 * The commit tree with the metrics of its commits replaced by their sums over only the files a filter
 * keeps. Commits the filtered metrics do not cover lose their metrics, as their totals for the filter
 * are not known: their files are still being analyzed, or they were accumulated after the request.
 */
export function withFilteredCommitMetrics(
  tree: CommitTree,
  filteredMetricsByHash: Readonly<Record<string, FilteredCommitMetrics>>
): CommitTree {
  return {
    ...tree,
    branches: tree.branches.map((branch) => ({
      ...branch,
      commits: branch.commits.map((commit) => {
        const filtered = filteredMetricsByHash[commit.hash];
        if (!filtered) {
          const { metrics: _metrics, metricFileCounts: _fileCounts, ...rest } = commit;
          return rest;
        }
        return { ...commit, metrics: filtered.metrics, metricFileCounts: filtered.metricFileCounts ?? {} };
      }),
    })),
  };
}
