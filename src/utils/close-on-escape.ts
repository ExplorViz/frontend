import type { KeyboardEvent } from 'react';

/** An open react-bootstrap dropdown, which closes itself on Escape in a document listener. */
const OPEN_DROPDOWN = '.dropdown.show';

/**
 * A keydown handler for a closable area, such as a panel, the bottom bar or a popup, that
 * closes it on Escape. It leaves the key alone when an element within already handled it
 * (and called preventDefault), e.g. to cancel an edit, when it comes from an open dropdown
 * within, which closes first, and when it comes from a popup that is portalled out of the
 * area, whose React events still bubble through it.
 */
export function closeOnEscape(close: () => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const target = event.target as Element;
    if (!event.currentTarget.contains(target)) return;
    const dropdown = target.closest(OPEN_DROPDOWN);
    if (dropdown && event.currentTarget.contains(dropdown)) return;
    event.preventDefault();
    close();
  };
}
