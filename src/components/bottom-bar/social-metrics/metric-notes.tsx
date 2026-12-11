import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import { BuildingMetricIds, useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { useShallow } from 'zustand/react/shallow';

type Applicability = 'yes' | 'auto' | 'no';

interface MetricNote {
  contributorSelection: Applicability;
  timeSelection: Applicability;
  note?: string;
}

// Typed by string so that a metric name of any kind can look up its note
const METRIC_NOTES: Partial<Record<string, MetricNote>> = {
  // [BuildingMetricIds.commitCount]: {
  //   contributorSelection: 'yes',
  //   timeSelection: 'yes',
  //   note: 'CommitCount: Normalization configuration does not apply to this metric. It is designed to contain real values to be displayed in the File popup.'
  // },
  // [BuildingMetricIds.knowledgeStaleness]: {
  //   contributorSelection: 'yes',
  //   timeSelection: 'yes',
  //   note: 'KnowledgeStaleness: Normalization configuration does not apply to this metric.'
  // },
  [BuildingMetricIds.knowledgeSilo]: {
    contributorSelection: 'no',
    timeSelection: 'yes',
    note: 'KnowledgeSilo: Contributor selection does not apply for this metric, since we measure the single most active contributor per file. That is by design.',
  },
  [BuildingMetricIds.coreContributorActivity]: {
    contributorSelection: 'no',
    timeSelection: 'yes',
    note: 'CoreContributorActivity: Contributor selection does not apply to this metric. Uses the auto detected core developer team.',
  },
  [BuildingMetricIds.abandonedKnowledgeSilo]: {
    contributorSelection: 'no',
    timeSelection: 'yes',
    note: 'AbandonedKnowledgeSilo: Contributor selection does not apply. Calculated using knowledgeSilo metric which does not allow for selection by design.',
  },
  [BuildingMetricIds.reviewFriction]: {
    contributorSelection: 'no',
    timeSelection: 'no',
    note: 'ReviewFriction: Contributor selection does not apply.',
  },
  [BuildingMetricIds.issueActivity]: {
    contributorSelection: 'no',
    timeSelection: 'no',
    note: 'IssueActivity: Contributor selection does not apply.',
  },
} satisfies Partial<Record<BuildingMetricIds, MetricNote>>;

export default function MetricNotes() {
  const metricName = useHeatmapStore(useShallow((s) => s.selectedBuildingMetric.name));
  const note = METRIC_NOTES[metricName]?.note;

  if (!note) return null;
  return (
    <div className="social-metrics-note text-muted small">
      {note && (
        <div className="social-metrics-note-line">
          <HelpTooltip title="Some metrics ignore certain selections by design." placement="top" /> {note}
        </div>
      )}
    </div>
  );
}
