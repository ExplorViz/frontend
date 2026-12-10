import { SearchIcon } from '@primer/octicons-react';
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { FOCUS_LANDSCAPE_SEARCH_EVENT } from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/left-panel-context';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useLandscapeSearchStore } from 'explorviz-frontend/src/stores/interaction/landscape-search-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { setHighlightingByIds } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { keyedItems } from 'explorviz-frontend/src/utils/keyed-items';
import {
  createEntitySearch,
  EntitySearchEntry,
  highlightEntry,
} from 'explorviz-frontend/src/utils/search/search-logic';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import Select, {
  components as selectComponents,
  ControlProps,
  GroupBase,
  InputActionMeta,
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

// Above the left panel (10000002) and the timeline (up to 10000005) that the menu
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

export default function LandscapeSearch() {
  const query = useLandscapeSearchStore((state) => state.query);
  const storedSelection = useLandscapeSearchStore((state) => state.selected);
  const menuOpen = useLandscapeSearchStore((state) => state.menuOpen);
  const { setQuery, setSelected, setMenuOpen } = useLandscapeSearchStore.getState();

  const cities = useModelStore((state) => state.cities);
  const districts = useModelStore((state) => state.districts);
  const buildings = useModelStore((state) => state.buildings);

  // Searching follows the typing with low priority, so that scanning a large
  // landscape does not hold up the search field. Depending on the models
  // reruns the search when the landscape changes.
  const searchedQuery = useDeferredValue(query);
  const search = useMemo(
    () => createEntitySearch(searchedQuery, { cities, districts, buildings }),
    [searchedQuery, cities, districts, buildings]
  );

  // Entities that are gone from the landscape can be neither shown nor focused
  const selected = useMemo(
    () => storedSelection.filter(({ modelId }) => cities[modelId] ?? districts[modelId] ?? buildings[modelId]),
    [storedSelection, cities, districts, buildings]
  );

  // Infinite scrolling: the number of shown results starts over with each query
  const [shown, setShown] = useState({ query: searchedQuery, count: PAGE_SIZE });
  const visibleCount = shown.query === searchedQuery ? shown.count : PAGE_SIZE;
  const results = useMemo(() => search.getEntries(visibleCount), [search, visibleCount]);

  const showMoreResults = () => {
    setShown({ query: searchedQuery, count: Math.min(visibleCount + PAGE_SIZE, search.totalMatches) });
  };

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
    window.addEventListener(FOCUS_LANDSCAPE_SEARCH_EVENT, focusSearch);
    return () => {
      window.removeEventListener(FOCUS_LANDSCAPE_SEARCH_EVENT, focusSearch);
    };
  }, []);

  const formatEntry = (entry: EntitySearchEntry) => (
    <div>
      <div className="landscape-search-option-name">
        {keyedItems(highlightEntry(entry, search.highlight), (part) => part.text).map(({ item: part, key }) =>
          part.isMatch ? <strong key={key}>{part.text}</strong> : part.text
        )}
      </div>
      <div className="landscape-search-option-meta">
        <span className="landscape-search-kind">{KIND_LABELS[entry.kind]}</span>
        {entry.cityName && <span className="landscape-search-option-city">in {entry.cityName}</span>}
      </div>
    </div>
  );

  // A heading tells the user when the list is not everything there is, so
  // missing entities are not mistaken for "not found"
  const options = useMemo(() => {
    let heading: string | null = null;
    if (search.incomplete) {
      heading = `The search was stopped, because this expression takes too long. ${search.totalMatches} matches were found until then.`;
    } else if (search.totalMatches > results.length) {
      heading = `Showing the first ${results.length} of ${search.totalMatches} matches – scroll down for more`;
    }
    return heading === null ? results : [{ label: heading, options: results }];
  }, [search, results]);

  const noOptionsMessage = () => {
    if (search.error) {
      return search.error;
    }
    if (search.incomplete) {
      return 'The search was stopped, because this expression takes too long.';
    }
    return query.trim() ? 'No matching entities' : 'Type to search the landscape';
  };

  const onChange = (newSelection: MultiValue<EntitySearchEntry>) => {
    newSelection
      .filter((newEntry) => !selected.some((entry) => entry.modelId === newEntry.modelId))
      .forEach((newEntry) => focusEntity(newEntry.modelId));

    setSelected(Array.from(newSelection));
  };

  // react-select also reports an empty input when an entity is selected, the
  // field loses focus or the menu closes. The query is kept in these cases, so
  // that several results of one search can be selected and looking at the
  // landscape does not discard the search.
  const onInputChange = (newValue: string, { action }: InputActionMeta) => {
    if (action === 'input-change') {
      setQuery(newValue);
    }
  };

  const highlightAllSelectedEntities = () => {
    setHighlightingByIds(
      selected.map((entry) => entry.modelId),
      true
    );
  };

  const pingAllSelectedEntities = () => {
    selected.forEach((entry) => pingByModelId(entry.modelId));
  };

  return (
    <div className="landscape-search-panel">
      <div ref={selectContainerRef}>
        <Select
          ref={selectRef}
          // All looks come from _landscape_search.scss
          unstyled
          className="landscape-search"
          classNamePrefix="landscape-search"
          autoFocus
          isMulti
          isSearchable
          placeholder="Search cities, districts and buildings…"
          aria-label="Search cities, districts and buildings"
          noOptionsMessage={noOptionsMessage}
          inputValue={query}
          value={selected}
          options={options}
          // Render the menu at the document root: inside the left panel it would be
          // clipped at the edge of the scrolling panel.
          menuPortalTarget={document.body}
          menuPosition="fixed"
          maxMenuHeight={maxMenuHeight}
          minMenuHeight={MIN_MENU_HEIGHT}
          onMenuScrollToBottom={showMoreResults}
          styles={{ menuPortal: (base) => ({ ...base, zIndex: MENU_Z_INDEX }) }}
          // Options are already filtered by the search, which also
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
          closeMenuOnSelect={false}
        />
      </div>
      <p className="landscape-search-hint">
        Also supports wildcards (<code>*Service.java</code>), globs (<code>src/**/*.java</code>),{' '}
        <code>regex:^Abstract</code> and filters (<code>kind:building</code>, <code>lang:java</code>).
      </p>
      <div className="landscape-search-actions">
        <span className="landscape-search-selection-count">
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
}

type EntitySearchGroup = GroupBase<EntitySearchEntry>;

// The search field is led by a magnifying glass instead of ending in a dropdown arrow
function SearchControl({ children, ...props }: ControlProps<EntitySearchEntry, true, EntitySearchGroup>) {
  return (
    <selectComponents.Control {...props}>
      <SearchIcon className="landscape-search-icon" size={14} />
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
      className="landscape-search-chip"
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
