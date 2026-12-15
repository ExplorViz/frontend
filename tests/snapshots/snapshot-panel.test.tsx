// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Snapshot from 'explorviz-frontend/src/components/right-panel/snapshot';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { SnapshotInfo, TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { RightPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import 'explorviz-frontend/tests/setup-dom';

const requests = vi.hoisted(() => ({
  requestSnapshots: vi.fn(),
  shareSnapshotForLink: vi.fn(),
  copySnapshotLink: vi.fn(),
  deleteAllSnapshots: vi.fn(),
}));

vi.mock('explorviz-frontend/src/utils/snapshot/snapshot-requests', () => ({
  requestSnapshots: requests.requestSnapshots,
  shareSnapshotForLink: requests.shareSnapshotForLink,
  deleteSnapshot: vi.fn(),
  deleteAllSnapshots: requests.deleteAllSnapshots,
  exportSnapshotFile: vi.fn(),
  saveSnapshot: vi.fn(),
}));

vi.mock('explorviz-frontend/src/utils/snapshot/snapshot-link', () => ({
  copySnapshotLink: requests.copySnapshotLink,
}));

const landscapeToken = { value: 'landscape-1' } as TinySnapshot['landscapeToken'];
const personal: TinySnapshot = { owner: 'me', createdAt: 1, name: 'Personal', landscapeToken };
const sharedLater: TinySnapshot = { owner: 'me', createdAt: 2, name: 'Shared later', landscapeToken };
const snapshotInfo = (shared: TinySnapshot[] = []): SnapshotInfo => ({
  personalSnapshots: [personal, sharedLater],
  sharedSnapshots: shared,
  subscribedSnapshots: [],
});

const renderSnapshot = () =>
  render(
    <Snapshot landscapeData={null} landscapeToken={landscapeToken} annotationData={[]} minimizedAnnotations={[]} />
  );
const nameInput = () => screen.getByLabelText('Name of the new snapshot');

beforeEach(() => {
  usePanelsStore.getState().reset();
  vi.clearAllMocks();
  requests.requestSnapshots.mockReturnValue(new Promise(() => {}));
  requests.copySnapshotLink.mockResolvedValue(true);
  useAuthStore.setState({ user: { sub: 'me', name: 'Me', nickname: 'me' } as never });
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

it('shares a personal snapshot before copying its link', async () => {
  requests.requestSnapshots.mockResolvedValue(snapshotInfo());
  requests.shareSnapshotForLink.mockResolvedValue(true);
  renderSnapshot();

  fireEvent.click(await screen.findByRole('button', { name: 'Copy link to snapshot Personal' }));

  expect(requests.shareSnapshotForLink).toHaveBeenCalledWith(personal);
  const [snapshot, shared] = requests.copySnapshotLink.mock.calls[0];
  expect(snapshot).toBe(personal);
  expect(await shared).toBe(true);
  // The shared copy is listed after reloading
  await vi.waitFor(() => expect(requests.requestSnapshots).toHaveBeenCalledTimes(2));
});

it('copies the link of a snapshot that is shared already without sharing it again', async () => {
  requests.requestSnapshots.mockResolvedValue(snapshotInfo([sharedLater]));
  renderSnapshot();

  const [personalRow] = await screen.findAllByRole('button', { name: 'Copy link to snapshot Shared later' });
  fireEvent.click(personalRow);

  expect(requests.shareSnapshotForLink).not.toHaveBeenCalled();
  expect(requests.copySnapshotLink).toHaveBeenCalledWith(sharedLater);
});

it('deletes all personal snapshots of the landscape after confirming', async () => {
  requests.requestSnapshots.mockResolvedValue(snapshotInfo([sharedLater]));
  requests.deleteAllSnapshots.mockResolvedValue(2);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderSnapshot();

  const deleteAll = await screen.findByRole('button', { name: 'Delete all' });
  await waitFor(() => expect(deleteAll).toBeEnabled());
  fireEvent.click(deleteAll);

  expect(confirm).toHaveBeenCalledWith('Delete all 2 of your snapshots of this landscape? This cannot be undone.');
  await waitFor(() => expect(requests.requestSnapshots).toHaveBeenCalledTimes(2));
  expect(requests.deleteAllSnapshots).toHaveBeenCalledWith([sharedLater, personal]);
  confirm.mockRestore();
});

it('deletes nothing when deleting all is not confirmed', async () => {
  requests.requestSnapshots.mockResolvedValue(snapshotInfo());
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  renderSnapshot();

  const deleteAll = await screen.findByRole('button', { name: 'Delete all' });
  await waitFor(() => expect(deleteAll).toBeEnabled());
  fireEvent.click(deleteAll);

  expect(requests.deleteAllSnapshots).not.toHaveBeenCalled();
  confirm.mockRestore();
});
