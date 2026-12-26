import { createAsyncThunk, unwrapResult } from "@reduxjs/toolkit";
import {
  allowToolLoopInSession,
  setInlineErrorMessage,
} from "../slices/sessionSlice";
import { ThunkApiType } from "../store";
import { streamNormalInput } from "./streamNormalInput";
import { streamThunkWrapper } from "./streamThunkWrapper";

/**
 * Resumes a chat that the repeated tool call guard stopped.
 * allowForSession lets the model repeat calls for the rest of this chat.
 */
export const continueAfterToolLoop = createAsyncThunk<
  void,
  { allowForSession?: boolean } | undefined,
  ThunkApiType
>("chat/continueAfterToolLoop", async (input, { dispatch, getState }) => {
  if (getState().session.isStreaming) {
    return;
  }
  const allowForSession = input?.allowForSession === true;
  if (allowForSession) {
    dispatch(allowToolLoopInSession());
  }
  dispatch(setInlineErrorMessage(undefined));
  await dispatch(
    streamThunkWrapper(async () => {
      unwrapResult(
        await dispatch(
          streamNormalInput({
            skipToolLoopGuardOnce: !allowForSession,
          }),
        ),
      );
    }),
  );
});
