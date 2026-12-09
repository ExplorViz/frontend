import { RightPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/right-panel-component';
import { LeftPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/left-panel-context';

/** Copilot ids -> component of the left panel (see open-close-left-panel-component). */
const copilotIdToLeftPanelComponent: Record<string, LeftPanelComponent> = {
  'entity-filtering': LeftPanelComponent.Filter,
  search: LeftPanelComponent.Search,
  'Trace-Replayer': LeftPanelComponent.TracePlayer,
  'repo-analysis': LeftPanelComponent.RepositoryAnalysis,
  'kubernetes-diagrams': LeftPanelComponent.KubernetesDiagrams,
};

export const copilotLeftPanelComponentIds = Object.keys(copilotIdToLeftPanelComponent);

/** Copilot ids -> component of the right panel (see open-close-right-panel-component). */
const copilotIdToRightPanelComponent: Record<string, RightPanelComponent> = {
  Collaboration: RightPanelComponent.Collaboration,
  'VSCode-Extension-Settings': RightPanelComponent.VsCodeExtension,
  'Persist-Landscape': RightPanelComponent.Snapshot,
  'Building-Config': RightPanelComponent.EntityConfig,
  Settings: RightPanelComponent.Settings,
};

export const copilotRightPanelComponentIds = Object.keys(copilotIdToRightPanelComponent);

/** Resolves a copilot id, or a component's label, case-insensitively. */
function resolve<T extends string>(id: string, idToComponent: Record<string, T>, components: T[]): T | undefined {
  const trimmed = id.trim();
  const mapped = idToComponent[trimmed];
  if (mapped) {
    return mapped;
  }
  const lower = trimmed.toLowerCase();
  for (const [key, component] of Object.entries(idToComponent)) {
    if (key.toLowerCase() === lower) {
      return component;
    }
  }
  return components.find((component) => component.toLowerCase() === lower);
}

export function resolveCopilotLeftPanelComponent(id: string): LeftPanelComponent | undefined {
  return resolve(id, copilotIdToLeftPanelComponent, Object.values(LeftPanelComponent));
}

export function resolveCopilotRightPanelComponent(id: string): RightPanelComponent | undefined {
  return resolve(id, copilotIdToRightPanelComponent, Object.values(RightPanelComponent));
}
