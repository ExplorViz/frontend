import { useAuthStore } from 'explorviz-frontend/src/stores/auth';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/landscape-token';
import { CommSummary, isCommSummary } from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/communication';
import { CommFunction, isCommFunction } from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/function-call';
import { FileDetailedDto } from 'explorviz-frontend/src/utils/landscape-schemes/file-detailed-data';
import { FlatLandscape, isFlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { getResponseErrorMessage } from 'explorviz-frontend/src/utils/response-error';
import { useModelStore } from '../stores/repos/model-repository';
import { findFirstEntityWithOpenedParent } from './city-rendering/communication-layouter';
import AggregatedCommunication from './landscape-schemes/dynamic/aggregated-communication';
import { EntityMetricsSummary, isEntityMetricsSummary } from './landscape-schemes/telemetry/entity-metrics';
import { CommSpans, isCommSpans, isSpan, Span } from './landscape-schemes/telemetry/traces';

/** Base URL for landscape API. Uses the browser origin when unset (Vite dev proxy in development). */
export function getLandscapeServiceUrl(): string {
  const configured = import.meta.env.VITE_LANDSCAPE_SERV_URL as string | undefined;
  if (configured === undefined || configured === '') {
    return window.location.origin;
  }
  return configured.replace(/\/$/, '');
}

/**
 * Base URL for the telemetry API (traces, metrics and logs).
 * Uses the browser origin when unset (Vite dev proxy in development).
 */
export function getTelemetryServiceUrl(): string {
  const configured = import.meta.env.VITE_TELEMETRY_SERV_URL as string | undefined;
  if (configured === undefined || configured === '') {
    return window.location.origin;
  }
  return configured.replace(/\/$/, '');
}

const landscapeService = getLandscapeServiceUrl();
const telemetryService = getTelemetryServiceUrl();

export async function requestLandscapeHasData(landscapeToken: string, signal: AbortSignal): Promise<boolean> {
  const response = await fetch(
    `${landscapeService}/v3/landscapes/${encodeURIComponent(landscapeToken)}/structure/has-data`,
    {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
      cache: 'no-store',
      signal,
    }
  );
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response));
  }
  const hasData: unknown = await response.json();
  if (typeof hasData !== 'boolean') {
    throw new Error('Invalid landscape data availability response');
  }
  return hasData;
}

// Helper functions to convert between nanoseconds and milliseconds
// The backend now uses nanoseconds, but frontend Date objects use milliseconds
const NANOSECONDS_PER_MILLISECOND = 1_000_000n;

export function nanosecondsToMilliseconds(nanos: bigint): number {
  return Number(nanos / NANOSECONDS_PER_MILLISECOND);
}

export function millisecondsToNanoseconds(millis: bigint): bigint {
  return millis * NANOSECONDS_PER_MILLISECOND;
}

export async function requestData(startTime: bigint, endTime: bigint, signal?: AbortSignal) {
  const structureDataPromise = requestStructureData(signal);
  const dynamicDataPromise = requestDynamicData(startTime, endTime, signal);
  const entityMetricsPromise = requestEntityMetrics(startTime, endTime, signal);

  const landscapeData = Promise.allSettled([structureDataPromise, dynamicDataPromise, entityMetricsPromise]);

  return landscapeData;
}

/**
 * Fetches the landscape structure derived from runtime analysis which is not tied to a particular commit.
 * @returns A promise that resolves to the landscape model derived from cross-commit runtime data.
 */
export function requestStructureData(signal?: AbortSignal) {
  return new Promise<FlatLandscape>((resolve, reject) => {
    if (useLandscapeTokenStore.getState().token === null) {
      return reject(new Error('No landscape token selected'));
    }

    fetch(`${landscapeService}/v3/landscapes/${useLandscapeTokenStore.getState().token!.value}/structure/runtime`, {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
      signal,
    })
      .then(async (response: Response) => {
        if (!response.ok) {
          return reject(new Error(await getResponseErrorMessage(response)));
        }
        const structureData = await response.json();
        return isFlatLandscape(structureData)
          ? resolve(structureData)
          : reject(new Error(`JSON fails type guard ${isFlatLandscape.name}`));
      })
      .catch((e) => reject(e));
  });
}

/**
 * Fetches the runtime entity communication for the given time interval.
 * @param fromTimestamp Starting timestamp from which to search communication, in nanoseconds since Unix epoch.
 * @param toTimestamp Ending timestamp up to which to search communication, in nanoseconds since Unix epoch.
 * @returns A promise that resolves to the communication within the given time interval.
 */
export function requestDynamicData(fromTimestamp: bigint, toTimestamp: bigint, signal?: AbortSignal) {
  return new Promise<CommSummary>((resolve, reject) => {
    if (useLandscapeTokenStore.getState().token === null) {
      return reject(new Error('No landscape token selected'));
    }

    fetch(
      `${telemetryService}/v3/landscapes/${useLandscapeTokenStore.getState().token!.value}/communication?from=${fromTimestamp}&to=${toTimestamp}`,
      {
        headers: {
          Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
        },
        signal,
      }
    )
      .then(async (response: Response) => {
        if (!response.ok) {
          return reject(new Error(await getResponseErrorMessage(response)));
        }
        const dynamicData = JSON.parse(await response.text(), (k, v) => {
          return k === 'fromUnixNano' || k === 'toUnixNano' ? BigInt(v) : v;
        });
        return isCommSummary(dynamicData)
          ? resolve(dynamicData)
          : reject(new Error(`JSON fails type guard ${isCommSummary.name}`));
      })
      .catch((e) => reject(e));
  });
}

/**
 * Fetches the telemetry metrics (e.g. the number of spans and logs) of the entities for the given time interval.
 * @param fromTimestamp Start of the interval (inclusive), in nanoseconds since Unix epoch.
 * @param toTimestamp End of the interval (exclusive), in nanoseconds since Unix epoch.
 */
export async function requestEntityMetrics(
  fromTimestamp: bigint,
  toTimestamp: bigint,
  signal?: AbortSignal
): Promise<EntityMetricsSummary> {
  const landscapeToken = useLandscapeTokenStore.getState().token?.value;

  if (!landscapeToken) {
    throw new Error('No landscape token selected');
  }

  const response = await fetch(
    `${telemetryService}/v3/landscapes/${landscapeToken}/entity-metrics?from=${fromTimestamp}&to=${toTimestamp}`,
    {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
      signal,
    }
  );
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response));
  }

  const entityMetrics: unknown = await response.json();
  if (!isEntityMetricsSummary(entityMetrics)) {
    throw new Error(`JSON fails type guard ${isEntityMetricsSummary.name}`);
  }
  return entityMetrics;
}

export function deleteTraceData(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (useLandscapeTokenStore.getState().token === null) {
      return reject(new Error('No landscape token selected'));
    }
    fetch(`${telemetryService}/v3/landscapes/${useLandscapeTokenStore.getState().token!.value}/trace-data`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
    })
      .then(async (response: Response) => {
        if (!response.ok) {
          return reject(new Error(await getResponseErrorMessage(response, 'Failed to delete trace data')));
        }
        return resolve();
      })
      .catch((e) => reject(e));
  });
}

export async function requestEntitySpans(telemetryKey: string, limit?: number, offset?: number): Promise<Span[]> {
  const landscapeToken = useLandscapeTokenStore.getState().token?.value;

  if (!landscapeToken) {
    throw new Error('No landscape token selected');
  }

  let url = new URL(`${telemetryService}/v3/landscapes/${landscapeToken}/entities/${telemetryKey}/spans`);
  if (limit) url.searchParams.set('limit', limit.toString());
  if (offset) url.searchParams.set('offset', offset.toString());

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
    },
  });
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response));
  }

  const spans = JSON.parse(await response.text(), (k, v) => {
    return k === 'startUnixNano' || k === 'endUnixNano' ? BigInt(v) : v;
  });
  if (!Array.isArray(spans) || !spans.every(isSpan)) {
    throw new Error(`JSON fails type guard ${isSpan.name}`);
  }
  return spans;
}

/**
 * Fetches detailed information on the span pairs underlying a particular communication.
 * @param communication The communication for which span information should be retrieved.
 * @returns A promise that resolves to a {@link CommSpans} with detailed span information for the communication.
 */
export async function requestCommunicationSpans(
  communication: AggregatedCommunication,
  signal?: AbortSignal
): Promise<CommSpans> {
  const landscapeToken = useLandscapeTokenStore.getState().token?.value;

  if (!landscapeToken) {
    throw new Error('No landscape token selected');
  }

  if (communication.baseCommunications.length === 0) {
    throw new Error('No base communications provided');
  }

  const sourceTargetPairs = communication.baseCommunications.map((comm) => ({
    source: comm.sourceEntityKey,
    target: comm.targetEntityKey,
  }));

  const from = communication.fromUnixNano;
  const to = communication.toUnixNano;

  const response = await fetch(
    `${telemetryService}/v3/landscapes/${landscapeToken}/communication/spans?from=${from}&to=${to}`,
    {
      method: 'POST',
      body: JSON.stringify(sourceTargetPairs),
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
      signal,
    }
  );
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response));
  }

  const commSpans = JSON.parse(await response.text(), (k, v) => {
    return k === 'startUnixNano' || k === 'endUnixNano' ? BigInt(v) : v;
  });
  if (!isCommSpans(commSpans)) {
    throw new Error(`JSON fails type guard ${isCommSpans.name}`);
  }
  return commSpans;
}

/**
 * Requests detailed information about function calls for all building communications
 * within the provided aggregated communication.
 * @param communications Communication for which to look up underlying function calls
 * @returns A promise that resolves to an array of function call detail objects
 */
export async function requestCommunicationFunctions(
  communication: AggregatedCommunication,
  signal?: AbortSignal
): Promise<CommFunction[]> {
  const landscapeToken = useLandscapeTokenStore.getState().token?.value;

  if (!landscapeToken) {
    throw new Error('No landscape token selected');
  }

  if (communication.baseCommunications.length === 0) {
    throw new Error('No building communications provided');
  }

  const telemetryKeyToEntityId = useModelStore.getState().telemetryKeyToEntityId;

  const sourceTargetPairs = communication.baseCommunications
    .map((comm) => {
      let srcKey = comm.sourceEntityKey;
      let tgtKey = comm.targetEntityKey;

      if (communication.isBidirectional) {
        // Bidirectional communication may be aggregated from two oppositely facing uni-directional communications.
        // In this case, the source and target entity of the aggregated communication will be swapped compared to at least
        // one of the underlying building communications. We then have to swap the source and target for the functions request
        // to ensure the directionality of the returned function calls is correct relative to the aggregated communcation.
        const srcId = telemetryKeyToEntityId.get(srcKey);
        const tgtId = telemetryKeyToEntityId.get(tgtKey);

        if (!srcId || !tgtId) {
          console.error(`Could not find entity ID for telemetry key: ${!srcId ? srcKey : tgtKey}`);
          return undefined;
        }

        const srcContainer = findFirstEntityWithOpenedParent(srcId);
        const tgtContainer = findFirstEntityWithOpenedParent(tgtId);

        if (srcContainer === communication.targetEntity.id && tgtContainer === communication.sourceEntity.id) {
          [srcKey, tgtKey] = [tgtKey, srcKey];
        }
      }

      return { source: srcKey, target: tgtKey };
    })
    .filter((res) => res !== undefined);

  const from = communication.fromUnixNano;
  const to = communication.toUnixNano;

  const response = await fetch(
    `${telemetryService}/v3/landscapes/${landscapeToken}/communication/functions?from=${from}&to=${to}`,
    {
      method: 'POST',
      body: JSON.stringify(sourceTargetPairs),
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
      signal,
    }
  );
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response));
  }

  const commFuncs = await response.json();
  if (!Array.isArray(commFuncs) || !commFuncs.every(isCommFunction)) {
    throw new Error(`JSON fails type guard ${isCommFunction.name}`);
  }
  return commFuncs;
}

export function requestFileDetailedData(fileRevisionId: string, commitHash?: string) {
  return new Promise<FileDetailedDto>((resolve, reject) => {
    const token = useLandscapeTokenStore.getState().token;
    if (token === null) {
      return reject(new Error('No landscape token selected'));
    }

    if (import.meta.env.VITE_LANDSCAPE_SERV_URL === undefined) {
      return reject(
        new Error(
          'VITE_LANDSCAPE_SERV_URL is not configured. Set it in .env or leave it empty to use the Vite dev proxy.'
        )
      );
    }

    const query = commitHash ? `?commitHash=${encodeURIComponent(commitHash)}` : '';
    const url = `${landscapeService}/v3/landscapes/${token.value}/structure/evolution/file-revision/${fileRevisionId}${query}`;
    fetch(url, {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
    })
      .then(async (response: Response) => {
        if (!response.ok) {
          return reject(new Error(await getResponseErrorMessage(response, 'Failed to fetch file detailed data')));
        }
        const data = (await response.json()) as FileDetailedDto;
        return resolve(data);
      })
      .catch((e) => {
        if (e instanceof TypeError) {
          return reject(
            new Error(
              `Could not reach landscape service at ${url}. Ensure the landscape-service (or backend-mock with v3 support) is running.`
            )
          );
        }
        reject(e);
      });
  });
}

export type FileHistory = {
  commitHash: string;
  date: number;
  action: string;
  /** Path of the file when the change was made; differs across renames. */
  path?: string;
  /** For the action `RENAMED`: the path the file had before the commit. */
  renamedFrom?: string | null;
  /** Git author display name when known. */
  authorName?: string | null;
  /** True when the commit is a git merge (multiple parents). */
  mergeCommit?: boolean;
};

export function requestFileHistory(repositoryName: string, fileRevisionId: string) {
  return new Promise<FileHistory[]>((resolve, reject) => {
    const token = useLandscapeTokenStore.getState().token;
    if (token === null) {
      reject(new Error('No landscape token selected'));
      return;
    }
    const url =
      `${landscapeService}/v3/landscapes/${token.value}/structure/evolution/` +
      `${encodeURIComponent(repositoryName)}/file-history/${fileRevisionId}`;
    fetch(url, {
      headers: {
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
    })
      .then(async (response) => {
        if (response.ok) resolve((await response.json()) as FileHistory[]);
        else reject(new Error(await getResponseErrorMessage(response, 'Failed to fetch file history')));
      })
      .catch(reject);
  });
}

/**
 * Persists a new display name for a city foundation in the landscape service / Neo4j.
 */
export async function requestRenameCity(cityId: string, name: string): Promise<{ id: string; name: string }> {
  const token = useLandscapeTokenStore.getState().token;
  if (token === null) {
    throw new Error('No landscape token selected');
  }

  const response = await fetch(
    `${landscapeService}/v3/landscapes/${token.value}/structure/cities/${encodeURIComponent(cityId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      },
      body: JSON.stringify({ name }),
    }
  );

  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response, 'Failed to rename city'));
  }

  return (await response.json()) as { id: string; name: string };
}
