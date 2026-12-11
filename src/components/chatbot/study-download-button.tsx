import { useAgent } from '@copilotkit/react-core/v2';
import { DownloadIcon } from '@primer/octicons-react';
import { shownComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { getCircularReplacer } from 'explorviz-frontend/src/utils/circular-replacer';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import { VisualizationSettingId, VisualizationSettings } from 'explorviz-frontend/src/settings/settings-schemas';
import { use } from 'react';
import Button from 'react-bootstrap/Button';
import { EditingContext } from 'explorviz-frontend/src/components/editing/editing-context-store';
import { ChatbotContext } from 'explorviz-frontend/src/components/chatbot/chatbot-context-store';
import { useDistricts } from 'explorviz-frontend/src/collaboration/districts';
import { useHighlights } from 'explorviz-frontend/src/collaboration/highlights';

function flattenSettings(settings: VisualizationSettings) {
  const flattened: Record<VisualizationSettingId, unknown> = {} as Record<VisualizationSettingId, unknown>;
  Object.entries(settings).forEach(([id, setting]) => {
    flattened[id as VisualizationSettingId] = (setting as any).value;
  });
  return flattened;
}

export function StudyDownloadButton() {
  const removedDistrictIds = useVisualizationStore((state) => state.removedDistrictIds);
  const highlightedEntityIds = useHighlights((ids) => ids);
  const closedDistrictIds = useDistricts((districts) => districts.closedDistrictIds);
  const { selectedProvider, selectedModel, landscapeData } = use(ChatbotContext);
  const leftPanel = usePanelsStore((state) => state.left);
  const rightPanel = usePanelsStore((state) => state.right);
  // Messages are read on click, so skip re-rendering on every streamed update.
  const { agent } = useAgent({ agentId: selectedModel.agentId, updates: [] });
  const { canGoBack, canGoForward } = use(EditingContext);
  const visualizationSettings = useUserSettingsStore((state) => state.visualizationSettings);

  const handleDownload = () => {
    const applicationSummary = landscapeData
      ? {
          applicationCount: landscapeData.flatLandscapeData.cities.length,
        }
      : null;

    const payload = {
      version: 1,
      createdAt: new Date().toISOString(),
      provider: selectedProvider,
      model: selectedModel,
      threadId: agent.threadId,
      messages: agent.messages,
      landscapeData,
      landscapeSummary: applicationSummary,
      resourcesSnapshot: {
        closedDistrictIds: [...closedDistrictIds],
        highlightedEntityIds: [...highlightedEntityIds],
        hoveredEntityId: useVisualizationStore.getState().hoveredEntityId,
        removedDistrictIds: [...removedDistrictIds],
        canGoBack,
        canGoForward,
        leftPanel: { open: leftPanel.open, component: shownComponent(leftPanel) },
        rightPanel: { open: rightPanel.open, component: shownComponent(rightPanel) },
        visualizationSettings: flattenSettings(visualizationSettings),
        defaultVisualizationSettings: flattenSettings(defaultVizSettings),
      },
    };

    try {
      const blob = new Blob([JSON.stringify(payload, getCircularReplacer(true), 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const fileName = `explorviz-copilot-study-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;

      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download study data', err);
    }
  };

  return (
    <Button title="Download study data (chat, landscape, resources)" variant="primary" onClick={handleDownload}>
      <DownloadIcon size="small" />
    </Button>
  );
}
