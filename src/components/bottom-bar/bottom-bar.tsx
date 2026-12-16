import { ChevronUpIcon, SyncIcon } from '@primer/octicons-react';
import useBottomBarHeight from 'explorviz-frontend/src/hooks/useBottomBarHeight';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useEvolutionDataRepositoryStore } from 'explorviz-frontend/src/stores/repos/evolution-data-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { closeOnEscape } from 'explorviz-frontend/src/utils/close-on-escape';
import TimelineDataObjectHandler from 'explorviz-frontend/src/utils/timeline/timeline-data-object-handler';
import { lazy, Suspense, use, useRef, useState, type CSSProperties } from 'react';
import { Button } from 'react-bootstrap';
import BottomBarChartDropdown from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-chart-dropdown';
import BottomBarResizeHandle from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-resize-handle';
import { BottomBarContext } from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-context';
import CommitTreeRepositorySelection from 'explorviz-frontend/src/components/bottom-bar/evolution/commit-tree-repository-selection';
import EvolutionRenderingButtons from 'explorviz-frontend/src/components/bottom-bar/evolution/evolution-rendering-buttons';
import SocialMetricsPanel from 'explorviz-frontend/src/components/bottom-bar/social-metrics/social-metrics-panel';

// The charts bring their chart libraries, of which Plotly alone is larger than
// the rest of the application's code together. Loaded on their own, they do
// not hold up opening a landscape.
const PlotlyCommitTree = lazy(
  () => import('explorviz-frontend/src/components/bottom-bar/evolution/plotly-commit-tree')
);
const CommitGraph = lazy(() => import('explorviz-frontend/src/components/bottom-bar/evolution/commit-graph'));
const PlotlyTimeline = lazy(() => import('explorviz-frontend/src/components/bottom-bar/runtime/plotly-timeline'));
const RuntimeMetricsChart = lazy(
  () => import('explorviz-frontend/src/components/bottom-bar/runtime-metrics/runtime-metrics-chart')
);

interface BottomBarProps {
  timelineDataObjectHandler: TimelineDataObjectHandler;
}

export default function BottomBar({ timelineDataObjectHandler }: BottomBarProps) {
  const resetSelectedCommits = useCommitTreeStateStore((state) => state.resetSelectedCommits);
  const setRepoNameAndBranchNameToColorMap = useCommitTreeStateStore(
    (state) => state.setRepoNameAndBranchNameToColorMap
  );
  const fetchAndStoreRepositoryCommitTrees = useEvolutionDataRepositoryStore(
    (state) => state.fetchAndStoreRepositoryCommitTrees
  );
  const showInfoToastMessage = useToastHandlerStore((state) => state.showInfoToastMessage);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const [isCommitTreeRefreshing, setIsCommitTreeRefreshing] = useState<boolean>(false);

  const bottomBarChartContainer = useRef<HTMLDivElement>(null);

  const bottomBarContext = use(BottomBarContext);

  const isExpanded = bottomBarContext.isExpanded;
  const setIsExpanded = bottomBarContext.setIsExpanded;

  const selectedChart = bottomBarContext.selectedChart;
  const setSelectedChart = bottomBarContext.setSelectedChart;
  const [bottomBarHeight, setBottomBarHeight] = useBottomBarHeight(selectedChart === 'commit-chart');

  const refreshCommitTreeData = async () => {
    if (isCommitTreeRefreshing) {
      return;
    }

    setIsCommitTreeRefreshing(true);
    try {
      resetSelectedCommits();
      setRepoNameAndBranchNameToColorMap(new Map());
      const refreshed = await fetchAndStoreRepositoryCommitTrees();

      if (refreshed) {
        showInfoToastMessage('Commit chart data refreshed');
      } else {
        showErrorToastMessage('Could not refresh commit chart data');
      }
    } catch (error) {
      showErrorToastMessage('Could not refresh commit chart data');
    } finally {
      setIsCommitTreeRefreshing(false);
    }
  };

  return (
    <div id="bottom-bar-container" data-tour="bottom-bar">
      <Button
        onClick={() => setIsExpanded(!isExpanded)}
        variant="secondary"
        className="bottom-bar-toggle-btn"
        title={isExpanded ? 'Hide Bottom Bar' : 'Show Bottom Bar'}
        data-help="Shows or hides the bottom bar with the runtime timeline, the Commit tree and metrics."
      >
        {!isExpanded && <span>Bottom Bar</span>}
        <ChevronUpIcon size="small" className={isExpanded ? 'hide-bottom-bar-icon-down' : ''} />
      </Button>

      {isExpanded && (
        <BottomBarResizeHandle
          height={bottomBarHeight}
          onResize={setBottomBarHeight}
          barRef={bottomBarChartContainer}
        />
      )}

      {/* Focusable without being in the tab order, so a click on its plain text or background
          also focuses it and Escape there collapses it */}
      <div
        id="bottom-bar-chart-container"
        ref={bottomBarChartContainer}
        tabIndex={-1}
        onKeyDown={closeOnEscape(() => setIsExpanded(false))}
        style={{ '--bottom-bar-height': `${bottomBarHeight}px` } as CSSProperties}
        className={`bottom-bar-chart
                ${(selectedChart === 'commit-chart' || selectedChart === 'commit-tree' || selectedChart === 'social-metrics' || selectedChart === 'runtime-chart') && isExpanded ? 'bottom-bar-chart-commitTree' : ''}
                ${!isExpanded ? 'bottom-bar-chart-hide' : ''}`}
      >
        <BottomBarChartDropdown selectedView={selectedChart} onSelectView={setSelectedChart} />

        {selectedChart === 'runtime-chart' && (
          <Suspense>
            <PlotlyTimeline
              timelineDataObject={timelineDataObjectHandler.timelineDataObject!}
              clicked={timelineDataObjectHandler.timelineClicked}
            />
          </Suspense>
        )}

        {selectedChart === 'commit-chart' && (
          <>
            <Button
              className="commit-tree-refresh-button"
              variant="outline-secondary"
              onClick={refreshCommitTreeData}
              disabled={isCommitTreeRefreshing}
              title={isCommitTreeRefreshing ? 'Refreshing...' : 'Refresh commit data'}
            >
              <SyncIcon size="small" className={isCommitTreeRefreshing ? 'spinning' : ''} />
            </Button>
            <EvolutionRenderingButtons />

            <div className="row justify-content-center w-100 mx-0">
              <div className="col-12">
                <CommitTreeRepositorySelection />
              </div>
            </div>
            <Suspense>
              <PlotlyCommitTree />
            </Suspense>
          </>
        )}

        {selectedChart === 'commit-tree' && (
          <>
            <Button
              className="commit-tree-refresh-button"
              variant="outline-secondary"
              onClick={refreshCommitTreeData}
              disabled={isCommitTreeRefreshing}
              title={isCommitTreeRefreshing ? 'Refreshing...' : 'Refresh commit data'}
            >
              <SyncIcon size="small" className={isCommitTreeRefreshing ? 'spinning' : ''} />
            </Button>
            <EvolutionRenderingButtons />

            <div className="row justify-content-center w-100 mx-0">
              <div className="col-12">
                <CommitTreeRepositorySelection />
              </div>
            </div>
            <Suspense>
              <CommitGraph />
            </Suspense>
          </>
        )}

        {selectedChart === 'runtime-metrics' && (
          <Suspense>
            <RuntimeMetricsChart />
          </Suspense>
        )}

        {selectedChart === 'social-metrics' && (
          <>
            {/* No refresh of the commit data here: it deselects the commits, whose metrics this tab shows */}
            <EvolutionRenderingButtons />

            <SocialMetricsPanel />
          </>
        )}
      </div>
    </div>
  );
}
