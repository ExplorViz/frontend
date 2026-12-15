// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import SettingPresets from 'explorviz-frontend/src/components/right-panel/settings/setting-presets';
import { DEFAULT_PRESET_NAME, useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import 'explorviz-frontend/tests/setup-dom';

const settings = () => useUserSettingsStore.getState();
const buildingMargin = () => settings().visualizationSettings.buildingMargin.value;
const selectPreset = (name: string) =>
  fireEvent.change(screen.getByRole('combobox', { name: 'Preset' }), { target: { value: name } });

beforeEach(() => {
  settings().setVisualizationSettings(structuredClone(defaultVizSettings));
  useUserSettingsStore.setState({ presets: {}, selectedPreset: null });
  settings().updateSetting('buildingMargin', defaultVizSettings.buildingMargin.value + 1);
  settings().addPreset('Mine');
});

describe('the default settings preset', () => {
  it('applies the default settings', () => {
    render(<SettingPresets />);
    selectPreset(DEFAULT_PRESET_NAME);

    expect(buildingMargin()).toBe(defaultVizSettings.buildingMargin.value);
  });

  it('cannot be changed, deleted or renamed', () => {
    render(<SettingPresets />);
    selectPreset(DEFAULT_PRESET_NAME);

    expect(screen.getByRole('button', { name: 'Update preset' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete preset' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'New name for the selected preset' })).toBeDisabled();
  });

  it('is not stored and is refused by the store', () => {
    expect(settings().addPreset(DEFAULT_PRESET_NAME)).toBe(false);
    expect(settings().savePreset(DEFAULT_PRESET_NAME)).toBe(false);
    expect(settings().removePreset(DEFAULT_PRESET_NAME)).toBe(false);
    expect(settings().renamePreset(DEFAULT_PRESET_NAME, 'Other')).toBe(false);
    expect(settings().renamePreset('Mine', DEFAULT_PRESET_NAME)).toBe(false);
    expect(settings().presets).not.toHaveProperty(DEFAULT_PRESET_NAME);
    expect(settings().listPresets()).toEqual(['Mine']);
  });

  it('comes before the presets of the user', () => {
    render(<SettingPresets />);
    const options = screen.getAllByRole('option').map(({ textContent }) => textContent);

    expect(options.slice(1)).toEqual([DEFAULT_PRESET_NAME, 'Mine']);
  });
});

it('loads a preset of the user', () => {
  render(<SettingPresets />);
  selectPreset(DEFAULT_PRESET_NAME);
  selectPreset('Mine');

  expect(buildingMargin()).toBe(defaultVizSettings.buildingMargin.value + 1);
  expect(screen.getByRole('button', { name: 'Update preset' })).toBeEnabled();
});
