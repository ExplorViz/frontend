import { InfoIcon } from '@primer/octicons-react';
import CopyButton from 'explorviz-frontend/src/components/ui/copy-button.tsx';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { LandscapeToken } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { Popover, Tooltip } from 'react-bootstrap';
import OverlayTrigger from 'react-bootstrap/OverlayTrigger';
import { useState } from 'react';

export function TokenDetails({ token }: { token: LandscapeToken }) {
  const user = useAuthStore.getInitialState().user;

  return (
    <table className="eviz-properties">
      <tbody>
        <tr>
          <th scope="row">Owner</th>
          <td>{token.ownerId === user?.sub ? 'You' : token.ownerId}</td>
          <td></td>
        </tr>
        <tr>
          <th scope="row">ID</th>
          <td>{token.value}</td>
          <td>
            <CopyButton text={token.value} />
          </td>
        </tr>
        {token.secret && (
          <tr>
            <th scope="row">Secret</th>
            <td>{token.secret}</td>
            <td>
              <CopyButton text={token.secret} />
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export default function AdditionalTokenInfo({ token }: { token: LandscapeToken }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [showPopover, setShowPopover] = useState(false);

  const popover = (
    <Popover title={token.alias} onClick={(e) => e.stopPropagation()}>
      <Popover.Header>{token.alias}</Popover.Header>
      <Popover.Body>
        <TokenDetails token={token} />
      </Popover.Body>
    </Popover>
  );

  return (
    <div onClick={(event) => event.stopPropagation()}>
      <OverlayTrigger
        placement={'bottom'}
        trigger={['hover', 'focus']}
        // Hide the tooltip while the details popover covers it
        show={showTooltip && !showPopover}
        onToggle={setShowTooltip}
        overlay={<Tooltip>Show Token Details</Tooltip>}
      >
        <div>
          <OverlayTrigger
            placement={'bottom'}
            trigger="click"
            show={showPopover}
            onToggle={setShowPopover}
            overlay={popover}
            rootClose
          >
            <button className="eviz-icon-button" type="button" aria-label={`Details of ${token.alias}`}>
              <InfoIcon size="small" />
            </button>
          </OverlayTrigger>
        </div>
      </OverlayTrigger>
    </div>
  );
}
