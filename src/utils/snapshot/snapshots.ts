import { useAuthStore } from 'explorviz-frontend/src/stores/auth/auth';
import { useAnnotationHandlerStore } from 'explorviz-frontend/src/stores/ui/annotation-handler';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useRoomSerializerStore } from 'explorviz-frontend/src/stores/collaboration/room-serializer';
import { useCommunicationStore } from 'explorviz-frontend/src/stores/landscape/communication-store';
import { LandscapeToken, useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { usePopupHandlerStore } from 'explorviz-frontend/src/stores/ui/popup-handler';
import { saveSnapshot } from 'explorviz-frontend/src/utils/snapshot/snapshot-requests';
import { loadLandscapeByTimestamp } from 'explorviz-frontend/src/utils/landscape/load-landscape';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import {
  SnapshotStructureData,
  SnapshotToken,
  useSnapshotTokenStore,
} from 'explorviz-frontend/src/stores/auth/snapshot-token';
import { useTimestampStore } from 'explorviz-frontend/src/stores/landscape/timestamp';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { applyFilterSettings } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { parseFilterSettings } from 'explorviz-frontend/src/utils/filter/filter-presets';
import { closeCity, closeDistrictsByList } from 'explorviz-frontend/src/utils/city-rendering/entity-manipulation';
import { highlightOnly } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { canApplySnapshot } from 'explorviz-frontend/src/collaboration/snapshots';
import { SerializedRoom } from 'explorviz-frontend/src/collaboration/serialized-room';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/schemes/evolution-data';
import { CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { FlatLandscape } from 'explorviz-frontend/src/schemes/flat-landscape';
import { LandscapeData } from 'explorviz-frontend/src/schemes/landscape-data';
import { DynamicLandscapeData } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { Timestamp } from 'explorviz-frontend/src/schemes/timestamp';

function buildSnapshotStructureData(landscapeData: LandscapeData | null): SnapshotStructureData {
  return {
    flatLandscapeData: landscapeData?.flatLandscapeData,
    aggregatedFileCommunication: landscapeData?.aggregatedFileCommunication,
    dynamicLandscapeData: landscapeData?.dynamicLandscapeData ?? [],
  };
}

export function buildSnapshotToken(params: {
  name: string;
  owner: string;
  landscapeToken: LandscapeToken | null;
  landscapeData: LandscapeData | null;
  isShared?: boolean;
  deleteAt?: number;
}): SnapshotToken | null {
  if (params.landscapeToken === null) return null;
  const createdAt = Date.now();
  const serializedRoom = useRoomSerializerStore.getState().serializeRoom(true);
  const timestamps = useTimestampRepositoryStore.getState().getTimestampsForCommitId(CROSS_COMMIT_IDENTIFIER, true);
  return {
    owner: params.owner,
    createdAt,
    name: params.name,
    landscapeToken: params.landscapeToken,
    structureData: buildSnapshotStructureData(params.landscapeData),
    serializedRoom,
    timestamps: { timestamps },
    camera: useCameraControlsStore.getState().captureSnapshotCamera(),
    isShared: params.isShared ?? false,
    subscribedUsers: { subscriberList: [] },
    deleteAt: params.deleteAt ?? 0,
  };
}

/**
 * Saves what the person sees (in a Room, the Room's exploration) as a normal
 * personal Snapshot of the shown Landscape. Resolves to whether it was saved.
 */
export async function saveSnapshotOfView(name: string): Promise<boolean> {
  const owner = useAuthStore.getState().user?.sub;
  const content = owner
    ? buildSnapshotToken({
        name,
        owner,
        landscapeToken: useLandscapeTokenStore.getState().token,
        landscapeData: useRenderingServiceStore.getState()._landscapeData,
      })
    : null;
  if (content === null) {
    useToastHandlerStore.getState().showErrorToastMessage('There is no Landscape to save as a Snapshot.');
    return false;
  }
  return saveSnapshot(content);
}

/** Makes a Snapshot's exploration the own state. Does nothing in a Room: a Snapshot is never loaded into one. */
export function applySerializedRoomState(serializedRoom: SerializedRoom): void {
  if (!canApplySnapshot()) return;

  if (serializedRoom.visualizationSettings) {
    useUserSettingsStore.getState().updateSettings(serializedRoom.visualizationSettings);
  }

  useVisualizationStore.getState().actions.resetVisualizationState();

  // Snapshots saved before filters were part of them keep the current filters.
  const filterSettings = parseFilterSettings(serializedRoom.filterSettings);
  if (filterSettings) {
    applyFilterSettings(filterSettings);
  }

  if (serializedRoom.closedComponentIds?.length > 0) {
    closeDistrictsByList(serializedRoom.closedComponentIds, false, false);
  }
  serializedRoom.closedCityIds?.forEach(closeCity);

  highlightOnly((serializedRoom.highlightedEntities ?? []).map((highlight) => highlight.entityId));

  if (serializedRoom.popups?.length) {
    usePopupHandlerStore.getState().onRestorePopups(serializedRoom.popups);
  }

  if (serializedRoom.annotations?.length) {
    useAnnotationHandlerStore.getState().onRestoreAnnotations(serializedRoom.annotations);
  }
}

function seedSnapshotTimestamps(timestamps: Timestamp[]): void {
  if (timestamps.length === 0) {
    return;
  }

  useTimestampRepositoryStore.getState().addTimestamps(CROSS_COMMIT_IDENTIFIER, timestamps);

  const timelineHandler = useTimestampRepositoryStore.getState()._timelineDataObjectHandler;
  timelineHandler?.updateTimestampsForCommit(
    useTimestampRepositoryStore.getState().getTimestampsForCommitId(CROSS_COMMIT_IDENTIFIER, true),
    CROSS_COMMIT_IDENTIFIER
  );
}

async function resolveSnapshotLandscapeData(snapshot: SnapshotToken): Promise<{
  flat: FlatLandscape;
  dynamic: DynamicLandscapeData;
  aggregated: CommSummary;
} | null> {
  const { structureData } = snapshot;

  if (structureData.flatLandscapeData) {
    return {
      flat: structureData.flatLandscapeData,
      dynamic: structureData.dynamicLandscapeData ?? [],
      aggregated: structureData.aggregatedFileCommunication ?? {
        metrics: {},
        communications: [],
        fromUnixNano: 0n,
        toUnixNano: 0n,
      },
    };
  }

  const epochNano = snapshot.serializedRoom?.landscape?.timestamp;
  if (epochNano !== undefined && epochNano !== null) {
    try {
      const [flat, dynamic, aggregated] = await loadLandscapeByTimestamp(epochNano);
      return { flat, dynamic, aggregated };
    } catch (error) {
      console.error('Failed to load snapshot landscape from service:', error);
    }
  }

  return null;
}

export async function restoreSnapshotFromToken(snapshot: SnapshotToken): Promise<void> {
  if (snapshot.serializedRoom?.visualizationSettings) {
    useUserSettingsStore.getState().updateSettings(snapshot.serializedRoom.visualizationSettings);
  }

  useTimestampPollingStore.getState().stopPolling();
  useRenderingServiceStore.getState().pauseVisualizationUpdating(true);

  seedSnapshotTimestamps(snapshot.timestamps?.timestamps ?? []);

  const selectedEpoch = snapshot.serializedRoom?.landscape?.timestamp;
  if (selectedEpoch !== undefined && selectedEpoch !== null) {
    useTimestampStore.getState().updateSelectedTimestamp(new Map([[CROSS_COMMIT_IDENTIFIER, [selectedEpoch]]]));
  }

  const landscape = await resolveSnapshotLandscapeData(snapshot);
  if (landscape) {
    useCommunicationStore.getState().setCommunications(landscape.aggregated);
    useRenderingServiceStore
      .getState()
      .triggerRenderingForGivenLandscapeData(landscape.flat, landscape.dynamic, landscape.aggregated);
  }

  useRoomSerializerStore.getState().setSerializedRoom(snapshot.serializedRoom);

  queueSnapshotCameraRestore(snapshot.camera);
}

function queueSnapshotCameraRestore(camera?: SnapshotToken['camera']): void {
  const snapshotCamera = camera ?? useSnapshotTokenStore.getState().snapshotToken?.camera;

  if (!snapshotCamera || !useSnapshotTokenStore.getState().snapshotSelected) {
    return;
  }

  useCameraControlsStore.getState().applySnapshotCamera(snapshotCamera, false);
}

export function tryApplyPendingSerializedRoom(): void {
  const serializedRoom = useRoomSerializerStore.getState().serializedRoom;
  if (!serializedRoom) {
    return;
  }

  const landscapeData = useRenderingServiceStore.getState()._landscapeData;
  if (!landscapeData?.flatLandscapeData) {
    return;
  }

  applySerializedRoomState(serializedRoom);
  useRoomSerializerStore.getState().setSerializedRoom(undefined);
  queueSnapshotCameraRestore();
}
