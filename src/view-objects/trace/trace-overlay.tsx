import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { getRenderedDistricts, useRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useTraceOverlayStore } from 'explorviz-frontend/src/stores/trace-overlay-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { isCityClosed } from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import {
  findFirstEntityWithOpenedParent,
  getCommunicationPointOfEntity,
} from 'explorviz-frontend/src/utils/city-rendering/communication-layouter';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { DirectedCommunication, findDirectedCommunication } from 'explorviz-frontend/src/utils/trace/trace-edges';
import { describeOrigin, TRACE_ENTRY_COLOR } from 'explorviz-frontend/src/utils/trace/trace-origin';
import { getMountedCommunication } from 'explorviz-frontend/src/view-objects/communication/mounted-communications';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

const noRaycast = () => null;

/** Seconds a pulse takes along a call. */
const PULSE_DURATION = 1.4;

/** A point on the shown entity where markers sit: the top of its box, in landscape coordinates. */
function getMarkerPoint(shownEntityId: string, layoutMap: Map<string, BoxLayout>): THREE.Vector3 | undefined {
  const point = getCommunicationPointOfEntity(shownEntityId, layoutMap);
  const layout = useLayoutStore.getState().getLayout(shownEntityId);
  if (!point || !layout) return undefined;

  const isCity = useModelStore.getState().cities[shownEntityId] !== undefined;
  // A closed City's communication point already is on top of it
  if (!isCity || !isCityClosed(shownEntityId, getRenderedDistricts().closedCityIds)) {
    point.y += layout.height / 2;
  }
  return point;
}

function getMarkerRadius(shownEntityId: string, unit: number): number {
  const layout = useLayoutStore.getState().getLayout(shownEntityId);
  const size = layout ? Math.max(layout.width, layout.depth) : 0;
  return Math.max(size * 0.6, unit * 0.6);
}

/** The curve a call runs along, in landscape coordinates, from caller to callee. */
type CallPath = { getPoint(t: number, target: THREE.Vector3): THREE.Vector3; isVisible(): boolean };

/** The path of a call along the drawn communication, or straight between the points if it is not drawn. */
function communicationPath(directed: DirectedCommunication | undefined, from?: THREE.Vector3, to?: THREE.Vector3) {
  const line = from && to ? new THREE.LineCurve3(from, to) : undefined;
  const path: CallPath = {
    getPoint(t, target) {
      const mounted = directed && getMountedCommunication(directed.communication.id);
      if (mounted?.object.visible) {
        mounted.curve.getPointAt(directed?.reverse ? 1 - t : t, target);
        return target.applyMatrix4(mounted.object.matrix);
      }
      return line ? line.getPointAt(t, target) : target.set(0, 0, 0);
    },
    isVisible() {
      const mounted = directed && getMountedCommunication(directed.communication.id);
      return Boolean(mounted?.object.visible) || line !== undefined;
    },
  };
  return path;
}

/**
 * What the Trace Player shows over the city for the open trace (see `useTraceOverlayStore`):
 * - where the trace enters the landscape, and its caller from outside if there is one,
 * - a pulse running along the call to the selected span, from its caller.
 */
export default function TraceOverlay({ layoutMap }: { layoutMap: Map<string, BoxLayout> }) {
  const entry = useTraceOverlayStore((state) => state.entry);
  const step = useTraceOverlayStore((state) => state.step);

  const closedDistrictIds = useRenderedDistricts((districts) => districts.closedDistrictIds);
  const closedCityIds = useRenderedDistricts((districts) => districts.closedCityIds);
  const communications = useModelStore((state) => state.aggregatedCommunications);
  const landscapeLayout = useLayoutStore((state) => state.landscapeLayout);

  const currentColor = useUserSettingsStore((state) => state.visualizationSettings.highlightedEntityColor.value);
  const layers = useVisualizationStore((state) => state.sceneLayers);

  // Sizes follow the size of the landscape, so the overlay reads the same for small and large ones
  const unit = THREE.MathUtils.clamp((landscapeLayout?.width ?? 100) / 100, 0.5, 5);

  const scene = useMemo(() => {
    if (!entry) return undefined;
    const shown = (entityId: string) => findFirstEntityWithOpenedParent(entityId);
    const allCommunications = Object.values(communications);

    const entryShownId = entry.entityId && shown(entry.entityId);
    const entryPoint = entryShownId ? getMarkerPoint(entryShownId, layoutMap) : undefined;
    const externalPoint = entryPoint?.clone().add(new THREE.Vector3(0, unit * 12, 0));

    const calleeShownId = step && shown(step.calleeEntityId);
    const callerShownId = step?.callerEntityId && shown(step.callerEntityId);
    const hasCaller = callerShownId && calleeShownId && callerShownId !== calleeShownId;
    const calleePoint = calleeShownId ? getMarkerPoint(calleeShownId, layoutMap) : undefined;
    const callerPoint = hasCaller ? getMarkerPoint(callerShownId, layoutMap) : undefined;
    const stepCommunication = hasCaller
      ? findDirectedCommunication(callerShownId, calleeShownId, allCommunications)
      : undefined;

    let pulsePath: CallPath | undefined;
    if (step?.isEntry && entry.isExternal && externalPoint && entryPoint) {
      pulsePath = communicationPath(undefined, externalPoint, entryPoint);
    } else if (hasCaller) {
      pulsePath = communicationPath(stepCommunication, callerPoint, calleePoint);
    }

    return { entryShownId, entryPoint, externalPoint, pulsePath };
    // The shown entities change with closed Districts and Cities, and the layout with the landscape
  }, [entry, step, communications, layoutMap, closedDistrictIds, closedCityIds, unit]);

  if (!entry || !scene) return null;

  const origin = entry.origin && describeOrigin(entry.origin);
  const entryLabel = entry.isExternal ? (origin ?? 'External caller') : 'Trace starts here';

  return (
    <group name="Trace overlay">
      {scene.entryPoint && scene.entryShownId && (
        <>
          <Ring
            position={scene.entryPoint}
            radius={getMarkerRadius(scene.entryShownId, unit)}
            color={TRACE_ENTRY_COLOR}
            layer={layers.Communication}
          />
          {scene.externalPoint && (
            <ExternalCall
              from={scene.externalPoint}
              to={scene.entryPoint}
              isExternal={entry.isExternal}
              label={entryLabel}
              color={TRACE_ENTRY_COLOR}
              unit={unit}
              layers={layers}
            />
          )}
        </>
      )}

      {scene.pulsePath && (
        <Pulse path={scene.pulsePath} color={currentColor} radius={unit * 0.45} layer={layers.Communication} />
      )}
    </group>
  );
}

/** A flat ring around the top of an entity. */
function Ring({
  position,
  radius,
  color,
  layer,
}: {
  position: THREE.Vector3;
  radius: number;
  color: string;
  layer: number;
}) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} layers={layer} raycast={noRaycast}>
      <ringGeometry args={[radius, radius * 1.25, 48]} />
      <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.9} toneMapped={false} />
    </mesh>
  );
}

/**
 * The beam above the entry of the trace: from its caller outside the landscape down to the entity,
 * or, if the trace starts inside the entity, a marker that is visible from afar.
 */
function ExternalCall({
  from,
  to,
  isExternal,
  label,
  color,
  unit,
  layers,
}: {
  from: THREE.Vector3;
  to: THREE.Vector3;
  isExternal: boolean;
  label: string;
  color: string;
  unit: number;
  layers: { Communication: number; Label: number };
}) {
  const length = from.distanceTo(to);
  const middle = from.clone().add(to).multiplyScalar(0.5);
  const arrowPosition = from.clone().lerp(to, 0.55);

  return (
    <group>
      <mesh position={middle} layers={layers.Communication} raycast={noRaycast}>
        <cylinderGeometry args={[unit * 0.12, unit * 0.12, length, 8]} />
        <meshBasicMaterial color={color} transparent opacity={isExternal ? 0.85 : 0.35} toneMapped={false} />
      </mesh>
      {isExternal && (
        <>
          <mesh position={arrowPosition} rotation={[Math.PI, 0, 0]} layers={layers.Communication} raycast={noRaycast}>
            <coneGeometry args={[unit * 0.5, unit * 1.2, 12]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
          <mesh position={from} layers={layers.Communication} raycast={noRaycast}>
            <octahedronGeometry args={[unit * 1.1]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </>
      )}
      <Billboard position={from.clone().add(new THREE.Vector3(0, unit * (isExternal ? 2.2 : 1), 0))}>
        <Text
          fontSize={unit * 1.3}
          color={color}
          outlineWidth={unit * 0.08}
          outlineColor="white"
          anchorY="bottom"
          maxWidth={unit * 40}
          textAlign="center"
          layers={layers.Label}
          raycast={noRaycast}
        >
          {label}
        </Text>
      </Billboard>
    </group>
  );
}

/** A sphere running along the call to the selected span, from caller to callee, again and again. */
function Pulse({ path, color, radius, layer }: { path: CallPath; color: string; radius: number; layer: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const start = useRef<number | null>(null);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    start.current ??= clock.elapsedTime;
    const t = ((clock.elapsedTime - start.current) % PULSE_DURATION) / PULSE_DURATION;
    mesh.visible = path.isVisible();
    path.getPoint(THREE.MathUtils.smootherstep(t, 0, 1), mesh.position);
    mesh.scale.setScalar(1 + 0.4 * Math.sin(t * Math.PI));
  });

  return (
    <mesh ref={ref} layers={layer} raycast={noRaycast} renderOrder={1}>
      <sphereGeometry args={[radius, 16, 12]} />
      <meshBasicMaterial color={color} toneMapped={false} depthTest={false} transparent />
    </mesh>
  );
}
