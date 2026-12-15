import ActivityChart from 'explorviz-frontend/src/components/bottom-bar/social-metrics/activity-chart';
import IgnoredSelectionBadge from 'explorviz-frontend/src/components/bottom-bar/social-metrics/ignored-selection-badge';
import useHeatmapSocialMetric from 'explorviz-frontend/src/components/bottom-bar/social-metrics/use-heatmap-social-metric';
import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import { formatTimeRange, TimeRange } from 'explorviz-frontend/src/utils/landscape/social-metrics';
import { useMemo, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { useShallow } from 'zustand/react/shallow';

const DAY = 24 * 60 * 60 * 1000;

const PRESETS = [
  { key: 'all', label: 'All', title: 'All of the history up to the commit', days: null as number | null },
  { key: '30d', label: '30 days', title: 'The 30 days before the commit', days: 30 },
  { key: '90d', label: '90 days', title: 'The 90 days before the commit', days: 90 },
  { key: '1y', label: '1 year', title: 'The year before the commit', days: 365 },
];

const toISO = (epochMs: number) => new Date(epochMs).toISOString().slice(0, 10);
const fromISO = (str: string) => Date.parse(str);
const fromISOEnd = (str: string) => Date.parse(str) + DAY - 1; // stretch to end of day

export default function TimeRangeSelection() {
  const {
    availableTimeRange,
    selectedTimeRange,
    setSelectedTimeRange,
    commitActivity,
    contributorCount,
    selectedContributorIds,
  } = useSocialMetricsStore(
    useShallow((s) => ({
      availableTimeRange: s.availableTimeRange,
      selectedTimeRange: s.selectedTimeRange,
      setSelectedTimeRange: s.setSelectedTimeRange,
      commitActivity: s.commitActivity,
      contributorCount: s.contributors.length,
      selectedContributorIds: s.selectedContributorIds,
    }))
  );
  // The range being dragged on the activity chart, shown before it is selected on release
  const [previewRange, setPreviewRange] = useState<TimeRange | null>(null);
  const heatmapMetric = useHeatmapSocialMetric();
  const isIgnored = heatmapMetric !== null && !heatmapMetric.info.usesTimeFrame;

  // The chart shows the commits of the selected contributors
  const commitTimes = useMemo(() => {
    const allSelected = selectedContributorIds.size === contributorCount;
    return commitActivity
      .filter((c) => allSelected || (c.contributorId !== null && selectedContributorIds.has(c.contributorId)))
      .map((c) => c.time);
  }, [commitActivity, contributorCount, selectedContributorIds]);

  if (!availableTimeRange) return null;

  const presetRange = (days: number | null) => {
    if (days === null) return null;
    const to = availableTimeRange.to;
    return { from: Math.max(availableTimeRange.from, to - days * DAY), to };
  };

  const isPresetActive = (days: number | null) => {
    const range = presetRange(days);
    if (range === null || selectedTimeRange === null) return range === selectedTimeRange;
    return range.from === selectedTimeRange.from && range.to === selectedTimeRange.to;
  };

  const from = selectedTimeRange?.from ?? availableTimeRange.from;
  const to = selectedTimeRange?.to ?? availableTimeRange.to;
  const shownFrom = previewRange?.from ?? from;
  const shownTo = previewRange?.to ?? to;
  const days = Math.max(1, Math.round((shownTo - shownFrom) / DAY));

  // A cleared date input reports an empty value, which keeps the current range. The other bound
  // is moved along so that the range never ends before it starts.
  const setFrom = (value: string) => {
    const newFrom = fromISO(value);
    if (Number.isNaN(newFrom)) return;
    setSelectedTimeRange({ from: newFrom, to: Math.max(to, newFrom + DAY - 1) });
  };
  const setTo = (value: string) => {
    const newTo = fromISOEnd(value);
    if (Number.isNaN(newTo)) return;
    setSelectedTimeRange({ from: Math.min(from, newTo - DAY + 1), to: newTo });
  };

  return (
    <div className={`social-metrics-control-block${isIgnored ? ' is-ignored' : ''}`}>
      <div className="social-metrics-control-header">
        <span className="social-metrics-control-label">
          Time frame
          <HelpTooltip
            title="Restrict commit-based metrics to the commits in this time frame. It ends at the selected commit at the latest."
            placement="top"
          />
        </span>
        {isIgnored && <IgnoredSelectionBadge metric={heatmapMetric.info} />}
      </div>
      <div className="social-metrics-preset-group">
        {PRESETS.map((p) => (
          <Button
            key={p.key}
            size="sm"
            variant={isPresetActive(p.days) ? 'secondary' : 'outline-secondary'}
            title={p.title}
            onClick={() => setSelectedTimeRange(presetRange(p.days))}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <ActivityChart
        availableRange={availableTimeRange}
        selectedRange={selectedTimeRange}
        commitTimes={commitTimes}
        onSelect={setSelectedTimeRange}
        onPreview={setPreviewRange}
      />
      <span className="social-metrics-hint" aria-live="polite">
        {formatTimeRange({ from: shownFrom, to: shownTo })} ({days} {days === 1 ? 'day' : 'days'})
      </span>
      <div className="social-metrics-custom-range">
        <Form.Label htmlFor="social-metrics-from" className="social-metrics-control-sublabel">
          From
        </Form.Label>
        <Form.Control
          id="social-metrics-from"
          type="date"
          size="sm"
          min={toISO(availableTimeRange.from)}
          max={toISO(availableTimeRange.to)}
          value={toISO(shownFrom)}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Form.Label htmlFor="social-metrics-to" className="social-metrics-control-sublabel">
          To
        </Form.Label>
        <Form.Control
          id="social-metrics-to"
          type="date"
          size="sm"
          min={toISO(availableTimeRange.from)}
          max={toISO(availableTimeRange.to)}
          value={toISO(shownTo)}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
    </div>
  );
}
