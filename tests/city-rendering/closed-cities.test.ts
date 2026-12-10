// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { computeAggregatedCommunication } from 'explorviz-frontend/src/utils/city-rendering/communication-computer';
import {
  closeAllCitiesInLandscape,
  closeAllDistrictsInLandscape,
  closeCity,
  closeDistrict,
  openAllCitiesInLandscape,
  openAllDistrictsInLandscape,
  openCity,
} from 'explorviz-frontend/src/utils/city-rendering/entity-manipulation';
import {
  getEntityVisibilityContext,
  isBuildingVisible,
  isCityVisible,
  isDistrictVisible,
} from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import 'explorviz-frontend/src/utils/collaboration/capabilities';
import { getDistricts } from 'explorviz-frontend/src/utils/collaboration/districts';
import { useRoomConnectionStore } from 'explorviz-frontend/src/utils/collaboration/room-connection';
import type { Comm } from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/communication';
import type { Building, City, District } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { fakeCollaborationService as service } from 'explorviz-frontend/tests/collaboration/fake-collaboration-service';

vi.mock('@colyseus/sdk', async () =>
  (await import('explorviz-frontend/tests/collaboration/fake-collaboration-service')).fakeColyseusSdk()
);

// shop ─ checkout ─ Cart, Payment        bank ─ accounts ─ Ledger
const city = (id: string, districtId: string, buildingIds: string[]): City => ({
  id,
  name: id,
  type: 'code',
  telemetryKey: id,
  buildingIds: [],
  districtIds: [districtId],
  allContainedBuildingIds: buildingIds,
  allContainedDistrictIds: [districtId],
});
const district = (id: string, parentCityId: string, buildingIds: string[]): District => ({
  id,
  name: id,
  type: 'code',
  telemetryKey: id,
  parentCityId,
  buildingIds,
  districtIds: [],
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
const calls = [call('Cart', 'Payment', 1), call('Cart', 'Ledger', 2), call('Payment', 'Ledger', 3)];

beforeEach(() => {
  service.reset();
  useRoomConnectionStore.setState(useRoomConnectionStore.getInitialState(), true);
  useVisualizationStore.setState(useVisualizationStore.getInitialState(), true);
  useModelStore.getState().clearAll();
  useModelStore.getState().setAllModels({
    cities: [city('shop', 'checkout', ['Cart', 'Payment']), city('bank', 'accounts', ['Ledger'])],
    districts: [district('checkout', 'shop', ['Cart', 'Payment']), district('accounts', 'bank', ['Ledger'])],
    buildings: [
      building('Cart', 'shop', 'checkout'),
      building('Payment', 'shop', 'checkout'),
      building('Ledger', 'bank', 'accounts'),
    ],
    buildingCommunications: [],
  });
});

const closedCities = () => [...getDistricts().closedCityIds].sort();
const closedDistricts = () => [...getDistricts().closedDistrictIds].sort();
/** The shown communication as "source->target: requests", sorted. */
const shownCommunication = () =>
  computeAggregatedCommunication(calls)
    .map((comm) => `${comm.sourceEntity.id}->${comm.targetEntity.id}: ${comm.metrics.requestCount}`)
    .sort();

describe('a closed City', () => {
  it('is closed and opened on its own, leaving its Districts as they are', () => {
    closeDistrict('checkout');
    closeCity('shop');
    expect(closedCities()).toEqual(['shop']);
    expect(closedDistricts()).toEqual(['checkout']);

    openCity('shop');
    expect(closedCities()).toEqual([]);
    expect(closedDistricts()).toEqual(['checkout']);
  });

  it('ignores a City that is not in the Landscape', () => {
    closeCity('unknown');
    expect(closedCities()).toEqual([]);
  });

  it('stays visible while its Districts and Buildings are not', () => {
    closeCity('shop');
    const context = getEntityVisibilityContext();

    expect(isCityVisible('shop', context)).toBe(true);
    expect(isDistrictVisible('checkout', context)).toBe(false);
    expect(isBuildingVisible('Cart', context)).toBe(false);
    expect(isDistrictVisible('accounts', context)).toBe(true);
    expect(isBuildingVisible('Ledger', context)).toBe(true);
  });

  it('stays closed when all Districts are closed, and is opened when all are opened', () => {
    closeCity('shop');
    closeAllDistrictsInLandscape();
    expect(closedCities()).toEqual(['shop']);

    openAllDistrictsInLandscape();
    expect(closedCities()).toEqual([]);
    expect(closedDistricts()).toEqual([]);
  });

  it('is closed and opened together with all other Cities, leaving the Districts as they are', () => {
    closeDistrict('checkout');

    closeAllCitiesInLandscape();
    expect(closedCities()).toEqual(['bank', 'shop']);
    expect(shownCommunication()).toEqual(['shop->bank: 5', 'shop->shop: 1']);

    openAllCitiesInLandscape();
    expect(closedCities()).toEqual([]);
    expect(closedDistricts()).toEqual(['checkout']);
  });

  it('stands in for its Buildings in the communication', () => {
    expect(shownCommunication()).toEqual(['Cart->Ledger: 2', 'Cart->Payment: 1', 'Payment->Ledger: 3']);

    closeCity('bank');
    expect(shownCommunication()).toEqual(['Cart->Payment: 1', 'Cart->bank: 2', 'Payment->bank: 3']);
  });

  it('shows the communication between two closed Cities as one, and that within a City on the City', () => {
    closeCity('shop');
    closeCity('bank');

    expect(shownCommunication()).toEqual(['shop->bank: 5', 'shop->shop: 1']);
    const within = computeAggregatedCommunication(calls).find((comm) => comm.targetEntity.id === 'shop');
    expect(within?.isRecursive).toBe(true);
  });

  it('wins over a closed District in it', () => {
    closeDistrict('checkout');
    expect(shownCommunication()).toEqual(['checkout->Ledger: 5', 'checkout->checkout: 1']);

    closeCity('shop');
    expect(shownCommunication()).toEqual(['shop->Ledger: 5', 'shop->shop: 1']);
  });
});

describe('a closed City in a Room', () => {
  async function joinRoom() {
    const room = service.openRoom('K7XQ2M', 'Ada');
    await act(() => useRoomConnectionStore.getState().joinRoom('K7XQ2M', 'Grace'));
    return { room, client: room.clients.get(useRoomConnectionStore.getState().room!.sessionId)! };
  }

  it('is closed by asking the service, and shown once the service has handled it', async () => {
    const { room, client } = await joinRoom();

    closeCity('shop');

    expect(client.sent).toEqual([{ type: 'districts', payload: [{ type: 'closeCities', ids: ['shop'] }] }]);
    expect(closedCities()).toEqual([]);

    room.handleMessages();
    expect(closedCities()).toEqual(['shop']);
    expect(useVisualizationStore.getState().closedCityIds.size).toBe(0);
    expect(shownCommunication()).toEqual(['shop->Ledger: 5', 'shop->shop: 1']);

    // Closing a closed City again asks nothing of the service
    closeCity('shop');
    expect(client.sent).toHaveLength(1);

    openCity('shop');
    room.handleMessages();
    expect(closedCities()).toEqual([]);
  });

  it('stays closed as the own state after leaving the Room', async () => {
    const { room } = await joinRoom();
    closeCity('bank');
    room.handleMessages();

    await act(() => useRoomConnectionStore.getState().leaveRoom());

    expect(closedCities()).toEqual(['bank']);
    expect([...useVisualizationStore.getState().closedCityIds]).toEqual(['bank']);
  });

  it('is handed over to a new Room with the creator’s exploration', async () => {
    closeCity('shop');

    await act(() => useRoomConnectionStore.getState().createRoom('Ada'));

    expect(service.requests[0].options.startingState.districts).toEqual({
      closed: [],
      hidden: [],
      closedCities: ['shop'],
    });
    expect(useVisualizationStore.getState().closedCityIds.size).toBe(0);
  });
});
