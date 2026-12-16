import TraceOverlay from 'explorviz-frontend/src/view-objects/trace/trace-overlay';
import { Magnify } from '@malte-hansen/magnify-r3f';
import { CameraControls, PerspectiveCamera, Stats } from '@react-three/drei';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import type { XRStore } from '@react-three/xr';
import { createXRStore, IfInSessionMode, TeleportTarget, XR, XROrigin } from '@react-three/xr';
import SnapshotCameraRestore from 'explorviz-frontend/src/components/canvas/camera/snapshot-camera-restore';
import useLandscapeDataWatcher from 'explorviz-frontend/src/hooks/landscape-data-watcher';
import { useMinimizedEntityIds } from 'explorviz-frontend/src/utils/city-rendering/minimized-districts';
import {
  CLICK_PREVENTION_DEFAULTS,
  isContextMenuClick,
} from 'explorviz-frontend/src/hooks/useClickPreventionOnDoubleClick';
import {
  INITIAL_CAMERA_POSITION,
  useCameraControls,
} from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useConfigurationStore } from 'explorviz-frontend/src/stores/configuration';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { calculateAggregatedCommunications } from 'explorviz-frontend/src/utils/city-rendering/communication-computer';
import { EntityVisibilityProvider } from 'explorviz-frontend/src/components/canvas/entity-visibility-provider';
import { emitContextMenuFromWorld } from 'explorviz-frontend/src/utils/context-menu/context-menu-bridge';
import { contextMenuPickAt } from 'explorviz-frontend/src/utils/context-menu/context-menu-world-pick';
import ControllerMenu from 'explorviz-frontend/src/components/canvas/input/controller-menu';
import { areArraysEqual } from 'explorviz-frontend/src/utils/arrays';
import { getAllIdsOfFlatLandscape } from 'explorviz-frontend/src/schemes/flat-landscape';
import { LandscapeData } from 'explorviz-frontend/src/schemes/landscape-data';
import { useRoomLayout } from 'explorviz-frontend/src/collaboration/layout';
import { AnimatedPing } from 'explorviz-frontend/src/view-objects/ping/animated-ping';
import CodeCity from 'explorviz-frontend/src/view-objects/city/code-city';
import Communication from 'explorviz-frontend/src/view-objects/communication/communication';
import { forceDirectedBundling } from 'explorviz-frontend/src/view-objects/communication/edge-bundling/force-directed-bundling';
import { clearHAPTreeCache } from 'explorviz-frontend/src/view-objects/communication/edge-bundling/hap-tree-builder';
import HAPTreeView from 'explorviz-frontend/src/view-objects/communication/edge-bundling/hap-tree-view';
import ImmersiveSphere from 'explorviz-frontend/src/view-objects/immersive/immersive-sphere';
import ImmersiveInterface from 'explorviz-frontend/src/view-objects/immersive/immersive-interface';
import SemanticZoomDriver from 'explorviz-frontend/src/semantic-zoom/semantic-zoom-driver';
import LandscapeR3F from 'explorviz-frontend/src/view-objects/landscape';
import {
  type CSSProperties,
  memo,
  type MouseEvent as ReactMouseEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import ContextMenuWorldPickRegister from 'explorviz-frontend/src/components/canvas/input/context-menu-world-pick-register';
import CityImageCaptureRegister from 'explorviz-frontend/src/components/canvas/city-image-capture-register';
import HotkeyHandler from 'explorviz-frontend/src/components/canvas/input/hotkey-handler';
import ParticipantPresenceIndicators, {
  PresenceSender,
} from 'explorviz-frontend/src/components/canvas/collaboration/participant-presence';
import RemoteImmersiveIndicators from 'explorviz-frontend/src/components/canvas/collaboration/remote-immersive-indicators';
import HostTileProjection from 'explorviz-frontend/src/components/canvas/screen-wall/host-tile-projection';
import ScreenWallOutline from 'explorviz-frontend/src/components/canvas/screen-wall/screen-wall-outline';
import SpectateCameraController from 'explorviz-frontend/src/components/canvas/camera/spectate-camera-controller';
import ImmersiveCameraHandler from 'explorviz-frontend/src/components/canvas/camera/immersive-view-camrea-handler';
import MinimapView from 'explorviz-frontend/src/components/canvas/minimap/minimap-view';
import { useRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';

/**
 * Helper component to configure the main camera's layers.
 * Must be placed inside the Canvas to access the R3F state.
 */
function CameraLayerHandler() {
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    // The main camera should be able to see all labels
    camera.layers.enableAll();
  }, [camera]);

  return null;
}

/**
 * Aggregates the communication anew whenever other entities are shown:
 * communication in a closed District, closed by the user or collapsed by
 * semantic zoom, merges into one line ending at that District. A component of
 * its own so that semantic zoom does not re-render the whole canvas.
 */
function CommunicationAggregation() {
  const buildingCommunications = useModelStore((state) => state.buildingCommunications);
  const closedDistrictIds = useRenderedDistricts((districts) => districts.closedDistrictIds);
  const closedCityIds = useRenderedDistricts((districts) => districts.closedCityIds);

  useEffect(() => {
    calculateAggregatedCommunications();
  }, [buildingCommunications, closedDistrictIds, closedCityIds]);

  return null;
}

// Memoized: the surrounding page re-renders for every panel interaction,
// which must not re-render the scene.
export default memo(CanvasWrapper);

function CanvasWrapper({
  landscapeData,
  xrStore,
}: {
  landscapeData: LandscapeData | null;
  xrStore?: XRStore | undefined;
}) {
  const layoutMap = useLayoutStore((state) => state.fullLayoutMap);
  const layoutRevision = useLayoutStore((state) => state.layoutRevision);
  // In a Room, the Host's places and options lay out everyone's landscape
  const roomLayout = useRoomLayout();
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  // Stable store: createXRStore() during render leaked WebGL contexts via IWER.
  const [desktopXrStore] = useState(() => createXRStore({ offerSession: false, emulate: false }));
  const resolvedXrStore = xrStore ?? desktopXrStore;

  const loadedFloorTexture = useLoader(THREE.TextureLoader, 'extended-reality/images/materials/floor.jpg');
  // Configure a clone so the shared, cached loader result stays untouched.
  const floorTexture = useMemo(() => {
    const texture = loadedFloorTexture.clone();
    texture.repeat.set(200, 200);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
  }, [loadedFloorTexture]);

  const lastFlatLandscapeIdsRef = useRef<string[]>([]);

  const [directionalLight, setDirectionalLight] = useState<THREE.DirectionalLight | null>(null);

  const {
    cityLayoutAlgorithm,
    districtLayoutAlgorithm,
    cityLabelMargin,
    cityAspectRatio,
    cityDistance,
    cityPadding,
    cityMargin,
    cityGeometryOverrides,
    cameraFar,
    cameraFov,
    cameraNear,
    castShadows,
    districtLabelPlacement,
    buildingFootprint,
    buildingLayoutAlgorithm,
    buildingWidthMetric,
    buildingMetricMapping,
    buildingMetricAnchor,
    buildingWidthMultiplier,
    buildingDepthMetric,
    buildingDepthMultiplier,
    buildingMargin,
    closedDistrictHeight,
    openedDistrictHeight,
    enableSemanticZoom,
    layoutEngine,
    districtLabelMargin,
    districtPadding,
    sceneBackgroundColor,
    showAxesHelper,
    showFpsCounter,
    showLightHelper,
    spiralCenterOffset,
    spiralGap,
    leftMouseButtonAction,
    middleMouseButtonAction,
    mouseWheelAction,
    rightMouseButtonAction,
    isMagnifierActive,
    magnifierZoom,
    magnifierExponent,
    magnifierRadius,
    magnifierOutlineColor,
    magnifierOutlineThickness,
    magnifierAntialias,
  } = useUserSettingsStore(
    useShallow((state) => ({
      cityLayoutAlgorithm: state.visualizationSettings.cityLayoutAlgorithm.value,
      districtLayoutAlgorithm: state.visualizationSettings.districtLayoutAlgorithm.value,
      cityLabelMargin: state.visualizationSettings.cityLabelMargin,
      cityAspectRatio: state.visualizationSettings.cityAspectRatio,
      cityDistance: state.visualizationSettings.cityDistance,
      cityPadding: state.visualizationSettings.cityPadding,
      cityMargin: state.visualizationSettings.cityMargin,
      cityGeometryOverrides: state.visualizationSettings.cityGeometryOverrides,
      cameraFar: state.visualizationSettings.cameraFar.value,
      cameraFov: state.visualizationSettings.cameraFov.value,
      cameraNear: state.visualizationSettings.cameraNear.value,
      castShadows: state.visualizationSettings.castShadows.value,
      buildingFootprint: state.visualizationSettings.buildingFootprint,
      buildingLayoutAlgorithm: state.visualizationSettings.buildingLayoutAlgorithm.value,
      buildingMargin: state.visualizationSettings.buildingMargin.value,
      buildingWidthMetric: state.visualizationSettings.buildingWidthMetric.value,
      buildingMetricMapping: state.visualizationSettings.buildingMetricMapping.value,
      buildingMetricAnchor: state.visualizationSettings.buildingMetricAnchor.value,
      buildingWidthMultiplier: state.visualizationSettings.buildingWidthMultiplier.value,
      buildingDepthMetric: state.visualizationSettings.buildingDepthMetric.value,
      buildingDepthMultiplier: state.visualizationSettings.buildingDepthMultiplier.value,
      closedDistrictHeight: state.visualizationSettings.closedDistrictHeight,
      districtLabelPlacement: state.visualizationSettings.districtLabelPlacement.value,
      openedDistrictHeight: state.visualizationSettings.openedDistrictHeight,
      enableSemanticZoom: state.visualizationSettings.enableSemanticZoom.value,
      layoutEngine: state.visualizationSettings.layoutEngine.value,
      districtLabelMargin: state.visualizationSettings.districtLabelMargin,
      districtPadding: state.visualizationSettings.districtPadding,
      sceneBackgroundColor: state.visualizationSettings.backgroundColor.value,
      showAxesHelper: state.visualizationSettings.showAxesHelper.value,
      showFpsCounter: state.visualizationSettings.showFpsCounter.value,
      showLightHelper: state.visualizationSettings.showLightHelper.value,
      spiralCenterOffset: state.visualizationSettings.spiralCenterOffset.value,
      spiralGap: state.visualizationSettings.spiralGap.value,
      leftMouseButtonAction: state.visualizationSettings.leftMouseButtonAction.value,
      mouseWheelAction: state.visualizationSettings.mouseWheelAction.value,
      rightMouseButtonAction: state.visualizationSettings.rightMouseButtonAction.value,
      middleMouseButtonAction: state.visualizationSettings.middleMouseButtonAction.value,
      isMagnifierActive: state.visualizationSettings.isMagnifierActive.value,
      magnifierZoom: state.visualizationSettings.magnifierZoom.value,
      magnifierExponent: state.visualizationSettings.magnifierExponent.value,
      magnifierRadius: state.visualizationSettings.magnifierRadius.value,
      magnifierOutlineColor: state.visualizationSettings.magnifierOutlineColor.value,
      magnifierOutlineThickness: state.visualizationSettings.magnifierOutlineThickness.value,
      magnifierAntialias: state.visualizationSettings.magnifierAntialias.value,
    }))
  );

  const removedDistrictIds = useVisualizationStore((state) => state.removedDistrictIds);
  const showHAPTree = useUserSettingsStore(
    ({ visualizationSettings: settings }) =>
      settings.showHAPTree.value && settings.edgeBundlingAlgorithm.value === '3D-HAP'
  );

  const cameraControlsRef = useRef<CameraControls>(null!);
  // Rotate-in-place controls for exactly as long as a building is inspected.
  // Derived from the store rather than set once the camera has arrived, so
  // leaving mid-flight cannot leave the controls locked.
  const immersiveCameraLocked = useImmersiveViewStore((state) => state.activeMeshId !== null);

  // Initialize camera controls store
  useCameraControls(cameraControlsRef);

  // Function to map setting values to camera controls mouse button constants
  const getMouseMapping = (action: string): number => {
    switch (action) {
      case 'NONE':
        return 0; // None
      case 'ROTATE':
        return 1; // ROTATE
      case 'TRUCK':
        return 2; // TRUCK
      case 'SCREEN_PAN':
        return 4; // SCREEN_PAN
      case 'OFFSET':
        return 8; // SCREEN_PAN
      case 'DOLLY':
        return 16; // DOLLY
      case 'ZOOM':
        return 32; // ZOOM
      default:
        return 0; // None
    }
  };

  const { isCommRendered } = useConfigurationStore(
    useShallow((state) => ({
      isCommRendered: state.isCommRendered,
    }))
  );

  const relayout = useLandscapeDataWatcher(landscapeData);
  const minimizedDistrictIds = useMinimizedEntityIds();

  const { resetVisualizationState } = useVisualizationStore(
    useShallow((state) => ({
      resetVisualizationState: state.actions.resetVisualizationState,
    }))
  );

  const [position, setPosition] = useState(new THREE.Vector3());

  const { buildingCommunications, aggregatedCommunications } = useModelStore(
    useShallow((state) => ({
      buildingCommunications: state.buildingCommunications,
      aggregatedCommunications: state.aggregatedCommunications,
    }))
  );

  const allAggregatedCommunications = useMemo(
    () => Object.values(aggregatedCommunications),
    [aggregatedCommunications]
  );

  useEffect(() => {
    if (!landscapeData?.flatLandscapeData) {
      lastFlatLandscapeIdsRef.current = [];
      return;
    }

    const currentFlatLandscapeIds = getAllIdsOfFlatLandscape(landscapeData.flatLandscapeData);
    if (areArraysEqual(currentFlatLandscapeIds, lastFlatLandscapeIdsRef.current)) {
      return;
    }
    lastFlatLandscapeIdsRef.current = currentFlatLandscapeIds;

    // Reset edge bundling state when the landscape changes so stale edges
    // from a previous session do not prevent new edges from being registered.
    forceDirectedBundling.reset();

    // Clear all HAP systems so they are rebuilt fresh for the new landscape.
    clearHAPTreeCache();

    // The cities count too: they can be closed and highlighted
    const cityIds = new Set(
      useModelStore
        .getState()
        .getAllCities()
        .filter((city) => !removedDistrictIds.has(city.id))
        .map((city) => city.id)
    );

    const allDistricts = useModelStore
      .getState()
      .getAllDistricts()
      .filter((district) => !removedDistrictIds.has(district.id));
    const districtIds = new Set(allDistricts.map((district) => district.id));

    const allBuildings = useModelStore
      .getState()
      .getAllBuildings()
      .filter((building) => !removedDistrictIds.has(building.id));
    const buildingIds = new Set(allBuildings.map((building) => building.id));

    const communicationIds = new Set(Object.values(buildingCommunications).map((comm) => comm.id));

    const entityIds = new Set([...cityIds, ...districtIds, ...buildingIds, ...communicationIds]);

    // Remove all ids that are no longer part of the landscape
    useVisualizationStore.getState().actions.filterEntityIds(entityIds);
  }, [landscapeData, buildingCommunications, removedDistrictIds]);

  // The landscape data watcher lays the landscape out when its data changes; this covers everything
  // else the layout depends on.
  useEffect(() => {
    relayout();
  }, [
    districtLabelPlacement,
    cityLabelMargin,
    cityAspectRatio,
    cityDistance,
    cityLayoutAlgorithm,
    cityPadding,
    cityMargin,
    cityGeometryOverrides,
    buildingDepthMetric,
    buildingDepthMultiplier,
    buildingFootprint,
    buildingLayoutAlgorithm,
    buildingMargin,
    buildingWidthMetric,
    buildingMetricMapping,
    buildingMetricAnchor,
    buildingWidthMultiplier,
    closedDistrictHeight,
    openedDistrictHeight,
    districtLabelMargin,
    districtLayoutAlgorithm,
    districtPadding,
    layoutEngine,
    layoutRevision,
    minimizedDistrictIds,
    removedDistrictIds,
    roomLayout,
    spiralCenterOffset,
    spiralGap,
    relayout,
  ]);

  useEffect(() => {
    return () => {
      resetVisualizationState();
    };
  }, [resetVisualizationState]);

  const minimapEnabled = useUserSettingsStore((state) => state.visualizationSettings.isMinimapEnabled.value);

  const { rightClickDelayMs, allowedDelta } = CLICK_PREVENTION_DEFAULTS;
  // Only the latest pending empty-space context menu may open.
  const emptyContextMenuRequestRef = useRef(0);

  useEffect(
    () => () => {
      emptyContextMenuRequestRef.current += 1;
    },
    []
  );

  const onCanvasContextMenu = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      const hit = contextMenuPickAt(e.clientX, e.clientY);
      if (hit.kind !== 'empty') {
        return;
      }

      e.preventDefault();
      const request = ++emptyContextMenuRequestRef.current;
      const nativeEvent = e.nativeEvent;

      void isContextMenuClick(nativeEvent, { rightClickDelayMs, allowedDelta }).then((isClick) => {
        if (isClick && request === emptyContextMenuRequestRef.current) {
          emitContextMenuFromWorld(hit, nativeEvent);
        }
      });
    },
    [allowedDelta, rightClickDelayMs]
  );

  return (
    <>
      <HotkeyHandler />
      <CommunicationAggregation />
      <Canvas
        id="three-js-canvas"
        className={'webgl'}
        gl={{
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true,
        }}
        // The canvas takes the background from the variable while it is shown fullscreen, where it leaves its
        // wrapper behind.
        style={{ background: sceneBackgroundColor, '--scene-background': sceneBackgroundColor } as CSSProperties}
        onContextMenu={onCanvasContextMenu}
        onMouseMove={(e) => {
          if (isMagnifierActive) {
            setMousePos({
              x: e.clientX,
              y: window.innerHeight - e.clientY,
            });
          }
        }}
      >
        <ContextMenuWorldPickRegister />
        <CityImageCaptureRegister />
        <ImmersiveCameraHandler controlsRef={cameraControlsRef}></ImmersiveCameraHandler>
        {xrStore ? null : (
          <>
            <CameraControls
              ref={cameraControlsRef}
              dollySpeed={0.3}
              draggingSmoothTime={0.05}
              maxDistance={immersiveCameraLocked ? 0.01 : 250}
              maxPolarAngle={immersiveCameraLocked ? Math.PI : 0.5 * Math.PI}
              makeDefault
              minDistance={immersiveCameraLocked ? 0 : 1}
              mouseButtons={
                immersiveCameraLocked
                  ? {
                      left: 1, // ROTATE
                      middle: 0,
                      wheel: 0,
                      right: 1, // ROTATE
                    }
                  : {
                      left: getMouseMapping(leftMouseButtonAction) as any,
                      middle: getMouseMapping(middleMouseButtonAction) as any,
                      wheel: getMouseMapping(mouseWheelAction) as any,
                      right: getMouseMapping(rightMouseButtonAction) as any,
                    }
              }
              smoothTime={0.5}
            />
            <PerspectiveCamera
              position={INITIAL_CAMERA_POSITION}
              fov={cameraFov}
              near={cameraNear}
              far={cameraFar}
              makeDefault
            />
            {/* Insert Layer Handler here inside the Canvas */}
            <CameraLayerHandler />
            <SnapshotCameraRestore />

            {minimapEnabled && <MinimapView mainCameraControls={cameraControlsRef} landscapeData={landscapeData} />}
            {isMagnifierActive && (
              <Magnify
                position={mousePos}
                zoom={magnifierZoom}
                exp={magnifierExponent}
                radius={magnifierRadius}
                outlineColor={parseInt(magnifierOutlineColor.replace('#', ''), 16)}
                outlineThickness={magnifierOutlineThickness}
                antialias={magnifierAntialias}
              />
            )}
            <SpectateCameraController />
            <PresenceSender />
            <HostTileProjection />
            <ScreenWallOutline />
          </>
        )}
        <XR store={resolvedXrStore}>
          <IfInSessionMode allow={['immersive-ar', 'immersive-vr']}>
            <XROrigin position={position}>
              <ControllerMenu handedness="left" />
              <ControllerMenu handedness="right" />
            </XROrigin>
            <TeleportTarget onTeleport={setPosition}>
              <Suspense>
                <mesh name="floor" position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry attach="geometry" args={[200, 200]} />
                  <meshBasicMaterial attach="material" map={floorTexture} />
                </mesh>
              </Suspense>
            </TeleportTarget>
          </IfInSessionMode>
          <EntityVisibilityProvider>
            <LandscapeR3F>
              {useModelStore
                .getState()
                .getAllCities()
                .map((city) => (
                  <CodeCity key={city.id} cityId={city.id} />
                ))}
              {isCommRendered &&
                layoutMap &&
                allAggregatedCommunications.map((communication) => (
                  <Communication key={communication.id} communication={communication} layoutMap={layoutMap} />
                ))}
              {isCommRendered && layoutMap && showHAPTree && (
                <HAPTreeView communications={allAggregatedCommunications} layoutMap={layoutMap} />
              )}
              {isCommRendered && layoutMap && <TraceOverlay layoutMap={layoutMap} />}
            </LandscapeR3F>
          </EntityVisibilityProvider>
          <RemoteImmersiveIndicators />
          <ParticipantPresenceIndicators />
          {enableSemanticZoom && <SemanticZoomDriver />}
          <AnimatedPing />
          <ambientLight />
          <directionalLight
            name="DirectionalLight"
            ref={setDirectionalLight}
            intensity={2}
            position={[5, 10, -20]}
            castShadow={castShadows}
          />
          {showLightHelper && directionalLight && <directionalLightHelper args={[directionalLight, 2, 0x0000ff]} />}
          {showFpsCounter && (
            <>
              <Stats showPanel={0} className="stats0" />
              <Stats showPanel={1} className="stats1" />
              <Stats showPanel={2} className="stats2" />
            </>
          )}
          {showAxesHelper && <axesHelper args={[5]} />}
        </XR>
        <ImmersiveSphere></ImmersiveSphere>
        <ImmersiveInterface />
      </Canvas>
    </>
  );
}
