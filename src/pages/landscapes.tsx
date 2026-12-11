import RoomSelection from 'explorviz-frontend/src/components/landscapes/room-selection';
import SnapshotSelection from 'explorviz-frontend/src/components/landscapes/snapshot-selection';
import TokenCreationModal, {
  LandscapeTokenCreateParams,
} from 'explorviz-frontend/src/components/landscapes/token-creation-modal';
import TokenSelection from 'explorviz-frontend/src/components/landscapes/token-selection';
import LandscapeLoader from 'explorviz-frontend/src/pages/landscapes-loading';
import { LandscapeToken, useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { TinySnapshot, useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import useRequest from 'explorviz-frontend/src/hooks/fetch/useRequest';
import { requestLandscapeHasData } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import {
  createLandscapeToken,
  deleteLandscapeToken,
  requestLandscapeTokens,
} from 'explorviz-frontend/src/utils/landscape/landscape-token-requests';
import { requestSnapshots } from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import { leaveRoomToOpenSnapshot } from 'explorviz-frontend/src/collaboration/snapshots';
import { useEffect, useRef, useState } from 'react';
import { Button, Modal, Tab, Tabs } from 'react-bootstrap';
import { createSearchParams, Link, useNavigate } from 'react-router-dom';
import { RepoAnalysisModal } from 'explorviz-frontend/src/components/repo-analysis/repo-analysis-modal';

const USER_SERVICE_RETRY_INTERVAL_MS = 3000;

/** Fails if the user service is not reachable; the outage is then reported by the page itself. */
async function requestLandscapesAndSnapshots() {
  const [landscapeTokens, snapshotInfo] = await Promise.all([
    requestLandscapeTokens({ silent: true }),
    requestSnapshots(),
  ]);
  return { landscapeTokens, snapshotInfo };
}

export default function Landscapes() {
  const {
    data,
    hasFailed: userServiceUnavailable,
    reload,
  } = useRequest(requestLandscapesAndSnapshots, { retryAfterMs: USER_SERVICE_RETRY_INTERVAL_MS });
  const [tokenCreationModalIsOpen, setTokenCreationModalIsOpen] = useState<boolean>(false);
  const [repoAnalysisModalIsOpen, setRepoAnalysisModalIsOpen] = useState<boolean>(false);
  const [selectedAnalysisToken, setSelectedAnalysisToken] = useState<LandscapeToken | undefined>(undefined);
  const [emptyLandscape, setEmptyLandscape] = useState<LandscapeToken | null>(null);
  const [landscapeToDelete, setLandscapeToDelete] = useState<LandscapeToken | null>(null);
  const availabilityCheck = useRef<AbortController | null>(null);

  const [activeKey, setActiveKey] = useState<string>('landscapes');

  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const removeLandscapeToken = useLandscapeTokenStore((state) => state.removeToken);
  const setLandscapeToken = useLandscapeTokenStore((state) => state.setToken);
  const setSnapshotToken = useSnapshotTokenStore((state) => state.setToken);
  const navigate = useNavigate();

  useEffect(() => () => availabilityCheck.current?.abort(), []);

  useEffect(() => {
    if (import.meta.env.VITE_ONLY_SHOW_TOKEN && import.meta.env.VITE_ONLY_SHOW_TOKEN !== 'change-token') {
      navigate('/visualization');
    }
  }, [navigate]);

  const closeTokenCreationModal = () => {
    setTokenCreationModalIsOpen(false);
  };

  const openRepoAnalysisModal = (token?: LandscapeToken) => {
    availabilityCheck.current?.abort();
    setSelectedAnalysisToken(token);
    setRepoAnalysisModalIsOpen(true);
  };

  const closeRepoAnalysisModal = () => {
    setRepoAnalysisModalIsOpen(false);
    setSelectedAnalysisToken(undefined);
  };

  const openLandscape = (token: LandscapeToken) => {
    setLandscapeToken(token);
    useSnapshotTokenStore.setState({ latestSnapshotToken: null });
    navigate({
      pathname: '/visualization',
      search: `?${createSearchParams({ landscapeToken: token.value })}`,
    });
  };

  /** Joining a Room from the Rooms tab already set the Room's Landscape; this only shows it. */
  const openRoomLandscape = (landscapeToken: string) => {
    availabilityCheck.current?.abort();
    useSnapshotTokenStore.setState({ latestSnapshotToken: null });
    navigate({
      pathname: '/visualization',
      search: `?${createSearchParams({ landscapeToken })}`,
    });
  };

  const selectToken = async (token: LandscapeToken) => {
    availabilityCheck.current?.abort();
    const check = new AbortController();
    availabilityCheck.current = check;

    try {
      const hasData = await requestLandscapeHasData(token.value, check.signal);
      if (check.signal.aborted) return;

      if (hasData) {
        openLandscape(token);
      } else {
        setEmptyLandscape(token);
      }
    } catch {
      if (check.signal.aborted) return;

      useToastHandlerStore.getState().showErrorToastMessage('Could not check whether the landscape has data.');
      openLandscape(token);
    } finally {
      if (availabilityCheck.current === check) availabilityCheck.current = null;
    }
  };

  const selectPersonalSnapshot = async (token: TinySnapshot) => {
    availabilityCheck.current?.abort();
    if (!(await leaveRoomToOpenSnapshot())) return;
    setSnapshotToken(null);
    useSnapshotTokenStore.setState({ snapshotSelected: true });
    setLandscapeToken(null);
    navigate({
      pathname: '/visualization',
      search: `?${createSearchParams({
        landscapeToken: token.landscapeToken.value,
        sharedSnapshot: 'false',
        owner: token.owner,
        createdAt: token.createdAt.toString(),
      })}`,
    });
  };

  const selectSharedSnapshot = async (token: TinySnapshot) => {
    availabilityCheck.current?.abort();
    if (!(await leaveRoomToOpenSnapshot())) return;
    useSnapshotTokenStore.setState({ snapshotSelected: true });
    setLandscapeToken(null);
    navigate({
      pathname: '/visualization',
      search: `?${createSearchParams({
        landscapeToken: token.landscapeToken.value,
        sharedSnapshot: 'true',
        owner: token.owner,
        createdAt: token.createdAt.toString(),
      })}`,
    });
  };

  const createToken = async (params: LandscapeTokenCreateParams) => {
    try {
      const token = await createLandscapeToken(params);
      closeTokenCreationModal();
      useToastHandlerStore.getState().showSuccessToastMessage(`Token created: ${token.value}`);
      reload();
    } catch (e: unknown) {
      if (e instanceof Error) {
        useToastHandlerStore.getState().showErrorToastMessage(e.message);
      }
    }
  };

  const deleteToken = async (tokenId: string) => {
    try {
      await deleteLandscapeToken(tokenId);
      useToastHandlerStore.getState().showSuccessToastMessage('Token successfully deleted');
    } catch (e: unknown) {
      if (e instanceof Error) {
        useToastHandlerStore.getState().showErrorToastMessage(e.message);
      }
    }
    if (landscapeToken?.value === tokenId) {
      removeLandscapeToken();
    }
    reload();
  };

  if (!data || !data.landscapeTokens || !data.snapshotInfo) {
    return (
      <>
        <LandscapeLoader />
        {userServiceUnavailable && (
          <p className="text-center text-muted" role="status">
            Server for landscapes not available. Retrying automatically …
          </p>
        )}
      </>
    );
  }

  return (
    <>
      <div id="landscape-container">
        <Tabs
          activeKey={activeKey}
          onSelect={(k) => setActiveKey(k || 'landscapes')}
          id="tabnav"
          className="mb-3"
          justify
        >
          <Tab eventKey="landscapes" title="Landscapes" id="landscape-tab">
            <div
              className={'d-flex flex-row justify-content-center selection-table'}
              style={{ maxHeight: '80vh', overflowY: 'auto' }}
            >
              <TokenSelection
                openTokenCreationModal={() => {
                  availabilityCheck.current?.abort();
                  setTokenCreationModalIsOpen(true);
                }}
                openRepoAnalysisModal={openRepoAnalysisModal}
                selectToken={selectToken}
                tokens={data.landscapeTokens}
                confirmDeleteToken={(token) => {
                  availabilityCheck.current?.abort();
                  setLandscapeToDelete(token);
                }}
                reload={reload}
              />
            </div>
          </Tab>
          <Tab eventKey="snapshots" title="Visual Snapshots" id="snapshot-tab">
            <SnapshotSelection
              snapshotInfo={data.snapshotInfo}
              selectPersonalToken={selectPersonalSnapshot}
              selectSharedToken={selectSharedSnapshot}
              reload={reload}
            />
          </Tab>
          {/* Mounted only while open, so the rooms are loaded each time the tab is opened. */}
          <Tab eventKey="rooms" title="Rooms" id="rooms-tab" mountOnEnter unmountOnExit>
            <RoomSelection openRoomLandscape={openRoomLandscape} />
          </Tab>
        </Tabs>
      </div>

      <footer className="landscapes-footer">
        <Link to="/privacy">Datenschutz</Link>
        <span className="mx-2">·</span>
        <a href="https://www.uni-kiel.de/de/impressum" target="_blank" rel="noopener noreferrer">
          Impressum
        </a>
      </footer>

      <div>
        <Modal
          show={landscapeToDelete !== null}
          onHide={() => setLandscapeToDelete(null)}
          aria-labelledby="delete-landscape-title"
          centered
        >
          <Modal.Header closeButton>
            <Modal.Title id="delete-landscape-title">Delete Landscape Data</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            Permanently delete <strong>{landscapeToDelete?.alias}</strong>?
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setLandscapeToDelete(null)} autoFocus>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!landscapeToDelete) return;
                setLandscapeToDelete(null);
                void deleteToken(landscapeToDelete.value);
              }}
            >
              Delete landscape
            </Button>
          </Modal.Footer>
        </Modal>

        <Modal show={emptyLandscape !== null} onHide={() => setEmptyLandscape(null)} centered>
          <Modal.Header closeButton>
            <Modal.Title>No landscape data available</Modal.Title>
          </Modal.Header>
          <Modal.Footer>
            <Button
              variant="secondary"
              onClick={() => {
                if (!emptyLandscape) return;
                setEmptyLandscape(null);
                openLandscape(emptyLandscape);
              }}
            >
              Wait for trace data
            </Button>
            <Button
              onClick={() => {
                if (!emptyLandscape) return;
                setEmptyLandscape(null);
                openRepoAnalysisModal(emptyLandscape);
              }}
            >
              Analyze a Git repository
            </Button>
          </Modal.Footer>
        </Modal>

        <TokenCreationModal
          show={tokenCreationModalIsOpen}
          handleClose={() => setTokenCreationModalIsOpen(false)}
          createToken={createToken}
        />

        <RepoAnalysisModal
          show={repoAnalysisModalIsOpen}
          landscapeToken={selectedAnalysisToken?.value}
          onClose={closeRepoAnalysisModal}
        />
      </div>
    </>
  );
}
