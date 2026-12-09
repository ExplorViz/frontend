import { InfoIcon, SearchIcon, ToolsIcon } from '@primer/octicons-react';
import { addPopup } from 'explorviz-frontend/src/utils/collaboration/popups';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import { useEffect, useState } from 'react';
import { Button } from 'react-bootstrap';

type Action =
  | 'highlight'
  | 'removeHighlight'
  | 'open'
  | 'close'
  | 'openLeftPanel'
  | 'closeLeftPanel'
  | 'openRightPanel'
  | 'closeRightPanel'
  | 'openLeftPanelComponent'
  | 'closeLeftPanelComponent'
  | 'openRightPanelComponent'
  | 'closeRightPanelComponent'
  | 'filterEntities'
  | 'searchComponents'
  | 'updateSettings'
  | 'ping'
  | 'moveCamera'
  | 'resetCamera'
  | 'wait'
  | 'addApplication'
  | 'addClasses'
  | 'removeComponent'
  | 'undoEdit'
  | 'redoEdit'
  | 'screenshot'
  | 'queryLandscapeData'
  | 'queryFileData'
  | 'queryCommitChart'
  | 'queryRuntimeChart'
  | 'selectCommits'
  | 'selectTimestamp'
  | 'clickOnScreen';
type Status = 'inProgress' | 'executing' | 'complete';

interface ToolCallCardProps {
  message?: string;
  messageArgs?: Record<string, any>;
  component?: {
    id?: string;
    name?: string;
    fqn?: string;
  };
  status: Status;
  action?: Action;
  showPopup?: boolean;
  errorMessage?: string;
  onClick?: () => void;
}

export function ToolCallCard({
  component,
  status,
  action,
  showPopup,
  errorMessage,
  messageArgs,
  message = getMessage(status, action, errorMessage, messageArgs),
  onClick,
}: ToolCallCardProps) {
  const disabled = !component?.id && !onClick;
  const city = component?.id ? useModelStore.getState().getCity(component?.id) : undefined;
  const district = component?.id ? useModelStore.getState().getDistrict(component?.id) : undefined;
  const building = component?.id ? useModelStore.getState().getBuilding(component?.id) : undefined;
  const displayComponent =
    component?.name ||
    (city?.name && `city ${city.name}`) ||
    (district?.fqn && `district ${district.fqn}`) ||
    (building?.fqn && `building ${building.fqn}`) ||
    component?.id?.slice(0, 8);

  return (
    <div className={`tool-call-card ${errorMessage ? 'error' : ''}`}>
      <Button
        variant={errorMessage ? 'danger' : 'primary'}
        disabled={disabled}
        onClick={
          onClick || (() => (showPopup ? addPopup({ entityId: component!.id! }) : pingByModelId(component?.id!)))
        }
      >
        {disabled ? <ToolsIcon size={14} /> : showPopup ? <InfoIcon size={14} /> : <SearchIcon size={14} />}
      </Button>
      {message}
      {displayComponent && ` ${displayComponent}`}
      {status !== 'complete' && <AnimatedEllipsis />}
    </div>
  );
}

function AnimatedEllipsis() {
  const [count, setCount] = useState(1);

  useEffect(() => {
    const interval = setInterval(() => {
      setCount((count) => (count === 3 ? 1 : count + 1));
    }, 500);

    return () => clearInterval(interval);
  }, [setCount]);

  return '.'.repeat(count);
}

function getMessage(
  status: Status,
  action?: Action,
  errorMessage?: string,
  messageArgs?: Record<string, string>
): string {
  switch (status) {
    case 'inProgress':
    case 'executing':
      switch (action) {
        case 'highlight':
          return 'Highlighting';
        case 'removeHighlight':
          return 'Removing highlight from';
        case 'open':
          return 'Opening';
        case 'close':
          return 'Closing';
        case 'openLeftPanel':
          return 'Opening left panel';
        case 'closeLeftPanel':
          return 'Closing left panel';
        case 'openRightPanel':
          return 'Opening right panel';
        case 'closeRightPanel':
          return 'Closing right panel';
        case 'openLeftPanelComponent':
          return 'Opening left panel component';
        case 'closeLeftPanelComponent':
          return 'Closing left panel component';
        case 'openRightPanelComponent':
          return 'Opening right panel component';
        case 'closeRightPanelComponent':
          return 'Closing right panel component';
        case 'filterEntities':
          return 'Filtering entities';
        case 'searchComponents':
          return 'Searching components';
        case 'updateSettings':
          return 'Updating settings';
        case 'ping':
          return 'Pinging';
        case 'moveCamera':
          return 'Moving camera to';
        case 'resetCamera':
          return 'Resetting camera';
        case 'wait':
          return `Waiting ${messageArgs?.seconds ?? '?'} s`;
        case 'addApplication':
          return 'Adding application';
        case 'addClasses':
          return `Adding ${messageArgs?.classes?.length ?? '?'} classes to`;
        case 'removeComponent':
          return 'Removing component';
        case 'undoEdit':
          return 'Undoing edit';
        case 'redoEdit':
          return 'Redoing edit';
        case 'screenshot':
          return 'Taking screenshot';
        case 'queryLandscapeData':
          return 'Querying landscape data';
        case 'queryFileData':
          return 'Inspecting';
        case 'queryCommitChart':
          return 'Reading commit chart';
        case 'queryRuntimeChart':
          return 'Reading runtime chart';
        case 'selectCommits':
          return messageArgs?.commits?.length === 0 ? 'Unselecting commits' : 'Selecting in commit chart:';
        case 'selectTimestamp':
          return messageArgs?.clear ? 'Unselecting timestamp' : 'Selecting in runtime chart:';
        case 'clickOnScreen':
          return 'Clicking on screen at';
        default:
          return 'Tool call';
      }
    case 'complete':
      switch (action) {
        case 'highlight':
          return 'Highlighted';
        case 'removeHighlight':
          return 'Removed highlight from';
        case 'open':
          return 'Opened';
        case 'close':
          return 'Closed';
        case 'openLeftPanel':
          return 'Opened left panel';
        case 'closeLeftPanel':
          return 'Closed left panel';
        case 'openRightPanel':
          return 'Opened right panel';
        case 'closeRightPanel':
          return 'Closed right panel';
        case 'openLeftPanelComponent':
          return 'Opened left panel component';
        case 'closeLeftPanelComponent':
          return 'Closed left panel component';
        case 'openRightPanelComponent':
          return 'Opened right panel component';
        case 'closeRightPanelComponent':
          return 'Closed right panel component';
        case 'filterEntities':
          return 'Filtered entities';
        case 'searchComponents':
          return 'Searched components';
        case 'updateSettings':
          return 'Updated settings';
        case 'ping':
          return 'Pinged';
        case 'moveCamera':
          return 'Moved camera to';
        case 'resetCamera':
          return 'Reset camera';
        case 'wait':
          return `Waited ${messageArgs?.seconds ?? '?'} s`;
        case 'addApplication':
          return 'Added application';
        case 'addClasses':
          return `Added ${messageArgs?.classes?.length ?? '?'} classes to`;
        case 'removeComponent':
          return 'Removed component';
        case 'undoEdit':
          return 'Undid edit';
        case 'redoEdit':
          return 'Redid edit';
        case 'screenshot':
          if (errorMessage) {
            return `Failed to take screenshot: ${errorMessage}`;
          }
          return 'Took screenshot';
        case 'queryLandscapeData':
          return 'Fetched landscape data for';
        case 'queryFileData':
          if (errorMessage) {
            return `Inspecting files failed: ${errorMessage}`;
          }
          return 'Inspected';
        case 'queryCommitChart':
          if (errorMessage) {
            return `Reading commit chart failed: ${errorMessage}`;
          }
          return 'Read commit chart';
        case 'queryRuntimeChart':
          if (errorMessage) {
            return `Reading runtime chart failed: ${errorMessage}`;
          }
          return 'Read runtime chart';
        case 'selectCommits':
          if (errorMessage) {
            return `Selecting commits failed: ${errorMessage}`;
          }
          return messageArgs?.commits?.length === 0 ? 'Unselected commits' : 'Selected in commit chart:';
        case 'selectTimestamp':
          if (errorMessage) {
            return `Selecting timestamp failed: ${errorMessage}`;
          }
          return messageArgs?.clear ? 'Unselected timestamp' : 'Selected in runtime chart:';
        case 'clickOnScreen':
          return 'Clicked on screen at';
        default:
          return 'Tool call';
      }
  }
}
