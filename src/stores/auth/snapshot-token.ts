import { LandscapeToken } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { SerializedRoom } from 'explorviz-frontend/src/collaboration/serialized-room';
import { CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { FlatLandscape } from 'explorviz-frontend/src/schemes/flat-landscape';
import { DynamicLandscapeData } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { Timestamp } from 'explorviz-frontend/src/schemes/timestamp';
import { create } from 'zustand';

export type SnapshotStructureData = {
  flatLandscapeData?: FlatLandscape;
  aggregatedFileCommunication?: CommSummary;
  dynamicLandscapeData?: DynamicLandscapeData;
};

/** Camera pose from the browser CameraControls (position + orbit target). */
export type SnapshotCamera = {
  x: number;
  y: number;
  z: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
};

export type SnapshotToken = {
  owner: string;
  createdAt: number;
  name: string;
  landscapeToken: LandscapeToken;
  structureData: SnapshotStructureData;
  serializedRoom: SerializedRoom;
  timestamps: { timestamps: Timestamp[] };
  camera: SnapshotCamera;
  isShared: boolean;
  subscribedUsers: { subscriberList: string[] };
  deleteAt: number;
};

export type TinySnapshot = {
  owner: string;
  createdAt: number;
  name: string;
  landscapeToken: LandscapeToken;
};

export type SnapshotInfo = {
  personalSnapshots: TinySnapshot[];
  sharedSnapshots: TinySnapshot[];
  subscribedSnapshots: TinySnapshot[];
};

interface SnapshotTokenState {
  snapshotToken: SnapshotToken | null;
  snapshotSelected: boolean;
  latestSnapshotToken: SnapshotToken | null;
  setToken: (token: SnapshotToken | null) => void;
  setSnapshotSelected: (value: boolean) => void;
}

export const useSnapshotTokenStore = create<SnapshotTokenState>((set, get) => ({
  snapshotToken: null, // tracked
  snapshotSelected: false, // tracked
  // Used in landscape selection to go back to last selected snapshot
  latestSnapshotToken: null,

  setSnapshotSelected: (value: boolean) => {
    set({ snapshotSelected: value });
  },

  setToken: (token: SnapshotToken | null) => {
    if (get().snapshotToken) {
      set({ latestSnapshotToken: get().snapshotToken });
    }

    set({ snapshotToken: token });

    if (token) {
      useToastHandlerStore.getState().showInfoToastMessage(`Set snapshot token to " ${token.name}"`);
    }
  },
}));
