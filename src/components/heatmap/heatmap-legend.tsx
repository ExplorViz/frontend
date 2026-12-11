import { useEffect, useMemo, useRef } from 'react';

import { ShareAndroidIcon } from '@primer/octicons-react';
import { formatMetricValue } from 'explorviz-frontend/src/utils/city-rendering/building-metrics-utils';
import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import {
  HeatmapAnchor,
  HeatmapGradient,
  HeatmapValueMapping,
  useHeatmapStore,
} from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { getColorGradient, getNoValueColor, revertKey } from 'explorviz-frontend/src/utils/heatmap/simple-heatmap';
import { CloseButton } from 'react-bootstrap';
import Button from 'react-bootstrap/Button';
import OverlayTrigger from 'react-bootstrap/OverlayTrigger';
import Tooltip from 'react-bootstrap/Tooltip';
import { useShallow } from 'zustand/react/shallow';
import * as THREE from 'three';

const LEGEND_RATIOS = [1, 0.75, 0.5, 0.25, 0];

const ANCHOR_OPTIONS = [
  { value: HeatmapAnchor.MAX, label: 'max' },
  { value: HeatmapAnchor.P99, label: 'p99' },
  { value: HeatmapAnchor.P95, label: 'p95' },
  { value: HeatmapAnchor.P90, label: 'p90' },
];

export default function HeatmapLegend() {
  const {
    heatmapShared,
    selectedClassMetric,
    selectedGradient,
    selectedValueMapping,
    selectedAnchor,
    setGradient,
    setValueMapping,
    setAnchor,
    setShowLegendValues,
    showLegendValues,
    toggleShared,
  } = useHeatmapStore(
    useShallow((state) => ({
      heatmapShared: state.heatmapShared,
      selectedClassMetric: state.getSelectedBuildingMetric(),
      selectedGradient: state.getSelectedGradient(),
      selectedValueMapping: state.getSelectedValueMapping(),
      selectedAnchor: state.selectedAnchor,
      setGradient: state.setSelectedGradient,
      setValueMapping: state.setSelectedValueMapping,
      setAnchor: state.setSelectedAnchor,
      setShowLegendValues: state.setShowLegendValues,
      showLegendValues: state.showLegendValues,
      toggleShared: state.toggleShared,
    }))
  );

  const setHeatmapEnabled = useHeatmapStore((state) => state.setHeatmapEnabled);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);

  const legendLabels = useMemo(() => {
    if (!selectedClassMetric) {
      return LEGEND_RATIOS.map((ratio) => ratio.toFixed(2));
    }

    const { min, max, anchor } = selectedClassMetric;
    const safeAnchor = Number.isFinite(anchor) && anchor > 0 ? anchor : 0;

    return LEGEND_RATIOS.map((ratio) => {
      let value: number;

      if (selectedValueMapping === HeatmapValueMapping.LOGARITHMIC) {
        value = Math.expm1(ratio * Math.log1p(safeAnchor));
      } else {
        value = ratio * safeAnchor;
      }

      // Keep labels consistent with selected metric boundaries in the UI.
      const boundedValue = THREE.MathUtils.clamp(value, min, max);
      const label = formatMetricValue(selectedClassMetric.name, boundedValue);
      // Values above the anchor share the top color.
      return ratio === 1 && anchor < max ? `≥ ${label}` : label;
    });
  }, [selectedClassMetric, selectedValueMapping]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const div = legendRef.current;

    if (!canvas || !div) {
      return;
    }

    canvas.width = div.clientWidth;
    canvas.height = div.clientHeight;

    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, canvas.height, 0, 0);

    const heatmapGradient = revertKey(getColorGradient());

    Object.keys(heatmapGradient).forEach((key) => {
      grad.addColorStop(Number(key), heatmapGradient[key]);
    });

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, [selectedGradient]);

  return (
    <div id="heatmap-legend-container" className="d-flex flex-column p-2">
      <div className="d-flex justify-content-between align-items-center">
        <div id="legend-subheader" style={{ fontSize: '1.25rem' }}>
          Heatmap
        </div>
        <CloseButton
          title="Close heatmap legend"
          onClick={() => {
            setHeatmapEnabled(false);
          }}
        />
      </div>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <div>Gradient:</div>
        <select onChange={(e) => setGradient(e.target.value as HeatmapGradient)} value={selectedGradient}>
          <option value={HeatmapGradient.DEFAULT_GRADIENT}>Default</option>
          <option value={HeatmapGradient.TEMPERATURE_GRADIENT}>Temperature</option>
          <option value={HeatmapGradient.MONOCHROME_GRADIENT}>Monochrome</option>
          <option value={HeatmapGradient.VIRIDIS_GRADIENT}>Viridis</option>
        </select>
      </div>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <div>Mapping:</div>
        <select onChange={(e) => setValueMapping(e.target.value as HeatmapValueMapping)} value={selectedValueMapping}>
          <option value={HeatmapValueMapping.LINEAR}>Linear</option>
          <option value={HeatmapValueMapping.LOGARITHMIC}>Logarithmic</option>
        </select>
      </div>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <div className="d-flex align-items-center">
          Anchor:
          <HelpTooltip
            title="The value that maps to the top of the color range. A quantile like p99 keeps a few outliers from squeezing all other values into the bottom of the range; values above it share the top color."
            placement="top"
          />
        </div>
        <select
          aria-label="Heatmap anchor"
          onChange={(e) => setAnchor(Number(e.target.value) as HeatmapAnchor)}
          value={selectedAnchor}
        >
          {ANCHOR_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div id="legend-header" className="d-flex justify-content-between align-items-center">
        <div>
          <OverlayTrigger
            placement="top"
            trigger={['hover', 'focus']}
            overlay={<Tooltip>Share heatmap with other users? Green: Yes, Grey: No</Tooltip>}
          >
            <Button variant={heatmapShared ? 'success' : 'secondary'} onClick={toggleShared}>
              <ShareAndroidIcon verticalAlign="middle" size="small" fill="#777" />
            </Button>
          </OverlayTrigger>
        </div>
        <div>
          <input
            id="collapsible"
            className="heatmap-legend-toggle"
            type="checkbox"
            checked={showLegendValues}
            onChange={(e) => {
              setShowLegendValues(e.target.checked);
            }}
          />
          <label
            htmlFor="collapsible"
            className="collapse-toggle-label"
            data-toggle="collapse"
            aria-expanded="false"
            aria-controls="heatmapCollapseContainer"
          ></label>
        </div>
      </div>

      {showLegendValues && (
        <div id="heatmapCollapseContainer" className="collapse show">
          <div className="d-flex flex-row mt-2">
            <>
              <div id="heatmap-legend" ref={legendRef}>
                <canvas id="legend-canvas" height="100%" ref={canvasRef}></canvas>
              </div>
              <div id="heatmap-legend-label">
                {LEGEND_RATIOS.map((ratio, index) => (
                  <span key={`legend-label-${ratio}`} className="heatmap-label">
                    {legendLabels[index]}
                  </span>
                ))}
              </div>
            </>
          </div>
          <div className="d-flex align-items-center mt-2">
            <span
              className="heatmap-legend-no-value"
              style={{ backgroundColor: getNoValueColor(selectedGradient) }}
            ></span>
            Not computed
          </div>
        </div>
      )}
    </div>
  );
}
