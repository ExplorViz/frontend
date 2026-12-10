import { describe, expect, it } from 'vitest';
import {
  getBuildingIdsLabelledBy,
  getBuildingIdsOfClusters,
  getBuildingLabelDistanceThreshold,
  getNearClusterKey,
  groupBuildingsByCluster,
  groupBuildingsByParent,
} from 'explorviz-frontend/src/utils/city-rendering/building-label-candidates';
import { chunkVisibleIds } from 'explorviz-frontend/src/utils/city-rendering/label-chunks';
import { Building } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';

function layoutWithArea(width: number, depth: number) {
  const layout = new BoxLayout();
  layout.width = width;
  layout.depth = depth;
  return layout;
}

const building = (id: string, parentDistrictId?: string): Building => ({
  id,
  name: id,
  type: 'code',
  parentCityId: 'city',
  parentDistrictId,
});

describe('building labels near the camera', () => {
  // a and b share cluster 1, c is alone in cluster 2, d has no cluster yet.
  const clusters = new Map([
    ['a', 1],
    ['b', 1],
    ['c', 2],
  ]);
  const layouts = new Map([
    ['a', layoutWithArea(1, 1)],
    ['b', layoutWithArea(100, 100)],
    ['c', layoutWithArea(1, 1)],
  ]);
  const groups = groupBuildingsByCluster(['a', 'b', 'c', 'd'], clusters, layouts, 10);

  const near = (distances: [number, number][], fallback = false) =>
    [...getBuildingIdsOfClusters(groups, getNearClusterKey(groups, new Map(distances), fallback))].sort();

  it('reaches as far as the largest building of a cluster is labelled from', () => {
    const farthest = getBuildingLabelDistanceThreshold(layouts.get('b'), 10);
    expect(farthest).toBeGreaterThan(getBuildingLabelDistanceThreshold(layouts.get('a'), 10));
    expect(groups.get(1)!.maxThreshold).toBe(farthest);

    // The small building's own label is out of reach here, the large one's is not.
    expect(near([[1, farthest]])).toEqual(['a', 'b']);
    expect(near([[1, farthest + 0.01]])).toEqual([]);
  });

  it('only lists the buildings of clusters within reach', () => {
    expect(
      near([
        [1, 1000],
        [2, 5],
      ])
    ).toEqual(['c']);
  });

  it('counts clusters without a distance, and buildings without a cluster, as near only if told to', () => {
    expect(near([[1, 5]])).toEqual(['a', 'b']);
    expect(near([[1, 5]], true)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not change while the camera moves without a cluster coming into or going out of reach', () => {
    const before = getNearClusterKey(groups, new Map([[1, 5]]), false);
    const after = getNearClusterKey(groups, new Map([[1, 6]]), false);
    expect(after).toBe(before);
  });
});

describe('building labels of hovered and highlighted entities', () => {
  const buildings = {
    a: building('a', 'district'),
    b: building('b', 'district'),
    c: building('c', 'other'),
    top: building('top'),
  };
  const byParent = groupBuildingsByParent(['a', 'b', 'c', 'top'], buildings);

  const labelled = (...entityIds: (string | null)[]) => [...getBuildingIdsLabelledBy(entityIds, byParent)].sort();

  it('lists a building itself', () => {
    expect(labelled('a')).toEqual(['a']);
  });

  it('lists the buildings directly inside a district', () => {
    expect(labelled('district')).toEqual(['a', 'b', 'district']);
  });

  it('lists only the buildings directly inside a city, not those of its districts', () => {
    expect(labelled('city')).toEqual(['city', 'top']);
  });

  it('lists nothing for nothing', () => {
    expect(labelled(null)).toEqual([]);
  });
});

describe('label chunks', () => {
  it('keeps every chunk, also without visible labels', () => {
    const ids = Array.from({ length: 600 }, (_, i) => String(i));
    const chunks = chunkVisibleIds(ids, new Set(['300']));
    expect(chunks.map((chunk) => chunk.key)).toEqual(['0', '256', '512']);
    expect(chunks.map((chunk) => chunk.ids)).toEqual([[], ['300'], []]);
    expect(chunkVisibleIds(ids, []).every((chunk) => chunk.ids.length === 0)).toBe(true);
  });
});
