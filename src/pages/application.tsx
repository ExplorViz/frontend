import LeaveRoomForSnapshotNotice from 'explorviz-frontend/src/components/app-shell/leave-room-for-snapshot-notice';
import LoginPage from 'explorviz-frontend/src/components/app-shell/login-page';
import Navbar from 'explorviz-frontend/src/components/app-shell/navbar';
import ToastMessage from 'explorviz-frontend/src/components/app-shell/toast-message';
import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useSnapshotTokenStore } from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useInitNavigation } from 'explorviz-frontend/src/stores/store-router';
import { isLoginSkipped } from 'explorviz-frontend/src/utils/auth-config';
import { ROOM_PARAM } from 'explorviz-frontend/src/collaboration/room-link';
import { useEffect, useState } from 'react';
import { createSearchParams, Outlet, useNavigate, useSearchParams } from 'react-router-dom';

export default function Application() {
  const [checkedLandscapeToken, setCheckedLandscapeToken] = useState<boolean>(false);
  const [searchParams, _] = useSearchParams();

  const user = useAuthStore((state) => state.user);
  const retrieveToken = useSnapshotTokenStore((state) => state.retrieveToken);
  const setSnapshotToken = useSnapshotTokenStore((state) => state.setToken);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const setLandscapeToken = useLandscapeTokenStore((state) => state.setToken);
  const retrieveTokens = useLandscapeTokenStore((state) => state.retrieveTokens);

  const navigate = useNavigate();

  useInitNavigation();

  // Handle skip login token setup
  useEffect(() => {
    const isSkipLoginEnabled = isLoginSkipped();

    if (isSkipLoginEnabled && user) {
      // Set default token if available
      const defaultToken = import.meta.env.VITE_ONLY_SHOW_TOKEN;
      if (defaultToken && defaultToken !== 'change-token') {
        const defaultLandscapeToken = {
          value: defaultToken,
          ownerId: user.sub,
          created: Date.now(),
          alias: 'Development Token',
          sharedUsersIds: [],
          isRequestedFromVSCodeExtension: false,
          projectName: '',
          commitId: '',
        };
        setLandscapeToken(defaultLandscapeToken);
        // Only navigate if we're not already on a route
        if (window.location.pathname === '/') {
          navigate('/visualization');
        }
      }
    }
  }, [user, setLandscapeToken, navigate]);

  // Auto-select landscape
  useEffect(() => {
    const autoSelectLandscape = async () => {
      if (
        searchParams.get('owner') &&
        searchParams.get('createdAt') &&
        searchParams.get('sharedSnapshot') !== undefined
      ) {
        const token = await retrieveToken(
          searchParams.get('owner')!,
          +searchParams.get('createdAt')!,
          searchParams.get('sharedSnapshot') == 'true'
        );

        if (token !== null) {
          setSnapshotToken(token);
          useSnapshotTokenStore.setState({ snapshotSelected: true });
          navigate('/visualization');
        } else {
          navigate('/landscapes');
        }
      } else {
        // With a room code, the Room decides the Landscape (which the person need not own); the page joins it.
        if (
          !searchParams.get('landscapeToken') ||
          searchParams.get(ROOM_PARAM) ||
          landscapeToken?.value === searchParams.get('landscapeToken')
        ) {
          setCheckedLandscapeToken(true);
          return;
        }
        try {
          const tokens = await retrieveTokens();
          const selectedToken = tokens.find((token) => token.value === searchParams.get('landscapeToken'));

          if (selectedToken) {
            setLandscapeToken(selectedToken);
            // Navigate to visualization (if not yet there)
            setCheckedLandscapeToken(true);
            navigate({
              pathname: '/visualization',
              search: `?${createSearchParams({ landscapeToken: selectedToken.value })}`,
            });
          } else {
            // Token not found => remove faulty query param
            navigate('/landscapes');
          }
        } catch (error) {
          setCheckedLandscapeToken(true);
          console.error('Error in setUpLandscapeSelection:', error);
        }
      }
    };

    if (user) {
      autoSelectLandscape();
    }
  }, [searchParams, user]);

  const isInitialized = useAuthStore((state) => state.isInitialized);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  if (!isInitialized || !isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <>
      <div id="right-click-menu-wormhole"></div>
      <div id="main-container">
        {user && (
          <>
            <Navbar />
            <ToastMessage />
            <LeaveRoomForSnapshotNotice />
          </>
        )}
        {checkedLandscapeToken && <Outlet />}
      </div>
    </>
  );
}
