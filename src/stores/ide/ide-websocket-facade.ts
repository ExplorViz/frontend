import eventEmitter from 'explorviz-frontend/src/utils/event-emitter';
import { create } from 'zustand';

interface IdeWebsocketFacadeState {
  roomName: string;
  isConnected: boolean;
  numConnectedIDEs: number;
  restartConnection: (landscapeToken?: string) => void;
  closeConnection: (landscapeToken?: string) => void;
}

export const useIdeWebsocketFacadeStore = create<IdeWebsocketFacadeState>(() => ({
  roomName: 'undefined', // tracked
  isConnected: false, // tracked
  numConnectedIDEs: 0, // tracked

  restartConnection: (landscapeToken?: string) => {
    eventEmitter.emit('ide-restart-connection', landscapeToken);
  },

  closeConnection: (landscapeToken?: string) => {
    eventEmitter.emit('ide-close-connection', landscapeToken);
  },
}));
