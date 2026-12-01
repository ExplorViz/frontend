import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { FlatBaseModel } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { compileSearchExpressions } from 'explorviz-frontend/src/utils/search-expression-matcher';

export type EntityKind = 'city' | 'district' | 'building';

export interface EntitySearchEntry {
  modelId: string;
  name: string;
  /** Fully-qualified name, or the plain name for entities that have none */
  fqn: string;
  kind: EntityKind;
  /** Name of the containing city, unset for cities themselves */
  cityName?: string;
}

export interface EntitySearchResult {
  /** The best matches, at most `limit` entries, best match first */
  entries: EntitySearchEntry[];
  /** Number of all entities matching the query, including those cut off by the limit */
  totalMatches: number;
}

export const ENTITY_SEARCH_LIMIT = 10;

/**
 * The matches of one query, handed out in pages. The landscape is scanned once
 * when the search is created; ordering the matches and building their entries
 * only happens for the part that is actually requested.
 */
export interface EntitySearch {
  /** Number of all entities matching the query */
  readonly totalMatches: number;
  /** Returns the `count` best matches (fewer if there are not that many), best match first */
  getEntries(count: number): EntitySearchEntry[];
}

export const EMPTY_ENTITY_SEARCH: EntitySearch = { totalMatches: 0, getEntries: () => [] };

interface Match {
  model: FlatBaseModel & { parentCityId?: string };
  kind: EntityKind;
}

/**
 * Match quality, lower is better:
 * 0 = name equals the query, 1 = name starts with it, 2 = name contains it,
 * 3 = only the fully-qualified name matches.
 */
const RANK_COUNT = 4;
const FQN_ONLY_RANK = RANK_COUNT - 1;
const NO_MATCH = -1;

type Ranker = (model: FlatBaseModel) => number;

const REGEX_PREFIX = 'regex:';

/**
 * Whether the query is a pattern rather than plain text: a glob containing
 * `*` or `?` wildcards, or a regular expression introduced by `regex:`.
 */
export function isPatternQuery(query: string): boolean {
  const trimmed = query.trim();
  return trimmed.startsWith(REGEX_PREFIX) || /[*?]/.test(trimmed);
}

/**
 * Ranks by a glob or `regex:` pattern, using the same syntax as the entity
 * filters but ignoring case like the plain-text search does. Globs have to
 * match the whole name or fully-qualified name, regular expressions any part.
 */
function patternRanker(query: string): Ranker {
  const [compiled] = compileSearchExpressions([query]);
  if (!compiled) {
    return () => NO_MATCH;
  }
  const pattern = new RegExp(compiled.source, 'i');

  return (model) => {
    if (pattern.test(model.name)) {
      return 0;
    }
    return model.fqn !== undefined && pattern.test(model.fqn) ? FQN_ONLY_RANK : NO_MATCH;
  };
}

function plainTextRanker(query: string): Ranker {
  const lowerCaseQuery = query.toLowerCase();

  return (model) => {
    const nameIndex = model.name.toLowerCase().indexOf(lowerCaseQuery);
    if (nameIndex === 0) {
      return model.name.length === lowerCaseQuery.length ? 0 : 1;
    }
    if (nameIndex > 0) {
      return 2;
    }
    return model.fqn?.toLowerCase().includes(lowerCaseQuery) ? FQN_ONLY_RANK : NO_MATCH;
  };
}

function fqnOf(model: FlatBaseModel): string {
  return model.fqn ?? model.name;
}

/**
 * Orders equally ranked matches: the shortest (closest) names first, then
 * alphabetically. The name says nothing about a match found only in the
 * fully-qualified name, so its length is ignored for that rank.
 */
function compareMatches(a: Match, b: Match, rank: number): number {
  const fqnA = fqnOf(a.model);
  const fqnB = fqnOf(b.model);
  return (
    (rank === FQN_ONLY_RANK ? 0 : a.model.name.length - b.model.name.length) ||
    fqnA.length - fqnB.length ||
    (fqnA < fqnB ? -1 : fqnA > fqnB ? 1 : 0) ||
    (a.model.id < b.model.id ? -1 : 1)
  );
}

/**
 * Finds the cities, districts and buildings whose name or fully-qualified name
 * matches the query, with the closest matches first. The query is plain text
 * (case-insensitive), a glob such as `*Service`, or a regular expression such
 * as `regex:^Abstract`.
 */
export function createEntitySearch(query: string): EntitySearch {
  const searchString = query.trim();
  if (!searchString) {
    return EMPTY_ENTITY_SEARCH;
  }
  const rankOf = isPatternQuery(searchString) ? patternRanker(searchString) : plainTextRanker(searchString);

  const { cities, districts, buildings } = useModelStore.getState();
  const matchesByRank: Match[][] = Array.from({ length: RANK_COUNT }, () => []);
  let totalMatches = 0;

  const collect = (models: Record<string, FlatBaseModel>, kind: EntityKind) => {
    for (const id in models) {
      const model = models[id];
      const rank = rankOf(model);
      if (rank !== NO_MATCH) {
        matchesByRank[rank].push({ model, kind });
        totalMatches++;
      }
    }
  };
  collect(cities, 'city');
  collect(districts, 'district');
  collect(buildings, 'building');

  // Entries are appended rank by rank as more of them are requested, so a rank
  // is only sorted once the ranks before it are used up.
  const entries: EntitySearchEntry[] = [];
  let nextRank = 0;
  let nextIndexInRank = 0;

  const getEntries = (count: number) => {
    while (entries.length < count && nextRank < RANK_COUNT) {
      const matches = matchesByRank[nextRank];
      if (nextIndexInRank === 0) {
        const rank = nextRank;
        matches.sort((a, b) => compareMatches(a, b, rank));
      }
      if (nextIndexInRank >= matches.length) {
        nextRank++;
        nextIndexInRank = 0;
        continue;
      }
      const { model, kind } = matches[nextIndexInRank++];
      entries.push({
        modelId: model.id,
        name: model.name,
        fqn: fqnOf(model),
        kind,
        cityName: model.parentCityId ? cities[model.parentCityId]?.name : undefined,
      });
    }
    return entries.length > count ? entries.slice(0, count) : entries.slice();
  };

  return { totalMatches, getEntries };
}

/** Runs a one-off search for the `limit` best matches of the query. */
export function searchEntities(query: string, limit = ENTITY_SEARCH_LIMIT): EntitySearchResult {
  const search = createEntitySearch(query);
  return { entries: search.getEntries(limit), totalMatches: search.totalMatches };
}
