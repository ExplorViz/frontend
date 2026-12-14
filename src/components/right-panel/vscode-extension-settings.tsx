import { CopyIcon, PlugIcon } from '@primer/octicons-react';
import { useIdeWebsocketFacadeStore } from 'explorviz-frontend/src/stores/ide/ide-websocket-facade';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';

export default function VscodeExtensionSettings() {
  const isConnected = useIdeWebsocketFacadeStore((state) => state.isConnected);
  const roomName = useIdeWebsocketFacadeStore((state) => state.roomName);

  const numConnectedIDEs = useIdeWebsocketFacadeStore((state) => state.numConnectedIDEs);

  const restartConnection = useIdeWebsocketFacadeStore((state) => state.restartConnection);

  const showInfoToastMessage = useToastHandlerStore((state) => state.showInfoToastMessage);
  const showSuccessToastMessage = useToastHandlerStore((state) => state.showSuccessToastMessage);

  const connectToIDE = () => {
    showInfoToastMessage('Connect to IDE');
    restartConnection();
  };

  const copyRoomName = () => {
    navigator.clipboard.writeText(roomName);
    showSuccessToastMessage('Room name copied to clipboard');
  };

  return (
    <div className="eviz-stack">
      <section className="eviz-card" aria-labelledby="vscode-connection-title">
        <header className="eviz-card-header">
          <h6 className="eviz-card-title" id="vscode-connection-title">
            Connection
          </h6>
          <span className={`eviz-badge${isConnected ? ' success' : ''}`}>
            {isConnected ? 'Connected' : 'Not connected'}
          </span>
        </header>
        <div className="eviz-card-body">
          {isConnected && (
            <>
              <div className="eviz-row">
                <span className="eviz-label">Room name</span>
                <div className="eviz-control">
                  <span className="vscode-room-name">{roomName}</span>
                  <button
                    type="button"
                    className="eviz-icon-button"
                    title="Copy room name to clipboard"
                    aria-label="Copy room name to clipboard"
                    onClick={copyRoomName}
                  >
                    <CopyIcon size={14} />
                  </button>
                </div>
              </div>
              <div className="eviz-row">
                <span className="eviz-label">Connected IDEs</span>
                <span className="eviz-badge">{numConnectedIDEs}</span>
              </div>
            </>
          )}
          <div className="eviz-row">
            <button type="button" className="eviz-button grow" title="Connect" onClick={connectToIDE}>
              <PlugIcon size={14} />
              Connect IDE
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
