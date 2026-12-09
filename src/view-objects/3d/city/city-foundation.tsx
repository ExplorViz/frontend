import { Text } from '@react-three/drei';
import { ThreeEvent } from '@react-three/fiber';
import useClickPreventionOnDoubleClick from 'explorviz-frontend/src/hooks/useClickPreventionOnDoubleClick';
import { addPopup } from 'explorviz-frontend/src/utils/collaboration/popups';
import {
  minimizesClosedCities,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { useHighlights } from 'explorviz-frontend/src/utils/collaboration/highlights';
import { getEntityDisplayName } from 'explorviz-frontend/src/utils/annotation-utils';
import * as EntityManipulation from 'explorviz-frontend/src/utils/city-rendering/entity-manipulation';
import { getHighlightingColorForEntity } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { emitContextMenuFromWorld } from 'explorviz-frontend/src/utils/context-menu-bridge';
import calculateColorBrightness from 'explorviz-frontend/src/utils/helpers/threejs-helpers';
import { City } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import {
  getCityLabelFontSize,
  getMinimizedCityLabelFontSize,
  MIN_CITY_LABEL_MARGIN,
} from 'explorviz-frontend/src/utils/layout/label-utils';
import { getLabelRotation } from 'explorviz-frontend/src/view-objects/utils/label-utils';
import { gsap } from 'gsap';
import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';

const CYLINDER_HEIGHT_MULTIPLIER = 4;
// The share of a closed city's block that its name may span before it wraps
const CLOSED_LABEL_WIDTH_SHARE = 0.9;

/**
 * The foundation of a city. A closed city is shown as its foundation alone,
 * raised to a block that carries the city's name in its middle.
 */
export default function CityFoundation({
  city,
  layout,
  isClosed = false,
}: {
  city: City;
  layout: BoxLayout;
  isClosed?: boolean;
}) {
  const [foundationPosition, setFoundationPosition] = useState<THREE.Vector3>(
    new THREE.Vector3(layout.width / 2, layout.positionY, layout.depth / 2)
  );

  const sceneLayers = useVisualizationStore((state) => state.sceneLayers);
  // A minimized city is sized for a label in the usual font size of a city
  const isMinimized = useEntityFilteringStore(minimizesClosedCities) && isClosed;

  useEffect(() => {
    if (enableAnimations) {
      const gsapValues = {
        positionX: foundationPosition.x,
        positionY: foundationPosition.y,
        positionZ: foundationPosition.z,
      };
      gsap.to(gsapValues, {
        positionX: layout.width / 2,
        positionY: layout.center.y,
        positionZ: layout.depth / 2,
        duration: 0.25,
        onUpdate: () => {
          setFoundationPosition(new THREE.Vector3(gsapValues.positionX, gsapValues.positionY, gsapValues.positionZ));
        },
      });
    } else {
      const target = new THREE.Vector3(layout.width / 2, layout.center.y, layout.depth / 2);
      if (!foundationPosition.equals(target)) {
        setFoundationPosition(target);
      }
    }
  }, [layout.width, layout.positionY, layout.depth]);

  // The set while highlighted, so that a takeover (a new color) re-renders too.
  const isHighlighted = useHighlights((ids) => (ids.has(city.id) ? ids : undefined)) !== undefined;
  const { isHovered, setHoveredEntityId } = useVisualizationStore(
    useShallow((state) => ({
      isHovered: state.hoveredEntityId === city.id,
      setHoveredEntityId: state.actions.setHoveredEntityId,
    }))
  );

  const {
    cityLabelMargin,
    labelOffset,
    castShadows,
    enableAnimations,
    enableHoverEffects,
    foundationColor,
    cityColorOverrides,
    cityGeometryOverrides,
    foundationTextColor,
    districtLabelPlacement,
    entityOpacity,
    closedDistrictHeight,
  } = useUserSettingsStore(
    useShallow((state) => ({
      cityLabelMargin: state.visualizationSettings.cityLabelMargin.value,
      labelOffset: state.visualizationSettings.labelOffset.value,
      castShadows: state.visualizationSettings.castShadows.value,
      enableAnimations: state.visualizationSettings.enableAnimations.value,
      foundationColor: state.visualizationSettings.foundationColor.value,
      cityColorOverrides: state.visualizationSettings.cityColorOverrides,
      cityGeometryOverrides: state.visualizationSettings.cityGeometryOverrides,
      enableHoverEffects: state.visualizationSettings.enableHoverEffects.value,
      foundationTextColor: state.visualizationSettings.foundationTextColor.value,
      districtLabelPlacement: state.visualizationSettings.districtLabelPlacement.value,
      entityOpacity: state.visualizationSettings.entityOpacity.value,
      closedDistrictHeight: state.visualizationSettings.closedDistrictHeight.value,
    }))
  );

  const handleOnPointerOver = (event: any) => {
    event.stopPropagation();
    setHoveredEntityId(city.id);
  };

  const handleOnPointerOut = (event: any) => {
    event.stopPropagation();
    setHoveredEntityId(null);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    addPopup({
      entityId: city.id,
      entity: city,
      position: {
        x: event.clientX,
        y: event.clientY,
      },
    });
  };

  const handleDoubleClick = (/*event: any*/) => {
    if (isClosed) {
      EntityManipulation.openCity(city.id);
    } else {
      EntityManipulation.closeCity(city.id);
    }
  };

  const handleRightClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    emitContextMenuFromWorld({ kind: 'city', cityId: city.id }, event.nativeEvent);
  };

  const [handleClickWithPrevent, handleDoubleClickWithPrevent, handleRightClickWithPrevent] =
    useClickPreventionOnDoubleClick(handleClick, handleDoubleClick, {
      onRightClick: handleRightClick,
    });

  const computeColor = () => {
    const colorOverride = cityColorOverrides.value.modelType[city.type];

    const baseColor = isHighlighted
      ? getHighlightingColorForEntity(city.id)
      : colorOverride
        ? new THREE.Color(colorOverride)
        : new THREE.Color(foundationColor);

    if (enableHoverEffects && isHovered) {
      return calculateColorBrightness(baseColor, 1.1);
    } else {
      return baseColor;
    }
  };

  const meshPosition = foundationPosition.clone(); // Center around city's position

  const meshScale: [number, number, number] = [layout.width, layout.height, layout.depth];

  const isEmpty = city.districtIds.length === 0 && city.buildingIds.length === 0;

  // Geometry overrides should only be applied to empty cities since internal city layout relies on box layout
  const geometryOverride = isEmpty ? cityGeometryOverrides.value.modelType[city.type] : undefined;

  if (geometryOverride === 'Cylinder') {
    // Round primitives default to radius 1 (diameter 2); multiply by 0.5 to match BoxGeometry's 1x1 footprint
    meshScale[0] *= 0.5;
    meshScale[1] *= CYLINDER_HEIGHT_MULTIPLIER;
    meshScale[2] *= 0.5;

    // Match base position of scaled cylinder to base of regular foundations
    meshPosition.y += layout.height * (CYLINDER_HEIGHT_MULTIPLIER * 0.5 - 0.5);
  } else if (isClosed) {
    // Raised as high as a closed district on the foundation would be
    meshScale[1] += closedDistrictHeight;
    meshPosition.y += closedDistrictHeight / 2;
  }

  // The label is a child of the foundation mesh, so it is removed together with
  // it. The mesh can be scaled non-uniformly, which would distort the label.
  // Therefore, the label is wrapped in a group with the inverse of the final
  // mesh scale (i.e., after the geometry adjustments above), and its position
  // is given in unscaled world units relative to the center of the mesh.
  const inverseScale: [number, number, number] = [
    meshScale[0] === 0 ? 1 : 1 / meshScale[0],
    meshScale[1] === 0 ? 1 : 1 / meshScale[1],
    meshScale[2] === 0 ? 1 : 1 / meshScale[2],
  ];

  // Half of the actual (scaled) mesh height, i.e., the top of the foundation
  const halfMeshHeight = meshScale[1] / 2;

  // The label runs along the depth of the city when it is placed at the left or right
  const labelLength =
    districtLabelPlacement === 'left' || districtLabelPlacement === 'right' ? layout.depth : layout.width;

  const getLabelPosition = (): [number, number, number] => {
    const halfMargin = cityLabelMargin / 2;
    const y = halfMeshHeight + labelOffset + 0.01 * layout.height;
    if (isClosed) {
      return [0, y, 0];
    }
    switch (districtLabelPlacement) {
      case 'top':
        return [0, y, -layout.depth / 2 + halfMargin];
      case 'left':
        return [-layout.width / 2 + halfMargin, y, 0];
      case 'right':
        return [layout.width / 2 - halfMargin, y, 0];
      case 'bottom':
      default:
        return [0, y, layout.depth / 2 - halfMargin];
    }
  };

  return (
    <mesh
      layers={sceneLayers.Foundation}
      castShadow={castShadows}
      name={'Foundation of ' + city.name}
      scale={meshScale}
      position={meshPosition}
      userData={{ explorvizEntity: { type: 'city', entityId: city.id } }}
      onClick={handleClickWithPrevent}
      onContextMenu={handleRightClickWithPrevent}
      onDoubleClick={handleDoubleClickWithPrevent}
      {...(enableHoverEffects && {
        onPointerOver: handleOnPointerOver,
        onPointerOut: handleOnPointerOut,
      })}
    >
      {geometryOverride === 'Cylinder' ? (
        <meshStandardMaterial color={computeColor()} transparent={entityOpacity < 1.0} opacity={entityOpacity} />
      ) : (
        <meshBasicMaterial color={computeColor()} transparent={entityOpacity < 1.0} opacity={entityOpacity} />
      )}
      {geometryOverride === 'Cylinder' ? <cylinderGeometry /> : <boxGeometry />}
      {/* In its own Suspense boundary: the first text to mount waits for its
          font. Without a boundary that suspends the whole scene, and whatever
          was mounting along with it (a label per building of a new landscape)
          is rendered again once the font is there. */}
      {(isClosed || cityLabelMargin > MIN_CITY_LABEL_MARGIN) && (
        <Suspense>
          <group scale={inverseScale}>
            <Text
              layers={sceneLayers.Label}
              color={foundationTextColor}
              outlineColor={'white'}
              position={getLabelPosition()}
              rotation={getLabelRotation(districtLabelPlacement)}
              fontSize={
                isMinimized
                  ? getMinimizedCityLabelFontSize(cityLabelMargin)
                  : isClosed
                    ? Math.max(labelLength * 0.1, getCityLabelFontSize(cityLabelMargin))
                    : getCityLabelFontSize(cityLabelMargin)
              }
              maxWidth={isClosed && !isMinimized ? CLOSED_LABEL_WIDTH_SHARE * labelLength : undefined}
              textAlign="center"
              raycast={() => null}
            >
              {getEntityDisplayName(city.name, city.id)}
            </Text>
          </group>
        </Suspense>
      )}
    </mesh>
  );
}
