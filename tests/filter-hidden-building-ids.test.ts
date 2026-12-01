import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { beforeEach, describe, expect, it } from 'vitest';

describe('filterEntityIds', () => {
  beforeEach(() => {
    useVisualizationStore.getState().actions.resetVisualizationState();
  });

  it('keeps the buildings hidden by the entity filters', () => {
    // Switching from Remove to Hide mode hides buildings that are not yet part of the
    // rendered landscape, from which the entity ids passed here are taken.
    const { actions } = useVisualizationStore.getState();
    actions.setFilterHiddenBuildingIds(['removed-building']);

    actions.filterEntityIds(new Set(['remaining-building']));

    expect(useVisualizationStore.getState().hiddenBuildingIds).toEqual(new Set(['removed-building']));
  });
});
