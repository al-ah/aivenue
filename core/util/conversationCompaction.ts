import { ChatHistoryItem, ChatMessage, ILLM, ToolResultChatMessage } from "..";
import { HistoryManager } from "./history";
import { findConversationSummaryCutoff } from "./conversationSummary";
import { stripImages } from "./messageContent";

export const DEFAULT_COMPACTION_MAX_TOKENS = 4096;
export const MIN_COMPACTION_MAX_TOKENS = 512;
export const MAX_COMPACTION_MAX_TOKENS = 32768;

function resolveCompactionMaxTokens(maxTokens?: number): number {
  if (
    typeof maxTokens === "number" &&
    Number.isFinite(maxTokens) &&
    maxTokens > 0
  ) {
    return Math.min(
      MAX_COMPACTION_MAX_TOKENS,
      Math.max(MIN_COMPACTION_MAX_TOKENS, Math.floor(maxTokens)),
    );
  }
  return DEFAULT_COMPACTION_MAX_TOKENS;
}

const COMPACTION_PROMPT = `Create a comprehensive summary of this conversation that captures all essential information needed to continue the work seamlessly. Structure your response to preserve technical accuracy and context continuity.

Do not summarize the system message; focus on the conversation itself.

Your summary should include:

1. **Conversation Overview**: Describe the main topic and progression of the discussion, including any shifts in focus or direction.

2. **Active Development**: Detail what was being implemented, modified, or debugged most recently. Include specific technical approaches and methodologies used.

3. **Technical Stack**: List all relevant technologies, frameworks, libraries, coding patterns, and architectural decisions discussed.

4. **File Operations**: Document all files that were created, modified, or referenced, including their purposes and key changes. Include important code snippets and their locations.

5. **Solutions & Troubleshooting**: Summarize problems encountered and how they were resolved, including any debugging steps or workarounds applied.

6. **Outstanding Work**: Clearly identify any incomplete tasks, pending implementations, or next steps that were discussed. Include direct references to user requests and current progress.

If there's a previous summary in the conversation, integrate its relevant information while removing outdated details. Focus on technical precision and include specific identifiers (file paths, function names, class names, etc.) that would be essential for continuation. Write in third person and maintain an objective, technical tone.`;

export interface CompactionParams {
  sessionId: string;
  index: number;
  historyManager: HistoryManager;
  currentModel: ILLM;
  /** Maximum tokens for the summary. Defaults to DEFAULT_COMPACTION_MAX_TOKENS. */
  maxTokens?: number;
}

function buildCompactionMessages(
  historyUpToIndex: ChatHistoryItem[],
): ChatMessage[] {
  // Apply the same filtering logic as in constructMessages, but exclude the target message
  // if it already has a summary (we're re-compacting)
  let summaryContent = "";
  const lastIndex = historyUpToIndex.length - 1;
  const targetMessageHasSummary =
    lastIndex >= 0
      ? historyUpToIndex[lastIndex].conversationSummary
      : undefined;

  let filteredHistory = historyUpToIndex;
  const searchHistory = targetMessageHasSummary
    ? historyUpToIndex.slice(0, lastIndex)
    : historyUpToIndex;

  // Find the most recent conversation summary (excluding target if it has one)
  for (let i = searchHistory.length - 1; i >= 0; i--) {
    const summary = searchHistory[i].conversationSummary;
    if (summary) {
      summaryContent = summary;
      // Include messages only after the summary's real cutoff, which can be
      // a tool message that follows the visible summary carrier.
      const cutoffIndex = findConversationSummaryCutoff(searchHistory, i);
      filteredHistory = historyUpToIndex.slice(cutoffIndex + 1);
      break;
    }
  }

  const messages: ChatMessage[] = [];

  // add cancelled chat messages explicitly for cancelled tool calls
  filteredHistory.forEach((item) => {
    messages.push(item.message);
    // toolcalls only exist in an assistant message
    if (item.message.role === "assistant" && item.message.toolCalls) {
      // for every toolcall, if there is no tool message with a tool call id already, add a chat message saying that it is empty
      item.message.toolCalls.forEach((toolCall) => {
        if (
          !filteredHistory.find(
            (item) =>
              item.message.role === "tool" &&
              item.message.toolCallId === toolCall.id,
          )
        ) {
          messages.push({
            role: "tool",
            content: "Tool cancelled",
            toolCallId: toolCall.id,
          } as ToolResultChatMessage);
        }
      });
    }
  });

  // If there's a previous summary, include it as a user message at the beginning
  if (summaryContent) {
    messages.unshift({
      role: "user",
      content: `Previous conversation summary:\n\n${summaryContent}`,
    });
  }

  return messages;
}

/**
 * Summarizes a conversation history with the current model.
 * The most recent summary in the history is reused as a starting point so
 * repeated compactions do not re-read messages that were already summarized.
 */
export async function summarizeChatHistory(
  history: ChatHistoryItem[],
  currentModel: ILLM,
  maxTokens?: number,
): Promise<string> {
  if (history.length === 0) {
    throw new Error("No conversation history to compact");
  }

  const messages = buildCompactionMessages(history);
  const compactionPrompt: ChatMessage = {
    role: "user",
    content: COMPACTION_PROMPT,
  };

  const response = await currentModel.chat(
    [...messages, compactionPrompt],
    new AbortController().signal,
    {
      reasoning: false,
      maxTokens: resolveCompactionMaxTokens(maxTokens),
    },
  );

  return stripImages(response.content).trim();
}

/**
 * Summarizes a flat list of chat messages (for example the messages built by
 * the GUI) and returns the summary text.
 */
export async function summarizeChatMessages(
  messages: ChatMessage[],
  currentModel: ILLM,
  maxTokens?: number,
): Promise<string> {
  return summarizeChatHistory(
    messages.map((message) => ({ message, contextItems: [] })),
    currentModel,
    maxTokens,
  );
}

/**
 * Compacts conversation history up to a specified index by generating a summary.
 * This helper function extracts the compaction logic from the main core handler.
 *
 * @param params - Object containing sessionId, index, historyManager, and currentModel
 * @returns Promise<void> - Updates the session with the conversation summary
 */
export async function compactConversation({
  sessionId,
  index,
  historyManager,
  currentModel,
  maxTokens,
}: CompactionParams): Promise<void> {
  // Get the current session
  const session = historyManager.load(sessionId);
  if (!session.history[index]) {
    throw new Error(`No conversation history item at index ${index}`);
  }

  const summary = await summarizeChatHistory(
    session.history.slice(0, index + 1),
    currentModel,
    maxTokens,
  );

  // Update the target message with the conversation summary and mark it as
  // the cutoff for the new summary.
  const updatedHistory = session.history.map((item, itemIndex) => {
    let updated = item;
    if (updated?.conversationSummary || updated?.conversationSummaryCutoff) {
      updated = { ...updated };
      delete updated.conversationSummary;
      delete updated.conversationSummaryCutoff;
    }
    if (itemIndex === index) {
      updated = {
        ...updated,
        conversationSummary: summary,
        conversationSummaryCutoff: true,
      };
    }
    return updated;
  });

  // Update the session with the new history
  const updatedSession = {
    ...session,
    history: updatedHistory,
  };

  historyManager.save(updatedSession);
}
