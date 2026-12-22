import {
  BoltIcon,
  CheckIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { ChatPermissionMode } from "core";
import { useCallback, useContext } from "react";
import { IdeMessengerContext } from "../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  selectDoneApplyStates,
  selectPendingToolCalls,
} from "../redux/selectors/selectToolCalls";
import { setPermissionMode } from "../redux/slices/sessionSlice";
import { callToolById } from "../redux/thunks/callToolById";
import { toolbarIconButtonClass } from "./mainInput/InputToolbar/HoverItem";
import { useMainEditor } from "./mainInput/TipTapEditor";
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "./ui";

export function PermissionModeSelect() {
  const dispatch = useAppDispatch();
  const ideMessenger = useContext(IdeMessengerContext);
  const permissionMode = useAppSelector(
    (store) => store.session.permissionMode ?? "default",
  );
  const pendingToolCalls = useAppSelector(selectPendingToolCalls);
  const pendingApplyStates = useAppSelector(selectDoneApplyStates);
  const { mainEditor } = useMainEditor();

  const selectPermissionMode = useCallback(
    (newMode: ChatPermissionMode) => {
      if (newMode === permissionMode) {
        return;
      }

      dispatch(setPermissionMode(newMode));

      if (newMode === "allowAll") {
        // Approve anything that is already waiting in this chat
        pendingToolCalls.forEach((toolCall) => {
          void dispatch(callToolById({ toolCallId: toolCall.toolCallId }));
        });
        pendingApplyStates.forEach((applyState) => {
          ideMessenger.post("acceptDiff", {
            filepath: applyState.filepath ?? "",
            streamId: applyState.streamId,
          });
        });
      }

      mainEditor?.commands.focus();
    },
    [
      permissionMode,
      pendingToolCalls,
      pendingApplyStates,
      dispatch,
      ideMessenger,
      mainEditor,
    ],
  );

  const isAllowAll = permissionMode === "allowAll";

  return (
    <Listbox value={permissionMode} onChange={selectPermissionMode}>
      <div className="relative">
        <ListboxButton
          data-testid="permission-mode-select-button"
          aria-label={isAllowAll ? "Allow all" : "Default permissions"}
          className={`${toolbarIconButtonClass} text-description gap-0.5 bg-transparent hover:brightness-125 ${
            isAllowAll ? "text-warning" : ""
          }`}
        >
          {isAllowAll ? (
            <BoltIcon
              className="block h-3.5 w-3.5 flex-shrink-0 brightness-200"
              aria-hidden="true"
            />
          ) : (
            <ShieldCheckIcon
              className="block h-3.5 w-3.5 flex-shrink-0"
              aria-hidden="true"
            />
          )}
        </ListboxButton>
        <ListboxOptions className="min-w-56 max-w-72">
          <ListboxOption value="default">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <ShieldCheckIcon
                  className="h-3 w-3 flex-shrink-0"
                  aria-hidden="true"
                />
                <span>Default permissions</span>
                {permissionMode === "default" && (
                  <CheckIcon className="ml-auto h-3 w-3" />
                )}
              </div>
              <span className="text-description-muted text-2xs">
                Ask when approval settings require it
              </span>
            </div>
          </ListboxOption>
          <ListboxOption value="allowAll">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <BoltIcon
                  className="h-3 w-3 flex-shrink-0"
                  aria-hidden="true"
                />
                <span>Allow all</span>
                {permissionMode === "allowAll" && (
                  <CheckIcon className="ml-auto h-3 w-3" />
                )}
              </div>
              <span className="text-description-muted text-2xs">
                Run tool calls without asking in this chat
              </span>
            </div>
          </ListboxOption>
        </ListboxOptions>
      </div>
    </Listbox>
  );
}
