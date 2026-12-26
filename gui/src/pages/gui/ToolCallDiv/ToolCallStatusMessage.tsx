import { Tool, ToolCallState } from "core";
import { BuiltInToolNames } from "core/tools/builtIn";
import Mustache from "mustache";
import { useAppSelector } from "../../../redux/hooks";
import { getStatusIntro } from "./utils";

function getArgsDetail(
  toolCallState: ToolCallState,
  chunked: boolean,
  chunkLines: number,
): string | undefined {
  const name = toolCallState.toolCall.function?.name;
  const args = toolCallState.parsedArgs ?? {};

  if (name !== BuiltInToolNames.ReadFile) {
    return undefined;
  }

  const offset = Number(args.offset);
  const limit = Number(args.limit);
  const hasOffset = Number.isFinite(offset) && offset > 0;
  const hasLimit = Number.isFinite(limit) && limit > 0;

  if (chunked) {
    const start = hasOffset ? Math.floor(offset) : 1;
    const count = hasLimit
      ? Math.min(Math.floor(limit), chunkLines)
      : chunkLines;
    return `lines ${start}-${start + count - 1}`;
  }
  if (hasOffset && hasLimit) {
    return `lines ${Math.floor(offset)}-${Math.floor(offset) + Math.floor(limit) - 1}`;
  }
  if (hasOffset) {
    return `from line ${Math.floor(offset)}`;
  }
  if (hasLimit) {
    return `first ${Math.floor(limit)} lines`;
  }
  return undefined;
}

interface ToolCallStatusMessageProps {
  tool: Tool | undefined;
  toolCallState: ToolCallState;
}

export function ToolCallStatusMessage({
  tool,
  toolCallState,
}: ToolCallStatusMessageProps) {
  const uiConfig = useAppSelector((state) => state.config?.config?.ui);

  if (!tool) return "Agent tool use";

  const toolName = tool.displayTitle ?? tool.function.name;
  const defaultToolDescription = `${toolName} tool`;

  const futureMessage: string = tool.wouldLikeTo
    ? Mustache.render(tool.wouldLikeTo, toolCallState.parsedArgs)
    : `use the ${defaultToolDescription}`;
  // TODO go back and replace arg string values and tool names with <code> tags
  // to make them more readable

  let intro = getStatusIntro(toolCallState.status, tool.isInstant);
  let message = "";

  // Handle the special case for "done" status or instant tools that are calling
  if (
    toolCallState.status === "done" ||
    (tool.isInstant && toolCallState.status === "calling")
  ) {
    message = tool.hasAlready
      ? Mustache.render(tool.hasAlready, toolCallState.parsedArgs)
      : `used the ${defaultToolDescription}`;
  } else {
    switch (toolCallState.status) {
      case "generating":
      case "generated":
      case "canceled":
      case "errored":
        message = futureMessage;
        break;
      case "calling":
        message = tool.isCurrently
          ? Mustache.render(tool.isCurrently, toolCallState.parsedArgs)
          : `calling the ${defaultToolDescription}`;
        break;
      default:
        message = defaultToolDescription;
    }
  }

  const argsDetail = getArgsDetail(
    toolCallState,
    uiConfig?.readFileChunked !== false,
    Math.max(1, Math.floor(uiConfig?.readFileChunkLines ?? 200)),
  );

  return (
    <div
      className="text-description line-clamp-4 min-w-0 break-words"
      data-testid="tool-call-title"
    >
      {`Aivenue ${intro} ${message}`}
      {argsDetail && (
        <span className="text-description-muted"> ({argsDetail})</span>
      )}
    </div>
  );
}
