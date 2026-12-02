import { LogSearchParams } from 'explorviz-frontend/src/hooks/fetch/useLogFetch';
import { MetricsSearchParams } from 'explorviz-frontend/src/hooks/fetch/useRuntimeMetricsFetch';
import { SpanSearchParams } from 'explorviz-frontend/src/hooks/fetch/useSpanFetch';
import { createContext } from 'react';

export enum ToolbarTool {
  Filter = 'Filter',
  Search = 'Search',
  TracePlayer = 'Trace Player',
  RepositoryAnalysis = 'Repo Analysis',
  KubernetesDiagrams = 'Kubernetes Diagrams',
}

/** Dispatched after Cmd/Ctrl+F so the Landscape tab of the Search can focus its input. */
export const FOCUS_LANDSCAPE_SEARCH_EVENT = 'explorviz:focus-landscape-search';

/**
 * Dispatched to open a tool of the tools sidebar from components outside of the
 * {@link ToolbarContext}, such as the bottom bar. The tool is the event's detail.
 */
export const OPEN_TOOLBAR_TOOL_EVENT = 'explorviz:open-toolbar-tool';

export function requestOpenToolbarTool(tool: ToolbarTool): void {
  window.dispatchEvent(new CustomEvent<ToolbarTool>(OPEN_TOOLBAR_TOOL_EVENT, { detail: tool }));
}

export type ToolbarState = {
  showSidebar: boolean;
  selectedTool: ToolbarTool | null;
  searchState: SearchState;
};

export type ToolbarActions = {
  setShowSidebar(showSidebar: boolean): void;
  openTool(tool: ToolbarTool | null): void;
  /** Opens the Search in the sidebar and shows the given tab. */
  openSearch(tab: SearchTab): void;
  searchSpans(searchParams: SpanSearchParams | null): void;
  searchMetrics(searchParams: MetricsSearchParams | null): void;
  searchLogs(searchParams: LogSearchParams | null): void;
};

/** The tabs of the Search: landscape entities first, then the telemetry related to them. */
export const SEARCH_TABS = ['landscape', 'spans', 'metrics', 'logs'] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];

export function isSearchTab(tab: string | null): tab is SearchTab {
  return SEARCH_TABS.includes(tab as SearchTab);
}

export type SearchState = {
  selectedTab: SearchTab;
  spanSearchRequest: SpanSearchParams | null;
  metricsSearchRequest: MetricsSearchParams | null;
  logSearchRequest: LogSearchParams | null;
};

export const defaultToolbarState: ToolbarState = {
  showSidebar: false,
  selectedTool: null,
  searchState: {
    selectedTab: 'landscape',
    spanSearchRequest: null,
    metricsSearchRequest: null,
    logSearchRequest: null,
  },
};

export const ToolbarContext = createContext<ToolbarState & ToolbarActions>({
  ...defaultToolbarState,
  setShowSidebar: () => console.error('Toolbar context provider missing'),
  openTool: () => console.error('Toolbar context provider missing'),
  openSearch: () => console.error('Toolbar context provider missing'),
  searchSpans: () => console.error('Toolbar context provider missing'),
  searchMetrics: () => console.error('Toolbar context provider missing'),
  searchLogs: () => console.error('Toolbar context provider missing'),
});
