import VscodeExtensionSettings from 'explorviz-frontend/src/components/collaboration/visualization/page-setup/right-panel/vscode/vscode-extension-settings';
import HeatmapInfo from 'explorviz-frontend/src/components/heatmap/heatmap-info';
import LandscapeRenderingIndicator from 'explorviz-frontend/src/components/visualization/rendering/landscape-rendering-indicator';
import PanelContent from 'explorviz-frontend/src/components/visualization/page-setup/panels/panel-content';
import { ChatbotWidget } from 'explorviz-frontend/src/components/chatbot/chatbot-widget';
import EntityConfig from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/entity-config/entity-config';
import { RightPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/right-panel-component';
import Settings from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/settings/settings';
import Snapshot from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/snapshot/snapshot';
import { CodeAnalysisSection } from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/code-analysis-trigger/code-analysis-section';
import EntityFiltering from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/entity-filtering/entity-filtering';
import EntityFilteringApplier from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/entity-filtering/entity-filtering-applier';
import KubernetesDiagrams from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/kubernetes-diagrams/kubernetes-diagrams';
import Search from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/search/search';
import Panel from 'explorviz-frontend/src/components/visualization/page-setup/panels/panel';
import {
  defaultSearchState,
  SearchState,
  SearchTab,
  LeftPanelActions,
  LeftPanelContext,
  LeftPanelComponent,
} from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/left-panel-context';
import CanvasWrapper from 'explorviz-frontend/src/components/visualization/rendering/canvas-wrapper';
import ScreenWallTileMode from 'explorviz-frontend/src/components/visualization/rendering/screen-wall-tile-mode';
import { useIdeWebsocketStore } from 'explorviz-frontend/src/ide/ide-websocket';
import { useAnnotationHandlerStore } from 'explorviz-frontend/src/stores/ui/annotation-handler';
import {
  removeAnnotation as removeShownAnnotation,
  useAnnotations,
} from 'explorviz-frontend/src/utils/collaboration/annotations';
import { useConfigurationStore } from 'explorviz-frontend/src/stores/configuration';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { usePopupHandlerStore } from 'explorviz-frontend/src/stores/ui/popup-handler';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { enterCanvasFullscreen } from 'explorviz-frontend/src/utils/canvas-fullscreen';
import GamepadControls from 'explorviz-frontend/src/utils/controls/gamepad/gamepad-controls';
import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ChatbotProvider } from 'explorviz-frontend/src/components/chatbot/chatbot-context';
import { EntityFilteringController } from 'explorviz-frontend/src/components/chatbot/chatbot-context-store';
import CollaborationControls from 'explorviz-frontend/src/components/collaboration/visualization/page-setup/right-panel/collaboration/collaboration-controls';
import ContextMenu from 'explorviz-frontend/src/components/context-menu';
import { EditingProvider } from 'explorviz-frontend/src/components/editing/editing-context';
import TracePlayer from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/trace-player/trace-player';
import AnnotationCoordinator from 'explorviz-frontend/src/components/visualization/rendering/annotations/annotation-coordinator';
import Popups from 'explorviz-frontend/src/components/visualization/rendering/popups/popups';

export default function BrowserRendering() {
  // MARK: Stores
  const landscapeData = useRenderingServiceStore((state) => state._landscapeData);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const heatmapEnabled = useHeatmapStore((state) => state.heatmapEnabled);

  const configurationActions = useConfigurationStore(
    useShallow((state) => ({
      setIsCommRendered: state.setIsCommRendered,
    }))
  );

  const popupHandlerActions = usePopupHandlerStore(
    useShallow((state) => ({
      addPopup: state.addPopup,
      removePopup: state.removePopup,
      updatePopup: state.updatePopup,
      pinPopup: state.pinPopup,
      sharePopup: state.sharePopup,
      cleanup: state.cleanup,
    }))
  );

  const annotationHandlerState = useAnnotations();
  const annotationHandlerActions = useAnnotationHandlerStore(
    useShallow((state) => ({
      cleanup: state.cleanup,
    }))
  );

  const closeConnection = useIdeWebsocketStore((state) => state.closeConnection);

  // MARK: Event handlers

  const removeAnnotation = (annotationId: number) => {
    removeShownAnnotation(annotationId);
  };

  const setGamepadSupport = (enabled: boolean) => {
    if (gamepadControls.current) {
      gamepadControls.current.setGamepadSupport(enabled);
    }
  };

  const enterFullscreen = () => void enterCanvasFullscreen();

  // MARK: State

  // Panel buttons in the navbar choose what the panels show
  const leftPanel = usePanelsStore((state) => state.left);
  const rightPanel = usePanelsStore((state) => state.right);
  const panelActions = usePanelsStore(
    useShallow((state) => ({
      open: state.open,
      setOpen: state.setOpen,
      setAvailable: state.setAvailable,
      reset: state.reset,
    }))
  );

  // The navbar offers the panels only while they exist, and they start closed on every visit.
  useEffect(() => {
    panelActions.setAvailable(true);
    return () => {
      panelActions.setAvailable(false);
      panelActions.reset();
    };
  }, []);

  const [searchState, setSearchState] = useState<SearchState>(defaultSearchState);

  const openSearch = (tab: SearchTab, requests?: Partial<Omit<SearchState, 'selectedTab'>>) => {
    setSearchState((state) => ({ ...state, ...requests, selectedTab: tab }));
    panelActions.open('left', LeftPanelComponent.Search);
  };

  const leftPanelActions: LeftPanelActions = {
    closePanel: () => panelActions.setOpen('left', false),
    openSearch: (tab) => openSearch(tab),
    searchSpans: (spanSearchRequest) => openSearch('spans', { spanSearchRequest }),
    searchMetrics: (metricsSearchRequest) => openSearch('metrics', { metricsSearchRequest }),
    searchLogs: (logSearchRequest) => openSearch('logs', { logSearchRequest }),
  };

  // MARK: Refs

  const entityFilteringRef = useRef<EntityFilteringController | null>(null);
  const outerDiv = useRef<HTMLDivElement | null>(null);
  const gamepadControls = useRef<GamepadControls | null>(null);

  // MARK: Effects and hooks

  useEffect(function initialize() {
    // IDE Websocket connection setup
    //restartAndSetSocket(landscapeToken?.value);

    // Cleanup on component unmount
    return function cleanup() {
      configurationActions.setIsCommRendered(true);
      popupHandlerActions.cleanup();
      annotationHandlerActions.cleanup();

      closeConnection();
    };
  }, []);

  // MARK: JSX

  return (
    <EditingProvider>
      <ChatbotProvider landscapeData={landscapeData} entityFilteringControllerRef={entityFilteringRef}>
        <LeftPanelContext value={{ searchState, ...leftPanelActions }}>
          <div className="d-flex h-100">
            <div className="d-flex flex-column h-100 w-100">
              <div id="rendering" ref={outerDiv}>
                {heatmapEnabled && <HeatmapInfo />}

                <LandscapeRenderingIndicator />

                <ContextMenu>
                  <CanvasWrapper key={landscapeToken?.value ?? 'no-token'} landscapeData={landscapeData} />
                </ContextMenu>

                {landscapeData && <Popups landscapeData={landscapeData} />}

                <ScreenWallTileMode />

                {landscapeData && <EntityFilteringApplier landscapeData={landscapeData} />}

                {annotationHandlerState.annotationData.map((data) => (
                  <AnnotationCoordinator
                    key={data.annotationId}
                    annotationData={data}
                    removeAnnotation={removeAnnotation}
                  />
                ))}
              </div>
            </div>

            <ChatbotWidget />

            <Panel side="left" open={leftPanel.open}>
              <PanelContent
                shown={leftPanel.component}
                contents={[
                  {
                    value: LeftPanelComponent.Filter,
                    content: landscapeData ? (
                      <EntityFiltering ref={entityFilteringRef} landscapeData={landscapeData} />
                    ) : (
                      <p className="text-muted text-center mb-0">Load a landscape to use filters.</p>
                    ),
                  },
                  {
                    value: LeftPanelComponent.Search,
                    content: <Search />,
                  },
                  {
                    value: LeftPanelComponent.TracePlayer,
                    content: <TracePlayer />,
                  },
                  {
                    value: LeftPanelComponent.RepositoryAnalysis,
                    title: 'Git Repository Analysis',
                    content: <CodeAnalysisSection landscapeToken={landscapeToken?.value} />,
                  },
                  {
                    value: LeftPanelComponent.KubernetesDiagrams,
                    content: <KubernetesDiagrams />,
                  },
                ]}
              />
            </Panel>

            <Panel side="right" open={rightPanel.open}>
              <PanelContent
                shown={rightPanel.component}
                contents={[
                  {
                    value: RightPanelComponent.EntityConfig,
                    content: <EntityConfig />,
                  },
                  {
                    value: RightPanelComponent.Collaboration,
                    // Its heading holds the toggles of its sections
                    title: null,
                    content: <CollaborationControls />,
                  },
                  {
                    value: RightPanelComponent.VsCodeExtension,
                    title: 'VS Code Extension',
                    content: <VscodeExtensionSettings />,
                  },
                  {
                    value: RightPanelComponent.Snapshot,
                    content: (
                      <Snapshot
                        landscapeData={landscapeData}
                        annotationData={annotationHandlerState.annotationData}
                        minimizedAnnotations={annotationHandlerState.minimizedAnnotations}
                        landscapeToken={landscapeToken}
                      />
                    ),
                  },
                  {
                    value: RightPanelComponent.Settings,
                    content: <Settings enterFullscreen={enterFullscreen} setGamepadSupport={setGamepadSupport} />,
                  },
                ]}
              />
            </Panel>
          </div>
        </LeftPanelContext>
      </ChatbotProvider>
    </EditingProvider>
  );
}
