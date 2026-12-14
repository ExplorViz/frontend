import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { useShallow } from 'zustand/react/shallow';

const DAY = 24 * 60 * 60 * 1000;

const PRESETS = [
  { key: 'all', label: 'All', days: null as number | null },
  { key: '30d', label: '30d', days: 30 },
  { key: '90d', label: '90d', days: 90 },
  { key: '1y', label: '1y', days: 365 },
];

const toISO = (epochMs: number) => new Date(epochMs).toISOString().slice(0, 10);
const fromISO = (str: string) => Date.parse(str);
const fromISOEnd = (str: string) => Date.parse(str) + DAY - 1; // stretch to end of day

export default function TimeRangeSelection() {
  const { availableTimeRange, selectedTimeRange, setSelectedTimeRange } = useSocialMetricsStore(
    useShallow((s) => ({
      availableTimeRange: s.availableTimeRange,
      selectedTimeRange: s.selectedTimeRange,
      setSelectedTimeRange: s.setSelectedTimeRange,
    }))
  );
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
    <div className="social-metrics-control-block">
      <div className="social-metrics-control-header">
        <span className="social-metrics-control-label">
          Time frame
          <HelpTooltip
            title="Restrict commit-based metrics to the selected time window. Does not apply to pull-request- and issue-based metrics by design."
            placement="top"
          />
        </span>
      </div>
      <div className="social-metrics-preset-group">
        {PRESETS.map((p) => (
          <Button
            key={p.key}
            size="sm"
            variant={isPresetActive(p.days) ? 'secondary' : 'outline-secondary'}
            onClick={() => setSelectedTimeRange(presetRange(p.days))}
          >
            {p.label}
          </Button>
        ))}
      </div>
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
          value={toISO(from)}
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
          value={toISO(to)}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      <span className="social-metrics-hint">
        Not applied to <code>reviewFriction</code> and <code>issueActivity</code>.
      </span>
    </div>
  );
}
