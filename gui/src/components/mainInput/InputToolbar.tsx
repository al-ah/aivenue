import {
  ArrowUpIcon,
  AtSymbolIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import { StopIcon } from "@heroicons/react/24/solid";
import { InputModifiers } from "core";
import { modelSupportsImages } from "core/llm/autodetect";
import { memo, useContext, useRef } from "react";
import { IdeMessengerContext } from "../../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { selectUseActiveFile } from "../../redux/selectors";
import { selectSelectedChatModel } from "../../redux/slices/configSlice";
import { cancelStream } from "../../redux/thunks/cancelStream";
import { exitEdit } from "../../redux/thunks/edit";
import {
  getAltKeyLabel,
  getMetaKeyLabel,
  isJetBrains,
  isMetaEquivalentKeyPressed,
} from "../../util";
import { ToolTip } from "../gui/Tooltip";
import { AgentModelSelect } from "../modelSelection/AgentModelSelect";
import { AgentUsageMeter } from "../modelSelection/AgentUsageMeter";
import ModelSelect from "../modelSelection/ModelSelect";
import { ModeSelect } from "../ModeSelect";
import { PermissionModeSelect } from "../PermissionModeSelect";
import { useFontSize } from "../ui/font";
import ContextStatus from "./ContextStatus";
import HoverItem, { toolbarIconButtonClass } from "./InputToolbar/HoverItem";
import { ModelSettingsMenu } from "./InputToolbar/ModelSettingsMenu";
import { WebSearchToggle } from "./InputToolbar/WebSearchToggle";

export interface ToolbarOptions {
  hideUseCodebase?: boolean;
  hideImageUpload?: boolean;
  hideAddContext?: boolean;
  enterText?: string;
  hideSelectModel?: boolean;
}

interface InputToolbarProps {
  onEnter?: (modifiers: InputModifiers) => void;
  onAddContextItem?: () => void;
  onClick?: () => void;
  onImageFileSelected?: (file: File) => void;
  hidden?: boolean;
  activeKey: string | null;
  toolbarOptions?: ToolbarOptions;
  disabled?: boolean;
  isMainInput?: boolean;
}

function InputToolbar(props: InputToolbarProps) {
  const dispatch = useAppDispatch();
  const ideMessenger = useContext(IdeMessengerContext);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const defaultModel = useAppSelector(selectSelectedChatModel);
  const useActiveFile = useAppSelector(selectUseActiveFile);
  const isInEdit = useAppSelector((store) => store.session.isInEdit);
  const mode = useAppSelector((store) => store.session.mode);
  const codeToEdit = useAppSelector((store) => store.editModeState.codeToEdit);
  const isCompacting = useAppSelector((store) =>
    Object.values(store.session.compactionLoading).some(Boolean),
  );
  const isEnterDisabled =
    props.disabled || isCompacting || (isInEdit && codeToEdit.length === 0);
  // Sending is blocked while a reply streams, so the send key becomes stop
  const isStreaming = useAppSelector((store) => store.session.isStreaming);
  const showStop = !!props.isMainInput && isStreaming;

  const supportsImages =
    defaultModel &&
    modelSupportsImages(
      defaultModel.provider,
      defaultModel.model,
      defaultModel.title,
      defaultModel.capabilities,
    );

  const smallFont = useFontSize(-1);
  const tinyFont = useFontSize(-2);

  return (
    <>
      <div
        onClick={props.onClick}
        className={`find-widget-skip flex select-none flex-row items-center justify-between gap-1 pt-1 ${props.hidden ? "pointer-events-none h-0 w-0 min-w-full cursor-default opacity-0" : "pointer-events-auto mt-1.5 cursor-text opacity-100"}`}
        style={{
          fontSize: smallFont,
        }}
      >
        <div className="xs:gap-1.5 flex flex-row items-center gap-1">
          {!isInEdit && (
            <ToolTip place="top" content="Select Mode">
              <HoverItem className="!p-0">
                <ModeSelect />
              </HoverItem>
            </ToolTip>
          )}
          <ToolTip place="top" content="Select Model">
            <HoverItem className="!p-0">
              <ModelSelect />
            </HoverItem>
          </ToolTip>
          {!isInEdit && <AgentModelSelect />}
          {!isInEdit && props.isMainInput && mode !== "chat" && (
            <ToolTip place="top" content="Permissions for this chat">
              <HoverItem className="flex items-center justify-center !p-0">
                <PermissionModeSelect />
              </HoverItem>
            </ToolTip>
          )}
          <div className="xs:flex text-description hidden h-[18px] items-center transition-colors duration-200">
            {props.toolbarOptions?.hideImageUpload ||
              (supportsImages && (
                <>
                  <input
                    type="file"
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    accept=".jpg,.jpeg,.png,.gif,.svg,.webp"
                    onChange={(e) => {
                      const files = e.target?.files ?? [];
                      for (const file of files) {
                        props.onImageFileSelected?.(file);
                      }
                      if (fileInputRef.current) {
                        fileInputRef.current.value = "";
                      }
                    }}
                  />

                  <ToolTip place="top" content="Attach Image">
                    <HoverItem className={toolbarIconButtonClass}>
                      <PhotoIcon
                        className="block h-3.5 w-3.5 flex-shrink-0 hover:brightness-125"
                        onClick={(e) => {
                          fileInputRef.current?.click();
                        }}
                      />
                    </HoverItem>
                  </ToolTip>
                </>
              ))}
            {props.toolbarOptions?.hideAddContext || (
              <ToolTip place="top" content="Attach Context">
                <HoverItem
                  className={toolbarIconButtonClass}
                  onClick={props.onAddContextItem}
                >
                  <AtSymbolIcon className="block h-3.5 w-3.5 flex-shrink-0 hover:brightness-125" />
                </HoverItem>
              </ToolTip>
            )}
            {!isInEdit && <WebSearchToggle />}
            {!isInEdit && <ModelSettingsMenu />}
          </div>
        </div>

        <div
          className="text-description flex items-center gap-2 whitespace-nowrap"
          style={{
            fontSize: tinyFont,
          }}
        >
          {props.isMainInput && !isInEdit && <AgentUsageMeter />}
          {!isInEdit && <ContextStatus />}
          {!props.toolbarOptions?.hideUseCodebase && !isInEdit && (
            <div className="hidden transition-colors duration-200 hover:underline md:flex">
              <HoverItem
                className={
                  props.activeKey === "Meta" ||
                  props.activeKey === "Control" ||
                  props.activeKey === "Alt"
                    ? "underline"
                    : ""
                }
                onClick={(e) =>
                  props.onEnter?.({
                    useCodebase: false,
                    noContext: !useActiveFile,
                  })
                }
              >
                <ToolTip
                  place="top-end"
                  content={`${
                    useActiveFile
                      ? "Send Without Active File"
                      : "Send With Active File"
                  } (${getMetaKeyLabel()}⏎)`}
                >
                  <span>
                    {getMetaKeyLabel()}⏎{" "}
                    {useActiveFile ? "No active file" : "Active file"}
                  </span>
                </ToolTip>
              </HoverItem>
            </div>
          )}
          {isInEdit && (
            <HoverItem
              className="hidden hover:underline sm:flex"
              onClick={async () => {
                void dispatch(exitEdit({}));
                ideMessenger.post("focusEditor", undefined);
              }}
            >
              <span>
                <i>Esc</i> to exit Edit
              </span>
            </HoverItem>
          )}
          {showStop ? (
            <ToolTip
              place="top"
              content={`Stop (${isJetBrains() ? getAltKeyLabel() : getMetaKeyLabel()}⌫)`}
            >
              <button
                type="button"
                aria-label="Stop"
                data-testid="stop-input-button"
                className="aiv-key aiv-key--stop"
                onClick={() => dispatch(cancelStream())}
              >
                <StopIcon className="h-3 w-3" />
              </button>
            </ToolTip>
          ) : (
            <ToolTip
              place="top"
              content={`${props.toolbarOptions?.enterText ?? "Send"} (⏎)`}
            >
              <button
                type="button"
                aria-label={props.toolbarOptions?.enterText ?? "Send"}
                data-testid="submit-input-button"
                className={`aiv-key ${
                  props.isMainInput ? "aiv-key--send" : "aiv-key--quiet"
                }`}
                onClick={async (e) => {
                  if (props.onEnter) {
                    props.onEnter({
                      useCodebase: false,
                      noContext: useActiveFile
                        ? isMetaEquivalentKeyPressed(e as any) || e.altKey
                        : !(isMetaEquivalentKeyPressed(e as any) || e.altKey),
                    });
                  }
                }}
                disabled={isEnterDisabled}
              >
                <ArrowUpIcon className="h-3.5 w-3.5" strokeWidth={2.75} />
              </button>
            </ToolTip>
          )}
        </div>
      </div>
    </>
  );
}

function shallowToolbarOptionsEqual(a?: ToolbarOptions, b?: ToolbarOptions) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.hideAddContext === b.hideAddContext &&
    a.hideImageUpload === b.hideImageUpload &&
    a.hideUseCodebase === b.hideUseCodebase &&
    a.hideSelectModel === b.hideSelectModel &&
    a.enterText === b.enterText
  );
}

export default memo(
  InputToolbar,
  (prev, next) =>
    prev.hidden === next.hidden &&
    prev.disabled === next.disabled &&
    prev.isMainInput === next.isMainInput &&
    prev.activeKey === next.activeKey &&
    shallowToolbarOptionsEqual(prev.toolbarOptions, next.toolbarOptions),
);
