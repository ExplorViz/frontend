import { useThree } from '@react-three/fiber';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { usePingStore } from 'explorviz-frontend/src/stores/interaction/ping-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { getLandscapeCenterPosition } from 'explorviz-frontend/src/utils/city-rendering/world-positions';
import { pingPosition } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import { useEffect, useState } from 'react';
import * as THREE from 'three';

const MOUSE_MIDDLE_BUTTON = 1;

export default function LandscapeR3F({ children }: { children: React.ReactNode }) {
  const [position, setPosition] = useState<THREE.Vector3>(new THREE.Vector3());
  const settings = useUserSettingsStore.getState().visualizationSettings;
  const scalar = settings.landscapeScalar.value;
  const [positionX, positionY, positionZ] = [
    settings.landscapePositionX.value,
    settings.landscapePositionY.value,
    settings.landscapePositionZ.value,
  ];
  const [rotationX, rotationY, rotationZ] = [
    settings.landscapeRotationX.value,
    settings.landscapeRotationY.value,
    settings.landscapeRotationZ.value,
  ];
  const raycastEnabled = settings.raycastEnabled.value;
  const raycastFirstHit = settings.raycastFirstHit.value;
  const raycastNear = settings.raycastNear.value;
  const raycastFar = settings.raycastFar.value;

  const layout = useLayoutStore((state) => state.landscapeLayout);

  useEffect(() => {
    if (layout) {
      setPosition(getLandscapeCenterPosition());
    }
  }, [layout, settings.openedDistrictHeight.value, scalar, positionX, positionY, positionZ]);

  // Subscribed so the effect re-applies settings if the raycaster is replaced.
  const currentRaycaster = useThree((state) => state.raycaster);
  const getThreeState = useThree((state) => state.get);

  useEffect(() => {
    // Read the raycaster from the store at effect time; it is mutable three.js state.
    const raycaster = getThreeState().raycaster;
    raycaster.near = raycastNear;
    raycaster.far = raycastFar;
    raycaster.firstHitOnly = raycastFirstHit;
    if (raycastEnabled) {
      raycaster.layers.enableAll();
    } else {
      raycaster.layers.disableAll();
    }
  }, [currentRaycaster, raycastEnabled, raycastFirstHit, raycastNear, raycastFar]);

  return (
    <group
      position={[position.x, position.y, position.z]}
      scale={scalar}
      rotation={[rotationX, rotationY, rotationZ]}
      onPointerDown={(e) => {
        if (e.button == MOUSE_MIDDLE_BUTTON) {
          e.stopPropagation();
          let pingedPoint = e.point.clone();
          // Positioning of instanced meshes works differently
          if (e.object.type === 'InstancedMesh2') {
            pingedPoint = e.object.localToWorld(pingedPoint);
          }
          pingPosition(pingedPoint);
          // Walk up the hierarchy to find the CodeCity group (which stores
          // applicationName in userData) so the Kubernetes diagram in the left panel can show a ping.
          interface NodeLike {
            userData?: Record<string, unknown>;
            parent: NodeLike | null;
          }
          let candidate: NodeLike | null = e.object as unknown as NodeLike;
          while (candidate) {
            const appName = candidate.userData?.applicationName as string | undefined;
            if (appName) {
              usePingStore.getState().addPing(appName);
              break;
            }
            candidate = candidate.parent;
          }
        }
      }}
    >
      {children}
    </group>
  );
}
