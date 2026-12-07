import { useCommunicationStore } from 'explorviz-frontend/src/stores/communication-store';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import { requestData } from 'explorviz-frontend/src/utils/landscape-http-request-util';
import { CommSummary } from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/communication';
import { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import {
  preProcessAndEnhanceStructureLandscape,
  StructureLandscapeData,
  TypeOfAnalysis,
} from 'explorviz-frontend/src/utils/landscape-schemes/structure-data';
import { mergeTelemetryMetricsIntoFlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/entity-metrics';
import { DynamicLandscapeData } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/traces';
import { create } from 'zustand';
import { useTimestampPollingStore } from './timestamp-polling';

interface ReloadHandlerState {
  loadLandscapeByTimestamp: (
    timestampFrom: bigint,
    timestampTo?: bigint,
    signal?: AbortSignal
  ) => Promise<[FlatLandscape, DynamicLandscapeData, CommSummary]>;
  loadLandscapeByTimestampSnapshot: (
    structureData: StructureLandscapeData,
    dynamicData: DynamicLandscapeData
  ) => Promise<[StructureLandscapeData, DynamicLandscapeData, FlatLandscape | undefined]>;
  findLastIndexPolyfill: <T>(array: T[], predicate: (value: T) => boolean) => number;
}

export const useReloadHandlerStore = create<ReloadHandlerState>((set, get) => ({
  /**
   * Loads a landscape from the backend and triggers a visualization update
   * @method loadLandscapeById
   * @param {*} timestamp
   */
  loadLandscapeByTimestamp: async (timestampFrom: bigint, timestampTo?: bigint, signal?: AbortSignal) => {
    const bucketSizeMs = BigInt(useTimestampPollingStore.getState().bucketSize);
    const NANOSECONDS_PER_MILLISECOND = 1_000_000n;

    let start = 0n;
    const exact = timestampFrom;
    let end = exact + bucketSizeMs * NANOSECONDS_PER_MILLISECOND;

    try {
      const getTimestampsForCommitId = useTimestampRepositoryStore.getState().getTimestampsForCommitId;

      let listOfAllTimestamps = getTimestampsForCommitId(
        'cross-commit',
        false // we are interested for the newest timestamp that is not from a debug snapshot and that is equal to or comes before timestampFrom
      );

      const timestampIndex1 = get().findLastIndexPolyfill(
        listOfAllTimestamps,
        (timestamp) => timestamp.fromUnixNano <= timestampFrom
      );

      const tenSecondBucketEpochNano = timestampIndex1 === -1 ? 0n : listOfAllTimestamps[timestampIndex1].fromUnixNano;

      start = tenSecondBucketEpochNano;

      listOfAllTimestamps = useTimestampRepositoryStore.getState().getTimestampsForCommitId('cross-commit', true);

      const timestampIndex2 = listOfAllTimestamps.findIndex((ts) => ts.fromUnixNano > timestampFrom);

      if (timestampIndex2 !== -1) {
        end = listOfAllTimestamps[timestampIndex2].fromUnixNano;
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
  },

  loadLandscapeByTimestampSnapshot: async (
    structureData: StructureLandscapeData,
    dynamicData: DynamicLandscapeData
  ) => {
    const structure = preProcessAndEnhanceStructureLandscape(structureData, TypeOfAnalysis.Runtime);
    const dynamic = dynamicData;

    for (const t of dynamic) {
      const traceId = t.traceId;

      for (const s of t.spans) {
        s.traceId = traceId;
      }
    }

    return [structure, dynamic, undefined];
  },

  findLastIndexPolyfill: <T>(array: T[], predicate: (value: T) => boolean) => {
    for (let i = array.length - 1; i >= 0; i--) {
      if (predicate(array[i])) {
        return i;
      }
    }
    return -1;
  },
}));
