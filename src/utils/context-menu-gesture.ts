/**
 * Decides whether a `contextmenu` event was a click (show the menu) or the start/end of a camera drag
 * (do not show it).
 *
 * Browsers disagree on when `contextmenu` fires: on macOS and Linux it fires when the button goes down, on Windows
 * when it is released. A timer after the event therefore cannot tell a click from a drag that starts with a short
 * pause. Instead, mouse presses are tracked globally, and the decision is made once the press has ended.
 */

/** A release this recent belongs to the `contextmenu` event that follows it (Windows order). */
const RECENT_RELEASE_MS = 100;

type Press = { startX: number; startY: number; maxDriftSq: number };

let activePress: Press | null = null;
let lastRelease: { time: number; drift: number } | null = null;
const releaseWaiters = new Set<(drift: number) => void>();

function settleWaiters(drift: number) {
  const waiters = [...releaseWaiters];
  releaseWaiters.clear();
  waiters.forEach((resolve) => resolve(drift));
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || activePress) {
    return;
  }
  activePress = { startX: e.clientX, startY: e.clientY, maxDriftSq: 0 };
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || !activePress) {
    return;
  }
  const dx = e.clientX - activePress.startX;
  const dy = e.clientY - activePress.startY;
  activePress.maxDriftSq = Math.max(activePress.maxDriftSq, dx * dx + dy * dy);
}

function onPointerUp(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || !activePress) {
    return;
  }
  onPointerMove(e);
  // With several buttons held, the press ends when the last one is released.
  if (e.type === 'pointerup' && e.buttons !== 0) {
    return;
  }
  const drift = e.type === 'pointercancel' ? Infinity : Math.sqrt(activePress.maxDriftSq);
  activePress = null;
  lastRelease = { time: performance.now(), drift };
  settleWaiters(drift);
}

function onBlur() {
  if (!activePress) {
    return;
  }
  activePress = null;
  lastRelease = null;
  settleWaiters(Infinity);
}

if (typeof window !== 'undefined') {
  const options = { capture: true, passive: true };
  window.addEventListener('pointerdown', onPointerDown, options);
  window.addEventListener('pointermove', onPointerMove, options);
  window.addEventListener('pointerup', onPointerUp, options);
  window.addEventListener('pointercancel', onPointerUp, options);
  window.addEventListener('blur', onBlur);
}

/**
 * Call synchronously from a `contextmenu` handler.
 * Resolves to the pointer travel (px) of the mouse press that caused the event, waiting for the release if the
 * button is still held. Returns `undefined` when the event did not come from a tracked mouse press (touch long press,
 * keyboard menu key), so the caller can fall back to another check.
 */
export function contextMenuPressDrift(): Promise<number> | undefined {
  if (activePress) {
    return new Promise((resolve) => releaseWaiters.add(resolve));
  }
  if (lastRelease && performance.now() - lastRelease.time <= RECENT_RELEASE_MS) {
    return Promise.resolve(lastRelease.drift);
  }
  return undefined;
}
