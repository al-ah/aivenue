import { createAsyncThunk } from "@reduxjs/toolkit";
import type { ChatPermissionMode } from "core";
import { selectModelTools } from "../selectors/selectActiveTools";
import {
  selectDoneApplyStates,
  selectPendingToolCalls,
} from "../selectors/selectToolCalls";
import { setPermissionMode } from "../slices/sessionSlice";
import type { ThunkApiType } from "../store";
import { callToolById } from "./callToolById";
import { evaluateToolPolicy } from "./evaluateToolPolicies";

export const changePermissionMode = createAsyncThunk<
  void,
  ChatPermissionMode,
  ThunkApiType
>(
  "session/changePermissionMode",
  async (mode, { dispatch, getState, extra }) => {
    if (getState().session.permissionMode === mode) return;
    dispatch(setPermissionMode(mode));
    if (mode === "default") return;

    const state = getState();
    for (const diff of selectDoneApplyStates(state)) {
      extra.ideMessenger.post("acceptDiff", {
        filepath: diff.filepath ?? "",
        streamId: diff.streamId,
        ...(diff.toolCallId ? { toolCallId: diff.toolCallId } : {}),
      });
    }

    const tools = selectModelTools(state);
    await Promise.all(
      selectPendingToolCalls(state).map(async (call) => {
        const { policy } = await evaluateToolPolicy(
          extra.ideMessenger,
          tools,
          call,
          state.ui.toolSettings,
          mode,
        );
        const current = getState();
        if (
          policy !== "allowedWithoutPermission" ||
          current.session.id !== state.session.id ||
          current.session.permissionMode !== mode ||
          selectModelTools(current) !== tools ||
          !selectPendingToolCalls(current).includes(call)
        ) {
          return;
        }
        await dispatch(
          callToolById({ toolCallId: call.toolCallId, isAutoApproved: true }),
        ).unwrap();
      }),
    );
  },
);
