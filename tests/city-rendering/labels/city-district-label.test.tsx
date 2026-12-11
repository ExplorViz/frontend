// @vitest-environment jsdom
import { act, create } from '@react-three/test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vector3 } from 'three';

// Records what each District label draws.
const drawn = vi.hoisted(() => new Map<string, { text: string; position: Vector3 }>());
vi.mock('@react-three/drei', () => ({
  Text: ({ name, position, children }: { name: string; position: Vector3; children: string }) => {
    drawn.set(name, { text: children, position });
    return null;
  },
}));
// Semantic zoom shows every label; which ones it shows is tested in tests/semantic-zoom.
vi.mock('explorviz-frontend/src/semantic-zoom/labels', () => ({ useLabelVisible: () => true }));

import { resetSemanticZoom, setCollapsedDistricts } from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import type { District } from 'explorviz-frontend/src/schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import CityDistrictLabel from 'explorviz-frontend/src/view-objects/city/districts/city-district-label';
import 'explorviz-frontend/tests/setup-dom';

const district = (id: string, districtIds: string[], buildingIds: string[], parentDistrictId?: string): District => ({
  id,
  name: id,
  type: 'code',
  parentCityId: 'city',
  parentDistrictId,
  districtIds,
  buildingIds,
});

const ORDERS = district('orders', ['payment'], ['a', 'b']);
const PAYMENT = district('payment', [], ['c'], 'orders');

function layout() {
  const box = new BoxLayout();
  box.width = 100;
  box.depth = 40;
  return box;
}

const setting = (id: string, value: unknown) => {
  const settings = useUserSettingsStore.getState().visualizationSettings as any;
  useUserSettingsStore.setState({
    visualizationSettings: { ...settings, [id]: { ...settings[id], value } },
  } as any);
};

let renderer: Awaited<ReturnType<typeof create>> | undefined;
const label = () => drawn.get('City district label of orders')!;

beforeEach(() => {
  useModelStore.setState({ districts: { orders: ORDERS, payment: PAYMENT } });
  setting('enableSemanticZoom', true);
  setting('showCollapsedDistrictSummary', true);
  setting('districtLabelPlacement', 'bottom');
  // The label moves to its new place at once.
  setting('enableAnimations', false);
});

afterEach(async () => {
  await act(async () => renderer?.unmount());
  renderer = undefined;
  drawn.clear();
  resetSemanticZoom();
});

describe('CityDistrictLabel', () => {
  it('names an open District at its margin', async () => {
    renderer = await create(<CityDistrictLabel district={ORDERS} layout={layout()} />);
    expect(label().text).toBe('orders');
    expect(label().position.z).toBeGreaterThan(20);
  });

  it('summarizes a District collapsed by zoom and sits in its middle, like a closed one', async () => {
    renderer = await create(<CityDistrictLabel district={ORDERS} layout={layout()} />);

    await act(async () => setCollapsedDistricts(new Set(['orders', 'payment']), new Set(['payment'])));

    expect(label().text).toBe('orders · 3');
    expect(label().position.x).toBe(50);
    expect(label().position.z).toBe(20);
  });

  it('only summarizes when asked to', async () => {
    setting('showCollapsedDistrictSummary', false);
    renderer = await create(<CityDistrictLabel district={ORDERS} layout={layout()} />);
    await act(async () => setCollapsedDistricts(new Set(['orders', 'payment']), new Set(['payment'])));
    expect(label().text).toBe('orders');
  });
});
