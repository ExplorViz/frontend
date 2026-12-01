import { keyedItems } from 'explorviz-frontend/src/utils/keyed-items';
import { SearchIcon } from '@primer/octicons-react';
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { FOCUS_ENTITY_SEARCH_EVENT } from 'explorviz-frontend/src/components/visualization/page-setup/sidebar/toolbar/toolbar-context';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/camera-controls-store';
import { setHighlightingByIds } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import {
  createEntitySearch,
  EMPTY_ENTITY_SEARCH,
  ENTITY_SEARCH_LIMIT,
  EntitySearch as EntitySearchSession,
  EntitySearchEntry,
  isPatternQuery,
} from 'explorviz-frontend/src/utils/search-logic';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import Select, {
  components as selectComponents,
  ControlProps,
  GroupBase,
  MultiValue,
  MultiValueGenericProps,
  SelectInstance,
} from 'react-select';

/**
 * Number of results added per step of the infinite scrolling. It has to exceed
 * what fits into the menu, since more results are loaded on scrolling to its end.
 */
const PAGE_SIZE = 50;

const MIN_MENU_HEIGHT = 140;
// Space kept free between the end of the menu and the bottom of the window,
// including the menu's own margins
const MENU_BOTTOM_GAP = 24;

// Above the sidebar (10000002) and the timeline (up to 10000005) that the menu
// may extend over, below the popovers (10000010).
const MENU_Z_INDEX = 10000006;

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
  const [search, setSearch] = useState<EntitySearchSession>(EMPTY_ENTITY_SEARCH);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const entityNames = useMemo(() => search.getEntries(visibleCount), [search, visibleCount]);

  const startSearch = (query: string) => {
    const newSearch = createEntitySearch(query);
    setSearch(newSearch);
    setVisibleCount(PAGE_SIZE);
    return newSearch;
  };

  const showMoreResults = () => {
    setVisibleCount((count) => Math.min(count + PAGE_SIZE, search.totalMatches));
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const selectRef = useRef<SelectInstance<EntitySearchEntry, true, GroupBase<EntitySearchEntry>>>(null);
  const selectContainerRef = useRef<HTMLDivElement>(null);
  const [maxMenuHeight, setMaxMenuHeight] = useState(MIN_MENU_HEIGHT);

  // Let the menu use the space between the search field and the bottom of the
  // window. react-select only fits the menu to the window when it opens, not
  // when results are added afterwards, so the height is determined here.
  // Measured after every render, since the field grows with each selected entity.
  const updateMaxMenuHeight = () => {
    const container = selectContainerRef.current;
    if (!container) {
      return;
    }
    const spaceBelow = window.innerHeight - container.getBoundingClientRect().bottom - MENU_BOTTOM_GAP;
    setMaxMenuHeight(Math.max(MIN_MENU_HEIGHT, Math.floor(spaceBelow)));
  };
  useLayoutEffect(updateMaxMenuHeight);
  useEffect(() => {
    window.addEventListener('resize', updateMaxMenuHeight);
    return () => window.removeEventListener('resize', updateMaxMenuHeight);
  }, []);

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
    // Glob and regex queries have no literal text to highlight
    if (!query || isPatternQuery(query)) {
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
      <div className="entity-search-option-name">{highlightMatches(entry.fqn ?? '')}</div>
      <div className="entity-search-option-meta">
        <span className="entity-search-kind">{KIND_LABELS[entry.kind]}</span>
        {entry.cityName && <span className="entity-search-option-city">in {entry.cityName}</span>}
      </div>
    </div>
  );

  // Tell the user that there is more to scroll to, so missing entities are not mistaken for "not found"
  const options = useMemo(
    () =>
      search.totalMatches > entityNames.length
        ? [
            {
              label: `Showing the first ${entityNames.length} of ${search.totalMatches} matches – scroll down for more`,
              options: entityNames,
            },
          ]
        : entityNames,
    [search, entityNames]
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
    startSearch(newValue);
  };

  const optionLookup = useMemo(
    () => new Map(entityNames.map((entry: EntitySearchEntry) => [entry.modelId, entry])),
    [entityNames]
  );

  useImperativeHandle(ref, () => ({
    search: ({ query, selectAll }: { query: string; selectAll: boolean }) => {
      setSearchString(query);
      const newSearch = startSearch(query);
      // Selecting every match could put thousands of entries into the field
      const names = newSearch.getEntries(ENTITY_SEARCH_LIMIT);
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
      setSearch(EMPTY_ENTITY_SEARCH);
      setSelected([]);
      setMenuOpen(false);
    },
  }));

  return (
    <div className="entity-search-panel">
      <div ref={selectContainerRef}>
        <Select
          ref={selectRef}
          // All looks come from _entity_search.scss
          unstyled
          className="entity-search"
          classNamePrefix="entity-search"
          autoFocus
          isMulti
          isSearchable
          placeholder="Search cities, districts and buildings…"
          aria-label="Search cities, districts and buildings"
          noOptionsMessage={({ inputValue }) =>
            inputValue.trim() ? 'No matching entities' : 'Type to search the landscape'
          }
          inputValue={searchString}
          value={selected}
          options={options}
          // Render the menu at the document root: inside the sidebar it would be
          // clipped at the edge of the scrolling sidebar panel.
          menuPortalTarget={document.body}
          menuPosition="fixed"
          maxMenuHeight={maxMenuHeight}
          minMenuHeight={MIN_MENU_HEIGHT}
          onMenuScrollToBottom={showMoreResults}
          styles={{ menuPortal: (base) => ({ ...base, zIndex: MENU_Z_INDEX }) }}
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
          components={SELECT_COMPONENTS}
          hideSelectedOptions={false}
        />
      </div>
      <p className="entity-search-hint">
        Also supports wildcards (<code>*Service.java</code>), globs (<code>src/**/*.java</code>) and{' '}
        <code>regex:^Abstract</code>.
      </p>
      <div className="entity-search-actions">
        <span className="entity-search-selection-count">
          {selected.length === 0 ? 'Nothing selected' : `${selected.length} selected`}
        </span>
        <button
          type="button"
          className="setting-action"
          disabled={selected.length === 0}
          onClick={highlightAllSelectedEntities}
        >
          Highlight all
        </button>
        <button
          type="button"
          className="setting-action"
          disabled={selected.length === 0}
          onClick={pingAllSelectedEntities}
        >
          Ping all
        </button>
      </div>
    </div>
  );
};

type EntitySearchGroup = GroupBase<EntitySearchEntry>;

// The search field is led by a magnifying glass instead of ending in a dropdown arrow
function SearchControl({ children, ...props }: ControlProps<EntitySearchEntry, true, EntitySearchGroup>) {
  return (
    <selectComponents.Control {...props}>
      <SearchIcon className="entity-search-icon" size={14} />
      {children}
    </selectComponents.Control>
  );
}

// Selected entities are shown by their short name and focus their entity on click
function SelectedEntityLabel(props: MultiValueGenericProps<EntitySearchEntry, true, EntitySearchGroup>) {
  const { data } = props;

  return (
    <button
      type="button"
      className="entity-search-chip"
      title={data.fqn}
      onClick={() => focusEntity(data.modelId)}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {data.name ?? data.fqn ?? ''}
    </button>
  );
}

const SELECT_COMPONENTS = {
  Control: SearchControl,
  MultiValueLabel: SelectedEntityLabel,
  DropdownIndicator: null,
  IndicatorSeparator: null,
};

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default EntitySearch;
