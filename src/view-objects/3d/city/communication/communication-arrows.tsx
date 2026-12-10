import { useMemo } from 'react';
import * as THREE from 'three';
import {
  ARROW_GEOMETRY,
  ARROW_USER_DATA,
} from 'explorviz-frontend/src/view-objects/3d/city/communication/communication-geometry';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Arrow heads halfway along a communication pointing towards its target, and a
 * second one pointing back if the communication is bidirectional.
 */
export default function CommunicationArrows({
  start,
  end,
  height,
  isBidirectional,
  color,
  offset,
  width,
  layer,
}: {
  start: THREE.Vector3;
  end: THREE.Vector3;
  /** Height of the communication's arc */
  height: number;
  isBidirectional: boolean;
  color: string;
  offset: number;
  width: number;
  layer: number;
}) {
  if (width <= 0) return null;

  const props = { height, color, offset, width, layer };
  return (
    <>
      <Arrow from={start} to={end} {...props} />
      {isBidirectional && <Arrow from={end} to={start} {...props} />}
    </>
  );
}

function Arrow({
  from,
  to,
  height,
  color,
  offset,
  width,
  layer,
}: {
  from: THREE.Vector3;
  to: THREE.Vector3;
  height: number;
  color: string;
  offset: number;
  width: number;
  layer: number;
}) {
  const { position, quaternion, scale } = useMemo(() => {
    const direction = new THREE.Vector3().subVectors(to, from);
    const length = direction.length();
    direction.normalize();

    // Slightly past the middle, leaving a gap between the arrows of bidirectional communication
    const position = from.clone().addScaledVector(direction, length * 0.51);
    position.y += offset + height / 2;

    const headWidth = Math.max(0.5, width);
    const headLength = Math.min(2 * headWidth, 0.3 * length);
    return {
      position,
      quaternion: new THREE.Quaternion().setFromUnitVectors(UP, direction),
      scale: new THREE.Vector3(headWidth, headLength, headWidth),
    };
  }, [from, to, height, offset, width]);

  return (
    <mesh
      geometry={ARROW_GEOMETRY}
      position={position}
      quaternion={quaternion}
      scale={scale}
      layers={layer}
      userData={ARROW_USER_DATA}
    >
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}
