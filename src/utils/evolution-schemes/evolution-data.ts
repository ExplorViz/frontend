import { CommitComparisonMetric } from 'explorviz-frontend/src/utils/metric-schemes/metric-data';

export type RepoNameCommitTreeMap = Map<string, CommitTree>;

export type CommitTree = {
  name: string;
  branches: Branch[];
  remoteUrl?: string;
};

export type CommitXAxisPlacement = 'equidistant' | 'time';

/** How the metric of a commit is calculated from its files. */
export type MetricAggregation = 'sum' | 'average';

export type CommitSampling = 'none' | 'daily' | 'monthly' | 'yearly';

export type CommitTreeFilters = {
  fromTimestamp?: number;
  toTimestamp?: number;
  sampling: CommitSampling;
  firstParentOnly: boolean;
  /** When set, only commits from these author keys are shown on the chart. */
  authorKeys?: string[];
};

export const DEFAULT_COMMIT_TREE_FILTERS: CommitTreeFilters = {
  sampling: 'none',
  firstParentOnly: false,
};

export function hasActiveCommitTreeFilters(filters: CommitTreeFilters, metricChangeThreshold = 0): boolean {
  return (
    filters.fromTimestamp != null ||
    filters.toTimestamp != null ||
    filters.sampling !== DEFAULT_COMMIT_TREE_FILTERS.sampling ||
    filters.firstParentOnly !== DEFAULT_COMMIT_TREE_FILTERS.firstParentOnly ||
    metricChangeThreshold > 0
  );
}

export function hasActiveAuthorFilter(filters: CommitTreeFilters): boolean {
  return filters.authorKeys !== undefined;
}

export type CommitTreeFilterOptions = {
  fromTimestamp?: number;
  toTimestamp?: number;
  sampling?: CommitSampling;
  firstParentOnly?: boolean;
};

export type CommitAuthor = {
  contributorId?: number;
  gitUsername?: string | null;
  githubLogin?: string | null;
  email?: string | null;
};

export type CommitNode = {
  hash: string;
  commitDate?: string;
  author?: CommitAuthor;
  /** Sums over all files of the commit. */
  metrics?: Record<string, number>;
  /** For each metric, the number of files that have it. Missing in older data. */
  metricFileCounts?: Record<string, number>;
  hasAccumulatedMetrics?: boolean;
  tags?: string[];
};

/** Metrics of a commit summed over only the files a filter keeps, shaped like those of a commit node. */
export type FilteredCommitMetrics = {
  metrics: Record<string, number>;
  metricFileCounts?: Record<string, number>;
};

export type Branch = {
  name: string;
  commits: CommitNode[];
  branchPoint: BranchPoint;
};

export type BranchPoint = {
  name: string;
  commit: string;
};

export type Commit = {
  commitId: string;
  branchName: string;
};

export type CommitComparison = {
  modified: string[];
  added: string[];
  deleted: string[];
  addedPackages: string[];
  deletedPackages: string[];
  metrics: CommitComparisonMetric[];
};

export const CROSS_COMMIT_IDENTIFIER = 'cross-commit';

export const NONE_METRIC = 'None';

const NO_BRANCH_POINT: BranchPoint = { name: 'NONE', commit: '' };

export function getCommitHash(commit: CommitNode | string): string {
  return typeof commit === 'string' ? commit : commit.hash;
}

/** Normalizes legacy string commits and fills defaults for the branch-based metrics chart. */
export function normalizeCommitNode(commit: CommitNode | string): CommitNode {
  if (typeof commit === 'string') {
    return { hash: commit, hasAccumulatedMetrics: false };
  }

  const metrics = commit.metrics && Object.keys(commit.metrics).length > 0 ? commit.metrics : undefined;

  const tags = commit.tags?.filter((tag) => tag.trim().length > 0).sort((a, b) => a.localeCompare(b)) ?? [];

  const hasAccumulatedMetrics = commit.hasAccumulatedMetrics ?? (metrics != null && Object.keys(metrics).length > 0);

  const normalizedAuthor = normalizeCommitAuthor(commit.author);

  return {
    hash: commit.hash,
    ...(commit.commitDate != null && { commitDate: commit.commitDate }),
    ...(normalizedAuthor && { author: normalizedAuthor }),
    ...(hasAccumulatedMetrics && metrics && { metrics }),
    ...(hasAccumulatedMetrics && commit.metricFileCounts && { metricFileCounts: commit.metricFileCounts }),
    ...(tags.length > 0 && { tags }),
    hasAccumulatedMetrics,
  };
}

function normalizeCommitAuthor(author: CommitAuthor | null | undefined): CommitAuthor | undefined {
  if (author == null) {
    return undefined;
  }

  const contributorId = author.contributorId;
  const gitUsername = author.gitUsername?.trim() || undefined;
  const githubLogin = author.githubLogin?.trim() || undefined;
  const email = author.email?.trim() || undefined;

  if (contributorId == null && gitUsername == null && githubLogin == null && email == null) {
    return undefined;
  }

  return {
    ...(contributorId != null && { contributorId }),
    ...(gitUsername != null && { gitUsername }),
    ...(githubLogin != null && { githubLogin }),
    ...(email != null && { email }),
  };
}

export function normalizeCommitTree(tree: Partial<CommitTree> | null | undefined, repositoryName = ''): CommitTree {
  return {
    name: tree?.name ?? repositoryName,
    ...(tree?.remoteUrl != null && { remoteUrl: tree.remoteUrl }),
    branches: (tree?.branches ?? []).map((branch) => ({
      name: branch.name,
      branchPoint: branch.branchPoint ?? NO_BRANCH_POINT,
      commits: (branch.commits ?? []).map((commit) => normalizeCommitNode(commit as CommitNode | string)),
    })),
  };
}

export function collectUniqueCommitHashes(tree: CommitTree): Set<string> {
  const hashes = new Set<string>();
  for (const branch of tree.branches) {
    for (const commit of branch.commits) {
      hashes.add(commit.hash);
    }
  }
  return hashes;
}

export function getAvailableMetricNames(branch: Branch): string[] {
  const names = new Set<string>();
  for (const commit of branch.commits) {
    if (!commit.hasAccumulatedMetrics || !commit.metrics) {
      continue;
    }
    Object.keys(commit.metrics).forEach((name) => names.add(name));
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function getDefaultMetricName(availableMetrics: string[]): string {
  if (availableMetrics.includes('lineCount')) {
    return 'lineCount';
  }
  if (availableMetrics.length > 0) {
    return availableMetrics[0];
  }
  return NONE_METRIC;
}
