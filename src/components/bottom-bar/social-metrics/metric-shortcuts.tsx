import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import Button from 'react-bootstrap/Button';
import { usePanelsStore, RightPanelComponent } from 'explorviz-frontend/src/stores/ui/panels-store';

export default function MetricShortcuts() {
  const heatmapEnabled = useHeatmapStore((s) => s.heatmapEnabled);
  const setHeatmapEnabled = useHeatmapStore((s) => s.setHeatmapEnabled);

  const openPanel = usePanelsStore((s) => s.open);

  return (
    <div className="social-metrics-control-block">
      <div className="social-metrics-control-header">
        <span className="social-metrics-control-label">
          Shortcuts
          <HelpTooltip
            title="Toggle the Heatmap and Entity Config panels to select and display the social metrics. Only metrics that are enabled in the settings are listed there."
            placement="top"
          />
        </span>
      </div>
      <div className="social-metrics-shortcut-buttons">
        <Button
          size="sm"
          variant={heatmapEnabled ? 'secondary' : 'outline-secondary'}
          aria-pressed={heatmapEnabled}
          onClick={() => setHeatmapEnabled(!heatmapEnabled)}
        >
          {heatmapEnabled ? 'Hide Heatmap' : 'Show Heatmap'}
        </Button>
        <Button
          size="sm"
          variant="outline-secondary"
          onClick={() => openPanel('right', RightPanelComponent.EntityConfig)}
        >
          Building Config
        </Button>
      </div>
    </div>
  );
}
