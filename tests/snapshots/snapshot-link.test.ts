// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { copySnapshotLink, snapshotLink } from 'explorviz-frontend/src/utils/snapshot/snapshot-link';

const snapshot: TinySnapshot = {
  owner: 'auth0|owner',
  createdAt: 1700000000000,
  name: 'My snapshot',
  landscapeToken: { value: 'landscape-1' } as TinySnapshot['landscapeToken'],
};

const writeText = vi.fn();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

it('links to the shared copy of the snapshot', () => {
  const url = new URL(snapshotLink(snapshot));

  expect(url.pathname).toBe('/visualization');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    landscapeToken: 'landscape-1',
    owner: 'auth0|owner',
    createdAt: '1700000000000',
    sharedSnapshot: 'true',
  });
});

it('copies the link once the snapshot is shared', async () => {
  const success = vi.spyOn(useToastHandlerStore.getState(), 'showSuccessToastMessage');

  expect(await copySnapshotLink(snapshot, Promise.resolve(true))).toBe(true);

  expect(writeText).toHaveBeenCalledWith(snapshotLink(snapshot));
  expect(success).toHaveBeenCalledOnce();
});

it('copies nothing and reports nothing more if the snapshot could not be shared', async () => {
  const error = vi.spyOn(useToastHandlerStore.getState(), 'showErrorToastMessage');

  expect(await copySnapshotLink(snapshot, Promise.resolve(false))).toBe(false);

  expect(writeText).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
});

it('reports when the clipboard refuses the link', async () => {
  writeText.mockRejectedValue(new Error('denied'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const error = vi.spyOn(useToastHandlerStore.getState(), 'showErrorToastMessage');

  expect(await copySnapshotLink(snapshot)).toBe(false);

  expect(error).toHaveBeenCalledOnce();
});
