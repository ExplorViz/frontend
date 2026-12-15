// @vitest-environment jsdom
import { act, fireEvent, render } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import HotkeyHandler from 'explorviz-frontend/src/components/canvas/input/hotkey-handler';
import { LeftPanelContext } from 'explorviz-frontend/src/components/left-panel/left-panel-context';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import { RightPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { useShortcutOverlayStore } from 'explorviz-frontend/src/stores/ui/shortcut-overlay-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { use } from 'react';
import 'explorviz-frontend/tests/setup-dom';

const openSearch = vi.fn();

// Replaces only openSearch of the default context
function WithContext() {
  const context = use(LeftPanelContext);
  return (
    <LeftPanelContext value={{ ...context, openSearch }}>
      <HotkeyHandler />
    </LeftPanelContext>
  );
}

const press = (key: string, init: KeyboardEventInit = {}) => act(() => fireEvent.keyDown(window, { key, ...init }));
const minimapEnabled = () => useUserSettingsStore.getState().visualizationSettings.isMinimapEnabled.value;

beforeEach(() => {
  useUserSettingsStore.getState().setVisualizationSettings(structuredClone(defaultVizSettings));
  useShortcutOverlayStore.setState({ show: false });
});

it('toggles the shortcut overlay with ?', () => {
  render(<WithContext />);

  press('?', { shiftKey: true });
  expect(useShortcutOverlayStore.getState().show).toBe(true);

  press('?', { shiftKey: true });
  expect(useShortcutOverlayStore.getState().show).toBe(false);
});

it('runs the shortcuts of the table', () => {
  render(<WithContext />);
  const before = minimapEnabled();

  press('m');
  expect(minimapEnabled()).toBe(!before);

  press('f', { ctrlKey: true });
  expect(openSearch).toHaveBeenCalledWith('landscape');
});

it('ignores the other shortcuts while the overlay is shown', () => {
  render(<WithContext />);
  const before = minimapEnabled();
  useShortcutOverlayStore.setState({ show: true });

  press('m');
  press('f', { ctrlKey: true });

  expect(minimapEnabled()).toBe(before);
  expect(openSearch).not.toHaveBeenCalled();
});

it('opens the Snapshot with Cmd/Ctrl+S instead of saving the page', () => {
  usePanelsStore.getState().reset();
  render(<WithContext />);

  const event = new KeyboardEvent('keydown', { key: 's', metaKey: true, cancelable: true });
  act(() => {
    window.dispatchEvent(event);
  });

  expect(event.defaultPrevented).toBe(true);
  expect(usePanelsStore.getState().right).toEqual({ open: true, component: RightPanelComponent.Snapshot });
});
