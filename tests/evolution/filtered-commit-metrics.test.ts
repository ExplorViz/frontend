import { getMetricValue, withFilteredCommitMetrics } from 'explorviz-frontend/src/utils/evolution-data-helpers';
import { CommitTree } from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import { describe, expect, it } from 'vitest';

const tree: CommitTree = {
  name: 'repo',
  branches: [
    {
      name: 'main',
      branchPoint: { name: 'NONE', commit: '' },
      commits: [
        {
          hash: 'c1',
          hasAccumulatedMetrics: true,
          metrics: { size: 100, fileCount: 10 },
          metricFileCounts: { size: 10 },
          tags: ['v1'],
        },
        {
          hash: 'c2',
          hasAccumulatedMetrics: true,
          metrics: { size: 120, fileCount: 12 },
          metricFileCounts: { size: 12 },
        },
        { hash: 'c3', hasAccumulatedMetrics: false },
      ],
    },
  ],
};

describe('withFilteredCommitMetrics', () => {
  it('replaces the metrics of the commits with their filtered ones', () => {
    const filtered = withFilteredCommitMetrics(tree, {
      c1: { metrics: { size: 30, fileCount: 3 }, metricFileCounts: { size: 3 } },
    });
    const [c1] = filtered.branches[0].commits;

    expect(c1.metrics).toEqual({ size: 30, fileCount: 3 });
    expect(getMetricValue(c1, 'size', 'average')).toBe(10);
    expect(c1.tags).toEqual(['v1']);
    expect(c1.hasAccumulatedMetrics).toBe(true);
  });

  it('drops metrics that are not known for the filter', () => {
    const filtered = withFilteredCommitMetrics(tree, {
      c1: { metrics: { fileCount: 0 } },
    });
    const [c1, c2, c3] = filtered.branches[0].commits;

    expect(getMetricValue(c1, 'size')).toBeNull();
    expect(c1.metricFileCounts).toEqual({});
    expect(c2.metrics).toBeUndefined();
    expect(getMetricValue(c2, 'size')).toBeNull();
    expect(c3).toEqual({ hash: 'c3', hasAccumulatedMetrics: false });
  });

  it('leaves the unfiltered tree untouched', () => {
    withFilteredCommitMetrics(tree, {});
    expect(tree.branches[0].commits[0].metrics).toEqual({ size: 100, fileCount: 10 });
  });
});
