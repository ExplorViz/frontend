import { Language, ModelType } from 'explorviz-frontend/src/schemes/flat-landscape';
import { create } from 'zustand';

interface VisualizationStoreState {
  // State for all entities
  // The own highlighted entities. Read and change them only through `collaboration/highlights`,
  // which also knows the Room's.
  highlightedEntityIds: Set<string>;
  hoveredEntityId: string | null;
  // The own closed and hidden Districts (ids of Districts that are not in their default state).
  // Read and change them only through `collaboration/districts`, which also knows the Room's.
  closedDistrictIds: Set<string>;
  hiddenDistrictIds: Set<string>; // Usually districts inside closed districts
  // The own closed Cities. Like the Districts, read and change them only through `collaboration/districts`.
  closedCityIds: Set<string>;
  // State for buildings
  hiddenBuildingIds: Set<string>; // Buildings hidden by entity filters (Hide mode)
  removedDistrictIds: Set<string>;
  // State for model type filtering
  hiddenModelTypes: Set<ModelType>;
  // State for language filtering
  hiddenLanguages: Set<Language>;
  sceneLayers: layersType;
  actions: {
    // Actions for all entities
    setHoveredEntityId: (id: string | null) => void;
    resetVisualizationState: () => void;
    filterEntityIds: (validEntityIds: Set<string>) => void;
    // Buildings
    setFilterHiddenBuildingIds: (ids: string[]) => void;
    resetBuildingStates: () => void;
    removeDistricts: (ids: Set<string>) => void;
    setRemovedDistricts: (ids: Set<string>) => void;
    setSceneLayers: (layers: layersType) => void;
    // Model type filtering
    toggleModelTypeVisibility: (type: ModelType) => void;
    resetModelTypeFilter: () => void;
    // Language filtering
    toggleLanguageVisibility: (language: Language) => void;
    resetLanguageFilter: () => void;
    // Model type and language filtering at once, e.g. from a Filter Preset
    setHiddenModelTypesAndLanguages: (modelTypes: Iterable<ModelType>, languages: Iterable<Language>) => void;
  };
}

type layersType = {
  Default: number;
  Foundation: number;
  District: number;
  Building: number;
  Communication: number;
  Ping: number;
  Label: number;
  MinimapLabel: number;
  MinimapMarkers: number;
  LocalMinimapMarker: number;
};

export const useVisualizationStore = create<VisualizationStoreState>((set, get) => ({
  // Shared entity states
  hoveredEntityId: null,
  highlightedEntityIds: new Set(),
  // District state
  closedDistrictIds: new Set(),
  hiddenDistrictIds: new Set(),
  closedCityIds: new Set(),
  // Building state
  hiddenBuildingIds: new Set(),
  removedDistrictIds: new Set(),
  // Model type filtering
  hiddenModelTypes: new Set(),
  // Language filtering
  hiddenLanguages: new Set(),
  sceneLayers: {
    Default: 0,
    Foundation: 1,
    District: 2,
    Building: 3,
    Communication: 4,
    Ping: 5,
    Label: 6,
    MinimapLabel: 7,
    LocalMinimapMarker: 8,
    MinimapMarkers: 9,
  },
  actions: {
    // Shared entity states
    setHoveredEntityId: (id: string | null) => {
      if (get().hoveredEntityId === id) {
        return;
      }
      set({ hoveredEntityId: id });
    },
    resetVisualizationState: () => {
      set({
        hoveredEntityId: null,
        highlightedEntityIds: new Set(),
        closedDistrictIds: new Set(),
        hiddenDistrictIds: new Set(),
        closedCityIds: new Set(),
        hiddenBuildingIds: new Set(),
        hiddenModelTypes: new Set(),
        hiddenLanguages: new Set(),
      });
    },
    filterEntityIds: (validEntityIds: Set<string>) => {
      set((prevState) => ({
        highlightedEntityIds: new Set([...prevState.highlightedEntityIds].filter((id) => validEntityIds.has(id))),
        hoveredEntityId:
          prevState.hoveredEntityId && validEntityIds.has(prevState.hoveredEntityId) ? prevState.hoveredEntityId : null,
        closedDistrictIds: new Set([...prevState.closedDistrictIds].filter((id) => validEntityIds.has(id))),
        hiddenDistrictIds: new Set([...prevState.hiddenDistrictIds].filter((id) => validEntityIds.has(id))),
        closedCityIds: new Set([...prevState.closedCityIds].filter((id) => validEntityIds.has(id))),
        // hiddenBuildingIds is left alone: the entity filter applier owns it and derives it from its
        // baseline landscape. When switching from Remove to Hide mode, this runs while the model store
        // still holds the pruned landscape and would drop exactly the buildings the filter hides.
      }));
    },
    // Buildings
    setFilterHiddenBuildingIds: (ids: string[]) => {
      // A new Set invalidates the shared visibility context and rebuilds every
      // instanced mesh, so keep the current one when the selection is equal.
      const current = get().hiddenBuildingIds;
      const next = new Set(ids);
      if (current.size === next.size) {
        let isEqual = true;
        for (const id of next) {
          if (!current.has(id)) {
            isEqual = false;
            break;
          }
        }
        if (isEqual) {
          return;
        }
      }
      set({
        hiddenBuildingIds: next,
      });
    },
    removeDistricts: (ids: Set<string>) => {
      set({
        removedDistrictIds: get().removedDistrictIds.union(ids),
      });
    },
    setRemovedDistricts: (ids: Set<string>) => {
      set({
        removedDistrictIds: ids,
      });
    },
    resetBuildingStates: () => {
      set({ hiddenBuildingIds: new Set() });
    },
    setSceneLayers: (layers: layersType) => {
      set({ sceneLayers: layers });
    },
    toggleModelTypeVisibility: (modelType: ModelType) => {
      const current = new Set(get().hiddenModelTypes);
      if (current.has(modelType)) {
        current.delete(modelType);
      } else {
        current.add(modelType);
      }
      set({ hiddenModelTypes: current });
    },
    resetModelTypeFilter: () => {
      set({ hiddenModelTypes: new Set() });
    },
    toggleLanguageVisibility: (language: Language) => {
      const current = new Set(get().hiddenLanguages);
      if (current.has(language)) {
        current.delete(language);
      } else {
        current.add(language);
      }
      set({ hiddenLanguages: current });
    },
    resetLanguageFilter: () => {
      set({ hiddenLanguages: new Set() });
    },
    setHiddenModelTypesAndLanguages: (modelTypes: Iterable<ModelType>, languages: Iterable<Language>) => {
      set({ hiddenModelTypes: new Set(modelTypes), hiddenLanguages: new Set(languages) });
    },
  },
}));
