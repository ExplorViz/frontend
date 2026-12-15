import { TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';

const linkBase = import.meta.env.VITE_SHARE_SNAPSHOT_URL || `${window.location.origin}/`;

/**
 * The URL that opens the shared copy of the snapshot. Anyone logged in can open it while the shared copy exists,
 * see SnapshotResource#getSnapshot of the user service.
 */
export function snapshotLink(snapshot: TinySnapshot): string {
  const params = new URLSearchParams({
    landscapeToken: snapshot.landscapeToken.value,
    owner: snapshot.owner,
    createdAt: String(snapshot.createdAt),
    sharedSnapshot: 'true',
  });
  return `${linkBase}visualization?${params}`;
}

/**
 * Copies the link to the snapshot to the clipboard. `shared` resolves to whether the snapshot is shared and so can be
 * opened by the link, e.g. once it was shared on demand; nothing is copied if it resolves to false.
 * Success and clipboard errors are reported via toasts.
 */
export async function copySnapshotLink(
  snapshot: TinySnapshot,
  shared: Promise<boolean> = Promise.resolve(true)
): Promise<boolean> {
  const link = snapshotLink(snapshot);
  let isShared = true;
  const whenShared = shared.then((ok) => {
    isShared = ok;
    if (!ok) throw new Error('Snapshot is not shared');
    return link;
  });

  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      // Handing the pending link to the clipboard right away keeps the click's permission to write to it while
      // the snapshot is shared, which Safari requires.
      const blob = whenShared.then((text) => new Blob([text], { type: 'text/plain' }));
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
    } else {
      await navigator.clipboard.writeText(await whenShared);
    }
  } catch (error) {
    if (isShared) {
      console.error('Cannot copy snapshot link:', error);
      useToastHandlerStore.getState().showErrorToastMessage('Link to the snapshot could not be copied.');
    }
    return false;
  }

  useToastHandlerStore
    .getState()
    .showSuccessToastMessage(`Copied the link to snapshot "${snapshot.name}". Anyone logged in can open it.`);
  return true;
}
