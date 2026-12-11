import { extend, ThreeEvent, useFrame } from '@react-three/fiber';
import { InstancedMesh2 } from '@three.ez/instanced-mesh';
import { useEvolutionAnimationStore } from 'explorviz-frontend/src/stores/evolution/evolution-animation-store';
import { useImmersiveBuildingGrow } from 'explorviz-frontend/src/hooks/use-immersive-building-grow';
import useClickPreventionOnDoubleClick from 'explorviz-frontend/src/hooks/useClickPreventionOnDoubleClick';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { HeatmapValueMapping, useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import {
  buildFallbackImmersiveInfo,
  useImmersiveViewStore,
} from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { addPopup, getPopup, updatePopup } from 'explorviz-frontend/src/collaboration/popups';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { useHighlights } from 'explorviz-frontend/src/collaboration/highlights';
import { buildingTransformMatches } from 'explorviz-frontend/src/utils/city-rendering/building-transform';
import { resolveBuildingForVisibility } from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import { useSharedEntityVisibilityContext } from 'explorviz-frontend/src/view-objects/city/entity-visibility-context';
import { getHighlightingColorForEntity } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { getImmersiveTargetWorldPosition } from 'explorviz-frontend/src/utils/city-rendering/immersive-target-position';
import { emitContextMenuFromWorld } from 'explorviz-frontend/src/utils/context-menu/context-menu-bridge';
import { getSourceReferenceCommitHash } from 'explorviz-frontend/src/utils/evolution/commits';
import { getMetricValues } from 'explorviz-frontend/src/utils/heatmap/building-heatmap';
import {
  getColorGradient,
  getNoValueColor,
  getSimpleHeatmapColor,
} from 'explorviz-frontend/src/utils/heatmap/simple-heatmap';
import { getHoverColor } from 'explorviz-frontend/src/utils/city-rendering/hover-color';
import { isPointerPressed } from 'explorviz-frontend/src/utils/city-rendering/hover-events';
import { requestFileDetailedData } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import { type Building, type City } from 'explorviz-frontend/src/schemes/flat-landscape';
import { TypeOfAnalysis } from 'explorviz-frontend/src/schemes/flat-landscape';
import { normalizeLanguage } from 'explorviz-frontend/src/utils/landscape/languages';
import {
  computeMappedBuildingHeight,
  getCachedBuildingMetricBounds,
} from 'explorviz-frontend/src/settings/building-metrics';
import { AppearanceOverride, BuildingGeometryType } from 'explorviz-frontend/src/settings/settings-schemas';
import gsap from 'gsap';
import { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { useShallow } from 'zustand/react/shallow';

// add InstancedMesh2 to the jsx catalog i.e use it as a jsx component
extend({ InstancedMesh2 });

/**
 * Groups building IDs by their geometry type.
 */
function groupBuildingsByGeometry(
  buildingIds: string[],
  getBuilding: (id: string) => Building | undefined,
  globalBuildingGeometry: BuildingGeometryType,
  buildingGeometryOverrides: AppearanceOverride<BuildingGeometryType>
): Map<BuildingGeometryType, string[]> {
  const groups = new Map<BuildingGeometryType, string[]>();
  buildingIds.forEach((buildingId) => {
    const building = getBuilding(buildingId);
    if (!building) return;

    const lang = normalizeLanguage(building.language);
    const geometryType =
      buildingGeometryOverrides.language[lang] ??
      buildingGeometryOverrides.modelType[building.type] ??
      globalBuildingGeometry;

    if (!groups.has(geometryType)) {
      groups.set(geometryType, []);
    }
    groups.get(geometryType)!.push(buildingId);
  });

  return groups;
}

function createBuildingGeometry(geometryType: BuildingGeometryType) {
  // Round primitives default to radius 1 (diameter 2); use 0.5 to match BoxGeometry's 1×1 footprint.
  switch (geometryType) {
    case 'Cone':
      return new ConeGeometry(0.5, 1);
    case 'Sphere':
      return new SphereGeometry(0.5);
    case 'Cylinder':
      return new CylinderGeometry(0.5, 0.5, 1);
    case 'Box':
    default:
      return new BoxGeometry();
  }
}

const buildingGeometryCache = new Map<
  BuildingGeometryType,
  BoxGeometry | ConeGeometry | CylinderGeometry | SphereGeometry
>();

function getBuildingGeometry(geometryType: BuildingGeometryType) {
  const cachedGeometry = buildingGeometryCache.get(geometryType);
  if (cachedGeometry) {
    return cachedGeometry;
  }

  const geometry = createBuildingGeometry(geometryType);
  buildingGeometryCache.set(geometryType, geometry);
  return geometry;
}

interface GeometryGroupProps {
  geometryType: BuildingGeometryType;
  buildingIds: string[];
  city: City;
}

/**
 * Renders buildings for a single geometry type with its own instanced mesh.
 */
const GeometryGroup: React.FC<GeometryGroupProps> = ({ geometryType, buildingIds, city }) => {
  const meshRef = useRef<InstancedMesh2>(null);
  const material = useRef(new MeshLambertMaterial());
  const instanceIdToBuildingIdRef = useRef(new Map<number, string>());
  const buildingIdToInstanceIdRef = useRef(new Map<string, number>());

  const layoutMap = useLayoutStore((state) => state.buildingLayouts);
  const buildings = useModelStore((state) => state.buildings);
  const geometry = getBuildingGeometry(geometryType);
  const lastAppliedFrameVersionRef = useRef(0);

  const highlightedEntityIds = useHighlights((ids) => ids);
  // The hovered entity is read where it is needed instead of subscribed to: see the effect on hovering below.
  const setHoveredEntity = useVisualizationStore((state) => state.actions.setHoveredEntityId);

  const visibilityContext = useSharedEntityVisibilityContext();
  const { evoConfig, isDiffMode } = visibilityContext;

  const _selectedCommits = useCommitTreeStateStore((state) => state._selectedCommits);
  const currentSelectedRepo = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);

  const {
    buildingColor,
    buildingFootprint,
    buildingHeightMultiplier,
    metricMapping,
    metricBuckets,
    enableHoverEffects,
    heightMetric,
    highlightedEntityColor,
    enableAnimations,
    animationDuration,
    addedBuildingColor,
    modifiedBuildingColor,
    removedBuildingColor,
    unchangedBuildingColor,
    agedBuildingColor,
    buildingColorOverrides,
  } = useUserSettingsStore(
    useShallow((state) => ({
      buildingColor: state.visualizationSettings.buildingColor,
      buildingFootprint: state.visualizationSettings.buildingFootprint.value,
      buildingHeightMultiplier: state.visualizationSettings.buildingHeightMultiplier.value,
      metricMapping: state.visualizationSettings.buildingMetricMapping.value,
      metricBuckets: state.visualizationSettings.buildingMetricBuckets.value,
      enableHoverEffects: state.visualizationSettings.enableHoverEffects.value,
      heightMetric: state.visualizationSettings.buildingHeightMetric.value,
      highlightedEntityColor: state.colors?.highlightedEntityColor,
      enableAnimations: state.visualizationSettings.enableAnimations.value,
      animationDuration: state.visualizationSettings.animationDuration.value,
      addedBuildingColor: state.visualizationSettings.addedBuildingColor.value,
      modifiedBuildingColor: state.visualizationSettings.modifiedBuildingColor.value,
      removedBuildingColor: state.visualizationSettings.removedBuildingColor.value,
      unchangedBuildingColor: state.visualizationSettings.unchangedBuildingColor.value,
      agedBuildingColor: state.visualizationSettings.agedBuildingColor.value,
      buildingColorOverrides: state.visualizationSettings.buildingColorOverrides,
    }))
  );

  const { heatmapActive, selectedBuildingMetric, selectedGradient, selectedValueMapping } = useHeatmapStore(
    useShallow((state) => ({
      heatmapActive: state.isActive(),
      selectedBuildingMetric: state.getSelectedBuildingMetric(),
      selectedGradient: state.selectedGradient,
      selectedValueMapping: state.selectedValueMapping,
    }))
  );

  const heightMetricBounds = getCachedBuildingMetricBounds(buildings, heightMetric);

  const enterImmersive = useImmersiveViewStore((state) => state.enterImmersive);
  const activeImmersiveMeshId = useImmersiveViewStore((state) => state.activeMeshId);

  const sceneLayers = useVisualizationStore((state) => state.sceneLayers);

  const agingSteps = useEvolutionAnimationStore((s) => s.agingSteps);

  function getBuildingHeight(building: Building) {
    return computeMappedBuildingHeight(
      building,
      heightMetric,
      metricMapping,
      buildingFootprint,
      buildingHeightMultiplier,
      heightMetricBounds,
      metricBuckets
    );
  }

  const getBuildingHeightById = useCallback(
    (buildingId: string) => {
      const building = useModelStore.getState().getBuilding(buildingId);
      return building ? getBuildingHeight(building) : null;
    },
    // getBuildingHeight closes over these metric/layout inputs
    [buildingFootprint, buildingHeightMultiplier, heightMetric, metricMapping, metricBuckets, heightMetricBounds]
  );

  useImmersiveBuildingGrow({
    meshRef,
    buildingIdToInstanceId: buildingIdToInstanceIdRef,
    getBuildingHeight: getBuildingHeightById,
    enableAnimations,
    animationDuration,
  });

  function resolveBuilding(buildingId: string) {
    return resolveBuildingForVisibility(buildingId, buildings[buildingId]);
  }

  function applyBuildingVisuals(changedOnly = false) {
    if (meshRef === null || typeof meshRef === 'function' || !meshRef.current) {
      return;
    }

    const { changedBuildingIds } = useEvolutionAnimationStore.getState();
    const buildingIdsToUpdate =
      changedOnly && changedBuildingIds.size > 0 ? changedBuildingIds : buildingIdToInstanceIdRef.current.keys();

    for (const buildingId of buildingIdsToUpdate) {
      const instanceId = buildingIdToInstanceIdRef.current.get(buildingId);
      if (instanceId === undefined) {
        continue;
      }

      meshRef.current.setColorAt(instanceId, computeColor(buildingId));
    }
  }

  useFrame(() => {
    const { frameVersion, totalCount } = useEvolutionAnimationStore.getState();
    if (totalCount === 0) {
      lastAppliedFrameVersionRef.current = 0;
      return;
    }
    if (frameVersion === lastAppliedFrameVersionRef.current) {
      return;
    }
    lastAppliedFrameVersionRef.current = frameVersion;
    applyBuildingVisuals(true);
  });

  function computeColor(buildingId: string) {
    const building = resolveBuilding(buildingId);
    if (!building) {
      return new THREE.Color('red');
    }
    if (heatmapActive) {
      const metricValues = getMetricValues(building, selectedBuildingMetric!);
      if (metricValues.current === null) {
        return new THREE.Color(getNoValueColor(selectedGradient));
      }
      return new THREE.Color(
        getSimpleHeatmapColor(
          metricValues.current,
          metricValues.anchor,
          getColorGradient(selectedGradient),
          selectedValueMapping ?? HeatmapValueMapping.LINEAR
        )
      );
    }

    if ((isDiffMode || evoConfig.renderOnlyDifferences) && building.commitComparison) {
      if (building.commitComparison === 'ADDED') {
        return new THREE.Color(addedBuildingColor);
      } else if (building.commitComparison === 'REMOVED') {
        return new THREE.Color(removedBuildingColor);
      } else if (building.commitComparison === 'MODIFIED') {
        return new THREE.Color(modifiedBuildingColor);
      } else {
        const factor = building.agingFactor;
        if (factor === undefined) {
          return new THREE.Color(unchangedBuildingColor);
        }
        const origin =
          building.lastAction === 'ADDED'
            ? addedBuildingColor
            : building.lastAction === 'MODIFIED'
              ? modifiedBuildingColor
              : unchangedBuildingColor;
        const base = new THREE.Color(origin);
        const steps = Math.max(1, agingSteps);
        const stepped = Math.round(factor * steps) / steps;
        if (stepped > 0) {
          return base.lerp(new THREE.Color(agedBuildingColor), stepped);
        }
        return base;
      }
    }

    if (building.originOfData === TypeOfAnalysis.Editing) {
      return new THREE.Color(addedBuildingColor);
    }

    const isHovered = useVisualizationStore.getState().hoveredEntityId === building.id;
    const isHighlighted = highlightedEntityIds.has(building.id);

    const lang = normalizeLanguage(building.language);

    let baseColor = isHighlighted
      ? getHighlightingColorForEntity(building.id)
      : new THREE.Color(
          buildingColorOverrides.value.language[lang] ??
            buildingColorOverrides.value.modelType[building.type] ??
            buildingColor.value
        );

    if (enableHoverEffects && isHovered) {
      baseColor = getHoverColor(baseColor);
    }

    return baseColor;
  }

  const applyInstanceAppearance = (mesh: InstancedMesh2) => {
    buildingIdToInstanceIdRef.current.forEach((instanceId, buildingId) => {
      mesh.setColorAt(instanceId, computeColor(buildingId));
    });
  };

  // Compute mesh instances or animate changes
  useEffect(() => {
    if (meshRef === null || typeof meshRef === 'function' || !meshRef.current) {
      return;
    }

    const layoutsReady = buildingIds.length === 0 || buildingIds.every((id) => layoutMap.has(id));

    if (!layoutsReady) {
      return;
    }

    if (meshRef.current.geometry !== geometry) {
      meshRef.current.geometry = geometry;
    }

    const hasMatchingInstances =
      instanceIdToBuildingIdRef.current.size > 0 &&
      buildingIds.length === instanceIdToBuildingIdRef.current.size &&
      buildingIds.every((id) => buildingIdToInstanceIdRef.current.has(id));

    if (hasMatchingInstances) {
      const tweens: gsap.core.Tween[] = [];
      const mesh = meshRef.current;
      buildingIdToInstanceIdRef.current.forEach((instanceId, buildingId) => {
        if (buildingId === activeImmersiveMeshId) {
          return;
        }

        const tempMatrix = new Matrix4();
        const pos = new Vector3();
        const quat = new Quaternion();
        const scale = new Vector3();

        const building = useModelStore.getState().getBuilding(buildingId);
        const layout = layoutMap.get(buildingId);
        if (!building || !layout) return;

        const targetHeight = getBuildingHeight(building);
        const targetPositionX = layout.center.x;
        const targetPositionY = layout.position.y + targetHeight / 2;
        const targetPositionZ = layout.center.z;
        const targetWidth = layout.width;
        const targetDepth = layout.depth;

        try {
          mesh.getMatrixAt(instanceId, tempMatrix);
        } catch {
          return;
        }
        tempMatrix.decompose(pos, quat, scale);

        const targetPosition = new Vector3(targetPositionX, targetPositionY, targetPositionZ);
        const targetScale = new Vector3(targetWidth, targetHeight, targetDepth);
        if (buildingTransformMatches(pos, scale, targetPosition, targetScale)) {
          return;
        }

        if (!enableAnimations) {
          tempMatrix.compose(targetPosition, quat, targetScale);
          mesh.setMatrixAt(instanceId, tempMatrix);
          return;
        }

        const values = {
          width: scale.x,
          depth: scale.z,
          height: scale.y,
          positionX: pos.x,
          positionY: pos.y,
          positionZ: pos.z,
        };

        tweens.push(
          gsap.to(values, {
            duration: animationDuration,
            width: targetWidth,
            height: targetHeight,
            depth: targetDepth,
            positionX: targetPositionX,
            positionY: targetPositionY,
            positionZ: targetPositionZ,
            onUpdate: () => {
              scale.x = values.width;
              scale.y = values.height;
              scale.z = values.depth;
              pos.x = values.positionX;
              pos.y = values.positionY;
              pos.z = values.positionZ;
              tempMatrix.compose(pos, quat, scale);
              if (!meshRef || typeof meshRef === 'function') return;
              mesh.setMatrixAt(instanceId, tempMatrix);
            },
          })
        );
      });
      applyInstanceAppearance(meshRef.current);
      return () => tweens.forEach((tween) => tween.kill());
    }

    meshRef.current.clearInstances();
    instanceIdToBuildingIdRef.current.clear();
    buildingIdToInstanceIdRef.current.clear();

    meshRef.current.addInstances(buildingIds.length, (obj, index) => {
      const building = useModelStore.getState().getBuilding(buildingIds[index]);
      if (!building) {
        return;
      }
      instanceIdToBuildingIdRef.current.set(obj.id, building.id);
      buildingIdToInstanceIdRef.current.set(building.id, obj.id);
      const layout = layoutMap.get(building.id);
      if (!layout) {
        return;
      }
      const buildingHeight = getBuildingHeight(building);
      obj.position.set(layout.center.x, layout.position.y + buildingHeight / 2, layout.center.z);

      obj.scale.set(layout.width, buildingHeight, layout.depth);
      obj.visible = true;
      obj.color = computeColor(building.id);
      obj.updateMatrix();
    });
    meshRef.current.computeBVH();
    applyInstanceAppearance(meshRef.current);

    meshRef.current.userData.explorvizResolveBuildingId = (meshInstanceId: number) =>
      instanceIdToBuildingIdRef.current.get(meshInstanceId);
  }, [
    buildingIds,
    buildingFootprint,
    buildingHeightMultiplier,
    heightMetric,
    metricMapping,
    metricBuckets,
    buildings,
    enableAnimations,
    animationDuration,
    geometry,
    layoutMap,
    activeImmersiveMeshId,
  ]);

  // React on changes of color and visibility
  useEffect(() => {
    if (buildingIdToInstanceIdRef.current.size === 0) {
      return;
    }
    applyBuildingVisuals();
  }, [
    buildingColor,
    buildingColorOverrides,
    highlightedEntityColor,
    heatmapActive,
    selectedBuildingMetric,
    selectedGradient,
    selectedValueMapping,
    evoConfig.renderOnlyDifferences,
    evoConfig.renderStatic,
    evoConfig.renderDynamic,
    isDiffMode,
    addedBuildingColor,
    removedBuildingColor,
    modifiedBuildingColor,
    unchangedBuildingColor,
    agedBuildingColor,
    enableHoverEffects,
    buildings,
    buildingIds,
  ]);

  useEffect(() => {
    applyBuildingVisuals();
  }, [highlightedEntityIds]);

  // Hovering recolors the Building that is entered and the one that is left,
  // without rendering this component: the mouse moves over many Buildings, and
  // every City has such a mesh.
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
      for (const buildingId of [previousState.hoveredEntityId, state.hoveredEntityId]) {
        const instanceId = buildingId ? buildingIdToInstanceIdRef.current.get(buildingId) : undefined;
        if (buildingId && instanceId !== undefined) {
          meshRef.current?.setColorAt(instanceId, computeColorRef.current(buildingId));
        }
      }
    });
  }, [enableHoverEffects]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (meshRef === null || typeof meshRef === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    e.stopPropagation();

    const buildingId = instanceIdToBuildingIdRef.current.get(instanceId);
    if (!buildingId) return;

    const building = useModelStore.getState().getBuilding(buildingId);
    addPopup({
      entityId: buildingId,
      entity: building,
      position: {
        x: e.nativeEvent.clientX,
        y: e.nativeEvent.clientY,
      },
    });
  };

  const handleOnPointerOver = (e: ThreeEvent<MouseEvent>) => {
    if (meshRef === null || typeof meshRef === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    e.stopPropagation();
    if (isPointerPressed(e)) return;

    const buildingId = instanceIdToBuildingIdRef.current.get(instanceId);
    if (!buildingId) return;

    setHoveredEntity(buildingId);
  };

  const handleOnPointerOut = (e: ThreeEvent<MouseEvent>) => {
    if (meshRef === null || typeof meshRef === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    e.stopPropagation();

    const buildingId = instanceIdToBuildingIdRef.current.get(instanceId);
    if (!buildingId) return;
    setHoveredEntity(null);
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (meshRef === null || typeof meshRef === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    e.stopPropagation();

    const buildingId = instanceIdToBuildingIdRef.current.get(instanceId);
    if (!buildingId) return;

    const building = useModelStore.getState().getBuilding(buildingId);
    if (!building) return;

    const mesh = meshRef.current;
    const sphereRadius = useUserSettingsStore.getState().visualizationSettings.sphereRadius?.value ?? 0.7;
    const targetPos = getImmersiveTargetWorldPosition(mesh, instanceId, sphereRadius);
    if (!targetPos) {
      return;
    }

    // Check if we have data in an existing popup. Read from the store
    // instead of subscribing so popup drag/hover does not re-render buildings.
    const existingPopup = getPopup(buildingId);

    if (existingPopup && existingPopup.fileDetailedData) {
      enterImmersive(buildingId, targetPos, undefined, existingPopup.fileDetailedData);
    } else if (
      building.originOfData === TypeOfAnalysis.Static ||
      building.originOfData === TypeOfAnalysis.StaticAndRuntime
    ) {
      // Enter right away and fill in the file details once they arrive, so
      // the camera does not wait for the request.
      enterImmersive(buildingId, targetPos, buildFallbackImmersiveInfo(building), undefined, true);
      requestFileDetailedData(buildingId, getSourceReferenceCommitHash(_selectedCommits, currentSelectedRepo))
        .then((data) => {
          useImmersiveViewStore.getState().resolveFileDetailedData(buildingId, data);
          // Also update popup if it exists
          if (existingPopup) {
            updatePopup({ ...existingPopup, fileDetailedData: data });
          }
        })
        .catch((err) => {
          useImmersiveViewStore.getState().resolveFileDetailedData(buildingId, null);
          console.error('Failed to fetch detailed file data for immersive view:', err);
          useToastHandlerStore
            .getState()
            .showErrorToastMessage(
              err instanceof Error ? err.message : 'Could not load file details for immersive view.'
            );
        });
    } else {
      enterImmersive(buildingId, targetPos);
    }
  };

  const handleRightClick = (e: ThreeEvent<MouseEvent>) => {
    if (meshRef === null || typeof meshRef === 'function') {
      return;
    }
    if (!meshRef.current) return;
    const { instanceId } = e;
    if (instanceId === undefined) return;
    const buildingId = instanceIdToBuildingIdRef.current.get(instanceId);
    if (!buildingId) return;
    e.stopPropagation();
    emitContextMenuFromWorld({ kind: 'building', buildingId }, e.nativeEvent);
  };

  const [handleClickWithPrevent, handleDoubleClickWithPrevent, handleRightClickWithPrevent] =
    useClickPreventionOnDoubleClick(handleClick, handleDoubleClick, {
      onRightClick: handleRightClick,
    });

  return (
    <instancedMesh2
      layers={sceneLayers.Building}
      ref={meshRef}
      name={`Buildings-${geometryType}-${city.name}`}
      args={[geometry, material.current]}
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
};

interface CodeBuildingsArgs {
  buildingIds: string[];
  city: City;
}

/**
 * Groups buildings by geometry and renders a GeometryGroup for each geometry type.
 */
const CodeBuildings: React.FC<CodeBuildingsArgs> = ({ buildingIds, city }) => {
  const getBuilding = useModelStore((state) => state.getBuilding);
  const buildingGeometry = useUserSettingsStore((state) => state.visualizationSettings.buildingGeometry);
  const buildingGeometryOverrides = useUserSettingsStore(
    (state) => state.visualizationSettings.buildingGeometryOverrides
  );

  const buildingsByGeometry = groupBuildingsByGeometry(
    buildingIds,
    getBuilding,
    buildingGeometry.value,
    buildingGeometryOverrides.value
  );

  if (buildingIds.length === 0) {
    return null;
  }

  return (
    <>
      {Array.from(buildingsByGeometry.entries()).map(([geometryType, groupBuildingIds]) => (
        <GeometryGroup
          key={`${city.id}-${geometryType}`}
          geometryType={geometryType}
          buildingIds={groupBuildingIds}
          city={city}
        />
      ))}
    </>
  );
};

export default CodeBuildings;
