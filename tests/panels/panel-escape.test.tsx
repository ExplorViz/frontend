// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { beforeEach, expect, it } from 'vitest';
import Panel from 'explorviz-frontend/src/components/app-shell/panel';
import { LeftPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import 'explorviz-frontend/tests/setup-dom';

beforeEach(() => {
  usePanelsStore.getState().reset();
  usePanelsStore.getState().open('left', LeftPanelComponent.Search);
});

const renderPanel = (field: JSX.Element) =>
  render(
    <Panel side="left" open>
      {field}
    </Panel>
  );

it('closes the panel on Escape inside it', () => {
  renderPanel(<input aria-label="Field" />);

  fireEvent.keyDown(screen.getByLabelText('Field'), { key: 'Escape' });

  expect(usePanelsStore.getState().left).toEqual({ open: false, component: LeftPanelComponent.Search });
});

it('ignores other keys', () => {
  renderPanel(<input aria-label="Field" />);

  fireEvent.keyDown(screen.getByLabelText('Field'), { key: 'Enter' });

  expect(usePanelsStore.getState().left.open).toBe(true);
});

it('stays open when an element within handled Escape', () => {
  renderPanel(
    <input
      aria-label="Field"
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.preventDefault();
      }}
    />
  );

  fireEvent.keyDown(screen.getByLabelText('Field'), { key: 'Escape' });

  expect(usePanelsStore.getState().left.open).toBe(true);
});

it('takes the focus from a click on its plain text, so Escape there closes it too', () => {
  renderPanel(<p>Plain text</p>);
  const panel = document.getElementById('leftPanel')!;

  // Browsers focus the closest focusable ancestor of a clicked element
  expect(panel).toHaveAttribute('tabindex', '-1');
  panel.focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

  expect(usePanelsStore.getState().left.open).toBe(false);
});

it('stays open on Escape in a popup portalled out of it', () => {
  renderPanel(createPortal(<input aria-label="Popup field" />, document.body));

  fireEvent.keyDown(screen.getByLabelText('Popup field'), { key: 'Escape' });

  expect(usePanelsStore.getState().left.open).toBe(true);
});

it('stays open when a popup handled Escape in a captured document listener first', () => {
  // As the bottom bar's star point menu does, so Escape only closes the menu
  const closeMenu = (event: KeyboardEvent) => event.preventDefault();
  document.addEventListener('keydown', closeMenu, true);
  try {
    renderPanel(<input aria-label="Field" />);

    fireEvent.keyDown(screen.getByLabelText('Field'), { key: 'Escape' });

    expect(usePanelsStore.getState().left.open).toBe(true);
  } finally {
    document.removeEventListener('keydown', closeMenu, true);
  }
});

it('stays open on Escape in an open dropdown within, which closes itself', () => {
  renderPanel(
    <div className="dropdown show">
      <button type="button" aria-expanded="true">
        Menu
      </button>
    </div>
  );

  fireEvent.keyDown(screen.getByRole('button', { name: 'Menu' }), { key: 'Escape' });

  expect(usePanelsStore.getState().left.open).toBe(true);
});
