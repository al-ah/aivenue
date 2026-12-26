import { ChatHistoryItem } from "core";
import { findConversationSummaryCutoff } from "core/util/conversationSummary";

// Compact automatically once this share of the context is in use. Compacting
// before the core prunes old messages keeps the prompt prefix stable, so a
// local server can reuse its cached prompt instead of re-reading all tokens.
export const AUTO_COMPACT_THRESHOLD = 0.8;

// Prepare a summary in the background once this share of the context is used.
export const AUTO_COMPACT_PREPARE_THRESHOLD = 0.5;

// Keep this share of the active conversation as recent tail after compaction.
export const AUTO_COMPACT_KEEP_TAIL_RATIO = 0.25;

// Do not compact very small conversations.
export const AUTO_COMPACT_MIN_CHARS = 20_000;

// New active content needed after a summary before another automatic
// compaction may run. This stops repeated compaction of the same messages.
export const AUTO_COMPACT_GROWTH_CHARS = 20_000;

// An automatic compaction must shrink the active conversation below this
// share of what it covered; otherwise the next turn compacts again.
export const AUTO_COMPACT_LOW_WATER = 0.85;

// Rough size of a new summary: about 2k tokens.
export const AUTO_COMPACT_SUMMARY_ESTIMATE_CHARS = 8_000;

export interface AutoCompactInput {
  history: ChatHistoryItem[];
  didPrune: boolean;
  contextPercentage?: number;
  /** Context share that triggers a check. Defaults to AUTO_COMPACT_THRESHOLD. */
  threshold?: number;
  /** Time since the last turn ended, and the idle limit in ms. */
  idleMs?: number;
  idleThresholdMs?: number;
  /** Whether the context-size trigger is enabled. Defaults to true. */
  sizeTrigger?: boolean;
  /** Whether the core-prune trigger is enabled. Defaults to true. */
  pruneTrigger?: boolean;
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
  /**
   * Newest visible user/assistant item that stores the summary for the UI.
   * It is after the cutoff, so the summary shows at the end of the chat.
   */
  summaryIndex: number;
  /** Last history item covered by the summary; can be a tool message. */
  cutoffIndex: number;
  /** Active chars that remain after this range is summarized (the kept tail). */
  tailChars: number;
  /** Active chars before compaction. */
  activeChars: number;
}

/** Active conversation chars after a summary cutoff. */
export function getActiveCharsAfterCutoff(
  history: ChatHistoryItem[],
  cutoffIndex: number,
): number {
  let chars = 0;
  for (let i = cutoffIndex + 1; i < history.length; i++) {
    const item = history[i];
    if (item.message.role === "system") {
      continue;
    }
    chars += historyItemChars(item);
  }
  return chars;
}

/**
 * Returns the range to summarize, or null when no automatic compaction is
 * needed. The summary covers history through cutoffIndex (including tool
 * output), while the summary text is stored on summaryIndex, the newest
 * visible user or assistant item, so the user sees the compaction block at
 * the end of the chat like manual compaction.
 */
export function getAutoCompactionRange({
  history,
  didPrune,
  contextPercentage,
  threshold = AUTO_COMPACT_THRESHOLD,
  idleMs,
  idleThresholdMs,
  sizeTrigger = true,
  pruneTrigger = true,
}: AutoCompactInput): AutoCompactionRange | null {
  const idleReached =
    idleThresholdMs !== undefined &&
    idleThresholdMs > 0 &&
    (idleMs ?? 0) >= idleThresholdMs;
  const needsCompaction =
    (pruneTrigger && didPrune) ||
    (sizeTrigger && (contextPercentage ?? 0) >= threshold) ||
    idleReached;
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

  // Do not compact again until enough new content arrived after the last
  // summary. Without this, the kept tail alone could trigger compaction on
  // every turn.
  if (lastSummaryIndex !== -1) {
    const growthBaseChars =
      history[lastSummaryIndex].conversationSummaryTailChars ?? 0;
    if (totalChars - growthBaseChars < AUTO_COMPACT_GROWTH_CHARS) {
      return null;
    }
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

  // Low-water guard: skip a compaction that would leave too much behind
  // (kept tail plus the new summary). It would trigger again on the next turn.
  let keptTailChars = 0;
  for (let p = boundaryPos; p < activeIndices.length; p++) {
    keptTailChars += historyItemChars(history[activeIndices[p]]);
  }
  if (
    keptTailChars + AUTO_COMPACT_SUMMARY_ESTIMATE_CHARS >
    totalChars * AUTO_COMPACT_LOW_WATER
  ) {
    return null;
  }

  const cutoffIndex = activeIndices[boundaryPos - 1];

  // Place the summary on the newest visible message (user or assistant), so
  // the compaction divider and summary show at the end of the chat. Tool
  // results and other hidden roles do not render in the UI.
  let summaryIndex = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    const role = history[i]?.message.role;
    if (role === "user" || role === "assistant") {
      summaryIndex = i;
      break;
    }
  }
  if (summaryIndex === -1) {
    return null;
  }
  return {
    summaryIndex,
    cutoffIndex,
    tailChars: keptTailChars,
    activeChars: totalChars,
  };
}
