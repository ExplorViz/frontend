// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Snapshot from 'explorviz-frontend/src/components/right-panel/snapshot';
import { RightPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import 'explorviz-frontend/tests/setup-dom';

vi.mock('explorviz-frontend/src/utils/snapshot/snapshot-requests', () => ({
  requestSnapshots: () => new Promise(() => {}),
  deleteSnapshot: vi.fn(),
  exportSnapshotFile: vi.fn(),
  saveSnapshot: vi.fn(),
}));

const renderSnapshot = () =>
  render(<Snapshot landscapeData={null} landscapeToken={null} annotationData={[]} minimizedAnnotations={[]} />);
const nameInput = () => screen.getByLabelText('Name of the new snapshot');

beforeEach(() => {
  usePanelsStore.getState().reset();
});

it('focuses the name input when the right panel opens with the Snapshot', () => {
  renderSnapshot();
  expect(nameInput()).not.toHaveFocus();

  act(() => usePanelsStore.getState().open('right', RightPanelComponent.Snapshot));

  expect(nameInput()).toHaveFocus();
});

it('focuses the name input again when the shown Snapshot is opened again', () => {
  usePanelsStore.getState().open('right', RightPanelComponent.Snapshot);
  renderSnapshot();
  expect(nameInput()).toHaveFocus();

  act(() => nameInput().blur());
  act(() => usePanelsStore.getState().open('right', RightPanelComponent.Snapshot));

  expect(nameInput()).toHaveFocus();
});

it('leaves the focus alone while another component is shown', () => {
  renderSnapshot();

  act(() => usePanelsStore.getState().open('right', RightPanelComponent.Settings));

  expect(nameInput()).not.toHaveFocus();
});
