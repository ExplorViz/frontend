import { DashIcon, PlusIcon, RepoForkedIcon, ShareAndroidIcon, TrashIcon } from '@primer/octicons-react';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { LandscapeToken } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { getResponseErrorMessage } from 'explorviz-frontend/src/utils/response-error';
import React, { useState } from 'react';
import { OverlayTrigger, Popover, Tooltip } from 'react-bootstrap';

interface ShareLandscapeArgs {
  token: LandscapeToken;
  reload(): void;
}

const userService = import.meta.env.VITE_USER_SERV_URL;

export function ManageAccess(args: ShareLandscapeArgs) {
  const user = useAuthStore((state) => state.user);
  const [username, setUsername] = useState<string>('');

  const grantAccess = async (event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await sendModifyAccess(args.token.value, username, 'grant');
      args.token.sharedUsersIds.push(username);

      useToastHandlerStore
        .getState()
        .showSuccessToastMessage(`Access of ${username} granted for token ${args.token.value}`);
    } catch (e: any) {
      useToastHandlerStore.getState().showErrorToastMessage(e.message);
    }
  };

  const revokeAccess = async (userId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await sendModifyAccess(args.token.value, userId, 'revoke');
      args.token.sharedUsersIds.filter((value) => value !== userId);
      useToastHandlerStore
        .getState()
        .showSuccessToastMessage(`Access of ${userId} revoked for token ${args.token.value}`);
    } catch (e: any) {
      useToastHandlerStore.getState().showErrorToastMessage(e.message);
    }
  };

  const cloneToken = async (userId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await sendModifyAccess(args.token.value, userId, 'clone');
      args.reload();
      useToastHandlerStore.getState().showSuccessToastMessage(`Cloned token ${args.token.value}`);
    } catch (e: any) {
      useToastHandlerStore.getState().showErrorToastMessage(e.message);
    }
  };

  const sendModifyAccess = (tokenId: string, userId: string, method: string) => {
    return new Promise<undefined>((resolve, reject) => {
      const encodedUserId = encodeURI(userId);

      fetch(`${userService}/token/${tokenId}/${encodedUserId}?method=${method}`, {
        headers: {
          Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
        },
        method: 'POST',
      })
        .then(async (response: Response) => {
          if (response.ok) {
            resolve(undefined);
          } else if (response.status === 404) {
            reject(new Error(await getResponseErrorMessage(response, 'Token not found')));
          } else {
            reject(new Error(await getResponseErrorMessage(response)));
          }
        })
        .catch((e) => reject(e));
    });
  };

  return (
    <div className="token-access">
      {args.token.ownerId === user!.sub ? (
        <>
          {args.token.sharedUsersIds.map((userWithAccess) => (
            <div className="eviz-row" key={userWithAccess}>
              <span className="eviz-label eviz-table-mono">{userWithAccess}</span>
              <OverlayTrigger
                placement={'bottom'}
                trigger={['hover', 'focus']}
                overlay={<Tooltip id="tooltip-bottom">Revoke access</Tooltip>}
              >
                <button
                  className="eviz-icon-button danger"
                  type="button"
                  aria-label={`Revoke access of ${userWithAccess}`}
                  onClick={(event) => revokeAccess(userWithAccess, event)}
                >
                  <DashIcon size="small" />
                </button>
              </OverlayTrigger>
            </div>
          ))}
          <div className="eviz-row stacked">
            <label htmlFor="username" className="eviz-hint">
              Grant access to a user
            </label>
            <div className="eviz-row-head">
              <input
                id="username"
                className="eviz-input grow"
                value={username}
                placeholder="github|12345"
                onChange={(e) => setUsername(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
              <button
                className="eviz-button primary"
                type="button"
                disabled={username === ''}
                onClick={(event) => grantAccess(event)}
              >
                <PlusIcon size="small" />
                Grant
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="eviz-row">
            <span className="eviz-label">Revoke own access</span>
            <button
              className="eviz-icon-button danger"
              type="button"
              aria-label="Revoke own access"
              onClick={(event) => revokeAccess(user!.sub, event)}
            >
              <TrashIcon size="small" />
            </button>
          </div>
          <div className="eviz-row">
            <span className="eviz-label">Clone token to gain write access</span>
            <button
              className="eviz-icon-button"
              type="button"
              aria-label="Clone token"
              onClick={(event) => cloneToken(user!.sub, event)}
            >
              <RepoForkedIcon size="small" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function ShareLandscape(args: ShareLandscapeArgs) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [showPopover, setShowPopover] = useState(false);

  const popover = (
    <Popover id="share-landscape-popover" title="Manage Access" onClick={(e) => e.stopPropagation()}>
      <Popover.Header>Manage Access</Popover.Header>
      <Popover.Body>
        <ManageAccess token={args.token} reload={args.reload} />
      </Popover.Body>
    </Popover>
  );

  return (
    <div id="shareLandscape">
      <OverlayTrigger
        trigger={['hover', 'focus']}
        placement="bottom"
        // Hide the tooltip while the access popover covers it
        show={showTooltip && !showPopover}
        onToggle={setShowTooltip}
        overlay={<Tooltip id="tooltip-bottom">Manage access to token</Tooltip>}
      >
        <div>
          <OverlayTrigger
            trigger="click"
            placement="right"
            flip
            show={showPopover}
            onToggle={setShowPopover}
            overlay={popover}
            rootClose
          >
            <button
              className="eviz-icon-button"
              type="button"
              aria-label={`Manage access to ${args.token.alias}`}
              onClick={(event) => event.stopPropagation()}
            >
              <ShareAndroidIcon size="small" />
            </button>
          </OverlayTrigger>
        </div>
      </OverlayTrigger>
    </div>
  );
}
