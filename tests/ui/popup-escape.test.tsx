// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PopupCoordinator from 'explorviz-frontend/src/components/canvas/popups/popup-coordinator';
import PopupData from 'explorviz-frontend/src/stores/ui/popup-data';
import 'explorviz-frontend/tests/setup-dom';

const popupData = {
  entityId: 'entity-1',
  entity: { id: 'entity-1' },
  mouseX: 100,
  mouseY: 100,
  wasMoved: false,
  isPinned: false,
  sharedBy: '',
  hovered: false,
  menuId: null,
} as unknown as PopupData;

it('closes the popup on Escape after a click on it', () => {
  const removePopup = vi.fn();
  render(
    <PopupCoordinator
      popupData={popupData}
      addAnnotationForPopup={vi.fn()}
      pinPopup={vi.fn()}
      removePopup={removePopup}
      updatePopup={vi.fn()}
      sharePopup={vi.fn()}
    />
  );
  const popup = document.querySelector<HTMLElement>('.draggable-popover')!;

  // Browsers focus the closest focusable ancestor of a clicked element
  expect(popup).toHaveAttribute('tabindex', '-1');
  popup.focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

  expect(removePopup).toHaveBeenCalledWith('entity-1');
});
