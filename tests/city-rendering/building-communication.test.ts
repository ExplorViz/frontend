// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { computeBuildingCommunication } from 'explorviz-frontend/src/utils/city-rendering/communication-computer';
import type { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { building, city, communication, district } from 'explorviz-frontend/tests/fixtures/landscape';
import 'explorviz-frontend/tests/setup-dom';

const cart = { ...building, id: 'cart', name: 'Cart', telemetryKey: 'shop.checkout.Cart' };
const landscape = {
  cities: { [city.id]: city },
  districts: { [district.id]: district },
  buildings: { [building.id]: building, [cart.id]: cart },
} as FlatLandscape;
const summary = {
  communications: [
    { ...communication, id: 'drawn', targetEntityKey: cart.telemetryKey },
    { ...communication, id: 'leaves-landscape', targetEntityKey: 'db' },
  ],
  fromUnixNano: 0n,
  toUnixNano: 100n,
  metrics: {},
};

afterEach(() => {
  useModelStore.getState().clearAll();
});

it('keeps the communication between entities that the models on screen do not contain yet', () => {
  // E.g. the landscape shown before was filtered down to other buildings.
  useModelStore.getState().setAllModels({ cities: [city], districts: [], buildings: [], buildingCommunications: [] });

  expect(computeBuildingCommunication(landscape, summary).map(({ id }) => id)).toEqual(['drawn']);
});
