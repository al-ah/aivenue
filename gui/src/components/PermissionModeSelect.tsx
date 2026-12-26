import {
  BoltIcon,
  CheckIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { ChatPermissionMode } from "core";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { changePermissionMode } from "../redux/thunks/changePermissionMode";
import { useMainEditor } from "./mainInput/TipTapEditor";
import { toolbarIconButtonClass } from "./mainInput/InputToolbar/HoverItem";
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "./ui";

const MODE_LABELS: Record<ChatPermissionMode, string> = {
  default: "Default permissions",
  auto: "Skip Ask First",
  allowAll: "Allow all",
};

export function PermissionModeSelect() {
  const dispatch = useAppDispatch();
  const permissionMode = useAppSelector(
    (store) => store.session.permissionMode ?? "default",
  );
  const { mainEditor } = useMainEditor();

  function selectPermissionMode(newMode: ChatPermissionMode) {
    void dispatch(changePermissionMode(newMode));
    mainEditor?.commands.focus();
  }

  const isElevated = permissionMode !== "default";

  return (
    <Listbox value={permissionMode} onChange={selectPermissionMode}>
      <div className="relative">
        <ListboxButton
          data-testid="permission-mode-select-button"
          aria-label={MODE_LABELS[permissionMode]}
          className={`${toolbarIconButtonClass} text-description gap-0.5 bg-transparent hover:brightness-125 ${
            isElevated ? "text-warning" : ""
          }`}
        >
          {permissionMode === "allowAll" ? (
            <RocketLaunchIcon
              className="block h-3.5 w-3.5 flex-shrink-0 brightness-200"
              aria-hidden="true"
            />
          ) : permissionMode === "auto" ? (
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
                Follow the per-tool approval settings.
              </span>
            </div>
          </ListboxOption>
          <ListboxOption value="auto">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <BoltIcon
                  className="h-3 w-3 flex-shrink-0"
                  aria-hidden="true"
                />
                <span>Skip Ask First</span>
                {permissionMode === "auto" && (
                  <CheckIcon className="ml-auto h-3 w-3" />
                )}
              </div>
              <span className="text-description-muted text-2xs">
                Run tools set to Ask First without asking. Risky commands and
                files outside the workspace still need approval.
              </span>
            </div>
          </ListboxOption>
          <ListboxOption value="allowAll">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <RocketLaunchIcon
                  className="h-3 w-3 flex-shrink-0"
                  aria-hidden="true"
                />
                <span>Allow all</span>
                {permissionMode === "allowAll" && (
                  <CheckIcon className="ml-auto h-3 w-3" />
                )}
              </div>
              <span className="text-description-muted text-2xs">
                Run every enabled tool without asking, even risky commands and
                files outside the workspace. Excluded tools stay off.
              </span>
            </div>
          </ListboxOption>
        </ListboxOptions>
      </div>
    </Listbox>
  );
}
