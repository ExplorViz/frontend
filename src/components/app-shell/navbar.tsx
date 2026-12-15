import {
  GitBranchIcon,
  IdBadgeIcon,
  LawIcon,
  PersonIcon,
  QuestionIcon,
  ShieldLockIcon,
  SignOutIcon,
  UndoIcon,
  VscodeIcon,
} from '@primer/octicons-react';
import PanelButtons from 'explorviz-frontend/src/components/app-shell/panel-buttons';
import ShortcutOverlay from 'explorviz-frontend/src/components/app-shell/shortcut-overlay';
import StatusIcons from 'explorviz-frontend/src/components/app-shell/status-icons';
import { useIdeWebsocketStore } from 'explorviz-frontend/src/ide/ide-websocket';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useIdeWebsocketFacadeStore } from 'explorviz-frontend/src/stores/ide/ide-websocket-facade';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { useShortcutOverlayStore } from 'explorviz-frontend/src/stores/ui/shortcut-overlay-store';
import { useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { formatShortcut, isMacPlatform, SHORTCUTS } from 'explorviz-frontend/src/components/canvas/input/shortcuts';
import { Dropdown, DropdownButton } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';

const tokenToShow = import.meta.env.VITE_ONLY_SHOW_TOKEN;

export default function Navbar() {
  const restartAndSetSocket = useIdeWebsocketStore((state) => state.restartAndSetSocket);

  const closeConnection = useIdeWebsocketStore((state) => state.closeConnection);

  const isIdeConnected = useIdeWebsocketFacadeStore((state) => state.isConnected);
  const user = useAuthStore((state) => state.user);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const _analysisMode = useRenderingServiceStore((state) => state._analysisMode);
  const setSnapshotToken = useSnapshotTokenStore((state) => state.setToken);
  const setSnapshotSelected = useSnapshotTokenStore((state) => state.setSnapshotSelected);
  const setLandscapeToken = useLandscapeTokenStore((state) => state.setToken);

  const visualizationShown = usePanelsStore((state) => state.available);
  const showShortcuts = useShortcutOverlayStore((state) => state.show);
  const setShowShortcuts = useShortcutOverlayStore((state) => state.setShow);

  const navigate = useNavigate();

  const isSingleLandscapeMode = () => {
    return tokenToShow.length > 0 && tokenToShow !== 'change-token';
  };

  const versionTag = () => {
    return import.meta.env.VITE_VERSION_TAG;
  };

  const logout = useAuthStore((state) => state.logout);

  const goToLandscapeSelection = () => {
    setSnapshotSelected(false);
    setLandscapeToken(null);
    setSnapshotToken(null);
    navigate('/landscapes');
  };

  const goToSettings = () => {
    setLandscapeToken(null);
    setSnapshotSelected(false);
    setSnapshotToken(null);
    navigate('/settings');
  };

  return (
    <div className="navbar-container p-3 disable-select">
      <div className="navbar-layout">
        <div className="navbar-left">
          <img
            className="pointer-events-all navbar-logo"
            src="images/explorviz-90px.png"
            alt="ExplorViz"
            draggable="false"
            onClick={goToLandscapeSelection}
          />
          <PanelButtons side="left" />
        </div>
        <div className="navbar-center">
          {!isSingleLandscapeMode() && landscapeToken && (
            <>
              <div className="navbar-token-row">
                <button
                  type="button"
                  className="navbar-change-token navbar-token-title mw-100 pointer-events-all"
                  onClick={goToLandscapeSelection}
                >
                  <UndoIcon size="small" />
                  &nbsp;{landscapeToken.alias}
                </button>
              </div>
              <div className="navbar-rendering-mode">{_analysisMode}</div>
            </>
          )}
        </div>
        <div id="navbar-user-options" className="btn-group pointer-events-all">
          <PanelButtons side="right" />
          <StatusIcons />
          <div className="btn-group" style={{ marginLeft: '1rem' }}>
            <DropdownButton variant="white" title={<PersonIcon size="small" />}>
              <Dropdown.Header>
                <div className="d-flex align-items-center">
                  <PersonIcon size="medium" className="me-1" />
                  <div className="d-flex flex-column" style={{ height: '32px' }}>
                    <strong className="truncate-text">{user?.nickname}</strong>
                    <span className="truncate-text">
                      <IdBadgeIcon size="small" className="me-1" />
                      {user?.sub}
                    </span>
                  </div>
                </div>
              </Dropdown.Header>
              <Dropdown.Divider />
              <Dropdown.Item onClick={goToSettings}>
                <GitBranchIcon size="small" className="me-2" />
                Git API Token
              </Dropdown.Item>
              {isIdeConnected ? (
                <Dropdown.Item onClick={() => closeConnection()}>Disconnect from VSCode extension</Dropdown.Item>
              ) : (
                <Dropdown.Item onClick={() => restartAndSetSocket(landscapeToken?.value)}>
                  <VscodeIcon size="small" className="me-2" />
                  Connect to VSCode extension
                </Dropdown.Item>
              )}
              <Dropdown.Item
                onClick={() => {
                  window.location.href = `${import.meta.env.VITE_KEYCLOAK_URL}/realms/${import.meta.env.VITE_KEYCLOAK_REALM}/account/`;
                }}
              >
                <PersonIcon size="small" className="me-2" />
                Manage Account
              </Dropdown.Item>
              <Dropdown.Item onClick={logout}>
                <SignOutIcon size="small" className="me-2" />
                Logout
              </Dropdown.Item>
              <Dropdown.Divider />
              <Dropdown.Item onClick={() => navigate('/privacy')}>
                <ShieldLockIcon size="small" className="me-2" />
                Datenschutz
              </Dropdown.Item>
              <Dropdown.Item href="https://www.uni-kiel.de/de/impressum" target="_blank" rel="noopener noreferrer">
                <LawIcon size="small" className="me-2" />
                Impressum
              </Dropdown.Item>
              <Dropdown.Item disabled>Version: {versionTag()}</Dropdown.Item>
            </DropdownButton>
          </div>
          {visualizationShown && (
            <button
              type="button"
              className="panel-button navbar-shortcuts-button"
              aria-label="Keyboard shortcuts"
              aria-haspopup="dialog"
              aria-expanded={showShortcuts}
              aria-keyshortcuts={formatShortcut(SHORTCUTS.toggleShortcutOverlay, isMacPlatform())}
              title={`Keyboard shortcuts (${formatShortcut(SHORTCUTS.toggleShortcutOverlay, isMacPlatform())})`}
              onClick={() => setShowShortcuts(true)}
            >
              <QuestionIcon size="small" />
            </button>
          )}
        </div>
      </div>
      <ShortcutOverlay />
    </div>
  );
}
