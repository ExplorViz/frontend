// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDistricts } from 'explorviz-frontend/src/collaboration/districts';
import {
  getRenderedDistricts,
  useIsZoomCollapsed,
  useRenderedDistrictState,
} from 'explorviz-frontend/src/semantic-zoom/rendered-districts';
import { resetSemanticZoom, setCollapsedDistricts } from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-store';
import { isOnlyZoomCollapsed } from 'explorviz-frontend/src/semantic-zoom/zoom-into-district';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  calculateAggregatedCommunications,
  computeAggregatedCommunication,
} from 'explorviz-frontend/src/utils/city-rendering/communication-computer';
import { findFirstEntityWithOpenedParent } from 'explorviz-frontend/src/utils/city-rendering/communication-layouter';
import {
  getEntityVisibilityContext,
  isBuildingVisible,
} from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import type { Comm } from 'explorviz-frontend/src/schemes/dynamic/communication';
import type { Building, City, District } from 'explorviz-frontend/src/schemes/flat-landscape';
import 'explorviz-frontend/tests/setup-dom';

// shop ─ checkout ─┬─ cart ── Cart        bank ─ accounts ─ Ledger
//                  └─ payment ── Payment
const city = (id: string, districtIds: string[], allDistricts: string[], buildingIds: string[]): City => ({
  id,
  name: id,
  type: 'code',
  telemetryKey: id,
  buildingIds: [],
  districtIds,
  allContainedBuildingIds: buildingIds,
  allContainedDistrictIds: allDistricts,
});
const district = (
  id: string,
  parentCityId: string,
  parentDistrictId: string | undefined,
  districtIds: string[],
  buildingIds: string[]
): District => ({
  id,
  name: id,
  type: 'code',
  telemetryKey: id,
  parentCityId,
  ...(parentDistrictId ? { parentDistrictId } : {}),
  districtIds,
  buildingIds,
});
const building = (id: string, parentCityId: string, parentDistrictId: string): Building => ({
  id,
  name: id,
  type: 'code',
  telemetryKey: id,
  parentCityId,
  parentDistrictId,
});
const call = (sourceEntityKey: string, targetEntityKey: string, requestCount: number): Comm => ({
  id: `${sourceEntityKey}->${targetEntityKey}`,
  sourceEntityKey,
  targetEntityKey,
  isBidirectional: false,
  fromUnixNano: 0n,
  toUnixNano: 100n,
  metrics: { requestCount },
});
const calls = [call('Cart', 'Ledger', 2), call('Payment', 'Ledger', 3), call('Cart', 'Payment', 1)];

/** Semantic zoom collapses checkout: it stands in for cart and payment, which are hidden in it. */
const collapseCheckout = () =>
  setCollapsedDistricts(new Set(['checkout', 'cart', 'payment']), new Set(['cart', 'payment']));

beforeEach(() => {
  useVisualizationStore.setState(useVisualizationStore.getInitialState(), true);
  useModelStore.getState().clearAll();
  useModelStore.getState().setAllModels({
    cities: [
      city('shop', ['checkout'], ['checkout', 'cart', 'payment'], ['Cart', 'Payment']),
      city('bank', ['accounts'], ['accounts'], ['Ledger']),
    ],
    districts: [
      district('checkout', 'shop', undefined, ['cart', 'payment'], []),
      district('cart', 'shop', 'checkout', [], ['Cart']),
      district('payment', 'shop', 'checkout', [], ['Payment']),
      district('accounts', 'bank', undefined, [], ['Ledger']),
    ],
    buildings: [
      building('Cart', 'shop', 'cart'),
      building('Payment', 'shop', 'payment'),
      building('Ledger', 'bank', 'accounts'),
    ],
    buildingCommunications: calls,
  });
});

afterEach(() => {
  resetSemanticZoom();
});

describe('rendered Districts', () => {
  it('unite the shown Districts with those semantic zoom collapses, without touching the shown ones', () => {
    useVisualizationStore.setState({ closedDistrictIds: new Set(['accounts']) });
    collapseCheckout();

    const rendered = getRenderedDistricts();
    expect([...rendered.closedDistrictIds].sort()).toEqual(['accounts', 'cart', 'checkout', 'payment']);
    expect([...rendered.hiddenDistrictIds].sort()).toEqual(['cart', 'payment']);

    // The exploration state (context menu, Room, snapshots, layout) does not see semantic zoom.
    expect([...getDistricts().closedDistrictIds]).toEqual(['accounts']);
    expect(getDistricts().hiddenDistrictIds.size).toBe(0);
    expect(isBuildingVisible('Cart', getEntityVisibilityContext())).toBe(true);
  });

  it('follow semantic zoom while rendering, and keep the same sets while nothing changes', () => {
    const { result, rerender } = renderHook(() => ({
      state: useRenderedDistrictState(),
      checkoutCollapsed: useIsZoomCollapsed('checkout'),
    }));
    expect(result.current.state.closedDistrictIds.size).toBe(0);

    act(() => collapseCheckout());
    const closed = result.current.state.closedDistrictIds;
    expect(closed.has('payment')).toBe(true);
    expect(result.current.checkoutCollapsed).toBe(true);

    rerender();
    expect(result.current.state.closedDistrictIds).toBe(closed);

    act(() => resetSemanticZoom());
    expect(result.current.state.closedDistrictIds.size).toBe(0);
    expect(result.current.checkoutCollapsed).toBe(false);
  });

  it('tell a District collapsed by zoom alone from one the user closed', () => {
    collapseCheckout();

    expect(isOnlyZoomCollapsed('checkout', getDistricts().closedDistrictIds)).toBe(true);
    expect(isOnlyZoomCollapsed('checkout', new Set(['checkout']))).toBe(false);
    expect(isOnlyZoomCollapsed('accounts', getDistricts().closedDistrictIds)).toBe(false);
  });
});

describe('communication of a District collapsed by semantic zoom', () => {
  it('ends at the outermost collapsed District', () => {
    collapseCheckout();

    expect(findFirstEntityWithOpenedParent('Cart')).toBe('checkout');
    expect(findFirstEntityWithOpenedParent('payment')).toBe('checkout');
    expect(findFirstEntityWithOpenedParent('Ledger')).toBe('Ledger');
  });

  it('merges into one weighted line, like that of a closed District', () => {
    collapseCheckout();

    const aggregated = computeAggregatedCommunication(calls);

    const toLedger = aggregated.find((comm) => comm.targetEntity.id === 'Ledger');
    expect(toLedger?.sourceEntity.id).toBe('checkout');
    expect(toLedger?.metrics.requestCount).toBe(5);
    expect(toLedger?.baseCommunications).toHaveLength(2);
    // The call between the Districts inside becomes communication of checkout with itself.
    const inside = aggregated.find((comm) => comm.isRecursive);
    expect(inside?.sourceEntity.id).toBe('checkout');
    expect(aggregated).toHaveLength(2);
  });

  it('splits again once the District expands, keeping the lines that did not change', () => {
    calculateAggregatedCommunications();
    const before = useModelStore.getState().aggregatedCommunications;
    expect(Object.keys(before)).toHaveLength(3);

    collapseCheckout();
    calculateAggregatedCommunications();
    expect(Object.keys(useModelStore.getState().aggregatedCommunications)).toHaveLength(2);

    resetSemanticZoom();
    calculateAggregatedCommunications();
    const after = useModelStore.getState().aggregatedCommunications;
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());

    // Unchanged aggregation keeps the objects, so their lines are not built anew.
    calculateAggregatedCommunications();
    const again = useModelStore.getState().aggregatedCommunications;
    Object.keys(after).forEach((id) => expect(again[id]).toBe(after[id]));
  });
});
