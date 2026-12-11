import { SearchIcon } from '@primer/octicons-react';
import WideCheckbox from 'explorviz-frontend/src/components/right-panel/settings/wide-checkbox';
import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import React, { useId } from 'react';
import { Spinner } from 'react-bootstrap';

// Building blocks of the telemetry searches (spans, metrics, logs), laid out with
// the shared panel classes of scss/app-shell/_panel_ui.scss

/** A field's name with its description behind an info icon. */
function FieldLabel({ label, help, htmlFor }: { label: string; help: string; htmlFor?: string }) {
  return (
    <div className="panel-label">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
      <HelpTooltip title={help} placement="top" />
    </div>
  );
}

/** A card of the search panel, headed by its title. */
export function SearchGroup({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const titleId = useId();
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
 * A field whose control fills the row below its label, or sits next to it when
 * `inline` is set.
 */
export function SearchField({
  label,
  help,
  inline = false,
  children,
}: {
  label: string;
  help: string;
  inline?: boolean;
  /** Receives the id to give the control, so that the label names it */
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  if (inline) {
    return (
      <div className="panel-row">
        <FieldLabel label={label} help={help} htmlFor={id} />
        <div className="panel-control">{children(id)}</div>
      </div>
    );
  }
  return (
    <div className="panel-row stacked">
      <FieldLabel label={label} help={help} htmlFor={id} />
      {children(id)}
    </div>
  );
}

/** An on/off option of the search. */
export function SearchOption({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="panel-row">
      <FieldLabel label={label} help={help} />
      <div className="panel-control">
        <WideCheckbox value={checked} label={label} onToggle={onChange} />
      </div>
    </div>
  );
}

/** Mutually exclusive choices, shown as a segmented control of radio buttons. */
export function SearchChoice<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name?: string;
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="panel-segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={(e) => {
              if (e.target.checked) onChange(option.value);
            }}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

/** The row that submits the search. */
export function SearchSubmit({ label, loading }: { label: string; loading: boolean }) {
  return (
    <div className="panel-row search-submit-row">
      <button type="submit" className="panel-action primary">
        {loading ? <Spinner animation="border" size="sm" /> : <SearchIcon size={14} />}
        {label}
      </button>
    </div>
  );
}

/** The found items, or a hint that there are none. */
export function SearchResults({
  loading,
  empty,
  emptyText,
  children,
}: {
  loading: boolean;
  empty: boolean;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <SearchGroup
      title="Results"
      actions={loading && <Spinner className="search-results-spinner" animation="border" size="sm" />}
    >
      {empty ? (
        <div className="panel-row">
          <span className="panel-hint">{emptyText}</span>
        </div>
      ) : (
        <div className="search-results">{children}</div>
      )}
    </SearchGroup>
  );
}
