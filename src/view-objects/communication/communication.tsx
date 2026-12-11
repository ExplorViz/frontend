import { ThreeEvent } from '@react-three/fiber';
import useClickPreventionOnDoubleClick from 'explorviz-frontend/src/hooks/useClickPreventionOnDoubleClick';
import { useVisibilityServiceStore } from 'explorviz-frontend/src/stores/evolution/visibility-service';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { highlighterColor, useHighlights } from 'explorviz-frontend/src/collaboration/highlights';
import { addPopup } from 'explorviz-frontend/src/collaboration/popups';
import { getHoverColor } from 'explorviz-frontend/src/utils/city-rendering/hover-color';
import { isPointerPressed } from 'explorviz-frontend/src/utils/city-rendering/hover-events';
import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import CommunicationArrows from 'explorviz-frontend/src/view-objects/communication/communication-arrows';
import { createCommunicationGeometry } from 'explorviz-frontend/src/view-objects/communication/communication-geometry';
import { useCommunicationSettings } from 'explorviz-frontend/src/view-objects/communication/communication-settings';
import { mountCommunication } from 'explorviz-frontend/src/view-objects/communication/mounted-communications';
import { useCommunicationRoute } from 'explorviz-frontend/src/view-objects/communication/use-communication-route';

/** Opacity of bundled edges, so that bundles show how many edges they hold */
const BUNDLED_OPACITY = 0.8;

/**
 * An aggregated communication between two entities of the landscape: a tube
 * along its route, with arrow heads showing its direction unless it is bundled.
 */
export default function Communication({
  communication,
  layoutMap,
}: {
  communication: AggregatedCommunication;
  layoutMap: Map<string, BoxLayout>;
}) {
  const settings = useCommunicationSettings();
  const route = useCommunicationRoute(communication, layoutMap, settings);

  const renderDynamic = useVisibilityServiceStore((state) => state._evolutionModeRenderingConfiguration.renderDynamic);
  const layer = useVisualizationStore((state) => state.sceneLayers.Communication);

  // Direction colors are vertex colors, which the material color tints
  const directionColors = settings.enableEdgeColoring && !communication.isRecursive;
  const color = useCommunicationColor(communication, directionColors ? 'white' : settings.color, settings);
  const pointerHandlers = useCommunicationPointerHandlers(communication, settings.enableHoverEffects);

  const { startColor, endColor } = settings;
  const geometry = useMemo(() => {
    if (!route || communication.isRecursive) return undefined;
    return createCommunicationGeometry(
      route,
      directionColors
        ? {
            start: new THREE.Color(startColor),
            end: new THREE.Color(endColor),
            isBidirectional: communication.isBidirectional,
          }
        : undefined
    );
  }, [route, communication, directionColors, startColor, endColor]);
  useEffect(() => () => geometry?.dispose(), [geometry]);

  const meshRef = useRef<THREE.Mesh>(null);
  useEffect(() => {
    if (!meshRef.current || !route || communication.isRecursive) return;
    return mountCommunication(communication.id, { object: meshRef.current, curve: route.curve });
  }, [communication, route]);

  if (!renderDynamic || !route) return null;

  // Bundling has no room for communication of an entity with itself
  if (route.isBundled && route.start.equals(route.end)) return null;

  const name = `Communication between ${communication.sourceEntity.name} and ${communication.targetEntity.name}`;

  if (communication.isRecursive) {
    return (
      <mesh name={name} position={route.start} layers={layer} {...pointerHandlers}>
        <sphereGeometry args={[0.5]} />
        <meshBasicMaterial color={color} />
      </mesh>
    );
  }

  return (
    <mesh ref={meshRef} name={name} geometry={geometry} layers={layer} {...pointerHandlers}>
      <meshBasicMaterial
        // Vertex colors change the shader, which three.js does not recompile on its own
        key={directionColors ? 'direction-colors' : 'plain'}
        color={color}
        vertexColors={directionColors}
        transparent
        opacity={route.isBundled ? BUNDLED_OPACITY : 1}
      />
      {!route.isBundled && (
        <CommunicationArrows
          start={route.start}
          end={route.end}
          height={route.height}
          isBidirectional={communication.isBidirectional}
          color={settings.arrowColor}
          offset={settings.arrowOffset}
          width={settings.arrowWidth > 0 ? settings.arrowWidth + route.thickness / 2 : 0}
          layer={layer}
        />
      )}
    </mesh>
  );
}

/** The color of the communication: its highlighter's color when highlighted, set off when hovered. */
function useCommunicationColor(
  communication: AggregatedCommunication,
  baseColor: string,
  settings: { highlightedEntityColor?: THREE.Color; enableHoverEffects: boolean }
): THREE.Color {
  // The highlighted one of this communication and its base communications, if any
  const highlightedId = useHighlights((ids) =>
    [communication.id, ...communication.baseCommunications.map((base) => base.id)].find((id) => ids.has(id))
  );
  const highlighter = useHighlights(() => (highlightedId ? highlighterColor(highlightedId) : undefined));
  const isHovered = useVisualizationStore((state) => state.hoveredEntityId === communication.id);

  const { highlightedEntityColor, enableHoverEffects } = settings;
  return useMemo(() => {
    let result = new THREE.Color(baseColor);
    if (highlightedId !== undefined) {
      result = highlighter ? new THREE.Color(highlighter) : (highlightedEntityColor?.clone() ?? result);
    }
    return enableHoverEffects && isHovered ? getHoverColor(result) : result;
  }, [baseColor, highlightedId, highlighter, highlightedEntityColor, enableHoverEffects, isHovered]);
}

function useCommunicationPointerHandlers(communication: AggregatedCommunication, enableHoverEffects: boolean) {
  const setHoveredEntity = useVisualizationStore((state) => state.actions.setHoveredEntityId);

  const [onClick, onDoubleClick] = useClickPreventionOnDoubleClick(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      addPopup({
        entityId: communication.id,
        entity: communication,
        position: { x: event.clientX, y: event.clientY },
      });
    },
    () => {}
  );

  const hover = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (!isPointerPressed(event)) {
      setHoveredEntity(communication.id);
    }
  };

  return {
    onClick,
    onDoubleClick,
    ...(enableHoverEffects && {
      onPointerOver: hover,
      onPointerMove: hover,
      onPointerOut: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
        setHoveredEntity(null);
      },
    }),
  };
}
