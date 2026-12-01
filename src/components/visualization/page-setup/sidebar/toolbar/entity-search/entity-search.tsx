import { keyedItems } from 'explorviz-frontend/src/utils/keyed-items';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';

import { FOCUS_ENTITY_SEARCH_EVENT } from 'explorviz-frontend/src/components/visualization/page-setup/sidebar/toolbar/toolbar-context';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/camera-controls-store';
import { setHighlightingByIds } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { EntitySearchEntry, EntitySearchResult, searchEntities } from 'explorviz-frontend/src/utils/search-logic';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import Button from 'react-bootstrap/Button';
import Select, { GroupBase, MultiValue, MultiValueGenericProps, SelectInstance } from 'react-select';

const NO_RESULT: EntitySearchResult = { entries: [], totalMatches: 0 };

const KIND_LABELS: Record<EntitySearchEntry['kind'], string> = {
  city: 'City',
  district: 'District',
  building: 'Building',
};

function focusEntity(modelId: string) {
  pingByModelId(modelId);
  useCameraControlsStore.getState().lookAtEntity(modelId);
}

const EntitySearch = function EntitySearch({ ref, ..._ }) {
  const [searchString, setSearchString] = useState<string>('');
  const [selected, setSelected] = useState<EntitySearchEntry[]>([]);
  const [result, setResult] = useState<EntitySearchResult>(NO_RESULT);
  const entityNames = result.entries;
  const [menuOpen, setMenuOpen] = useState(false);
  const selectRef = useRef<SelectInstance<EntitySearchEntry, true, GroupBase<EntitySearchEntry>>>(null);

  useEffect(() => {
    const focusSearch = () => {
      selectRef.current?.focus();
    };
    // Focus immediately when opened via hotkey (or tab switch + delayed event).
    focusSearch();
    window.addEventListener(FOCUS_ENTITY_SEARCH_EVENT, focusSearch);
    return () => {
      window.removeEventListener(FOCUS_ENTITY_SEARCH_EVENT, focusSearch);
    };
  }, []);

  const highlightMatches = (text: string) => {
    const query = searchString.trim();
    if (!query) {
      return text;
    }

    // Highlight all occurrences of the search string in the suggested options.
    // The search string is matched literally, so regex characters are escaped.
    const parts = text.split(new RegExp(`(${escapeRegExp(query)})`, 'gi'));

    return keyedItems(parts, (part) => part).map(({ item: part, key }) =>
      part.toLowerCase() === query.toLowerCase() ? <strong key={key}>{part}</strong> : part
    );
  };

  const formatEntry = (entry: EntitySearchEntry) => (
    <div>
      <div style={{ overflowWrap: 'anywhere' }}>{highlightMatches(entry.fqn ?? '')}</div>
      <small style={{ opacity: 0.7 }}>
        {KIND_LABELS[entry.kind]}
        {entry.cityName ? ` in ${entry.cityName}` : ''}
      </small>
    </div>
  );

  // Tell the user when the list is cut off, so missing entities are not mistaken for "not found"
  const options = useMemo(
    () =>
      result.totalMatches > result.entries.length
        ? [
            {
              label: `Showing ${result.entries.length} of ${result.totalMatches} matches – refine your search to narrow them down`,
              options: result.entries,
            },
          ]
        : result.entries,
    [result]
  );

  const onChange = (newSelectedOptions: MultiValue<EntitySearchEntry>) => {
    const newlySelectedItems = newSelectedOptions.filter(
      (newItem: EntitySearchEntry) => !selected.some((existingItem) => existingItem.modelId === newItem.modelId)
    );

    newlySelectedItems.forEach((item: EntitySearchEntry) => {
      focusEntity(item.modelId);
    });

    setSelected(Array.from(newSelectedOptions));
  };

  const highlightAllSelectedEntities = () => {
    setHighlightingByIds(
      selected.map((selectedEntity) => selectedEntity.modelId),
      true
    );
  };

  const pingAllSelectedEntities = () => {
    selected.forEach((selectedEntity) => {
      pingByModelId(selectedEntity.modelId);
    });
  };

  const onInputChange = (newValue: string) => {
    setSearchString(newValue);
    setResult(searchEntities(newValue));
  };

  const optionLookup = useMemo(
    () => new Map(entityNames.map((entry: EntitySearchEntry) => [entry.modelId, entry])),
    [entityNames]
  );

  useImperativeHandle(ref, () => ({
    search: ({ query, selectAll }: { query: string; selectAll: boolean }) => {
      setSearchString(query);
      const newResult = searchEntities(query);
      const names = newResult.entries;
      setResult(newResult);
      setMenuOpen(!selectAll);
      if (selectAll) {
        const newlySelectedItems = names.filter(
          (newItem) => !selected.some((existingItem: EntitySearchEntry) => existingItem.modelId === newItem.modelId)
        );
        newlySelectedItems.forEach((item) => pingByModelId(item.modelId));
        setSelected(names);
      }
    },
    selectEntities: (ids: string[]) => {
      const matches =
        optionLookup.size > 0 ? (ids.map((id) => optionLookup.get(id)).filter(Boolean) as EntitySearchEntry[]) : [];
      const newlySelectedItems = matches.filter(
        (item) => !selected.some((existingItem: EntitySearchEntry) => existingItem.modelId === item.modelId)
      );
      newlySelectedItems.forEach((item) => pingByModelId(item.modelId));
      if (matches.length > 0) {
        setSelected(matches);
      }
    },
    reset: () => {
      setSearchString('');
      setResult(NO_RESULT);
      setSelected([]);
      setMenuOpen(false);
    },
  }));

  return (
    <>
      <Select
        ref={selectRef}
        autoFocus
        isMulti
        isSearchable
        inputValue={searchString}
        value={selected}
        options={options}
        styles={{ groupHeading: (base) => ({ ...base, textTransform: 'none' }) }}
        // Options are already filtered by searchEntities, which also
        // matches on the plain name. The default filter would drop those again.
        filterOption={null}
        getOptionLabel={(entity: EntitySearchEntry) => entity.fqn ?? ''}
        getOptionValue={(entity: EntitySearchEntry) => entity.modelId}
        formatOptionLabel={formatEntry}
        onChange={onChange}
        onInputChange={onInputChange}
        onMenuOpen={() => setMenuOpen(true)}
        onMenuClose={() => setMenuOpen(false)}
        menuIsOpen={menuOpen}
        components={{ MultiValueLabel: CustomMultiValueLabel }}
        hideSelectedOptions={false}
      />
      <div className="mt-3 col text-center">
        <Button variant="outline-secondary" onClick={highlightAllSelectedEntities}>
          Hightlight All
        </Button>
        <Button className="mx-2" variant="outline-secondary" onClick={pingAllSelectedEntities}>
          Ping All
        </Button>
      </div>
    </>
  );
};

// Show selected options as clickable links
function CustomMultiValueLabel(props: MultiValueGenericProps<EntitySearchEntry>) {
  const { data, innerProps } = props;
  const onClick = () => {
    focusEntity(data.modelId);
  };

  return (
    <div {...innerProps} onClick={onClick} onMouseDown={(e) => e.stopPropagation()}>
      <a href="#" style={{ padding: '0px 4px 0px 8px' }}>
        {data.fqn ?? ''}
      </a>
    </div>
  );
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default EntitySearch;
