import { useLayoutEffect, useRef, useState } from 'react';

import ResizeHandle from 'explorviz-frontend/src/components/visualization/page-setup/resize-handle';
import { panelElementId, PanelSide } from 'explorviz-frontend/src/stores/ui/panels-store';
import * as THREE from 'three';

const MIN_WIDTH_IN_PERCENT = 20;
const MAX_WIDTH_IN_PERCENT = 50;
const DEFAULT_WIDTH_IN_PERCENT = 100 / 3;

// Keys from when the panels were sidebars, so widths saved back then still apply
const LEGACY_STORAGE_KEYS: Record<PanelSide, string> = {
  left: 'toolselectionWithInPercent',
  right: 'settingsSidebarWithInPercent',
};

function clampWidthInPercent(widthInPercent: number) {
  return THREE.MathUtils.clamp(widthInPercent, MIN_WIDTH_IN_PERCENT, MAX_WIDTH_IN_PERCENT);
}

function applyPanelWidth(side: PanelSide, widthInPercent: number) {
  document.getElementById(panelElementId(side))?.style.setProperty('--panel-width', `${widthInPercent}vw`);
}

function percentToPx(widthInPercent: number) {
  return (widthInPercent / 100) * window.innerWidth;
}

function readStoredWidthInPercent(side: PanelSide) {
  const stored =
    localStorage.getItem(`${panelElementId(side)}WidthInPercent`) ?? localStorage.getItem(LEGACY_STORAGE_KEYS[side]);
  return Number(stored);
}

interface PanelResizeHandleProps {
  side: PanelSide;
}

/** Edge of the left or right panel facing the canvas, persisting its width in localStorage */
export default function PanelResizeHandle({ side }: PanelResizeHandleProps) {
  const storageKey = `${panelElementId(side)}WidthInPercent`;
  const [initialWidthInPercent] = useState(() => {
    const storedWidthInPercent = readStoredWidthInPercent(side);
    return clampWidthInPercent(storedWidthInPercent > 0 ? storedWidthInPercent : DEFAULT_WIDTH_IN_PERCENT);
  });
  const previewWidthInPercent = useRef<number | null>(null);

  // Before paint, so a reopened panel never flashes at the default width
  useLayoutEffect(() => {
    applyPanelWidth(side, initialWidthInPercent);
  }, [side, initialWidthInPercent]);

  const onPreview = (widthInPx: number) => {
    const widthInPercent = clampWidthInPercent((widthInPx / window.innerWidth) * 100);
    previewWidthInPercent.current = widthInPercent;
    applyPanelWidth(side, widthInPercent);
    return percentToPx(widthInPercent);
  };

  const onCommit = () => {
    if (previewWidthInPercent.current !== null) {
      localStorage.setItem(storageKey, previewWidthInPercent.current.toString());
      previewWidthInPercent.current = null;
    }
  };

  return (
    <ResizeHandle
      className="panel-resize-handle"
      ariaLabel={`Resize ${side} panel`}
      orientation="vertical"
      // The left panel grows to the right, the right panel grows to the left
      growDirection={side === 'left' ? 1 : -1}
      valueNow={percentToPx(initialWidthInPercent)}
      getSize={() =>
        document.getElementById(panelElementId(side))?.getBoundingClientRect().width ??
        percentToPx(initialWidthInPercent)
      }
      onPreview={onPreview}
      onCommit={onCommit}
    />
  );
}
