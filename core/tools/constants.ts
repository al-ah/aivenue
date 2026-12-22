export const NO_TOOL_CALL_OUTPUT_MESSAGE = "No tool output";
export const CANCELLED_TOOL_CALL_MESSAGE = "The user cancelled this tool call.";
export const TOOL_CALL_REJECTED_NAME = "Tool Call Rejected";
export const USER_REJECTED_TOOL_MESSAGE = `The user rejected this tool call.
Do not call this same tool with the same arguments again.
If the tool call is optional or non-critical to the main goal, skip it and continue with the next step.
If the tool call is essential, try an alternative approach.
If no alternatives exist, offer to pause here.`;
export const ERRORED_TOOL_CALL_OUTPUT_MESSAGE =
  "There was an error calling the tool.";
