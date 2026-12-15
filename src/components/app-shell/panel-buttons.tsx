import {
  ContainerIcon,
  DeviceCameraIcon,
  FilterIcon,
  GearIcon,
  Icon,
  PeopleIcon,
  PlayIcon,
  RepoIcon,
  SearchIcon,
  SidebarExpandIcon,
  SlidersIcon,
  VscodeIcon,
} from '@primer/octicons-react';
import {
  RightPanelComponent,
  LeftPanelComponent,
  PanelSide,
  usePanelsStore,
} from 'explorviz-frontend/src/stores/ui/panels-store';
import { Dropdown } from 'react-bootstrap';
import { createPortal } from 'react-dom';

type PanelComponent = LeftPanelComponent | RightPanelComponent;
type PanelButton = { component: PanelComponent; icon: Icon; help: string };

const panelButtons: Record<PanelSide, { label: string; buttons: PanelButton[] }> = {
  left: {
    label: 'Left panel',
    buttons: [
      {
        component: LeftPanelComponent.Filter,
        icon: FilterIcon,
        help: 'Hide Cities, Districts and Buildings, e.g. by name or metric.',
      },
      {
        component: LeftPanelComponent.Search,
        icon: SearchIcon,
        help: 'Search for Cities, Districts and Buildings and jump to them.',
      },
      {
        component: LeftPanelComponent.TracePlayer,
        icon: PlayIcon,
        help: 'Replay a trace step by step along the communication between Buildings.',
      },
      {
        component: LeftPanelComponent.RepositoryAnalysis,
        icon: RepoIcon,
        help: 'Analyze a Git repository and list its analysis runs.',
      },
      {
        component: LeftPanelComponent.KubernetesDiagrams,
        icon: ContainerIcon,
        help: 'Show diagrams of the Kubernetes deployment.',
      },
    ],
  },
  right: {
    label: 'Right panel',
    buttons: [
      {
        component: RightPanelComponent.EntityConfig,
        icon: SlidersIcon,
        help: 'Change how Buildings and Districts look, e.g. which metric sets their height.',
      },
      {
        component: RightPanelComponent.Collaboration,
        icon: PeopleIcon,
        help: 'Open or join a Room to explore the Landscape together.',
      },
      {
        component: RightPanelComponent.VsCodeExtension,
        icon: VscodeIcon,
        help: 'Connect to the VS Code extension to open Buildings in your editor.',
      },
      {
        component: RightPanelComponent.Snapshot,
        icon: DeviceCameraIcon,
        help: 'Save, open and share Snapshots of your exploration.',
      },
      {
        component: RightPanelComponent.Settings,
        icon: GearIcon,
        help: 'All settings, such as colors, labels and mouse controls.',
      },
    ],
  },
};

/** The name of a panel button in the onboarding tour's `data-tour` attribute, e.g. "trace-player". */
function tourName(component: PanelComponent): string {
  return component.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

interface PanelButtonsProps {
  side: PanelSide;
}

/**
 * Navbar buttons that open the components of the left or the right panel, placed on
 * the navbar's same side. Narrow windows get one menu per panel instead.
 */
export default function PanelButtons({ side }: PanelButtonsProps) {
  const available = usePanelsStore((state) => state.available);
  const shown = usePanelsStore((state) => (state[side].open ? state[side].component : null));
  // Each side only lists its own components, see panelButtons
  const toggle = usePanelsStore((state) => state.toggle) as (side: PanelSide, component: PanelComponent) => void;

  if (!available) {
    return null;
  }

  const { label, buttons } = panelButtons[side];
  const onClick = (component: PanelComponent) => toggle(side, component);

  return (
    <div className={`panel-buttons panel-buttons-${side} pointer-events-all`}>
      <div className="panel-buttons-row" role="toolbar" aria-label={label} data-tour={`${side}-panel-buttons`}>
        {buttons.map(({ component, icon: ButtonIcon, help }) => {
          const active = shown === component;
          return (
            <button
              key={component}
              type="button"
              className={`panel-button${active ? ' active' : ''}`}
              title={component}
              aria-label={component}
              aria-pressed={active}
              onClick={() => onClick(component)}
              data-tour={`panel-button-${tourName(component)}`}
              data-help={help}
            >
              <ButtonIcon size="small" />
            </button>
          );
        })}
      </div>

      <Dropdown className="panel-buttons-menu" align={side === 'left' ? 'start' : 'end'}>
        <Dropdown.Toggle
          as="button"
          type="button"
          className={`panel-button${shown ? ' active' : ''}`}
          title={label}
          aria-label={label}
          data-tour={`${side}-panel-buttons`}
          data-help={`Opens the ${label.toLowerCase()}.`}
        >
          {/* Mirrored for the right panel, so the icon shows the panel at its side */}
          <SidebarExpandIcon
            size="small"
            className={side === 'right' ? 'panel-buttons-menu-icon-mirrored' : undefined}
          />
        </Dropdown.Toggle>
        {/* Portalled out of the navbar's stacking context, which lies below the panels' one,
            so the panels don't cover the menu */}
        {createPortal(
          <Dropdown.Menu className="panel-buttons-dropdown-menu">
            {buttons.map(({ component, icon: ButtonIcon }) => (
              <Dropdown.Item key={component} active={shown === component} onClick={() => onClick(component)}>
                <ButtonIcon size="small" className="me-2" />
                {component}
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>,
          document.body
        )}
      </Dropdown>
    </div>
  );
}
