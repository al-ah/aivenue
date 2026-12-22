import { ContextItem } from "core";
import {
  TOOL_CALL_REJECTED_NAME,
  USER_REJECTED_TOOL_MESSAGE,
} from "core/tools/constants";

export function createToolRejectionOutput(): ContextItem[] {
  return [
    {
      icon: "problems",
      name: TOOL_CALL_REJECTED_NAME,
      description: "User rejected the tool call",
      content: USER_REJECTED_TOOL_MESSAGE,
      hidden: true,
    },
  ];
}
