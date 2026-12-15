// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  defaultFilterSettings,
  exportFilterPresets,
  FilterPreset,
  FilterSettings,
  importFilterPresets,
  mergeFilterPresets,
  parseFilterPresets,
  parseFilterSettings,
  renameFilterPreset,
  serializeFilterSettings,
  upsertFilterPreset,
} from 'explorviz-frontend/src/utils/filter/filter-presets';
import {
  applyFilterSettings,
  captureFilterSettings,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  parsePersistedPresets,
  useFilterPresetsStore,
} from 'explorviz-frontend/src/stores/interaction/filter-presets-store';

const settings = (overrides: Partial<FilterSettings> = {}): FilterSettings => ({
  ...defaultFilterSettings(),
  filterMode: 'Hide',
  inclusionExpressions: ['com/example/**'],
  exclusionExpressions: ['**/test/**'],
  metricRanges: { ...defaultFilterSettings().metricRanges, functionCount: { min: 3, max: Infinity } },
  hideEmptyDistricts: true,
  hiddenModelTypes: ['database'],
  hiddenLanguages: ['JAVA'],
  ...overrides,
});

const preset = (name: string, overrides: Partial<FilterSettings> = {}): FilterPreset => ({
  name,
  settings: serializeFilterSettings(settings(overrides)),
  savedAt: 1,
});

describe('filter settings', () => {
  it('survive a round trip through JSON, including open upper bounds', () => {
    const original = settings({ metricRanges: { ...settings().metricRanges, lineCount: { min: 10, max: 200 } } });

    const json = JSON.parse(JSON.stringify(serializeFilterSettings(original)));

    expect(json.version).toBe(1);
    expect(json.metricRanges.functionCount).toEqual({ min: 3, max: null });
    expect(parseFilterSettings(json)).toEqual(original);
  });

  it('are no filter settings without an object with a version', () => {
    expect(parseFilterSettings(undefined)).toBeNull();
    expect(parseFilterSettings('x')).toBeNull();
    expect(parseFilterSettings([])).toBeNull();
    expect(parseFilterSettings({ filterMode: 'Hide' })).toBeNull();
  });

  it('ignore unknown and invalid fields and fall back to the defaults', () => {
    const parsed = parseFilterSettings({
      version: 99,
      filterMode: 'Explode',
      futureFilter: { anything: true },
      inclusionExpressions: ['a/**', 42, '', 'a/**'],
      exclusionExpressions: 'not an array',
      metricRanges: {
        functionCount: { min: 2, max: 1 },
        lineCount: { min: 5, max: null },
        noSuchMetric: { min: 1, max: 2 },
      },
      hideEmptyCities: 'yes',
      hideEntitiesWithoutCommunication: true,
      hiddenModelTypes: ['database', 'spaceship'],
      hiddenLanguages: ['RUST', 7],
    });

    const defaults = defaultFilterSettings();
    expect(parsed).toEqual({
      ...defaults,
      inclusionExpressions: ['a/**'],
      metricRanges: { ...defaults.metricRanges, lineCount: { min: 5, max: Infinity } },
      hideEntitiesWithoutCommunication: true,
      hiddenModelTypes: ['database'],
      hiddenLanguages: ['RUST'],
    });
  });
});

describe('filter presets', () => {
  it('are replaced in place when saved under an existing name', () => {
    const presets = [preset('a'), preset('b')];
    const replaced = upsertFilterPreset(presets, preset('a', { filterMode: 'Remove' }));

    expect(replaced.map((p) => p.name)).toEqual(['a', 'b']);
    expect(replaced[0].settings.filterMode).toBe('Remove');
    expect(upsertFilterPreset(presets, preset('c')).map((p) => p.name)).toEqual(['a', 'b', 'c']);
  });

  it('are not renamed to an empty or taken name', () => {
    const presets = [preset('a'), preset('b')];

    expect(renameFilterPreset(presets, 'a', '  ')).toBe(presets);
    expect(renameFilterPreset(presets, 'a', 'b')).toBe(presets);
    expect(renameFilterPreset(presets, 'a', '  new   name ').map((p) => p.name)).toEqual(['new name', 'b']);
  });

  it('leave out invalid entries and duplicate names when parsed', () => {
    const parsed = parseFilterPresets([
      preset('a'),
      { name: 'no settings' },
      { name: '', settings: preset('x').settings },
      { name: 'a', settings: preset('a', { filterMode: 'Remove' }).settings },
      'garbage',
    ]);

    expect(parsed).toEqual([preset('a')]);
    expect(parseFilterPresets({ not: 'an array' })).toEqual([]);
  });

  it('are exported and imported as a file, replacing presets with the same name', () => {
    const file = exportFilterPresets([preset('a', { filterMode: 'Remove' }), preset('c')]);
    const imported = importFilterPresets(file);

    const merged = mergeFilterPresets([preset('a'), preset('b')], imported);

    expect(merged.map((p) => [p.name, p.settings.filterMode])).toEqual([
      ['a', 'Remove'],
      ['b', 'Hide'],
      ['c', 'Hide'],
    ]);
    expect(() => importFilterPresets('{"something": "else"}')).toThrow();
    expect(() => importFilterPresets('not json')).toThrow();
  });
});

describe('the filter preset store', () => {
  beforeEach(() => {
    useFilterPresetsStore.setState({ landscapes: {} });
  });

  it('keeps presets per Landscape', () => {
    const { savePreset, renamePreset, deletePreset } = useFilterPresetsStore.getState();

    savePreset('landscape-a', ' focus ', settings());
    savePreset('landscape-b', 'other', settings());
    renamePreset('landscape-a', 'focus', 'core');

    expect(useFilterPresetsStore.getState().landscapes['landscape-a'].map((p) => p.name)).toEqual(['core']);
    deletePreset('landscape-a', 'core');
    expect(Object.keys(useFilterPresetsStore.getState().landscapes)).toEqual(['landscape-b']);
  });

  it('keeps only valid presets from stored JSON', () => {
    expect(parsePersistedPresets(null)).toEqual({});
    expect(parsePersistedPresets({ landscapes: [] })).toEqual({});
    expect(
      parsePersistedPresets({ landscapes: { a: [preset('ok'), { name: 'broken' }], b: 'garbage', c: [] } })
    ).toEqual({ a: [preset('ok')] });
  });
});

describe('applying filter settings', () => {
  beforeEach(() => {
    useEntityFilteringStore.getState().actions.resetFilters();
  });

  it('sets all filters, and capturing them gives the same settings', () => {
    const original = settings();

    applyFilterSettings(original);

    expect(useEntityFilteringStore.getState().inclusionExpressions).toEqual([
      { label: 'com/example/**', value: 'com/example/**' },
    ]);
    expect(useVisualizationStore.getState().hiddenModelTypes).toEqual(new Set(['database']));
    expect(captureFilterSettings()).toEqual(original);
  });

  it('resets filters that the settings leave at their default', () => {
    applyFilterSettings(settings());
    applyFilterSettings(defaultFilterSettings());

    expect(captureFilterSettings()).toEqual(defaultFilterSettings());
  });
});
