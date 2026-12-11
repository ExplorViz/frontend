import * as THREE from 'three';
import type { LabelBox } from 'explorviz-frontend/src/semantic-zoom/label-geometry';
import { isReadable, placeLabels, type PlacementCandidate } from 'explorviz-frontend/src/semantic-zoom/label-placement';
import { screenSizeOf, type Viewport } from 'explorviz-frontend/src/semantic-zoom/screen-size';

/*
 * One decision of semantic zoom about labels: from the label boxes and the
 * camera to the set of labels to show. Pure apart from reading the camera, so
 * it can be tested with a camera of its own; labels.ts runs it every tick.
 */

export type LabelEntry = { id: string; box: LabelBox };

/** What a decision remembers for the next one (for hysteresis and stability). */
export type LabelVisibilityState = {
  visible: ReadonlySet<string>;
  /** Labels that were readable, so they only disappear once clearly too small. */
  readable: ReadonlySet<string>;
};

export const EMPTY_LABEL_VISIBILITY: LabelVisibilityState = {
  visible: new Set(),
  readable: new Set(),
};

export type LabelVisibilityInput = {
  entries: readonly LabelEntry[];
  camera: THREE.Camera;
  viewport: Viewport;
  minLabelScreenSize: number;
  hysteresis: number;
  declutter: boolean;
  showAllBuildingLabels: boolean;
  /** Hovered, highlighted or immersive: shown whatever else holds. */
  isPinned: (id: string, box: LabelBox) => boolean;
  /** Not drawn at all, e.g. inside a closed District. */
  isHidden: (id: string, box: LabelBox) => boolean;
  /** The size of the footprint on screen (see getScreenSize). */
  screenSize: (id: string) => number | undefined;
  previous: LabelVisibilityState;
};

const corner = new THREE.Vector3();

export function decideLabelVisibility(input: LabelVisibilityInput): LabelVisibilityState {
  const { camera, viewport, previous, hysteresis } = input;
  const readable = new Set<string>();
  const candidates: PlacementCandidate[] = [];

  // Text height in pixels per world unit, at distance 1 (perspective) or anywhere (orthographic).
  const isOrthographic = (camera as THREE.OrthographicCamera).isOrthographicCamera === true;
  const pixelsPerWorldUnit = screenSizeOf(1, 1, camera, viewport);
  const camX = camera.position.x;
  const camY = camera.position.y;
  const camZ = camera.position.z;

  for (const { id, box } of input.entries) {
    if (input.isHidden(id, box)) continue;
    const pinned = input.isPinned(id, box);
    // Without all building labels on, only those of hovered or highlighted entities are shown.
    if (!pinned && box.kind === 'building' && !input.showAllBuildingLabels) continue;

    const dx = box.x - camX;
    const dy = box.y - camY;
    const dz = box.z - camZ;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const textPixels = isOrthographic
      ? box.fontSize * pixelsPerWorldUnit
      : (box.fontSize * pixelsPerWorldUnit) / Math.max(distance, 1e-3);

    if (!pinned) {
      if (!isReadable(textPixels, input.minLabelScreenSize, hysteresis, previous.readable.has(id))) continue;
      readable.add(id);
    }

    const footprint = input.screenSize(id);
    candidates.push({
      id,
      kind: box.kind,
      level: box.level,
      size: footprint ?? textPixels,
      pinned,
      wasVisible: previous.visible.has(id),
      rect: projectBox(box, camera, viewport),
    });
  }

  return { visible: placeLabels(candidates, viewport, input.declutter), readable };
}

/** The screen rectangle around the four corners of the box; undefined if one of them is behind the camera. */
function projectBox(box: LabelBox, camera: THREE.Camera, viewport: Viewport) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 4; i++) {
    const sa = i & 1 ? 1 : -1;
    const sb = i & 2 ? 1 : -1;
    corner.set(box.x + sa * box.ax + sb * box.bx, box.y, box.z + sa * box.az + sb * box.bz).project(camera);
    if (corner.z < -1 || corner.z > 1) return undefined;
    const x = ((corner.x + 1) / 2) * viewport.width;
    const y = ((1 - corner.y) / 2) * viewport.height;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}
