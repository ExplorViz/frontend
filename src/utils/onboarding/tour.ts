/**
 * The logic of the onboarding tour, free of React: which step comes next, how far along the tour is, where its
 * popover goes and whether it was seen.
 */

/** One stop of the tour. */
export interface TourStep {
  id: string;
  /** The `data-tour` value of the element the step points at, or null for a step shown in the middle of the page. */
  target: string | null;
  title: string;
  body: string;
}

/** Tells whether a step's target is shown right now. */
export type TargetPresence = (target: string) => boolean;

function isAvailable(step: TourStep, isPresent: TargetPresence): boolean {
  return step.target === null || isPresent(step.target);
}

/**
 * The index of the first step whose target is shown, going from `from` (included) in `direction`,
 * or -1 if there is none. Steps whose target is missing, such as the commit tree without evolution data, are skipped.
 */
export function findAvailableStep(
  steps: readonly TourStep[],
  from: number,
  direction: 1 | -1,
  isPresent: TargetPresence
): number {
  for (let index = from; index >= 0 && index < steps.length; index += direction) {
    if (isAvailable(steps[index], isPresent)) return index;
  }
  return -1;
}

/** The step's place among the steps whose target is shown (1-based), and their number. */
export function tourProgress(
  steps: readonly TourStep[],
  current: number,
  isPresent: TargetPresence
): { position: number; total: number } {
  let position = 0;
  let total = 0;
  steps.forEach((step, index) => {
    if (!isAvailable(step, isPresent)) return;
    total += 1;
    if (index <= current) position = total;
  });
  return { position, total };
}

/** Whether an element is laid out and has a size, i.e. can be pointed at. */
export function isShownElement(element: Element | null): element is HTMLElement {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** The shown element with the `data-tour` value, if any. */
export function findTourTarget(target: string, root: ParentNode = document): HTMLElement | null {
  const candidates = root.querySelectorAll(`[data-tour="${target.replace(/["\\]/g, '\\$&')}"]`);
  return Array.from(candidates).find(isShownElement) ?? null;
}

// #region Placement

export type Placement = 'bottom' | 'top' | 'right' | 'left' | 'center';

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Room left between the popover and the target, and between the popover and the window's edges. */
export const POPOVER_GAP = 12;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

/**
 * Where a popover of `popover` size goes next to `target` within `viewport`: below it if there is room,
 * else above, right or left of it, else in the middle of the window (also when there is no target).
 */
export function placePopover(
  target: Rect | null,
  popover: Size,
  viewport: Size,
  gap = POPOVER_GAP
): { top: number; left: number; placement: Placement } {
  const centered = {
    top: Math.max(gap, (viewport.height - popover.height) / 2),
    left: Math.max(gap, (viewport.width - popover.width) / 2),
    placement: 'center' as const,
  };
  if (!target) return centered;

  const horizontallyCentered = clamp(
    target.left + target.width / 2 - popover.width / 2,
    gap,
    viewport.width - popover.width - gap
  );
  const verticallyCentered = clamp(
    target.top + target.height / 2 - popover.height / 2,
    gap,
    viewport.height - popover.height - gap
  );

  const below = target.top + target.height + gap;
  if (below + popover.height + gap <= viewport.height) {
    return { top: below, left: horizontallyCentered, placement: 'bottom' };
  }
  const above = target.top - gap - popover.height;
  if (above >= gap) {
    return { top: above, left: horizontallyCentered, placement: 'top' };
  }
  const right = target.left + target.width + gap;
  if (right + popover.width + gap <= viewport.width) {
    return { top: verticallyCentered, left: right, placement: 'right' };
  }
  const left = target.left - gap - popover.width;
  if (left >= gap) {
    return { top: verticallyCentered, left, placement: 'left' };
  }
  // The target fills the window, e.g. the canvas: the popover goes on top of it.
  return centered;
}

// #endregion

// #region Seen flag

/** The localStorage key that remembers that the tour was seen (finished or skipped). */
export const TOUR_SEEN_KEY = 'explorviz.onboardingTour.seen';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Whether the tour was seen in this browser. Without storage it counts as seen, so it isn't forced on every visit. */
export function hasSeenTour(store: Storage | null = storage()): boolean {
  if (!store) return true;
  try {
    return store.getItem(TOUR_SEEN_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markTourSeen(store: Storage | null = storage()): void {
  try {
    store?.setItem(TOUR_SEEN_KEY, 'true');
  } catch {
    // Storage is full or blocked: the tour may show again next time.
  }
}

// #endregion
