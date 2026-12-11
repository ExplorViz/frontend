import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { SelectedCommit, useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import {
  DebugSnapshot,
  useDebugSnapshotRepositoryStore,
} from 'explorviz-frontend/src/stores/repos/debug-snapshot-repository';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/schemes/evolution-data';
import { isTimestamp, Timestamp } from 'explorviz-frontend/src/schemes/timestamp';
import {
  applyNewestCommitSelectionToState,
  markNewestCommitAutoSelectedForCurrentLandscape,
} from 'explorviz-frontend/src/utils/code-analysis/code-analysis-reload';
import { getTelemetryServiceUrl } from 'explorviz-frontend/src/utils/landscape/landscape-requests';

const telemetryService = getTelemetryServiceUrl();
const vsCodeService = import.meta.env.VITE_VSCODE_SERV_URL;

/** Emitted whenever the regular polling (not a manual poll) asks for Timestamps. */
export const TIMESTAMP_POLLING_START_EVENT = 'timestamp_polling_start';

/** A request that hangs must not be waited for indefinitely, as no further poll is started until it is answered. */
const POLL_REQUEST_TIMEOUT_MS = 30 * 1000;

const MIN_POLL_INTERVAL_MS = 1000;
const MAX_POLL_INTERVAL_MS = 10 * 1000;

/**
 * How long to wait between two polls: a new Timestamp can appear once per bucket, so that is how often
 * is polled, but at most every second (for tiny buckets) and at least every ten seconds (so that large
 * buckets that are still filling stay up to date).
 */
export function pollIntervalMs(bucketSizeMs: number): number {
  return Math.min(MAX_POLL_INTERVAL_MS, Math.max(MIN_POLL_INTERVAL_MS, bucketSizeMs));
}

/**
 * Asks for the Timestamps that are newer than the known ones and reports them to the Timestamp repository.
 *
 * Nothing is reported once the polling run `run` is over (polling was stopped or started anew since) or
 * `signal` is aborted, so that Timestamps of a previous landscape, commits or bucket size are not shown.
 */
export async function pollTimestamps(commits: SelectedCommit[], run: number, signal?: AbortSignal): Promise<void> {
  if (useSnapshotTokenStore.getState().snapshotSelected) {
    return;
  }

  const isCurrent = () => !signal?.aborted && useTimestampPollingStore.getState().pollingRun === run;

  const report = (commitToTimestampMap: Map<string, Timestamp[]>, timestampsForDebugSnapshots?: Timestamp[]) => {
    if (isCurrent()) {
      useTimestampRepositoryStore
        .getState()
        .timestampPollingCallback(commitToTimestampMap, timestampsForDebugSnapshots);
    }
  };

  const timestampRepository = useTimestampRepositoryStore.getState();
  const polledCommitToTimestampMap: Map<string, Timestamp[]> = new Map();

  if (commits.length > 0) {
    for (const selectedCommit of commits) {
      const newestLocalTimestamp = timestampRepository.getLatestTimestamp(selectedCommit.commitId);

      try {
        const timestamps = await requestTimestamps(selectedCommit, newestLocalTimestamp, signal);
        polledCommitToTimestampMap.set(selectedCommit.commitId, timestamps);
      } catch (error) {
        if (isCurrent()) {
          console.error(`Error on fetch of timestamps: ${error}`);
          polledCommitToTimestampMap.set(selectedCommit.commitId, []);
        }
      }

      if (!isCurrent()) {
        return;
      }
    }
    report(polledCommitToTimestampMap);
    return;
  }

  // No commit selected -> get all runtime behavior regardless of commit
  const newestLocalTimestamp = timestampRepository.getLatestTimestamp(CROSS_COMMIT_IDENTIFIER);
  const newestDebugSnapshotTimestamp = timestampRepository.getLatestDebugSnapshotTimestamp();

  let switchedToNewestCommit = false;
  try {
    const timestamps = await requestTimestamps(undefined, newestLocalTimestamp, signal);
    polledCommitToTimestampMap.set(CROSS_COMMIT_IDENTIFIER, timestamps);

    // If initial runtime fetch is empty, prefer newest commit view if available.
    if (
      isCurrent() &&
      !newestLocalTimestamp &&
      timestamps.length === 0 &&
      useCommitTreeStateStore.getState().getSelectedCommits().size === 0 &&
      useTimestampPollingStore.getState().newestCommitAutoSelectedForLandscapeToken !==
        useLandscapeTokenStore.getState().token?.value
    ) {
      switchedToNewestCommit = await selectNewestCommit();
    }
  } catch (error) {
    if (isCurrent()) {
      console.error(`Error on fetch of timestamps: ${error}`);
      report(new Map([[CROSS_COMMIT_IDENTIFIER, []]]));
    }
  }

  if (switchedToNewestCommit || !isCurrent()) {
    return;
  }

  // Snapshots are for debug landscapes only. Notice that we do not support the selection of commits at the moment
  // (TODO: future work), therefore they are polled only if no commit is selected.
  const landscapeToken = useLandscapeTokenStore.getState().token;
  if (!landscapeToken?.isRequestedFromVSCodeExtension) {
    report(polledCommitToTimestampMap);
    return;
  }

  let debugSnapshots: DebugSnapshot[];
  try {
    debugSnapshots = await requestDebugSnapshots(landscapeToken.value, newestDebugSnapshotTimestamp, signal);
  } catch (error) {
    if (isCurrent()) {
      console.error(`Error on fetch of debug snapshot timestamps: ${error}`);
      report(polledCommitToTimestampMap);
    }
    return;
  }

  if (!isCurrent()) {
    return;
  }
  useDebugSnapshotRepositoryStore.getState().saveDebugSnapshots(landscapeToken.value, debugSnapshots);
  report(
    polledCommitToTimestampMap,
    debugSnapshots.map((debugSnapshot) => debugSnapshot.timestamp)
  );
}

/**
 * Polls once, outside the regular interval, what was polled last (also while polling is stopped).
 * Resolves when the Timestamps are reported; failures are logged.
 */
export async function pollTimestampsNow(): Promise<void> {
  const { polledCommits, pollingRun } = useTimestampPollingStore.getState();
  if (!polledCommits) {
    return;
  }
  try {
    await pollTimestamps(polledCommits, pollingRun);
  } catch (error) {
    console.error(error);
  }
}

async function selectNewestCommit(): Promise<boolean> {
  if (!applyNewestCommitSelectionToState()) {
    return false;
  }

  await useRenderingServiceStore.getState().triggerRenderingForSelectedCommits();
  markNewestCommitAutoSelectedForCurrentLandscape();
  return true;
}

function requestInit(signal: AbortSignal | undefined): RequestInit {
  const timeout = AbortSignal.timeout(POLL_REQUEST_TIMEOUT_MS);
  return {
    headers: {
      Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
    },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  };
}

async function requestTimestamps(
  commit: SelectedCommit | undefined,
  newestLocalTimestamp: Timestamp | undefined,
  signal: AbortSignal | undefined
): Promise<Timestamp[]> {
  const landscapeToken = useLandscapeTokenStore.getState().token;
  if (!landscapeToken) {
    throw new Error('No landscape token selected');
  }

  const url = new URL(`${telemetryService}/v3/landscapes/${landscapeToken.value}/timestamps`);

  if (commit) {
    url.searchParams.set('commit', commit.commitId);
  }

  if (newestLocalTimestamp) {
    url.searchParams.set('newest', newestLocalTimestamp.fromUnixNano.toString());
  }

  url.searchParams.set('size', useTimestampPollingStore.getState().bucketSize.toString());

  const response = await fetch(url, requestInit(signal));
  if (!response.ok) {
    throw new Error(`Non-ok response status ${response.status}`);
  }

  const receivedTimestamps = JSON.parse(await response.text(), (k, v) => {
    return k === 'fromUnixNano' || k === 'toUnixNano' ? BigInt(v) : v;
  });
  if (!Array.isArray(receivedTimestamps) || !receivedTimestamps.every(isTimestamp)) {
    throw new Error(`JSON fails type guard ${isTimestamp.name}`);
  }

  return receivedTimestamps;
}

async function requestDebugSnapshots(
  landscapeToken: string,
  newestLocalTimestamp: Timestamp | undefined,
  signal: AbortSignal | undefined
): Promise<DebugSnapshot[]> {
  let url = `${vsCodeService}/savepoints/${landscapeToken}`;

  if (newestLocalTimestamp) {
    url += `?newest=${newestLocalTimestamp.fromUnixNano}`;
  }

  const response = await fetch(url, requestInit(signal));
  if (!response.ok) {
    throw new Error(`Non-ok response status ${response.status}`);
  }
  return (await response.json()) as DebugSnapshot[];
}
