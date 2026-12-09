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
import { RightPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/right-panel-component';
import { LeftPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/left-panel-context';
import { PanelSide, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { Dropdown } from 'react-bootstrap';
import { createPortal } from 'react-dom';

type PanelComponent = LeftPanelComponent | RightPanelComponent;
type PanelButton = { component: PanelComponent; icon: Icon };

const panelButtons: Record<PanelSide, { label: string; buttons: PanelButton[] }> = {
  left: {
    label: 'Left panel',
    buttons: [
      { component: LeftPanelComponent.Filter, icon: FilterIcon },
      { component: LeftPanelComponent.Search, icon: SearchIcon },
      { component: LeftPanelComponent.TracePlayer, icon: PlayIcon },
      { component: LeftPanelComponent.RepositoryAnalysis, icon: RepoIcon },
      { component: LeftPanelComponent.KubernetesDiagrams, icon: ContainerIcon },
    ],
  },
  right: {
    label: 'Right panel',
    buttons: [
      { component: RightPanelComponent.EntityConfig, icon: SlidersIcon },
      { component: RightPanelComponent.Collaboration, icon: PeopleIcon },
      { component: RightPanelComponent.VsCodeExtension, icon: VscodeIcon },
      { component: RightPanelComponent.Snapshot, icon: DeviceCameraIcon },
      { component: RightPanelComponent.Settings, icon: GearIcon },
    ],
  },
};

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
      <div className="panel-buttons-row" role="toolbar" aria-label={label}>
        {buttons.map(({ component, icon: ButtonIcon }) => {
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
