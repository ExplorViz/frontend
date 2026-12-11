import React, { useEffect, useImperativeHandle, useState } from 'react';

import DualRangeSlider from 'explorviz-frontend/src/components/ui/dual-range-slider';
import { formatWithUpToTwoDecimals } from 'explorviz-frontend/src/utils/city-rendering/building-metrics-utils';
import { MetricRange, UNBOUNDED_METRIC_RANGE } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { FRACTIONAL_CODE_METRICS, sortBuildingMetricNames } from 'explorviz-frontend/src/settings/settings-schemas';
import * as THREE from 'three';

type MetricBounds = { min: number; max: number };

interface BuildingMetricFilteringProps {
  metricBounds: Record<string, MetricBounds>;
  selectedMetricRanges: Record<string, MetricRange>;
  /** Applies a range to the city. Expensive: may rebuild and re-render the landscape. */
  updateMetricRange: (metric: string, range: MetricRange) => void;
  /** Shows a range in the controls and building count while dragging, without applying it to the city. */
  previewMetricRange: (metric: string, range: MetricRange) => void;
  remainingEntityCountAfterFiltering: number;
  initialEntityCount: number;
}

export type BuildingMetricFilteringHandle = {
  setFunctionCountValue: (value: number) => void;
  reset: () => void;
};

const isNormalizedMetricBounds = (bounds: MetricBounds) => bounds.min === 0 && bounds.max <= 1;

const getMetricStep = (metricName: string, bounds: MetricBounds) =>
  isNormalizedMetricBounds(bounds) || FRACTIONAL_CODE_METRICS.has(metricName) ? 0.01 : 1;

/** Clamps a dialed or typed value into the bounds and snaps it to the metric's step. */
const snapMetricValue = (value: number, bounds: MetricBounds, step: number) => {
  const clamped = THREE.MathUtils.clamp(value, bounds.min, bounds.max);
  // Rounding via toFixed avoids float noise such as 0.29000000000000004 from step snapping.
  const snapped = step < 1 ? Number(clamped.toFixed(2)) : Math.round(clamped);
  // Rounding up must not exceed the largest value, as this would exclude its building.
  return Math.min(bounds.max, snapped);
};

/**
 * Turns two dialed values into a stored range. An upper bound at the largest
 * value in the landscape is stored as unbounded, so the filter does not start
 * excluding buildings once a later landscape contains larger values.
 */
const toMetricRange = (lower: number, upper: number, bounds: MetricBounds, step: number): MetricRange => {
  const [min, max] = [snapMetricValue(lower, bounds, step), snapMetricValue(upper, bounds, step)].sort((a, b) => a - b);
  return { min, max: max >= bounds.max ? Number.POSITIVE_INFINITY : max };
};

/** A bound as typed into its field: no grouping, at most two decimals. */
const formatBound = (value: number) => String(Number(value.toFixed(2)));

const BuildingMetricFiltering = function BuildingMetricFiltering({
  ref,
  metricBounds,
  selectedMetricRanges,
  updateMetricRange,
  previewMetricRange,
  remainingEntityCountAfterFiltering,
  initialEntityCount,
}: BuildingMetricFilteringProps & {
  ref?: React.RefObject<BuildingMetricFilteringHandle | null>;
}) {
  useImperativeHandle(ref, () => ({
    setFunctionCountValue: (value: number) => {
      const range = selectedMetricRanges.functionCount ?? UNBOUNDED_METRIC_RANGE;
      updateMetricRange('functionCount', { ...range, min: value });
    },
    reset: () => {
      Object.entries(metricBounds).forEach(([metricName, bounds]) => {
        updateMetricRange(metricName, { min: bounds.min, max: Number.POSITIVE_INFINITY });
      });
    },
  }));

  const metricNames = sortBuildingMetricNames(Object.keys(metricBounds));
  // All fields as wide as the longest value of any metric, so they form even columns
  const valueLength = Math.max(
    ...Object.values(metricBounds).flatMap((bounds) => [formatBound(bounds.min).length, formatBound(bounds.max).length])
  );

  return (
    <>
      <div className="panel-row">
        <div className="panel-label">
          <span>Shown buildings</span>
        </div>
        <span className="building-metric-filter-count">
          {remainingEntityCountAfterFiltering} / {initialEntityCount}
        </span>
      </div>
      {metricNames.length === 0 && (
        <div className="panel-row">
          <span className="panel-hint">No metrics to filter by.</span>
        </div>
      )}
      {metricNames.length > 0 && (
        // One line per metric, its columns aligned across the metrics
        <div className="building-metric-filter-list">
          {metricNames.map((metricName) => {
            const bounds = metricBounds[metricName];
            const step = getMetricStep(metricName, bounds);
            const range = selectedMetricRanges[metricName] ?? UNBOUNDED_METRIC_RANGE;
            const lower = THREE.MathUtils.clamp(range.min, bounds.min, bounds.max);
            const upper = THREE.MathUtils.clamp(range.max, bounds.min, bounds.max);

            return (
              <div key={metricName} className="building-metric-filter-row">
                <span className="building-metric-filter-label">{metricName}</span>
                <MetricBoundInput
                  ariaLabel={`${metricName} minimum`}
                  value={lower}
                  bounds={bounds}
                  step={step}
                  length={valueLength}
                  onCommit={(value) => updateMetricRange(metricName, toMetricRange(value, upper, bounds, step))}
                />
                <div className="building-metric-filter-slider">
                  <DualRangeSlider
                    min={bounds.min}
                    max={bounds.max}
                    step={step}
                    value={[lower, upper]}
                    // A slider without any span would divide by zero when placing its thumbs.
                    disabled={bounds.max <= bounds.min}
                    onChange={([newLower, newUpper]) =>
                      previewMetricRange(metricName, toMetricRange(newLower, newUpper, bounds, step))
                    }
                    onChangeEnd={([newLower, newUpper]) =>
                      updateMetricRange(metricName, toMetricRange(newLower, newUpper, bounds, step))
                    }
                    getTooltipText={formatWithUpToTwoDecimals}
                  />
                </div>
                <MetricBoundInput
                  ariaLabel={`${metricName} maximum`}
                  value={upper}
                  bounds={bounds}
                  step={step}
                  length={valueLength}
                  onCommit={(value) => updateMetricRange(metricName, toMetricRange(lower, value, bounds, step))}
                />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

interface MetricBoundInputProps {
  ariaLabel: string;
  value: number;
  bounds: MetricBounds;
  step: number;
  /** Characters of the longest value, sets the field's width. */
  length: number;
  onCommit: (value: number) => void;
}

/**
 * Number field for one end of a metric range. Keeps the typed text as a draft
 * and only applies it on blur or Enter, so intermediate input such as an empty
 * field does not refilter the whole city on every keystroke.
 */
function MetricBoundInput({ ariaLabel, value, bounds, step, length, onCommit }: MetricBoundInputProps) {
  const [draft, setDraft] = useState(() => formatBound(value));

  useEffect(() => setDraft(formatBound(value)), [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(formatBound(value));
      return;
    }
    onCommit(parsed);
    // The committed value may be clamped, snapped or swapped with the other bound.
    setDraft(formatBound(value));
  };

  return (
    <input
      className="panel-number building-metric-filter-value"
      type="number"
      min={bounds.min}
      max={bounds.max}
      step={step}
      style={{ ['--length' as string]: length }}
      value={draft}
      aria-label={ariaLabel}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          commit();
        }
      }}
    />
  );
}

export default BuildingMetricFiltering;
