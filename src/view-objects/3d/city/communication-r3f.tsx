import { ThreeElements, ThreeEvent, useThree } from '@react-three/fiber';
import useClickPreventionOnDoubleClick from 'explorviz-frontend/src/hooks/useClickPreventionOnDoubleClick';
import { addPopup } from 'explorviz-frontend/src/utils/collaboration/popups';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisibilityServiceStore } from 'explorviz-frontend/src/stores/visibility-service';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  calculateLineThickness,
  computeCommunicationLayout,
} from 'explorviz-frontend/src/utils/city-rendering/communication-layouter';
import AggregatedCommunication from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/aggregated-communication';
import {
  Building,
  City,
  District,
  isBuilding,
  isCity,
  isDistrict,
} from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import CommunicationLayout from 'explorviz-frontend/src/utils/layout/communication-layout';
import ClazzCommunicationMesh, {
  mountedCommunicationMeshes,
} from 'explorviz-frontend/src/view-objects/3d/city/clazz-communication-mesh';
import ClazzCommuMeshDataModel from 'explorviz-frontend/src/view-objects/3d/city/utils/clazz-communication-mesh-data-model';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import { BundledCommunicationLayout } from './bundled-communication-layout';
import { HierarchicalAttractionSystem } from './edge-bundling-utils';
import globalBundlingService from './global-bundling-service';
import { HAPSystemManager } from './hap-system-manager';
import { useDistricts } from 'explorviz-frontend/src/utils/collaboration/districts';
import { highlighterColor, useHighlights } from 'explorviz-frontend/src/utils/collaboration/highlights';

// HAP System Manager Instance
const hapSystemManager = HAPSystemManager.getInstance();

export default function CommunicationR3F({
  communicationModel,
  cityElement,
  applicationElement: legacyApplicationElement,
  layoutMap,
}: {
  communicationModel: AggregatedCommunication;
  cityElement?: City;
  applicationElement?: any;
  layoutMap?: Map<string, BoxLayout>;
}) {
  const resolvedCityElement = cityElement ?? legacyApplicationElement;
  const applicationElement = resolvedCityElement;
  const {
    arrowColor,
    arrowOffset,
    arrowWidth,
    communicationColor,
    communicationStartColor,
    communicationEndColor,
    curveHeight,
    commThickness,
    highlightedEntityColor,
    enableHoverEffects,

    // Edge Bundling settings
    edgeBundlingAlgorithm,
    buildingLayoutAlgorithm,
    enableEdgeColoring,

    // 3D-HAP specific settings
    showHAPTree,
    beta,
    commCurveHeightDependsOnDistance,
    scatterRadius,
    edgeBundlingStreamline,
    leafPackagesOnly,
    hapClassElevation,
    hapPackageElevation,
    hapApplicationElevation,
    hapUseRelativeElevation,
  } = useUserSettingsStore(
    useShallow((state) => {
      // Safe access with fallbacks for migration
      const vizSettings = state.visualizationSettings as any;

      return {
        arrowColor: vizSettings.communicationArrowColor.value,
        arrowOffset: vizSettings.commArrowOffset.value,
        arrowWidth: vizSettings.commArrowSize.value,
        communicationColor: vizSettings.communicationColor.value,
        communicationStartColor: vizSettings.communicationStartColor.value,
        communicationEndColor: vizSettings.communicationEndColor.value,
        highlightedEntityColor: state.colors?.highlightedEntityColor,
        curveHeight: vizSettings.curvyCommHeight.value,
        commThickness: vizSettings.commThickness.value,
        enableHoverEffects: vizSettings.enableHoverEffects.value,

        buildingLayoutAlgorithm: state.visualizationSettings.buildingLayoutAlgorithm.value,
        enableEdgeColoring: vizSettings.enableEdgeColoring?.value ?? true,

        // 3D-HAP settings with safe fallbacks
        beta: vizSettings.beta?.value ?? 0.8,
        commCurveHeightDependsOnDistance: vizSettings.commCurveHeightDependsOnDistance?.value ?? true,
        showHAPTree: vizSettings.showHAPTree?.value ?? false,
        scatterRadius: state.visualizationSettings.scatterRadius?.value ?? 0.5,
        edgeBundlingStreamline: vizSettings.edgeBundlingStreamline?.value ?? true,
        leafPackagesOnly: vizSettings.leafPackagesOnly?.value ?? false,
        hapClassElevation: vizSettings.hapClassElevation?.value ?? 15,
        hapPackageElevation: vizSettings.hapPackageElevation?.value ?? 30,
        hapApplicationElevation: vizSettings.hapApplicationElevation?.value ?? 50,
        hapUseRelativeElevation: vizSettings.hapUseRelativeElevation?.value ?? true,
        edgeBundlingAlgorithm: vizSettings.edgeBundlingAlgorithm.value,
      };
    })
  );

  const isEdgeBundlingNone = edgeBundlingAlgorithm === 'None';
  const is3DHAPAlgorithm = edgeBundlingAlgorithm === '3D-HAP';
  const isForceDirectedAlgorithm = edgeBundlingAlgorithm === 'Force-directed';
  const enableEdgeBundling = !isEdgeBundlingNone;
  const enable3DHAPAlgorithm = is3DHAPAlgorithm;

  // The highlighted one of this communication and its base communications, if any; its highlighter gives the color.
  const highlightedId = useHighlights((ids) =>
    [communicationModel.id, ...communicationModel.baseCommunications.map((comm) => comm.id)].find((id) => ids.has(id))
  );
  const isHighlighted = highlightedId !== undefined;
  const highlighter = useHighlights(() => (highlightedId ? highlighterColor(highlightedId) : undefined));
  const highlightingColor = useMemo(
    () => (highlighter ? new THREE.Color(highlighter) : highlightedEntityColor),
    [highlighter, highlightedEntityColor]
  );
  const { isHovered, setHoveredEntity } = useVisualizationStore(
    useShallow((state) => ({
      isHovered: state.hoveredEntityId === communicationModel.id,
      setHoveredEntity: state.actions.setHoveredEntityId,
    }))
  );
  const closedComponentIds = useDistricts((districts) => districts.closedDistrictIds);
  const closedCityIds = useDistricts((districts) => districts.closedCityIds);

  const sceneLayers = useVisualizationStore((state) => state.sceneLayers);

  // Compute communication layout internally
  // This ensures the layout is recomputed when components in the hierarchy are opened/closed
  const communicationLayout = useMemo(() => {
    if (layoutMap) {
      return computeCommunicationLayout(communicationModel, layoutMap);
    }
    return undefined;
    // closedComponentIds and closedCityIds are intentionally included as dependencies even though they are not directly used
    // They trigger recomputation when districts or cities are opened/closed, which affects findFirstOpen inside computeCommunicationLayout
  }, [communicationModel, layoutMap, closedComponentIds, closedCityIds]);

  const { scene } = useThree();

  const [streamlineHash, setStreamlineHash] = useState('');

  const { evoConfig } = useVisibilityServiceStore(
    useShallow((state) => ({
      evoConfig: state._evolutionModeRenderingConfiguration,
    }))
  );

  const meshRef = useRef<ClazzCommunicationMesh | null>(null);
  // Mirrors meshRef so effects can react to the mesh instance being recreated.
  const [meshInstance, setMeshInstance] = useState<ClazzCommunicationMesh | null>(null);
  const attachMesh = useCallback(
    (mesh: ClazzCommunicationMesh | null) => {
      if (mesh) {
        mountedCommunicationMeshes.set(communicationModel.id, mesh);
      } else if (mountedCommunicationMeshes.get(communicationModel.id) === meshRef.current) {
        mountedCommunicationMeshes.delete(communicationModel.id);
      }
      meshRef.current = mesh;
      setMeshInstance(mesh);
    },
    [communicationModel.id]
  );

  const handleOnPointerOver = (event: any) => {
    event.stopPropagation();
    setHoveredEntity(communicationModel.id);
  };

  const handleOnPointerOut = (event: any) => {
    event.stopPropagation();
    setHoveredEntity(null);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    addPopup({
      entityId: communicationModel.id,
      entity: communicationModel,
      position: {
        x: event.clientX,
        y: event.clientY,
      },
    });
  };

  const handleDoubleClick = (/*event*/) => {};

  const [handleClickWithPrevent, handleDoubleClickWithPrevent] = useClickPreventionOnDoubleClick(
    handleClick,
    handleDoubleClick
  );

  // The deeper into the hierarchy tree, the closer the 3D-HAP is to its geometric element
  const isClass = isBuilding;
  const isPackage = isDistrict;
  const isApplication = isCity;

  const getHapLevel = useCallback((element: any): number => {
    // Districts also pass the structural isBuilding check, so test them first
    if (isApplication(element)) return 2; // HIGHEST level - farthest from geometry
    if (isPackage(element)) return 1; // Middle level
    return 0; // Class: LOWEST level - closest to geometry
  }, []);

  const getExactHAPPosition = useCallback(
    (element: any, layout: BoxLayout): THREE.Vector3 => {
      const level = getHapLevel(element);

      // Elevation based of settings
      let elevation = 0;
      switch (level) {
        case 0: // Class
          elevation = hapClassElevation;
          break;
        case 1: // Package
          elevation = hapPackageElevation;
          break;
        case 2: // Application
          elevation = hapApplicationElevation;
          break;
      }

      // Option: Relative vs Absolute Elevation
      const baseY = hapUseRelativeElevation ? layout.position.y : 0;

      if (isApplication(element) || isCity(element)) {
        // For applications: use position + (width/2, 0, depth/2) as center
        return new THREE.Vector3(
          layout.position.x + layout.width / 2,
          baseY + elevation,
          layout.position.z + layout.depth / 2
        );
      }

      let appPosition = new THREE.Vector3(0, 0, 0);
      if (resolvedCityElement && layoutMap?.has(resolvedCityElement.id)) {
        appPosition = layoutMap.get(resolvedCityElement.id)!.position;
      }

      const buildingCenter = layout.center.clone();
      return new THREE.Vector3(
        appPosition.x + buildingCenter.x,
        buildingCenter.y + elevation,
        appPosition.z + buildingCenter.z
      );
    },
    [
      getHapLevel,
      hapClassElevation,
      hapPackageElevation,
      hapApplicationElevation,
      hapUseRelativeElevation,
      resolvedCityElement,
      layoutMap,
    ]
  );

  // Detect if this is an inter-app communication
  const sourceCityId =
    'parentCityId' in communicationModel.sourceEntity
      ? communicationModel.sourceEntity.parentCityId
      : communicationModel.sourceEntity.id;

  const targetCityId =
    'parentCityId' in communicationModel.targetEntity
      ? communicationModel.targetEntity.parentCityId
      : communicationModel.targetEntity.id;

  const isInterAppCommunication = sourceCityId !== targetCityId;

  // Memoize helper functions to prevent recreating on each render
  const getChildren = useCallback((element: any): any[] => {
    if (isDistrict(element)) {
      const districtChildren: Array<District | Building> = [];
      element.districtIds.forEach((districtId: string) => {
        const district = useModelStore.getState().getDistrict(districtId);
        if (district) districtChildren.push(district);
      });
      element.buildingIds.forEach((buildingId: string) => {
        const building = useModelStore.getState().getBuilding(buildingId);
        if (building) districtChildren.push(building);
      });
      return districtChildren;
    }

    if (isCity(element)) {
      const cityChildren: Array<District | Building> = [];
      element.districtIds.forEach((districtId: string) => {
        const district = useModelStore.getState().getDistrict(districtId);
        if (district) cityChildren.push(district);
      });
      element.buildingIds.forEach((buildingId: string) => {
        const building = useModelStore.getState().getBuilding(buildingId);
        if (building) cityChildren.push(building);
      });
      return cityChildren;
    }

    return [];
  }, []);

  const getPosition = useCallback(
    (element: any): THREE.Vector3 => {
      // Anything without a layout of its own is attracted to the center of its city,
      // never to the landscape's origin, which may lie far outside the city.
      const cityLayout = applicationElement ? layoutMap?.get(applicationElement.id) : undefined;
      const fallback = (elevation: number) =>
        cityLayout
          ? new THREE.Vector3(
              cityLayout.position.x + cityLayout.width / 2,
              cityLayout.position.y + elevation,
              cityLayout.position.z + cityLayout.depth / 2
            )
          : new THREE.Vector3(0, elevation, 0);

      if (!element || typeof element !== 'object') {
        return fallback(0);
      }

      if (isApplication(element)) {
        const layout = layoutMap?.get(element.id);
        return layout ? getExactHAPPosition(element, layout) : fallback(hapApplicationElevation);
      }

      if (isPackage(element)) {
        // Circle layout: a package is attracted to the centroid of its classes
        if (buildingLayoutAlgorithm === 'circle') {
          const total = new THREE.Vector3();
          let count = 0;
          const collect = (el: any) => {
            if (isPackage(el)) {
              getChildren(el).forEach(collect);
            } else if (isClass(el)) {
              const layout = layoutMap?.get(el.id);
              if (layout) {
                total.add(getExactHAPPosition(el, layout));
                count++;
              }
            }
          };
          getChildren(element).forEach(collect);

          if (count > 0) {
            const centroid = total.divideScalar(count);
            centroid.y = hapPackageElevation;
            return centroid;
          }
          return fallback(hapPackageElevation);
        }

        const layout = layoutMap?.get(element.id);
        return layout ? getExactHAPPosition(element, layout) : fallback(hapPackageElevation);
      }

      if (isClass(element)) {
        const layout = layoutMap?.get(element.id);
        return layout ? getExactHAPPosition(element, layout) : fallback(hapClassElevation);
      }

      return fallback(0);
    },
    [
      applicationElement,
      layoutMap,
      getExactHAPPosition,
      getChildren,
      buildingLayoutAlgorithm,
      hapClassElevation,
      hapPackageElevation,
      hapApplicationElevation,
    ]
  );

  // Subscribe for updates
  const [forceUpdate, setForceUpdate] = useState(0);

  // One HAP tree per city, shared by all its communications and rebuilt whenever
  // the layout or a setting its positions depend on changes. Taking the nodes
  // from this tree (instead of a tree built earlier) keeps the edges attracted
  // to where the city is now, not where it was when the tree was first built.
  const hapSystem = useMemo<HierarchicalAttractionSystem | null>(() => {
    if (!applicationElement || !layoutMap || !enable3DHAPAlgorithm || isInterAppCommunication) return null;

    return hapSystemManager.getApplicationHAPSystem(
      applicationElement.id,
      [
        layoutMap,
        buildingLayoutAlgorithm,
        leafPackagesOnly,
        hapClassElevation,
        hapPackageElevation,
        hapApplicationElevation,
        hapUseRelativeElevation,
      ],
      {
        rootElement: applicationElement,
        getChildren,
        getPosition,
        getLevel: getHapLevel,
        leafPackagesOnly,
        isCircleLayout: buildingLayoutAlgorithm === 'circle',
      }
    );
  }, [
    applicationElement,
    layoutMap,
    enable3DHAPAlgorithm,
    isInterAppCommunication,
    buildingLayoutAlgorithm,
    leafPackagesOnly,
    hapClassElevation,
    hapPackageElevation,
    hapApplicationElevation,
    hapUseRelativeElevation,
    getChildren,
    getPosition,
    getHapLevel,
  ]);

  const hapNodes = useMemo(() => {
    if (!hapSystem) return null;

    const originHAP = hapSystem.getNode(communicationModel.sourceEntity.id);
    const destinationHAP = hapSystem.getNode(communicationModel.targetEntity.id);
    if (!originHAP || !destinationHAP) return null;

    return { originHAP, destinationHAP };
  }, [hapSystem, communicationModel.sourceEntity.id, communicationModel.targetEntity.id]);

  const computedCurveHeight = useMemo(() => {
    let baseCurveHeight = 50;
    if (communicationLayout && commCurveHeightDependsOnDistance) {
      const classDistance = Math.hypot(
        communicationLayout.endX - communicationLayout.startX,
        communicationLayout.endZ - communicationLayout.startZ
      );
      baseCurveHeight = classDistance * 0.1;
    }

    // Level-based curveHeight for HAP-edges
    if (enableEdgeBundling && enable3DHAPAlgorithm && hapNodes) {
      const maxLevel = Math.max(hapNodes.originHAP?.level || 0, hapNodes.destinationHAP?.level || 0);
      // Higher hierarchy levels = larger curveHeight
      const levelBasedMultiplier = 1.0 + maxLevel * 0.3;
      return baseCurveHeight * curveHeight * levelBasedMultiplier;
    }

    return baseCurveHeight * curveHeight;
  }, [
    communicationLayout,
    commCurveHeightDependsOnDistance,
    enableEdgeBundling,
    enable3DHAPAlgorithm,
    hapNodes,
    curveHeight,
  ]);

  const lastValuesRef = useRef({
    beta: 0.8,
    enable3DHAPAlgorithm: false,
    enableEdgeBundling: false,
    layoutHash: '',
    hapNodesHash: '',
    scatterRadius: 0.5,
    edgeBundlingStreamline: true,
    leafPackagesOnly: false,
    curveHeight: 0,
  });

  const layoutHash = useMemo(() => {
    if (!communicationLayout) return '';
    return `${communicationLayout.startX}|${communicationLayout.startY}|${communicationLayout.startZ}|${communicationLayout.endX}|${communicationLayout.endY}|${communicationLayout.endZ}`;
  }, [communicationLayout]);

  const hapNodesHash = useMemo(() => {
    if (!hapNodes) return '';
    return `${hapNodes.originHAP?.id || ''}|${hapNodes.destinationHAP?.id || ''}`;
  }, [hapNodes]);

  const finalLayout = useMemo(() => {
    if (!communicationLayout) return undefined;

    const startPoint = new THREE.Vector3(
      communicationLayout.startX,
      communicationLayout.startY,
      communicationLayout.startZ
    );
    const endPoint = new THREE.Vector3(communicationLayout.endX, communicationLayout.endY, communicationLayout.endZ);

    const updatedLineThickness = calculateLineThickness(communicationModel, commThickness);

    if (isEdgeBundlingNone) {
      if (communicationLayout instanceof BundledCommunicationLayout) {
        const normalLayout = new CommunicationLayout(communicationModel);
        normalLayout.startPoint = communicationLayout.startPoint;
        normalLayout.endPoint = communicationLayout.endPoint;
        normalLayout.lineThickness = updatedLineThickness;
        return normalLayout;
      }
      const updatedLayout = communicationLayout.copy();
      updatedLayout.lineThickness = updatedLineThickness;
      return updatedLayout;
    }

    const sourceCityId =
      'parentCityId' in communicationModel.sourceEntity
        ? communicationModel.sourceEntity.parentCityId
        : communicationModel.sourceEntity.id;

    const targetCityId =
      'parentCityId' in communicationModel.targetEntity
        ? communicationModel.targetEntity.parentCityId
        : communicationModel.targetEntity.id;

    const isInterApp = sourceCityId !== targetCityId;

    const shouldUse3DHAPForThisEdge = is3DHAPAlgorithm && !isInterApp;
    let shouldUseForceDirectedForThisEdge = isForceDirectedAlgorithm || (is3DHAPAlgorithm && isInterApp);

    let bundledLayout: BundledCommunicationLayout;

    if (communicationLayout instanceof BundledCommunicationLayout) {
      bundledLayout = communicationLayout.copy();
      bundledLayout.lineThickness = updatedLineThickness;
    } else {
      bundledLayout = new BundledCommunicationLayout(communicationModel, startPoint, endPoint, updatedLineThickness);
    }

    if (shouldUse3DHAPForThisEdge) {
      if (hapNodes) {
        bundledLayout.setHAPNodes(hapNodes.originHAP, hapNodes.destinationHAP);
        bundledLayout.setBeta(beta);
        bundledLayout.setScatterRadius(scatterRadius);
        bundledLayout.setStreamline(edgeBundlingStreamline);
        bundledLayout.setLeafPackagesOnly(leafPackagesOnly);
        bundledLayout.setUseForceDirected(false);
      } else {
        // Fallback
        shouldUseForceDirectedForThisEdge = true;
      }
    }

    if (shouldUseForceDirectedForThisEdge) {
      bundledLayout.setUseForceDirected(true);

      const isCircleLayout = buildingLayoutAlgorithm === 'circle';
      const type = isInterApp ? 'inter-app' : 'intra-app';

      globalBundlingService.addEdge(communicationModel.id, startPoint, endPoint, {
        type,
        app1Id: sourceCityId,
        app2Id: targetCityId,
        sourceId: communicationModel.sourceEntity?.id,
        targetId: communicationModel.targetEntity?.id,
        use3DHAP: false,
        isCircleLayout: isCircleLayout,
      });

      const controlPoints = globalBundlingService.getBundler().getEdgeControlPoints(communicationModel.id);

      if (controlPoints && controlPoints.length > 0) {
        bundledLayout.updateControlPoints(controlPoints);
      } else {
        const midPoint = new THREE.Vector3().addVectors(startPoint, endPoint).multiplyScalar(0.5);
        midPoint.y += startPoint.distanceTo(endPoint) * 0.15;
        bundledLayout.updateControlPoints([midPoint]);
      }
    }

    return bundledLayout;
  }, [
    communicationLayout,
    communicationModel,
    commThickness,
    isEdgeBundlingNone,
    is3DHAPAlgorithm,
    isForceDirectedAlgorithm,
    hapNodes,
    beta,
    scatterRadius,
    edgeBundlingStreamline,
    leafPackagesOnly,
    forceUpdate,
    buildingLayoutAlgorithm,
    applicationElement?.id,
    globalBundlingService,
  ]);

  const bundlingStartedRef = useRef(false);

  useEffect(() => {
    if (!isForceDirectedAlgorithm) {
      bundlingStartedRef.current = false;
      globalBundlingService.stopCalculation();
      return;
    }

    if (bundlingStartedRef.current) return;

    if (globalBundlingService.edgeCount() === 0) {
      requestAnimationFrame(() => {
        if (isForceDirectedAlgorithm) {
          globalBundlingService.startCalculation();
        }
      });
      return;
    }

    bundlingStartedRef.current = true;
    globalBundlingService.startCalculation();
  }, [isForceDirectedAlgorithm]);

  useEffect(() => {
    if (!enableEdgeBundling) return;

    const unsubscribe = globalBundlingService.subscribe(() => {
      setForceUpdate((prev) => prev + 1);
    });

    return unsubscribe;
  }, [enableEdgeBundling]);

  useEffect(() => {
    if (!meshRef.current || !finalLayout) return;

    const currentValues = {
      beta,
      enable3DHAPAlgorithm,
      enableEdgeBundling,
      layoutHash,
      hapNodesHash,
      scatterRadius,
      edgeBundlingStreamline,
      leafPackagesOnly,
      curveHeight,
    };

    const lastValues = lastValuesRef.current;

    const hasChanged =
      Math.abs(currentValues.beta - lastValues.beta) > 0.001 ||
      Math.abs(currentValues.scatterRadius - lastValues.scatterRadius) > 0.001 ||
      Math.abs(currentValues.curveHeight - lastValues.curveHeight) > 0.001 ||
      currentValues.enable3DHAPAlgorithm !== lastValues.enable3DHAPAlgorithm ||
      currentValues.enableEdgeBundling !== lastValues.enableEdgeBundling ||
      currentValues.layoutHash !== lastValues.layoutHash ||
      currentValues.edgeBundlingStreamline !== lastValues.edgeBundlingStreamline ||
      currentValues.leafPackagesOnly !== lastValues.leafPackagesOnly ||
      currentValues.hapNodesHash !== lastValues.hapNodesHash;

    if (!hasChanged) {
      return;
    }

    // Only do necessary updates
    meshRef.current.layout = finalLayout as any;
    meshRef.current.enableEdgeBundling = enableEdgeBundling;
    meshRef.current.enable3DHAPAlgorithm = enable3DHAPAlgorithm;
    meshRef.current.beta = beta;
    meshRef.current.scatterRadius = scatterRadius;
    meshRef.current.leafPackagesOnly = leafPackagesOnly;
    meshRef.current.curveHeight = curveHeight;

    if (enableEdgeBundling && enable3DHAPAlgorithm && hapNodes && hapSystem) {
      meshRef.current.initializeHAPSystem(
        hapSystem,
        hapNodes.originHAP,
        hapNodes.destinationHAP,
        edgeBundlingStreamline
      );
    }
    ClazzCommunicationMesh.clearSharedGeometries();
    meshRef.current.requestRender();

    lastValuesRef.current = currentValues;
  }, [
    finalLayout,
    enableEdgeBundling,
    enable3DHAPAlgorithm,
    hapNodes,
    hapSystem,
    beta,
    layoutHash,
    hapNodesHash,
    scatterRadius,
    edgeBundlingStreamline,
    leafPackagesOnly,
    computedCurveHeight,
  ]);

  useEffect(() => {
    if (!meshRef.current || !finalLayout) return;

    meshRef.current.layout = finalLayout as any;
    meshRef.current.enableEdgeBundling = enableEdgeBundling;
    meshRef.current.enable3DHAPAlgorithm = enable3DHAPAlgorithm;
    meshRef.current.beta = beta;
    meshRef.current.curveHeight = computedCurveHeight;
    meshRef.current.scatterRadius = scatterRadius;
    meshRef.current.streamline = edgeBundlingStreamline;
    meshRef.current.leafPackagesOnly = leafPackagesOnly;
    meshRef.current.enableEdgeColoring = enableEdgeColoring;
    meshRef.current.communicationStartColor = new THREE.Color(communicationStartColor);
    meshRef.current.communicationEndColor = new THREE.Color(communicationEndColor);
    meshRef.current.defaultColor = new THREE.Color(communicationColor);

    if (enableEdgeBundling && enable3DHAPAlgorithm && hapNodes && hapSystem) {
      meshRef.current.initializeHAPSystem(hapSystem, hapNodes.originHAP, hapNodes.destinationHAP);
    }

    meshRef.current.render();
  }, [
    finalLayout,
    enableEdgeBundling,
    enable3DHAPAlgorithm,
    hapNodes,
    hapSystem,
    beta,
    computedCurveHeight,
    scatterRadius,
    communicationColor,
    communicationStartColor,
    communicationEndColor,
    enableEdgeColoring,
  ]);

  // Initialize HAP system on the mesh when it's created
  useEffect(() => {
    if (meshRef.current && enableEdgeBundling && enable3DHAPAlgorithm && hapNodes && hapSystem) {
      meshRef.current.initializeHAPSystem(hapSystem, hapNodes.originHAP, hapNodes.destinationHAP);
      meshRef.current.beta = beta;
      meshRef.current.enable3DHAPAlgorithm = true;
      meshRef.current.enableEdgeBundling = true;
    } else if (meshRef.current) {
      // Ensure 3D-HAP is disabled when not needed
      meshRef.current.enable3DHAPAlgorithm = false;
      meshRef.current.enableEdgeBundling = enableEdgeBundling;

      if (!enableEdgeBundling) {
        meshRef.current.clearHAPSystem();
      }
    }
  }, [meshInstance, enableEdgeBundling, enable3DHAPAlgorithm, hapNodes, hapSystem, beta]);

  useEffect(() => {
    const currentApplicationId = applicationElement?.id;
    const communicationId = communicationModel.id;
    const currentScene = scene;
    const currentMesh = meshRef.current;
    return () => {
      // Cleanup when component unmounts: dispose the mesh
      if (currentMesh) {
        currentMesh.disposeRecursively();
      }
      // Remove HAP visualization group from the scene for this application
      if (currentApplicationId) {
        const landscapeGroup = currentScene.children.find((child) => child.type === 'Group' && child.scale.x < 1);
        if (landscapeGroup) {
          const groupName = `HAP_GROUP_${currentApplicationId}`;
          const hapGroup = landscapeGroup.children.find((child: any) => child.name === groupName) as
            THREE.Group | undefined;
          if (hapGroup) {
            landscapeGroup.remove(hapGroup);
            for (let i = hapGroup.children.length - 1; i >= 0; i--) {
              const child = hapGroup.children[i];
              if (child instanceof THREE.Line && child.geometry) {
                child.geometry.dispose();
              } else if (child instanceof THREE.InstancedMesh) {
                child.dispose();
              }
            }
          }
        }
      }
      globalBundlingService.removeEdge(communicationId);
    };
  }, []);

  // When application changes, clear the entire geometry cache
  useEffect(() => {
    if (applicationElement?.id) {
      // Clear shared geometries when switching applications
      ClazzCommunicationMesh.clearSharedGeometries();
    }
  }, [applicationElement?.id]);

  useEffect(() => {
    // Only visualize application-level HAP trees for intra-app communications
    // Landscape-level HAP tree is visualized by LandscapeHAPVisualizer for inter-app communications
    if (!applicationElement?.id || !showHAPTree || isInterAppCommunication) {
      // Clean up application-specific HAP visualization if disabled
      if (applicationElement?.id && !showHAPTree) {
        const landscapeGroup = scene.children.find((child) => child.type === 'Group' && child.scale.x < 1);
        if (landscapeGroup) {
          const groupName = `HAP_GROUP_${applicationElement.id}`;
          const hapGroup = landscapeGroup.children.find((child: any) => child.name === groupName) as THREE.Group;

          if (hapGroup) {
            landscapeGroup.remove(hapGroup);
            // Dispose of HAP group children
            for (let i = hapGroup.children.length - 1; i >= 0; i--) {
              const child = hapGroup.children[i];
              if (child instanceof THREE.Line && child.geometry) {
                child.geometry.dispose();
              } else if (child instanceof THREE.InstancedMesh) {
                child.dispose();
              }
            }
          }
        }
      }
      return;
    }

    // Visualize application-level HAP tree for intra-app communications
    hapSystemManager.visualizeHAPs(applicationElement.id, scene);
  }, [applicationElement?.id, scene, showHAPTree, isInterAppCommunication, hapSystem]);

  useEffect(() => {
    if (!enableEdgeBundling || !enable3DHAPAlgorithm) return;

    const newStreamlineHash = `${edgeBundlingStreamline}_${beta}_${scatterRadius}`;

    if (newStreamlineHash !== streamlineHash) {
      if (meshRef.current) {
        if (meshRef.current.geometry) {
          meshRef.current.releaseSharedGeometry(meshRef.current.geometry);
        }
        meshRef.current.streamline = edgeBundlingStreamline;
        meshRef.current._needsRender = true;
        meshRef.current.requestRender();
      }

      setStreamlineHash(newStreamlineHash);
    }
  }, [edgeBundlingStreamline, beta, scatterRadius, enableEdgeBundling, enable3DHAPAlgorithm]);

  useEffect(() => {
    if (!meshRef.current) return;

    meshRef.current.setHAPElevationSettings?.({
      class: hapClassElevation,
      package: hapPackageElevation,
      application: hapApplicationElevation,
      useRelative: hapUseRelativeElevation,
    });
  }, [hapClassElevation, hapPackageElevation, hapApplicationElevation, hapUseRelativeElevation, meshInstance]);
  const constructorArgs = useMemo<ThreeElements['clazzCommunicationMesh']['args']>(() => {
    const dataModel = new ClazzCommuMeshDataModel(communicationModel, communicationModel.id);
    return [dataModel, { enable3DHAPAlgorithm }];
  }, [communicationModel, enable3DHAPAlgorithm]);

  if (!evoConfig.renderDynamic) {
    return null;
  }

  // Skip rendering recursive communications when edge bundling is active
  if (enableEdgeBundling && communicationLayout?.startPoint.equals(communicationLayout.endPoint)) {
    return null;
  }

  return (
    <clazzCommunicationMesh
      layers={sceneLayers.Communication}
      key={`${enableEdgeBundling}-${enable3DHAPAlgorithm}`}
      {...(enableHoverEffects && {
        onPointerOver: handleOnPointerOver,
        onPointerOut: handleOnPointerOut,
      })}
      onClick={handleClickWithPrevent}
      onDoubleClick={handleDoubleClickWithPrevent}
      name={
        'Communication between ' + communicationModel.sourceEntity.name + ' and ' + communicationModel.targetEntity.name
      }
      args={constructorArgs}
      arrowColor={new THREE.Color(arrowColor)}
      arrowOffset={arrowOffset}
      layout={finalLayout}
      arrowWidth={arrowWidth}
      curveHeight={computedCurveHeight}
      defaultColor={new THREE.Color(communicationColor)}
      highlighted={isHighlighted}
      highlightingColor={highlightingColor}
      isHovered={enableHoverEffects && isHovered}
      ref={attachMesh}
      // Edge Bundling props
      enableEdgeBundling={enableEdgeBundling}
      bundleGroupId={
        enableEdgeBundling && !enable3DHAPAlgorithm
          ? communicationModel.sourceEntity.id + '_' + communicationModel.targetEntity.id
          : null
      }
      enableEdgeColoring={enableEdgeColoring}
      communicationStartColor={new THREE.Color(communicationStartColor)}
      communicationEndColor={new THREE.Color(communicationEndColor)}
      // 3D-HAP props
      beta={beta}
      enable3DHAPAlgorithm={enable3DHAPAlgorithm}
      scatterRadius={scatterRadius}
    />
  );
}
