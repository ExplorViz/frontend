import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from 'react-bootstrap';
import { createPortal } from 'react-dom';

import { VISUALIZATION_TOUR_STEPS } from 'explorviz-frontend/src/components/onboarding/tour-steps';
import { useOnboardingStore } from 'explorviz-frontend/src/stores/ui/onboarding';
import {
  findAvailableStep,
  findTourTarget,
  placePopover,
  type Placement,
  type Rect,
  type TargetPresence,
  type TourStep,
  tourProgress,
} from 'explorviz-frontend/src/utils/onboarding/tour';

/** Room around the target inside the spotlight. */
const SPOTLIGHT_PADDING = 6;

const isTargetShown: TargetPresence = (target) => findTourTarget(target) !== null;

/** The onboarding tour of the visualization page, shown while it is started in the onboarding store. */
export default function OnboardingTour() {
  const tourOpen = useOnboardingStore((state) => state.tourOpen);
  const endTour = useOnboardingStore((state) => state.endTour);
  if (!tourOpen) return null;
  return <TourDialog steps={VISUALIZATION_TOUR_STEPS} onEnd={endTour} />;
}

interface Frame {
  spotlight: Rect | null;
  top: number;
  left: number;
  placement: Placement;
  position: number;
  total: number;
  hasBack: boolean;
  hasNext: boolean;
}

interface TourDialogProps {
  steps: readonly TourStep[];
  /** Called when the tour is finished, skipped or closed with Escape. */
  onEnd(): void;
}

/**
 * Goes through the steps one at a time: outlines each step's target and explains it in a popover next to it.
 * Steps whose target isn't shown are skipped.
 */
export function TourDialog({ steps, onEnd }: TourDialogProps) {
  const [index, setIndex] = useState(() => findAvailableStep(steps, 0, 1, isTargetShown));
  const [frame, setFrame] = useState<Frame | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const step = index >= 0 ? steps[index] : undefined;

  const measure = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || !step) return;
    const target = step.target ? findTourTarget(step.target) : null;
    const rect = target?.getBoundingClientRect();
    const spotlight = rect
      ? {
          top: rect.top - SPOTLIGHT_PADDING,
          left: rect.left - SPOTLIGHT_PADDING,
          width: rect.width + 2 * SPOTLIGHT_PADDING,
          height: rect.height + 2 * SPOTLIGHT_PADDING,
        }
      : null;
    const place = placePopover(
      spotlight,
      { width: dialog.offsetWidth, height: dialog.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight }
    );
    setFrame({
      spotlight,
      ...place,
      ...tourProgress(steps, index, isTargetShown),
      hasBack: findAvailableStep(steps, index - 1, -1, isTargetShown) >= 0,
      hasNext: findAvailableStep(steps, index + 1, 1, isTargetShown) >= 0,
    });
  }, [index, step, steps]);

  const go = (direction: 1 | -1) => {
    const next = findAvailableStep(steps, index + direction, direction, isTargetShown);
    if (next >= 0) setIndex(next);
    else if (direction === 1) onEnd();
  };

  // Nothing to show at all.
  useEffect(() => {
    if (index < 0) onEnd();
  }, [index, onEnd]);

  // Follows the target when the window is resized or scrolled, or the target changes its size.
  useLayoutEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    const target = step?.target ? findTourTarget(step.target) : null;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    if (target) observer?.observe(target);
    if (dialogRef.current) observer?.observe(dialogRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      observer?.disconnect();
    };
  }, [measure, step]);

  // Focus moves into the popover on every step, and back to where it was when the tour ends.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus?.();
  }, []);
  useEffect(() => {
    dialogRef.current?.focus();
  }, [index]);

  // Escape ends the tour wherever the focus is.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onEnd();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onEnd]);

  const onDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Keys stay within the tour, so they don't reach the visualization's hotkeys.
    event.stopPropagation();
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(-1);
    } else if (event.key === 'Tab') {
      trapFocus(event);
    }
  };

  if (!step) return null;

  return createPortal(
    <div className={`onboarding-tour${frame?.spotlight ? '' : ' onboarding-tour-dimmed'}`}>
      {frame?.spotlight && (
        <div
          className="onboarding-tour-spotlight"
          aria-hidden="true"
          style={{
            top: frame.spotlight.top,
            left: frame.spotlight.left,
            width: frame.spotlight.width,
            height: frame.spotlight.height,
          }}
        />
      )}
      <div
        ref={dialogRef}
        className={`onboarding-tour-popover onboarding-tour-popover-${frame?.placement ?? 'center'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
        // Hidden until it is placed, so it doesn't flash in the corner.
        style={{ top: frame?.top ?? 0, left: frame?.left ?? 0, visibility: frame ? 'visible' : 'hidden' }}
        onKeyDown={onDialogKeyDown}
      >
        <div className="onboarding-tour-header">
          <h2 id={titleId} className="onboarding-tour-title">
            {step.title}
          </h2>
          {frame && (
            <span className="onboarding-tour-counter">
              {frame.position} of {frame.total}
            </span>
          )}
        </div>
        <p id={bodyId} className="onboarding-tour-body">
          {step.body}
        </p>
        <div className="onboarding-tour-actions">
          <Button variant="link" size="sm" className="onboarding-tour-skip" onClick={onEnd}>
            Skip tour
          </Button>
          <div className="onboarding-tour-nav">
            {frame?.hasBack && (
              <Button variant="outline-secondary" size="sm" onClick={() => go(-1)}>
                Back
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => go(1)}>
              {frame && !frame.hasNext ? 'Done' : 'Next'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Keeps Tab and Shift+Tab cycling through the popover's buttons. */
function trapFocus(event: KeyboardEvent<HTMLElement>) {
  const focusable = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex="0"]')
  );
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === event.currentTarget)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
