import { describe, expect, it } from 'vitest';

import {
  findAvailableStep,
  hasSeenTour,
  markTourSeen,
  placePopover,
  TOUR_SEEN_KEY,
  tourProgress,
  type TourStep,
} from 'explorviz-frontend/src/utils/onboarding/tour';

const step = (id: string, target: string | null = id): TourStep => ({ id, target, title: id, body: id });

const steps = [step('welcome', null), step('canvas'), step('commit-tree'), step('stars'), step('help')];

// The commit tree and Stars are missing, as without evolution data.
const shown = new Set(['canvas', 'help']);
const isPresent = (target: string) => shown.has(target);

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.items.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

class BlockedStorage extends MemoryStorage {
  getItem(): string | null {
    throw new Error('SecurityError');
  }
  setItem(): void {
    throw new Error('QuotaExceededError');
  }
}

describe('findAvailableStep', () => {
  it('starts with the first step, which needs no target', () => {
    expect(findAvailableStep(steps, 0, 1, isPresent)).toBe(0);
  });

  it('skips steps whose target is missing going forward', () => {
    expect(findAvailableStep(steps, 2, 1, isPresent)).toBe(4);
  });

  it('skips steps whose target is missing going back', () => {
    expect(findAvailableStep(steps, 3, -1, isPresent)).toBe(1);
  });

  it('finds nothing past the last or before the first step', () => {
    expect(findAvailableStep(steps, 5, 1, isPresent)).toBe(-1);
    expect(findAvailableStep(steps, -1, -1, isPresent)).toBe(-1);
    expect(findAvailableStep([step('a'), step('b')], 0, 1, () => false)).toBe(-1);
  });
});

describe('tourProgress', () => {
  it('counts only the steps whose target is shown', () => {
    expect(tourProgress(steps, 0, isPresent)).toEqual({ position: 1, total: 3 });
    expect(tourProgress(steps, 1, isPresent)).toEqual({ position: 2, total: 3 });
    expect(tourProgress(steps, 4, isPresent)).toEqual({ position: 3, total: 3 });
  });
});

describe('placePopover', () => {
  const viewport = { width: 1000, height: 800 };
  const popover = { width: 300, height: 150 };

  it('centers the popover without a target', () => {
    expect(placePopover(null, popover, viewport)).toEqual({ top: 325, left: 350, placement: 'center' });
  });

  it('places the popover below a target with room below, within the window', () => {
    const placed = placePopover({ top: 10, left: 950, width: 40, height: 30 }, popover, viewport, 12);
    expect(placed).toEqual({ top: 52, left: 1000 - 300 - 12, placement: 'bottom' });
  });

  it('places the popover above a target at the bottom', () => {
    const placed = placePopover({ top: 600, left: 0, width: 1000, height: 200 }, popover, viewport, 12);
    expect(placed.placement).toBe('top');
    expect(placed.top).toBe(600 - 12 - 150);
  });

  it('places the popover on top of a target that fills the window', () => {
    expect(placePopover({ top: 0, left: 0, width: 1000, height: 800 }, popover, viewport).placement).toBe('center');
  });
});

describe('seen flag', () => {
  it('is unset at first and set once the tour was seen', () => {
    const storage = new MemoryStorage();
    expect(hasSeenTour(storage)).toBe(false);
    markTourSeen(storage);
    expect(storage.getItem(TOUR_SEEN_KEY)).toBe('true');
    expect(hasSeenTour(storage)).toBe(true);
  });

  it('counts as seen without usable storage, so the tour is not forced on every visit', () => {
    expect(hasSeenTour(null)).toBe(true);
    expect(hasSeenTour(new BlockedStorage())).toBe(true);
    expect(() => markTourSeen(new BlockedStorage())).not.toThrow();
  });
});
