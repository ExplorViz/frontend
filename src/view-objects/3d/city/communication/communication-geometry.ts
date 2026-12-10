import * as THREE from 'three';
import { CommunicationRoute } from 'explorviz-frontend/src/view-objects/3d/city/communication/use-communication-route';

/** A cone with its tip at the origin, pointing up (+y), one unit high and wide. */
export const ARROW_GEOMETRY = new THREE.CylinderGeometry(0, 0.5, 1, 5, 1).translate(0, -0.5, 0);

export const ARROW_USER_DATA = { isCommunicationArrow: true };

/** Lets raycasters skip arrows, so they never hide what lies behind them. */
export function isCommunicationArrow(object: THREE.Object3D) {
  return object.userData.isCommunicationArrow === true;
}

/** Bidirectional communication is colored uniformly, as it runs both ways. */
const BIDIRECTIONAL_COLOR = new THREE.Color(0, 0.7, 0);

/**
 * A tube along the route. With `directionColors`, the vertices fade from the
 * start color at the source to the end color at the target.
 */
export function createCommunicationGeometry(
  route: CommunicationRoute,
  directionColors?: { start: THREE.Color; end: THREE.Color; isBidirectional: boolean }
): THREE.BufferGeometry {
  const geometry = new THREE.TubeGeometry(route.curve, route.segments, route.thickness);
  if (directionColors) {
    geometry.setAttribute('color', vertexColors(geometry, route, directionColors));
  }
  return geometry;
}

function vertexColors(
  geometry: THREE.BufferGeometry,
  { start, end }: CommunicationRoute,
  colors: { start: THREE.Color; end: THREE.Color; isBidirectional: boolean }
): THREE.BufferAttribute {
  const positions = geometry.getAttribute('position');
  const values = new Float32Array(positions.count * 3);

  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  direction.normalize();

  const vertex = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    if (colors.isBidirectional) {
      color.copy(BIDIRECTIONAL_COLOR);
    } else {
      // How far along from start to end the vertex lies, in [0, 1]
      vertex.fromBufferAttribute(positions, i).sub(start);
      const t = length === 0 ? 0 : THREE.MathUtils.clamp(vertex.dot(direction) / length, 0, 1);
      // Strongest at either end, dimmer towards the middle
      color.copy(t < 0.5 ? colors.start : colors.end).multiplyScalar(0.3 + 0.7 * Math.abs(1 - 2 * t));
    }
    color.toArray(values, i * 3);
  }

  return new THREE.BufferAttribute(values, 3);
}
