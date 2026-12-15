import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { describeSocialMetricsFilter } from 'explorviz-frontend/src/utils/landscape/social-metrics';
import { useShallow } from 'zustand/react/shallow';

/** Points out that the heatmap shows a social metric for only some contributors or a part of the history. */
export default function SocialMetricsFilterLabel() {
  const metricName = useHeatmapStore((s) => s.selectedBuildingMetric.name);
  const filter = useSocialMetricsStore(
    useShallow((s) => ({
      selectedContributorCount: s.selectedContributorIds.size,
      contributorCount: s.contributors.length,
      timeRange: s.selectedTimeRange,
    }))
  );

  const description = describeSocialMetricsFilter(metricName, filter);
  if (!description) return null;
  return (
    <div className="heatmap-social-filter" title="Change the filter in the Social Metrics tab of the bottom bar">
      Filtered: {description}
    </div>
  );
}
