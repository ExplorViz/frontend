import { SelectedCommit } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { create } from 'zustand';

/**
 * What is polled for Timestamps. The polling itself is done by `useTimestampPolling`
 * for as long as the visualization is shown.
 */
interface TimestampPollingState {
  /** Granularity of timestamps in milliseconds */
  bucketSize: number;

  /**
   * The commits whose Timestamps are polled; without commits, Timestamps are polled regardless of commit.
   * Kept while polling is stopped, and null until polling was started.
   */
  polledCommits: SelectedCommit[] | null;
  isPolling: boolean;

  /** Counts how often polling was started or stopped. Polls of an earlier run no longer report Timestamps. */
  pollingRun: number;

  newestCommitAutoSelectedForLandscapeToken: string | null;

  startPolling: (commits: SelectedCommit[]) => void;
  stopPolling: () => void;
  /** Discards the known Timestamps and polls them anew, e.g. with another bucket size. */
  restartPolling: () => void;
  resetState: () => void;
  setBucketSize: (value: number) => void;
}

export const useTimestampPollingStore = create<TimestampPollingState>((set, get) => ({
  bucketSize: 10000,
  polledCommits: null,
  isPolling: false,
  pollingRun: 0,
  newestCommitAutoSelectedForLandscapeToken: null,

  startPolling: (commits) => {
    set({ polledCommits: commits, isPolling: true, pollingRun: get().pollingRun + 1 });
  },

  stopPolling: () => {
    set({ isPolling: false, pollingRun: get().pollingRun + 1 });
  },

  restartPolling: () => {
    get().stopPolling();
    useTimestampRepositoryStore.getState().resetState();
    get().startPolling(get().polledCommits ?? []);
  },

  resetState: () => {
    get().stopPolling();
    set({
      polledCommits: null,
      newestCommitAutoSelectedForLandscapeToken: null,
    });
  },

  setBucketSize: (value) => set({ bucketSize: value }),
}));
