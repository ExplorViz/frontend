// Credits: https://medium.com/trabe/prevent-click-events-on-double-click-with-react-with-and-without-hooks-6bf3697abc40
// Ceci García García

import { ThreeEvent } from '@react-three/fiber';
import useCancelablePromises from 'explorviz-frontend/src/hooks/useCancelablePromises';
import { contextMenuPressDrift } from 'explorviz-frontend/src/utils/context-menu-gesture';
import { cancelablePromise } from 'explorviz-frontend/src/utils/helpers/promise-helpers';

export const delay = (n: number) => new Promise((resolve) => setTimeout(resolve, n));

export type ClickPreventionOptions = {
  /**
   * Wait this long before firing a single click; a double-click within this
   * window cancels the pending click.
   */
  clickDelayMs?: number;
  /**
   * For context menu events that do not come from a mouse press (touch, keyboard): wait this long before running
   * the right click handler, while tracking pointer drift from the event position.
   */
  rightClickDelayMs?: number;
  /** Maximum allowed pointer movement (pixels), same scale as R3F `delta`. */
  allowedDelta?: number;
  onRightClick?: (e: ThreeEvent<MouseEvent> | ThreeEvent<PointerEvent>) => void;
};

export const CLICK_PREVENTION_DEFAULTS = {
  clickDelayMs: 250,
  rightClickDelayMs: 150,
  /** Max pointer movement (px) treated as a click rather than a drag/pan. */
  allowedDelta: 12,
} as const;

/** Tracks max pointer movement (px) from `nativeEvent` until `cleanup` runs. */
export function maxPointerDriftDuringDelay(nativeEvent: MouseEvent | PointerEvent): {
  cleanup: () => void;
  getMaxDistance: () => number;
} {
  const startX = nativeEvent.clientX;
  const startY = nativeEvent.clientY;
  if (typeof window === 'undefined' || !Number.isFinite(startX) || !Number.isFinite(startY)) {
    return {
      cleanup: () => {},
      getMaxDistance: () => 0,
    };
  }

  let maxMoveSq = 0;
  const recordMove = (ev: PointerEvent) => {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    maxMoveSq = Math.max(maxMoveSq, dx * dx + dy * dy);
  };

  window.addEventListener('pointermove', recordMove, {
    capture: true,
    passive: true,
  });

  return {
    cleanup: () => {
      window.removeEventListener('pointermove', recordMove, {
        capture: true,
      });
    },
    getMaxDistance: () => Math.sqrt(maxMoveSq),
  };
}

/**
 * Resolves to whether a `contextmenu` event was a click rather than a camera drag. For mouse presses this waits for
 * the button release, since macOS and Linux fire `contextmenu` on press, before any drag has happened.
 */
export function isContextMenuClick(
  nativeEvent: MouseEvent,
  { rightClickDelayMs, allowedDelta }: { rightClickDelayMs: number; allowedDelta: number }
): Promise<boolean> {
  const pressDrift = contextMenuPressDrift();
  if (pressDrift) {
    return pressDrift.then((drift) => drift < allowedDelta);
  }
  const { cleanup, getMaxDistance } = maxPointerDriftDuringDelay(nativeEvent);
  return delay(rightClickDelayMs).then(() => {
    cleanup();
    return getMaxDistance() < allowedDelta;
  });
}

const useClickPreventionOnDoubleClick = (
  onClick: (...args: any[]) => void,
  onDoubleClick: (...args: any[]) => void,
  options?: ClickPreventionOptions
) => {
  const { clickDelayMs, rightClickDelayMs, allowedDelta, onRightClick } = {
    ...CLICK_PREVENTION_DEFAULTS,
    ...options,
  };

  const api = useCancelablePromises();

  const handleClick = (e: ThreeEvent<MouseEvent> | ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    api.clearPendingPromises();

    const { cleanup: cleanupMoveListeners, getMaxDistance } = maxPointerDriftDuringDelay(e.nativeEvent);

    const waitForClick = cancelablePromise(delay(clickDelayMs));
    api.appendPendingPromise(waitForClick);

    return waitForClick.promise
      .then(() => {
        cleanupMoveListeners();
        api.removePendingPromise(waitForClick);

        const pointerDrift = getMaxDistance();
        // Check if mouse/pointer stayed in the allowed delta range throughout the click
        // Getting delta may throw an error in XR as there are no pointer event properties
        try {
          if (pointerDrift < allowedDelta && e.delta < allowedDelta) {
            onClick(e);
          }
          // Always execute click event if delta cannot be determined
        } catch {
          if (pointerDrift < allowedDelta) {
            onClick(e);
          }
        }
      })
      .catch((errorInfo) => {
        cleanupMoveListeners();
        api.removePendingPromise(waitForClick);
        if (!errorInfo.isCanceled) {
          throw errorInfo.error;
        }
      });
  };

  const handleDoubleClick = (e: Pick<Event, 'stopPropagation'>) => {
    e.stopPropagation();
    api.clearPendingPromises();
    onDoubleClick(e);
  };

  const handleRightClick = (e: ThreeEvent<MouseEvent> | ThreeEvent<PointerEvent>) => {
    if (!onRightClick) {
      return;
    }
    e.stopPropagation();
    api.clearPendingPromises();

    const waitForRightClick = cancelablePromise(isContextMenuClick(e.nativeEvent, { rightClickDelayMs, allowedDelta }));
    api.appendPendingPromise(waitForRightClick);

    return waitForRightClick.promise
      .then((isClick) => {
        api.removePendingPromise(waitForRightClick);

        if (!isClick) {
          return;
        }

        try {
          if (e.delta < allowedDelta) {
            onRightClick(e);
          }
        } catch {
          onRightClick(e);
        }
      })
      .catch((errorInfo) => {
        api.removePendingPromise(waitForRightClick);
        if (!errorInfo.isCanceled) {
          throw errorInfo.error;
        }
      });
  };

  return [handleClick, handleDoubleClick, handleRightClick] as const;
};

export default useClickPreventionOnDoubleClick;
