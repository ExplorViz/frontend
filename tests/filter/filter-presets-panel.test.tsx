// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import FilterPresets from 'explorviz-frontend/src/components/left-panel/filter/filter-presets';
import { LandscapeToken, useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useFilterPresetsStore } from 'explorviz-frontend/src/stores/interaction/filter-presets-store';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import 'explorviz-frontend/tests/setup-dom';

const token = { value: 'landscape-a', alias: 'A' } as LandscapeToken;

const filtering = () => useEntityFilteringStore.getState();

const saveAs = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Save as…' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Preset name' }), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
};

const presetSelect = () => screen.getByRole('combobox', { name: 'Preset' });

beforeEach(() => {
  localStorage.clear();
  useLandscapeTokenStore.setState({ token });
  useFilterPresetsStore.setState({ landscapes: {} });
  filtering().actions.resetFilters();
});

it('saves the current filters as a preset and applies it again', () => {
  render(<FilterPresets />);

  filtering().actions.setFilterMode('Hide');
  filtering().actions.setInclusionExpressions([{ label: 'com/**', value: 'com/**' }]);
  useVisualizationStore.getState().actions.toggleLanguageVisibility('JAVA');
  saveAs('Java hidden');

  expect(useFilterPresetsStore.getState().landscapes['landscape-a'].map((p) => p.name)).toEqual(['Java hidden']);
  expect(presetSelect()).toHaveValue('Java hidden');

  filtering().actions.resetFilters();
  expect(filtering().filterMode).toBe('Remove');

  fireEvent.change(presetSelect(), { target: { value: 'Java hidden' } });

  expect(filtering().filterMode).toBe('Hide');
  expect(filtering().inclusionExpressions).toEqual([{ label: 'com/**', value: 'com/**' }]);
  expect(useVisualizationStore.getState().hiddenLanguages).toEqual(new Set(['JAVA']));
});

it('overwrites, renames and deletes the chosen preset', () => {
  render(<FilterPresets />);
  saveAs('mine');

  filtering().actions.setHideEmptyCities(true);
  fireEvent.click(screen.getByRole('button', { name: 'Overwrite' }));
  expect(useFilterPresetsStore.getState().landscapes['landscape-a'][0].settings.hideEmptyCities).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: 'Rename preset' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'New preset name' }), { target: { value: 'renamed' } });
  fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
  expect(presetSelect()).toHaveValue('renamed');

  fireEvent.click(screen.getByRole('button', { name: 'Delete preset' }));
  expect(useFilterPresetsStore.getState().landscapes['landscape-a']).toBeUndefined();
  expect(presetSelect()).toBeDisabled();
});
