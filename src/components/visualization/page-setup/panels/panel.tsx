import { ReactNode } from 'react';

import PanelResizeHandle from 'explorviz-frontend/src/components/visualization/page-setup/panels/panel-resize-handle';
import { panelElementId, PanelSide } from 'explorviz-frontend/src/stores/ui/panels-store';

interface PanelProps {
  side: PanelSide;
  open: boolean;
  children: ReactNode;
}

/**
 * The left or the right panel, docked beside the canvas below the navbar and opened
 * with the panel buttons in the navbar. Its content stays mounted while it is closed.
 */
export default function Panel({ side, open, children }: PanelProps) {
  return (
    <div className={open ? `panel ${side}` : 'd-none'} id={panelElementId(side)}>
      <div className="panel-layout d-flex flex-row w-100" style={{ zIndex: 90 }}>
        <div className="panel-card-container">
          <div className="panel-content">
            {children}
            <PanelResizeHandle side={side} />
          </div>
        </div>
      </div>
    </div>
  );
}
