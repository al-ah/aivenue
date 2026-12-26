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
  // The summary can be shown on a newer message than the cutoff, so search the
  // whole history for the cutoff marker, not only from summaryIndex upward.
  for (let i = Math.min(endIndex, history.length - 1); i >= 0; i--) {
    if (history[i]?.conversationSummaryCutoff) {
      return i;
    }
  }
  return summaryIndex;
}
