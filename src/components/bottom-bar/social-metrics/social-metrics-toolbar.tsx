import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import useDisabledMetrics from 'explorviz-frontend/src/hooks/useDisabledMetrics';
import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import { BuildingMetricIds, useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { RightPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { getSelectableMetrics } from 'explorviz-frontend/src/settings/metric-settings';
import {
  getSocialMetricInfo,
  SOCIAL_METRIC_INFO,
  SOCIAL_METRIC_NAMES,
} from 'explorviz-frontend/src/utils/landscape/social-metrics';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { useShallow } from 'zustand/react/shallow';

/** Picks the social metric that the heatmap shows, and tells whether the metrics follow the selection. */
export default function SocialMetricsToolbar() {
  const { heatmapEnabled, setHeatmapEnabled, metricName, setMetric } = useHeatmapStore(
    useShallow((s) => ({
      heatmapEnabled: s.heatmapEnabled,
      setHeatmapEnabled: s.setHeatmapEnabled,
      metricName: s.selectedBuildingMetric.name as string,
      setMetric: s.setSelectedBuildingMetric,
    }))
  );
  const openPanel = usePanelsStore((s) => s.open);
  const disabledMetrics = useDisabledMetrics();

  const selectableMetrics = getSelectableMetrics(SOCIAL_METRIC_NAMES, disabledMetrics, metricName);
  const hiddenMetricCount = SOCIAL_METRIC_NAMES.length - selectableMetrics.length;
  const selectedInfo = getSocialMetricInfo(metricName);

  const selectMetric = (name: string) => {
    setMetric(name as BuildingMetricIds);
    if (name !== BuildingMetricIds.None) {
      setHeatmapEnabled(true);
    }
  };

  return (
    <div className="social-metrics-toolbar">
      <div className="social-metrics-toolbar-group">
        <Form.Label htmlFor="social-metrics-metric" className="social-metrics-control-label">
          Heatmap metric
        </Form.Label>
        <Form.Select
          id="social-metrics-metric"
          size="sm"
          className="social-metrics-metric-select"
          value={metricName}
          onChange={(e) => selectMetric(e.target.value)}
        >
          <option value={BuildingMetricIds.None}>None</option>
          {!selectedInfo && metricName !== BuildingMetricIds.None && (
            <option value={metricName} disabled>
              {metricName} (not a social metric)
            </option>
          )}
          {selectableMetrics.map((name) => (
            <option key={name} value={name}>
              {SOCIAL_METRIC_INFO[name].label}
            </option>
          ))}
        </Form.Select>
        {selectedInfo && <HelpTooltip title={selectedInfo.description} placement="top" />}
        <Form.Check
          type="switch"
          id="social-metrics-heatmap-switch"
          label="Show heatmap"
          checked={heatmapEnabled}
          onChange={(e) => setHeatmapEnabled(e.target.checked)}
        />
      </div>
      <div className="social-metrics-toolbar-group">
        {hiddenMetricCount > 0 && (
          <Button
            size="sm"
            variant="link"
            className="social-metrics-link-button"
            title="Social metrics that are disabled in the settings are not listed"
            onClick={() => openPanel('right', RightPanelComponent.Settings)}
          >
            {hiddenMetricCount} more in Settings
          </Button>
        )}
        <Button
          size="sm"
          variant="outline-secondary"
          title="Map social metrics to the size of the buildings"
          onClick={() => openPanel('right', RightPanelComponent.EntityConfig)}
        >
          Building Config
        </Button>
        <SocialMetricsStatus />
      </div>
    </div>
  );
}

function SocialMetricsStatus() {
  const { status, retry } = useSocialMetricsStore(useShallow((s) => ({ status: s.status, retry: s.retry })));

  if (status === 'updating') {
    return (
      <span className="social-metrics-status" role="status">
        <Spinner animation="border" size="sm" aria-hidden />
        Updating metrics…
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="social-metrics-status social-metrics-status-failed" role="alert">
        Could not update the metrics.
        <Button size="sm" variant="outline-danger" onClick={() => void retry()}>
          Retry
        </Button>
      </span>
    );
  }
  return null;
}
