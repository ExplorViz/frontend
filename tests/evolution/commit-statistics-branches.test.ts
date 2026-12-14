import assert from 'node:assert/strict';
import { test } from 'vitest';
import { RepoNameCommitTreeMap } from 'explorviz-frontend/src/schemes/evolution-data';
import { getCommitsForReposAndBranches } from 'explorviz-frontend/src/utils/evolution/commit-statistics';

const NO_BRANCH_POINT = { name: 'NONE', commit: '' };

const TREES: RepoNameCommitTreeMap = new Map([
  [
    'repo-a',
    {
      name: 'repo-a',
      branches: [
        { name: 'main', branchPoint: NO_BRANCH_POINT, commits: [{ hash: 'a1' }, { hash: 'a2' }] },
        // Older data may list a commit on several branches
        { name: 'feature', branchPoint: NO_BRANCH_POINT, commits: [{ hash: 'a2' }, { hash: 'a3' }] },
        { name: 'empty', branchPoint: NO_BRANCH_POINT, commits: [] },
      ],
    },
  ],
  [
    'repo-b',
    {
      name: 'repo-b',
      branches: [{ name: 'main', branchPoint: NO_BRANCH_POINT, commits: [{ hash: 'b1' }] }],
    },
  ],
]);

const hashes = (excluded: Map<string, Set<string>>, repoNames = ['repo-a', 'repo-b']) =>
  getCommitsForReposAndBranches(TREES, repoNames, excluded).map((commit) => commit.hash);

test('includes the commits of all branches by default, each commit once', () => {
  assert.deepEqual(hashes(new Map()), ['a1', 'a2', 'a3', 'b1']);
});

test('leaves out the commits of deselected branches of only their repository', () => {
  assert.deepEqual(hashes(new Map([['repo-a', new Set(['main'])]])), ['a2', 'a3', 'b1']);
  assert.deepEqual(hashes(new Map([['repo-a', new Set(['main', 'feature'])]])), ['b1']);
});

test('includes only the selected repositories', () => {
  assert.deepEqual(hashes(new Map(), ['repo-b']), ['b1']);
  assert.deepEqual(hashes(new Map(), []), []);
});
