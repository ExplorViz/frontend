import { FileAddedIcon, ShareAndroidIcon, TrashIcon } from '@primer/octicons-react';
import AdditionalSnapshotInfo from 'explorviz-frontend/src/components/landscapes/additional-snapshot-info';
import DeleteSnapshot from 'explorviz-frontend/src/components/landscapes/delete-snapshot';
import ShareSnapshot from 'explorviz-frontend/src/components/landscapes/share-snapshot';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { SnapshotInfo, SnapshotToken, TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { deleteAllSnapshots, saveSnapshot } from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import { parseSnapshotJson } from 'explorviz-frontend/src/utils/snapshot/snapshot-json';
import { copySnapshotLink } from 'explorviz-frontend/src/utils/snapshot/snapshot-link';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import SortableHeader from 'explorviz-frontend/src/components/ui/sortable-header';
import React, { ReactNode, useState } from 'react';
import { Button, Form, Modal, OverlayTrigger, Tooltip } from 'react-bootstrap';

interface SnapshotSelectionArgs {
  snapshotInfo: SnapshotInfo;
  selectPersonalToken(token: TinySnapshot): void;
  selectSharedToken(token: TinySnapshot): void;
  reload(): void;
}

export default function SnapshotSelection({
  snapshotInfo,
  selectPersonalToken,
  selectSharedToken,
  reload,
}: SnapshotSelectionArgs) {
  const [sortPropertyPersonal, setSortPropertyPersonal] = useState<keyof TinySnapshot>('createdAt');
  const [sortPropertyShared, setSortPropertyShared] = useState<keyof TinySnapshot>('createdAt');
  const [sortOrderPersonal, setSortOrderPersonal] = useState<'asc' | 'desc'>('desc');
  const [sortOrderShared, setSortOrderShared] = useState<'asc' | 'desc'>('desc');
  const [uploadSnapshotMenu, setUploadSnapshotMenu] = useState<boolean>(false);
  const [displayName, setDisplayName] = useState<boolean>(false);
  const [snapshotData, setSnapshotData] = useState<SnapshotToken | null>(null);
  const [name, setName] = useState<string>('');
  const [confirmDeleteAll, setConfirmDeleteAll] = useState<boolean>(false);
  const [isDeletingAll, setIsDeletingAll] = useState<boolean>(false);

  const sortSnapshots = (snapshots: TinySnapshot[], property: keyof TinySnapshot, order: 'asc' | 'desc') => {
    return [...snapshots].sort((a, b) => {
      const aValue = a[property];
      const bValue = b[property];
      return order === 'asc' ? (aValue > bValue ? 1 : -1) : aValue < bValue ? 1 : -1;
    });
  };

  const sortByPersonal = (property: keyof TinySnapshot) => {
    if (property === sortPropertyPersonal) {
      if (sortOrderPersonal === 'asc') {
        setSortOrderPersonal('desc');
      } else {
        setSortOrderPersonal('asc');
      }
    } else {
      setSortOrderPersonal('asc');
      setSortPropertyPersonal(property);
    }
  };

  const sortByShared = (property: keyof TinySnapshot) => {
    if (property === sortPropertyShared) {
      if (sortOrderShared === 'asc') {
        setSortOrderShared('desc');
      } else {
        setSortOrderShared('asc');
      }
    } else {
      setSortOrderShared('asc');
      setSortPropertyShared(property);
    }
  };

  const closeMenu = () => {
    setUploadSnapshotMenu(false);
    reset();
  };

  const reset = () => {
    setUploadSnapshotMenu(false);
    setName('');
    setSnapshotData(null);
    setDisplayName(false);
  };

  const updateFile = (event: React.InputEvent<HTMLInputElement>) => {
    const target = event.currentTarget;
    if (target.files !== null) {
      const fileReader = new FileReader();

      fileReader.onload = () => {
        const fileContent = fileReader.result as string;
        try {
          const jsonData = parseSnapshotJson<SnapshotToken>(fileContent);
          setSnapshotData(jsonData);
          setName(jsonData.name || 'unnamed');
          setDisplayName(true);
        } catch {
          setSnapshotData(null);
          setDisplayName(false);
          useToastHandlerStore.getState().showErrorToastMessage('The selected file is not a valid snapshot.');
        }
      };

      if (target.files.length > 0) {
        fileReader.readAsText(target.files[0]);
      }
    }
  };

  const uploadSnapshotBtnDisabled = name === '' || snapshotData === null;

  const uploadSnapshot = async () => {
    const owner = useAuthStore.getState().user?.sub;
    if (!owner) return;
    // Re-own the imported snapshot: a fresh identity avoids collisions and foreign owners.
    const imported: SnapshotToken = {
      ...snapshotData!,
      owner,
      createdAt: Date.now(),
      isShared: false,
      subscribedUsers: { subscriberList: [] },
      deleteAt: 0,
    };
    if (await saveSnapshot(imported, name)) {
      reset();
      reload();
    }
  };

  const personalSnapshots = snapshotInfo.personalSnapshots;

  const deleteAll = async () => {
    setIsDeletingAll(true);
    try {
      await deleteAllSnapshots(personalSnapshots);
    } finally {
      setIsDeletingAll(false);
      setConfirmDeleteAll(false);
      reload();
    }
  };

  return (
    <div className="eviz-stack">
      <SnapshotCard
        id="personal-token-selection-table"
        title="Personal Snapshots"
        snapshots={sortSnapshots(snapshotInfo.personalSnapshots, sortPropertyPersonal, sortOrderPersonal)}
        sortProperty={sortPropertyPersonal}
        sortOrder={sortOrderPersonal}
        onSort={sortByPersonal}
        onSelect={selectPersonalToken}
        emptyText="There are no saved snapshots."
        headerAction={
          <>
            <button
              type="button"
              className="eviz-button danger"
              disabled={personalSnapshots.length === 0}
              onClick={() => setConfirmDeleteAll(true)}
            >
              <TrashIcon size="small" />
              Delete all
            </button>
            <button type="button" className="eviz-button primary" onClick={() => setUploadSnapshotMenu(true)}>
              <FileAddedIcon size="small" />
              Upload snapshot
            </button>
          </>
        }
        rowActions={(personalToken) => (
          <>
            <AdditionalSnapshotInfo token={personalToken} />
            <ShareSnapshot token={personalToken} reload={reload} />
            <DeleteSnapshot token={personalToken} isShared={false} subscribed={false} reload={reload} />
          </>
        )}
      />
      <SnapshotCard
        id="shared-token-selection-table"
        title="Shared Snapshots"
        snapshots={sortSnapshots(snapshotInfo.sharedSnapshots, sortPropertyShared, sortOrderShared)}
        sortProperty={sortPropertyShared}
        sortOrder={sortOrderShared}
        onSort={sortByShared}
        onSelect={selectSharedToken}
        emptyText="There are no shared snapshots."
        rowActions={(sharedToken) => (
          <>
            <AdditionalSnapshotInfo token={sharedToken} />
            <OverlayTrigger placement="bottom" overlay={<Tooltip>Copy link to snapshot</Tooltip>}>
              <button
                className="eviz-icon-button"
                type="button"
                aria-label={`Copy link to ${sharedToken.name}`}
                onClick={() => void copySnapshotLink(sharedToken)}
              >
                <ShareAndroidIcon size="small" />
              </button>
            </OverlayTrigger>
            <DeleteSnapshot token={sharedToken} isShared={true} subscribed={false} reload={reload} />
          </>
        )}
      />
      <SnapshotCard
        id="subscribed-token-selection-table"
        title="Subscribed Snapshots"
        snapshots={sortSnapshots(snapshotInfo.subscribedSnapshots, sortPropertyShared, sortOrderShared)}
        sortProperty={sortPropertyShared}
        sortOrder={sortOrderShared}
        onSort={sortByShared}
        onSelect={selectSharedToken}
        emptyText="There are no subscribed snapshots."
        rowActions={(subscribedToken) => (
          <>
            <AdditionalSnapshotInfo token={subscribedToken} />
            <DeleteSnapshot token={subscribedToken} isShared={false} subscribed={true} reload={reload} />
          </>
        )}
      />
      <Modal show={confirmDeleteAll} onHide={() => !isDeletingAll && setConfirmDeleteAll(false)}>
        <Modal.Header closeButton={!isDeletingAll}>
          <Modal.Title>Delete all snapshots</Modal.Title>
        </Modal.Header>
        <Modal.Body>Delete all {personalSnapshots.length} personal snapshots? This cannot be undone.</Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" disabled={isDeletingAll} onClick={() => setConfirmDeleteAll(false)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={isDeletingAll} onClick={() => void deleteAll()}>
            {isDeletingAll ? 'Deleting…' : 'Delete all'}
          </Button>
        </Modal.Footer>
      </Modal>
      <Modal show={uploadSnapshotMenu} onHide={closeMenu}>
        <Modal.Header closeButton>
          <Modal.Title>Upload Snapshot</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group controlId="fileUpload" className={displayName ? 'mb-3' : undefined}>
            <Form.Label>Snapshot file</Form.Label>
            <input
              id="fileUpload"
              className="form-control"
              type="file"
              name="file"
              accept=".explorviz"
              onInput={updateFile}
            />
          </Form.Group>
          {displayName && (
            <Form.Group controlId="name">
              <Form.Label>Snapshot name</Form.Label>
              <Form.Control value={name} onChange={(event) => setName(event.target.value)} />
            </Form.Group>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={closeMenu}>
            Cancel
          </Button>
          <Button variant="primary" onClick={uploadSnapshot} disabled={uploadSnapshotBtnDisabled}>
            Upload
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

interface SnapshotCardProps {
  id: string;
  title: string;
  snapshots: TinySnapshot[];
  sortProperty: keyof TinySnapshot;
  sortOrder: 'asc' | 'desc';
  onSort(property: keyof TinySnapshot): void;
  onSelect(snapshot: TinySnapshot): void;
  emptyText: string;
  headerAction?: ReactNode;
  rowActions(snapshot: TinySnapshot): ReactNode;
}

/** One kind of snapshots as a card with a table, in which clicking a row opens its snapshot. */
function SnapshotCard({
  id,
  title,
  snapshots,
  sortProperty,
  sortOrder,
  onSort,
  onSelect,
  emptyText,
  headerAction,
  rowActions,
}: SnapshotCardProps) {
  const sortOrderOf = (property: keyof TinySnapshot) => (sortProperty === property ? sortOrder : undefined);

  return (
    <section className="eviz-card" aria-labelledby={`${id}-title`}>
      <header className="eviz-card-header">
        <h2 id={`${id}-title`} className="eviz-card-title">
          {title}
        </h2>
        <span className="eviz-badge">{snapshots.length}</span>
        {headerAction}
      </header>
      <div className="eviz-table-scroll">
        <table className="eviz-table" id={id}>
          <thead>
            <tr>
              <SortableHeader sortOrder={sortOrderOf('name')} onSort={() => onSort('name')}>
                Alias
              </SortableHeader>
              <SortableHeader sortOrder={sortOrderOf('createdAt')} onSort={() => onSort('createdAt')}>
                Created
              </SortableHeader>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {snapshots.length > 0 ? (
              snapshots.map((snapshot) => (
                <tr
                  key={`${snapshot.owner}-${snapshot.createdAt}`}
                  className="eviz-table-row-link"
                  tabIndex={0}
                  onClick={(event) => {
                    // Buttons and popovers handle their own clicks.
                    // Popovers and modals are portalled, so their DOM is outside the row.
                    const target = event.target as Element;
                    if (!event.currentTarget.contains(target) || target.closest('button, input, a')) return;
                    onSelect(snapshot);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(snapshot);
                    }
                  }}
                >
                  <td>{snapshot.name}</td>
                  <td className="eviz-table-secondary">{new Date(snapshot.createdAt).toLocaleString()}</td>
                  <td className="eviz-table-actions">
                    <div className="eviz-icon-group">{rowActions(snapshot)}</div>
                  </td>
                </tr>
              ))
            ) : (
              <tr className="eviz-table-empty">
                <td colSpan={3}>{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
