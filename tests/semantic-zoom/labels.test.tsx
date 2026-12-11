// @vitest-environment jsdom
import { act, create } from '@react-three/test-renderer';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The decision itself is tested in label-visibility.test.ts; here it is
// whatever the test says, to see how it reaches the labels.
const decided = vi.hoisted(() => ({ visible: new Set<string>() }));
vi.mock('explorviz-frontend/src/semantic-zoom/label-visibility', () => ({
  EMPTY_LABEL_VISIBILITY: { visible: new Set(), readable: new Set() },
  decideLabelVisibility: () => ({ visible: new Set(decided.visible), readable: new Set() }),
}));

import {
  resetLabelVisibility,
  setLabelSource,
  updateLabelVisibility,
  useLabelSource,
  useLabelVisible,
} from 'explorviz-frontend/src/semantic-zoom/labels';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import 'explorviz-frontend/tests/setup-dom';

const camera = new THREE.PerspectiveCamera();
let time = 1000;

/** One tick of semantic zoom, `seconds` after the previous one, showing `visible`. */
function tick(visible: string[], seconds = 0.1) {
  decided.visible = new Set(visible);
  time += seconds * 1000;
  // Moves the camera a little, so the tick is not skipped as unchanged.
  camera.position.x += 0.001;
  camera.updateMatrixWorld();
  updateLabelVisibility({ camera, viewport: { width: 100, height: 100 }, landscapeScale: 1, delta: seconds }, time);
}

const renders = new Map<string, number>();

function Label({ id }: { id: string }) {
  const visible = useLabelVisible(id, true);
  renders.set(id, (renders.get(id) ?? 0) + 1);
  return <mesh name={id + (visible ? ':shown' : ':hidden')} />;
}

// The labels a source mounts, as the names of its children.
function Source({ ids }: { ids: string[] }) {
  const mounted = useLabelSource('building', ids, true);
  renders.set('source', (renders.get('source') ?? 0) + 1);
  return [...mounted].map((id) => <mesh key={id} name={id} />);
}

let renderer: Awaited<ReturnType<typeof create>> | undefined;

beforeEach(() => {
  resetLabelVisibility();
  renders.clear();
  const settings = useUserSettingsStore.getState().visualizationSettings;
  useUserSettingsStore.setState({
    visualizationSettings: { ...settings, labelFadeDuration: { ...settings.labelFadeDuration, value: 0.2 } },
  });
});

afterEach(async () => {
  await act(async () => renderer?.unmount());
  renderer = undefined;
});

const mountedIds = () => renderer!.scene.children.map((child) => child.props.name as string).sort();

const shownLabels = () =>
  renderer!.scene.children
    .map((child) => child.props.name as string)
    .filter((name) => name.endsWith(':shown'))
    .sort();

describe('semantic zoom labels', () => {
  it('re-renders a label only when its own answer changes', async () => {
    renderer = await create(
      <>
        <Label id="a" />
        <Label id="b" />
      </>
    );
    renders.clear();

    await act(async () => tick(['a']));
    expect(shownLabels()).toEqual(['a:shown']);
    expect([...renders.keys()]).toEqual(['a']);

    renders.clear();
    await act(async () => tick(['a']));
    await act(async () => tick(['a', 'b']));
    expect(shownLabels()).toEqual(['a:shown', 'b:shown']);
    expect([...renders.keys()]).toEqual(['b']);
  });

  it('keeps a hidden label mounted while it fades out', async () => {
    renderer = await create(<Source ids={['a', 'b']} />);

    await act(async () => tick(['a', 'b']));
    expect(mountedIds()).toEqual(['a', 'b']);

    await act(async () => tick(['a']));
    expect(mountedIds()).toEqual(['a', 'b']);

    await act(async () => tick(['a'], 0.3));
    expect(mountedIds()).toEqual(['a']);
  });

  it('does not re-render a source while none of its labels comes or goes', async () => {
    renderer = await create(<Source ids={['a', 'b']} />);
    await act(async () => tick(['a']));
    renders.clear();
    await act(async () => tick(['a']));
    await act(async () => tick(['a', 'other']));
    expect(renders.get('source')).toBeUndefined();
  });

  it('only mounts labels of its own source', async () => {
    const unregister = setLabelSource('other', 'building', ['c']);
    renderer = await create(<Source ids={['a']} />);
    await act(async () => tick(['a', 'c']));
    expect(mountedIds()).toEqual(['a']);
    unregister();
  });

  it('starts afresh when semantic zoom is switched on again', async () => {
    renderer = await create(<Source ids={['a']} />);
    await act(async () => tick(['a']));
    await act(async () => tick([], 0));
    expect(mountedIds()).toEqual([]);
  });
});
