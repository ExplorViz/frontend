import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip.tsx';
import { Placement } from 'react-bootstrap/types';

/** A setting's name with its description behind an info icon. */
export default function SettingLabel({
  name,
  description,
  htmlFor,
  tooltipPlacement,
}: {
  name: string;
  description?: string;
  htmlFor?: string;
  /** Where the description shows, beside the icon by default */
  tooltipPlacement?: Placement;
}) {
  return (
    <div className="eviz-label">
      {htmlFor ? <label htmlFor={htmlFor}>{name}</label> : <span>{name}</span>}
      {description && <HelpTooltip title={description} placement={tooltipPlacement} />}
    </div>
  );
}
