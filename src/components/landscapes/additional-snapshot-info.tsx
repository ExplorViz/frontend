import React, { useState } from 'react';

import { InfoIcon } from '@primer/octicons-react';
import CopyButton from 'explorviz-frontend/src/components/ui/copy-button.tsx';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { LandscapeToken } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { Popover, Tooltip } from 'react-bootstrap';
import OverlayTrigger from 'react-bootstrap/OverlayTrigger';

interface AdditionalSnapshotInfoProps {
  token: {
    owner: string;
    createdAt: number;
    name: string;
    landscapeToken: LandscapeToken;
  };
}

export default function AdditionalSnapshotInfo(args: AdditionalSnapshotInfoProps) {
  const user = useAuthStore((state) => state.user);
  const [focusedClicks, setFocusedClicks] = useState<number>(0);

  const hidePopover = (event: React.FocusEvent) => {
    if (isMouseOnPopover()) {
      return;
    }

    // Clicks enable us to differentiate between opened and closed popovers
    if (focusedClicks % 2 === 1) {
      event.target?.dispatchEvent(new Event('click'));
    }
    setFocusedClicks(0);
  };

  const isMouseOnPopover = () => {
    const hoveredElements = document.querySelectorAll(':hover');

    for (const element of hoveredElements) {
      if (element.matches('.popover')) {
        return true;
      }
    }
    return false;
  };

  const onClick = (event: React.MouseEvent) => {
    setFocusedClicks(focusedClicks + 1);
    // Prevent click on table row which would trigger to open the visualization
    event.stopPropagation();
  };

  const popover = (
    <Popover id={args.token.landscapeToken.value} title={args.token.landscapeToken.alias}>
      <Popover.Header>{args.token.landscapeToken.alias}</Popover.Header>
      <Popover.Body>
        <table className="eviz-properties">
          <tbody>
            <tr>
              <th scope="row">Owner</th>
              <td>{args.token.landscapeToken.ownerId === user?.sub ? 'You' : args.token.landscapeToken.ownerId}</td>
              <td></td>
            </tr>
            <tr>
              <th scope="row">ID</th>
              <td>{args.token.landscapeToken.value}</td>
              <td>
                <CopyButton text={args.token.landscapeToken.value} />
              </td>
            </tr>
            {args.token.landscapeToken.secret && (
              <tr>
                <th scope="row">Secret</th>
                <td>{args.token.landscapeToken.secret}</td>
                <td>
                  <CopyButton text={args.token.landscapeToken.secret} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Popover.Body>
    </Popover>
  );

  return (
    <>
      <OverlayTrigger
        placement={'bottom'}
        trigger={['hover', 'focus']}
        overlay={<Tooltip> Show additional info</Tooltip>}
      >
        <button
          className="eviz-icon-button"
          type="button"
          aria-label={`Details of ${args.token.name}`}
          onBlur={(event) => hidePopover(event)} // There could be problems with onBlur not working as expected
          onClick={(event) => onClick(event)}
        >
          <OverlayTrigger placement={'bottom'} trigger="click" overlay={popover} rootClose>
            <InfoIcon size="small" />
          </OverlayTrigger>
        </button>
      </OverlayTrigger>
    </>
  );
}
