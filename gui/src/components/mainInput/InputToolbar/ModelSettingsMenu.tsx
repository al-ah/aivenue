import { LightBulbIcon as LightBulbIconOutline } from "@heroicons/react/24/outline";
import { LightBulbIcon as LightBulbIconSolid } from "@heroicons/react/24/solid";
import { ReasoningEffort } from "core";
import { modelSupportsReasoningEffort } from "core/llm/autodetect";
import { defaultBorderRadius, vscCommandCenterInactiveBorder } from "../..";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { selectSelectedChatModel } from "../../../redux/slices/configSlice";
import {
  setHasReasoningEnabled,
  setReasoningEffort,
  setTemperature,
} from "../../../redux/slices/sessionSlice";
import { setReasoningSetting } from "../../../redux/slices/uiSlice";
import { cn } from "../../../util/cn";
import { ToolTip } from "../../gui/Tooltip";
import { Popover, PopoverButton, PopoverPanel, useFontSize } from "../../ui";
import { toolbarIconButtonClass } from "./HoverItem";

type EffortValue = ReasoningEffort | "default";
type TemperatureValue = number | "default";

const EFFORT_OPTIONS: { value: EffortValue; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "off", label: "Off" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "xHigh" },
];

const TEMPERATURE_OPTIONS: { value: TemperatureValue; label: string }[] = [
  { value: "default", label: "Default" },
  ...Array.from({ length: 11 }, (_, i) => ({
    value: i / 10,
    label: String(Math.round((i / 10) * 100) / 100),
  })),
];

const optionClass = (selected: boolean) =>
  cn(
    "cursor-pointer rounded border border-solid px-1 py-0.5 text-center transition-colors duration-150",
    selected
      ? "border-primary bg-list-active text-foreground font-medium"
      : "border-transparent text-description hover:bg-list-active hover:text-foreground",
  );

/** Reasoning effort and temperature for the current chat */
export function ModelSettingsMenu() {
  const dispatch = useAppDispatch();
  const dispatchFontSize = useFontSize(-3);
  const model = useAppSelector(selectSelectedChatModel);
  const reasoningEffort = useAppSelector(
    (store) => store.session.reasoningEffort,
  );
  const hasReasoningEnabled = useAppSelector(
    (store) => store.session.hasReasoningEnabled,
  );
  const temperature = useAppSelector((store) => store.session.temperature);

  const supportsReasoning = modelSupportsReasoningEffort(model);

  const currentEffort: EffortValue =
    reasoningEffort ?? (hasReasoningEnabled === false ? "off" : "default");
  const isReasoningOn = currentEffort !== "off";

  const currentTemperature: TemperatureValue = temperature ?? "default";

  const selectEffort = (value: EffortValue) => {
    if (value === "default") {
      dispatch(setReasoningEffort(undefined));
      const defaultEnabled = model?.completionOptions?.reasoning !== false;
      dispatch(setHasReasoningEnabled(defaultEnabled));
      if (model?.title) {
        dispatch(
          setReasoningSetting({
            modelTitle: model.title,
            enabled: defaultEnabled,
          }),
        );
      }
      return;
    }

    dispatch(setReasoningEffort(value));
    const enabled = value !== "off";
    dispatch(setHasReasoningEnabled(enabled));
    if (model?.title) {
      dispatch(setReasoningSetting({ modelTitle: model.title, enabled }));
    }
  };

  const selectTemperature = (value: TemperatureValue) => {
    dispatch(setTemperature(value === "default" ? undefined : value));
  };

  return (
    <Popover className="relative">
      <ToolTip
        place="top"
        content={
          supportsReasoning
            ? "Reasoning effort and temperature for this chat"
            : "Temperature for this chat"
        }
      >
        <PopoverButton
          data-testid="model-settings-menu-button"
          aria-label="Reasoning effort and temperature"
          className={`${toolbarIconButtonClass} text-description cursor-pointer gap-0.5 bg-transparent hover:brightness-125`}
        >
          {supportsReasoning && isReasoningOn ? (
            <LightBulbIconSolid className="block h-3.5 w-3.5 flex-shrink-0 brightness-200" />
          ) : (
            <LightBulbIconOutline className="block h-3.5 w-3.5 flex-shrink-0" />
          )}
        </PopoverButton>
      </ToolTip>
      <PopoverPanel
        anchor="top start"
        className="bg-vsc-input-background flex w-52 flex-col gap-2 p-2 shadow-md"
        style={{
          border: `1px solid ${vscCommandCenterInactiveBorder}`,
          borderRadius: defaultBorderRadius,
          fontSize: dispatchFontSize,
          zIndex: 200000,
        }}
      >
        {supportsReasoning && (
          <div>
            <div className="text-description mb-1 font-medium">
              Reasoning effort
            </div>
            <div className="grid grid-cols-3 gap-1">
              {EFFORT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={currentEffort === option.value}
                  className={optionClass(currentEffort === option.value)}
                  onClick={() => selectEffort(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div>
          <div className="text-description mb-1 font-medium">Temperature</div>
          <div className="grid grid-cols-4 gap-1">
            {TEMPERATURE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={currentTemperature === option.value}
                className={optionClass(currentTemperature === option.value)}
                onClick={() => selectTemperature(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </PopoverPanel>
    </Popover>
  );
}
