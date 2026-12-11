import { ChevronRightIcon } from '@primer/octicons-react';
import ResetButton from 'explorviz-frontend/src/components/right-panel/settings/reset-button';
import { ReactNode, useState } from 'react';

interface OverrideListProps {
  values: readonly string[];
  formatValueLabel?(value: string): string | undefined;
  /** The color shown next to a value's name, none if no color is chosen. */
  colorOf(value: string): string | undefined;
  /** The controls of a value, shown when it is expanded. */
  renderItem(value: string): ReactNode;
}

/** Expandable rows, one per model type or language, each holding its appearance overrides. */
export default function OverrideList({ values, formatValueLabel, colorOf, renderItem }: OverrideListProps) {
  // Like an accordion, at most one value is expanded at a time
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <ul className="entity-config-list">
      {values.map((value) => {
        const open = expanded === value;
        const color = colorOf(value);
        const bodyId = `entity-config-item-${value}`;
        return (
          <li key={value} className={`entity-config-item${open ? ' open' : ''}`}>
            <button
              type="button"
              className="entity-config-item-toggle"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => setExpanded(open ? null : value)}
            >
              <ChevronRightIcon size={16} className="entity-config-item-chevron" />
              <span
                className={`entity-config-swatch${color ? '' : ' crossed'}`}
                style={{ backgroundColor: color }}
                aria-hidden
              />
              <span className="entity-config-item-name">{formatValueLabel?.(value) ?? value}</span>
            </button>
            {open && (
              <div id={bodyId} className="entity-config-item-body">
                {renderItem(value)}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface GeometryPickerProps<T extends string> {
  /** Distinguishes the ids of the options of different values. */
  value: string;
  options: readonly T[];
  selected: string | undefined;
  modified: boolean;
  onChange(geometry: NoInfer<T>): void;
  onReset(): void;
}

/** Segmented control choosing the geometry of a value. */
export function GeometryPicker<T extends string>({
  value,
  options,
  selected,
  modified,
  onChange,
  onReset,
}: GeometryPickerProps<T>) {
  const labelId = `geometry-${value}-label`;
  return (
    <div className="panel-row stacked">
      <div className="panel-row-head">
        <div className="panel-label">
          <span id={labelId}>Geometry</span>
        </div>
        <div className="panel-control">{modified && <ResetButton onClick={onReset} label="Reset geometry" />}</div>
      </div>
      <div className="panel-segmented grow" role="radiogroup" aria-labelledby={labelId}>
        {options.map((geometry) => (
          <button
            key={geometry}
            id={`${value}-${geometry}`}
            type="button"
            role="radio"
            aria-checked={selected === geometry}
            className={selected === geometry ? 'active' : undefined}
            onClick={() => onChange(geometry)}
          >
            {geometry}
          </button>
        ))}
      </div>
    </div>
  );
}
