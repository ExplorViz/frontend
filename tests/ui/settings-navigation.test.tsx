// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Settings from 'explorviz-frontend/src/components/right-panel/settings/settings';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import 'explorviz-frontend/tests/setup-dom';

const renderSettings = () => render(<Settings enterFullscreen={() => {}} setGamepadSupport={() => {}} />);
const search = (query: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), { target: { value: query } });
const groupToggle = (group: string) =>
  within(screen.getByRole('region', { name: group })).getByRole('button', { name: group });
const switchesOf = (group: string) => within(screen.getByRole('region', { name: group })).queryAllByRole('switch');

beforeEach(() => {
  useUserSettingsStore.getState().setVisualizationSettings(structuredClone(defaultVizSettings));
  localStorage.clear();
  // jsdom does not scroll
  Element.prototype.scrollTo = vi.fn();
});

it('collapses the groups by default', () => {
  renderSettings();

  expect(groupToggle('Metrics')).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryAllByRole('switch')).toHaveLength(0);
});

it('shows only the groups with settings that match the search, expanded', () => {
  renderSettings();
  search('background');

  expect(groupToggle('Colors')).toHaveAttribute('aria-expanded', 'true');
  expect(screen.queryByRole('region', { name: 'Metrics' })).not.toBeInTheDocument();
});

it('shows a whole group when the search matches its name', () => {
  renderSettings();
  fireEvent.click(groupToggle('Metrics'));
  const metricCount = switchesOf('Metrics').length;
  fireEvent.click(groupToggle('Metrics'));
  search('metrics');

  expect(switchesOf('Metrics')).toHaveLength(metricCount);
});

it('says when no setting matches the search', () => {
  renderSettings();
  search('no such setting');

  expect(screen.queryAllByRole('region')).toHaveLength(0);
  expect(screen.getByText(/No settings match/)).toBeInTheDocument();
});

it('remembers expanded groups', () => {
  const { unmount } = renderSettings();
  fireEvent.click(groupToggle('Metrics'));
  expect(groupToggle('Metrics')).toHaveAttribute('aria-expanded', 'true');
  expect(switchesOf('Metrics').length).toBeGreaterThan(0);

  unmount();
  renderSettings();
  expect(groupToggle('Metrics')).toHaveAttribute('aria-expanded', 'true');
  expect(groupToggle('Colors')).toHaveAttribute('aria-expanded', 'false');
});

it('expands and collapses all groups and the presets at once', () => {
  renderSettings();
  fireEvent.click(screen.getByRole('button', { name: 'Expand all groups' }));
  expect(screen.getAllByRole('switch').length).toBeGreaterThan(0);
  expect(screen.getByRole('combobox', { name: 'Preset' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Collapse all groups' }));
  expect(screen.queryAllByRole('switch')).toHaveLength(0);
  expect(screen.queryByRole('combobox', { name: 'Preset' })).not.toBeInTheDocument();
});

it('collapses the presets by default and remembers expanding them', () => {
  const { unmount } = renderSettings();
  expect(groupToggle('Presets')).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('combobox', { name: 'Preset' })).not.toBeInTheDocument();

  fireEvent.click(groupToggle('Presets'));
  expect(screen.getByRole('combobox', { name: 'Preset' })).toBeInTheDocument();

  unmount();
  renderSettings();
  expect(groupToggle('Presets')).toHaveAttribute('aria-expanded', 'true');
});

it('expands a collapsed group when jumping to it', async () => {
  renderSettings();
  fireEvent.change(screen.getByRole('combobox', { name: 'Jump to group' }), { target: { value: 'Metrics' } });
  await act(() => new Promise(requestAnimationFrame));

  expect(groupToggle('Metrics')).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('combobox', { name: 'Jump to group' })).toHaveValue('Metrics');
});
