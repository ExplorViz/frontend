import { Text } from '@react-three/drei';
import { useIsWithinCentroidDistance } from 'explorviz-frontend/src/stores/landscape/cluster-store';
import {
  minimizesClosedDistricts,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { getEntityDisplayName } from 'explorviz-frontend/src/utils/annotation-utils';
import { isDistrictOpen } from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import { District } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { getOpenDistrictLabelFontSize, truncateLabelToWidth } from 'explorviz-frontend/src/utils/layout/label-utils';
import { getLabelRotation } from 'explorviz-frontend/src/view-objects/utils/label-utils';
import gsap from 'gsap';
import { memo, Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import { useDistricts } from 'explorviz-frontend/src/utils/collaboration/districts';

function computeDistrictLabelPosition(
  placement: string,
  isOpen: boolean,
  layout: BoxLayout,
  openedDistrictHeight: number,
  closedDistrictHeight: number,
  labelOffset: number,
  districtLabelMargin: number
): THREE.Vector3 {
  const margin = districtLabelMargin / 2;
  const openedPosY = layout.positionY + openedDistrictHeight + labelOffset + 0.01;
  const closedPosY = layout.positionY + closedDistrictHeight + labelOffset + 0.01;
  switch (placement) {
    case 'top':
      return isOpen
        ? new THREE.Vector3(layout.center.x, openedPosY, layout.center.z - layout.depth / 2 + margin)
        : new THREE.Vector3(layout.center.x, closedPosY, layout.center.z);
    case 'bottom':
      return isOpen
        ? new THREE.Vector3(layout.center.x, openedPosY, layout.center.z + layout.depth / 2 - margin)
        : new THREE.Vector3(layout.center.x, closedPosY, layout.center.z);
    case 'left':
      return isOpen
        ? new THREE.Vector3(layout.center.x - layout.width / 2 + margin, openedPosY, layout.center.z)
        : new THREE.Vector3(layout.center.x, closedPosY, layout.center.z);
    case 'right':
      return isOpen
        ? new THREE.Vector3(layout.center.x + layout.width / 2 - margin, openedPosY, layout.center.z)
        : new THREE.Vector3(layout.center.x, closedPosY, layout.center.z);
    default:
      return new THREE.Vector3(0, 0, 0);
  }
}

// Memoized: rendered once per district, so a re-rendering city must not
// re-render every label.
export default memo(CityDistrictLabel);

function CityDistrictLabel({ district, layout }: { district: District; layout: BoxLayout }) {
  const { districtLabelMargin, labelDistanceThreshold, enableClustering } = useUserSettingsStore(
    useShallow((state) => ({
      districtLabelMargin: state.visualizationSettings.districtLabelMargin.value,
      labelDistanceThreshold: state.visualizationSettings.labelDistanceThreshold.value,
      enableClustering: state.visualizationSettings.enableClustering.value,
    }))
  );

  const isOpen = useDistricts((districts) => isDistrictOpen(district.id, districts.closedDistrictIds));

  // A minimized district is sized for a label in the font size of an open one
  const isMinimized = useEntityFilteringStore(minimizesClosedDistricts) && !isOpen;

  const fontSize =
    isOpen || isMinimized
      ? getOpenDistrictLabelFontSize(districtLabelMargin)
      : Math.max(layout.width * 0.1, getOpenDistrictLabelFontSize(districtLabelMargin));

  // Larger labels of larger districts should be visible from a greater distance
  const sizeMultiplier = 1.0 + layout.area / 100000.0 + fontSize / 10.0;
  const adjustedThreshold = labelDistanceThreshold * sizeMultiplier;

  const isWithinDistance = useIsWithinCentroidDistance(district.id, adjustedThreshold, !enableClustering);

  if (!isWithinDistance) {
    return null;
  }

  // The text waits for its font in a boundary of its own (see CityFoundation).
  return (
    <Suspense>
      <CityDistrictLabelContent district={district} layout={layout} isOpen={isOpen} fontSize={fontSize} />
    </Suspense>
  );
}

function CityDistrictLabelContent({
  district,
  layout,
  isOpen,
  fontSize,
}: {
  district: District;
  layout: BoxLayout;
  isOpen: boolean;
  fontSize: number;
}) {
  const {
    labelOffset,
    districtTextColor,
    closedDistrictHeight,
    openedDistrictHeight,
    districtLabelMargin,
    districtPadding,
    enableAnimations,
    animationDuration,
    districtLabelPlacement,
  } = useUserSettingsStore(
    useShallow((state) => ({
      labelOffset: state.visualizationSettings.labelOffset.value,
      districtTextColor: state.visualizationSettings.districtTextColor.value,
      closedDistrictHeight: state.visualizationSettings.closedDistrictHeight.value,
      openedDistrictHeight: state.visualizationSettings.openedDistrictHeight.value,
      districtLabelMargin: state.visualizationSettings.districtLabelMargin.value,
      districtPadding: state.visualizationSettings.districtPadding.value,
      enableAnimations: state.visualizationSettings.enableAnimations.value,
      animationDuration: state.visualizationSettings.animationDuration.value,
      districtLabelPlacement: state.visualizationSettings.districtLabelPlacement.value,
    }))
  );

  const sceneLayers = useVisualizationStore((state) => state.sceneLayers);

  // Computed synchronously (not a zero-vector) because this component can
  // mount/unmount as the label crosses the semantic zoom distance threshold;
  // starting from the real target position avoids an animated "pop in from
  // the origin" every time the label becomes eligible again.
  const [labelPosition, setLabelPosition] = useState<THREE.Vector3>(() =>
    computeDistrictLabelPosition(
      districtLabelPlacement,
      isOpen,
      layout,
      openedDistrictHeight,
      closedDistrictHeight,
      labelOffset,
      districtLabelMargin
    )
  );

  useEffect(() => {
    const target = computeDistrictLabelPosition(
      districtLabelPlacement,
      isOpen,
      layout,
      openedDistrictHeight,
      closedDistrictHeight,
      labelOffset,
      districtLabelMargin
    );

    if (labelPosition.x === target.x && labelPosition.y === target.y && labelPosition.z === target.z) {
      return;
    }

    if (enableAnimations) {
      const values = {
        x: labelPosition.x,
        y: labelPosition.y,
        z: labelPosition.z,
      };
      gsap.to(values, {
        x: target.x,
        y: target.y,
        z: target.z,
        duration: animationDuration,
        onUpdate: () => {
          setLabelPosition(new THREE.Vector3(values.x, values.y, values.z));
        },
      });
    } else {
      setLabelPosition(target.clone());
    }
  }, [
    isOpen,
    enableAnimations,
    animationDuration,
    districtLabelPlacement,
    layout,
    openedDistrictHeight,
    closedDistrictHeight,
    labelOffset,
    districtLabelMargin,
  ]);

  // Shorten labels that would otherwise overflow the district. The label runs
  // along the side given by the label placement, i.e., along the depth if it
  // is placed left or right (rotated label).
  const availableLabelWidth =
    (districtLabelPlacement === 'left' || districtLabelPlacement === 'right' ? layout.depth : layout.width) -
    2 * districtPadding;
  const displayName = getEntityDisplayName(district.name, district.id);
  // Everything after the name (e.g., annotation icon) is always kept
  const labelSuffix = displayName.substring(district.name.length);
  const labelText = truncateLabelToWidth(district.name, labelSuffix, fontSize, availableLabelWidth);

  return (
    <Text
      layers={sceneLayers.Label}
      color={districtTextColor}
      name={'City district label of ' + district.name}
      position={labelPosition}
      rotation={getLabelRotation(districtLabelPlacement)}
      fontSize={fontSize}
      raycast={() => null}
    >
      {labelText}
    </Text>
  );
}
