import type { ChatHistoryItem } from "..";

/**
 * Returns the last history index covered by a summary stored at
 * `summaryIndex`. Falls back to `summaryIndex` for summaries without a cutoff
 * marker.
 */
export function findConversationSummaryCutoff(
  history: ChatHistoryItem[],
  summaryIndex: number,
  endIndex: number = history.length - 1,
): number {
  for (let i = Math.min(endIndex, history.length - 1); i >= summaryIndex; i--) {
    if (history[i]?.conversationSummaryCutoff) {
      return i;
    }
  }
  return summaryIndex;
}
