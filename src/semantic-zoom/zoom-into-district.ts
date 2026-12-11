import * as THREE from 'three';
import {
  getLastSemanticZoomFrame,
  useSemanticZoomStore,
} from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-store';
import { screenSizeOf } from 'explorviz-frontend/src/semantic-zoom/screen-size';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { getWorldPositionOfModel } from 'explorviz-frontend/src/utils/city-rendering/world-positions';

/*
 * Opening a District that only semantic zoom has collapsed, as on a map:
 * instead of changing the shared exploration state (the District is open
 * there already), the camera moves closer until the District is large enough
 * on screen to expand by itself.
 */

/** How much of the smaller side of the viewport the District fills afterwards. */
const FILL = 0.6;

/** Whether the District is collapsed by semantic zoom only, so that opening it means zooming in. */
export function isOnlyZoomCollapsed(districtId: string, userClosedDistrictIds: ReadonlySet<string>): boolean {
  return useSemanticZoomStore.getState().collapsedDistrictIds.has(districtId) && !userClosedDistrictIds.has(districtId);
}

/**
 * The distance from the camera at which something `worldSize` wide is
 * `pixels` large on screen. Undefined for an orthographic camera, where the
 * distance does not change the size.
 */
export function distanceForScreenSize(
  worldSize: number,
  pixels: number,
  camera: THREE.Camera,
  viewport: { width: number; height: number }
): number | undefined {
  if ((camera as THREE.OrthographicCamera).isOrthographicCamera || pixels <= 0) return undefined;
  // The size on screen falls with 1 / distance.
  return screenSizeOf(worldSize, 1, camera, viewport) / pixels;
}

/**
 * Moves the camera toward the District, keeping its viewing direction, until
 * the District fills most of the view and so expands by semantic zoom.
 * Returns false if the camera could not be moved.
 */
export function zoomIntoDistrict(districtId: string): boolean {
  const controls = useCameraControlsStore.getState().cameraControlsRef?.current;
  const frame = getLastSemanticZoomFrame();
  const layout = useLayoutStore.getState().getLayout(districtId);
  const center = getWorldPositionOfModel(districtId);
  if (!controls || !frame || !layout || !center) return false;

  const { viewport, camera } = frame;
  const settings = useUserSettingsStore.getState().visualizationSettings;
  const worldSize = Math.sqrt(layout.width * layout.depth) * settings.landscapeScalar.value;
  const pixels = Math.max(
    settings.districtCollapseScreenSize.value * 1.5,
    Math.min(viewport.width, viewport.height) * FILL
  );
  const distance = distanceForScreenSize(worldSize, pixels, camera, viewport);

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  controls.getPosition(position);
  controls.getTarget(target);
  const direction = position.sub(target).normalize();
  if (distance === undefined || direction.lengthSq() === 0) {
    // Orthographic: centering is all a camera move can do here.
    controls.setTarget(center.x, center.y, center.z, true);
    return true;
  }
  const eye = center.clone().addScaledVector(direction, distance);
  controls.setLookAt(eye.x, eye.y, eye.z, center.x, center.y, center.z, true);
  return true;
}
