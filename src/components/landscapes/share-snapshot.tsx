import { ShareAndroidIcon } from '@primer/octicons-react';
import { format } from 'date-fns';
import { TinySnapshot } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { shareSnapshot as requestSnapshotSharing } from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import convertDate from 'explorviz-frontend/src/utils/datetime/convert-date';
import { useState } from 'react';
import { Button, Modal, OverlayTrigger, Tooltip } from 'react-bootstrap';

const today: string = format(new Date().getTime() + 86400 * 1000, 'yyyy-MM-dd');

interface ShareSnapshotArgs {
  token: TinySnapshot;
  reload: () => void;
}

export default function ShareSnapshot(args: ShareSnapshotArgs) {
  const [showExpireDateMenu, setShowExpireDateMenu] = useState<boolean>(false);

  const [expDate, setExpDate] = useState<number | null>(null);

  const openMenu = () => {
    setShowExpireDateMenu(true);
  };

  const closeMenu = () => {
    setShowExpireDateMenu(false);
    setExpDate(null);
  };

  const updateExpDate = (event: React.InputEvent<HTMLInputElement>) => {
    const target: HTMLInputElement = event.currentTarget;
    const date = convertDate(target.value);
    setExpDate(Number.isNaN(date) ? null : date);
  };

  const shareSnapshot = async (snapshot: TinySnapshot) => {
    const localExpDate = expDate !== null ? expDate : 0;

    await requestSnapshotSharing(snapshot, localExpDate);
    closeMenu();
    args.reload();
  };

  return (
    <div id="colorPresets" className="dropdown">
      <OverlayTrigger placement="bottom" trigger={['hover', 'focus']} overlay={<Tooltip>Share Snapshot</Tooltip>}>
        <a className="button-svg-with-hover" type="button" onClick={() => openMenu()}>
          <ShareAndroidIcon size="small" className="octicon align-middle" />
        </a>
      </OverlayTrigger>
      <Modal show={showExpireDateMenu} onHide={closeMenu}>
        <Modal.Header>
          <Modal.Title>
            Set expiry Date <i>- Optional</i>{' '}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="d-flex justify-content-between">
            <input id="date" className="form-control mr-2" type="date" min={today} onInput={updateExpDate} />
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="danger" onClick={closeMenu}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={() => shareSnapshot(args.token)}>
            Upload
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
