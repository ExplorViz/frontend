import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { DownloadIcon, LinkIcon, PlusIcon, SyncIcon, TrashIcon } from '@primer/octicons-react';
import AnnotationData from 'explorviz-frontend/src/stores/ui/annotation-data';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { LandscapeToken } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { TinySnapshot, useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { RightPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { LandscapeData } from 'explorviz-frontend/src/schemes/landscape-data';
import useRequest from 'explorviz-frontend/src/hooks/fetch/useRequest';
import {
  deleteAllSnapshots,
  deleteSnapshot,
  exportSnapshotFile,
  requestSnapshots,
  saveSnapshot as requestSnapshotSave,
  shareSnapshotForLink,
} from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import { copySnapshotLink } from 'explorviz-frontend/src/utils/snapshot/snapshot-link';
import { buildSnapshotToken } from 'explorviz-frontend/src/utils/snapshot/snapshots';
import { switchSnapshot } from 'explorviz-frontend/src/utils/snapshot/switch-snapshot';
import { useShallow } from 'zustand/react/shallow';

interface SnapshotProps {
  landscapeData: LandscapeData | null;
  landscapeToken: LandscapeToken | null;
  annotationData: AnnotationData[];
  minimizedAnnotations: AnnotationData[];
}

type SnapshotKind = 'personal' | 'shared' | 'subscribed';

type ListedSnapshot = { snapshot: TinySnapshot; kind: SnapshotKind };

const KIND_LABELS: Record<SnapshotKind, string | null> = {
  personal: null,
  shared: 'Shared',
  subscribed: 'Subscribed',
};

const snapshotKey = ({ snapshot, kind }: ListedSnapshot) => `${kind}-${snapshot.owner}-${snapshot.createdAt}`;

export default function Snapshot({ landscapeData, landscapeToken }: SnapshotProps) {
  const authUser = useAuthStore((state) => state.user);
  const { openSnapshot, snapshotSelected } = useSnapshotTokenStore(
    useShallow((state) => ({
      openSnapshot: state.snapshotToken,
      snapshotSelected: state.snapshotSelected,
    }))
  );

  const [snapshotName, setSnapshotName] = useState<string>('');
  const nameInputRef = useRef<HTMLInputElement>(null);

  // The store replaces the panel's state on every open, so Cmd/Ctrl+S refocuses an already shown Snapshot too
  const rightPanel = usePanelsStore((state) => state.right);
  useEffect(() => {
    if (rightPanel.open && rightPanel.component === RightPanelComponent.Snapshot) {
      nameInputRef.current?.focus();
    }
  }, [rightPanel]);

  // The snapshots are those of the logged-in user, so they are requested again when the user changes
  const requestSnapshotsOfUser = useCallback(() => requestSnapshots(), [authUser]);
  const { data: snapshotInfo, isLoading: loading, reload: loadSnapshots } = useRequest(requestSnapshotsOfUser);

  const landscapeTokenValue = landscapeToken?.value;

  const snapshots = useMemo<ListedSnapshot[] | null>(
    () =>
      snapshotInfo &&
      [
        ...snapshotInfo.personalSnapshots.map((snapshot) => ({ snapshot, kind: 'personal' as const })),
        ...snapshotInfo.sharedSnapshots.map((snapshot) => ({ snapshot, kind: 'shared' as const })),
        ...snapshotInfo.subscribedSnapshots.map((snapshot) => ({ snapshot, kind: 'subscribed' as const })),
      ]
        .filter(({ snapshot }) => snapshot.landscapeToken?.value === landscapeTokenValue)
        .sort((a, b) => b.snapshot.createdAt - a.snapshot.createdAt),
    [snapshotInfo, landscapeTokenValue]
  );

  const trimmedName = snapshotName.trim();

  const buildContent = () => {
    if (!authUser) {
      useToastHandlerStore.getState().showErrorToastMessage('You must be logged in to create a snapshot.');
      return null;
    }
    try {
      const content = buildSnapshotToken({
        name: trimmedName,
        owner: authUser.sub,
        landscapeToken,
        landscapeData,
      });
      if (content === null) {
        useToastHandlerStore.getState().showErrorToastMessage('Snapshot could not be created: no landscape selected.');
      }
      return content;
    } catch (error) {
      console.error('Cannot build snapshot token:', error);
      useToastHandlerStore.getState().showErrorToastMessage('Snapshot could not be created.');
      return null;
    }
  };

  const saveSnapshot = async () => {
    if (!trimmedName) return;
    const content = buildContent();
    if (content === null) return;

    // Keep the entered name if saving failed so the user can retry.
    if (await requestSnapshotSave(content)) {
      setSnapshotName('');
      loadSnapshots();
    }
  };

  const exportSnapshot = () => {
    if (!trimmedName) return;
    const content = buildContent();
    if (content === null) return;

    exportSnapshotFile(content);
    useToastHandlerStore.getState().showSuccessToastMessage(`Exported snapshot "${content.name}".`);
    setSnapshotName('');
  };

  const isOpen = ({ snapshot, kind }: ListedSnapshot) =>
    snapshotSelected &&
    openSnapshot !== null &&
    openSnapshot.owner === snapshot.owner &&
    openSnapshot.createdAt === snapshot.createdAt &&
    openSnapshot.isShared === (kind !== 'personal');

  const selectSnapshot = (entry: ListedSnapshot) => {
    if (isOpen(entry)) return;
    void switchSnapshot({ snapshot: entry.snapshot, isShared: entry.kind !== 'personal' });
  };

  const isSharedAlready = (snapshot: TinySnapshot) =>
    snapshotInfo?.sharedSnapshots.some(
      (shared) => shared.owner === snapshot.owner && shared.createdAt === snapshot.createdAt
    ) ?? false;

  // A personal snapshot can only be opened by others through its shared copy, so it is shared first if needed.
  const copyLink = async ({ snapshot, kind }: ListedSnapshot) => {
    if (kind !== 'personal' || isSharedAlready(snapshot)) {
      await copySnapshotLink(snapshot);
      return;
    }
    const shared = shareSnapshotForLink(snapshot);
    await copySnapshotLink(snapshot, shared);
    if (await shared) loadSnapshots();
  };

  const removeSnapshot = async ({ snapshot, kind }: ListedSnapshot) => {
    const question =
      kind === 'subscribed'
        ? `Unsubscribe from snapshot "${snapshot.name}"?`
        : `Delete ${kind === 'shared' ? 'shared ' : ''}snapshot "${snapshot.name}"? This cannot be undone.`;
    if (!confirm(question)) return;

    await deleteSnapshot(snapshot, kind === 'shared', kind === 'subscribed');
    loadSnapshots();
  };

  const personalSnapshots = snapshots?.filter(({ kind }) => kind === 'personal').map(({ snapshot }) => snapshot) ?? [];
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  // Deletes the user's own snapshots of this landscape; shared and subscribed ones stay, as on the landscapes page
  const removeAllSnapshots = async () => {
    const count = personalSnapshots.length;
    const question = `Delete all ${count === 1 ? 'your snapshot' : `${count} of your snapshots`} of this landscape? This cannot be undone.`;
    if (count === 0 || !confirm(question)) return;

    setIsDeletingAll(true);
    try {
      await deleteAllSnapshots(personalSnapshots);
    } finally {
      setIsDeletingAll(false);
      loadSnapshots();
    }
  };

  return (
    <div className="eviz-stack">
      <section className="eviz-card" aria-labelledby="snapshot-create-title">
        <header className="eviz-card-header">
          <h6 className="eviz-card-title" id="snapshot-create-title">
            New Snapshot
          </h6>
        </header>
        <div className="eviz-card-body">
          <div className="eviz-row eviz-row-start">
            <input
              ref={nameInputRef}
              className="eviz-input grow"
              aria-label="Name of the new snapshot"
              placeholder="Snapshot name…"
              value={snapshotName}
              onChange={(event) => setSnapshotName(event.target.value)}
              onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
                if (event.key === 'Enter') void saveSnapshot();
              }}
            />
            <button
              type="button"
              className="eviz-button primary"
              onClick={saveSnapshot}
              disabled={!trimmedName}
              title="Save the current view as a snapshot"
            >
              <PlusIcon size={14} />
              Save
            </button>
            <button
              type="button"
              className="eviz-icon-button"
              onClick={exportSnapshot}
              disabled={!trimmedName}
              title="Export the current view as a snapshot file"
              aria-label="Export snapshot"
            >
              <DownloadIcon size={14} />
            </button>
          </div>
        </div>
      </section>

      <section className="eviz-card" aria-labelledby="snapshot-list-title">
        <header className="eviz-card-header">
          <h6 className="eviz-card-title" id="snapshot-list-title">
            Saved Snapshots
          </h6>
          <button
            type="button"
            className="eviz-icon-button"
            onClick={() => loadSnapshots()}
            disabled={loading}
            title="Reload snapshots"
            aria-label="Reload snapshots"
          >
            <SyncIcon size={14} />
          </button>
          <button
            type="button"
            className="eviz-button danger"
            onClick={() => void removeAllSnapshots()}
            disabled={loading || isDeletingAll || personalSnapshots.length === 0}
            title="Delete all your snapshots of this landscape"
          >
            <TrashIcon size={14} />
            {isDeletingAll ? 'Deleting…' : 'Delete all'}
          </button>
        </header>
        <div className="eviz-card-body">
          {snapshotSelected && (
            <div className="eviz-row snapshot-live-row">
              <span className="eviz-hint">Showing a snapshot.</span>
              <button
                type="button"
                className="eviz-button secondary"
                onClick={() => void switchSnapshot(null)}
                title="Leave the snapshot and show the landscape's live data"
              >
                Show live data
              </button>
            </div>
          )}
          {snapshots === null ? (
            <div className="eviz-row">
              <span className="eviz-hint">Loading snapshots…</span>
            </div>
          ) : !authUser ? (
            <div className="eviz-row">
              <span className="eviz-hint">Log in to see your snapshots.</span>
            </div>
          ) : snapshots.length === 0 ? (
            <div className="eviz-row">
              <span className="eviz-hint">There are no snapshots for this landscape yet.</span>
            </div>
          ) : (
            <ul className="snapshot-list" aria-label="Snapshots of this landscape">
              {snapshots.map((entry) => {
                const open = isOpen(entry);
                const kindLabel = KIND_LABELS[entry.kind];
                return (
                  <li key={snapshotKey(entry)} className={`eviz-row snapshot-row${open ? ' active' : ''}`}>
                    <button
                      type="button"
                      className="snapshot-select"
                      onClick={() => selectSnapshot(entry)}
                      aria-current={open ? 'true' : undefined}
                      title={open ? 'This snapshot is shown' : `Show snapshot "${entry.snapshot.name}"`}
                    >
                      <span className="snapshot-name">
                        <span className="snapshot-name-text">{entry.snapshot.name}</span>
                        {kindLabel && <span className="eviz-badge">{kindLabel}</span>}
                      </span>
                      <span className="snapshot-date">{new Date(entry.snapshot.createdAt).toLocaleString()}</span>
                    </button>
                    <button
                      type="button"
                      className="eviz-icon-button"
                      onClick={() => void copyLink(entry)}
                      title={
                        entry.kind === 'personal' && !isSharedAlready(entry.snapshot)
                          ? 'Share the snapshot and copy a link that anyone logged in can open'
                          : 'Copy a link that anyone logged in can open'
                      }
                      aria-label={`Copy link to snapshot ${entry.snapshot.name}`}
                    >
                      <LinkIcon size={14} />
                    </button>
                    <button
                      type="button"
                      className="eviz-icon-button danger"
                      onClick={() => removeSnapshot(entry)}
                      title={entry.kind === 'subscribed' ? 'Unsubscribe from snapshot' : 'Delete snapshot'}
                      aria-label={
                        entry.kind === 'subscribed'
                          ? `Unsubscribe from snapshot ${entry.snapshot.name}`
                          : `Delete snapshot ${entry.snapshot.name}`
                      }
                    >
                      <TrashIcon size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
