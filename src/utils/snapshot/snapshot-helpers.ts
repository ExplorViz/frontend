import { useAuthStore } from 'explorviz-frontend/src/stores/auth';
import { useAnnotationHandlerStore } from 'explorviz-frontend/src/stores/annotation-handler';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/camera-controls-store';
import { useRoomSerializerStore } from 'explorviz-frontend/src/stores/collaboration/room-serializer';
import { useCommunicationStore } from 'explorviz-frontend/src/stores/communication-store';
import { LandscapeToken, useLandscapeTokenStore } from 'explorviz-frontend/src/stores/landscape-token';
import { usePopupHandlerStore } from 'explorviz-frontend/src/stores/popup-handler';
import { useReloadHandlerStore } from 'explorviz-frontend/src/stores/reload-handler';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useTimestampRepositoryStore } from 'explorviz-frontend/src/stores/repos/timestamp-repository';
import {
  SnapshotStructureData,
  SnapshotToken,
  useSnapshotTokenStore,
} from 'explorviz-frontend/src/stores/snapshot-token';
import { useTimestampStore } from 'explorviz-frontend/src/stores/timestamp';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/toast-handler';
import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/timestamp-polling';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { closeCity, closeDistrictsByList } from 'explorviz-frontend/src/utils/city-rendering/entity-manipulation';
import { highlightOnly } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { canApplySnapshot } from 'explorviz-frontend/src/utils/collaboration/snapshots';
import { SerializedRoom } from 'explorviz-frontend/src/utils/collaboration/web-socket-messages/types/serialized-room';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import { CommSummary } from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/communication';
import { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { LandscapeData } from 'explorviz-frontend/src/utils/landscape-schemes/landscape-data';
import { DynamicLandscapeData } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/traces';
import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';

export function buildSnapshotStructureData(landscapeData: LandscapeData | null): SnapshotStructureData {
  return {
    flatLandscapeData: landscapeData?.flatLandscapeData,
    aggregatedFileCommunication: landscapeData?.aggregatedFileCommunication,
    structureLandscapeData: landscapeData?.structureLandscapeData,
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
  return useSnapshotTokenStore.getState().saveSnapshot(content);
}

/** Makes a Snapshot's exploration the own state. Does nothing in a Room: a Snapshot is never loaded into one. */
export function applySerializedRoomState(serializedRoom: SerializedRoom): void {
  if (!canApplySnapshot()) return;

  if (serializedRoom.visualizationSettings) {
    useUserSettingsStore.getState().updateSettings(serializedRoom.visualizationSettings);
  }

  useVisualizationStore.getState().actions.resetVisualizationState();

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
      },
    };
  }

  const epochNano = snapshot.serializedRoom?.landscape?.timestamp;
  if (epochNano !== undefined && epochNano !== null) {
    try {
      const [flat, dynamic, aggregated] = await useReloadHandlerStore.getState().loadLandscapeByTimestamp(epochNano);
      return { flat, dynamic, aggregated };
    } catch (error) {
      console.error('Failed to load snapshot landscape from service:', error);
    }
  }

  if (structureData.structureLandscapeData) {
    const [structure, dynamic] = await useReloadHandlerStore
      .getState()
      .loadLandscapeByTimestampSnapshot(structureData.structureLandscapeData, structureData.dynamicLandscapeData ?? []);
    if (structure) {
      console.warn(
        'Snapshot uses legacy structure format without flat landscape data; visualization may be incomplete.'
      );
    }
    void structure;
    void dynamic;
  }

  return null;
}

export async function restoreSnapshotFromToken(snapshot: SnapshotToken): Promise<void> {
  if (snapshot.serializedRoom?.visualizationSettings) {
    useUserSettingsStore.getState().updateSettings(snapshot.serializedRoom.visualizationSettings);
  }

  useTimestampPollingStore.getState().resetPolling();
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

export function queueSnapshotCameraRestore(camera?: SnapshotToken['camera']): void {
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
