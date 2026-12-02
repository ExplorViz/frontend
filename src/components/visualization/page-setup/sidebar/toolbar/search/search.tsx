import { use } from 'react';
import { Tab, Tabs } from 'react-bootstrap';
import { isSearchTab, ToolbarContext } from '../toolbar-context';
import LandscapeSearch from './landscape-search';
import LogSearch from './log-search';
import MetricsSearch from './metrics-search';
import SpanSearch from './span-search';

const TAB_PROPS = { className: 'border border-top-0 p-3', tabClassName: 'text-dark' };

/**
 * The Search of the tools sidebar: landscape entities in the first tab, the
 * telemetry related to them in the others.
 */
export default function Search() {
  const { searchState, openSearch } = use(ToolbarContext);

  const handleSelect = (tab: string | null) => {
    if (isSearchTab(tab)) {
      openSearch(tab);
    }
  };

  return (
    <>
      <h5 className="text-center">Search</h5>
      <p className="text-center text-muted">Find landscape entities and the telemetry data related to them.</p>

      <Tabs activeKey={searchState.selectedTab} onSelect={handleSelect} className="ml-2">
        {/* Mounted only while shown: it focuses its field and may open its result menu,
            which is rendered outside of the tab. Its state lives in a store. */}
        <Tab eventKey="landscape" title="Landscape" mountOnEnter unmountOnExit {...TAB_PROPS}>
          <LandscapeSearch />
        </Tab>
        <Tab eventKey="spans" title="Spans" {...TAB_PROPS}>
          <SpanSearch />
        </Tab>
        <Tab eventKey="metrics" title="Metrics" {...TAB_PROPS}>
          <MetricsSearch />
        </Tab>
        <Tab eventKey="logs" title="Logs" {...TAB_PROPS}>
          <LogSearch />
        </Tab>
      </Tabs>
    </>
  );
}
