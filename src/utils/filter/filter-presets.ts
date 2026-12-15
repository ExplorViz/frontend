import { Language, MODEL_TYPES, ModelType, SUPPORTED_LANGUAGES } from 'explorviz-frontend/src/schemes/flat-landscape';
import { BUILDING_METRIC_NAMES } from 'explorviz-frontend/src/settings/settings-schemas';

/*
 * Filter Presets: saved, named combinations of all filter settings. This module
 * only turns filter settings into JSON and back; reading and applying them on
 * the stores is done by `entity-filtering-store`.
 *
 * Everything read back (from the browser, a Snapshot or an imported file) may
 * come from an older or newer version of the frontend, so parsing never throws:
 * fields that are unknown or invalid are ignored and the default is used.
 */

/** Version of the JSON written for filter settings and preset files. */
export const FILTER_SETTINGS_VERSION = 1;

export type FilterMode = 'Hide' | 'Remove';

/** All filter settings of the filter panel, as the stores hold them. */
export type FilterSettings = {
  filterMode: FilterMode;
  inclusionExpressions: readonly string[];
  exclusionExpressions: readonly string[];
  /** Inclusive ranges by Building metric; an upper bound of `Infinity` is open. */
  metricRanges: Readonly<Record<string, { readonly min: number; readonly max: number }>>;
  hideEmptyDistricts: boolean;
  hideEmptyCities: boolean;
  minimizeClosedDistricts: boolean;
  minimizeClosedCities: boolean;
  hideEntitiesWithoutCommunication: boolean;
  hiddenModelTypes: readonly ModelType[];
  hiddenLanguages: readonly Language[];
};

/** Filter settings as JSON: an open upper bound is `null`, as JSON has no `Infinity`. */
export type SerializedFilterSettings = {
  version: number;
  filterMode: FilterMode;
  inclusionExpressions: string[];
  exclusionExpressions: string[];
  metricRanges: Record<string, { min: number; max: number | null }>;
  hideEmptyDistricts: boolean;
  hideEmptyCities: boolean;
  minimizeClosedDistricts: boolean;
  minimizeClosedCities: boolean;
  hideEntitiesWithoutCommunication: boolean;
  hiddenModelTypes: ModelType[];
  hiddenLanguages: Language[];
};

export type FilterPreset = {
  name: string;
  settings: SerializedFilterSettings;
  savedAt: number;
};

/** The settings after "Reset All": nothing is filtered. */
export function defaultFilterSettings(): FilterSettings {
  return {
    filterMode: 'Remove',
    inclusionExpressions: [],
    exclusionExpressions: [],
    metricRanges: Object.fromEntries(BUILDING_METRIC_NAMES.map((name) => [name, { min: 0, max: Infinity }])),
    hideEmptyDistricts: false,
    hideEmptyCities: false,
    minimizeClosedDistricts: false,
    minimizeClosedCities: false,
    hideEntitiesWithoutCommunication: false,
    hiddenModelTypes: [],
    hiddenLanguages: [],
  };
}

export function serializeFilterSettings(settings: FilterSettings): SerializedFilterSettings {
  return {
    version: FILTER_SETTINGS_VERSION,
    filterMode: settings.filterMode,
    inclusionExpressions: [...settings.inclusionExpressions],
    exclusionExpressions: [...settings.exclusionExpressions],
    metricRanges: Object.fromEntries(
      Object.entries(settings.metricRanges).map(([name, range]) => [
        name,
        { min: range.min, max: Number.isFinite(range.max) ? range.max : null },
      ])
    ),
    hideEmptyDistricts: settings.hideEmptyDistricts,
    hideEmptyCities: settings.hideEmptyCities,
    minimizeClosedDistricts: settings.minimizeClosedDistricts,
    minimizeClosedCities: settings.minimizeClosedCities,
    hideEntitiesWithoutCommunication: settings.hideEntitiesWithoutCommunication,
    hiddenModelTypes: [...settings.hiddenModelTypes],
    hiddenLanguages: [...settings.hiddenLanguages],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** The distinct non-empty strings of the array, or the fallback if it is no array. */
function parseStrings(value: unknown, fallback: readonly string[]): readonly string[] {
  if (!Array.isArray(value)) return fallback;
  const strings = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  return [...new Set(strings)];
}

function parseMembers<T extends string>(value: unknown, known: readonly T[], fallback: readonly T[]): readonly T[] {
  if (!Array.isArray(value)) return fallback;
  return parseStrings(value, []).filter((item): item is T => (known as readonly string[]).includes(item));
}

function parseMetricRanges(value: unknown, fallback: FilterSettings['metricRanges']): FilterSettings['metricRanges'] {
  if (!isRecord(value)) return fallback;
  const ranges: Record<string, { min: number; max: number }> = { ...fallback };
  for (const name of BUILDING_METRIC_NAMES) {
    const range = value[name];
    if (!isRecord(range)) continue;
    const min = range.min;
    const max = range.max === null ? Infinity : range.max;
    if (typeof min !== 'number' || !Number.isFinite(min) || typeof max !== 'number' || Number.isNaN(max)) continue;
    if (max < min) continue;
    ranges[name] = { min, max };
  }
  return ranges;
}

/**
 * Filter settings from JSON of any version, or null if it is no filter settings at
 * all (no object with a numeric `version`). Invalid or unknown fields are ignored.
 */
export function parseFilterSettings(value: unknown): FilterSettings | null {
  if (!isRecord(value) || typeof value.version !== 'number') return null;
  const defaults = defaultFilterSettings();
  return {
    filterMode: value.filterMode === 'Hide' || value.filterMode === 'Remove' ? value.filterMode : defaults.filterMode,
    inclusionExpressions: parseStrings(value.inclusionExpressions, defaults.inclusionExpressions),
    exclusionExpressions: parseStrings(value.exclusionExpressions, defaults.exclusionExpressions),
    metricRanges: parseMetricRanges(value.metricRanges, defaults.metricRanges),
    hideEmptyDistricts: parseBoolean(value.hideEmptyDistricts, defaults.hideEmptyDistricts),
    hideEmptyCities: parseBoolean(value.hideEmptyCities, defaults.hideEmptyCities),
    minimizeClosedDistricts: parseBoolean(value.minimizeClosedDistricts, defaults.minimizeClosedDistricts),
    minimizeClosedCities: parseBoolean(value.minimizeClosedCities, defaults.minimizeClosedCities),
    hideEntitiesWithoutCommunication: parseBoolean(
      value.hideEntitiesWithoutCommunication,
      defaults.hideEntitiesWithoutCommunication
    ),
    hiddenModelTypes: parseMembers(value.hiddenModelTypes, MODEL_TYPES, defaults.hiddenModelTypes),
    hiddenLanguages: parseMembers(value.hiddenLanguages, SUPPORTED_LANGUAGES, defaults.hiddenLanguages),
  };
}

export function normalizePresetName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Presets from JSON of any version; invalid entries are left out, and of equal names the first counts. */
export function parseFilterPresets(value: unknown): FilterPreset[] {
  if (!Array.isArray(value)) return [];
  const presets: FilterPreset[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.name !== 'string') continue;
    const name = normalizePresetName(entry.name);
    const settings = parseFilterSettings(entry.settings);
    if (name === '' || settings === null || presets.some((preset) => preset.name === name)) continue;
    presets.push({
      name,
      settings: serializeFilterSettings(settings),
      savedAt: typeof entry.savedAt === 'number' ? entry.savedAt : 0,
    });
  }
  return presets;
}

/** Adds the preset, or replaces the one with the same name in its place. */
export function upsertFilterPreset(presets: readonly FilterPreset[], preset: FilterPreset): FilterPreset[] {
  const index = presets.findIndex((existing) => existing.name === preset.name);
  if (index === -1) return [...presets, preset];
  return presets.map((existing, i) => (i === index ? preset : existing));
}

/** Renames a preset. Returns the presets unchanged if the new name is empty or taken by another preset. */
export function renameFilterPreset(
  presets: readonly FilterPreset[],
  from: string,
  to: string
): readonly FilterPreset[] {
  const name = normalizePresetName(to);
  if (name === '' || (name !== from && presets.some((preset) => preset.name === name))) return presets;
  return presets.map((preset) => (preset.name === from ? { ...preset, name } : preset));
}

/** A preset file for export: all presets of a Landscape. */
export function exportFilterPresets(presets: readonly FilterPreset[]): string {
  return JSON.stringify({ version: FILTER_SETTINGS_VERSION, presets }, null, 2);
}

/** The presets of a file written by {@link exportFilterPresets}; throws if the text is no preset file. */
export function importFilterPresets(text: string): FilterPreset[] {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || !Array.isArray(value.presets)) {
    throw new Error('The file contains no filter presets.');
  }
  return parseFilterPresets(value.presets);
}

/** Merges imported presets into existing ones; imported presets replace those with the same name. */
export function mergeFilterPresets(
  presets: readonly FilterPreset[],
  imported: readonly FilterPreset[]
): FilterPreset[] {
  return imported.reduce<FilterPreset[]>((result, preset) => upsertFilterPreset(result, preset), [...presets]);
}
