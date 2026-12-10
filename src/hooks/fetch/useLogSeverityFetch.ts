import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { getTelemetryServiceUrl } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import { useCallback } from 'react';

/**
 * Provides a fetch function to retrieve all textual
 * severity (log level) names associated with a landscape.
 * @returns an asynchronous function for fetching log levels
 */
export default function useLogSeverityFetch() {
  const accessToken = useAuthStore((state) => state.accessToken);

  const fetchLogSeverities = useCallback(
    async (landscapeTokenId: string, signal?: AbortSignal) => {
      const telemetryServiceUrl = getTelemetryServiceUrl();
      if (telemetryServiceUrl === '') {
        throw new Error('Log service URL not configured');
      }

      const requestUrl = new URL(`${telemetryServiceUrl}/v3/landscapes/${landscapeTokenId}/log-levels`);

      let response: Response;
      try {
        response = await fetch(requestUrl, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          signal,
        });
      } catch (error) {
        throw new Error('A network error has occurred', { cause: error });
      }

      if (!response.ok) {
        throw new Error(`Received non-ok response status ${response.status}`);
      }

      const receivedSeverities = await response.json();
      if (!Array.isArray(receivedSeverities) || !receivedSeverities.every((v) => typeof v === 'string')) {
        console.error(`JSON is not string array`);
        throw new Error('Received invalid response');
      }

      return receivedSeverities;
    },
    [accessToken]
  );

  return fetchLogSeverities;
}
