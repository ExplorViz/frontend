import { describe, expect, it } from 'vitest';
import { flattenSpanTrees, toSpanTree } from 'explorviz-frontend/src/utils/trace/span-tree';
import { span } from 'explorviz-frontend/tests/trace/fixtures';

describe('toSpanTree', () => {
  it('orders the spans each span called by their start time', () => {
    const spans = [
      span('root', { start: 0, end: 10 }),
      // Starts later but ends earlier than its sibling
      span('late', { parent: 'root', start: 5, end: 6 }),
      span('early', { parent: 'root', start: 1, end: 9 }),
    ];

    const trees = toSpanTree(spans);

    expect(flattenSpanTrees(trees).map((s) => s.spanId)).toEqual(['root', 'early', 'late']);
  });

  it('makes spans whose parent is missing roots', () => {
    const trees = toSpanTree([span('orphan', { parent: 'gone', start: 2 }), span('root', { start: 1 })]);

    expect(trees.map((tree) => tree.data.spanId)).toEqual(['root', 'orphan']);
  });
});
