import { act, create } from '@react-three/test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The labels that are mounted, through a stand-in for the label itself.
const mounted = vi.hoisted(() => new Set<string>());

vi.mock('explorviz-frontend/src/view-objects/city/buildings/code-building-label', async () => {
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
        enableSemanticZoom: { value: false },
      },
    })),
  };
});
// Semantic zoom as a store the test sets: the labels it shows or fades out.
vi.mock('explorviz-frontend/src/semantic-zoom/labels', async () => {
  const { create } = await import('zustand');
  const zoomLabels = create(() => ({ mounted: new Set<string>() }));
  const none = new Set<string>();
  return {
    zoomLabels,
    useLabelSource: (_kind: string, _ids: readonly string[], enabled: boolean) =>
      zoomLabels((state) => (enabled ? state.mounted : none)),
  };
});
vi.mock('explorviz-frontend/src/stores/visualization-store', async () => {
  const { create } = await import('zustand');
  return {
    useVisualizationStore: create(() => ({ hoveredEntityId: null, highlightedEntityIds: new Set<string>() })),
  };
});
vi.mock('explorviz-frontend/src/collaboration/highlights', async () => {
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

import * as semanticZoomLabels from 'explorviz-frontend/src/semantic-zoom/labels';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import CodeBuildingLabels from 'explorviz-frontend/src/view-objects/city/buildings/code-building-labels';

// hidden is not labelled at all (e.g. filtered out).
const CITY_BUILDING_IDS = ['near1', 'near2', 'far', 'hidden'];
const LABELLED_BUILDING_IDS = ['near1', 'near2', 'far'];

const building = (id: string, parentDistrictId?: string) => ({ id, name: id, parentCityId: 'city', parentDistrictId });

const setSettings = (showAllBuildingLabels: boolean, enableSemanticZoom = false) =>
  (useUserSettingsStore as any).setState({
    visualizationSettings: {
      showAllBuildingLabels: { value: showAllBuildingLabels },
      enableSemanticZoom: { value: enableSemanticZoom },
    },
  });
const setShowAllBuildingLabels = (value: boolean) => setSettings(value);
// The store of the mock above.
const { zoomLabels } = semanticZoomLabels as unknown as {
  zoomLabels: { setState: (state: { mounted: Set<string> }) => void };
};
const setZoomMounted = (ids: string[]) => zoomLabels.setState({ mounted: new Set(ids) });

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
  setZoomMounted([]);
  setShowAllBuildingLabels(true);
  (useVisualizationStore as any).setState({ hoveredEntityId: null, highlightedEntityIds: new Set<string>() });
  (useImmersiveViewStore as any).setState({ immersiveLabelBuildingId: null });
});

afterEach(async () => {
  await act(async () => renderer?.unmount());
  renderer = undefined;
});

// A large landscape has close to 100,000 buildings; a label for each of them
// took most of the time of drawing it, although only a few are ever shown.
describe('CodeBuildingLabels', () => {
  it('mounts every label without semantic zoom when all labels are shown', async () => {
    await render();
    expect(mountedLabels()).toEqual(['far', 'near1', 'near2']);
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

  it('mounts the label of the building of the immersive view, whatever semantic zoom shows', async () => {
    setSettings(true, true);
    setZoomMounted(['near1', 'near2']);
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

describe('CodeBuildingLabels with semantic zoom', () => {
  beforeEach(() => setSettings(true, true));

  it('only mounts the labels semantic zoom shows or fades out', async () => {
    setZoomMounted(['near1']);
    await render();
    expect(mountedLabels()).toEqual(['near1']);

    await act(async () => setZoomMounted(['far', 'near2']));
    expect(mountedLabels()).toEqual(['far', 'near2']);
  });

  it('mounts hovered and highlighted labels right away, without waiting for semantic zoom', async () => {
    await render();

    await act(async () => (useVisualizationStore as any).setState({ hoveredEntityId: 'district' }));
    expect(mountedLabels()).toEqual(['near1', 'near2']);

    await act(async () =>
      (useVisualizationStore as any).setState({ hoveredEntityId: null, highlightedEntityIds: new Set(['far']) })
    );
    expect(mountedLabels()).toEqual(['far']);
  });

  it('never mounts a label for a building that is not labelled', async () => {
    setZoomMounted(['hidden', 'near1']);
    await render();
    expect(mountedLabels()).toEqual(['near1']);
  });
});
