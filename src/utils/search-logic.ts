import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { FlatBaseModel } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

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

interface Match {
  model: FlatBaseModel & { parentCityId?: string };
  kind: EntityKind;
}

/**
 * Match quality, lower is better:
 * 0 = name equals the query, 1 = name starts with it, 2 = name contains it,
 * 3 = only the fully-qualified name contains it.
 */
const RANK_COUNT = 4;

function rankOf(model: FlatBaseModel, query: string): number {
  const nameIndex = model.name.toLowerCase().indexOf(query);
  if (nameIndex === 0) {
    return model.name.length === query.length ? 0 : 1;
  }
  if (nameIndex > 0) {
    return 2;
  }
  return model.fqn?.toLowerCase().includes(query) ? 3 : -1;
}

function fqnOf(model: FlatBaseModel): string {
  return model.fqn ?? model.name;
}

const FQN_ONLY_RANK = RANK_COUNT - 1;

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
 * contains the query (case-insensitive), with the closest matches first.
 */
export function searchEntities(query: string, limit = ENTITY_SEARCH_LIMIT): EntitySearchResult {
  const searchString = query.trim().toLowerCase();
  if (!searchString) {
    return { entries: [], totalMatches: 0 };
  }

  const { cities, districts, buildings } = useModelStore.getState();
  const matchesByRank: Match[][] = Array.from({ length: RANK_COUNT }, () => []);
  let totalMatches = 0;

  const collect = (models: Record<string, FlatBaseModel>, kind: EntityKind) => {
    for (const id in models) {
      const model = models[id];
      const rank = rankOf(model, searchString);
      if (rank >= 0) {
        matchesByRank[rank].push({ model, kind });
        totalMatches++;
      }
    }
  };
  collect(cities, 'city');
  collect(districts, 'district');
  collect(buildings, 'building');

  // Only sort the ranks that actually contribute to the limited result
  const best: Match[] = [];
  for (let rank = 0; rank < RANK_COUNT && best.length < limit; rank++) {
    const matches = matchesByRank[rank];
    matches.sort((a, b) => compareMatches(a, b, rank));
    best.push(...matches.slice(0, limit - best.length));
  }

  const entries = best.map(({ model, kind }) => ({
    modelId: model.id,
    name: model.name,
    fqn: fqnOf(model),
    kind,
    cityName: model.parentCityId ? cities[model.parentCityId]?.name : undefined,
  }));

  return { entries, totalMatches };
}
