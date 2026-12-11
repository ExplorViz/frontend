import * as THREE from 'three';

/*
 * How large something is on screen, in CSS pixels. Semantic zoom decides by
 * this, not by the distance to the camera: the same district is "small" from
 * farther away on a large monitor than on a laptop, and a narrow field of
 * view (or an orthographic camera) makes everything larger.
 */

export type Viewport = { width: number; height: number };

/**
 * The on-screen size of a length `worldSize` at `distance` from the camera,
 * seen face on. Never smaller than the size the thing would have if the
 * camera stood on its surface (`distance` is clamped to `minDistance`).
 */
export function screenSizeOf(
  worldSize: number,
  distance: number,
  camera: THREE.Camera,
  viewport: Viewport,
  minDistance = 1e-3
): number {
  if (worldSize <= 0 || viewport.height <= 0) return 0;
  if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
    const ortho = camera as THREE.OrthographicCamera;
    const visibleHeight = (ortho.top - ortho.bottom) / ortho.zoom;
    return visibleHeight > 0 ? (worldSize / visibleHeight) * viewport.height : 0;
  }
  const fov = (camera as THREE.PerspectiveCamera).fov ?? 75;
  const zoom = (camera as THREE.PerspectiveCamera).zoom ?? 1;
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(fov) / 2) / zoom;
  const d = Math.max(distance, minDistance);
  return (worldSize / (2 * d * halfHeight)) * viewport.height;
}

/**
 * The world length that appears `pixels` tall at `distance` from the camera;
 * the inverse of `screenSizeOf`.
 */
export function worldSizeForScreenSize(
  pixels: number,
  distance: number,
  camera: THREE.Camera,
  viewport: Viewport
): number {
  const onePixel = screenSizeOf(1, distance, camera, viewport);
  return onePixel > 0 ? pixels / onePixel : Infinity;
}

/**
 * Projects a world point to CSS pixels of the viewport (origin top left).
 * `inFront` is false for points behind the camera.
 */
export function projectToScreen(
  point: THREE.Vector3,
  camera: THREE.Camera,
  viewport: Viewport,
  target = new THREE.Vector3()
): { x: number; y: number; inFront: boolean } {
  target.copy(point).project(camera);
  return {
    x: ((target.x + 1) / 2) * viewport.width,
    y: ((1 - target.y) / 2) * viewport.height,
    inFront: target.z >= -1 && target.z <= 1,
  };
}
