import { createAsyncThunk, unwrapResult } from "@reduxjs/toolkit";
import {
  ChatMessage,
  LLMFullCompletionOptions,
  ModelDescription,
  ReasoningEffort,
} from "core";
import { modelSupportsReasoningEffort } from "core/llm/autodetect";
import { getRuleId } from "core/llm/rules/getSystemMessageWithRules";
import { ToCoreProtocol } from "core/protocol";
import { renderChatMessage } from "core/util/messageContent";
import { DEEP_RESEARCH_INSTRUCTIONS } from "core/llm/webSearchModes";
import { BuiltInToolNames } from "core/tools/builtIn";
import { selectModelTools } from "../selectors/selectActiveTools";
import { selectSelectedChatModel } from "../slices/configSlice";
import {
  abortStream,
  addPromptCompletionPair,
  errorToolCall,
  setActive,
  setAppliedRulesAtIndex,
  setAutoCompactionNotice,
  setCompactionLoading,
  setContextPercentage,
  setConversationSummary,
  setInactive,
  setInlineErrorMessage,
  setIsPruned,
  setResponseStats,
  setToolGenerated,
  streamUpdate,
} from "../slices/sessionSlice";
import { ThunkApiType } from "../store";
import { constructMessages } from "../util/constructMessages";

import { modelSupportsNativeTools } from "core/llm/toolSupport";
import { addSystemMessageToolsToSystemMessage } from "core/tools/systemMessageTools/buildToolsSystemMessage";
import { interceptSystemToolCalls } from "core/tools/systemMessageTools/interceptSystemToolCalls";
import { SystemMessageToolCodeblocksFramework } from "core/tools/systemMessageTools/toolCodeblocks";

import { selectCurrentToolCalls } from "../selectors/selectToolCalls";
import {
  playApprovalSound,
  playCompletionSound,
} from "../../util/notificationSound";
import { selectWebSearchSettings } from "../../util/webSearch";
import { getAutoCompactionRange } from "../util/autoCompact";
import { getBaseSystemMessage } from "../util/getBaseSystemMessage";
import { findRepeatedToolCall, StreamLoopGuard } from "../util/loopGuard";
import { callToolById } from "./callToolById";
import { cancelStream } from "./cancelStream";
import { evaluateToolPolicies } from "./evaluateToolPolicies";
import { preprocessToolCalls } from "./preprocessToolCallArgs";
import { streamResponseAfterToolCall } from "./streamResponseAfterToolCall";

// For models that don't report usage
const CHARS_PER_TOKEN = 4;

/** The length of what the model wrote in a streamed message */
function countOutputChars(message: ChatMessage): number {
  let chars =
    message.role === "assistant" || message.role === "thinking"
      ? renderChatMessage(message).length
      : 0;
  if (message.role === "assistant") {
    for (const toolCall of message.toolCalls ?? []) {
      chars += toolCall.function?.arguments?.length ?? 0;
    }
  }
  return chars;
}

const REASONING_EFFORT_BUDGETS: Record<
  Exclude<ReasoningEffort, "off">,
  number
> = {
  low: 1024,
  medium: 2048,
  high: 4096,
};

/**
 * Builds completion options with the session temperature and reasoning effort.
 * Session values override the model config. When a session value is not set,
 * the model config and the existing reasoning toggle apply.
 */
function buildCompletionOptions(
  baseOptions: LLMFullCompletionOptions,
  session: {
    temperature?: number;
    reasoningEffort?: ReasoningEffort;
    hasReasoningEnabled?: boolean;
  },
  model: ModelDescription,
): LLMFullCompletionOptions {
  const options: LLMFullCompletionOptions = { ...baseOptions };

  if (session.temperature !== undefined) {
    options.temperature = session.temperature;
  }

  const effort = modelSupportsReasoningEffort(model)
    ? session.reasoningEffort
    : undefined;
  if (effort === "off") {
    options.reasoning = false;
    return options;
  }
  if (effort) {
    options.reasoning = true;
    options.reasoningEffort = effort;
    if (model.underlyingProviderName !== "ollama") {
      options.reasoningBudgetTokens =
        REASONING_EFFORT_BUDGETS[effort] ??
        model.completionOptions?.reasoningBudgetTokens ??
        2048;
    }
    return options;
  }

  if (session.hasReasoningEnabled === undefined) {
    return options;
  }

  options.reasoning = !!session.hasReasoningEnabled;
  // Add reasoning budget tokens if reasoning is enabled and provider supports it
  if (
    session.hasReasoningEnabled &&
    model.underlyingProviderName !== "ollama"
  ) {
    // Ollama doesn't support limiting reasoning tokens at this point
    options.reasoningBudgetTokens =
      model.completionOptions?.reasoningBudgetTokens ?? 2048;
  }

  return options;
}

export const streamNormalInput = createAsyncThunk<
  void,
  {
    legacySlashCommandData?: ToCoreProtocol["llm/streamChat"][0]["legacySlashCommandData"];
    depth?: number;
  },
  ThunkApiType
>(
  "chat/streamNormalInput",
  async (
    { legacySlashCommandData, depth = 0 },
    { dispatch, extra, getState },
  ) => {
    if (process.env.NODE_ENV === "test" && depth > 50) {
      const message = `Max stream depth of ${50} reached in test`;
      console.error(message, JSON.stringify(getState(), null, 2));
      throw new Error(message);
    }
    const state = getState();
    let streamAborter = state.session.streamAborter;
    const selectedChatModel = selectSelectedChatModel(state);

    if (!selectedChatModel) {
      throw new Error("No chat model selected");
    }

    const activeTools = selectModelTools(state);

    // Use the centralized selector to determine if system message tools should be used
    const useNativeTools = state.config.config.experimental
      ?.onlyUseSystemMessageTools
      ? false
      : modelSupportsNativeTools(selectedChatModel);
    const systemToolsFramework = !useNativeTools
      ? new SystemMessageToolCodeblocksFramework()
      : undefined;

    // Construct completion options
    let completionOptions: LLMFullCompletionOptions = {};
    if (useNativeTools && activeTools.length > 0) {
      completionOptions = {
        tools: activeTools,
      };
    }

    completionOptions = buildCompletionOptions(
      completionOptions,
      state.session,
      selectedChatModel,
    );

    // Installed agents search with their own tools: pass the mode along.
    // Other models search with search_web, and deep research adds
    // instructions to the system message.
    const webSearch = selectWebSearchSettings(state);
    const isInstalledAgent = !!webSearch.agentName;
    if (isInstalledAgent) {
      const agentModel = state.ui.agentModels?.[selectedChatModel.title];
      completionOptions = {
        ...completionOptions,
        ...(agentModel ? { model: agentModel } : {}),
        webSearch: webSearch.mode,
        webSearchSource: webSearch.source,
      };
    }
    const usesDeepResearch =
      webSearch.mode === "deep" &&
      !isInstalledAgent &&
      activeTools.some(
        (tool) => tool.function.name === BuiltInToolNames.SearchWeb,
      );

    // Construct messages (excluding system message)
    let baseSystemMessage = getBaseSystemMessage(
      state.session.mode,
      selectedChatModel,
      activeTools,
    );
    if (usesDeepResearch) {
      baseSystemMessage += `\n\n${DEEP_RESEARCH_INSTRUCTIONS}`;
    }

    const systemMessage = systemToolsFramework
      ? addSystemMessageToolsToSystemMessage(
          systemToolsFramework,
          baseSystemMessage,
          activeTools,
        )
      : baseSystemMessage;

    const withoutMessageIds = state.session.history.map((item) => {
      const { id, ...messageWithoutId } = item.message;
      return { ...item, message: messageWithoutId };
    });

    const { messages, appliedRules, appliedRuleIndex } = constructMessages(
      withoutMessageIds,
      systemMessage,
      state.config.config.rules,
      state.ui.ruleSettings,
      systemToolsFramework,
    );

    // TODO parallel tool calls will cause issues with this
    // because there will be multiple tool messages, so which one should have applied rules?
    dispatch(
      setAppliedRulesAtIndex({
        index: appliedRuleIndex,
        appliedRules: appliedRules,
      }),
    );

    dispatch(setActive());
    dispatch(setInlineErrorMessage(undefined));

    const precompiledRes = await extra.ideMessenger.request("llm/compileChat", {
      messages,
      options: completionOptions,
    });

    if (precompiledRes.status === "error") {
      if (precompiledRes.error.includes("Not enough context")) {
        dispatch(setInlineErrorMessage("out-of-context"));
        dispatch(setInactive());
        return;
      } else {
        throw new Error(precompiledRes.error);
      }
    }

    let compiledChatMessages: ChatMessage[] =
      precompiledRes.content.compiledChatMessages;
    let didPrune = precompiledRes.content.didPrune;
    let contextPercentage = precompiledRes.content.contextPercentage;

    dispatch(setIsPruned(didPrune));
    dispatch(setContextPercentage(contextPercentage));

    const isStreamActive = () => {
      const liveState = getState();
      return (
        liveState.session.streamAborter === streamAborter &&
        liveState.session.isStreaming &&
        !streamAborter.signal.aborted
      );
    };
    if (!isStreamActive()) {
      return;
    }

    // Local servers reuse their cached prompt only while the prompt prefix
    // stays the same. Pruning old messages changes that prefix and makes the
    // server read the whole conversation again on every call. Summarize the
    // old part first, then continue with a small and stable prefix.
    const compactionRange = getAutoCompactionRange({
      history: state.session.history,
      didPrune,
      contextPercentage,
    });
    if (compactionRange !== null) {
      const { summaryIndex, cutoffIndex } = compactionRange;
      const currentState = getState();
      const fullSystemMessage = messages.find((m) => m.role === "system");
      const prefixWithoutMessageIds = currentState.session.history
        .slice(0, cutoffIndex + 1)
        .map((item) => {
          const { id, ...messageWithoutId } = item.message;
          return { ...item, message: messageWithoutId };
        });
      const prefixConstructed = constructMessages(
        prefixWithoutMessageIds,
        systemMessage,
        currentState.config.config.rules,
        currentState.ui.ruleSettings,
        systemToolsFramework,
      );
      const summaryInput = fullSystemMessage
        ? [
            fullSystemMessage,
            ...prefixConstructed.messages.filter((m) => m.role !== "system"),
          ]
        : prefixConstructed.messages;

      dispatch(setCompactionLoading({ index: summaryIndex, loading: true }));
      try {
        const summaryRes = await extra.ideMessenger.request(
          "conversation/compact",
          {
            sessionId: currentState.session.id,
            index: summaryIndex,
            messages: summaryInput,
          },
        );
        if (!isStreamActive()) {
          return;
        }
        const summary =
          summaryRes.status === "success"
            ? summaryRes.content?.trim()
            : undefined;
        if (summary) {
          dispatch(
            setConversationSummary({
              index: summaryIndex,
              cutoffIndex,
              summary,
            }),
          );
          dispatch(setAutoCompactionNotice(true));

          const updatedState = getState();
          const updatedWithoutMessageIds = updatedState.session.history.map(
            (item) => {
              const { id, ...messageWithoutId } = item.message;
              return { ...item, message: messageWithoutId };
            },
          );
          const rebuilt = constructMessages(
            updatedWithoutMessageIds,
            systemMessage,
            updatedState.config.config.rules,
            updatedState.ui.ruleSettings,
            systemToolsFramework,
          );
          dispatch(
            setAppliedRulesAtIndex({
              index: rebuilt.appliedRuleIndex,
              appliedRules: rebuilt.appliedRules,
            }),
          );
          const recompiledRes = await extra.ideMessenger.request(
            "llm/compileChat",
            {
              messages: rebuilt.messages,
              options: completionOptions,
            },
          );
          if (!isStreamActive()) {
            return;
          }
          if (recompiledRes.status === "success") {
            compiledChatMessages = recompiledRes.content.compiledChatMessages;
            didPrune = recompiledRes.content.didPrune;
            contextPercentage = recompiledRes.content.contextPercentage;
            dispatch(setIsPruned(didPrune));
            dispatch(setContextPercentage(contextPercentage));
          }
        }
      } catch (e) {
        console.error("Auto-compaction failed:", e);
      } finally {
        dispatch(setCompactionLoading({ index: summaryIndex, loading: false }));
      }
    }

    if (!isStreamActive()) {
      return;
    }
    const start = Date.now();
    const notificationSoundEnabled =
      state.config.config.ui?.notificationSound ?? true;
    const streamLoopGuards = {
      assistant: new StreamLoopGuard(),
      thinking: new StreamLoopGuard(),
    };
    const toolArgLoopGuards = new Map<string, StreamLoopGuard>();
    let stoppedForRepetition = false;
    try {
      let gen = extra.ideMessenger.llmStreamChat(
        {
          completionOptions,
          title: selectedChatModel.title,
          messages: compiledChatMessages,
          legacySlashCommandData,
          messageOptions: { precompiled: true },
        },
        streamAborter.signal,
      );
      if (systemToolsFramework && activeTools.length > 0) {
        gen = interceptSystemToolCalls(
          gen,
          streamAborter,
          systemToolsFramework,
        );
      }

      let firstOutputAt: number | undefined;
      let outputChars = 0;
      let reportedTokens: number | undefined;
      let reportedInputTokens: number | undefined;
      let reportedCostUsd: number | undefined;
      let next = await gen.next();
      while (!next.done) {
        if (!getState().session.isStreaming) {
          dispatch(abortStream());
          break;
        }
        const loopGuardConfig = getState().config.config.ui;
        const generationLoopGuardEnabled =
          loopGuardConfig?.loopGuardGeneration !== false;
        const toolArgumentLoopGuardEnabled =
          loopGuardConfig?.loopGuardToolArgs !== false;

        for (const message of next.value) {
          const chars = countOutputChars(message);
          if (chars && firstOutputAt === undefined) {
            firstOutputAt = Date.now();
          }
          outputChars += chars;
          if (message.role === "assistant" && message.usage) {
            reportedTokens = message.usage.completionTokens;
            reportedInputTokens = message.usage.promptTokens;
            reportedCostUsd = message.usage.costUsd;
          }
          if (message.role === "assistant" || message.role === "thinking") {
            const text = renderChatMessage(message);
            if (
              generationLoopGuardEnabled &&
              text &&
              streamLoopGuards[message.role].push(text)
            ) {
              stoppedForRepetition = true;
              break;
            }
          }
          if (message.role === "assistant" && message.toolCalls?.length) {
            for (let i = 0; i < message.toolCalls.length; i++) {
              const toolCall = message.toolCalls[i];
              const args = toolCall?.function?.arguments;
              if (!args) {
                continue;
              }
              const key = toolCall.id ?? `index-${i}`;
              let guard = toolArgLoopGuards.get(key);
              if (!guard) {
                guard = new StreamLoopGuard();
                toolArgLoopGuards.set(key, guard);
              }
              if (toolArgumentLoopGuardEnabled && guard.push(args)) {
                stoppedForRepetition = true;
                break;
              }
            }
            if (stoppedForRepetition) {
              break;
            }
          }
        }
        if (stoppedForRepetition) {
          dispatch(setInlineErrorMessage("generation-loop"));
          await dispatch(cancelStream());
          break;
        }
        dispatch(streamUpdate(next.value));
        next = await gen.next();
      }

      if (stoppedForRepetition) {
        return;
      }

      if (outputChars || reportedTokens) {
        dispatch(
          setResponseStats({
            startAt: start,
            firstOutputAt,
            endAt: Date.now(),
            outputTokens:
              reportedTokens ?? Math.ceil(outputChars / CHARS_PER_TOKEN),
            estimated: reportedTokens === undefined,
            inputTokens: reportedInputTokens,
            costUsd: reportedCostUsd,
          }),
        );
      }

      // Attach prompt log and end thinking for reasoning models
      if (next.done && next.value) {
        dispatch(addPromptCompletionPair([next.value]));
      }
    } catch (e) {
      const toolCallsToCancel = selectCurrentToolCalls(getState());
      if (
        toolCallsToCancel.length > 0 &&
        e instanceof Error &&
        e.message.toLowerCase().includes("premature close")
      ) {
        for (const tc of toolCallsToCancel) {
          dispatch(
            errorToolCall({
              toolCallId: tc.toolCallId,
              output: [
                {
                  name: "Tool Call Error",
                  description: "Premature Close",
                  content: `"Premature Close" error: this tool call was aborted mid-stream because the arguments took too long to stream or there were network issues. Please re-attempt by breaking the operation into smaller chunks or trying something else`,
                  icon: "problems",
                },
              ],
            }),
          );
        }
      } else {
        throw e;
      }
    }

    const current = getState();
    if (streamAborter.signal.aborted || !current.session.isStreaming) {
      return;
    }
    const originalToolCalls = selectCurrentToolCalls(current);
    const generatingCalls = originalToolCalls.filter(
      (call) => call.status === "generating",
    );
    await preprocessToolCalls(dispatch, extra.ideMessenger, generatingCalls);

    const beforePolicy = getState();
    if (streamAborter.signal.aborted || !beforePolicy.session.isStreaming) {
      return;
    }
    const candidates = selectCurrentToolCalls(beforePolicy).filter(
      (call) => call.status === "generating",
    );

    // Stop if the model keeps requesting the exact same tool call
    if (
      beforePolicy.config.config.ui?.loopGuardToolCalls !== false &&
      findRepeatedToolCall(beforePolicy.session.history)
    ) {
      dispatch(setInlineErrorMessage("tool-loop"));
      await dispatch(cancelStream());
      return;
    }

    const snapshotPermissionMode =
      beforePolicy.session.permissionMode ?? "default";
    const policies = await evaluateToolPolicies(
      dispatch,
      extra.ideMessenger,
      activeTools,
      candidates,
      beforePolicy.ui.toolSettings,
      snapshotPermissionMode,
    );
    const checked = getState();
    if (streamAborter.signal.aborted || !checked.session.isStreaming) {
      return;
    }
    const activePermissionMode = checked.session.permissionMode ?? "default";
    if (snapshotPermissionMode !== activePermissionMode) {
      for (const result of policies) {
        if (result.policy !== "allowedWithoutPermission") continue;
        if (
          activePermissionMode === "default" ||
          (snapshotPermissionMode === "auto" &&
            activePermissionMode === "allowAll")
        ) {
          result.policy = "allowedWithPermission";
        }
      }
      if (activePermissionMode === "auto") {
        for (const result of policies) {
          if (result.policy === "allowedWithPermission") {
            result.policy = "allowedWithoutPermission";
          }
        }
      }
    }
    for (const { policy, toolCallState } of policies) {
      if (policy !== "disabled") {
        dispatch(
          setToolGenerated({
            toolCallId: toolCallState.toolCallId,
            tools: activeTools,
          }),
        );
      }
    }
    const autoApprovedPolicies = policies.filter(
      ({ policy }) => policy === "allowedWithoutPermission",
    );
    const needsApprovalPolicies = policies.filter(
      ({ policy }) => policy === "allowedWithPermission",
    );

    // 4. Execute remaining tool calls
    if (originalToolCalls.length === 0) {
      dispatch(setInactive());
      playCompletionSound(notificationSoundEnabled);
    } else {
      if (needsApprovalPolicies.length > 0) {
        // Only tools that wait for user approval play a sound
        playApprovalSound(notificationSoundEnabled);
      }

      if (autoApprovedPolicies.length > 0) {
        const state4 = getState();
        if (streamAborter.signal.aborted || !state4.session.isStreaming) {
          return;
        }
        // Run every auto-approved call, even when other calls in this batch
        // still need approval. Otherwise edits and safe actions are dropped
        // and the chat stops halfway.
        await Promise.all(
          autoApprovedPolicies.map(
            async ({ toolCallState: { toolCallId } }) => {
              unwrapResult(
                await dispatch(
                  callToolById({
                    toolCallId,
                    isAutoApproved: true,
                    depth: depth + 1,
                  }),
                ),
              );
            },
          ),
        );
      } else if (needsApprovalPolicies.length === 0) {
        for (const { toolCallId } of originalToolCalls) {
          unwrapResult(
            await dispatch(
              streamResponseAfterToolCall({
                toolCallId,
                depth: depth + 1,
              }),
            ),
          );
        }
      }

      if (needsApprovalPolicies.length > 0) {
        // Keep pending approval tools visible instead of showing a spinner.
        const state5 = getState();
        if (!streamAborter.signal.aborted && state5.session.isStreaming) {
          dispatch(setInactive());
        }
      }
    }
  },
);
