import { CheckIcon } from "@heroicons/react/24/outline";
import { GlobeAltIcon as GlobeAltIconOutline } from "@heroicons/react/24/outline";
import { GlobeAltIcon as GlobeAltIconSolid } from "@heroicons/react/24/solid";
import { useContext } from "react";

import { IdeMessengerContext } from "../../../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { selectSelectedChatModel } from "../../../redux/slices/configSlice";
import {
  setWebSearchMode,
  setWebSearchSource,
} from "../../../redux/slices/uiSlice";
import {
  selectWebSearchSettings,
  type WebSearchSource,
} from "../../../util/webSearch";
import { ToolTip } from "../../gui/Tooltip";
import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "../../ui";
import HoverItem, { toolbarIconButtonClass } from "./HoverItem";

const WEB_SEARCH_DOCS_URL =
  "https://docs.aivenue.dev/customize/deep-dives/web-search";

type MenuValue = "off" | WebSearchSource | "deep";

/** Web search menu: off, which search to use, and deep research */
export function WebSearchToggle() {
  const dispatch = useAppDispatch();
  const ideMessenger = useContext(IdeMessengerContext);
  const model = useAppSelector(selectSelectedChatModel);
  const { mode, agentName, backendName, sources, source } = useAppSelector(
    selectWebSearchSettings,
  );

  if (sources.length === 0) {
    return (
      <ToolTip place="top" content="Set up web search">
        <HoverItem
          className={toolbarIconButtonClass}
          onClick={() => ideMessenger.post("openUrl", WEB_SEARCH_DOCS_URL)}
        >
          <GlobeAltIconOutline className="block h-3.5 w-3.5 flex-shrink-0 opacity-60 hover:brightness-125" />
        </HoverItem>
      </ToolTip>
    );
  }

  const isOn = mode !== "off";
  const onSelect = (value: MenuValue) => {
    if (value === "off") {
      dispatch(setWebSearchMode("off"));
    } else if (value === "deep") {
      dispatch(setWebSearchMode(mode === "deep" ? "web" : "deep"));
    } else {
      if (!isOn) {
        dispatch(setWebSearchMode("web"));
      }
      if (model) {
        dispatch(
          setWebSearchSource({ modelTitle: model.title, source: value }),
        );
      }
    }
  };

  const sourceLabel = (option: WebSearchSource) =>
    option === "agent"
      ? `Search with ${agentName}`
      : `Search with ${backendName}`;

  const current: MenuValue = isOn ? (source ?? "off") : "off";

  return (
    <Listbox value={current} onChange={onSelect}>
      <div className="relative">
        <ToolTip
          place="top"
          content={
            !isOn
              ? "Web search is off"
              : `${mode === "deep" ? "Deep research" : "Web search"}: ${sourceLabel(source!).replace("Search with ", "")}`
          }
        >
          <ListboxButton
            data-testid="web-search-toggle"
            className={`${toolbarIconButtonClass} text-description gap-0.5 bg-transparent hover:brightness-125`}
          >
            {isOn ? (
              <GlobeAltIconSolid className="block h-3.5 w-3.5 flex-shrink-0 brightness-200" />
            ) : (
              <GlobeAltIconOutline className="block h-3.5 w-3.5 flex-shrink-0" />
            )}
            {mode === "deep" && <span className="text-[10px]">Deep</span>}
          </ListboxButton>
        </ToolTip>
        <ListboxOptions className="min-w-40 max-w-56">
          <ListboxOption value="off">
            <span>Off</span>
            {!isOn && <CheckIcon className="ml-auto h-3 w-3" />}
          </ListboxOption>
          {sources.map((option) => (
            <ListboxOption key={option} value={option}>
              <span>{sourceLabel(option)}</span>
              {isOn && source === option && (
                <CheckIcon className="ml-auto h-3 w-3" />
              )}
            </ListboxOption>
          ))}
          <ListboxOption value="deep" disabled={!isOn}>
            <span>Deep research</span>
            {mode === "deep" && <CheckIcon className="ml-auto h-3 w-3" />}
          </ListboxOption>
        </ListboxOptions>
      </div>
    </Listbox>
  );
}
