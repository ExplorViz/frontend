import { CopilotKitProvider, type CopilotKitCoreErrorCode } from '@copilotkit/react-core/v2';
import { ChatbotContext } from 'explorviz-frontend/src/components/chatbot/chatbot-context-store';
import { CopilotErrorBoundary } from 'explorviz-frontend/src/components/chatbot/copilot-error-boundary';
import { CopilotResources } from 'explorviz-frontend/src/components/chatbot/copilot-resources';
import { CopilotTools } from 'explorviz-frontend/src/components/chatbot/copilot-tools';
import { PropsWithChildren, use } from 'react';

function handleCopilotKitError(event: {
  error: Error;
  code: CopilotKitCoreErrorCode;
  context: Record<string, unknown>;
}) {
  console.warn('[CopilotKit]', event.code, event.error.message || 'CopilotKit reported an error.', event.context);
}

/**
 * CopilotKit runtime scoped to chat UI only so opening/closing the chatbot
 * does not remount the 3D visualization.
 */
export function CopilotRuntime({ children }: PropsWithChildren) {
  const { isCopilotRuntimeReady, copilotRuntimeUrl, selectedModel, reportCopilotCrash, landscapeData } =
    use(ChatbotContext);

  if (!isCopilotRuntimeReady || !copilotRuntimeUrl) {
    return children;
  }

  const cities = Object.values(landscapeData?.flatLandscapeData?.cities ?? {});

  return (
    <CopilotErrorBoundary fallback={children} resetKey={selectedModel.agentId} onError={reportCopilotCrash}>
      {/* Each model is its own agent on the AI chat service; switching models
          switches the agent, which starts with its own conversation. */}
      <CopilotKitProvider
        runtimeUrl={copilotRuntimeUrl}
        agentId={selectedModel.agentId}
        useSingleEndpoint={false}
        enableInspector={false}
        showIntelligenceIndicator={false}
        onError={handleCopilotKitError}
      >
        <CopilotResources cities={cities} />
        <CopilotTools />
        {children}
      </CopilotKitProvider>
    </CopilotErrorBoundary>
  );
}
