import { extend, ThreeEvent } from '@react-three/fiber';
import { InstancedMesh2 } from '@three.ez/instanced-mesh';
import { getDistricts } from 'explorviz-frontend/src/collaboration/districts';
import { useHighlights } from 'explorviz-frontend/src/collaboration/highlights';
import { addPopup } from 'explorviz-frontend/src/collaboration/popups';
import useClickPreventionOnDoubleClick from 'explorviz-frontend/src/hooks/useClickPreventionOnDoubleClick';
import { City, TypeOfAnalysis } from 'explorviz-frontend/src/schemes/flat-landscape';
import { useRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';
import { isOnlyZoomCollapsed, zoomIntoDistrict } from 'explorviz-frontend/src/semantic-zoom/zoom-into-district';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useVisibilityServiceStore } from 'explorviz-frontend/src/stores/evolution/visibility-service';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { isDistrictOpen } from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import { filterDistrictIdsForCity } from 'explorviz-frontend/src/utils/city-rendering/district-tree';
import * as EntityManipulation from 'explorviz-frontend/src/utils/city-rendering/entity-manipulation';
import { isDistrictVisible } from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import { getHighlightingColorForEntity } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { getHoverColor } from 'explorviz-frontend/src/utils/city-rendering/hover-color';
import { isPointerPressed } from 'explorviz-frontend/src/utils/city-rendering/hover-events';
import { emitContextMenuFromWorld } from 'explorviz-frontend/src/utils/context-menu/context-menu-bridge';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { useSharedEntityVisibilityContext } from 'explorviz-frontend/src/view-objects/city/entity-visibility-context';
import gsap from 'gsap';
import { forwardRef, useCallback, useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { useShallow } from 'zustand/react/shallow';

// add InstancedMesh2 to the jsx catalog i.e use it as a jsx component
extend({ InstancedMesh2 });

interface Args {
  districtIds: string[];
  layoutMap: Map<string, BoxLayout>;
  city: City;
}

function killAllTweens(tweens: Map<string, gsap.core.Tween>) {
  tweens.forEach((tween) => tween.kill());
  tweens.clear();
}

// eslint-disable-next-line
const CityDistricts = forwardRef<InstancedMesh2, Args>(({ districtIds, layoutMap, city }, ref) => {
  const geometry = useRef<BoxGeometry>(new BoxGeometry());
  const material = useRef<MeshLambertMaterial>(new MeshLambertMaterial());

  const instanceIdToDistrictId = useMemo(() => new Map<number, string>(), []);
  const districtIdToInstanceId = useMemo(() => new Map<string, number>(), []);

  const meshRef = useRef<InstancedMesh2 | null>(null);

  const activeTweens = useRef(new Map<string, gsap.core.Tween>());

  useEffect(() => {
    const tweens = activeTweens.current;
    return () => killAllTweens(tweens);
  }, []);

  const closedDistrictIds = useRenderedDistricts((districts) => districts.closedDistrictIds);
  const highlightedEntityIds = useHighlights((ids) => ids);
  // The hovered entity is read where it is needed instead of subscribed to: see the effect on hovering below.
  const setHoveredEntity = useVisualizationStore((state) => state.actions.setHoveredEntityId);

  const visibilityContext = useSharedEntityVisibilityContext();

  // One instance for every District of the City, drawn or not: closing a
  // District (by the user or by semantic zoom) hides the Districts in it, and
  // an instance set that stays the same lets that animate instead of
  // rebuilding the mesh.
  const instanceDistrictIds = useMemo(
    () => filterDistrictIdsForCity(city.id, city.allContainedDistrictIds),
    [city.id, city.allContainedDistrictIds]
  );
  const drawnDistrictIds = useMemo(() => new Set(districtIds), [districtIds]);
  const isDrawn = useCallback(
    (districtId: string) =>
      drawnDistrictIds.has(districtId) && isDistrictVisible(districtId, visibilityContextRef.current),
    [drawnDistrictIds]
  );

  const visibilityContextRef = useRef(visibilityContext);
  visibilityContextRef.current = visibilityContext;

  const {
    castShadows,
    closedDistrictHeight,
    districtRootLevelColor,
    districtDeepestLevelColor,
    districtColorOverrides,
    enableAnimations,
    enableHoverEffects,
    highlightedEntityColor,
    openedDistrictHeight,
    addedDistrictColor,
    removedDistrictColor,
    unchangedDistrictColor,
    animationDuration,
    entityOpacity,
  } = useUserSettingsStore(
    useShallow((state) => ({
      castShadows: state.visualizationSettings.castShadows.value,
      highlightedEntityColor: state.visualizationSettings.highlightedEntityColor.value,
      districtRootLevelColor: state.visualizationSettings.districtRootLevelColor.value,
      districtDeepestLevelColor: state.visualizationSettings.districtDeepestLevelColor.value,
      districtColorOverrides: state.visualizationSettings.districtColorOverrides,
      closedDistrictHeight: state.visualizationSettings.closedDistrictHeight.value,
      openedDistrictHeight: state.visualizationSettings.openedDistrictHeight.value,
      enableAnimations: state.visualizationSettings.enableAnimations.value,
      enableHoverEffects: state.visualizationSettings.enableHoverEffects.value,
      addedDistrictColor: state.visualizationSettings.addedDistrictColor.value,
      removedDistrictColor: state.visualizationSettings.removedDistrictColor.value,
      unchangedDistrictColor: state.visualizationSettings.unchangedDistrictColor.value,
      animationDuration: state.visualizationSettings.animationDuration.value,
      entityOpacity: state.visualizationSettings.entityOpacity.value,
    }))
  );

  const { heatmapActive, selectedBuildingMetric } = useHeatmapStore(
    useShallow((state) => ({
      heatmapActive: state.isActive(),
      selectedBuildingMetric: state.getSelectedBuildingMetric(),
    }))
  );

  const { evoConfig } = useVisibilityServiceStore(
    useShallow((state) => ({
      evoConfig: state._evolutionModeRenderingConfiguration,
    }))
  );

  const _selectedCommits = useCommitTreeStateStore((state) => state._selectedCommits);
  const currentSelectedRepo = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);

  const isDiffMode = (_selectedCommits.get(currentSelectedRepo)?.length || 0) === 2;

  const sceneLayers = useVisualizationStore((state) => state.sceneLayers);

  const districts = useModelStore((state) => state.districts);

  const computeColor = useCallback(
    (districtId: string) => {
      const district = districts[districtId];
      if (!district) return new Color('white');

      if (heatmapActive) {
        return new Color('white');
      }

      if ((isDiffMode || evoConfig.renderOnlyDifferences) && district.commitComparison) {
        if (district.commitComparison === 'ADDED') {
          return new Color(addedDistrictColor);
        } else if (district.commitComparison === 'REMOVED') {
          return new Color(removedDistrictColor);
        } else {
          return new Color(unchangedDistrictColor);
        }
      }

      if (district.originOfData === TypeOfAnalysis.Editing) {
        return new Color(addedDistrictColor);
      }

      const isHovered = useVisualizationStore.getState().hoveredEntityId === districtId;
      const isHighlighted = highlightedEntityIds.has(districtId);

      const layout = layoutMap.get(districtId);
      if (!layout) return new Color('white');

      const colorOverride = districtColorOverrides.value.modelType[district.type];

      let baseColor: Color;
      if (isHighlighted) {
        baseColor = getHighlightingColorForEntity(districtId);
      } else {
        // If a color override is set (which defines just one color),
        // we simply brighten that color up for the depth gradient
        const rootColor = new Color(colorOverride ?? districtRootLevelColor);
        const deepestColor = colorOverride
          ? new Color(colorOverride).offsetHSL(0, 0, 0.35)
          : new Color(districtDeepestLevelColor);

        // Calculate gradient color based on level
        const rootLevel = 1;
        const deepestLevel = useLayoutStore.getState().maxDistrictDepth ?? 20;
        if (rootLevel === deepestLevel) {
          // All districts are at the same level, use top level color
          baseColor = new Color(districtRootLevelColor);
        } else {
          // Interpolate between top and deepest level colors
          const alpha = (layout.level - rootLevel) / (deepestLevel - rootLevel); // 0.0 to 1.0
          baseColor = rootColor.clone().lerp(deepestColor, alpha);
        }
      }

      if (enableHoverEffects && isHovered) {
        return getHoverColor(baseColor);
      } else {
        return baseColor;
      }
    },
    [
      addedDistrictColor,
      removedDistrictColor,
      unchangedDistrictColor,
      districtRootLevelColor,
      districtDeepestLevelColor,
      districtColorOverrides,
      enableHoverEffects,
      highlightedEntityIds,
      heatmapActive,
      layoutMap,
      evoConfig.renderOnlyDifferences,
      isDiffMode,
      districts,
    ]
  );

  const computeInstances = useCallback(() => {
    // Early return
    if (ref === null || typeof ref === 'function') {
      return;
    }
    if (!meshRef.current) return;
    killAllTweens(activeTweens.current);
    meshRef.current.clearInstances();
    instanceIdToDistrictId.clear();
    districtIdToInstanceId.clear();

    const configuredDistrictIds = instanceDistrictIds.filter((districtId) => {
      const district = useModelStore.getState().getDistrict(districtId);
      return district != null && layoutMap.has(districtId);
    });

    if (configuredDistrictIds.length === 0) {
      return;
    }

    const mesh = meshRef.current.addInstances(configuredDistrictIds.length, (obj, index) => {
      const districtId = configuredDistrictIds[index];
      const district = useModelStore.getState().getDistrict(districtId);
      if (!district) {
        obj.visible = false;
        return;
      }

      const layout = layoutMap.get(district.id);
      if (!layout) {
        obj.visible = false;
        return;
      }

      instanceIdToDistrictId.set(obj.id, district.id);
      districtIdToInstanceId.set(district.id, obj.id);

      const isOpen = isDistrictOpen(district.id, closedDistrictIds);

      const closedPosition = layout.center.clone();
      // Y-Position of layout is center of opened district
      closedPosition.y = layout.positionY + closedDistrictHeight / 2;

      if (isOpen) {
        obj.position.set(layout.center.x, layout.center.y, layout.center.z);
      } else {
        obj.position.set(closedPosition.x, closedPosition.y, closedPosition.z);
      }

      obj.scale.set(layout.width, isOpen ? openedDistrictHeight : closedDistrictHeight, layout.depth);
      obj.visible = isDrawn(district.id);
      obj.color = computeColor(district.id);
      obj.updateMatrix();
    });
    mesh.computeBVH();

    meshRef.current.userData.explorvizResolveDistrictId = (meshInstanceId: number) =>
      instanceIdToDistrictId.get(meshInstanceId);
  }, [
    ref,
    instanceDistrictIds,
    isDrawn,
    layoutMap,
    closedDistrictIds,
    closedDistrictHeight,
    openedDistrictHeight,
    computeColor,
    districtIdToInstanceId,
    instanceIdToDistrictId,
  ]);

  const animateDistrictChange = useCallback(() => {
    const currentMeshRef = meshRef.current;
    if (!currentMeshRef) return;

    instanceIdToDistrictId.forEach((districtId, instanceId) => {
      const tempMatrix = new Matrix4();
      const pos = new Vector3();
      const quat = new Quaternion();
      const scale = new Vector3();

      const isOpen = isDistrictOpen(districtId, closedDistrictIds);

      // target values based on layout / district state
      const layout = layoutMap.get(districtId);
      if (!layout) {
        currentMeshRef.setVisibilityAt(instanceId, false);
        return;
      }

      const targetPositionX = layout.center.x;
      const targetPositionY = isOpen ? layout.center.y : layout.positionY + closedDistrictHeight / 2;
      const targetPositionZ = layout.center.z;
      const targetWidth = layout.width;
      const targetDepth = layout.depth;
      const targetHeight = isOpen ? openedDistrictHeight : closedDistrictHeight;

      activeTweens.current.get(districtId)?.kill();
      activeTweens.current.delete(districtId);

      try {
        currentMeshRef.getMatrixAt(instanceId, tempMatrix);
      } catch (err) {
        console.error('Failed to get matrix at', instanceId, err);
        return;
      }
      tempMatrix.decompose(pos, quat, scale);

      const isUninitialized =
        pos.x === 0 && pos.y === 0 && pos.z === 0 && scale.x === 1 && scale.y === 1 && scale.z === 1;
      if (isUninitialized) {
        pos.set(targetPositionX, targetPositionY, targetPositionZ);
        scale.set(targetWidth, targetHeight, targetDepth);
        tempMatrix.compose(pos, quat, scale);
        currentMeshRef.setMatrixAt(instanceId, tempMatrix);
        return;
      }

      // skip animation if nothing changed for the district instance
      if (
        pos.x === targetPositionX &&
        pos.y === targetPositionY &&
        pos.z === targetPositionZ &&
        scale.x === targetWidth &&
        scale.y === targetHeight &&
        scale.z === targetDepth
      ) {
        return;
      }

      // current values for animation
      const values = {
        width: scale.x,
        depth: scale.z,
        height: scale.y,
        positionX: pos.x,
        positionY: pos.y,
        positionZ: pos.z,
      };

      const tween: gsap.core.Tween = gsap.to(values, {
        duration: animationDuration,
        // animate to target
        width: targetWidth,
        height: targetHeight,
        depth: targetDepth,
        positionX: targetPositionX,
        positionY: targetPositionY,
        positionZ: targetPositionZ,
        onComplete: () => {
          if (activeTweens.current.get(districtId) === tween) {
            activeTweens.current.delete(districtId);
          }
        },
        onUpdate: () => {
          // update local pos/scale, compose matrix and write back
          scale.x = values.width;
          scale.y = values.height;
          scale.z = values.depth;
          pos.x = values.positionX;
          pos.y = values.positionY;
          pos.z = values.positionZ;
          tempMatrix.compose(pos, quat, scale);
          // use captured currentMeshRef to avoid stale ref issues
          currentMeshRef.setMatrixAt(instanceId, tempMatrix);
        },
      });
      activeTweens.current.set(districtId, tween);
    });
  }, [
    closedDistrictIds,
    layoutMap,
    closedDistrictHeight,
    openedDistrictHeight,
    animationDuration,
    instanceIdToDistrictId,
  ]);

  useEffect(() => {
    if (ref === null || typeof ref === 'function' || !meshRef.current) {
      return;
    }

    const configuredDistrictIds = instanceDistrictIds.filter((districtId) => {
      const district = useModelStore.getState().getDistrict(districtId);
      return district != null && layoutMap.has(districtId);
    });

    const instancesMatchDistricts =
      configuredDistrictIds.length > 0 &&
      districtIdToInstanceId.size === configuredDistrictIds.length &&
      configuredDistrictIds.every((districtId) => districtIdToInstanceId.has(districtId));
    if (instancesMatchDistricts && enableAnimations) {
      animateDistrictChange();
    } else {
      computeInstances();
    }
  }, [
    instanceDistrictIds,
    layoutMap,
    closedDistrictIds,
    enableAnimations,
    animateDistrictChange,
    computeInstances,
    ref,
    districtIdToInstanceId.size,
  ]);

  useEffect(() => {
    if (ref === null || typeof ref === 'function' || !meshRef.current) {
      return;
    }
    districtIdToInstanceId.forEach((instanceId, districtId) => {
      meshRef.current?.setVisibilityAt(
        instanceId,
        drawnDistrictIds.has(districtId) && isDistrictVisible(districtId, visibilityContext)
      );
    });
  }, [visibilityContext, ref, drawnDistrictIds, districtIdToInstanceId, districtIdToInstanceId.size]);

  useEffect(() => {
    if (ref === null || typeof ref === 'function') {
      return;
    }
    if (!meshRef.current) return;

    // only compute the bvh on mount
    meshRef.current.computeBVH();
  }, [ref]);

  useEffect(() => {
    material.current.transparent = entityOpacity < 1.0;
    material.current.opacity = entityOpacity;
    material.current.needsUpdate = true;
  }, [entityOpacity, material]);

  useEffect(() => {
    if (ref === null || typeof ref === 'function' || !meshRef.current) {
      return;
    }
    districtIdToInstanceId.forEach((instanceId, districtId) => {
      meshRef.current?.setColorAt(instanceId, computeColor(districtId));
    });
  }, [
    highlightedEntityIds,
    highlightedEntityColor,
    heatmapActive,
    selectedBuildingMetric,
    districtRootLevelColor,
    districtDeepestLevelColor,
    districtIdToInstanceId,
    computeColor,
    ref,
  ]);

  // Hovering recolors the District that is entered and the one that is left,
  // without rendering this component. It must not change computeColor either:
  // the instances are built from that, so they would be rebuilt (or their
  // animations restarted) with every District the mouse moves over.
  const computeColorRef = useRef(computeColor);
  computeColorRef.current = computeColor;
  useEffect(() => {
    if (!enableHoverEffects) {
      return;
    }
    return useVisualizationStore.subscribe((state, previousState) => {
      if (state.hoveredEntityId === previousState.hoveredEntityId) {
        return;
      }
      for (const districtId of [previousState.hoveredEntityId, state.hoveredEntityId]) {
        const instanceId = districtId ? districtIdToInstanceId.get(districtId) : undefined;
        if (districtId && instanceId !== undefined) {
          meshRef.current?.setColorAt(instanceId, computeColorRef.current(districtId));
        }
      }
    });
  }, [enableHoverEffects, districtIdToInstanceId]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (ref === null || typeof ref === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    e.stopPropagation();
    const districtId = instanceIdToDistrictId.get(instanceId);
    if (!districtId) return;

    const district = useModelStore.getState().getDistrict(districtId);
    addPopup({
      entityId: districtId,
      entity: district,
      position: {
        x: e.clientX,
        y: e.clientY,
      },
    });
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (ref === null || typeof ref === 'function') {
      return;
    }
    if (!meshRef.current) {
      return;
    }
    const { instanceId } = e;

    if (instanceId === undefined) {
      return;
    }
    e.stopPropagation();
    const districtId = instanceIdToDistrictId.get(instanceId);
    if (!districtId) {
      return;
    }

    // Toggle open/close state. One that only looks closed because it is
    // small on screen is open already: opening it means zooming in on it.
    const userClosedDistrictIds = getDistricts().closedDistrictIds;
    if (isOnlyZoomCollapsed(districtId, userClosedDistrictIds) && zoomIntoDistrict(districtId)) {
      return;
    }
    if (!isDistrictOpen(districtId, userClosedDistrictIds)) {
      EntityManipulation.openDistrict(districtId);
    } else {
      EntityManipulation.closeDistrict(districtId);
    }
  };

  const handleOnPointerOver = (e: ThreeEvent<MouseEvent>) => {
    if (ref === null || typeof ref === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    e.stopPropagation();
    if (isPointerPressed(e)) return;

    const districtId = instanceIdToDistrictId.get(instanceId);
    if (!districtId) return;

    setHoveredEntity(districtId);
  };

  const handleOnPointerOut = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    setHoveredEntity(null);
  };

  const handleRightClick = (e: ThreeEvent<MouseEvent>) => {
    if (ref === null || typeof ref === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    const districtId = instanceIdToDistrictId.get(instanceId);
    if (!districtId) return;
    e.stopPropagation();
    emitContextMenuFromWorld({ kind: 'district', districtId }, e.nativeEvent);
  };

  const [handleClickWithPrevent, handleDoubleClickWithPrevent, handleRightClickWithPrevent] =
    useClickPreventionOnDoubleClick(handleClick, handleDoubleClick, {
      onRightClick: handleRightClick,
    });

  return (
    <instancedMesh2
      layers={sceneLayers.District}
      ref={(m) => {
        meshRef.current = m;
        if (typeof ref === 'function') ref(m);
        else if (ref) ref.current = m;
      }}
      name={'Districts of ' + city.name}
      castShadow={castShadows}
      args={[geometry.current, material.current]}
      onClick={handleClickWithPrevent}
      onContextMenu={handleRightClickWithPrevent}
      {...(enableHoverEffects && {
        onPointerOver: handleOnPointerOver,
        onPointerMove: handleOnPointerOver,
        onPointerOut: handleOnPointerOut,
      })}
      onDoubleClick={handleDoubleClickWithPrevent}
      frustumCulled={false}
      perObjectFrustumCulled={false}
    ></instancedMesh2>
  );
});

export default CityDistricts;
