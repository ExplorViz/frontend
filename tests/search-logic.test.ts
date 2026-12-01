import { beforeEach, describe, expect, it } from 'vitest';
import { useModelStore } from '../src/stores/repos/model-repository';
import { Building, City, District } from '../src/utils/landscape-schemes/flat-landscape';
import { createEntitySearch, searchEntities } from '../src/utils/search-logic';

function city(id: string, name: string): City {
  return {
    id,
    name,
    type: 'unknown',
    buildingIds: [],
    districtIds: [],
    allContainedBuildingIds: [],
    allContainedDistrictIds: [],
  };
}

function district(id: string, name: string, fqn?: string): District {
  return { id, name, fqn, type: 'unknown', parentCityId: 'c1', districtIds: [], buildingIds: [] };
}

function building(id: string, name: string, fqn?: string, parentCityId = 'c1'): Building {
  return { id, name, fqn, type: 'unknown', parentCityId };
}

function setModels(cities: City[], districts: District[], buildings: Building[]) {
  const byId = <T extends { id: string }>(models: T[]) => Object.fromEntries(models.map((m) => [m.id, m]));
  useModelStore.setState({ cities: byId(cities), districts: byId(districts), buildings: byId(buildings) });
}

describe('searchEntities', () => {
  beforeEach(() => {
    setModels(
      [city('c1', 'petclinic'), city('c2', 'shop')],
      [district('d1', 'user', 'org.user'), district('d2', 'service', 'org.user.service')],
      [
        building('b1', 'UserService', 'org.user.service.UserService'),
        building('b2', 'User', 'org.user.User'),
        building('b3', 'SuperUser', 'org.user.SuperUser'),
        building('b4', 'Order', 'org.user.service.Order'),
        building('b5', 'User', 'shop.User', 'c2'),
        building('b6', 'NoFqn'),
      ]
    );
  });

  it('returns nothing for a blank query', () => {
    expect(searchEntities('   ')).toEqual({ entries: [], totalMatches: 0 });
  });

  it('ranks exact name, name prefix, name substring, then fqn-only matches', () => {
    const { entries, totalMatches } = searchEntities('User');

    expect(entries.map((entry) => entry.modelId)).toEqual([
      // exact name, shorter fqn first
      'd1',
      'b5',
      'b2',
      // name prefix
      'b1',
      // name substring
      'b3',
      // fqn only
      'd2',
      'b4',
    ]);
    expect(totalMatches).toBe(7);
  });

  it('matches case-insensitively and ignores surrounding whitespace', () => {
    expect(searchEntities('  sUpErUsEr ').entries.map((entry) => entry.modelId)).toEqual(['b3']);
  });

  it('keeps the best matches when the limit cuts results off and reports the total', () => {
    const { entries, totalMatches } = searchEntities('user', 2);

    expect(entries.map((entry) => entry.modelId)).toEqual(['d1', 'b5']);
    expect(totalMatches).toBe(7);
  });

  it('hands out further matches of the same search in ranked order', () => {
    const search = createEntitySearch('user');
    const allIds = ['d1', 'b5', 'b2', 'b1', 'b3', 'd2', 'b4'];
    const ids = (count: number) => search.getEntries(count).map((entry) => entry.modelId);

    expect(search.totalMatches).toBe(7);
    expect(ids(2)).toEqual(allIds.slice(0, 2));
    expect(ids(5)).toEqual(allIds.slice(0, 5));
    expect(ids(100)).toEqual(allIds);
    // Asking for fewer again still returns only the best ones
    expect(ids(1)).toEqual(allIds.slice(0, 1));
    expect(ids(0)).toEqual([]);
  });

  it('describes the kind and containing city of each entry', () => {
    expect(searchEntities('petclinic').entries).toEqual([
      { modelId: 'c1', name: 'petclinic', fqn: 'petclinic', kind: 'city', cityName: undefined },
    ]);
    expect(searchEntities('shop.user').entries).toEqual([
      { modelId: 'b5', name: 'User', fqn: 'shop.User', kind: 'building', cityName: 'shop' },
    ]);
  });

  it('matches globs against the whole name or fully-qualified name, ignoring case', () => {
    const ids = (query: string) => searchEntities(query).entries.map((entry) => entry.modelId);

    expect(ids('*user')).toEqual(['d1', 'b5', 'b2', 'b3']);
    expect(ids('org.*.order')).toEqual(['b4']);
    expect(ids('Use?')).toEqual(['d1', 'b5', 'b2']);
    expect(ids('Use')).not.toEqual([]);
    expect(ids('Us?')).toEqual([]);
    expect(ids('Use?Service')).toEqual(['b1']);
  });

  it('matches regex: queries against any part of the name or fully-qualified name', () => {
    const ids = (query: string) => searchEntities(query).entries.map((entry) => entry.modelId);

    expect(ids('regex:^(super|no)')).toEqual(['b6', 'b3']);
    expect(ids('regex:^org\\.user\\.[^.]+$')).toEqual(['b2', 'd2', 'b3']);
  });

  it('finds nothing for an invalid regular expression', () => {
    expect(searchEntities('regex:(')).toEqual({ entries: [], totalMatches: 0 });
  });

  it('falls back to the plain name for entities without a fully-qualified name', () => {
    expect(searchEntities('nofqn').entries[0]).toMatchObject({ modelId: 'b6', fqn: 'NoFqn', kind: 'building' });
  });
});
