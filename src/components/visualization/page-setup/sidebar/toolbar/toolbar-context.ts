import { LogSearchParams } from 'explorviz-frontend/src/hooks/fetch/useLogFetch';
import { MetricsSearchParams } from 'explorviz-frontend/src/hooks/fetch/useRuntimeMetricsFetch';
import { SpanSearchParams } from 'explorviz-frontend/src/hooks/fetch/useSpanFetch';
import { createContext } from 'react';

export enum ToolbarTool {
  Filter = 'Filter',
  EntitySearch = 'Entity Search',
  TracePlayer = 'Trace Player',
  TelemetrySearch = 'Telemetry Search',
  RepositoryAnalysis = 'Repo Analysis',
  KubernetesDiagrams = 'Kubernetes Diagrams',
}

/** Dispatched after Cmd/Ctrl+F so Entity Search can focus its input. */
export const FOCUS_ENTITY_SEARCH_EVENT = 'explorviz:focus-entity-search';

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
  telemetrySearchState: TelemetrySearchState;
};

export type ToolbarActions = {
  setShowSidebar(showSidebar: boolean): void;
  openTool(tool: ToolbarTool | null): void;
  setTelemetrySearchTab(tab: 'spans' | 'metrics' | 'logs'): void;
  searchSpans(searchParams: SpanSearchParams | null): void;
  searchMetrics(searchParams: MetricsSearchParams | null): void;
  searchLogs(searchParams: LogSearchParams | null): void;
};

export type TelemetrySearchState = {
  selectedTab: 'spans' | 'metrics' | 'logs';
  spanSearchRequest: SpanSearchParams | null;
  metricsSearchRequest: MetricsSearchParams | null;
  logSearchRequest: LogSearchParams | null;
};

export const defaultToolbarState: ToolbarState = {
  showSidebar: false,
  selectedTool: null,
  telemetrySearchState: {
    selectedTab: 'spans',
    spanSearchRequest: null,
    metricsSearchRequest: null,
    logSearchRequest: null,
  },
};

export const ToolbarContext = createContext<ToolbarState & ToolbarActions>({
  ...defaultToolbarState,
  setShowSidebar: () => console.error('Toolbar context provider missing'),
  openTool: () => console.error('Toolbar context provider missing'),
  setTelemetrySearchTab: () => console.error('Toolbar context provider missing'),
  searchSpans: () => console.error('Toolbar context provider missing'),
  searchMetrics: () => console.error('Toolbar context provider missing'),
  searchLogs: () => console.error('Toolbar context provider missing'),
});
