import { act, create } from '@react-three/test-renderer';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The labels that are mounted, through a stand-in for the label itself.
const mounted = vi.hoisted(() => new Set<string>());

vi.mock('explorviz-frontend/src/view-objects/3d/city/code-building-label', async () => {
  const { useEffect } = await import('react');
  function LabelStandIn({ buildingId }: { buildingId: string }) {
    useEffect(() => {
      mounted.add(buildingId);
      return () => void mounted.delete(buildingId);
    }, [buildingId]);
    return null;
  }
  return { default: LabelStandIn };
});
vi.mock('explorviz-frontend/src/stores/user-settings', async () => {
  const { create } = await import('zustand');
  return {
    useUserSettingsStore: create(() => ({
      visualizationSettings: {
        showAllBuildingLabels: { value: true },
        labelDistanceThreshold: { value: 10 },
        enableClustering: { value: true },
      },
    })),
  };
});
vi.mock('explorviz-frontend/src/stores/visualization-store', async () => {
  const { create } = await import('zustand');
  return {
    useVisualizationStore: create(() => ({ hoveredEntityId: null, highlightedEntityIds: new Set<string>() })),
  };
});
vi.mock('explorviz-frontend/src/utils/collaboration/highlights', async () => {
  const { useVisualizationStore } = await import('explorviz-frontend/src/stores/visualization-store');
  return {
    useHighlights: (select: (ids: Set<string>) => unknown) =>
      useVisualizationStore((state) => select(state.highlightedEntityIds)),
  };
});
vi.mock('explorviz-frontend/src/stores/interaction/immersive-view-store', async () => {
  const { create } = await import('zustand');
  return { useImmersiveViewStore: create(() => ({ immersiveLabelBuildingId: null as string | null })) };
});
vi.mock('explorviz-frontend/src/stores/landscape/layout-store', async () => {
  const { create } = await import('zustand');
  return { useLayoutStore: create(() => ({ buildingLayouts: new Map() })) };
});
vi.mock('explorviz-frontend/src/stores/repos/model-repository', async () => {
  const { create } = await import('zustand');
  return { useModelStore: create(() => ({ buildings: {} })) };
});

import { useClusterStore } from 'explorviz-frontend/src/stores/landscape/cluster-store';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import CodeBuildingLabels from 'explorviz-frontend/src/view-objects/3d/city/code-building-labels';

// near1 and near2 are in a cluster at the camera, far in one far away, hidden is not labelled at all.
const CITY_BUILDING_IDS = ['near1', 'near2', 'far', 'hidden'];
const LABELLED_BUILDING_IDS = ['near1', 'near2', 'far'];

const building = (id: string, parentDistrictId?: string) => ({ id, name: id, parentCityId: 'city', parentDistrictId });

const setShowAllBuildingLabels = (value: boolean) =>
  (useUserSettingsStore as any).setState({
    visualizationSettings: {
      showAllBuildingLabels: { value },
      labelDistanceThreshold: { value: 10 },
      enableClustering: { value: true },
    },
  });

let renderer: Awaited<ReturnType<typeof create>> | undefined;

async function render() {
  renderer = await create(
    <CodeBuildingLabels cityBuildingIds={CITY_BUILDING_IDS} labelledBuildingIds={LABELLED_BUILDING_IDS} />
  );
}

const mountedLabels = () => [...mounted].sort();

beforeEach(() => {
  (useModelStore as any).setState({
    buildings: {
      near1: building('near1', 'district'),
      near2: building('near2', 'district'),
      far: building('far'),
      hidden: building('hidden', 'district'),
    },
  });
  useClusterStore.getState().setClusters(
    new Map([
      ['near1', 1],
      ['near2', 1],
      ['far', 2],
      ['hidden', 1],
    ]),
    new Map([
      [1, { id: 1, position: new THREE.Vector3(0, 0, 0) }],
      [2, { id: 2, position: new THREE.Vector3(1000, 0, 0) }],
    ]),
    new THREE.Vector3(0, 0, 0)
  );
  setShowAllBuildingLabels(true);
  (useVisualizationStore as any).setState({ hoveredEntityId: null, highlightedEntityIds: new Set<string>() });
  (useImmersiveViewStore as any).setState({ immersiveLabelBuildingId: null });
});

afterEach(async () => {
  await act(async () => renderer?.unmount());
  renderer = undefined;
  useClusterStore.getState().clearClusters();
});

// A large landscape has close to 100,000 buildings; a label for each of them
// took most of the time of drawing it, although only a few are ever shown.
describe('CodeBuildingLabels', () => {
  it('only mounts the labels near the camera when all labels are shown', async () => {
    await render();
    expect(mountedLabels()).toEqual(['near1', 'near2']);
  });

  it('follows the camera', async () => {
    await render();

    await act(async () => useClusterStore.getState().calculateDistanceToCamera(new THREE.Vector3(1000, 0, 0)));

    expect(mountedLabels()).toEqual(['far']);
  });

  it('mounts no label without something hovered or highlighted when not all labels are shown', async () => {
    setShowAllBuildingLabels(false);
    await render();
    expect(mountedLabels()).toEqual([]);
  });

  it('mounts the label of a hovered building, wherever the camera is', async () => {
    setShowAllBuildingLabels(false);
    await render();

    await act(async () => (useVisualizationStore as any).setState({ hoveredEntityId: 'far' }));
    expect(mountedLabels()).toEqual(['far']);

    await act(async () => (useVisualizationStore as any).setState({ hoveredEntityId: null }));
    expect(mountedLabels()).toEqual([]);
  });

  it('mounts the labels of the buildings directly inside a hovered or highlighted district or city', async () => {
    setShowAllBuildingLabels(false);
    await render();

    await act(async () => (useVisualizationStore as any).setState({ hoveredEntityId: 'district' }));
    expect(mountedLabels()).toEqual(['near1', 'near2']);

    await act(async () =>
      (useVisualizationStore as any).setState({ hoveredEntityId: null, highlightedEntityIds: new Set(['city']) })
    );
    expect(mountedLabels()).toEqual(['far']);
  });

  it('mounts the label of a highlighted building', async () => {
    setShowAllBuildingLabels(false);
    await render();

    await act(async () => (useVisualizationStore as any).setState({ highlightedEntityIds: new Set(['near2']) }));

    expect(mountedLabels()).toEqual(['near2']);
  });

  it('mounts the label of the building of the immersive view, however far away', async () => {
    await render();

    await act(async () => (useImmersiveViewStore as any).setState({ immersiveLabelBuildingId: 'far' }));

    expect(mountedLabels()).toEqual(['far', 'near1', 'near2']);
  });

  it('never mounts a label for a building that is not labelled', async () => {
    setShowAllBuildingLabels(false);
    await render();

    await act(async () => (useVisualizationStore as any).setState({ hoveredEntityId: 'hidden' }));

    expect(mountedLabels()).toEqual([]);
  });
});
