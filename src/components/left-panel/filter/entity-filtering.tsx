import { SyncIcon } from '@primer/octicons-react';
import { useImperativeHandle, useRef } from 'react';

import { EntityFilteringController } from 'explorviz-frontend/src/components/chatbot/chatbot-context-store';
import FilterPresets from 'explorviz-frontend/src/components/left-panel/filter/filter-presets';
import FqnFiltering from 'explorviz-frontend/src/components/left-panel/filter/fqn-filtering';
import RuntimeFiltering from 'explorviz-frontend/src/components/left-panel/filter/runtime-filtering';
import LanguageFiltering from 'explorviz-frontend/src/components/left-panel/filter/language-filtering';
import StructureFiltering from 'explorviz-frontend/src/components/left-panel/filter/structure-filtering';
import {
  EntityFilterMode,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { LandscapeData } from 'explorviz-frontend/src/schemes/landscape-data';
import { useShallow } from 'zustand/react/shallow';
import { FilterGroup, FilterLabel } from 'explorviz-frontend/src/components/left-panel/filter/filter-group';
import ModelTypeFiltering from 'explorviz-frontend/src/components/left-panel/filter/model-type-filtering';
import { StructureFilteringHandle } from 'explorviz-frontend/src/components/left-panel/filter/structure-filtering';

interface EntityFilteringProps {
  readonly landscapeData: LandscapeData;
}

const EntityFiltering = function EntityFiltering({
  ref,
  landscapeData,
}: EntityFilteringProps & {
  ref?: React.RefObject<EntityFilteringController | null>;
}) {
  const structureFilteringRef = useRef<StructureFilteringHandle>(null);

  const {
    filterMode,
    inclusionExpressions,
    exclusionExpressions,
    setFilterMode,
    setInclusionExpressions,
    setExclusionExpressions,
    setMinMethodCount,
    resetFilters,
  } = useEntityFilteringStore(
    useShallow((state) => ({
      filterMode: state.filterMode,
      inclusionExpressions: state.inclusionExpressions,
      exclusionExpressions: state.exclusionExpressions,
      setFilterMode: state.actions.setFilterMode,
      setInclusionExpressions: state.actions.setInclusionExpressions,
      setExclusionExpressions: state.actions.setExclusionExpressions,
      setMinMethodCount: state.actions.setMinMethodCount,
      resetFilters: state.actions.resetFilters,
    }))
  );

  useImperativeHandle(ref, () => ({
    applyFilters: ({ minClassMethodCount }) => {
      if (minClassMethodCount !== undefined) {
        setMinMethodCount(minClassMethodCount);
      }
    },
    reset: () => {
      resetFilters();
    },
  }));

  return (
    <>
      <div className="eviz-chips">
        <button
          type="button"
          className="eviz-chip eviz-chip-reset"
          title="Reset all filters"
          onClick={() => resetFilters()}
        >
          <SyncIcon size={12} />
          Reset All
        </button>
      </div>
      <div className="eviz-stack filter-panel">
        <FilterPresets />

        <FilterGroup id="mode" title="Filter Mode">
          <div className="eviz-row">
            <FilterLabel
              name="Filter Mode"
              htmlFor="entity-filter-mode"
              description="Hide keeps the layout and only hides filtered entities. Remove drops them from the layout, so it becomes more compact."
            />
            <div className="eviz-control">
              <select
                id="entity-filter-mode"
                className="eviz-select"
                value={filterMode}
                onChange={(event) => setFilterMode(event.target.value as EntityFilterMode)}
              >
                <option value="Hide">Hide</option>
                <option value="Remove">Remove</option>
              </select>
            </div>
          </div>
        </FilterGroup>

        <FilterGroup id="model-types" title="Model Types">
          <ModelTypeFiltering />
        </FilterGroup>

        <FilterGroup id="languages" title="Languages">
          <LanguageFiltering />
        </FilterGroup>

        <FilterGroup id="fqn" title="FQN Filtering">
          <FqnFiltering
            inclusionExpressions={inclusionExpressions}
            exclusionExpressions={exclusionExpressions}
            onInclusionChange={setInclusionExpressions}
            onExclusionChange={setExclusionExpressions}
          />
        </FilterGroup>

        <StructureFiltering ref={structureFilteringRef} flatLandscapeData={landscapeData.flatLandscapeData} />

        <FilterGroup id="runtime" title="Runtime">
          <RuntimeFiltering />
        </FilterGroup>
      </div>
    </>
  );
};

export default EntityFiltering;
