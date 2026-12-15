import { ChevronDownIcon, ChevronRightIcon } from '@primer/octicons-react';

/** A group's title that folds and unfolds the group's body */
export default function GroupToggle({
  title,
  collapsed,
  bodyId,
  disabled = false,
  onToggle,
}: {
  title: string;
  collapsed: boolean;
  bodyId: string;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="settings-group-toggle"
      aria-expanded={!collapsed}
      aria-controls={bodyId}
      disabled={disabled}
      onClick={onToggle}
    >
      {collapsed ? <ChevronRightIcon size={16} /> : <ChevronDownIcon size={16} />}
      {title}
    </button>
  );
}
