import { describe, expect, it } from 'vitest';
import {
  isReadable,
  placeLabels,
  SHOWN_LABEL_PREFERENCE,
  type PlacementCandidate,
} from 'explorviz-frontend/src/semantic-zoom/label-placement';

const VIEWPORT = { width: 800, height: 600 };

/** A candidate with a 100 x 20 px rectangle at (x, y). */
function label(id: string, x: number, y: number, overrides: Partial<PlacementCandidate> = {}): PlacementCandidate {
  return {
    id,
    kind: 'building',
    level: 0,
    size: 10,
    pinned: false,
    wasVisible: false,
    rect: { minX: x, minY: y, maxX: x + 100, maxY: y + 20 },
    ...overrides,
  };
}

const place = (candidates: PlacementCandidate[], declutter = true) =>
  [...placeLabels(candidates, VIEWPORT, declutter)].sort();

describe('readability', () => {
  it('needs the minimum size to appear', () => {
    expect(isReadable(9, 9, 0.2, false)).toBe(true);
    expect(isReadable(8.9, 9, 0.2, false)).toBe(false);
  });

  it('keeps a readable label until it is clearly too small', () => {
    expect(isReadable(7.3, 9, 0.2, true)).toBe(true);
    expect(isReadable(7.1, 9, 0.2, true)).toBe(false);
    // Without hysteresis it goes where it came.
    expect(isReadable(8.9, 9, 0, true)).toBe(false);
  });
});

describe('label placement', () => {
  it('shows labels that do not overlap', () => {
    expect(place([label('a', 0, 0), label('b', 200, 0), label('c', 0, 100)])).toEqual(['a', 'b', 'c']);
  });

  it('rejects a label that overlaps one placed before it', () => {
    expect(place([label('small', 50, 10, { size: 5 }), label('large', 0, 0, { size: 50 })])).toEqual(['large']);
  });

  it('places Cities before Districts before Buildings, whatever their size', () => {
    const building = label('building', 0, 0, { kind: 'building', size: 1000 });
    const district = label('district', 10, 5, { kind: 'district', size: 100 });
    const city = label('city', 20, 10, { kind: 'city', size: 1 });
    expect(place([building, district, city])).toEqual(['city']);
    expect(place([building, district])).toEqual(['district']);
  });

  it('places shallower Districts before deeper ones', () => {
    const deep = label('deep', 0, 0, { kind: 'district', level: 2, size: 1000 });
    const shallow = label('shallow', 10, 5, { kind: 'district', level: 0, size: 1 });
    expect(place([deep, shallow])).toEqual(['shallow']);
  });

  it('always shows hovered and highlighted labels, over anything else', () => {
    const city = label('city', 0, 0, { kind: 'city', size: 1000 });
    const hovered = label('hovered', 10, 5, { pinned: true });
    const behind = label('behind', 0, 0, { pinned: true, rect: undefined });
    expect(place([city, hovered, behind])).toEqual(['behind', 'hovered']);
  });

  it('keeps a shown label over a new one of the same rank that is not much larger', () => {
    const shown = label('shown', 0, 0, { size: 10, wasVisible: true });
    const slightlyLarger = label('new', 10, 5, { size: 15 });
    expect(place([slightlyLarger, shown])).toEqual(['shown']);

    const muchLarger = label('new', 10, 5, { size: 10 * SHOWN_LABEL_PREFERENCE + 1 });
    expect(place([muchLarger, shown])).toEqual(['new']);
  });

  it('decides ties the same way every time', () => {
    expect(place([label('b', 0, 0), label('a', 10, 5)])).toEqual(['a']);
    expect(place([label('a', 10, 5), label('b', 0, 0)])).toEqual(['a']);
  });

  it('neither shows nor counts labels behind the camera or off screen', () => {
    const behind = label('behind', 0, 0, { kind: 'city', rect: undefined });
    const offScreen = label('off', 900, 0, { kind: 'city' });
    const visible = label('visible', 0, 0);
    const reaching = label('reaching', 750, 0);
    expect(place([behind, offScreen, visible, reaching])).toEqual(['reaching', 'visible']);
  });

  it('only overlaps on screen: labels reaching off screen on different sides do not collide', () => {
    const left = label('left', -90, 0, { rect: { minX: -500, minY: 0, maxX: 10, maxY: 20 } });
    const right = label('right', 790, 0, { rect: { minX: 790, minY: 0, maxX: 1500, maxY: 20 } });
    expect(place([left, right])).toEqual(['left', 'right']);
  });

  it('shows every label on screen without decluttering', () => {
    expect(place([label('a', 0, 0), label('b', 10, 5), label('off', 900, 0)], false)).toEqual(['a', 'b']);
  });

  it('places many labels in about linear time', () => {
    // 20,000 small labels packed densely over the screen, as with a large City zoomed out.
    const candidates: PlacementCandidate[] = [];
    for (let i = 0; i < 20_000; i++) {
      const x = (i % 100) * 8;
      const y = Math.floor(i / 100) * 3;
      candidates.push({ ...label(String(i), 0, 0), rect: { minX: x, minY: y, maxX: x + 1, maxY: y + 0.5 } });
    }
    const start = performance.now();
    const visible = placeLabels(candidates, VIEWPORT, true);
    expect(performance.now() - start).toBeLessThan(500);
    expect(visible.size).toBeGreaterThan(0);
  });
});
