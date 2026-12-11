import { ReactNode } from 'react';

import WideCheckbox from 'explorviz-frontend/src/components/right-panel/settings/wide-checkbox';
import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';

/** A card of the filter panel, headed by its title and optional header actions. */
export function FilterGroup({
  id,
  title,
  actions,
  children,
}: {
  id: string;
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const titleId = `filter-group-${id}-title`;
  return (
    <section className="panel-group" aria-labelledby={titleId}>
      <header className="panel-group-header">
        <h6 className="panel-group-title" id={titleId}>
          {title}
        </h6>
        {actions}
      </header>
      <div className="panel-group-body">{children}</div>
    </section>
  );
}

/**
 * A label with its description behind an info icon, like SettingLabel, but
 * with the tooltip opening to the right, away from the window edge.
 */
export function FilterLabel({
  name,
  description,
  htmlFor,
  prefix,
  suffix,
}: {
  name: ReactNode;
  description?: string;
  htmlFor?: string;
  /** Shown before the name, e.g. a color swatch */
  prefix?: ReactNode;
  /** Shown after the name, e.g. a count */
  suffix?: ReactNode;
}) {
  return (
    <div className="panel-label filter-label">
      {prefix}
      {htmlFor ? <label htmlFor={htmlFor}>{name}</label> : <span>{name}</span>}
      {suffix}
      {description && <HelpTooltip title={description} placement="right" />}
    </div>
  );
}

/** A row with a label and a switch. Disabled rows keep their description readable. */
export function FilterSwitchRow({
  name,
  description,
  checked,
  onToggle,
  disabled = false,
  prefix,
  suffix,
  ariaLabel,
}: {
  name: ReactNode;
  description?: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  disabled?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  /** Accessible name of the switch, the name by default if it is a string */
  ariaLabel?: string;
}) {
  return (
    <fieldset className="filter-fieldset" disabled={disabled}>
      <div className="panel-row">
        <FilterLabel name={name} description={description} prefix={prefix} suffix={suffix} />
        <div className="panel-control">
          <WideCheckbox
            value={checked}
            label={ariaLabel ?? (typeof name === 'string' ? name : undefined)}
            onToggle={() => onToggle(!checked)}
          />
        </div>
      </div>
    </fieldset>
  );
}

/** A muted note in place of a group's rows. */
export function FilterHintRow({ children }: { children: ReactNode }) {
  return (
    <div className="panel-row">
      <span className="panel-hint">{children}</span>
    </div>
  );
}
