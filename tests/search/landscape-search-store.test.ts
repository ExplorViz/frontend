import { beforeEach, describe, expect, it } from 'vitest';
import {
  SELECT_ALL_LIMIT,
  useLandscapeSearchStore,
} from 'explorviz-frontend/src/stores/interaction/landscape-search-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { Building } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

function building(id: string, name: string): Building {
  return { id, name, fqn: `org.${name}`, type: 'unknown', parentCityId: 'c1' };
}

describe('landscape search store', () => {
  beforeEach(() => {
    const buildings = Array.from({ length: SELECT_ALL_LIMIT + 5 }, (_, i) => building(`b${i}`, `User${i}`));
    useModelStore.setState({
      cities: {},
      districts: {},
      buildings: Object.fromEntries(buildings.map((b) => [b.id, b])),
    });
    useLandscapeSearchStore.setState({ query: '', selected: [], menuOpen: false });
  });

  it('shows the results of a search without changing the selection', () => {
    const newlySelected = useLandscapeSearchStore.getState().search({ query: 'User1' });

    expect(newlySelected).toEqual([]);
    expect(useLandscapeSearchStore.getState()).toMatchObject({ query: 'User1', menuOpen: true, selected: [] });
  });

  it('selects the best results with selectAll and reports the new ones', () => {
    useLandscapeSearchStore.getState().search({ query: 'User1', selectAll: true });
    // User1 and User10 to User14
    expect(useLandscapeSearchStore.getState().selected.map((entry) => entry.modelId)).toEqual([
      'b1',
      'b10',
      'b11',
      'b12',
      'b13',
      'b14',
    ]);

    const newlySelected = useLandscapeSearchStore.getState().search({ query: 'User', selectAll: true });
    const { selected, menuOpen } = useLandscapeSearchStore.getState();

    expect(selected).toHaveLength(SELECT_ALL_LIMIT);
    expect(menuOpen).toBe(false);
    // User0 to User9, of which User1 was selected before
    expect(newlySelected.map((entry) => entry.modelId)).toEqual(['b0', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9']);
  });
});
