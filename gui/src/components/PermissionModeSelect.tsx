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
  allowAll: "Allow all",
  auto: "Auto",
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
          {permissionMode === "auto" ? (
            <RocketLaunchIcon
              className="block h-3.5 w-3.5 flex-shrink-0 brightness-200"
              aria-hidden="true"
            />
          ) : permissionMode === "allowAll" ? (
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
                Auto-approve pending and new tools and edits in this chat.
                Security checks still apply.
              </span>
            </div>
          </ListboxOption>
          <ListboxOption value="auto">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <RocketLaunchIcon
                  className="h-3 w-3 flex-shrink-0"
                  aria-hidden="true"
                />
                <span>Auto</span>
                {permissionMode === "auto" && (
                  <CheckIcon className="ml-auto h-3 w-3" />
                )}
              </div>
              <span className="text-description-muted text-2xs">
                Ignore per-tool approval settings and run tools without asking.
                Disabled or blocked tools stay blocked.
              </span>
            </div>
          </ListboxOption>
        </ListboxOptions>
      </div>
    </Listbox>
  );
}
