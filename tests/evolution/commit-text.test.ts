import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CommitTree, normalizeCommitNode } from 'explorviz-frontend/src/schemes/evolution-data';
import {
  commitMatchesSearch,
  getCommitSubject,
  searchCommitsInRepository,
} from 'explorviz-frontend/src/utils/evolution/commits';

test('the subject is the first line of the message', () => {
  assert.equal(getCommitSubject('Fix the build\n\nThe body explains why.\n'), 'Fix the build');
});

test('missing and blank messages have no subject', () => {
  assert.equal(getCommitSubject(undefined), undefined);
  assert.equal(getCommitSubject('  \n\n'), undefined);
});

test('long subjects are cut off with an ellipsis', () => {
  assert.equal(getCommitSubject('Add anchor option to building metric mapping', 10), 'Add ancho…');
  assert.equal(getCommitSubject('Short', 10), 'Short');
});

test('normalizing a commit keeps its message', () => {
  assert.equal(normalizeCommitNode({ hash: 'a', message: 'Fix the build\n' }).message, 'Fix the build\n');
  assert.equal(normalizeCommitNode({ hash: 'a', message: '' }).message, undefined);
});

test('commit tree searches match the hash or the message, ignoring case', () => {
  const commit = { hash: '57a638978abc', message: 'Add anchor option\n\nFor building metric mapping' };
  assert.ok(commitMatchesSearch(commit, '57a63'));
  assert.ok(commitMatchesSearch(commit, '  ANCHOR '));
  assert.ok(commitMatchesSearch(commit, 'metric mapping'));
  assert.ok(!commitMatchesSearch(commit, 'timeline'));
  assert.ok(!commitMatchesSearch({ hash: 'def' }, 'anchor'));
  assert.ok(commitMatchesSearch(commit, '   '));
});

test('commit searches also match tags', () => {
  assert.ok(commitMatchesSearch({ hash: 'abc', tags: ['v1.2.0'] }, 'V1.2'));
});

test('the commit chart search finds commits by hash, message and tag like the commit tree', () => {
  const commits = [
    { hash: 'aaa111', message: 'Add search to the commit tree', hasAccumulatedMetrics: true, metrics: { loc: 1 } },
    { hash: 'bbb222', tags: ['release-search'], hasAccumulatedMetrics: true, metrics: { loc: 1 } },
    { hash: 'ccc333', message: 'Unrelated', hasAccumulatedMetrics: true, metrics: { loc: 1 } },
  ];
  const tree: CommitTree = {
    name: 'repo',
    branches: [{ name: 'main', commits, branchPoint: { name: 'NONE', commit: '' } }],
  };
  const results = searchCommitsInRepository(tree, 'search');
  assert.deepEqual(
    results.map((result) => result.commitId),
    ['aaa111', 'bbb222']
  );
  assert.equal(results[0].subject, 'Add search to the commit tree');
  assert.deepEqual(
    searchCommitsInRepository(tree, 'ccc3').map((result) => result.commitId),
    ['ccc333']
  );
});
