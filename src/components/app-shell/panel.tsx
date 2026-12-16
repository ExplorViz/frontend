import { ReactNode } from 'react';

import PanelResizeHandle from 'explorviz-frontend/src/components/app-shell/panel-resize-handle';
import { panelElementId, PanelSide, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { closeOnEscape } from 'explorviz-frontend/src/utils/close-on-escape';

interface PanelProps {
  side: PanelSide;
  open: boolean;
  children: ReactNode;
}

/**
 * The left or the right panel, docked beside the canvas below the navbar and opened
 * with the panel buttons in the navbar. Its content stays mounted while it is closed.
 * Escape inside it closes it, see {@link closeOnEscape}. It is focusable without being
 * in the tab order, so a click on its plain text or background also focuses it.
 */
export default function Panel({ side, open, children }: PanelProps) {
  const setOpen = usePanelsStore((state) => state.setOpen);

  return (
    <div
      className={open ? `panel ${side}` : 'd-none'}
      id={panelElementId(side)}
      tabIndex={-1}
      onKeyDown={closeOnEscape(() => setOpen(side, false))}
    >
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
