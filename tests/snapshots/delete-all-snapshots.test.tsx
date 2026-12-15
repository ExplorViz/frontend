// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import SnapshotSelection from 'explorviz-frontend/src/components/landscapes/snapshot-selection';
import { SnapshotInfo, TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import 'explorviz-frontend/tests/setup-dom';

const requests = vi.hoisted(() => ({ deleteAllSnapshots: vi.fn() }));

vi.mock('explorviz-frontend/src/utils/snapshot/snapshot-requests', () => ({
  deleteAllSnapshots: requests.deleteAllSnapshots,
  deleteSnapshot: vi.fn(),
  saveSnapshot: vi.fn(),
  shareSnapshot: vi.fn(),
  exportSnapshotFile: vi.fn(),
}));

const landscapeToken = { value: 'landscape-1' } as TinySnapshot['landscapeToken'];
const first: TinySnapshot = { owner: 'me', createdAt: 1, name: 'First', landscapeToken };
const second: TinySnapshot = { owner: 'me', createdAt: 2, name: 'Second', landscapeToken };
const info = (personalSnapshots: TinySnapshot[]): SnapshotInfo => ({
  personalSnapshots,
  sharedSnapshots: [],
  subscribedSnapshots: [],
});

const renderSelection = (personalSnapshots: TinySnapshot[], reload = vi.fn()) =>
  render(
    <SnapshotSelection
      snapshotInfo={info(personalSnapshots)}
      selectPersonalToken={vi.fn()}
      selectSharedToken={vi.fn()}
      reload={reload}
    />
  );

beforeEach(() => {
  vi.clearAllMocks();
  requests.deleteAllSnapshots.mockResolvedValue(2);
});

it('deletes all personal snapshots after confirming, then reloads', async () => {
  const reload = vi.fn();
  renderSelection([first, second], reload);

  fireEvent.click(screen.getByRole('button', { name: 'Delete all' }));
  expect(requests.deleteAllSnapshots).not.toHaveBeenCalled();
  expect(screen.getByText(/Delete all 2 personal snapshots\?/)).toBeInTheDocument();

  fireEvent.click(screen.getAllByRole('button', { name: 'Delete all' }).at(-1)!);

  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(requests.deleteAllSnapshots).toHaveBeenCalledWith([first, second]);
});

it('deletes nothing when cancelled', () => {
  renderSelection([first, second]);

  fireEvent.click(screen.getByRole('button', { name: 'Delete all' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(requests.deleteAllSnapshots).not.toHaveBeenCalled();
});

it('is disabled without personal snapshots', () => {
  renderSelection([]);
  expect(screen.getByRole('button', { name: 'Delete all' })).toBeDisabled();
});
