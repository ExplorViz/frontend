import React, { use, useId } from 'react';
import { LeftPanelContext, SearchTab } from 'explorviz-frontend/src/components/left-panel/left-panel-context';
import LandscapeSearch from 'explorviz-frontend/src/components/left-panel/search/landscape-search';
import LogSearch from 'explorviz-frontend/src/components/left-panel/search/log-search';
import MetricsSearch from 'explorviz-frontend/src/components/left-panel/search/metrics-search';
import SpanSearch from 'explorviz-frontend/src/components/left-panel/search/span-search';

const TABS: { tab: SearchTab; title: string; content: React.ReactNode }[] = [
  { tab: 'landscape', title: 'Landscape', content: <LandscapeSearch /> },
  { tab: 'spans', title: 'Spans', content: <SpanSearch /> },
  { tab: 'metrics', title: 'Metrics', content: <MetricsSearch /> },
  { tab: 'logs', title: 'Logs', content: <LogSearch /> },
];

/**
 * The Search of the left panel: landscape entities in the first tab, the
 * telemetry related to them in the others.
 */
export default function Search() {
  const { searchState, openSearch } = use(LeftPanelContext);
  const idPrefix = useId();

  return (
    <>
      <p className="panel-hint search-intro">Find landscape entities and the telemetry data related to them.</p>

      <nav className="panel-nav search-tabs" role="tablist" aria-label="Search">
        {TABS.map(({ tab, title }) => {
          const selected = searchState.selectedTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`${idPrefix}-${tab}-tab`}
              aria-controls={`${idPrefix}-${tab}-panel`}
              aria-selected={selected}
              className={`panel-nav-chip${selected ? ' active' : ''}`}
              onClick={() => openSearch(tab)}
            >
              {title}
            </button>
          );
        })}
      </nav>

      {TABS.map(({ tab, content }) => {
        const selected = searchState.selectedTab === tab;
        // The Landscape search is mounted only while shown: it focuses its field and may
        // open its result menu, which is rendered outside of the tab. Its state lives in
        // a store. The telemetry searches stay mounted to keep their results.
        if (tab === 'landscape' && !selected) {
          return null;
        }
        return (
          <div
            key={tab}
            role="tabpanel"
            id={`${idPrefix}-${tab}-panel`}
            aria-labelledby={`${idPrefix}-${tab}-tab`}
            hidden={!selected}
          >
            {content}
          </div>
        );
      })}
    </>
  );
}
