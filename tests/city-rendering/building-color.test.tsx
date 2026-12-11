// @vitest-environment jsdom
import { act, create } from '@react-three/test-renderer';
import type { InstancedMesh2 } from '@three.ez/instanced-mesh';
import { Color } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import CodeBuildings from 'explorviz-frontend/src/view-objects/city/buildings/code-buildings';
import { EntityVisibilityReactContext } from 'explorviz-frontend/src/view-objects/city/entity-visibility-context';
import { building, city } from 'explorviz-frontend/tests/fixtures/landscape';

// Isolate the user settings so a test can change a setting as the settings panel does.
// The model, layout and visualization stores stay real.
vi.mock('explorviz-frontend/src/stores/user-settings', async () => {
  const { create } = await import('zustand');
  return {
    useUserSettingsStore: create(() => ({ visualizationSettings: {} })),
  };
});
vi.mock('explorviz-frontend/src/utils/city-rendering/highlighting', () => ({
  getHighlightingColorForEntity: () => new Color('#ff0000'),
}));

import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';

const BASE_COLOR = '#336699';

const settings = () => ({
  ...structuredClone(defaultVizSettings),
  buildingColor: { value: BASE_COLOR },
  buildingColorOverrides: { value: { modelType: {}, language: {} } },
  enableHoverEffects: { value: false },
  enableAnimations: { value: false },
});

const visibilityContext = {
  evoConfig: { renderOnlyDifferences: false, renderStatic: true, renderDynamic: true },
  isDiffMode: false,
} as any;

let renderer: Awaited<ReturnType<typeof create>> | undefined;

async function renderBuildings() {
  renderer = await create(
    <EntityVisibilityReactContext value={visibilityContext}>
      <CodeBuildings buildingIds={[building.id]} city={city} />
    </EntityVisibilityReactContext>
  );
  const mesh = renderer.scene.findByProps({ name: `Buildings-Box-${city.name}` }).instance as InstancedMesh2;
  return () => {
    const color = new Color();
    mesh.getColorAt(0, color);
    return `#${color.getHexString()}`;
  };
}

function setVizSetting(key: string, value: unknown) {
  act(() => {
    useUserSettingsStore.setState((state: any) => ({
      visualizationSettings: { ...state.visualizationSettings, [key]: { value } },
    }));
  });
}

describe('building color', () => {
  beforeEach(() => {
    useUserSettingsStore.setState({ visualizationSettings: settings() } as any);
    useModelStore.setState({ buildings: { [building.id]: building } } as any);
    useLayoutStore.setState({
      buildingLayouts: new Map([[building.id, Object.assign(new BoxLayout(), { width: 1, height: 1, depth: 1 })]]),
    } as any);
  });

  afterEach(async () => {
    useVisualizationStore.getState().actions.setHoveredEntityId(null);
    await renderer?.unmount();
    renderer = undefined;
  });

  it('starts with the base building color', async () => {
    const colorOfBuilding = await renderBuildings();
    expect(colorOfBuilding()).toBe(BASE_COLOR);
  });

  it('applies a changed model type color override right away', async () => {
    const colorOfBuilding = await renderBuildings();

    await setVizSetting('buildingColorOverrides', { modelType: { code: '#abcdef' }, language: {} });

    expect(colorOfBuilding()).toBe('#abcdef');
  });

  it('applies a changed language color override right away', async () => {
    const colorOfBuilding = await renderBuildings();

    await setVizSetting('buildingColorOverrides', {
      modelType: {},
      language: { LANGUAGE_UNSPECIFIED: '#fedcba' },
    });

    expect(colorOfBuilding()).toBe('#fedcba');
  });

  it('applies a changed base building color right away', async () => {
    const colorOfBuilding = await renderBuildings();

    await setVizSetting('buildingColor', '#123456');

    expect(colorOfBuilding()).toBe('#123456');
  });

  it('sets a hovered building off and restores its color when the mouse leaves', async () => {
    const colorOfBuilding = await renderBuildings();
    await setVizSetting('enableHoverEffects', true);

    await act(async () => useVisualizationStore.getState().actions.setHoveredEntityId(building.id));
    expect(colorOfBuilding()).toBe('#5c85ad');

    await act(async () => useVisualizationStore.getState().actions.setHoveredEntityId(null));
    expect(colorOfBuilding()).toBe(BASE_COLOR);
  });

  it('keeps the hover color when another color changes', async () => {
    const colorOfBuilding = await renderBuildings();
    await setVizSetting('enableHoverEffects', true);
    await act(async () => useVisualizationStore.getState().actions.setHoveredEntityId(building.id));

    await setVizSetting('buildingColor', '#000000');

    expect(colorOfBuilding()).toBe('#333333');
  });

  it('leaves a hovered building as it is while hover effects are off', async () => {
    const colorOfBuilding = await renderBuildings();

    await act(async () => useVisualizationStore.getState().actions.setHoveredEntityId(building.id));

    expect(colorOfBuilding()).toBe(BASE_COLOR);
  });
});
