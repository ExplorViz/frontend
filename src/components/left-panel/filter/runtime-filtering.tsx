import { FilterSwitchRow } from 'explorviz-frontend/src/components/left-panel/filter/filter-group';
import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';

export default function RuntimeFiltering() {
  const filterMode = useEntityFilteringStore((state) => state.filterMode);
  const hideEntitiesWithoutCommunication = useEntityFilteringStore((state) => state.hideEntitiesWithoutCommunication);
  const setHideEntitiesWithoutCommunication = useEntityFilteringStore(
    (state) => state.actions.setHideEntitiesWithoutCommunication
  );

  return (
    <FilterSwitchRow
      name={`${filterMode === 'Remove' ? 'Remove' : 'Hide'} landscape entities without communication`}
      description={
        filterMode === 'Remove'
          ? 'Removes buildings that take part in no communication, along with the districts left without buildings, so the layout becomes more compact.'
          : 'Hides buildings that take part in no communication. The layout is unchanged.'
      }
      checked={hideEntitiesWithoutCommunication}
      onToggle={setHideEntitiesWithoutCommunication}
    />
  );
}
