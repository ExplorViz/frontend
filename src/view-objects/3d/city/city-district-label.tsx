import { Text } from '@react-three/drei';
import { useHighlights } from 'explorviz-frontend/src/collaboration/highlights';
import { countBuildingsInDistrict, getDistrictLabelName } from 'explorviz-frontend/src/semantic-zoom/label-geometry';
import { useLabelFade } from 'explorviz-frontend/src/semantic-zoom/label-fade';
import { useLabelVisible } from 'explorviz-frontend/src/semantic-zoom/labels';
import { useIsZoomCollapsed, useRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import {
  minimizesClosedDistricts,
  useEntityFilteringStore,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { getEntityDisplayName } from 'explorviz-frontend/src/utils/city-rendering/entity-display-name';
import { isDistrictOpen } from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import { District } from 'explorviz-frontend/src/schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import {
  computeDistrictLabelPosition,
  getDistrictLabelFontSize,
  getLabelRotation,
  runsAlongDepth,
  truncateLabelToWidth,
} from 'explorviz-frontend/src/utils/layout/label-utils';
import gsap from 'gsap';
import { memo, Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';

// Memoized: rendered once per District, so a re-rendering City must not
// re-render every label.
export default memo(CityDistrictLabel);

function CityDistrictLabel({ district, layout }: { district: District; layout: BoxLayout }) {
  const { districtLabelMargin, enableSemanticZoom, labelFadeDuration, showCollapsedDistrictSummary } =
    useUserSettingsStore(
      useShallow((state) => ({
        districtLabelMargin: state.visualizationSettings.districtLabelMargin.value,
        enableSemanticZoom: state.visualizationSettings.enableSemanticZoom.value,
        labelFadeDuration: state.visualizationSettings.labelFadeDuration.value,
        showCollapsedDistrictSummary: state.visualizationSettings.showCollapsedDistrictSummary.value,
      }))
    );

  // As drawn: a District collapsed by zoom carries its label like a closed one.
  const isOpen = useRenderedDistricts((districts) => isDistrictOpen(district.id, districts.closedDistrictIds));
  const isZoomCollapsed = useIsZoomCollapsed(district.id);

  // A minimized district is sized for a label in the font size of an open one
  const isMinimized = useEntityFilteringStore(minimizesClosedDistricts) && !isOpen;
  const fontSize = getDistrictLabelFontSize(isOpen, isMinimized, layout.width, districtLabelMargin);

  // Hovered and highlighted labels are always shown; otherwise semantic zoom
  // decides (readable, not covered by a more important label, not around the
  // camera), or, without it, the label is always shown.
  const isPinned = useVisualizationStore((state) => state.hoveredEntityId === district.id);
  const isHighlighted = useHighlights((ids) => ids.has(district.id));
  const isShownByZoom = useLabelVisible(district.id, enableSemanticZoom);
  const shown = !enableSemanticZoom || isPinned || isHighlighted || isShownByZoom;
  const fade = useLabelFade(shown, enableSemanticZoom ? labelFadeDuration : 0);

  // A District collapsed by zoom tells how much it hides.
  const buildingCount = useModelStore((state) =>
    enableSemanticZoom && showCollapsedDistrictSummary && isZoomCollapsed
      ? countBuildingsInDistrict(district.id, state.districts)
      : undefined
  );

  if (!fade.rendered) {
    return null;
  }

  // The text waits for its font in a boundary of its own (see CityFoundation).
  return (
    <Suspense>
      <CityDistrictLabelContent
        district={district}
        layout={layout}
        isOpen={isOpen}
        fontSize={fontSize}
        buildingCount={buildingCount}
        textRef={fade.textRef}
      />
    </Suspense>
  );
}

function CityDistrictLabelContent({
  district,
  layout,
  isOpen,
  fontSize,
  buildingCount,
  textRef,
}: {
  district: District;
  layout: BoxLayout;
  isOpen: boolean;
  fontSize: number;
  /** Shown after the name while the District is collapsed by zoom. */
  buildingCount: number | undefined;
  textRef: ReturnType<typeof useLabelFade>['textRef'];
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

  // Computed synchronously (not a zero-vector) because this component mounts
  // and unmounts as semantic zoom shows and hides the label; starting from the
  // real target position avoids an animated "pop in from the origin" every
  // time the label comes back.
  const [labelPosition, setLabelPosition] = useState<THREE.Vector3>(() => {
    const { x, y, z } = computeDistrictLabelPosition(
      districtLabelPlacement,
      isOpen,
      layout,
      openedDistrictHeight,
      closedDistrictHeight,
      labelOffset,
      districtLabelMargin
    );
    return new THREE.Vector3(x, y, z);
  });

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
      setLabelPosition(new THREE.Vector3(target.x, target.y, target.z));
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
    (runsAlongDepth(districtLabelPlacement) ? layout.depth : layout.width) - 2 * districtPadding;
  const displayName = getEntityDisplayName(district.name, district.id);
  // Everything after the name (the number of Buildings, an annotation icon) is always kept
  const labelSuffix = getDistrictLabelName('', buildingCount) + displayName.substring(district.name.length);
  const labelText = truncateLabelToWidth(district.name, labelSuffix, fontSize, availableLabelWidth);

  return (
    <Text
      ref={textRef}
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
