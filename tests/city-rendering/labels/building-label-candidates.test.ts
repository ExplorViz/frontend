import { describe, expect, it } from 'vitest';
import {
  getBuildingIdsLabelledBy,
  groupBuildingsByParent,
} from 'explorviz-frontend/src/utils/city-rendering/building-label-candidates';
import { chunkVisibleIds } from 'explorviz-frontend/src/utils/city-rendering/label-chunks';
import { Building } from 'explorviz-frontend/src/schemes/flat-landscape';

const building = (id: string, parentDistrictId?: string): Building => ({
  id,
  name: id,
  type: 'code',
  parentCityId: 'city',
  parentDistrictId,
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
