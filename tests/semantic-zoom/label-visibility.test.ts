import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { LabelBox } from 'explorviz-frontend/src/semantic-zoom/label-geometry';
import {
  decideLabelVisibility,
  EMPTY_LABEL_VISIBILITY,
  type LabelEntry,
  type LabelVisibilityInput,
  type LabelVisibilityState,
} from 'explorviz-frontend/src/semantic-zoom/label-visibility';

const VIEWPORT = { width: 1000, height: 1000 };

/** Looks straight down from `height` above the origin; with fov 90, one world unit at distance d is 500/d px. */
function cameraAt(height: number, x = 0) {
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 10_000);
  camera.position.set(x, height, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(x, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** A flat label at (x, 0, z), `width` long along x and `fontSize` tall. */
function box(
  kind: LabelBox['kind'],
  x: number,
  z: number,
  fontSize: number,
  width: number,
  extra: Partial<LabelBox> = {}
) {
  return {
    kind,
    level: 0,
    x,
    y: 0,
    z,
    ax: width / 2,
    az: 0,
    bx: 0,
    bz: -fontSize / 2,
    fontSize,
    cityId: 'city',
    parentDistrictId: undefined,
    parentId: undefined,
    ...extra,
  } satisfies LabelBox;
}

function decide(
  entries: LabelEntry[],
  camera: THREE.Camera,
  overrides: Partial<LabelVisibilityInput> = {}
): LabelVisibilityState {
  return decideLabelVisibility({
    entries,
    camera,
    viewport: VIEWPORT,
    minLabelScreenSize: 10,
    hysteresis: 0.2,
    declutter: true,
    showAllBuildingLabels: true,
    isPinned: () => false,
    isHidden: () => false,
    screenSize: () => undefined,
    previous: EMPTY_LABEL_VISIBILITY,
    ...overrides,
  });
}

const sorted = (ids: ReadonlySet<string>) => [...ids].sort();

describe('label visibility', () => {
  // 1 world unit of text at distance 50 is 10 px.
  const label = { id: 'label', box: box('building', 0, 0, 1, 4) };

  it('shows a label once its text is readable', () => {
    expect(sorted(decide([label], cameraAt(51)).visible)).toEqual([]);
    expect(sorted(decide([label], cameraAt(49)).visible)).toEqual(['label']);
  });

  it('shows a larger text from farther away', () => {
    const large = { id: 'large', box: box('district', 100, 0, 3, 12) };
    expect(sorted(decide([label, large], cameraAt(100, 50)).visible)).toEqual(['large']);
  });

  it('hides a shown label only once it is clearly too small (hysteresis)', () => {
    const shown = decide([label], cameraAt(49));
    // 8.5 px: below the minimum, above minimum * (1 - hysteresis).
    expect(sorted(decide([label], cameraAt(500 / 8.5), { previous: shown }).visible)).toEqual(['label']);
    expect(sorted(decide([label], cameraAt(500 / 8.5)).visible)).toEqual([]);
    expect(sorted(decide([label], cameraAt(500 / 7.9), { previous: shown }).visible)).toEqual([]);
  });

  it('declutters overlapping labels by priority', () => {
    const district = { id: 'district', box: box('district', 0, 0, 1, 4) };
    const building = { id: 'building', box: box('building', 0.5, 0, 1, 4) };
    const apart = { id: 'apart', box: box('building', 20, 0, 1, 4) };
    expect(sorted(decide([building, district, apart], cameraAt(40)).visible)).toEqual(['apart', 'district']);
    expect(sorted(decide([building, district, apart], cameraAt(40), { declutter: false }).visible)).toEqual([
      'apart',
      'building',
      'district',
    ]);
  });

  it('always shows hovered labels, however small, behind or covered', () => {
    const district = { id: 'district', box: box('district', 0, 0, 1, 4) };
    const hovered = { id: 'hovered', box: box('building', 0.5, 0, 0.01, 4) };
    const visible = decide([district, hovered], cameraAt(40), { isPinned: (id) => id === 'hovered' }).visible;
    expect(sorted(visible)).toEqual(['hovered']);
  });

  it('shows no label behind the camera', () => {
    const camera = cameraAt(10);
    camera.lookAt(0, 20, 0);
    camera.updateMatrixWorld();
    expect(sorted(decide([label], camera).visible)).toEqual([]);
  });

  it('only shows Building labels of hovered or highlighted entities when not all are shown', () => {
    const district = { id: 'district', box: box('district', 20, 0, 1, 4) };
    const pinned = { id: 'pinned', box: box('building', -20, 0, 1, 4) };
    const visible = decide([label, district, pinned], cameraAt(40), {
      showAllBuildingLabels: false,
      isPinned: (id) => id === 'pinned',
    }).visible;
    expect(sorted(visible)).toEqual(['district', 'pinned']);
  });

  it('shows nothing of what is not drawn', () => {
    expect(sorted(decide([label], cameraAt(40), { isHidden: () => true }).visible)).toEqual([]);
  });
});
