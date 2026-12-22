import { ChatHistoryItem } from "core";
import { findConversationSummaryCutoff } from "core/util/conversationSummary";

// Compact automatically once this share of the context is in use. Compacting
// before the core prunes old messages keeps the prompt prefix stable, so a
// local server can reuse its cached prompt instead of re-reading all tokens.
export const AUTO_COMPACT_THRESHOLD = 0.8;

// Keep this share of the active conversation as recent tail after compaction.
export const AUTO_COMPACT_KEEP_TAIL_RATIO = 0.25;

// Do not compact very small conversations.
export const AUTO_COMPACT_MIN_CHARS = 20_000;

export interface AutoCompactInput {
  history: ChatHistoryItem[];
  didPrune: boolean;
  contextPercentage?: number;
}

function contentChars(content: unknown): number {
  if (!content) {
    return 0;
  }
  if (typeof content === "string") {
    return content.length;
  }
  if (Array.isArray(content)) {
    return content.reduce((sum, part) => {
      const text = (part as { text?: unknown })?.text;
      return sum + (typeof text === "string" ? text.length : 0);
    }, 0);
  }
  return 0;
}

function historyItemChars(item: ChatHistoryItem): number {
  // Tool outputs are re-inserted from their assistant item's toolCallStates,
  // so counting the separate tool item as well would double count them.
  if (item.message.role === "tool") {
    return 0;
  }
  let chars = contentChars(item.message.content);

  if (item.message.role === "assistant") {
    for (const toolCall of item.message.toolCalls ?? []) {
      chars +=
        (toolCall.function?.name?.length ?? 0) +
        (toolCall.function?.arguments?.length ?? 0);
    }
    for (const state of item.toolCallStates ?? []) {
      for (const output of state.output ?? []) {
        chars +=
          contentChars(output.content) + (output.description?.length ?? 0);
      }
    }
  }

  for (const contextItem of item.contextItems ?? []) {
    chars +=
      contentChars(contextItem.content) +
      (contextItem.description?.length ?? 0);
  }

  return chars;
}

export interface AutoCompactionRange {
  /** Visible user/assistant item that stores the summary for the UI. */
  summaryIndex: number;
  /** Last history item covered by the summary; can be a tool message. */
  cutoffIndex: number;
}

/**
 * Returns the range to summarize, or null when no automatic compaction is
 * needed. The summary covers history through cutoffIndex (including tool
 * output), while the summary text is stored on summaryIndex, a visible
 * user or assistant item.
 */
export function getAutoCompactionRange({
  history,
  didPrune,
  contextPercentage,
}: AutoCompactInput): AutoCompactionRange | null {
  const needsCompaction =
    didPrune || (contextPercentage ?? 0) >= AUTO_COMPACT_THRESHOLD;
  if (!needsCompaction) {
    return null;
  }
  if (history.length < 2) {
    return null;
  }

  // Only content after the latest summary and its covered cutoff is active.
  let lastSummaryIndex = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].conversationSummary) {
      lastSummaryIndex = i;
      break;
    }
  }
  const startIndex =
    lastSummaryIndex === -1
      ? 0
      : findConversationSummaryCutoff(history, lastSummaryIndex) + 1;

  const activeIndices: number[] = [];
  let totalChars = 0;
  for (let i = startIndex; i < history.length; i++) {
    const item = history[i];
    if (item.message.role === "system") {
      continue;
    }
    activeIndices.push(i);
    totalChars += historyItemChars(item);
  }

  if (activeIndices.length < 2 || totalChars < AUTO_COMPACT_MIN_CHARS) {
    return null;
  }

  const tailBudget = totalChars * AUTO_COMPACT_KEEP_TAIL_RATIO;
  let tailChars = 0;
  let boundaryPos = activeIndices.length - 1;
  // Always keep at least the newest item. Otherwise a large first message
  // with a short reply would exceed the tail budget and compact nothing.
  for (let p = activeIndices.length - 1; p > 0; p--) {
    tailChars += historyItemChars(history[activeIndices[p]]);
    boundaryPos = p;
    if (tailChars >= tailBudget) {
      break;
    }
  }

  // The kept tail must start with a message constructMessages keeps. Tool
  // outputs are re-inserted from their assistant message, so skipping them
  // prevents orphaned tool results in the tail. Prefer moving backward so a
  // trailing tool result stays together with its assistant message.
  const isKeptBoundary = (pos: number) => {
    const role = history[activeIndices[pos]]?.message.role;
    return role === "user" || role === "assistant";
  };
  if (!isKeptBoundary(boundaryPos)) {
    let previousPos = boundaryPos;
    while (previousPos > 0 && !isKeptBoundary(previousPos)) {
      previousPos--;
    }
    if (previousPos > 0 && isKeptBoundary(previousPos)) {
      boundaryPos = previousPos;
    } else {
      let nextPos = boundaryPos;
      while (nextPos < activeIndices.length && !isKeptBoundary(nextPos)) {
        nextPos++;
      }
      if (nextPos >= activeIndices.length) {
        return null;
      }
      boundaryPos = nextPos;
    }
  }

  if (boundaryPos <= 0) {
    return null;
  }
  const cutoffIndex = activeIndices[boundaryPos - 1];

  // Place the summary on a visible message (user or assistant). Tool results
  // and other hidden roles may not render in the UI, so avoid using them as
  // the carrier of the compaction indicator.
  let summaryIndex = -1;
  for (let i = cutoffIndex; i >= startIndex; i--) {
    const role = history[i]?.message.role;
    if (role === "user" || role === "assistant") {
      summaryIndex = i;
      break;
    }
  }
  if (summaryIndex === -1) {
    return null;
  }
  return { summaryIndex, cutoffIndex };
}
