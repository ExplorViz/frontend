import {
  FOCUS_LANDSCAPE_SEARCH_EVENT,
  LeftPanelContext,
} from 'explorviz-frontend/src/components/left-panel/left-panel-context';
import {
  findShortcut,
  Shortcut,
  ShortcutId,
  SHORTCUTS,
} from 'explorviz-frontend/src/components/canvas/input/shortcuts';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useConfigurationStore } from 'explorviz-frontend/src/stores/configuration';
import { RightPanelComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { useShortcutOverlayStore } from 'explorviz-frontend/src/stores/ui/shortcut-overlay-store';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useHeatmapStore } from 'explorviz-frontend/src/stores/heatmap/heatmap-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { use, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';

/**
 * Component responsible for handling global keyboard hotkeys to quickly change settings.
 * The hotkeys are declared in shortcuts.ts, which the shortcut overlay lists.
 */
export default function HotkeyHandler() {
  const { openSearch } = use(LeftPanelContext);

  const { updateSetting, visualizationSettings } = useUserSettingsStore(
    useShallow((state) => ({
      updateSetting: state.updateSetting,
      visualizationSettings: state.visualizationSettings,
    }))
  );

  const { isCommRendered, setIsCommRendered } = useConfigurationStore(
    useShallow((state) => ({
      isCommRendered: state.isCommRendered,
      setIsCommRendered: state.setIsCommRendered,
    }))
  );

  const { resetVisualizationState } = useVisualizationStore(
    useShallow((state) => ({
      resetVisualizationState: state.actions.resetVisualizationState,
    }))
  );

  const { resetCamera } = useCameraControlsStore(
    useShallow((state) => ({
      resetCamera: state.resetCamera,
    }))
  );

  const { showInfoToastMessage } = useToastHandlerStore(
    useShallow((state) => ({
      showInfoToastMessage: state.showInfoToastMessage,
    }))
  );

  useEffect(() => {
    const toggleSetting = (
      setting: 'enableAnimations' | 'showFpsCounter' | 'isMagnifierActive' | 'isMinimapEnabled' | 'showAxesHelper',
      name: string
    ) => {
      const newValue = !visualizationSettings[setting].value;
      updateSetting(setting, newValue);
      showInfoToastMessage(`${name} ${newValue ? 'enabled' : 'disabled'}`);
    };

    // One action per shortcut of the table, see shortcuts.ts; the immersive view handles its own.
    const actions: Record<Exclude<ShortcutId, 'exitImmersiveView'>, () => void> = {
      toggleShortcutOverlay: () => useShortcutOverlayStore.getState().toggle(),
      searchLandscape: () => {
        openSearch('landscape');
        // Delay so the landscape search can mount before focusing its input.
        setTimeout(() => {
          window.dispatchEvent(new Event(FOCUS_LANDSCAPE_SEARCH_EVENT));
        }, 0);
      },
      toggleAnimations: () => toggleSetting('enableAnimations', 'Animations'),
      toggleCommunication: () => {
        const newValue = !isCommRendered;
        setIsCommRendered(newValue);
        showInfoToastMessage(`Communications ${newValue ? 'enabled' : 'disabled'}`);
      },
      toggleFpsCounter: () => toggleSetting('showFpsCounter', 'FPS Counter'),
      toggleHeatmap: () => {
        const newValue = !useHeatmapStore.getState().heatmapEnabled;
        useHeatmapStore.getState().setHeatmapEnabled(newValue);
        showInfoToastMessage(`Heatmap ${newValue ? 'enabled' : 'disabled'}`);
      },
      toggleMagnifier: () => toggleSetting('isMagnifierActive', 'Magnifier'),
      toggleMinimap: () => toggleSetting('isMinimapEnabled', 'Mini Map'),
      toggleAxesHelper: () => toggleSetting('showAxesHelper', 'Axes Helper'),
      resetCamera: () => {
        resetCamera();
        showInfoToastMessage('Returned to origin');
      },
      resetVisualization: () => {
        resetVisualizationState();
        showInfoToastMessage('Visualization state reset');
      },
      // The Snapshot focuses its name input when opened
      newSnapshot: () => usePanelsStore.getState().open('right', RightPanelComponent.Snapshot),
    };
    const ids = Object.keys(actions) as (keyof typeof actions)[];

    const handleKeyDown = (event: KeyboardEvent) => {
      const id = findShortcut(event, ids);
      if (!id) {
        return;
      }
      // While the overlay lists the shortcuts, keys only close it, so nothing changes behind it.
      if (useShortcutOverlayStore.getState().show && id !== 'toggleShortcutOverlay') {
        return;
      }
      if ((SHORTCUTS[id] as Shortcut).preventDefault) {
        event.preventDefault();
      }
      actions[id]();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    visualizationSettings,
    isCommRendered,
    updateSetting,
    setIsCommRendered,
    resetVisualizationState,
    resetCamera,
    showInfoToastMessage,
    openSearch,
  ]);

  return null;
}
