import { createAsyncThunk } from "@reduxjs/toolkit";

import {
  cancelToolCall as cancelToolCallAction,
  updateToolCallOutput,
} from "../slices/sessionSlice";
import { ThunkApiType } from "../store";

import { playCancelSound } from "../../util/notificationSound";
import { createToolRejectionOutput } from "../util/toolRejection";
import { streamResponseAfterToolCall } from "./streamResponseAfterToolCall";

export const cancelToolCallThunk = createAsyncThunk<
  void,
  { toolCallId: string },
  ThunkApiType
>("chat/cancelToolCall", async ({ toolCallId }, { dispatch, getState }) => {
  const notificationSoundEnabled =
    getState().config.config.ui?.notificationSound ?? true;
  playCancelSound(notificationSoundEnabled);

  // Tell the LLM why the tool did not run so it can choose another path.
  dispatch(
    updateToolCallOutput({
      toolCallId,
      contextItems: createToolRejectionOutput(),
    }),
  );

  // Dispatch the actual cancel action
  dispatch(cancelToolCallAction({ toolCallId }));

  await dispatch(streamResponseAfterToolCall({ toolCallId }));
});
