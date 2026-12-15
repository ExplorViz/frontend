import { binActivity, formatTimeRange, TimeRange } from 'explorviz-frontend/src/utils/landscape/social-metrics';
import { useMemo, useRef, useState, type PointerEvent } from 'react';

const BIN_COUNT = 60;
const DAY = 24 * 60 * 60 * 1000;
/** Pointer movements below this share of the width are clicks, not drags. */
const MIN_DRAG_FRACTION = 0.01;

interface ActivityChartProps {
  availableRange: TimeRange;
  selectedRange: TimeRange | null;
  /** When the commits shown were made. */
  commitTimes: readonly number[];
  /** Called with the dragged range, whole days, or null on double click for all of the history. */
  onSelect: (range: TimeRange | null) => void;
  /** Called with the range while it is dragged, whole days, and with null once the drag ends. */
  onPreview?: (range: TimeRange | null) => void;
}

/** Commits over time as bars, on which a time frame can be dragged. */
export default function ActivityChart({
  availableRange,
  selectedRange,
  commitTimes,
  onSelect,
  onPreview,
}: ActivityChartProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null);

  const bins = useMemo(() => binActivity(commitTimes, availableRange, BIN_COUNT), [commitTimes, availableRange]);
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const span = Math.max(availableRange.to - availableRange.from, 1);

  const fractionAt = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };
  const timeAt = (fraction: number) => availableRange.from + fraction * span;
  // Whole days, as the date fields show them
  const dayRangeOf = ({ start, end }: { start: number; end: number }): TimeRange => {
    const from = timeAt(Math.min(start, end));
    const to = timeAt(Math.max(start, end));
    return { from: Math.floor(from / DAY) * DAY, to: Math.floor(to / DAY) * DAY + DAY - 1 };
  };
  const endDrag = () => {
    setDrag(null);
    onPreview?.(null);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const f = fractionAt(e.clientX);
    setDrag({ start: f, end: f });
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const next = { ...drag, end: fractionAt(e.clientX) };
    setDrag(next);
    if (Math.abs(next.end - next.start) >= MIN_DRAG_FRACTION) {
      onPreview?.(dayRangeOf(next));
    }
  };
  const onPointerUp = () => {
    if (!drag) return;
    endDrag();
    if (Math.abs(drag.end - drag.start) < MIN_DRAG_FRACTION) return;
    onSelect(dayRangeOf(drag));
  };

  // The range highlighted: the one being dragged, else the selected one
  const highlight = drag
    ? { from: Math.min(drag.start, drag.end), to: Math.max(drag.start, drag.end) }
    : selectedRange && {
        from: (selectedRange.from - availableRange.from) / span,
        to: (selectedRange.to - availableRange.from) / span,
      };
  const isHighlighted = (binIndex: number) =>
    !highlight || ((binIndex + 1) / BIN_COUNT > highlight.from && binIndex / BIN_COUNT < highlight.to);

  return (
    <svg
      ref={svgRef}
      className="social-metrics-activity-chart"
      viewBox={`0 0 ${BIN_COUNT} 1`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Commits over time, ${formatTimeRange(availableRange)}. Drag to select a time frame, double-click to select all.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={endDrag}
      onDoubleClick={() => onSelect(null)}
    >
      <title>Drag to select a time frame, double-click to select all</title>
      {highlight && (
        <rect
          className="social-metrics-activity-selection"
          x={Math.max(0, highlight.from) * BIN_COUNT}
          width={Math.max(0, Math.min(1, highlight.to) - Math.max(0, highlight.from)) * BIN_COUNT}
          y={0}
          height={1}
        />
      )}
      {bins.map((bin, i) =>
        bin.count > 0 ? (
          <rect
            key={bin.from}
            className={isHighlighted(i) ? 'social-metrics-activity-bar' : 'social-metrics-activity-bar is-outside'}
            x={i + 0.1}
            width={0.8}
            y={1 - bin.count / maxCount}
            height={bin.count / maxCount}
          />
        ) : null
      )}
    </svg>
  );
}
