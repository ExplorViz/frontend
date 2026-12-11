// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import useTimestampPolling from 'explorviz-frontend/src/hooks/useTimestampPolling';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { pollIntervalMs, pollTimestampsNow } from 'explorviz-frontend/src/utils/landscape/timestamp-polling';
import 'explorviz-frontend/tests/setup-dom';

const TIMESTAMP = { fromUnixNano: '1000', toUnixNano: '2000', traceIds: [], spanCount: 1 };
const COMMIT = { commitId: 'abc', branchName: 'main' } as any;

const polling = () => useTimestampPollingStore.getState();
const reported = vi.fn();
let answers: ((timestamps: unknown[]) => void)[];
/** What each report to the Timestamp repository told about the commits. */
const reports = () => reported.mock.calls.map(([commitToTimestamps]) => commitToTimestamps);
const requests = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url));

/** Lets the service answer the oldest open request. */
async function answer(timestamps: unknown[] = [TIMESTAMP]) {
  await act(async () => {
    answers.shift()!(timestamps);
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  answers = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url: URL, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          answers.push((timestamps) => resolve(new Response(JSON.stringify(timestamps))));
        })
    )
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
  useSnapshotTokenStore.setState({ snapshotSelected: false });
  useLandscapeTokenStore.setState({ token: { value: 'shop' } as any });
  useCommitTreeStateStore.setState({ getSelectedCommits: () => new Map([['shop', [COMMIT]]]) });
  useTimestampRepositoryStore.setState({ timestampPollingCallback: reported });
});

afterEach(() => {
  act(() => polling().resetState());
  polling().setBucketSize(10_000);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('polls when polling is started, and then every ten seconds', async () => {
  renderHook(() => useTimestampPolling());
  expect(fetch).not.toHaveBeenCalled();

  act(() => polling().startPolling([]));
  expect(requests()).toEqual([expect.stringContaining('/v3/landscapes/shop/timestamps?size=10000')]);

  await answer();
  expect(reports()).toEqual([new Map([['cross-commit', [{ ...TIMESTAMP, fromUnixNano: 1000n, toUnixNano: 2000n }]]])]);

  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('polls every second when the bucket size is one second', async () => {
  renderHook(() => useTimestampPolling());
  act(() => polling().setBucketSize(1_000));
  act(() => polling().startPolling([]));
  await answer();

  await act(() => vi.advanceTimersByTimeAsync(1_000));
  expect(fetch).toHaveBeenCalledTimes(2);
  await answer();

  await act(() => vi.advanceTimersByTimeAsync(1_000));
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('polls no more often than every second, and no less often than every ten seconds', () => {
  expect(pollIntervalMs(50)).toBe(1_000);
  expect(pollIntervalMs(5_000)).toBe(5_000);
  expect(pollIntervalMs(3_600_000)).toBe(10_000);
});

it('waits for the answer of a poll before polling again', async () => {
  renderHook(() => useTimestampPolling());
  act(() => polling().setBucketSize(1_000));
  act(() => polling().startPolling([]));

  await act(() => vi.advanceTimersByTimeAsync(3_000));
  expect(fetch).toHaveBeenCalledTimes(1);

  await answer();
  await act(() => vi.advanceTimersByTimeAsync(1_000));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('polls the Timestamps of each selected commit', async () => {
  renderHook(() => useTimestampPolling());

  act(() => polling().startPolling([COMMIT]));
  await answer();

  expect(requests()[0]).toContain('commit=abc');
  expect(reports()).toEqual([new Map([['abc', [expect.objectContaining({ fromUnixNano: 1000n })]]])]);
});

it('stops polling, and does not report what was asked for before', async () => {
  renderHook(() => useTimestampPolling());
  act(() => polling().startPolling([]));
  const [openRequest] = answers;

  act(() => polling().stopPolling());
  await act(async () => {
    openRequest([TIMESTAMP]);
    await vi.advanceTimersByTimeAsync(30_000);
  });

  expect(fetch).toHaveBeenCalledTimes(1);
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(reported).not.toHaveBeenCalled();
});

it('does not report the Timestamps of the polling that a restart replaced', async () => {
  renderHook(() => useTimestampPolling());
  act(() => polling().startPolling([]));
  const [replacedRequest] = answers;

  act(() => polling().startPolling([COMMIT]));
  await act(async () => {
    replacedRequest([TIMESTAMP]);
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(reported).not.toHaveBeenCalled();

  answers.shift();
  await answer();
  expect(reports()).toEqual([new Map([['abc', [expect.anything()]]])]);
});

it('stops polling when the visualization is left', async () => {
  const { unmount } = renderHook(() => useTimestampPolling());
  act(() => polling().startPolling([]));

  unmount();
  await vi.advanceTimersByTimeAsync(30_000);

  expect(fetch).toHaveBeenCalledTimes(1);
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true);
});

it('does not poll while a Snapshot is shown', () => {
  useSnapshotTokenStore.setState({ snapshotSelected: true });
  renderHook(() => useTimestampPolling());

  act(() => polling().startPolling([]));

  expect(fetch).not.toHaveBeenCalled();
});

it('polls on demand what was polled last, also while polling is stopped', async () => {
  act(() => polling().startPolling([COMMIT]));
  act(() => polling().stopPolling());

  const polled = pollTimestampsNow();
  await answer();
  await polled;

  expect(requests()[0]).toContain('commit=abc');
  expect(reported).toHaveBeenCalledTimes(1);
});
