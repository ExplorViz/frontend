import { create } from 'zustand';

/** The components that the left panel can show. */
export enum LeftPanelComponent {
  Filter = 'Filter',
  Search = 'Search',
  TracePlayer = 'Trace Player',
  RepositoryAnalysis = 'Repo Analysis',
  KubernetesDiagrams = 'K8s Diagrams',
}

/** The components that the right panel can show. */
export enum RightPanelComponent {
  EntityConfig = 'Entity Config',
  Collaboration = 'Collaboration',
  VsCodeExtension = 'Extension',
  Snapshot = 'Snapshot',
  Settings = 'Settings',
}

/** The components that the left and the right panel beside the canvas can show, one at a time. */
type PanelComponents = {
  left: LeftPanelComponent;
  right: RightPanelComponent;
};

export type PanelSide = keyof PanelComponents;

/** A panel remembers its last component while closed, so reopening it shows that one again. */
export type Panel<T> = { open: boolean; component: T };

type PanelsState = {
  /** Whether a visualization is shown, so the navbar offers buttons for its panels. */
  available: boolean;
  left: Panel<LeftPanelComponent>;
  right: Panel<RightPanelComponent>;
  setAvailable(available: boolean): void;
  /** Shows the component in its panel, opening the panel if needed. */
  open<S extends PanelSide>(side: S, component: PanelComponents[S]): void;
  /** Like {@link open}, but closes the panel if it already shows the component. */
  toggle<S extends PanelSide>(side: S, component: PanelComponents[S]): void;
  /** Opens the panel with its last component, or closes it. */
  setOpen(side: PanelSide, open: boolean): void;
  /** Closes the panel only if it shows the component. */
  close<S extends PanelSide>(side: S, component: PanelComponents[S]): void;
  reset(): void;
};

const initialPanels: Pick<PanelsState, 'left' | 'right'> = {
  left: { open: false, component: LeftPanelComponent.Filter },
  right: { open: false, component: RightPanelComponent.Settings },
};

export const usePanelsStore = create<PanelsState>((set, get) => ({
  available: false,
  ...initialPanels,

  setAvailable: (available) => set({ available }),

  open: (side, component) => set({ [side]: { open: true, component } }),

  toggle: (side, component) => {
    const panel = get()[side];
    if (panel.open && panel.component === component) {
      set({ [side]: { ...panel, open: false } });
    } else {
      set({ [side]: { open: true, component } });
    }
  },

  setOpen: (side, open) => set({ [side]: { ...get()[side], open } }),

  close: (side, component) => {
    const panel = get()[side];
    if (panel.open && panel.component === component) {
      set({ [side]: { ...panel, open: false } });
    }
  },

  reset: () => set(initialPanels),
}));

/** Id of the .panel element of the left or the right panel, e.g. for setting its --panel-width. */
export function panelElementId(side: PanelSide): string {
  return `${side}Panel`;
}

/** The component a panel shows, or null if it is closed. */
export function shownComponent<T>(panel: Panel<T>): T | null {
  return panel.open ? panel.component : null;
}
