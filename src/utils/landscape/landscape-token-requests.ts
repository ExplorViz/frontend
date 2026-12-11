import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import type { LandscapeToken } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { getResponseErrorMessage } from 'explorviz-frontend/src/utils/response-error';

const userService = import.meta.env.VITE_USER_SERV_URL;

function authorization() {
  return { Authorization: `Bearer ${useAuthStore.getState().accessToken}` };
}

/**
 * The landscape tokens of the logged-in user.
 * `silent` suppresses the error toast, for callers that retry and report the outage themselves.
 */
export function requestLandscapeTokens({ silent = false } = {}): Promise<LandscapeToken[]> {
  return new Promise<LandscapeToken[]>((resolve, reject) => {
    const userId = encodeURI(useAuthStore.getState().user?.sub || '');
    if (!userId) {
      resolve([]);
    }

    fetch(`${userService}/user/${userId}/token`, { headers: authorization() })
      .then(async (response: Response) => {
        if (response.ok) {
          const tokens = (await response.json()) as LandscapeToken[];
          resolve(tokens);
        } else {
          reject();
        }
      })
      .catch(async (e) => {
        reject(e);
        if (!silent) {
          useToastHandlerStore.getState().showErrorToastMessage('Server for landscapes not available.');
        }
      });
  });
}

/** The landscape token of the logged-in user with the given value, if there is one. */
export async function requestLandscapeToken(tokenValue: string): Promise<LandscapeToken | undefined> {
  const tokens = await requestLandscapeTokens();
  return tokens.find((token) => token.value === tokenValue);
}

export async function createLandscapeToken(params: {
  alias: string;
  value?: string;
  secret?: string;
}): Promise<LandscapeToken> {
  const userId = useAuthStore.getState().user?.sub;
  if (!userId) {
    throw new Error('User profile not set');
  }

  const body: Record<string, string | boolean> = {
    alias: params.alias,
    isRequestedFromVSCodeExtension: false,
    projectName: '',
    commitId: '',
  };
  if (params.value) {
    body.value = params.value;
  }
  if (params.secret) {
    body.secret = params.secret;
  }

  const response = await fetch(`${userService}/user/${encodeURI(userId)}/token`, {
    method: 'POST',
    headers: { ...authorization(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response));
  }

  return (await response.json()) as LandscapeToken;
}

export async function deleteLandscapeToken(tokenValue: string): Promise<void> {
  const response = await fetch(`${userService}/token/${tokenValue}`, {
    method: 'DELETE',
    headers: authorization(),
  });
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response, response.status === 404 ? 'Token not found' : undefined));
  }
}

export async function updateLandscapeTokenAlias(tokenValue: string, alias: string): Promise<void> {
  const response = await fetch(`${userService}/token/${tokenValue}`, {
    method: 'PATCH',
    headers: { ...authorization(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ alias }),
  });

  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response, 'Failed to update landscape token alias'));
  }
}
