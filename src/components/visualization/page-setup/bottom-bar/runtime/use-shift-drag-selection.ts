import { RefObject, useEffect, useRef } from 'react';

/** Same distance from which on Plotly treats a mouse movement as a drag instead of a click. */
const MIN_DRAG_SELECTION_PX = 8;

/**
 * Dragging over a Plotly chart with Shift selects what is dragged over, along the x-axis, while dragging
 * without Shift still pans the chart. `onSelect` is given where the drag started and ended on the screen,
 * the smaller position first.
 *
 * Returns whether a selection has just been dragged, as Plotly reports the end of that drag as a click.
 */
export default function useShiftDragSelection(
  plotDivRef: RefObject<any>,
  onSelect: (fromClientX: number, toClientX: number) => void
): RefObject<boolean> {
  const hasJustDragSelected = useRef(false);

  // The listeners are set up once and call the function of the latest render
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    const plotDiv = plotDivRef.current;
    if (!plotDiv) {
      return;
    }

    let stopDragging: (() => void) | null = null;

    const handleMouseDown = (event: MouseEvent) => {
      const dragLayer = event.target as Element;
      if (event.button !== 0 || event.ctrlKey || !dragLayer.classList?.contains('nsewdrag') || !plotDiv._fullLayout) {
        return;
      }

      // Plotly reads the drag mode when a drag starts, which is right after this listener.
      // Without a drag mode it leaves the drag to this listener, as Shift would turn its panning into zooming.
      plotDiv._fullLayout.dragmode = event.shiftKey ? false : 'pan';
      if (!event.shiftKey) {
        return;
      }

      // Otherwise dragging selects the text of the axis labels
      event.preventDefault();

      const plotArea = dragLayer.getBoundingClientRect();
      const clampToPlotArea = (clientX: number) => Math.min(Math.max(clientX, plotArea.left), plotArea.right);
      const startX = clampToPlotArea(event.clientX);
      let selectionBox: HTMLDivElement | null = null;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const currentX = clampToPlotArea(moveEvent.clientX);
        if (!selectionBox) {
          if (Math.abs(currentX - startX) < MIN_DRAG_SELECTION_PX) {
            return;
          }
          selectionBox = document.createElement('div');
          selectionBox.className = 'runtime-timeline-drag-selection';
          selectionBox.style.top = `${plotArea.top}px`;
          selectionBox.style.height = `${plotArea.height}px`;
          document.body.appendChild(selectionBox);
        }
        selectionBox.style.left = `${Math.min(startX, currentX)}px`;
        selectionBox.style.width = `${Math.abs(currentX - startX)}px`;
      };

      const handleMouseUp = (upEvent: MouseEvent) => {
        const hasDragged = selectionBox !== null;
        stopDragging?.();
        if (!hasDragged) {
          return;
        }

        hasJustDragSelected.current = true;
        window.setTimeout(() => {
          hasJustDragSelected.current = false;
        }, 0);

        const endX = clampToPlotArea(upEvent.clientX);
        onSelectRef.current(Math.min(startX, endX), Math.max(startX, endX));
      };

      stopDragging = () => {
        document.removeEventListener('mousemove', handleMouseMove, true);
        document.removeEventListener('mouseup', handleMouseUp, true);
        selectionBox?.remove();
        selectionBox = null;
        stopDragging = null;
      };

      // In the capture phase, to mark the drag as a selection before Plotly reports its end as a click
      document.addEventListener('mousemove', handleMouseMove, true);
      document.addEventListener('mouseup', handleMouseUp, true);
    };

    plotDiv.addEventListener('mousedown', handleMouseDown, true);

    return () => {
      plotDiv.removeEventListener('mousedown', handleMouseDown, true);
      stopDragging?.();
    };
  }, [plotDivRef]);

  return hasJustDragSelected;
}
