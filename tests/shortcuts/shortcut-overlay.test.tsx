// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import ShortcutOverlay from 'explorviz-frontend/src/components/app-shell/shortcut-overlay';
import { useShortcutOverlayStore } from 'explorviz-frontend/src/stores/ui/shortcut-overlay-store';
import 'explorviz-frontend/tests/setup-dom';

beforeEach(() => {
  useShortcutOverlayStore.setState({ show: false });
});

const open = () => act(() => useShortcutOverlayStore.getState().setShow(true));

it('is hidden until opened', () => {
  render(<ShortcutOverlay />);

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('lists the shortcuts by group in a labelled dialog', async () => {
  render(<ShortcutOverlay />);
  open();

  const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
  const view = within(dialog).getByRole('region', { name: 'View' });
  expect(within(view).getByText('Show or hide the mini map')).toBeInTheDocument();
  expect(within(view).getByText('M').tagName).toBe('KBD');
  expect(within(dialog).getByRole('region', { name: 'Search' })).toHaveTextContent(/Search the landscape(Ctrl|Cmd)\+F/);
});

it('moves focus into the dialog', async () => {
  render(<ShortcutOverlay />);
  open();

  const dialog = await screen.findByRole('dialog');
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
});

it('closes with Escape', async () => {
  render(<ShortcutOverlay />);
  open();

  await screen.findByRole('dialog');
  await userEvent.keyboard('{Escape}');

  expect(useShortcutOverlayStore.getState().show).toBe(false);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('closes with its close button', async () => {
  render(<ShortcutOverlay />);
  open();

  fireEvent.click(await screen.findByRole('button', { name: 'Close keyboard shortcuts' }));

  expect(useShortcutOverlayStore.getState().show).toBe(false);
});
