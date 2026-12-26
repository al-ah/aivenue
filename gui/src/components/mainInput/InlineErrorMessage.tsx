import { useContext } from "react";
import { IdeMessengerContext } from "../../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { setInlineErrorMessage } from "../../redux/slices/sessionSlice";
import { continueAfterToolLoop } from "../../redux/thunks/continueAfterToolLoop";

export type InlineErrorMessageType =
  | "out-of-context"
  | "generation-loop"
  | "tool-loop";

function getErrorMessage(type: InlineErrorMessageType) {
  if (type === "out-of-context") {
    return "Message exceeds context limit.";
  }
  if (type === "generation-loop") {
    return "Stopped: the model appears to be stuck in a loop. Its response kept repeating. Try again, change the model settings, or use a different model.";
  }
  return "Stopped: the model appears to be stuck in a loop and requested the same tool call repeatedly. Check the last tool result, then try again.";
}

export default function InlineErrorMessage() {
  const dispatch = useAppDispatch();
  const ideMessenger = useContext(IdeMessengerContext);
  const inlineErrorMessage = useAppSelector(
    (state) => state.session.inlineErrorMessage,
  );
  if (inlineErrorMessage) {
    return (
      <div
        className={`border-border relative m-2 flex flex-col rounded-md border border-solid bg-transparent p-4`}
      >
        <p className={`thread-message text-error text-center`}>
          {getErrorMessage(inlineErrorMessage)}
        </p>
        <div className="text-description flex flex-row items-center justify-center gap-1.5 px-3">
          {inlineErrorMessage === "out-of-context" && (
            <>
              <div
                className="cursor-pointer text-xs hover:underline"
                onClick={() => {
                  ideMessenger.post("config/openProfile", {
                    profileId: undefined,
                  });
                }}
              >
                <span className="xs:flex hidden">Open config</span>
                <span className="xs:hidden">Config</span>
              </div>
              |
            </>
          )}
          {inlineErrorMessage === "tool-loop" && (
            <>
              <button
                type="button"
                className="text-foreground border-border hover:bg-input cursor-pointer rounded-md border border-solid bg-transparent px-2 py-0.5 text-xs"
                onClick={() => {
                  void dispatch(continueAfterToolLoop(undefined));
                }}
              >
                Continue once
              </button>
              <button
                type="button"
                className="text-foreground border-border hover:bg-input cursor-pointer rounded-md border border-solid bg-transparent px-2 py-0.5 text-xs"
                onClick={() => {
                  void dispatch(
                    continueAfterToolLoop({ allowForSession: true }),
                  );
                }}
              >
                Allow in this chat
              </button>
              |
            </>
          )}
          <span
            className="cursor-pointer text-xs hover:underline"
            onClick={() => {
              dispatch(setInlineErrorMessage(undefined));
            }}
          >
            Hide
          </span>
        </div>
      </div>
    );
  }
  return null;
}
