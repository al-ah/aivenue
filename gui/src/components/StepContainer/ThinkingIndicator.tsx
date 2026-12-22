import { ChatHistoryItem } from "core";
import { useEffect, useState } from "react";
import { useAppSelector } from "../../redux/hooks";
import { formatDuration } from "./ResponseStatsLabel";

interface ThinkingIndicatorProps {
  historyItem: ChatHistoryItem;
}

/**
 * While the last reply streams: stepping pips and "Thinking" until the model
 * writes, then a block caret and "Responding", with the time so far.
 */
const ThinkingIndicator = ({ historyItem }: ThinkingIndicatorProps) => {
  const isStreaming = useAppSelector((state) => state.session.isStreaming);
  const isCompacting = useAppSelector((state) =>
    Object.values(state.session.compactionLoading).some(Boolean),
  );
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isStreaming) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isStreaming]);

  if (!isStreaming) {
    return null;
  }

  const hasContent = Array.isArray(historyItem.message.content)
    ? !!historyItem.message.content.length
    : !!historyItem.message.content;
  // Tool results have content too, but the model has not answered yet
  const hasAssistantContent =
    historyItem.message.role === "assistant" && hasContent;
  const isThinking =
    !hasAssistantContent ||
    (!!historyItem.reasoning && !historyItem.reasoning.endAt);
  const elapsed = now - startedAt;
  const showPips = isThinking || isCompacting;
  const label = isCompacting
    ? "Generating conversation summary"
    : isThinking
      ? "Thinking"
      : "Responding";

  return (
    <div
      className="text-description-muted flex items-center gap-2 px-2 pb-1 pt-2 text-xs"
      role="status"
    >
      {showPips ? (
        <span className="aiv-pips" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      ) : (
        <span className="aiv-caret" aria-hidden />
      )}
      <span className="tabular-nums">
        {label}
        {elapsed >= 1000 && ` · ${formatDuration(elapsed)}`}
      </span>
    </div>
  );
};

export default ThinkingIndicator;
