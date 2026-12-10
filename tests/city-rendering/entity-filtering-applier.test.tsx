// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import EntityFilteringApplier from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/entity-filtering/entity-filtering-applier';
import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import type { FlatLandscape } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import { building, city, district } from 'explorviz-frontend/tests/fixtures/landscape';
import 'explorviz-frontend/tests/setup-dom';

function landscapeWith(...names: string[]): FlatLandscape {
  const ids = names.map((name) => `building-${name}`);
  return {
    cities: { [city.id]: { ...city, allContainedBuildingIds: ids } },
    districts: { [district.id]: { ...district, buildingIds: ids } },
    buildings: Object.fromEntries(
      names.map((name, index) => [ids[index], { ...building, id: ids[index], name, fqn: `shop/checkout/${name}` }])
    ),
  } as unknown as FlatLandscape;
}

function renderLandscape(flatLandscape: FlatLandscape) {
  useRenderingServiceStore.getState().triggerRenderingForGivenLandscapeData(flatLandscape, [], {
    metrics: {},
    communications: [],
    fromUnixNano: 0n,
    toUnixNano: 0n,
  });
}

/** Wires the applier to the rendered landscape, as the browser rendering does. */
function Harness() {
  const landscapeData = useRenderingServiceStore((state) => state._landscapeData);
  return landscapeData ? <EntityFilteringApplier landscapeData={landscapeData} /> : null;
}

const renderedBuildingNames = () =>
  Object.values(useRenderingServiceStore.getState()._landscapeData!.flatLandscapeData.buildings)
    .map(({ name }) => name)
    .sort();

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

afterEach(() => {
  useEntityFilteringStore.getState().actions.resetFilters();
});

it('applies the entity filters to a landscape with fewer buildings than the one before', async () => {
  renderLandscape(landscapeWith('Cart', 'Invoice', 'Payment', 'Refund'));
  render(<Harness />);
  await settle();

  act(() => {
    useEntityFilteringStore.getState().actions.setExclusionExpressions([{ label: '**/Payment', value: '**/Payment' }]);
  });
  await settle();
  expect(renderedBuildingNames()).toEqual(['Cart', 'Invoice', 'Refund']);

  // E.g. two older commits selected for comparison, whose files are fewer.
  act(() => renderLandscape(landscapeWith('Cart', 'Payment')));
  await settle();
  expect(renderedBuildingNames()).toEqual(['Cart']);

  act(() => {
    useEntityFilteringStore.getState().actions.setExclusionExpressions([]);
  });
  await settle();
  expect(renderedBuildingNames()).toEqual(['Cart', 'Payment']);
});

it('applies the entity filters to the comparison categories shown, not to the landscape before', async () => {
  renderLandscape(landscapeWith('Cart', 'Invoice', 'Payment', 'Refund'));
  render(<Harness />);
  await settle();

  // E.g. the commit chart hides the unchanged buildings of a commit comparison.
  act(() => renderLandscape(landscapeWith('Invoice', 'Payment')));
  await settle();

  act(() => {
    useEntityFilteringStore.getState().actions.setExclusionExpressions([{ label: '**/Payment', value: '**/Payment' }]);
  });
  await settle();
  expect(renderedBuildingNames()).toEqual(['Invoice']);
});

it('removes the buildings without communication, following the communication as it changes', async () => {
  const call = (source: string, target: string) => ({
    metrics: {},
    fromUnixNano: 0n,
    toUnixNano: 1n,
    communications: [
      {
        id: `${source}-${target}`,
        sourceEntityKey: source,
        targetEntityKey: target,
        isBidirectional: false,
        fromUnixNano: 0n,
        toUnixNano: 1n,
        metrics: {},
      },
    ],
  });
  const landscape = landscapeWith('Cart', 'Invoice', 'Payment', 'Refund');
  for (const entry of Object.values(landscape.buildings)) {
    entry.telemetryKey = entry.name;
  }
  useRenderingServiceStore.getState().triggerRenderingForGivenLandscapeData(landscape, [], call('Cart', 'Payment'));
  render(<Harness />);
  await settle();
  expect(renderedBuildingNames()).toEqual(['Cart', 'Invoice', 'Payment', 'Refund']);

  act(() => {
    useEntityFilteringStore.getState().actions.setHideEntitiesWithoutCommunication(true);
  });
  await settle();
  expect(renderedBuildingNames()).toEqual(['Cart', 'Payment']);

  // E.g. a trace is selected, which replaces the communication of the rendered landscape.
  act(() => {
    useRenderingServiceStore.setState((state) => ({
      _landscapeData: { ...state._landscapeData!, aggregatedFileCommunication: call('Invoice', 'Refund') },
    }));
  });
  await settle();
  expect(renderedBuildingNames()).toEqual(['Invoice', 'Refund']);

  act(() => {
    useEntityFilteringStore.getState().actions.setHideEntitiesWithoutCommunication(false);
  });
  await settle();
  expect(renderedBuildingNames()).toEqual(['Cart', 'Invoice', 'Payment', 'Refund']);
});
