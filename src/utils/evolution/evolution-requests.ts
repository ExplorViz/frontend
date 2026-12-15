import { AnalysisRun } from 'explorviz-frontend/src/utils/code-analysis/analysis-runs';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import {
  CommitTree,
  CommitTreeFilterOptions,
  FilteredCommitMetrics,
  normalizeCommitTree,
} from 'explorviz-frontend/src/schemes/evolution-data';
import { FlatLandscape } from 'explorviz-frontend/src/schemes/flat-landscape';

export type EvolutionStructureBatchRequestBody = {
  repositories: {
    repositoryName: string;
    commitHashes: string[];
  }[];
};

export type ContributorDto = {
  contributorId: number;
  gitUsername: string | null;
  githubLogin: string | null;
  email: string | null;
  avatarUrl: string | null;
  commitCount: number;
  isCore: boolean;
};
export type ContributorsResponse = {
  contributors: ContributorDto[];
  timeRange: { from: number; to: number };
};

/** Request body selecting the files whose metrics are summed for each commit. */
export type CommitMetricsFilterRequestBody = {
  inclusionExpressions: readonly string[];
  exclusionExpressions: readonly string[];
};

type MetricScore = { raw: number; normalized: number };

export type SocialMetricDto = {
  fileRevisionId: number;
  filePath: string;
  metrics: Record<string, MetricScore | null>;
};

export function fetchRepositories(): Promise<string[]> {
  return fetchFromLandscapeService<string[]>(landscapeResourceUrl('repositories'));
}

/** Runs of the code analyzer on a repository of the selected landscape, the latest first. */
export function fetchAnalysisRuns(repoName: string): Promise<AnalysisRun[]> {
  return fetchFromLandscapeService<AnalysisRun[]>(landscapeResourceUrl('analysis-runs', repoName));
}

export async function fetchCommitTreeForRepoName(
  repoName: string,
  filters?: CommitTreeFilterOptions
): Promise<CommitTree> {
  const baseUrl = landscapeResourceUrl('commit-tree', repoName);
  const params = new URLSearchParams();
  if (filters?.fromTimestamp !== undefined) {
    params.set('from', String(filters.fromTimestamp));
  }
  if (filters?.toTimestamp !== undefined) {
    params.set('to', String(filters.toTimestamp));
  }
  if (filters?.sampling && filters.sampling !== 'none') {
    params.set('sampling', filters.sampling);
  }
  if (filters?.firstParentOnly !== undefined) {
    params.set('firstParentOnly', String(filters.firstParentOnly));
  }
  const url = params.toString() ? `${baseUrl}?${params}` : baseUrl;
  const tree = await fetchFromLandscapeService<CommitTree>(url);
  return normalizeCommitTree(tree, repoName);
}

export function fetchFlatLandscapeForRepositoriesAndCommits(
  body: EvolutionStructureBatchRequestBody
): Promise<FlatLandscape> {
  const url = `${import.meta.env.VITE_LANDSCAPE_SERV_URL}/v3/landscapes/${selectedLandscapeToken()}/structure/evolution/batch`;
  return postJsonToLandscapeService<FlatLandscape>(url, body);
}

/** Accumulated metrics by commit hash, over only the files the filter keeps. Pending commits are left out. */
export function fetchFilteredCommitMetrics(
  repoName: string,
  body: CommitMetricsFilterRequestBody
): Promise<Record<string, FilteredCommitMetrics>> {
  const url = `${landscapeResourceUrl('commit-tree', repoName)}/metrics`;
  return postJsonToLandscapeService<Record<string, FilteredCommitMetrics>>(url, body);
}

export function fetchSocialMetrics(
  repoName: string,
  commit: string,
  opts?: {
    from?: number;
    to?: number;
    contributorIds?: number[];
  }
): Promise<SocialMetricDto[]> {
  const baseUrl = landscapeResourceUrl('social-metrics', repoName);
  const params = new URLSearchParams({ commit });
  if (opts?.from !== undefined) params.set('from', String(opts.from));
  if (opts?.to !== undefined) params.set('to', String(opts.to));
  opts?.contributorIds?.forEach((id) => params.append('contributors', String(id)));
  return fetchFromLandscapeService<SocialMetricDto[]>(`${baseUrl}?${params}`);
}

export function fetchContributors(repoName: string): Promise<ContributorsResponse> {
  return fetchFromLandscapeService<ContributorsResponse>(landscapeResourceUrl('contributors', repoName));
}

function selectedLandscapeToken(): string {
  const landscapeToken = useLandscapeTokenStore.getState().token?.value;
  if (!landscapeToken) {
    throw new Error('No landscape token selected');
  }
  return landscapeToken;
}

/** URL of a resource of the selected landscape in the landscape service. */
export function landscapeResourceUrl(endpoint: string, ...params: string[]): string {
  return `${import.meta.env.VITE_LANDSCAPE_SERV_URL}/v3/landscapes/${selectedLandscapeToken()}/${endpoint}/${params.join('/')}`;
}

export async function fetchFromLandscapeService<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new FetchError(response.status, errorText);
  }

  return (await response.json()) as T;
}

async function postJsonToLandscapeService<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new FetchError(response.status, errorText);
  }

  return (await response.json()) as T;
}

class FetchError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(`Fetch failed with status ${status}: ${message}`);
    this.name = 'FetchError';
  }
}
