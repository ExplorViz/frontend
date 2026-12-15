import { BottomBarContext } from 'explorviz-frontend/src/components/bottom-bar/bottom-bar-context';
import ContributorSelection from 'explorviz-frontend/src/components/bottom-bar/social-metrics/contributor-selection';
import SocialMetricsToolbar from 'explorviz-frontend/src/components/bottom-bar/social-metrics/social-metrics-toolbar';
import TimeRangeSelection from 'explorviz-frontend/src/components/bottom-bar/social-metrics/timeframe-selection';
import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import { use, type ReactNode } from 'react';
import Button from 'react-bootstrap/Button';
import Spinner from 'react-bootstrap/Spinner';
import { useShallow } from 'zustand/react/shallow';

export default function SocialMetricsPanel() {
  const { status, hasContributors, retry } = useSocialMetricsStore(
    useShallow((state) => ({
      status: state.status,
      hasContributors: state.contributors.length > 0,
      retry: state.retry,
    }))
  );
  const { setSelectedChart } = use(BottomBarContext);

  if (!hasContributors) {
    switch (status) {
      case 'idle':
        return (
          <EmptyState>
            Select a commit in the Commit Chart or Commit Tree to see its social metrics.
            <Button size="sm" variant="outline-secondary" onClick={() => setSelectedChart('commit-chart')}>
              Open Commit Chart
            </Button>
          </EmptyState>
        );
      case 'loading':
        return (
          <EmptyState>
            <Spinner animation="border" size="sm" aria-hidden />
            Loading contributors…
          </EmptyState>
        );
      case 'failed':
        return (
          <EmptyState>
            Could not load the social metrics of the selected commit.
            <Button size="sm" variant="outline-danger" onClick={() => void retry()}>
              Retry
            </Button>
          </EmptyState>
        );
      default:
        return <EmptyState>This repository has no contributor data.</EmptyState>;
    }
  }

  return (
    <div className="social-metrics-panel">
      <SocialMetricsToolbar />
      <div className="social-metrics-selection-row">
        <ContributorSelection />
        <TimeRangeSelection />
      </div>
    </div>
  );
}

function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="timeline-no-timestamps-outer">
      <div className="timeline-no-timestamps-inner social-metrics-empty-state" role="status">
        {children}
      </div>
    </div>
  );
}
