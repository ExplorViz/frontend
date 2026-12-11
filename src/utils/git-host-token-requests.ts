import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { getResponseErrorMessage } from 'explorviz-frontend/src/utils/response-error';

const userService = import.meta.env.VITE_USER_SERV_URL;

/** A Git Host Token as the user service stores it. */
export type ApiToken = {
  uid: string;
  name: string;
  token: string;
  hostUrl: string;
  createdAt: number;
  expires?: number;
};

const toast = () => useToastHandlerStore.getState();

/** The Git Host Tokens of the logged-in user. Never rejects: failures are reported and answered with no tokens. */
export async function requestGitHostTokens(): Promise<ApiToken[]> {
  const userId = useAuthStore.getState().user?.sub;
  if (!userId) {
    return [];
  }

  let response: Response;
  try {
    response = await fetch(`${userService}/userapi?uId=${userId}`, {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
    });
  } catch {
    toast().showErrorToastMessage('Server for Git APIs not available.');
    return [];
  }

  if (!response.ok) {
    toast().showErrorToastMessage(await getResponseErrorMessage(response, 'API-Tokens could not be loaded.'));
    return [];
  }
  return (await response.json()) as ApiToken[];
}

/** Success and errors are reported via toasts. */
export async function deleteGitHostToken(apiToken: string, uId: string): Promise<void> {
  const response = await fetch(`${userService}/userapi/delete?uId=${uId}&token=${apiToken}`, {
    method: 'DELETE',
  });
  if (response.ok) {
    toast().showSuccessToastMessage('API-Token successfully deleted.');
  } else {
    toast().showErrorToastMessage(
      await getResponseErrorMessage(response, 'Something went wrong. API-Token could not be deleted.')
    );
  }
}

/** Success and errors are reported via toasts. */
export async function createGitHostToken(
  name: string,
  token: string,
  hostUrl: string,
  expDate: number | null
): Promise<void> {
  const createdAt: number = new Date().getTime();
  const userId = useAuthStore.getState().user!.sub;

  let url = `${userService}/userapi/create?uId=${userId}&name=${name}&token=${token}&createdAt=${createdAt}&hostUrl=${hostUrl}`;
  if (expDate !== null) {
    url += `&expires=${expDate}`;
  }

  const response = await fetch(url, {
    method: 'POST',
  });
  if (response.ok) {
    toast().showSuccessToastMessage('API-Token successfully saved.');
  } else if (response.status === 422) {
    toast().showErrorToastMessage(await getResponseErrorMessage(response, 'Token is already being used.'));
  } else {
    toast().showErrorToastMessage(
      await getResponseErrorMessage(response, 'Something went wrong. API-Token could not be saved.')
    );
  }
}
