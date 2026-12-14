import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CommitNode, CommitTree } from 'explorviz-frontend/src/schemes/evolution-data';
import { layoutCommitGraph } from 'explorviz-frontend/src/utils/evolution/commit-graph';

function commit(hash: string, day: number, parents: string[] = []): CommitNode {
  return { hash, commitDate: new Date(Date.UTC(2026, 0, day)).toISOString(), parents };
}

/**
 * <pre>
 * main:    r - m1 ------- mg - m3
 * feature:      \- f1 - f2 /
 * topic:                \- t1      (forks off f1, never merged)
 * </pre>
 */
const TREE: CommitTree = {
  name: 'repo',
  branches: [
    {
      name: 'main',
      branchPoint: { name: 'NONE', commit: '' },
      commits: [commit('r', 1), commit('m1', 2, ['r']), commit('mg', 6, ['m1', 'f2']), commit('m3', 8, ['mg'])],
    },
    {
      name: 'feature',
      branchPoint: { name: 'main', commit: 'm1' },
      commits: [commit('f1', 3, ['m1']), commit('f2', 4, ['f1'])],
    },
    {
      name: 'topic',
      branchPoint: { name: 'feature', commit: 'f1' },
      commits: [commit('t1', 7, ['f1'])],
    },
  ],
};

test('lists every commit once, newest first and every commit above its parents', () => {
  const graph = layoutCommitGraph(TREE);
  assert.deepEqual(
    graph.nodes.map((node) => node.commit.hash),
    ['m3', 't1', 'mg', 'f2', 'f1', 'm1', 'r']
  );
  assert.deepEqual(
    graph.nodes.map((node) => node.row),
    [0, 1, 2, 3, 4, 5, 6]
  );
});

test('keeps the first-parent line of a branch in one lane and gives side lines their own', () => {
  const lanes = Object.fromEntries(layoutCommitGraph(TREE).nodes.map((node) => [node.commit.hash, node.lane]));
  assert.equal(lanes.m3, 0);
  assert.equal(lanes.mg, 0);
  assert.equal(lanes.m1, 0);
  assert.equal(lanes.r, 0);
  assert.notEqual(lanes.t1, 0);
  assert.notEqual(lanes.f2, 0);
  assert.equal(lanes.f1, lanes.f2);
});

test('draws one line per parent and never lets two lines share a lane at the same time', () => {
  const graph = layoutCommitGraph(TREE);
  assert.equal(graph.edges.length, 7);

  const merge = graph.edges.find((edge) => edge.fromRow === 2 && !edge.isFirstParent)!;
  assert.equal(graph.nodes[merge.toRow].commit.hash, 'f2');
  assert.equal(merge.branchName, 'feature');

  for (const a of graph.edges) {
    for (const b of graph.edges) {
      if (a === b || a.lane !== b.lane) {
        continue;
      }
      // Lines in the same lane may only meet where both end in the same commit
      const overlapStart = Math.max(a.fromRow, b.fromRow);
      const overlapEnd = Math.min(a.toRow, b.toRow);
      assert.ok(overlapEnd <= overlapStart || a.toRow === b.toRow, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
    }
  }
});

test('marks branch tips and parents outside of the analyzed commits', () => {
  const graph = layoutCommitGraph({
    name: 'repo',
    branches: [
      {
        name: 'main',
        branchPoint: { name: 'NONE', commit: '' },
        commits: [commit('a', 1, ['not-analyzed']), commit('b', 2, ['a'])],
      },
    ],
  });
  assert.deepEqual(graph.nodes[0].branchTips, ['main']);
  assert.equal(graph.nodes[1].hasMissingParents, true);
  assert.equal(graph.edges.length, 1);
});

test('lays out an empty or missing tree', () => {
  assert.deepEqual(layoutCommitGraph(undefined), { nodes: [], edges: [], laneCount: 1 });
});
