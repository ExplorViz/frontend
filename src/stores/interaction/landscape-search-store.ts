import { createEntitySearch, EntitySearchEntry } from 'explorviz-frontend/src/utils/search/search-logic';
import { create } from 'zustand';

/**
 * Selecting all results of a search takes only the best ones, since every match
 * of a broad query could put thousands of entities into the search field.
 */
export const SELECT_ALL_LIMIT = 10;

interface LandscapeSearchState {
  /** The text in the search field */
  query: string;
  /**
   * The entities picked from the results. May name entities that are gone
   * since: the search panel only shows those the landscape still contains.
   */
  selected: EntitySearchEntry[];
  /** Whether the result list is shown */
  menuOpen: boolean;

  setQuery: (query: string) => void;
  setSelected: (selected: EntitySearchEntry[]) => void;
  setMenuOpen: (open: boolean) => void;

  /**
   * Runs a search as if typed by the user. With `selectAll`, the best results
   * become the selection instead of being listed.
   * @returns the entities that were not selected before
   */
  search: (params: { query: string; selectAll?: boolean }) => EntitySearchEntry[];
}

/**
 * State of the Landscape tab of the Search. It lives outside of the Search, so that it
 * survives switching to another component of the left panel and can be driven while the panel
 * is closed, e.g. by the chatbot.
 */
export const useLandscapeSearchStore = create<LandscapeSearchState>((set, get) => ({
  query: '',
  selected: [],
  menuOpen: false,

  setQuery: (query) => set({ query }),
  setSelected: (selected) => set({ selected }),
  setMenuOpen: (menuOpen) => set({ menuOpen }),

  search: ({ query, selectAll = false }) => {
    if (!selectAll) {
      set({ query, menuOpen: true });
      return [];
    }
    const previouslySelected = new Set(get().selected.map((entry) => entry.modelId));
    const selected = createEntitySearch(query).getEntries(SELECT_ALL_LIMIT);
    set({ query, menuOpen: false, selected });
    return selected.filter((entry) => !previouslySelected.has(entry.modelId));
  },
}));
