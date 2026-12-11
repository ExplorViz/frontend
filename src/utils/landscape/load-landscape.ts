import { useCommunicationStore } from 'explorviz-frontend/src/stores/landscape/communication-store';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { FlatLandscape } from 'explorviz-frontend/src/schemes/flat-landscape';
import { mergeTelemetryMetricsIntoFlatLandscape } from 'explorviz-frontend/src/schemes/telemetry/entity-metrics';
import { DynamicLandscapeData } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { requestData } from 'explorviz-frontend/src/utils/landscape/landscape-requests';

const NANOSECONDS_PER_MILLISECOND = 1_000_000n;

/**
 * Loads the landscape of the Time Window that `timestampFrom` lies in, or of the time range up to
 * `timestampTo`, and makes its communication the current one.
 */
export async function loadLandscapeByTimestamp(
  timestampFrom: bigint,
  timestampTo?: bigint,
  signal?: AbortSignal
): Promise<[FlatLandscape, DynamicLandscapeData, CommSummary]> {
  const bucketSizeMs = BigInt(useTimestampPollingStore.getState().bucketSize);

  let start = 0n;
  let end = timestampFrom + bucketSizeMs * NANOSECONDS_PER_MILLISECOND;

  try {
    const { getTimestampsForCommitId } = useTimestampRepositoryStore.getState();

    // The newest Timestamp that is not from a debug snapshot and that is equal to or comes before timestampFrom
    const windowStart = getTimestampsForCommitId('cross-commit', false).findLast(
      (timestamp) => timestamp.fromUnixNano <= timestampFrom
    );

    // A selected time range may start within a Time Window, and is then loaded from where it starts
    start = timestampTo === undefined ? (windowStart?.fromUnixNano ?? 0n) : timestampFrom;

    const nextTimestamp = getTimestampsForCommitId('cross-commit', true).find(
      (timestamp) => timestamp.fromUnixNano > timestampFrom
    );
    if (nextTimestamp) {
      end = nextTimestamp.fromUnixNano;
    }
  } catch (e) {
    console.error('Error calculating timestamps: ', e);
  }

  try {
    const [structureDataPromise, dynamicDataPromise, entityMetricsPromise] = await requestData(
      start,
      timestampTo ?? end,
      signal
    );

    // A superseded request must not overwrite the communication of the request that replaced it
    signal?.throwIfAborted();

    if (structureDataPromise.status !== 'fulfilled') {
      throw Error('No structure data available.', {
        cause: structureDataPromise.reason,
      });
    }

    // The landscape is shown without telemetry metrics if they cannot be loaded.
    if (entityMetricsPromise.status === 'rejected') {
      console.error('Failed to request telemetry metrics: ', entityMetricsPromise.reason);
    }
    const flat: FlatLandscape =
      entityMetricsPromise.status === 'fulfilled'
        ? mergeTelemetryMetricsIntoFlatLandscape(structureDataPromise.value, entityMetricsPromise.value)
        : structureDataPromise.value;
    const aggregatedCommunication: CommSummary =
      dynamicDataPromise.status === 'fulfilled'
        ? dynamicDataPromise.value
        : {
            metrics: {},
            communications: [],
            fromUnixNano: BigInt(0),
            toUnixNano: BigInt(0),
          };

    useCommunicationStore.getState().setCommunications(aggregatedCommunication);

    return [flat, [], aggregatedCommunication];
  } catch (e: any) {
    throw Error('Failed to request landscape data', { cause: e });
  }
}
