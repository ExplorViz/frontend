import { useEffect, useRef, useState } from 'react';
import { Button, Overlay, Tooltip } from 'react-bootstrap';
import { createPortal } from 'react-dom';

import { useOnboardingStore } from 'explorviz-frontend/src/stores/ui/onboarding';

/** The attribute that holds the help text of a part of the UI, shown in "What's this?" mode. */
export const HELP_ATTRIBUTE = 'data-help';

const WHATS_THIS_CLASS = 'whats-this-active';

/** "What's this?" mode, shown while it is on in the onboarding store. */
export default function WhatsThis() {
  const on = useOnboardingStore((state) => state.whatsThis);
  const setWhatsThis = useOnboardingStore((state) => state.setWhatsThis);
  if (!on) return null;
  return <WhatsThisLayer onClose={() => setWhatsThis(false)} />;
}

interface Explained {
  element: HTMLElement;
  text: string;
}

const TOOLTIP_ID = 'whats-this-tooltip';

/** The events of pressing a part, all kept from an outlined part so it doesn't act or take focus. */
const PRESS_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'] as const;

/** Whether the event happened in the layer itself or its tooltip, which explain nothing and change nothing. */
function isInLayer(event: Event, layer: HTMLElement | null): boolean {
  return (
    event.target instanceof Node &&
    (layer?.contains(event.target) === true || document.getElementById(TOOLTIP_ID)?.contains(event.target) === true)
  );
}

/** The nearest part of the UI with a help text that the event happened in. */
function explainedPart(event: Event): Explained | null {
  if (!(event.target instanceof Element)) return null;
  const element = event.target.closest<HTMLElement>(`[${HELP_ATTRIBUTE}]`);
  const text = element?.getAttribute(HELP_ATTRIBUTE);
  return element && text ? { element, text } : null;
}

/**
 * Outlines the parts of the page that have a help text, and shows that text when one is pointed at. Clicking
 * or focusing such a part does nothing, so it can't be used by accident. Escape or "Done" turns the mode off.
 */
export function WhatsThisLayer({ onClose }: { onClose(): void }) {
  const [explained, setExplained] = useState<Explained | null>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.body.classList.add(WHATS_THIS_CLASS);
    doneRef.current?.focus();

    // Pointing moves through many nested elements; only a change of the explained part may update the
    // tooltip, or it is hidden and shown again (and repositioned) on every move, which makes it flicker.
    const update = (part: Explained | null) =>
      setExplained((current) => (current?.element === part?.element && current?.text === part?.text ? current : part));
    const show = (event: Event) => {
      if (isInLayer(event, layerRef.current)) return;
      update(explainedPart(event));
    };
    // Swallows presses on an outlined part before it sees them; preventing the default of the press also
    // keeps it from taking focus
    const swallow = (event: Event) => {
      if (isInLayer(event, layerRef.current) || !explainedPart(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };

    document.addEventListener('pointerover', show, true);
    for (const type of PRESS_EVENTS) document.addEventListener(type, swallow, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.classList.remove(WHATS_THIS_CLASS);
      document.removeEventListener('pointerover', show, true);
      for (const type of PRESS_EVENTS) document.removeEventListener(type, swallow, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  return createPortal(
    <div ref={layerRef}>
      <div className="whats-this-banner" role="region" aria-label="What's this? mode">
        <span>Point at an outlined part of the page to learn what it does.</span>
        <Button ref={doneRef} size="sm" variant="light" onClick={onClose}>
          Done
        </Button>
      </div>
      {/* Read out by screen readers, since the tooltip isn't connected to the element it explains. */}
      <div className="visually-hidden" aria-live="polite">
        {explained?.text}
      </div>
      {/* No fade: the tooltip follows the pointer from part to part and must not blink in between. */}
      <Overlay target={explained?.element ?? null} show={explained !== null} placement="bottom" flip transition={false}>
        <Tooltip id={TOOLTIP_ID} className="whats-this-tooltip">
          {explained?.text}
        </Tooltip>
      </Overlay>
    </div>,
    document.body
  );
}
