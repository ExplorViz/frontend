import { describe, expect, it } from 'vitest';
import {
  collectAncestorDistrictIds,
  computeCollapsedDistricts,
  type CollapseInput,
  type DistrictNode,
} from 'explorviz-frontend/src/semantic-zoom/collapse';

// shop ─┬─ checkout ─┬─ payment ── cards
//       │            └─ cart
//       └─ catalog
const tree: Record<string, DistrictNode> = {
  shop: { id: 'shop', districtIds: ['checkout', 'catalog'] },
  checkout: { id: 'checkout', districtIds: ['payment', 'cart'] },
  payment: { id: 'payment', districtIds: ['cards'] },
  cards: { id: 'cards', districtIds: [] },
  cart: { id: 'cart', districtIds: [] },
  catalog: { id: 'catalog', districtIds: [] },
};
const parents: Record<string, string> = {
  checkout: 'shop',
  catalog: 'shop',
  payment: 'checkout',
  cart: 'checkout',
  cards: 'payment',
  Visa: 'cards',
};

/** Collapse at 100 px, without hysteresis unless given. */
function collapse(sizes: Record<string, number>, overrides: Partial<CollapseInput> = {}) {
  return computeCollapsedDistricts({
    rootDistrictIds: ['shop'],
    getDistrict: (id) => tree[id],
    screenSize: (id) => sizes[id],
    previous: new Set(),
    collapseSize: 100,
    hysteresis: 0,
    userClosed: new Set(),
    keepExpanded: new Set(),
    ...overrides,
  });
}

const sorted = (ids: Set<string>) => [...ids].sort();

describe('computeCollapsedDistricts', () => {
  it('collapses the outermost small District with everything in it and hides only what is inside', () => {
    const { collapsed, hidden } = collapse({ shop: 500, checkout: 80, payment: 40, cards: 10, cart: 30, catalog: 300 });

    expect(sorted(collapsed)).toEqual(['cards', 'cart', 'checkout', 'payment']);
    expect(sorted(hidden)).toEqual(['cards', 'cart', 'payment']);
  });

  it('looks at a District only while its parent is expanded', () => {
    // payment is large, but checkout around it is collapsed: payment is hidden, not expanded.
    const { collapsed, hidden } = collapse({
      shop: 500,
      checkout: 80,
      payment: 200,
      cards: 150,
      cart: 30,
      catalog: 300,
    });

    expect(collapsed.has('payment')).toBe(true);
    expect(hidden.has('payment')).toBe(true);
  });

  it('collapses deeper Districts while their parents are large enough', () => {
    const { collapsed, hidden } = collapse({
      shop: 500,
      checkout: 300,
      payment: 50,
      cards: 10,
      cart: 150,
      catalog: 300,
    });

    expect(sorted(collapsed)).toEqual(['cards', 'payment']);
    expect(sorted(hidden)).toEqual(['cards']);
  });

  it('never collapses a District without a size on screen (no layout yet)', () => {
    const { collapsed } = collapse({ shop: 500, catalog: 300 });

    expect(collapsed.size).toBe(0);
  });

  describe('hysteresis', () => {
    const sizes = (checkout: number) => ({ shop: 500, checkout, payment: 50, cards: 10, cart: 50, catalog: 300 });

    it('collapses an expanded District only once it is clearly smaller than the collapse size', () => {
      expect(collapse(sizes(90), { hysteresis: 0.2 }).collapsed.has('checkout')).toBe(false);
      expect(collapse(sizes(79), { hysteresis: 0.2 }).collapsed.has('checkout')).toBe(true);
    });

    it('expands a collapsed District only once it reaches the collapse size', () => {
      const previous = new Set(['checkout', 'payment', 'cards', 'cart']);

      expect(collapse(sizes(90), { hysteresis: 0.2, previous }).collapsed.has('checkout')).toBe(true);
      expect(collapse(sizes(100), { hysteresis: 0.2, previous }).collapsed.has('checkout')).toBe(false);
    });

    it('keeps the hysteresis between 0 and 1', () => {
      expect(collapse(sizes(10), { hysteresis: 5 }).collapsed.has('checkout')).toBe(false);
      expect(collapse(sizes(99), { hysteresis: -1 }).collapsed.has('checkout')).toBe(true);
    });
  });

  it('leaves a District the user closed alone, with everything in it', () => {
    const { collapsed, hidden } = collapse(
      { shop: 500, checkout: 10, payment: 5, cards: 1, cart: 5, catalog: 10 },
      { userClosed: new Set(['checkout']) }
    );

    expect(sorted(collapsed)).toEqual(['catalog']);
    expect(hidden.size).toBe(0);
  });

  it('does not take over a closed District inside one it collapses', () => {
    const { collapsed, hidden } = collapse(
      { shop: 500, checkout: 50, payment: 5, cards: 1, cart: 5, catalog: 300 },
      { userClosed: new Set(['payment']) }
    );

    expect(sorted(collapsed)).toEqual(['cart', 'checkout']);
    expect(sorted(hidden)).toEqual(['cart']);
  });

  it('keeps the Districts to keep expanded open and collapses inside them', () => {
    const { collapsed } = collapse(
      { shop: 500, checkout: 50, payment: 20, cards: 1, cart: 5, catalog: 300 },
      { keepExpanded: new Set(['checkout', 'payment']) }
    );

    expect(sorted(collapsed)).toEqual(['cards', 'cart']);
  });
});

describe('collectAncestorDistrictIds', () => {
  it('collects every District around the entities, each once', () => {
    const getParent = (id: string) => parents[id];

    expect(sorted(collectAncestorDistrictIds(['Visa', 'cart'], getParent))).toEqual([
      'cards',
      'checkout',
      'payment',
      'shop',
    ]);
  });

  it('is empty for entities outside of any District', () => {
    expect(collectAncestorDistrictIds(['shop', 'unknown'], (id) => parents[id]).size).toBe(0);
  });
});
