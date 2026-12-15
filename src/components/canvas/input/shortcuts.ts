/**
 * The keyboard shortcuts of the visualization, in one table that both the key handlers and the
 * shortcut overlay read, so the overlay can't list a shortcut that does something else.
 */

export type ShortcutGroup = 'General' | 'Search' | 'View' | 'Camera and state';

/** The order in which the overlay lists the groups. */
export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = ['General', 'Search', 'View', 'Camera and state'];

export type Shortcut = {
  /** `KeyboardEvent.key`, lower case for letters. */
  key: string;
  /** Needs Cmd (macOS) or Ctrl (elsewhere) without Alt or Shift. Without it, Cmd, Ctrl and Alt must not be held. */
  mod?: boolean;
  /** Matches whatever modifiers are held. */
  anyModifiers?: boolean;
  /** Also works while typing in a text input. */
  whileTyping?: boolean;
  /** Keeps the browser from handling the key too, e.g. its own find for Cmd/Ctrl+F. */
  preventDefault?: boolean;
  description: string;
  group: ShortcutGroup;
};

export const SHORTCUTS = {
  toggleShortcutOverlay: { key: '?', description: 'Show or hide the keyboard shortcuts', group: 'General' },
  exitImmersiveView: {
    key: 'escape',
    anyModifiers: true,
    whileTyping: true,
    description: 'Leave the immersive view',
    group: 'General',
  },
  searchLandscape: {
    key: 'f',
    mod: true,
    whileTyping: true,
    preventDefault: true,
    description: 'Search the landscape',
    group: 'Search',
  },
  toggleAnimations: { key: 'a', description: 'Turn animations on or off', group: 'View' },
  toggleCommunication: { key: 'c', description: 'Show or hide communication', group: 'View' },
  toggleFpsCounter: { key: 'f', description: 'Show or hide the FPS counter', group: 'View' },
  toggleHeatmap: { key: 'h', description: 'Show or hide the heatmap', group: 'View' },
  // L for lens, since M toggles the mini map
  toggleMagnifier: { key: 'l', description: 'Turn the magnifier on or off', group: 'View' },
  toggleMinimap: { key: 'm', description: 'Show or hide the mini map', group: 'View' },
  toggleAxesHelper: { key: 'x', description: 'Show or hide the axes helper', group: 'View' },
  resetCamera: { key: 'o', description: 'Return the camera to the origin', group: 'Camera and state' },
  resetVisualization: { key: 'r', description: 'Reset the visualization state', group: 'Camera and state' },
  newSnapshot: {
    key: 's',
    mod: true,
    whileTyping: true,
    preventDefault: true,
    description: 'Name a new snapshot',
    group: 'Camera and state',
  },
} as const satisfies Record<string, Shortcut>;

export type ShortcutId = keyof typeof SHORTCUTS;

/** Whether the event comes from a place where keys type text. */
export function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/** Whether the key event triggers the shortcut. Shift is not checked for shortcuts without a modifier. */
export function matchesShortcut(event: KeyboardEvent, shortcut: Shortcut): boolean {
  if (event.key.toLowerCase() !== shortcut.key) {
    return false;
  }
  if (!shortcut.whileTyping && isTypingTarget(event.target)) {
    return false;
  }
  if (shortcut.anyModifiers) {
    return true;
  }
  const hasModKey = event.metaKey || event.ctrlKey;
  if (shortcut.mod) {
    return hasModKey && !event.altKey && !event.shiftKey;
  }
  return !hasModKey && !event.altKey;
}

/** The first shortcut of the given ones that the key event triggers. */
export function findShortcut<Id extends ShortcutId>(event: KeyboardEvent, ids: readonly Id[]): Id | undefined {
  return ids.find((id) => matchesShortcut(event, SHORTCUTS[id]));
}

export function isMacPlatform(nav: Pick<Navigator, 'platform' | 'userAgent'> | undefined = globalThis.navigator) {
  if (!nav) {
    return false;
  }
  return /mac|iphone|ipad|ipod/i.test(nav.platform || nav.userAgent);
}

const keyLabels: Record<string, string> = {
  escape: 'Esc',
  ' ': 'Space',
};

/** The keys to press, as shown on the keyboard: the modifier first, then the key. */
export function shortcutKeys(shortcut: Shortcut, isMac: boolean): string[] {
  const key = keyLabels[shortcut.key] ?? shortcut.key.toUpperCase();
  return shortcut.mod ? [isMac ? 'Cmd' : 'Ctrl', key] : [key];
}

/** The shortcut as text, e.g. "Ctrl+F", for labels and tooltips. */
export function formatShortcut(shortcut: Shortcut, isMac: boolean): string {
  return shortcutKeys(shortcut, isMac).join('+');
}

export type ShortcutEntry = { id: ShortcutId; shortcut: Shortcut };

/** The shortcuts by group, in the order of {@link SHORTCUT_GROUPS}, leaving out empty groups. */
export function groupShortcuts(): { group: ShortcutGroup; entries: ShortcutEntry[] }[] {
  const entries = (Object.keys(SHORTCUTS) as ShortcutId[]).map((id) => ({
    id,
    shortcut: SHORTCUTS[id] as Shortcut,
  }));
  return SHORTCUT_GROUPS.map((group) => ({
    group,
    entries: entries.filter(({ shortcut }) => shortcut.group === group),
  })).filter(({ entries }) => entries.length > 0);
}
