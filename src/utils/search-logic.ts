import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import {
  Building,
  City,
  District,
  FlatBaseModel,
  SUPPORTED_LANGUAGES,
} from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

export const ENTITY_KINDS = ['city', 'district', 'building'] as const;

export type EntityKind = (typeof ENTITY_KINDS)[number];

export interface EntitySearchEntry {
  modelId: string;
  name: string;
  /** Fully-qualified name, or the plain name for entities that have none */
  fqn: string;
  kind: EntityKind;
  /** Name of the containing city, unset for cities themselves */
  cityName?: string;
}

/** The models that are searched, as held by the model store */
export interface EntityModels {
  cities: Record<string, City>;
  districts: Record<string, District>;
  buildings: Record<string, Building>;
}

/**
 * The matches of one query, handed out in pages. The landscape is scanned once
 * when the search is created; ordering the matches and building their entries
 * only happens for the part that is actually requested.
 */
export interface EntitySearch {
  /** Number of all entities matching the query */
  readonly totalMatches: number;
  /** Why the query could not be evaluated, e.g. for an invalid regular expression */
  readonly error?: string;
  /** Whether the scan was stopped early, because the regular expression takes too long */
  readonly incomplete?: boolean;
  /** Finds the parts of a name that the query matched literally, null if there are none */
  readonly highlight: RegExp | null;
  /** Returns the `count` best matches (fewer if there are not that many), best match first */
  getEntries(count: number): EntitySearchEntry[];
}

export const EMPTY_ENTITY_SEARCH: EntitySearch = { totalMatches: 0, highlight: null, getEntries: () => [] };

function failedSearch(error: string): EntitySearch {
  return { ...EMPTY_ENTITY_SEARCH, error };
}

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

interface TextQuery {
  rankOf: Ranker;
  highlight: RegExp | null;
  /** Regular expressions come from the user and may be arbitrarily slow */
  isRegex?: boolean;
}

const REGEX_PREFIX = 'regex:';

/** A regular expression may spend this long on scanning the landscape before the search gives up */
const REGEX_TIME_BUDGET_MS = 300;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// MARK: Globs

type GlobToken = { type: 'literal'; text: string } | { type: 'any-char' | 'any-chars' | 'any-levels' };

/**
 * Splits a glob into literal text and wildcards. `[*]` and `[?]` stand for a
 * literal `*` and `?`.
 */
function tokenizeGlob(glob: string): GlobToken[] {
  const tokens: GlobToken[] = [];
  const addLiteral = (text: string) => {
    const last = tokens[tokens.length - 1];
    if (last?.type === 'literal') {
      last.text += text;
    } else {
      tokens.push({ type: 'literal', text });
    }
  };

  for (let i = 0; i < glob.length; i++) {
    if (glob.startsWith('[*]', i) || glob.startsWith('[?]', i)) {
      addLiteral(glob[i + 1]);
      i += 2;
    } else if (glob.startsWith('**', i)) {
      tokens.push({ type: 'any-levels' });
      i += 1;
    } else if (glob[i] === '*') {
      tokens.push({ type: 'any-chars' });
    } else if (glob[i] === '?') {
      tokens.push({ type: 'any-char' });
    } else {
      addLiteral(glob[i]);
    }
  }
  return tokens;
}

function hasWildcard(tokens: GlobToken[]): boolean {
  return tokens.some((token) => token.type !== 'literal');
}

/**
 * Compiles a glob to a case-insensitive expression matching a whole text.
 * With a separator, the text is a hierarchy: `*` and `?` stay within one level,
 * `**` spans any number of levels. Without one, `*` matches any text.
 */
function compileGlob(tokens: GlobToken[], separator: string | null): RegExp {
  const sep = separator === null ? null : escapeRegExp(separator);
  const withinLevel = sep === null ? '.' : `[^${sep}]`;
  let source = '';

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'literal') {
      source += escapeRegExp(token.text);
    } else if (token.type === 'any-char') {
      source += withinLevel;
    } else if (token.type === 'any-chars') {
      source += `${withinLevel}*`;
    } else {
      const next = tokens[i + 1];
      if (separator !== null && next?.type === 'literal' && next.text.startsWith(separator)) {
        // "a/**/b" also matches "a/b": the levels in between are optional
        source += `(?:.*${sep})?${escapeRegExp(next.text.slice(separator.length))}`;
        i++;
      } else {
        source += '.*';
      }
    }
  }
  return new RegExp(`^${source}$`, 'is');
}

function globQuery(tokens: GlobToken[]): TextQuery {
  // Names have no levels. Fully-qualified names are either paths or dotted.
  const namePattern = compileGlob(tokens, null);
  const pathPattern = compileGlob(tokens, '/');
  const dottedPattern = compileGlob(tokens, '.');

  const literals = tokens.flatMap((token) => (token.type === 'literal' ? [escapeRegExp(token.text)] : []));

  return {
    rankOf: (model) => {
      if (namePattern.test(model.name)) {
        return 0;
      }
      if (model.fqn === undefined) {
        return NO_MATCH;
      }
      const fqnPattern = model.fqn.includes('/') ? pathPattern : dottedPattern;
      return fqnPattern.test(model.fqn) ? FQN_ONLY_RANK : NO_MATCH;
    },
    highlight: literals.length > 0 ? new RegExp(literals.join('|'), 'gi') : null,
  };
}

// MARK: Regular expressions and plain text

function regexQuery(source: string): TextQuery | { error: string } {
  let pattern: RegExp;
  try {
    pattern = new RegExp(source, 'i');
  } catch (error) {
    // Engines phrase it as "Invalid regular expression: /(/i: Unterminated group"
    const reason = error instanceof Error ? error.message.split(': ').pop() : undefined;
    return { error: `Invalid regular expression${reason ? `: ${reason}` : ''}` };
  }

  return {
    rankOf: (model) => {
      if (pattern.test(model.name)) {
        return 0;
      }
      return model.fqn !== undefined && pattern.test(model.fqn) ? FQN_ONLY_RANK : NO_MATCH;
    },
    highlight: source ? new RegExp(source, 'gi') : null,
    isRegex: true,
  };
}

function plainTextQuery(text: string): TextQuery {
  const lowerCaseText = text.toLowerCase();

  return {
    rankOf: (model) => {
      const nameIndex = model.name.toLowerCase().indexOf(lowerCaseText);
      if (nameIndex === 0) {
        return model.name.length === lowerCaseText.length ? 0 : 1;
      }
      if (nameIndex > 0) {
        return 2;
      }
      return model.fqn?.toLowerCase().includes(lowerCaseText) ? FQN_ONLY_RANK : NO_MATCH;
    },
    highlight: new RegExp(escapeRegExp(text), 'gi'),
  };
}

function textQuery(text: string): TextQuery | { error: string } {
  if (!text) {
    // Only filters were given: everything that passes them matches
    return { rankOf: () => 0, highlight: null };
  }
  if (text.startsWith(REGEX_PREFIX)) {
    return regexQuery(text.slice(REGEX_PREFIX.length));
  }
  const tokens = tokenizeGlob(text);
  if (hasWildcard(tokens)) {
    return globQuery(tokens);
  }
  // Without wildcards, the tokens are a single literal with `[*]` and `[?]` resolved
  return plainTextQuery(tokens.map((token) => (token.type === 'literal' ? token.text : '')).join(''));
}

// MARK: Filters

interface Filters {
  kinds: Set<EntityKind> | null;
  languages: Set<string> | null;
}

const FILTER_PATTERN = /^(kind|lang):(\S*)\s*/i;

/**
 * Takes the `kind:` and `lang:` filters off the start of the query. Several
 * filters of the same sort are alternatives, e.g. "kind:city kind:district".
 */
function parseFilters(query: string): { filters: Filters; text: string } | { error: string } {
  const filters: Filters = { kinds: null, languages: null };
  let text = query;

  for (let match = FILTER_PATTERN.exec(text); match; match = FILTER_PATTERN.exec(text)) {
    const value = match[2].toLowerCase();
    if (match[1].toLowerCase() === 'kind') {
      if (!ENTITY_KINDS.includes(value as EntityKind)) {
        return { error: `Unknown kind "${match[2]}". Use ${ENTITY_KINDS.join(', ')}.` };
      }
      (filters.kinds ??= new Set()).add(value as EntityKind);
    } else {
      if (!SUPPORTED_LANGUAGES.some((language) => language.toLowerCase() === value)) {
        return { error: `Unknown language "${match[2]}". Use e.g. java, typescript or python.` };
      }
      (filters.languages ??= new Set()).add(value);
    }
    text = text.slice(match[0].length);
  }
  return { filters, text };
}

// MARK: Search

function fqnOf(model: FlatBaseModel): string {
  // Cities are the root of their hierarchy, for which the backend sends an empty fully-qualified name
  return model.fqn || model.name;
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
 * matches the query, with the closest matches first. The query is
 *
 * - plain text, found anywhere in the name (case-insensitive),
 * - a glob such as `*Service` or `org.**.User`, which has to match the whole
 *   name or fully-qualified name (`[*]` and `[?]` match these characters literally),
 * - or a regular expression such as `regex:^Abstract`,
 *
 * optionally preceded by filters: `kind:building`, `lang:java`.
 */
export function createEntitySearch(query: string, models: EntityModels = useModelStore.getState()): EntitySearch {
  const trimmed = query.trim();
  if (!trimmed) {
    return EMPTY_ENTITY_SEARCH;
  }
  const parsed = parseFilters(trimmed);
  if ('error' in parsed) {
    return failedSearch(parsed.error);
  }
  const { filters } = parsed;
  const text = textQuery(parsed.text);
  if ('error' in text) {
    return failedSearch(text.error);
  }
  const { rankOf } = text;

  const { cities, districts, buildings } = models;
  const matchesByRank: Match[][] = Array.from({ length: RANK_COUNT }, () => []);
  let totalMatches = 0;

  const deadline = text.isRegex ? performance.now() + REGEX_TIME_BUDGET_MS : null;
  let scanned = 0;
  let incomplete = false;

  const collect = (candidates: Record<string, FlatBaseModel & { language?: string }>, kind: EntityKind) => {
    if (incomplete || (filters.kinds && !filters.kinds.has(kind))) {
      return;
    }
    // Only buildings have a language
    if (filters.languages && kind !== 'building') {
      return;
    }
    for (const id in candidates) {
      const model = candidates[id];
      if (filters.languages && !filters.languages.has(model.language?.toLowerCase() ?? '')) {
        continue;
      }
      // Reading the clock for every model would cost more than matching it
      if (deadline !== null && (++scanned & 255) === 0 && performance.now() > deadline) {
        incomplete = true;
        return;
      }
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

  return { totalMatches, incomplete, highlight: text.highlight, getEntries };
}

// MARK: Highlighting

export interface TextPart {
  text: string;
  isMatch: boolean;
}

function splitByMatches(text: string, pattern: RegExp): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;

  for (const match of text.matchAll(pattern)) {
    if (match[0].length === 0) {
      continue;
    }
    if (match.index > end) {
      parts.push({ text: text.slice(end, match.index), isMatch: false });
    }
    parts.push({ text: match[0], isMatch: true });
    end = match.index + match[0].length;
  }
  if (end < text.length) {
    parts.push({ text: text.slice(end), isMatch: false });
  }
  return parts;
}

/**
 * Splits the fully-qualified name of an entry into the parts that the search
 * matched and the rest, for emphasizing the matches.
 */
export function highlightEntry(entry: EntitySearchEntry, highlight: RegExp | null): TextPart[] {
  if (!highlight) {
    return [{ text: entry.fqn, isMatch: false }];
  }
  const parts = splitByMatches(entry.fqn, highlight);
  if (parts.some((part) => part.isMatch) || !entry.fqn.endsWith(entry.name) || entry.fqn === entry.name) {
    return parts;
  }
  // An expression like "^Abstract" matched the name, which is the end of the fully-qualified name
  const prefix = entry.fqn.slice(0, entry.fqn.length - entry.name.length);
  return [{ text: prefix, isMatch: false }, ...splitByMatches(entry.name, highlight)];
}
