import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  isAddToSelectionClick,
  selectionAfterCommitClick,
} from 'explorviz-frontend/src/components/bottom-bar/evolution/commit-click-selection';
import { Commit, RepoNameCommitTreeMap } from 'explorviz-frontend/src/schemes/evolution-data';

const NO_KEYS = { ctrlKey: false, metaKey: false, shiftKey: false };

test('adds to the selection with Cmd on macOS and Ctrl elsewhere, and with Shift everywhere', () => {
  assert.equal(isAddToSelectionClick({ ...NO_KEYS, metaKey: true }, true), true);
  // On macOS, Ctrl+click is a right-click
  assert.equal(isAddToSelectionClick({ ...NO_KEYS, ctrlKey: true }, true), false);
  assert.equal(isAddToSelectionClick({ ...NO_KEYS, ctrlKey: true }, false), true);
  assert.equal(isAddToSelectionClick({ ...NO_KEYS, metaKey: true }, false), false);
  assert.equal(isAddToSelectionClick({ ...NO_KEYS, shiftKey: true }, true), true);
  assert.equal(isAddToSelectionClick({ ...NO_KEYS, shiftKey: true }, false), true);
  assert.equal(isAddToSelectionClick(NO_KEYS, false), false);
  assert.equal(isAddToSelectionClick(undefined, false), false);
});

const TREES: RepoNameCommitTreeMap = new Map([
  [
    'repo',
    {
      name: 'repo',
      branches: [
        {
          name: 'main',
          branchPoint: { name: 'NONE', commit: '' },
          commits: ['c1', 'c2', 'c3'].map((hash, index) => ({
            hash,
            commitDate: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
          })),
        },
      ],
    },
  ],
]);

const commit = (commitId: string): Commit => ({ commitId, branchName: 'main' });

function click(selection: Map<string, Commit[]>, commitId: string, addToSelection: boolean) {
  return selectionAfterCommitClick(selection, 'repo', commit(commitId), addToSelection, TREES, 'equidistant');
}

const selectedIds = (selection: Map<string, Commit[]>) => (selection.get('repo') ?? []).map((c) => c.commitId);

test('a plain click selects only the clicked commit', () => {
  const twoSelected = click(click(new Map(), 'c1', false), 'c2', true);
  assert.deepEqual(selectedIds(twoSelected), ['c1', 'c2']);
  assert.deepEqual(selectedIds(click(twoSelected, 'c3', false)), ['c3']);
  // Clicking the selected commit again keeps it selected
  assert.deepEqual(selectedIds(click(click(new Map(), 'c1', false), 'c1', false)), ['c1']);
});

test('a modified click selects a second commit while the first stays fixed', () => {
  // The first commit is the newer one here, so that the order in the selection does not decide
  let selection = click(new Map(), 'c3', false);
  selection = click(selection, 'c1', true);
  assert.deepEqual(selectedIds(selection), ['c1', 'c3']);

  selection = click(selection, 'c2', true);
  assert.deepEqual(selectedIds(selection), ['c2', 'c3']);

  selection = click(selection, 'c1', true);
  assert.deepEqual(selectedIds(selection), ['c1', 'c3']);
});

test('a modified click on the second commit deselects it, and on the first changes nothing', () => {
  const twoSelected = click(click(new Map(), 'c2', false), 'c1', true);
  assert.deepEqual(selectedIds(click(twoSelected, 'c1', true)), ['c2']);
  assert.equal(click(twoSelected, 'c2', true), twoSelected);
});

test('a modified click without a selected commit selects only that commit', () => {
  const selection = click(new Map(), 'c2', true);
  assert.deepEqual(selectedIds(selection), ['c2']);
  // It is then the first commit, which stays
  assert.deepEqual(selectedIds(click(click(selection, 'c3', true), 'c1', true)), ['c1', 'c2']);
});

test('keeps the earlier of two commits that were selected elsewhere', () => {
  const selectedElsewhere = new Map([['other-repo', [commit('c1'), commit('c3')]]]);
  const selection = selectionAfterCommitClick(
    selectedElsewhere,
    'other-repo',
    commit('c2'),
    true,
    TREES,
    'equidistant'
  );
  assert.deepEqual(
    (selection.get('other-repo') ?? []).map((c) => c.commitId),
    ['c1', 'c2']
  );
});
