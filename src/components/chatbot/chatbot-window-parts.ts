/*
 * What the chat window needs of CopilotKit. Everything that imports CopilotKit
 * is reached through this module only, which the chat widget loads when the
 * chat is first opened: CopilotKit and what it brings along (Markdown and
 * formula rendering, schemas, ...) is of no use to someone who only looks at a
 * landscape, and would otherwise be loaded before the landscape is.
 */
export { ChatbotChat } from 'explorviz-frontend/src/components/chatbot/chatbot-chat';
export { CopilotRuntime } from 'explorviz-frontend/src/components/chatbot/copilot-runtime';
export { ResetButton } from 'explorviz-frontend/src/components/chatbot/reset-button';
export { StudyDownloadButton } from 'explorviz-frontend/src/components/chatbot/study-download-button';
