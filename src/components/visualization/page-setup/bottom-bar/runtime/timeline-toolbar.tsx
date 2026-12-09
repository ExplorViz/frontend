import {
  BUCKET_SIZE_PRESETS,
  DEFAULT_BUCKET_SIZE_MS,
  parseBucketSize,
} from 'explorviz-frontend/src/utils/timeline/timeline-bucket-size';
import { TimelineMetric, TimelineMetricId } from 'explorviz-frontend/src/utils/timeline/timeline-metrics';
import { PauseIcon, PlayIcon } from '@primer/octicons-react';
import { ReactNode, useId, useState } from 'react';
import { Button } from 'react-bootstrap';

const CUSTOM_BUCKET_SIZE = 'custom';

const TIMELINE_INTERACTION_HINT =
  'Click: select · Drag: pan · Scroll: zoom · Shift+drag: select a time range · Right-click: star · Double-click: latest';

interface TimelineToolbarProps {
  metrics: readonly TimelineMetric[];
  selectedMetricId: TimelineMetricId;
  onSelectMetric(metricId: TimelineMetricId): void;
  /** Metric that is drawn in a panel of its own below the selected one, to compare the two over time. */
  comparedMetricId: TimelineMetricId | null;
  onSelectComparedMetric(metricId: TimelineMetricId | null): void;
  minValue: string;
  maxValue: string;
  onMinValueChange(value: string): void;
  onMaxValueChange(value: string): void;
  /** In milliseconds. */
  bucketSize: number;
  onApplyBucketSize(bucketSize: number): void;
  /** Whether time ranges without Timestamps are drawn at a short fixed width instead of to scale. */
  collapsesGaps: boolean;
  onCollapsesGapsChange(collapsesGaps: boolean): void;
  /** Whether the visualization stays as it is instead of showing each new Timestamp. */
  isPaused: boolean;
  onPausedChange(isPaused: boolean): void;
  isFollowingLatest: boolean;
  onShowLatest(): void;
  onShowAll(): void;
  onOpenTracePlayer(): void;
  /** Further controls, placed before the buttons for the view. */
  children?: ReactNode;
}

/** The controls of the runtime chart, in one row above it. */
export default function TimelineToolbar({
  metrics,
  selectedMetricId,
  onSelectMetric,
  comparedMetricId,
  onSelectComparedMetric,
  minValue,
  maxValue,
  onMinValueChange,
  onMaxValueChange,
  bucketSize,
  onApplyBucketSize,
  collapsesGaps,
  onCollapsesGapsChange,
  isPaused,
  onPausedChange,
  isFollowingLatest,
  onShowLatest,
  onShowAll,
  onOpenTracePlayer,
  children,
}: TimelineToolbarProps) {
  const id = useId();
  const isPreset = BUCKET_SIZE_PRESETS.some((preset) => preset.milliseconds === bucketSize);
  const [isCustomBucketSize, setIsCustomBucketSize] = useState(!isPreset);
  const [customBucketSize, setCustomBucketSize] = useState(String(bucketSize));

  const selectBucketSize = (value: string) => {
    if (value === CUSTOM_BUCKET_SIZE) {
      setCustomBucketSize(String(bucketSize));
      setIsCustomBucketSize(true);
      return;
    }
    setIsCustomBucketSize(false);
    onApplyBucketSize(Number(value));
  };

  const applyCustomBucketSize = () => {
    const newBucketSize = parseBucketSize(customBucketSize);
    setCustomBucketSize(String(newBucketSize));
    onApplyBucketSize(newBucketSize);
  };

  return (
    <div className="runtime-timeline-toolbar">
      <div className="runtime-timeline-control">
        <label htmlFor={`${id}-metric`}>Metric</label>
        <select
          id={`${id}-metric`}
          className="form-select form-select-sm"
          title="Telemetry metrics are enabled in the settings (Metrics)"
          value={selectedMetricId}
          onChange={(event) => onSelectMetric(event.target.value as TimelineMetricId)}
        >
          {metrics.map((metric) => (
            <option key={metric.id} value={metric.id}>
              {metric.label}
            </option>
          ))}
        </select>
      </div>

      <div className="runtime-timeline-control">
        <label htmlFor={`${id}-compared-metric`}>Compare with</label>
        <select
          id={`${id}-compared-metric`}
          className="form-select form-select-sm"
          title="Draws a second metric below, over the same time"
          value={comparedMetricId ?? ''}
          onChange={(event) => onSelectComparedMetric((event.target.value || null) as TimelineMetricId | null)}
        >
          <option value="">None</option>
          {metrics
            .filter((metric) => metric.id !== selectedMetricId)
            .map((metric) => (
              <option key={metric.id} value={metric.id}>
                {metric.label}
              </option>
            ))}
        </select>
      </div>

      <div className="runtime-timeline-control">
        <label htmlFor={`${id}-min`}>Show values</label>
        <div className="runtime-timeline-value-filter">
          <input
            id={`${id}-min`}
            className="form-control form-control-sm"
            inputMode="decimal"
            placeholder="Min"
            aria-label="Smallest value of the metric to show"
            title="Hides Timestamps with a smaller value of the metric"
            value={minValue}
            onChange={(event) => onMinValueChange(event.target.value)}
          />
          <span aria-hidden="true">–</span>
          <input
            className="form-control form-control-sm"
            inputMode="decimal"
            placeholder="Max"
            aria-label="Largest value of the metric to show"
            title="Hides Timestamps with a larger value of the metric"
            value={maxValue}
            onChange={(event) => onMaxValueChange(event.target.value)}
          />
        </div>
      </div>

      <div className="runtime-timeline-control">
        <label htmlFor={`${id}-bucket-size`}>Bucket size</label>
        <div className="runtime-timeline-bucket-size">
          <select
            id={`${id}-bucket-size`}
            className="form-select form-select-sm"
            title="Length of the Time Window of a Timestamp. Changing it reloads the Timestamps."
            value={isCustomBucketSize || !isPreset ? CUSTOM_BUCKET_SIZE : String(bucketSize)}
            onChange={(event) => selectBucketSize(event.target.value)}
          >
            {BUCKET_SIZE_PRESETS.map((preset) => (
              <option key={preset.milliseconds} value={preset.milliseconds}>
                {preset.label}
              </option>
            ))}
            <option value={CUSTOM_BUCKET_SIZE}>Custom…</option>
          </select>
          {(isCustomBucketSize || !isPreset) && (
            <>
              <input
                id="bucketSize"
                className="form-control form-control-sm"
                inputMode="numeric"
                aria-label="Bucket size in milliseconds"
                placeholder={String(DEFAULT_BUCKET_SIZE_MS)}
                value={customBucketSize}
                onChange={(event) => setCustomBucketSize(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    applyCustomBucketSize();
                  }
                }}
              />
              <span>ms</span>
              <Button variant="primary" size="sm" onClick={applyCustomBucketSize}>
                Apply
              </Button>
            </>
          )}
        </div>
      </div>

      <div
        className="runtime-timeline-switch form-check form-switch"
        title="Draws time periods without Timestamps at a short fixed width, so that the time axis is no longer to scale"
      >
        <input
          id={`${id}-collapse-gaps`}
          type="checkbox"
          role="switch"
          className="form-check-input"
          checked={collapsesGaps}
          onChange={(event) => onCollapsesGapsChange(event.target.checked)}
        />
        <label htmlFor={`${id}-collapse-gaps`} className="form-check-label">
          Collapse gaps
        </label>
      </div>

      <div className="runtime-timeline-toolbar-buttons">
        {children}
        <Button
          variant={isPaused ? 'primary' : 'outline-secondary'}
          size="sm"
          className="runtime-timeline-pause-button"
          onClick={() => onPausedChange(!isPaused)}
          title={
            isPaused
              ? 'Resume: show the newest Timestamp and each new one'
              : 'Pause: keep showing the current Timestamp'
          }
        >
          {isPaused ? <PlayIcon size="small" /> : <PauseIcon size="small" />} {isPaused ? 'Resume' : 'Pause'}
        </Button>
        <Button
          variant={isFollowingLatest ? 'secondary' : 'outline-secondary'}
          size="sm"
          aria-pressed={isFollowingLatest}
          onClick={onShowLatest}
          title="Show the newest Timestamps and follow new ones"
        >
          Latest
        </Button>
        <Button variant="outline-secondary" size="sm" onClick={onShowAll} title="Show all loaded Timestamps">
          All
        </Button>
        <Button
          variant="outline-secondary"
          size="sm"
          onClick={onOpenTracePlayer}
          title="Open the Trace Player with the traces of the selected Timestamp or time range"
        >
          Trace Player
        </Button>
      </div>

      <div className="runtime-timeline-hint" title={TIMELINE_INTERACTION_HINT}>
        {TIMELINE_INTERACTION_HINT}
      </div>
    </div>
  );
}
