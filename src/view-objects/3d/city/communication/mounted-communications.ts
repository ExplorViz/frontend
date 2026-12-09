import * as THREE from 'three';

/** A communication as currently drawn in the scene. */
export type MountedCommunication = {
  object: THREE.Object3D;
  /** The curve the communication runs along, in the object's local coordinates */
  curve: THREE.Curve<THREE.Vector3>;
};

const mounted = new Map<string, MountedCommunication>();

/** The drawn communication with the given id, e.g. to move the camera along it. */
export function getMountedCommunication(id: string): MountedCommunication | undefined {
  return mounted.get(id);
}

/** Registers the drawn communication; returns the function that unregisters it. */
export function mountCommunication(id: string, communication: MountedCommunication): () => void {
  mounted.set(id, communication);
  return () => {
    if (mounted.get(id) === communication) mounted.delete(id);
  };
}
