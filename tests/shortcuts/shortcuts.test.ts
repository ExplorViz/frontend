// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  findShortcut,
  formatShortcut,
  groupShortcuts,
  isMacPlatform,
  matchesShortcut,
  SHORTCUT_GROUPS,
  ShortcutId,
  SHORTCUTS,
  shortcutKeys,
} from 'explorviz-frontend/src/components/canvas/input/shortcuts';

const keydown = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key, ...init });
  Object.defineProperty(event, 'target', { value: target });
  return event;
};

const allIds = Object.keys(SHORTCUTS) as ShortcutId[];

describe('the shortcut table', () => {
  it('has no two shortcuts that the same key event triggers', () => {
    const combos = allIds.map((id) => {
      const { key, mod } = SHORTCUTS[id] as { key: string; mod?: boolean };
      return `${mod ? 'mod+' : ''}${key}`;
    });
    expect(new Set(combos).size).toBe(combos.length);
  });

  it('puts every shortcut in a listed group', () => {
    for (const id of allIds) {
      expect(SHORTCUT_GROUPS).toContain(SHORTCUTS[id].group);
    }
  });

  it('lists every shortcut once, grouped in the order of the groups', () => {
    const groups = groupShortcuts();
    expect(groups.map(({ group }) => group)).toEqual(SHORTCUT_GROUPS.filter((g) => groups.some((x) => x.group === g)));
    expect(groups.flatMap(({ entries }) => entries.map(({ id }) => id)).sort()).toEqual([...allIds].sort());
  });
});

describe('matchesShortcut', () => {
  it('matches a letter regardless of case and Shift', () => {
    expect(matchesShortcut(keydown('a'), SHORTCUTS.toggleAnimations)).toBe(true);
    expect(matchesShortcut(keydown('A', { shiftKey: true }), SHORTCUTS.toggleAnimations)).toBe(true);
  });

  it('ignores letters with Cmd, Ctrl or Alt held', () => {
    expect(matchesShortcut(keydown('a', { ctrlKey: true }), SHORTCUTS.toggleAnimations)).toBe(false);
    expect(matchesShortcut(keydown('a', { metaKey: true }), SHORTCUTS.toggleAnimations)).toBe(false);
    expect(matchesShortcut(keydown('a', { altKey: true }), SHORTCUTS.toggleAnimations)).toBe(false);
  });

  it('ignores letters while typing, but not Cmd/Ctrl+F or Escape', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    expect(matchesShortcut(keydown('a', {}, input), SHORTCUTS.toggleAnimations)).toBe(false);
    expect(matchesShortcut(keydown('a', {}, textarea), SHORTCUTS.toggleAnimations)).toBe(false);
    expect(matchesShortcut(keydown('f', { ctrlKey: true }, input), SHORTCUTS.searchLandscape)).toBe(true);
    expect(matchesShortcut(keydown('Escape', {}, input), SHORTCUTS.exitImmersiveView)).toBe(true);
  });

  it('tells Cmd/Ctrl+F from F', () => {
    const ids: ShortcutId[] = ['searchLandscape', 'toggleFpsCounter'];
    expect(findShortcut(keydown('f', { metaKey: true }), ids)).toBe('searchLandscape');
    expect(findShortcut(keydown('f', { ctrlKey: true }), ids)).toBe('searchLandscape');
    expect(findShortcut(keydown('f'), ids)).toBe('toggleFpsCounter');
    expect(findShortcut(keydown('f', { ctrlKey: true, shiftKey: true }), ids)).toBeUndefined();
    expect(findShortcut(keydown('f', { ctrlKey: true, altKey: true }), ids)).toBeUndefined();
  });

  it('matches ? typed with Shift', () => {
    expect(matchesShortcut(keydown('?', { shiftKey: true }), SHORTCUTS.toggleShortcutOverlay)).toBe(true);
  });
});

describe('formatting', () => {
  it('shows Cmd on macOS and Ctrl elsewhere', () => {
    expect(shortcutKeys(SHORTCUTS.searchLandscape, true)).toEqual(['Cmd', 'F']);
    expect(shortcutKeys(SHORTCUTS.searchLandscape, false)).toEqual(['Ctrl', 'F']);
    expect(formatShortcut(SHORTCUTS.searchLandscape, false)).toBe('Ctrl+F');
  });

  it('shows letters upper case and names special keys', () => {
    expect(formatShortcut(SHORTCUTS.toggleMinimap, false)).toBe('M');
    expect(formatShortcut(SHORTCUTS.exitImmersiveView, true)).toBe('Esc');
    expect(formatShortcut(SHORTCUTS.toggleShortcutOverlay, true)).toBe('?');
  });

  it('recognizes Apple platforms', () => {
    expect(isMacPlatform({ platform: 'MacIntel', userAgent: '' })).toBe(true);
    expect(isMacPlatform({ platform: 'iPad', userAgent: '' })).toBe(true);
    expect(isMacPlatform({ platform: 'Win32', userAgent: '' })).toBe(false);
    expect(isMacPlatform({ platform: 'Linux x86_64', userAgent: '' })).toBe(false);
    expect(isMacPlatform(undefined)).toBe(false);
  });
});
