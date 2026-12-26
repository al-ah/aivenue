import { ChatHistoryItem } from "core";
import { useEffect, useState } from "react";
import { useAppSelector } from "../../redux/hooks";
import { selectCurrentToolCalls } from "../../redux/selectors/selectToolCalls";
import { formatDuration } from "./ResponseStatsLabel";

interface ThinkingIndicatorProps {
  historyItem?: ChatHistoryItem;
}

/**
 * Shows the current chat phase, with the time so far: "Sending" while the
 * request starts, "Thinking" for reasoning or tool results, "Running tool"
 * while a tool executes, "Responding" while text streams, "Editing" in Edit
 * mode, and the compaction label while a summary is generated.
 */
const ThinkingIndicator = ({ historyItem }: ThinkingIndicatorProps) => {
  const isStreaming = useAppSelector((state) => state.session.isStreaming);
  const isCompacting = useAppSelector((state) =>
    Object.values(state.session.compactionLoading).some(Boolean),
  );
  const isInEdit = useAppSelector((state) => state.session.isInEdit);
  const currentToolCalls = useAppSelector(selectCurrentToolCalls);
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isStreaming && !isCompacting) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isStreaming, isCompacting]);

  if (!isStreaming && !isCompacting) {
    return null;
  }

  const role = historyItem?.message.role;
  const hasContent = historyItem
    ? Array.isArray(historyItem.message.content)
      ? !!historyItem.message.content.length
      : !!historyItem.message.content
    : false;
  // Tool results have content too, but the model has not answered yet
  const hasAssistantContent = role === "assistant" && hasContent;
  const isRunningTool = currentToolCalls.some(
    (toolCall) => toolCall.status === "calling",
  );
  const isPreparingTool = currentToolCalls.some(
    (toolCall) => toolCall.status === "generating",
  );
  const isThinking =
    role === "thinking" ||
    (!!historyItem?.reasoning && !historyItem.reasoning.endAt) ||
    role === "tool";
  const elapsed = now - startedAt;
  const label = isCompacting
    ? "Generating conversation summary"
    : isInEdit
      ? "Editing"
      : isRunningTool
        ? "Running tool"
        : isThinking
          ? "Thinking"
          : isPreparingTool
            ? "Preparing tool"
            : hasAssistantContent
              ? "Responding"
              : "Sending";
  const showPips = label !== "Responding";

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
