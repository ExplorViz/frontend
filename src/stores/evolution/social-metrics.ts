import { SelectedCommit } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import {
  ContributorDto,
  SocialMetricDto,
  fetchContributors,
  fetchSocialMetrics,
} from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import {
  sortSelectedCommitsForComparison,
  useEvolutionDataRepositoryStore,
} from 'explorviz-frontend/src/stores/repos/evolution-data-repository';
import { invalidateBuildingMetricBoundsCache } from 'explorviz-frontend/src/settings/building-metrics';
import { CommitTree } from 'explorviz-frontend/src/schemes/evolution-data';
import { getCommitDateMs } from 'explorviz-frontend/src/utils/evolution/commits';
import { TimeRange } from 'explorviz-frontend/src/utils/landscape/social-metrics';
import { create } from 'zustand';

/**
 * - `idle`: no commit is selected
 * - `loading`: the contributors and metrics of a newly selected commit are requested
 * - `ready`: the metrics on screen belong to the selection
 * - `updating`: the selection changed and its metrics are (about to be) requested
 * - `failed`: the last request failed; `retry` repeats it
 */
export type SocialMetricsStatus = 'idle' | 'loading' | 'ready' | 'updating' | 'failed';

/** A commit of the repository, for the activity chart of the time frame selection. */
export type CommitActivity = { time: number; contributorId: number | null };

interface SocialMetricsState {
  status: SocialMetricsStatus;
  repositoryName: string | null;
  commit: string | null;
  /** When the selected commit was made, if the commit tree knows. The time frame cannot extend past it. */
  commitTime: number | null;
  contributors: ContributorDto[];
  /** The history covered by the contributor data, up to the selected commit. */
  availableTimeRange: TimeRange | null;
  /** The commits of the repository, to show the activity over time. */
  commitActivity: CommitActivity[];
  selectedContributorIds: Set<number>;
  /** `null` for all of the available history. */
  selectedTimeRange: TimeRange | null;

  /** The metrics fetched for the selection, until they are replaced by those of another selection. */
  _loadedMetrics: SocialMetricDto[] | null;
  /** The last selection metrics were loaded for, to load them again on `retry`. */
  _lastSelection: { repositoryName: string; commits: SelectedCommit[] } | null;
  /**
   * Fetches the contributors and social metrics of the selection, without touching the landscape; that is
   * what `applyLoadedMetrics` does. Resolves to whether they were fetched and still belong to the latest
   * selection.
   */
  loadForSelection: (repositoryName: string, commits: SelectedCommit[]) => Promise<boolean>;
  /**
   * Merges the fetched metrics into the evolution landscape. With `render`, the landscape on screen is
   * updated as well; without, that is left to the caller, who is about to render the landscape anyway.
   * Returns false if there are no fetched metrics (yet).
   */
  applyLoadedMetrics: (options: { render: boolean }) => boolean;
  /** Fetches the metrics for the current contributor and time frame selection and renders them. */
  updateSocialMetrics: () => Promise<void>;
  /** Repeats the request that failed. */
  retry: () => Promise<void>;
  /** Changes the selection and updates the metrics shortly after, so that quick changes request them once. */
  setSelectedContributorIds: (ids: Set<number>) => void;
  setSelectedTimeRange: (range: TimeRange | null) => void;
  reset: () => void;
  _applyAndRender: (dtos: SocialMetricDto[]) => void;
}

/** How long a changed selection waits for further changes before its metrics are requested. */
export const SOCIAL_METRICS_UPDATE_DELAY_MS = 300;

// Counts the requests for metrics, so a response that arrives after the selection changed again (or was
// reset) is dropped instead of replacing the newer metrics.
let latestRequest = 0;
let scheduledUpdate: ReturnType<typeof setTimeout> | undefined;

function cancelScheduledUpdate() {
  clearTimeout(scheduledUpdate);
  scheduledUpdate = undefined;
}

const EMPTY_STATE = {
  status: 'idle' as SocialMetricsStatus,
  repositoryName: null,
  commit: null,
  commitTime: null,
  contributors: [],
  availableTimeRange: null,
  commitActivity: [],
  selectedContributorIds: new Set<number>(),
  selectedTimeRange: null,
  _loadedMetrics: null,
  _lastSelection: null,
};

function findCommitTime(tree: CommitTree | undefined, hash: string): number | null {
  for (const branch of tree?.branches ?? []) {
    const node = branch.commits.find((c) => c.hash === hash);
    if (node) {
      return getCommitDateMs(node);
    }
  }
  return null;
}

function collectCommitActivity(tree: CommitTree | undefined): CommitActivity[] {
  const byHash = new Map<string, CommitActivity>();
  for (const branch of tree?.branches ?? []) {
    for (const node of branch.commits) {
      const time = getCommitDateMs(node);
      if (time !== null && !byHash.has(node.hash)) {
        byHash.set(node.hash, { time, contributorId: node.author?.contributorId ?? null });
      }
    }
  }
  return Array.from(byHash.values());
}

/** Ends the range at the given time at the latest; metrics of a commit cannot be based on later commits. */
export function capTimeRange(range: TimeRange, latest: number | null): TimeRange {
  if (latest === null) {
    return range;
  }
  const to = Math.min(range.to, latest);
  return { from: Math.min(range.from, to), to };
}

export const useSocialMetricsStore = create<SocialMetricsState>((set, get) => {
  const scheduleUpdate = () => {
    cancelScheduledUpdate();
    if (get().selectedContributorIds.size === 0) {
      // Nothing to request; the metrics on screen stay those of the last selection
      latestRequest++;
      set({ status: 'ready' });
      return;
    }
    set({ status: 'updating' });
    scheduledUpdate = setTimeout(() => {
      scheduledUpdate = undefined;
      void get().updateSocialMetrics();
    }, SOCIAL_METRICS_UPDATE_DELAY_MS);
  };

  return {
    ...EMPTY_STATE,

    loadForSelection: async (repositoryName, commits) => {
      if (commits.length === 0) {
        get().reset();
        return false;
      }

      cancelScheduledUpdate();
      const request = ++latestRequest;
      set({ status: 'loading', _loadedMetrics: null, _lastSelection: { repositoryName, commits } });

      // determine latest selected commit
      const repoNameCommitTreeMap = useEvolutionDataRepositoryStore.getState()._repoNameCommitTreeMap;
      const sorted = sortSelectedCommitsForComparison(repoNameCommitTreeMap, repositoryName, commits);
      const commit = sorted[sorted.length - 1].commitId;
      const tree = repoNameCommitTreeMap.get(repositoryName);
      const commitTime = findCommitTime(tree, commit);

      try {
        const [contributorsResponse, dtos] = await Promise.all([
          fetchContributors(repositoryName),
          fetchSocialMetrics(repositoryName, commit, commitTime === null ? undefined : { to: commitTime }),
        ]);
        if (request !== latestRequest) {
          return false;
        }

        set({
          status: 'ready',
          repositoryName,
          commit,
          commitTime,
          contributors: contributorsResponse.contributors,
          availableTimeRange: capTimeRange(contributorsResponse.timeRange, commitTime),
          commitActivity: collectCommitActivity(tree),
          selectedContributorIds: new Set(contributorsResponse.contributors.map((c) => c.contributorId)),
          selectedTimeRange: null,
          _loadedMetrics: dtos,
        });
        return true;
      } catch (e) {
        if (request === latestRequest) {
          set({ ...EMPTY_STATE, status: 'failed', _lastSelection: { repositoryName, commits } });
        }
        console.error(`Failed to fetch social metrics for repoName: ${repositoryName}, reason: ${e}`);
        return false;
      }
    },

    applyLoadedMetrics: ({ render }) => {
      const { repositoryName, _loadedMetrics } = get();
      if (!repositoryName || !_loadedMetrics) {
        return false;
      }

      if (render) {
        get()._applyAndRender(_loadedMetrics);
      } else {
        invalidateBuildingMetricBoundsCache();
        useEvolutionDataRepositoryStore.getState().applySocialMetrics(_loadedMetrics);
      }
      return true;
    },

    updateSocialMetrics: async () => {
      const { repositoryName, commit, commitTime, contributors, selectedContributorIds, selectedTimeRange } = get();
      if (!repositoryName || !commit) {
        return;
      }

      cancelScheduledUpdate();
      const request = ++latestRequest;
      set({ status: 'updating' });

      const allSelected = selectedContributorIds.size === contributors.length;
      const to = selectedTimeRange?.to ?? commitTime ?? undefined;
      try {
        const dtos = await fetchSocialMetrics(repositoryName, commit, {
          from: selectedTimeRange?.from,
          // The end of a selected day may lie after the commit
          to: to !== undefined && commitTime !== null ? Math.min(to, commitTime) : to,
          contributorIds: allSelected ? undefined : Array.from(selectedContributorIds),
        });
        if (request !== latestRequest) {
          return;
        }
        set({ status: 'ready' });
        get()._applyAndRender(dtos);
      } catch (e) {
        if (request === latestRequest) {
          set({ status: 'failed' });
        }
        console.error(`Failed to update social metrics for repoName: ${repositoryName}, reason: ${e}`);
      }
    },

    retry: async () => {
      const { commit, _lastSelection } = get();
      if (commit) {
        await get().updateSocialMetrics();
        return;
      }
      if (!_lastSelection) {
        return;
      }
      const loaded = await get().loadForSelection(_lastSelection.repositoryName, _lastSelection.commits);
      const hasStructure = useEvolutionDataRepositoryStore.getState().getRepoNameToFlatLandscapeMap().size > 0;
      if (loaded && hasStructure) {
        get().applyLoadedMetrics({ render: true });
      }
    },

    setSelectedContributorIds: (ids) => {
      set({ selectedContributorIds: ids });
      scheduleUpdate();
    },
    setSelectedTimeRange: (range) => {
      set({ selectedTimeRange: range });
      scheduleUpdate();
    },
    reset: () => {
      cancelScheduledUpdate();
      latestRequest++;
      set(EMPTY_STATE);
    },

    _applyAndRender: (dtos) => {
      const { repositoryName } = get();
      if (!repositoryName) {
        return;
      }

      invalidateBuildingMetricBoundsCache();

      useEvolutionDataRepositoryStore.getState().applySocialMetrics(dtos);

      // Rendering the landscape updates its models, which the bounds of the heatmap metric follow.
      useRenderingServiceStore.getState().refreshCurrentEvolutionLandscape();
    },
  };
});
