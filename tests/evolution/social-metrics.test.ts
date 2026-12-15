import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContributorDto, SocialMetricDto } from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { binActivity, describeSocialMetricsFilter } from 'explorviz-frontend/src/utils/landscape/social-metrics';

const requests = vi.hoisted(() => ({ fetchContributors: vi.fn(), fetchSocialMetrics: vi.fn() }));
const refreshCurrentEvolutionLandscape = vi.hoisted(() => vi.fn());

vi.mock('explorviz-frontend/src/utils/evolution/evolution-requests', () => requests);
vi.mock('explorviz-frontend/src/stores/rendering-service', () => ({
  useRenderingServiceStore: { getState: () => ({ refreshCurrentEvolutionLandscape }) },
}));

const { capTimeRange, SOCIAL_METRICS_UPDATE_DELAY_MS, useSocialMetricsStore } =
  await import('explorviz-frontend/src/stores/evolution/social-metrics');
const { useEvolutionDataRepositoryStore } =
  await import('explorviz-frontend/src/stores/repos/evolution-data-repository');

const DAY = 24 * 60 * 60 * 1000;

describe('describing the filter of a social metric', () => {
  const unfiltered = { selectedContributorCount: 12, contributorCount: 12, timeRange: null };

  it('is empty without a filter, or for a metric that is not social', () => {
    expect(describeSocialMetricsFilter('commitCount', unfiltered)).toBeNull();
    expect(describeSocialMetricsFilter('lineCount', { ...unfiltered, selectedContributorCount: 3 })).toBeNull();
  });

  it('names the selected contributors and the time frame', () => {
    const description = describeSocialMetricsFilter('commitCount', {
      selectedContributorCount: 3,
      contributorCount: 12,
      timeRange: { from: Date.UTC(2025, 2, 3), to: Date.UTC(2025, 5, 1) },
    });
    expect(description).toBe('3 of 12 contributors · Mar 3, 2025 – Jun 1, 2025');
  });

  it('leaves out the selections the metric ignores', () => {
    const filter = { selectedContributorCount: 3, contributorCount: 12, timeRange: { from: 0, to: DAY } };
    expect(describeSocialMetricsFilter('knowledgeSilo', filter)).toBe('Jan 1, 1970 – Jan 2, 1970');
    expect(describeSocialMetricsFilter('reviewFriction', filter)).toBeNull();
  });
});

describe('binning activity', () => {
  it('counts the points of the range, the last one in the last bin', () => {
    const bins = binActivity([0, 1, 5, 9, 10, 11, -1], { from: 0, to: 10 }, 2);
    expect(bins.map((b) => b.count)).toEqual([2, 3]);
  });
});

describe('capping the time frame at the commit', () => {
  it('ends the range at the commit, which may lie before its start', () => {
    expect(capTimeRange({ from: 10, to: 100 }, 50)).toEqual({ from: 10, to: 50 });
    expect(capTimeRange({ from: 10, to: 100 }, 5)).toEqual({ from: 5, to: 5 });
    expect(capTimeRange({ from: 10, to: 100 }, null)).toEqual({ from: 10, to: 100 });
  });
});

describe('the social metrics store', () => {
  const commitTime = Date.UTC(2025, 0, 10);
  const contributors: ContributorDto[] = [1, 2, 3].map((id) => ({
    contributorId: id,
    gitUsername: `dev${id}`,
    githubLogin: null,
    email: null,
    avatarUrl: null,
    commitCount: id,
    isCore: id === 3,
  }));
  const metrics = (path: string): SocialMetricDto[] => [{ fileRevisionId: 1, filePath: path, metrics: {} }];
  const applySocialMetrics = vi.fn();

  beforeEach(async () => {
    useEvolutionDataRepositoryStore.setState({
      applySocialMetrics,
      _repoNameCommitTreeMap: new Map([
        [
          'repo',
          {
            name: 'repo',
            branches: [
              {
                name: 'main',
                branchPoint: { name: 'NONE', commit: '' },
                commits: [
                  { hash: 'a', commitDate: new Date(commitTime - DAY).toISOString(), author: { contributorId: 1 } },
                  { hash: 'b', commitDate: new Date(commitTime).toISOString(), author: { contributorId: 2 } },
                ],
              },
            ],
          },
        ],
      ]),
    });
    requests.fetchContributors.mockResolvedValue({
      contributors,
      timeRange: { from: commitTime - 30 * DAY, to: commitTime + 30 * DAY },
    });
    requests.fetchSocialMetrics.mockResolvedValue(metrics('initial'));
    await useSocialMetricsStore.getState().loadForSelection('repo', [{ commitId: 'b', branchName: 'main' }]);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    useSocialMetricsStore.getState().reset();
  });

  it('ends the history at the selected commit', () => {
    const state = useSocialMetricsStore.getState();
    expect(state.status).toBe('ready');
    expect(state.availableTimeRange).toEqual({ from: commitTime - 30 * DAY, to: commitTime });
    expect(requests.fetchSocialMetrics).toHaveBeenCalledWith('repo', 'b', { to: commitTime });
    expect(state.commitActivity).toEqual([
      { time: commitTime - DAY, contributorId: 1 },
      { time: commitTime, contributorId: 2 },
    ]);
  });

  it('requests the metrics once for quick changes of the selection', async () => {
    requests.fetchSocialMetrics.mockClear();
    const { setSelectedContributorIds, setSelectedTimeRange } = useSocialMetricsStore.getState();

    setSelectedContributorIds(new Set([1, 2]));
    setSelectedTimeRange({ from: commitTime - 5 * DAY, to: commitTime + DAY });
    expect(useSocialMetricsStore.getState().status).toBe('updating');

    await vi.advanceTimersByTimeAsync(SOCIAL_METRICS_UPDATE_DELAY_MS);
    expect(requests.fetchSocialMetrics).toHaveBeenCalledTimes(1);
    // The end of the selected day lies after the commit
    expect(requests.fetchSocialMetrics).toHaveBeenCalledWith('repo', 'b', {
      from: commitTime - 5 * DAY,
      to: commitTime,
      contributorIds: [1, 2],
    });
    expect(useSocialMetricsStore.getState().status).toBe('ready');
  });

  it('drops a response that arrives after a newer one was requested', async () => {
    let answerFirst!: (dtos: SocialMetricDto[]) => void;
    requests.fetchSocialMetrics
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce(metrics('second'));
    applySocialMetrics.mockClear();

    const first = useSocialMetricsStore.getState().updateSocialMetrics();
    await useSocialMetricsStore.getState().updateSocialMetrics();
    answerFirst(metrics('first'));
    await first;

    expect(applySocialMetrics).toHaveBeenCalledTimes(1);
    expect(applySocialMetrics).toHaveBeenCalledWith(metrics('second'));
    expect(useSocialMetricsStore.getState().status).toBe('ready');
  });

  it('reports a failed update and repeats it on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    requests.fetchSocialMetrics.mockRejectedValueOnce(new Error('offline'));

    await useSocialMetricsStore.getState().updateSocialMetrics();
    expect(useSocialMetricsStore.getState().status).toBe('failed');

    await useSocialMetricsStore.getState().retry();
    expect(useSocialMetricsStore.getState().status).toBe('ready');
  });

  it('keeps the selection of a failed load, to load it again on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    requests.fetchContributors.mockRejectedValueOnce(new Error('offline'));

    await useSocialMetricsStore.getState().loadForSelection('repo', [{ commitId: 'a', branchName: 'main' }]);
    expect(useSocialMetricsStore.getState()).toMatchObject({ status: 'failed', contributors: [] });

    await useSocialMetricsStore.getState().retry();
    expect(useSocialMetricsStore.getState()).toMatchObject({ status: 'ready', commit: 'a' });
  });
});
