import { BuiltInToolNames } from "core/tools/builtIn";
import { useContext, useEffect, useMemo } from "react";
import { IdeMessengerContext } from "../../../../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../../../../redux/hooks";
import {
  selectFirstPendingToolCall,
  selectPendingToolCalls,
  selectToolCallsByStatus,
} from "../../../../redux/selectors/selectToolCalls";
import { cancelToolCall } from "../../../../redux/slices/sessionSlice";
import { callToolById } from "../../../../redux/thunks/callToolById";
import { cancelStream } from "../../../../redux/thunks/cancelStream";
import { cancelToolCallThunk } from "../../../../redux/thunks/cancelToolCall";
import { isJetBrains } from "../../../../util";
import { useMainEditor } from "../../TipTapEditor";
import { hasValidEditorContent } from "../../TipTapEditor/utils/editorConfig";
import { BlockSettingsTopToolbar } from "./BlockSettingsTopToolbar";
import { EditOutcomeToolbar } from "./EditOutcomeToolbar";
import { EditToolbar } from "./EditToolbar";
import { IsApplyingToolbar } from "./IsApplyingToolbar";
import { PendingApplyStatesToolbar } from "./PendingApplyStatesToolbar";
import { PendingToolCallToolbar } from "./PendingToolCallToolbar";
import { StreamingToolbar } from "./StreamingToolbar";
import { TtsActiveToolbar } from "./TtsActiveToolbar";

// Keyboard shortcut detection utilities
const isMetaEnter = (event: KeyboardEvent) => {
  const metaKey = event.metaKey || event.ctrlKey;
  return metaKey && !event.shiftKey && event.key === "Enter";
};

const isMetaShiftEnter = (event: KeyboardEvent) => {
  const metaKey = event.metaKey || event.ctrlKey;
  return metaKey && event.shiftKey && event.key === "Enter";
};

const isPlainEnter = (event: KeyboardEvent) => {
  return (
    event.key === "Enter" &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
};

const isEscape = (event: KeyboardEvent) => {
  return (
    event.key === "Escape" &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
};

const isMetaShiftBackspace = (event: KeyboardEvent) => {
  const metaKey = event.metaKey || event.ctrlKey;
  return metaKey && event.shiftKey && event.key === "Backspace";
};

const isCancelToolCallShortcut = (
  event: KeyboardEvent,
  isJetBrains: boolean,
) => {
  const metaKey = event.metaKey || event.ctrlKey;
  const altKey = event.altKey;
  const modifierKey = isJetBrains ? altKey : metaKey;
  return modifierKey && event.key === "Backspace";
};

// Check if a tool call is a terminal command
const isTerminalCommand = (toolCallState: any) => {
  return (
    toolCallState?.toolCall?.function?.name ===
    BuiltInToolNames.RunTerminalCommand
  );
};

export function isApprovalKeyTarget(event: KeyboardEvent, editor: HTMLElement) {
  return (
    !event.defaultPrevented &&
    !event.repeat &&
    !event.isComposing &&
    event.target === editor
  );
}

export function LumpToolbar() {
  const dispatch = useAppDispatch();
  const ideMessenger = useContext(IdeMessengerContext);
  const ttsActive = useAppSelector((state) => state.ui.ttsActive);
  const isStreaming = useAppSelector((state) => state.session.isStreaming);
  const isInEdit = useAppSelector((state) => state.session.isInEdit);
  const jetbrains = isJetBrains();
  const pendingToolCalls = useAppSelector(selectPendingToolCalls);
  const firstPendingToolCall = useAppSelector(selectFirstPendingToolCall);
  const editApplyState = useAppSelector(
    (state) => state.editModeState.applyState,
  );
  const applyStates = useAppSelector(
    (state) => state.session.codeBlockApplyStates.states,
  );
  const pendingApplyStates = useMemo(
    () => applyStates.filter((state) => state.status === "done"),
    [applyStates],
  );
  const isApplying = applyStates.some((state) => state.status === "streaming");
  const editor = useMainEditor();

  // Get ALL running terminal commands
  const runningToolCalls = useAppSelector((state) =>
    selectToolCallsByStatus(state, "calling"),
  );
  const runningTerminalCalls = runningToolCalls.filter(isTerminalCommand);
  const hasRunningTerminalCommand = runningTerminalCalls.length > 0;

  // Simple handler: stop ALL running terminal commands
  const handleStopAllTerminalCommands = async () => {
    if (runningTerminalCalls.length === 0) {
      return;
    }

    // Stop all terminal commands concurrently
    const stopPromises = runningTerminalCalls.map(async (terminalCall) => {
      try {
        // Cancel the process on the backend
        await ideMessenger.request("process/killTerminalProcess", {
          toolCallId: terminalCall.toolCallId,
        });

        // Cancel the tool call in the UI
        dispatch(
          cancelToolCall({
            toolCallId: terminalCall.toolCallId,
          }),
        );
      } catch (error) {
        console.error(
          `Failed to cancel terminal command ${terminalCall.toolCallId}:`,
          error,
        );
      }
    });

    // Wait for all cancellations to complete
    await Promise.all(stopPromises);
  };

  // Combined stop handler
  const handleStopAction = async () => {
    // Stop all terminal commands if any are running
    if (hasRunningTerminalCommand) {
      await handleStopAllTerminalCommands();
    }

    // Also stop regular streaming if it's happening
    if (isStreaming) {
      dispatch(cancelStream());
    }
  };

  const isMainInputEmpty = () => {
    const mainEditor = editor.mainEditor;
    if (!mainEditor) {
      return true;
    }
    return !hasValidEditorContent(mainEditor.getJSON());
  };

  const isDropdownOpen = () => {
    return !!document.querySelector("#tippy-js-div [data-state='visible']");
  };

  const canApprove = (event: KeyboardEvent) =>
    (!event.altKey || (jetbrains && event.key === "Backspace")) &&
    !isDropdownOpen() &&
    !!editor.mainEditor?.isFocused &&
    isApprovalKeyTarget(event, editor.mainEditor.view.dom);

  const acceptPendingDiffs = () => {
    for (const { filepath = "", streamId, toolCallId } of pendingApplyStates) {
      ideMessenger.post("acceptDiff", { filepath, streamId, toolCallId });
    }
  };

  const rejectPendingDiffs = () => {
    for (const applyState of pendingApplyStates) {
      if (applyState.toolCallId && applyState.status === "done") {
        dispatch(
          cancelToolCall({
            toolCallId: applyState.toolCallId,
          }),
        );
      }
    }
    for (const { filepath = "", streamId, toolCallId } of pendingApplyStates) {
      ideMessenger.post("rejectDiff", { filepath, streamId, toolCallId });
    }
  };

  useEffect(() => {
    const hasPendingApproval =
      !!firstPendingToolCall || pendingApplyStates.length > 0;
    if (!hasPendingApproval && !hasRunningTerminalCommand) {
      return;
    }

    // Enter and Escape work when the chat input is empty
    const handlePlainKeyShortcuts = (event: KeyboardEvent) => {
      if (!canApprove(event)) {
        return;
      }
      if (!isMainInputEmpty()) {
        return;
      }

      if (isPlainEnter(event)) {
        if (firstPendingToolCall) {
          event.preventDefault();
          event.stopPropagation();
          void dispatch(
            callToolById({ toolCallId: firstPendingToolCall.toolCallId }),
          );
        } else if (pendingApplyStates.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          acceptPendingDiffs();
        }
      } else if (isEscape(event)) {
        if (firstPendingToolCall) {
          event.preventDefault();
          event.stopPropagation();
          if (pendingToolCalls.length === 1) {
            editor.mainEditor?.commands.focus();
          }
          void dispatch(
            cancelToolCallThunk({
              toolCallId: firstPendingToolCall.toolCallId,
            }),
          );
        } else if (pendingApplyStates.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          rejectPendingDiffs();
        }
      }
    };

    const handleToolCallKeyboardShortcuts = (event: KeyboardEvent) => {
      if (
        !canApprove(event) &&
        !(
          hasRunningTerminalCommand &&
          isCancelToolCallShortcut(event, jetbrains)
        )
      ) {
        return;
      }
      if (isMetaShiftEnter(event) && pendingApplyStates.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        acceptPendingDiffs();
      } else if (isMetaShiftBackspace(event) && pendingApplyStates.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        rejectPendingDiffs();
      } else if (isMetaEnter(event)) {
        if (firstPendingToolCall) {
          event.preventDefault();
          event.stopPropagation();
          void dispatch(
            callToolById({ toolCallId: firstPendingToolCall.toolCallId }),
          );
        } else if (pendingApplyStates.length > 0 && isMainInputEmpty()) {
          event.preventDefault();
          event.stopPropagation();
          acceptPendingDiffs();
        }
      } else if (isCancelToolCallShortcut(event, jetbrains)) {
        event.preventDefault();
        event.stopPropagation();

        if (hasRunningTerminalCommand) {
          // Stop running terminal commands
          void handleStopAction();
        } else if (firstPendingToolCall) {
          // Cancel pending tool call. If last call, focus editor
          if (pendingToolCalls.length === 1) {
            editor.mainEditor?.commands.focus();
          }
          void dispatch(
            cancelToolCallThunk({
              toolCallId: firstPendingToolCall.toolCallId,
            }),
          );
        } else if (pendingApplyStates.length > 0 && isMainInputEmpty()) {
          rejectPendingDiffs();
        }
      }
    };

    document.addEventListener("keydown", handlePlainKeyShortcuts, true);
    document.addEventListener("keydown", handleToolCallKeyboardShortcuts);
    return () => {
      document.removeEventListener("keydown", handlePlainKeyShortcuts, true);
      document.removeEventListener("keydown", handleToolCallKeyboardShortcuts);
    };
  }, [
    firstPendingToolCall,
    pendingToolCalls,
    pendingApplyStates,
    editor,
    hasRunningTerminalCommand,
    runningTerminalCalls,
    ideMessenger,
    dispatch,
    jetbrains,
  ]);

  if (isApplying) {
    return <IsApplyingToolbar />;
  }

  if (isInEdit) {
    if (editApplyState.status === "done") {
      return <EditOutcomeToolbar />;
    }

    return <EditToolbar />;
  }

  if (ttsActive) {
    return <TtsActiveToolbar />;
  }

  // Only show terminal streaming for actual terminal commands
  if (hasRunningTerminalCommand) {
    const count = runningTerminalCalls.length;
    const stopText = `Stop Terminal${count > 1 ? ` (${count})` : ""}`;
    return (
      <StreamingToolbar onStop={handleStopAction} displayText={stopText} />
    );
  }

  // A plain reply is stopped from the composer's stop key. Keep the config
  // toolbar in place while streaming so the composer does not jump at the end.
  if (isStreaming) {
    return <BlockSettingsTopToolbar />;
  }

  if (pendingToolCalls.length > 0) {
    return <PendingToolCallToolbar />;
  }

  if (pendingApplyStates.length > 0) {
    return (
      <PendingApplyStatesToolbar pendingApplyStates={pendingApplyStates} />
    );
  }

  return <BlockSettingsTopToolbar />;
}
