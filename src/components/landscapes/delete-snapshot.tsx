import { TrashIcon } from '@primer/octicons-react';
import { TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { deleteSnapshot as requestSnapshotDeletion } from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import { Tooltip } from 'react-bootstrap';
import OverlayTrigger from 'react-bootstrap/OverlayTrigger';

interface DeleteSnapshotProps {
  token: TinySnapshot;
  isShared: boolean;
  subscribed: boolean;
  reload(): void;
}

export default function DeleteSnapshot({ token, isShared, subscribed, reload }: DeleteSnapshotProps) {
  const deleteSnapshot = async (snapShot: TinySnapshot, isShared: boolean, subscribed: boolean) => {
    await requestSnapshotDeletion(snapShot, isShared, subscribed);
    reload();
  };

  return (
    <OverlayTrigger placement={'bottom'} trigger={['hover', 'focus']} overlay={<Tooltip>Delete Snapshot</Tooltip>}>
      <button
        className="eviz-icon-button danger"
        type="button"
        aria-label={`Delete snapshot ${token.name}`}
        onClick={() => deleteSnapshot(token, isShared, subscribed)}
      >
        <TrashIcon size="small" />
      </button>
    </OverlayTrigger>
  );
}
