import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import {
  SnapshotInfo,
  SnapshotToken,
  TinySnapshot,
  useSnapshotTokenStore,
} from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { getResponseErrorMessage } from 'explorviz-frontend/src/utils/response-error';
import { parseSnapshotJson, stringifySnapshotJson } from 'explorviz-frontend/src/utils/snapshot/snapshot-json';

const userService = import.meta.env.VITE_USER_SERV_URL;

const NO_SNAPSHOTS: SnapshotInfo = {
  personalSnapshots: [],
  sharedSnapshots: [],
  subscribedSnapshots: [],
};

const toast = () => useToastHandlerStore.getState();

function snapshotAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=UTF-8' };
  const accessToken = useAuthStore.getState().accessToken;
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

/** The snapshots of the logged-in user. Never rejects: failures are reported and answered with no snapshots. */
export async function requestSnapshots(): Promise<SnapshotInfo> {
  const userId = encodeURIComponent(useAuthStore.getState().user?.sub || '');
  if (!userId) {
    return NO_SNAPSHOTS;
  }

  try {
    const response = await fetch(`${userService}/snapshot?owner=${userId}`, {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
    });
    if (response.ok) {
      return (await response.json()) as SnapshotInfo;
    }
    toast().showErrorToastMessage(await getResponseErrorMessage(response, 'Snapshots could not be loaded.'));
  } catch {
    console.error('Server for snapshots not available.');
  }
  return NO_SNAPSHOTS;
}

/**
 * Loads a personal or shared snapshot, or resolves to null if it does not exist.
 * If the request fails, the failure is reported and no snapshot is selected anymore.
 */
export async function requestSnapshot(
  owner: string,
  createdAt: number,
  isShared: boolean
): Promise<SnapshotToken | null> {
  const subscriber = encodeURIComponent(useAuthStore.getState().user?.sub ?? '');
  const url = `${userService}/snapshot/get?owner=${encodeURIComponent(owner)}&createdAt=${createdAt}&isShared=${isShared}&subscriber=${subscriber}`;

  let failure: string;
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
    });
    if (response.ok) {
      // The service answers with an empty body (204) if the snapshot does not exist.
      const text = await response.text();
      return text ? parseSnapshotJson<SnapshotToken>(text) : null;
    }
    failure = await getResponseErrorMessage(response, 'Snapshot could not be loaded.');
  } catch {
    failure = 'Shared snapshot does not exist or is expired.';
  }

  useSnapshotTokenStore.setState({ snapshotSelected: false, snapshotToken: null });
  toast().showErrorToastMessage(failure);
  return null;
}

/** Resolves to true if the snapshot was saved. Success and errors are reported via toasts. */
export async function saveSnapshot(content: SnapshotToken, name?: string): Promise<boolean> {
  try {
    const snapshotToken: SnapshotToken = name !== undefined ? { ...content, name: name } : content;

    const response = await fetch(`${userService}/snapshot/create`, {
      method: 'POST',
      body: stringifySnapshotJson(snapshotToken),
      headers: snapshotAuthHeaders(),
    });

    if (response.ok) {
      toast().showSuccessToastMessage(`Successfully saved snapshot "${snapshotToken.name}".`);
      return true;
    }

    const fallback =
      response.status === 422 ? 'Snapshot already exists.' : 'Something went wrong. Snapshot could not be saved.';
    toast().showErrorToastMessage(await getResponseErrorMessage(response, fallback));
  } catch (error) {
    console.error('Snapshot could not be saved:', error);
    toast().showErrorToastMessage(
      error instanceof TypeError ? 'Snapshot server could not be reached.' : 'Snapshot could not be saved.'
    );
  }
  return false;
}

/** Offers the snapshot to the user as a file download. */
export function exportSnapshotFile(exportData: SnapshotToken): void {
  const link = document.createElement('a');
  link.href = `data:text/json;charset=utf-8,${encodeURIComponent(stringifySnapshotJson(exportData))}`;
  link.download = `snapshot-${exportData.name}.explorviz`;

  link.click();
}

/** Success and errors are reported via toasts. */
export async function shareSnapshot(snapshot: TinySnapshot, expDate: number): Promise<void> {
  const result = await requestSharedCopy(snapshot, expDate);
  if (result === 'shared') {
    toast().showSuccessToastMessage(
      'Successfully shared snapshot. Use the share button of the shared snapshot to copy its URL.'
    );
  } else if (result === 'already-shared') {
    toast().showInfoToastMessage('A shared version already exists.');
  }
}

/**
 * Shares the snapshot without expiry unless it is shared already, so that anyone logged in can open it by its link.
 * Resolves to false, after reporting it, if it could not be shared.
 */
export async function shareSnapshotForLink(snapshot: TinySnapshot): Promise<boolean> {
  return (await requestSharedCopy(snapshot, 0)) !== 'failed';
}

/** Creates the shared copy of a personal snapshot. Only failures are reported. */
async function requestSharedCopy(
  snapshot: TinySnapshot,
  expDate: number
): Promise<'shared' | 'already-shared' | 'failed'> {
  const url = `${userService}/snapshot/share?owner=${encodeURIComponent(snapshot.owner)}&createdAt=${snapshot.createdAt}&deleteAt=${expDate}`;

  const response = await sendSnapshotChange(url, 'PUT');
  if (!response) return 'failed';

  if (response.status === 200) return 'shared';
  if (response.status === 222) return 'already-shared';
  toast().showErrorToastMessage(
    await getResponseErrorMessage(response, 'Something went wrong. Snapshot could not be shared.')
  );
  return 'failed';
}

/** Deletes the snapshot, or unsubscribes from it if `subscribed`. Success and errors are reported via toasts. */
export async function deleteSnapshot(snapshot: TinySnapshot, isShared: boolean, subscribed: boolean): Promise<void> {
  const owner = encodeURIComponent(snapshot.owner);

  if (subscribed) {
    const subscriber = encodeURIComponent(useAuthStore.getState().user?.sub ?? '');
    const response = await sendSnapshotChange(
      `${userService}/snapshot/unsubscribe?owner=${owner}&createdAt=${snapshot.createdAt}&subscriber=${subscriber}`,
      'PUT'
    );
    if (!response) return;

    if (response.ok) {
      toast().showSuccessToastMessage('Subscribed Snapshot successfully deleted.');
    } else {
      toast().showErrorToastMessage(
        await getResponseErrorMessage(response, 'Subscribed Snapshot could not be deleted.')
      );
    }
    return;
  }

  const response = await sendSnapshotChange(
    `${userService}/snapshot/delete?owner=${owner}&createdAt=${snapshot.createdAt}&isShared=${isShared}`,
    'DELETE'
  );
  if (!response) return;

  if (response.ok) {
    toast().showSuccessToastMessage('Successfully deleted snapshot.');
  } else {
    toast().showErrorToastMessage(
      await getResponseErrorMessage(response, 'Something went wrong. Snapshot could not be deleted.')
    );
  }
}

/** Resolves to undefined, after reporting it, if the snapshot server could not be reached. */
async function sendSnapshotChange(url: string, method: 'PUT' | 'DELETE'): Promise<Response | undefined> {
  try {
    return await fetch(url, { method, headers: snapshotAuthHeaders() });
  } catch {
    toast().showErrorToastMessage('Snapshot server could not be reached.');
    return undefined;
  }
}
