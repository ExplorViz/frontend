import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import Form from 'react-bootstrap/Form';

export default function RuntimeFiltering() {
  const filterMode = useEntityFilteringStore((state) => state.filterMode);
  const hideEntitiesWithoutCommunication = useEntityFilteringStore((state) => state.hideEntitiesWithoutCommunication);
  const setHideEntitiesWithoutCommunication = useEntityFilteringStore(
    (state) => state.actions.setHideEntitiesWithoutCommunication
  );

  return (
    <Form.Check
      type="checkbox"
      id="hide-entities-without-communication"
      label={`${filterMode === 'Remove' ? 'Remove' : 'Hide'} landscape entities without communication`}
      title={
        filterMode === 'Remove'
          ? 'Removes buildings that take part in no communication, along with the districts left without buildings, so the layout becomes more compact.'
          : 'Hides buildings that take part in no communication. The layout is unchanged.'
      }
      checked={hideEntitiesWithoutCommunication}
      onChange={(event) => setHideEntitiesWithoutCommunication(event.target.checked)}
    />
  );
}
