import { beforeEach, describe, expect, it } from 'vitest';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { Building, City, District } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import {
  createEntitySearch,
  EntitySearchEntry,
  highlightEntry,
} from 'explorviz-frontend/src/utils/search/search-logic';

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

/** Runs a one-off search for the `limit` best matches of the query. */
function searchEntities(query: string, limit = 10) {
  const search = createEntitySearch(query);
  return { entries: search.getEntries(limit), totalMatches: search.totalMatches };
}

function ids(query: string) {
  return searchEntities(query).entries.map((entry) => entry.modelId);
}

function setModels(cities: City[], districts: District[], buildings: Building[]) {
  const byId = <T extends { id: string }>(models: T[]) => Object.fromEntries(models.map((m) => [m.id, m]));
  useModelStore.setState({ cities: byId(cities), districts: byId(districts), buildings: byId(buildings) });
}

describe('createEntitySearch', () => {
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

  it('shows the name of an entity whose fully-qualified name is empty', () => {
    setModels([{ ...city('c1', 'petclinic'), fqn: '' }], [], []);

    expect(searchEntities('pet').entries).toEqual([
      { modelId: 'c1', name: 'petclinic', fqn: 'petclinic', kind: 'city', cityName: undefined },
    ]);
  });

  it('matches globs against the whole name, ignoring case', () => {
    expect(ids('*user')).toEqual(['d1', 'b5', 'b2', 'b3']);
    expect(ids('Use?')).toEqual(['d1', 'b5', 'b2']);
    expect(ids('Us?')).toEqual([]);
    expect(ids('Use?Service')).toEqual(['b1']);
  });

  it('keeps * within one level of a fully-qualified name and lets ** span levels', () => {
    expect(ids('org.*.order')).toEqual([]);
    expect(ids('org.*.*.order')).toEqual(['b4']);
    expect(ids('org.**.order')).toEqual(['b4']);
    // The levels in between are optional
    expect(ids('org.user.**.User')).toEqual(['b2']);
    expect(ids('org.user.*')).toEqual(['b2', 'd2', 'b3']);
  });

  it('uses / as the level separator of path-like fully-qualified names', () => {
    setModels(
      [city('c1', 'repo')],
      [],
      [
        building('f1', 'App.ts', 'src/App.ts'),
        building('f2', 'Util.ts', 'src/utils/Util.ts'),
        building('f3', 'README.md', 'README.md'),
      ]
    );

    expect(ids('src/*.ts')).toEqual(['f1']);
    expect(ids('src/**/*.ts')).toEqual(['f1', 'f2']);
    // A name has no levels, so * also matches its dots
    expect(ids('*.ts')).toEqual(['f1', 'f2']);
  });

  it('matches * and ? literally when written as [*] and [?]', () => {
    setModels(
      [city('c1', 'api')],
      [],
      [
        building('e1', '/users?id', 'api./users?id'),
        building('e2', '/users/id', 'api./users/id'),
        building('e3', 'a*b'),
      ]
    );

    expect(ids('users[?]')).toEqual(['e1']);
    expect(ids('/users[?]*')).toEqual(['e1']);
    expect(ids('a[*]b')).toEqual(['e3']);
  });

  it('matches regex: queries against any part of the name or fully-qualified name', () => {
    expect(ids('regex:^(super|no)')).toEqual(['b6', 'b3']);
    expect(ids('regex:^org\\.user\\.[^.]+$')).toEqual(['b2', 'd2', 'b3']);
  });

  it('reports an invalid regular expression instead of finding nothing', () => {
    const search = createEntitySearch('regex:(');

    expect(search.totalMatches).toBe(0);
    expect(search.error).toMatch(/^Invalid regular expression/);
    expect(createEntitySearch('regex:(a)').error).toBeUndefined();
  });

  it('restricts the search with kind: and lang: filters', () => {
    useModelStore.setState((state) => ({
      buildings: {
        ...state.buildings,
        b2: { ...state.buildings.b2, language: 'JAVA' },
        b5: { ...state.buildings.b5, language: 'TYPESCRIPT' },
      },
    }));

    expect(ids('kind:district user')).toEqual(['d1', 'd2']);
    expect(ids('kind:city kind:district s')).toEqual(['c2', 'd2', 'd1']);
    expect(ids('kind:city')).toEqual(['c2', 'c1']);
    expect(ids('lang:java user')).toEqual(['b2']);
    expect(ids('lang:java lang:typescript')).toEqual(['b5', 'b2']);
    expect(ids('kind:district lang:java')).toEqual([]);
    expect(ids('KIND:building regex:^order$')).toEqual(['b4']);
  });

  it('reports unknown filter values', () => {
    expect(createEntitySearch('kind:class User').error).toBe('Unknown kind "class". Use city, district, building.');
    expect(createEntitySearch('lang:klingon').error).toMatch(/^Unknown language "klingon"/);
  });

  it('searches the given models instead of the store', () => {
    const search = createEntitySearch('lonely', {
      cities: {},
      districts: {},
      buildings: { x1: building('x1', 'Lonely') },
    });

    expect(search.getEntries(10).map((entry) => entry.modelId)).toEqual(['x1']);
  });

  it('falls back to the plain name for entities without a fully-qualified name', () => {
    expect(searchEntities('nofqn').entries[0]).toMatchObject({ modelId: 'b6', fqn: 'NoFqn', kind: 'building' });
  });
});

describe('highlightEntry', () => {
  const entry: EntitySearchEntry = {
    modelId: 'b1',
    name: 'AbstractUser',
    fqn: 'org.user.AbstractUser',
    kind: 'building',
  };
  const matched = (query: string) =>
    highlightEntry(entry, createEntitySearch(query).highlight)
      .filter((part) => part.isMatch)
      .map((part) => part.text);

  it('marks every occurrence of plain text, taking regex characters literally', () => {
    expect(matched('USER')).toEqual(['user', 'User']);
    expect(matched('.')).toEqual(['.', '.']);
    expect(matched('(')).toEqual([]);
  });

  it('keeps the whole text in order', () => {
    const parts = highlightEntry(entry, createEntitySearch('user').highlight);

    expect(parts.map((part) => part.text).join('')).toBe(entry.fqn);
    expect(parts.map((part) => part.isMatch)).toEqual([false, true, false, true]);
  });

  it('marks what a regular expression matched, falling back to the name at the end', () => {
    expect(matched('regex:u.er')).toEqual(['user', 'User']);
    expect(matched('regex:^Abstract')).toEqual(['Abstract']);
    expect(matched('regex:(a)|(b)')).toEqual(['A', 'b', 'a']);
  });

  it('marks the literal parts of a glob', () => {
    expect(matched('*stract*')).toEqual(['stract']);
    expect(matched('org.**.Abstract*')).toEqual(['org.', '.Abstract']);
  });

  it('marks nothing without a pattern', () => {
    expect(highlightEntry(entry, null)).toEqual([{ text: entry.fqn, isMatch: false }]);
  });
});
