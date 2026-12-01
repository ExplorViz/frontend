import Dropdown from 'react-bootstrap/Dropdown';

export type StarredPointListItem = {
  key: string;
  label: string;
  /** Secondary line, e.g. the repository and branch. */
  detail?: string;
  note: string;
  /** Set when the point cannot be shown, e.g. because it is not loaded; explains why. */
  unavailableReason?: string;
};

interface StarredPointsDropdownProps {
  /** Names the starred points in the toggle and empty message, e.g. "commits". */
  pointName: string;
  items: StarredPointListItem[];
  showStarredOnly: boolean;
  onShowStarredOnlyChange(showStarredOnly: boolean): void;
  onSelect(key: string): void;
  onUnstar(key: string): void;
}

/** Lists the starred points of a chart, jumps to them and filters the chart to them. */
export default function StarredPointsDropdown({
  pointName,
  items,
  showStarredOnly,
  onShowStarredOnlyChange,
  onSelect,
  onUnstar,
}: StarredPointsDropdownProps) {
  const filterId = `starred-only-${pointName.replace(/\W+/g, '-')}`;

  return (
    <Dropdown className="starred-points-dropdown" autoClose="outside">
      <Dropdown.Toggle
        size="sm"
        variant={showStarredOnly ? 'success' : 'outline-secondary'}
        title={`Starred ${pointName}. Right-click a point in the chart to star it.`}
      >
        <span aria-hidden="true">★</span> Starred ({items.length})
      </Dropdown.Toggle>
      <Dropdown.Menu className="starred-points-dropdown-menu">
        <div className="starred-points-dropdown-filter form-check">
          <input
            id={filterId}
            type="checkbox"
            className="form-check-input"
            checked={showStarredOnly}
            onChange={(event) => onShowStarredOnlyChange(event.target.checked)}
          />
          <label htmlFor={filterId} className="form-check-label">
            Show only starred {pointName}
          </label>
        </div>
        <Dropdown.Divider />
        {items.length === 0 ? (
          <div className="starred-points-dropdown-empty">
            No starred {pointName} yet. Right-click a point in the chart to star it.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.key} className="starred-points-dropdown-row">
              <Dropdown.Item
                as="button"
                className="starred-points-dropdown-item"
                disabled={item.unavailableReason !== undefined}
                title={item.unavailableReason ?? 'Select and show'}
                onClick={() => onSelect(item.key)}
              >
                <span className="starred-points-dropdown-label">{item.label}</span>
                {item.detail && <span className="starred-points-dropdown-detail">{item.detail}</span>}
                {item.note && <span className="starred-points-dropdown-note">{item.note}</span>}
                {item.unavailableReason && (
                  <span className="starred-points-dropdown-detail">{item.unavailableReason}</span>
                )}
              </Dropdown.Item>
              <button
                type="button"
                className="btn btn-link btn-sm starred-points-dropdown-unstar"
                title="Unstar"
                aria-label={`Unstar ${item.label}`}
                onClick={() => onUnstar(item.key)}
              >
                ×
              </button>
            </div>
          ))
        )}
      </Dropdown.Menu>
    </Dropdown>
  );
}
