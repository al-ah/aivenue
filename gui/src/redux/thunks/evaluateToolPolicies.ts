import { ToolPolicy } from "@aivenue/terminal-security";
import type { ChatPermissionMode, Tool, ToolCallState } from "core";
import { IIdeMessenger } from "../../context/IdeMessenger";
import { isEditTool } from "../../util/toolCallState";
import { errorToolCall, updateToolCallOutput } from "../slices/sessionSlice";
import { DEFAULT_TOOL_SETTING, ToolPolicies } from "../slices/uiSlice";
import { AppThunkDispatch } from "../store";

interface EvaluatedPolicy {
  policy: ToolPolicy;
  displayValue?: string;
  toolCallState: ToolCallState;
}

/**
 * Evaluates the tool policy for a tool call, including dynamic policy evaluation
 * Note that tool group policies are not considered here because activeTools already excludes disabled groups
 */
export async function evaluateToolPolicy(
  ideMessenger: IIdeMessenger,
  activeTools: Tool[],
  toolCallState: ToolCallState,
  toolPolicies: ToolPolicies,
  permissionMode: ChatPermissionMode = "default",
): Promise<EvaluatedPolicy> {
  const toolName = toolCallState.toolCall.function.name;
  const tool = activeTools.find(
    (candidate) => candidate.function.name === toolName,
  );
  const configured =
    toolPolicies[toolName] ?? tool?.defaultToolPolicy ?? DEFAULT_TOOL_SETTING;
  if (!tool || configured === "disabled") {
    return { policy: "disabled", toolCallState };
  }
  if (isEditTool(toolName)) {
    // In default mode an edit is only applied after the user accepts its diff.
    if (permissionMode === "default") {
      return { policy: "allowedWithoutPermission", toolCallState };
    }
    // Skip Ask First must still ask when an edit targets a file outside the
    // workspace. Allow all skips that prompt, but keeps disabled tools off.
    const editResult = await ideMessenger.request("tools/evaluatePolicy", {
      toolName,
      basePolicy: "allowedWithoutPermission",
      parsedArgs: toolCallState.parsedArgs,
      processedArgs: toolCallState.processedArgs,
    });
    if (editResult.status === "error") {
      console.error(
        `Error evaluating tool policy for ${toolName}`,
        editResult.error,
      );
      return { policy: "disabled", toolCallState };
    }
    const editPolicy = editResult.content.policy;
    const editDisplayValue = editResult.content.displayValue;
    if (permissionMode === "allowAll") {
      return {
        policy:
          editPolicy === "disabled" ? "disabled" : "allowedWithoutPermission",
        displayValue: editDisplayValue,
        toolCallState,
      };
    }
    return {
      policy: editPolicy,
      displayValue: editDisplayValue,
      toolCallState,
    };
  }

  // Both "allowAll" and "auto" (Skip Ask First) ignore per-tool ask/auto
  // settings. "auto" still lets dynamic security checks raise a tool to
  // allowedWithPermission, while "allowAll" bypasses those prompts too.
  const bypassConfiguredApproval =
    permissionMode === "allowAll" || permissionMode === "auto";
  const basePolicy = bypassConfiguredApproval
    ? "allowedWithoutPermission"
    : configured;
  const result = await ideMessenger.request("tools/evaluatePolicy", {
    toolName,
    basePolicy,
    parsedArgs: toolCallState.parsedArgs,
    processedArgs: toolCallState.processedArgs,
  });

  // Evaluate the policy dynamically
  if (result.status === "error") {
    console.error(`Error evaluating tool policy for ${toolName}`, result.error);
    return { policy: "disabled", toolCallState };
  }

  const dynamicPolicy = result.content.policy;
  const displayValue = result.content.displayValue;

  if (permissionMode === "allowAll") {
    // Allow all skips every approval prompt, but blocked tools stay blocked.
    return {
      policy:
        dynamicPolicy === "disabled" ? "disabled" : "allowedWithoutPermission",
      displayValue,
      toolCallState,
    };
  }

  // Ensure dynamic policy cannot be more lenient than base policy
  // Policy hierarchy (most restrictive to least): disabled > allowedWithPermission > allowedWithoutPermission
  if (
    basePolicy === "allowedWithPermission" &&
    dynamicPolicy === "allowedWithoutPermission"
  ) {
    return { policy: "allowedWithPermission", displayValue, toolCallState }; // Cannot make more lenient
  }

  return { policy: dynamicPolicy, displayValue, toolCallState };
}

export async function evaluateToolPolicies(
  dispatch: AppThunkDispatch,
  ideMessenger: IIdeMessenger,
  activeTools: Tool[],
  generatedToolCalls: ToolCallState[],
  toolPolicies: ToolPolicies,
  permissionMode: ChatPermissionMode = "default",
): Promise<EvaluatedPolicy[]> {
  // Check if ALL tool calls are auto-approved using dynamic evaluation
  const policyResults = await Promise.all(
    generatedToolCalls.map((toolCallState) =>
      evaluateToolPolicy(
        ideMessenger,
        activeTools,
        toolCallState,
        toolPolicies,
        permissionMode,
      ),
    ),
  );

  const disabledResults = policyResults.filter(
    ({ policy }) => policy === "disabled",
  );

  for (const { displayValue, toolCallState } of disabledResults) {
    dispatch(errorToolCall({ toolCallId: toolCallState.toolCallId }));

    // Use the displayValue from the policy evaluation, or fallback to function name
    const command = displayValue || toolCallState.toolCall.function.name;

    // Add error message explaining why it's disabled
    dispatch(
      updateToolCallOutput({
        toolCallId: toolCallState.toolCallId,
        contextItems: [
          {
            icon: "problems",
            name: "Security Policy Violation",
            description: "Command Disabled",
            content: `This command has been disabled by security policy:\n\n${command}\n\nThis command cannot be executed as it may pose a security risk.`,
            hidden: false,
          },
        ],
      }),
    );
  }

  return policyResults;
}
