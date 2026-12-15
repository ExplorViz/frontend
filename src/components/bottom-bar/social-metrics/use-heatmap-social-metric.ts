import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { getSocialMetricInfo, SocialMetricInfo } from 'explorviz-frontend/src/utils/landscape/social-metrics';

/** The social metric that the heatmap shows, or null if it shows none. */
export default function useHeatmapSocialMetric(): { name: string; info: SocialMetricInfo } | null {
  const heatmapEnabled = useHeatmapStore((s) => s.heatmapEnabled);
  const name = useHeatmapStore((s) => s.selectedBuildingMetric.name);
  const info = getSocialMetricInfo(name);
  return heatmapEnabled && info ? { name, info } : null;
}
