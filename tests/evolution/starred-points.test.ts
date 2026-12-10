// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  EMPTY_LANDSCAPE_STARS,
  findCommitStar,
  findTimestampForStar,
  findTimestampStar,
  useStarredPointsStore,
} from 'explorviz-frontend/src/stores/evolution/starred-points';
import { buildBranchChartSeries } from 'explorviz-frontend/src/utils/evolution-data-helpers';
import {
  normalizeCommitNode,
  type Branch,
  type CommitNode,
} from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import type { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';

const LANDSCAPE = 'landscape-a';
const OTHER_LANDSCAPE = 'landscape-b';
const SECOND = 1_000_000_000n;

const timestamp = (fromSeconds: number, lengthSeconds = 10): Timestamp => ({
  fromUnixNano: BigInt(fromSeconds) * SECOND,
  toUnixNano: BigInt(fromSeconds + lengthSeconds) * SECOND,
  traceIds: [],
  spanCount: 1,
});

const starsOf = (landscape = LANDSCAPE) =>
  useStarredPointsStore.getState().landscapes[landscape] ?? EMPTY_LANDSCAPE_STARS;

beforeEach(() => {
  useStarredPointsStore.setState({ landscapes: {} });
});

describe('starred commits', () => {
  const commit = { repoName: 'repo', branchName: 'main', commitHash: 'abc123' };

  it('are kept per Landscape and starred only once', () => {
    const { starCommit } = useStarredPointsStore.getState();

    starCommit(LANDSCAPE, commit, '  regression starts here ');
    starCommit(LANDSCAPE, commit, 'ignored');

    expect(starsOf().commits).toHaveLength(1);
    expect(findCommitStar(starsOf(), 'repo', 'abc123')?.note).toBe('regression starts here');
    expect(findCommitStar(starsOf(OTHER_LANDSCAPE), 'repo', 'abc123')).toBeUndefined();
  });

  it('tell commits of different repositories apart', () => {
    useStarredPointsStore.getState().starCommit(LANDSCAPE, commit);

    expect(findCommitStar(starsOf(), 'other-repo', 'abc123')).toBeUndefined();
  });

  it('have notes that can be changed, and can be unstarred', () => {
    const { starCommit, setCommitNote, unstarCommit } = useStarredPointsStore.getState();

    starCommit(LANDSCAPE, commit);
    setCommitNote(LANDSCAPE, 'repo', 'abc123', 'release');
    expect(findCommitStar(starsOf(), 'repo', 'abc123')?.note).toBe('release');

    unstarCommit(LANDSCAPE, 'repo', 'abc123');
    expect(useStarredPointsStore.getState().landscapes[LANDSCAPE]).toBeUndefined();
  });

  it('does not create a star when a note is set on an unstarred commit', () => {
    useStarredPointsStore.getState().setCommitNote(LANDSCAPE, 'repo', 'abc123', 'note');

    expect(starsOf().commits).toEqual([]);
  });
});

describe('starred Timestamps', () => {
  const commitId = 'cross-commit';

  it('match the loaded Timestamp that contains them, whatever the bucket size', () => {
    useStarredPointsStore.getState().starTimestamp(LANDSCAPE, { commitId, ...timestamp(20) }, 'spike');

    expect(findTimestampStar(starsOf(), commitId, timestamp(20))?.note).toBe('spike');
    // Bucket size changed from 10 s to 60 s
    expect(findTimestampStar(starsOf(), commitId, timestamp(0, 60))?.note).toBe('spike');
    expect(findTimestampStar(starsOf(), commitId, timestamp(30))).toBeUndefined();
    expect(findTimestampStar(starsOf(), 'other-commit', timestamp(20))).toBeUndefined();

    const [star] = starsOf().timestamps;
    expect(findTimestampForStar(star, [timestamp(0), timestamp(10), timestamp(20)])).toEqual(timestamp(20));
    expect(findTimestampForStar(star, [timestamp(30)])).toBeUndefined();
  });

  it('are not starred twice for the same Timestamp', () => {
    const { starTimestamp } = useStarredPointsStore.getState();

    starTimestamp(LANDSCAPE, { commitId, ...timestamp(20) });
    starTimestamp(LANDSCAPE, { commitId, ...timestamp(20) });

    expect(starsOf().timestamps).toHaveLength(1);
  });

  it('are all removed when unstarring a Timestamp that contains several of them', () => {
    const { starTimestamp, unstarTimestamp } = useStarredPointsStore.getState();
    starTimestamp(LANDSCAPE, { commitId, ...timestamp(0) });
    starTimestamp(LANDSCAPE, { commitId, ...timestamp(20) });
    starTimestamp(LANDSCAPE, { commitId, ...timestamp(70) });

    unstarTimestamp(LANDSCAPE, { commitId, ...timestamp(0, 60) });

    expect(starsOf().timestamps.map((star) => star.fromUnixNano)).toEqual([(70n * SECOND).toString()]);
  });

  it('can be unstarred one by one and get notes', () => {
    const { starTimestamp, unstarTimestampStar, setTimestampNote } = useStarredPointsStore.getState();
    starTimestamp(LANDSCAPE, { commitId, ...timestamp(0) });
    starTimestamp(LANDSCAPE, { commitId, ...timestamp(20) });

    setTimestampNote(LANDSCAPE, { commitId, ...timestamp(20) }, 'deploy');
    unstarTimestampStar(LANDSCAPE, commitId, '0');

    expect(starsOf().timestamps).toHaveLength(1);
    expect(starsOf().timestamps[0].note).toBe('deploy');
  });
});

describe('commit chart filtered to starred commits', () => {
  const commit = (hash: string) =>
    normalizeCommitNode({ hash, hasAccumulatedMetrics: true, metrics: { sloc: 1 } } as CommitNode);
  const branch: Branch = {
    name: 'main',
    branchPoint: { name: 'NONE', commit: '' },
    commits: [commit('a'), commit('b'), commit('c')],
  };

  it('shows only the starred commits and keeps their place in the branch', () => {
    const series = buildBranchChartSeries(branch, 'equidistant', 'sloc', { commitHashes: new Set(['a', 'c']) });

    expect(series.commits.map((node) => node.hash)).toEqual(['a', 'c']);
    expect(series.originalIndices).toEqual([0, 2]);
  });

  it('shows all commits without the filter', () => {
    expect(buildBranchChartSeries(branch, 'equidistant', 'sloc').commits).toHaveLength(3);
  });
});
