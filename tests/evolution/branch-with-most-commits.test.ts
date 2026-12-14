import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Branch, CommitNode } from 'explorviz-frontend/src/schemes/evolution-data';
import { getBranchWithMostCommits } from 'explorviz-frontend/src/utils/evolution/commits';

function branch(name: string, commitCount: number, analyzed = true): Branch {
  const commits: CommitNode[] = Array.from({ length: commitCount }, (_, index) => ({
    hash: `${name}-${index}`,
    hasAccumulatedMetrics: analyzed,
    ...(analyzed && { metrics: { loc: index } }),
  }));
  return { name, branchPoint: { name: 'NONE', commit: '' }, commits };
}

test('picks the branch with the most commits', () => {
  const branches = [branch('feature', 2), branch('main', 5), branch('topic', 3)];
  assert.equal(getBranchWithMostCommits({ branches })?.name, 'main');
});

test('picks the branch listed first among branches with equally many commits', () => {
  const branches = [branch('a', 4), branch('b', 4)];
  assert.equal(getBranchWithMostCommits({ branches })?.name, 'a');
});

test('ignores branches without analyzed commits', () => {
  const branches = [branch('pending', 9, false), branch('main', 2)];
  assert.equal(getBranchWithMostCommits({ branches })?.name, 'main');
  assert.equal(getBranchWithMostCommits({ branches: [branch('pending', 9, false)] }), undefined);
  assert.equal(getBranchWithMostCommits(undefined), undefined);
});
