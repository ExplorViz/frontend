import HelpTooltip from 'explorviz-frontend/src/components/help-tooltip';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import Button from 'react-bootstrap/Button';
import { usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { RightPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/right-panel-component';

export default function MetricShortcuts() {
  const heatmapEnabled = useHeatmapStore((s) => s.heatmapEnabled);
  const setHeatmapEnabled = useHeatmapStore((s) => s.setHeatmapEnabled);

  const openPanel = usePanelsStore((s) => s.open);

  const handleHeatmapClick = () => {
    setHeatmapEnabled(!heatmapEnabled);
  };

  const openEntityConfig = () => {
    openPanel('right', RightPanelComponent.EntityConfig);
  };

  return (
    <div className="social-metrics-control-block">
      <span className="social-metrics-control-label">
        Shortcuts
        <HelpTooltip
          title="Toggle the Heatmap and Entity Config panels to select and display the social metrics. Only metrics that are enabled in the settings are listed there."
          placement="top"
        />
      </span>
      <div className="social-metrics-preset-group social-metrics-shortcut-buttons">
        <Button size="sm" variant="outline-secondary" onClick={handleHeatmapClick}>
          Show Heatmap
        </Button>
        <Button size="sm" variant="outline-secondary" onClick={openEntityConfig}>
          Building Config
        </Button>
      </div>
    </div>
  );
}
