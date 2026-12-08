import PingMesh from 'explorviz-frontend/src/utils/extended-reality/view-objects/vr/ping-mesh';
import CommunicationArrowMesh from 'explorviz-frontend/src/view-objects/3d/city/communication-arrow-mesh';
import CrosshairMesh from 'explorviz-frontend/src/view-objects/3d/crosshair-mesh.ts';
import * as THREE from 'three';
import { Text as TroikaText } from 'troika-three-text';
import ThreeMeshUI from 'three-mesh-ui';

export function defaultRaycastFilter(intersection: THREE.Intersection): boolean {
  return !(
    intersection.object instanceof TroikaText ||
    intersection.object instanceof PingMesh ||
    intersection.object instanceof CrosshairMesh ||
    intersection.object instanceof CommunicationArrowMesh ||
    intersection.object.type === 'AxesHelper' ||
    isChildOfText(intersection)
  );
}

function isChildOfText(intersection: THREE.Intersection) {
  let isChild = false;
  intersection.object.traverseAncestors((ancestor) => {
    if (ancestor instanceof ThreeMeshUI.Text) isChild = true;
  });
  return isChild;
}
