import type { EvolutionModeRenderingConfiguration } from 'explorviz-frontend/src/stores/rendering-service';
import { ALL_BUILDING_COMPARISONS_VISIBLE } from 'explorviz-frontend/src/utils/city-rendering/building-comparison-visibility';
import { create } from 'zustand';

interface VisibilityServiceState {
  _evolutionModeRenderingConfiguration: EvolutionModeRenderingConfiguration;
  getCloneOfEvolutionModeRenderingConfiguration: () => EvolutionModeRenderingConfiguration;
  applyEvolutionModeRenderingConfiguration: (
    newEvolutionModeRenderingConfiguration: EvolutionModeRenderingConfiguration
  ) => void;
}

export const useVisibilityServiceStore = create<VisibilityServiceState>((set, get) => ({
  _evolutionModeRenderingConfiguration: {
    renderDynamic: true,
    renderStatic: true,
    renderOnlyDifferences: false,
    buildingComparisonVisibility: ALL_BUILDING_COMPARISONS_VISIBLE,
  },

  getCloneOfEvolutionModeRenderingConfiguration: () => {
    // return clone so that we don't unintentionally alter the object via
    // the getter
    return structuredClone(get()._evolutionModeRenderingConfiguration);
  },

  applyEvolutionModeRenderingConfiguration: (
    newEvolutionModeRenderingConfiguration: EvolutionModeRenderingConfiguration
  ) => {
    set({
      _evolutionModeRenderingConfiguration: newEvolutionModeRenderingConfiguration,
    });
  },
}));
