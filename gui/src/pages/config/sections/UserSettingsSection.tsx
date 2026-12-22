import {
  SharedConfigSchema,
  modifyAnyConfigWithSharedConfig,
} from "core/config/sharedConfig";
import { useContext, useEffect, useState } from "react";
import { Card, Toggle, useFontSize } from "../../../components/ui";
import { IdeMessengerContext } from "../../../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { updateConfig } from "../../../redux/slices/configSlice";
import { setLocalStorage } from "../../../util/localStorage";
import { ConfigHeader } from "../components/ConfigHeader";
import { UserSetting } from "../components/UserSetting";

import { LanguageSetting, useTranslation } from "../../../i18n";

export function UserSettingsSection() {
  const t = useTranslation();
  /////// User settings section //////
  const dispatch = useAppDispatch();
  const ideMessenger = useContext(IdeMessengerContext);
  const config = useAppSelector((state) => state.config.config);

  const [showExperimental, setShowExperimental] = useState(false);

  function handleUpdate(sharedConfig: SharedConfigSchema) {
    // Optimistic update
    const updatedConfig = modifyAnyConfigWithSharedConfig(config, sharedConfig);
    dispatch(updateConfig(updatedConfig));
    // IMPORTANT no need for model role updates (separate logic for selected model roles)
    // simply because this function won't be used to update model roles

    // Actual update to core which propagates back with config update event
    ideMessenger.post("config/updateSharedConfig", sharedConfig);
  }

  // Disable autocomplete
  const disableAutocompleteInFiles = (
    config.tabAutocompleteOptions?.disableInFiles ?? []
  ).join(", ");
  const [formDisableAutocomplete, setFormDisableAutocomplete] = useState(
    disableAutocompleteInFiles,
  );

  useEffect(() => {
    // Necessary so that reformatted/trimmed values don't cause dirty state
    setFormDisableAutocomplete(disableAutocompleteInFiles);
  }, [disableAutocompleteInFiles]);

  // Workspace prompts
  const promptPath = config.experimental?.promptPath || "";

  // TODO defaults are in multiple places, should be consolidated and probably not explicit here
  const showSessionTabs = config.ui?.showSessionTabs ?? false;
  const continueAfterToolRejection =
    config.ui?.continueAfterToolRejection ?? true;
  const codeWrap = config.ui?.codeWrap ?? false;
  const showChatScrollbar = config.ui?.showChatScrollbar ?? false;
  const notificationSound = config.ui?.notificationSound ?? true;
  const compactionMaxTokens = config.ui?.compactionMaxTokens ?? 4096;
  const loopGuardGeneration = config.ui?.loopGuardGeneration ?? true;
  const loopGuardToolArgs = config.ui?.loopGuardToolArgs ?? true;
  const loopGuardToolCalls = config.ui?.loopGuardToolCalls ?? true;
  const readResponseTTS = config.experimental?.readResponseTTS ?? false;
  const displayRawMarkdown = config.ui?.displayRawMarkdown ?? false;
  const disableSessionTitles = config.disableSessionTitles ?? false;
  const useCurrentFileAsContext =
    config.experimental?.useCurrentFileAsContext ?? false;
  const enableExperimentalTools =
    config.experimental?.enableExperimentalTools ?? false;
  const onlyUseSystemMessageTools =
    config.experimental?.onlyUseSystemMessageTools ?? false;
  const codebaseToolCallingOnly =
    config.experimental?.codebaseToolCallingOnly ?? false;

  const useAutocompleteMultilineCompletions =
    config.tabAutocompleteOptions?.multilineCompletions ?? "auto";
  const modelTimeout = config.tabAutocompleteOptions?.modelTimeout ?? 150;
  const debounceDelay = config.tabAutocompleteOptions?.debounceDelay ?? 250;
  const fontSize = useFontSize();

  const cancelChangeDisableAutocomplete = () => {
    setFormDisableAutocomplete(disableAutocompleteInFiles);
  };
  const handleDisableAutocompleteSubmit = () => {
    handleUpdate({
      disableAutocompleteInFiles: formDisableAutocomplete
        .split(",")
        .map((val) => val.trim())
        .filter((val) => !!val),
    });
  };

  return (
    <div>
      <div className="flex flex-col">
        <ConfigHeader title={t("User Settings")} />
        <div className="space-y-6">
          <Card>
            <LanguageSetting />
          </Card>
          {/* Chat Interface Settings */}
          <div>
            <ConfigHeader title={t("Chat")} variant="sm" />
            <Card>
              <div className="flex flex-col gap-4">
                <UserSetting
                  type="toggle"
                  title={t("Show Session Tabs")}
                  description={t(
                    "Displays tabs above the chat as an alternative way to organize and access your sessions.",
                  )}
                  value={showSessionTabs}
                  onChange={(value) => handleUpdate({ showSessionTabs: value })}
                />
                <UserSetting
                  type="toggle"
                  title={t("Wrap Codeblocks")}
                  description={t(
                    "Wraps long lines in code blocks instead of showing horizontal scroll.",
                  )}
                  value={codeWrap}
                  onChange={(value) => handleUpdate({ codeWrap: value })}
                />
                <UserSetting
                  type="toggle"
                  title={t("Show Chat Scrollbar")}
                  description={t("Enables a scrollbar in the chat window.")}
                  value={showChatScrollbar}
                  onChange={(value) =>
                    handleUpdate({ showChatScrollbar: value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Notification Sound")}
                  description={t(
                    "Plays a sound for tool calls and when a chat finishes.",
                  )}
                  value={notificationSound}
                  onChange={(value) =>
                    handleUpdate({ notificationSound: value })
                  }
                />
                <UserSetting
                  type="number"
                  title={t("Compaction Max Tokens")}
                  description={t(
                    "Maximum tokens the model can use for the conversation summary when compacting. Default: 4096.",
                  )}
                  value={compactionMaxTokens}
                  onChange={(value) =>
                    handleUpdate({ compactionMaxTokens: value })
                  }
                  min={512}
                  max={32768}
                />
                <UserSetting
                  type="toggle"
                  title={t("Loop Guard: Repeated Output")}
                  description={t(
                    "Stops generation when the model's streamed text starts repeating itself.",
                  )}
                  value={loopGuardGeneration}
                  onChange={(value) =>
                    handleUpdate({ loopGuardGeneration: value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Loop Guard: Tool Arguments")}
                  description={t(
                    "Stops generation when a tool call's streamed arguments start repeating.",
                  )}
                  value={loopGuardToolArgs}
                  onChange={(value) =>
                    handleUpdate({ loopGuardToolArgs: value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Loop Guard: Repeated Tool Calls")}
                  description={t(
                    "Stops the agent when the model requests the same tool call with the same arguments repeatedly.",
                  )}
                  value={loopGuardToolCalls}
                  onChange={(value) =>
                    handleUpdate({ loopGuardToolCalls: value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Text-to-Speech Output")}
                  description={t("Reads LLM responses aloud with TTS.")}
                  value={readResponseTTS}
                  onChange={(value) => handleUpdate({ readResponseTTS: value })}
                />
                <UserSetting
                  type="toggle"
                  title={t("Enable Session Titles")}
                  description={t(
                    "Generates summary titles for each chat session after the first message, using the current Chat model.",
                  )}
                  value={!disableSessionTitles}
                  onChange={(value) =>
                    handleUpdate({ disableSessionTitles: !value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Format Markdown")}
                  description={t("If off, shows responses as raw text.")}
                  value={!displayRawMarkdown}
                  onChange={(value) =>
                    handleUpdate({ displayRawMarkdown: !value })
                  }
                />
              </div>
            </Card>
          </div>

          {/* Appearance Settings */}
          <div>
            <ConfigHeader title={t("Appearance")} variant="sm" />
            <Card>
              <div className="flex flex-col gap-4">
                <UserSetting
                  type="number"
                  title={t("Font Size")}
                  description={t("Specifies base font size for UI elements.")}
                  value={fontSize}
                  onChange={(val) => {
                    setLocalStorage("fontSize", val);
                    handleUpdate({ fontSize: val });
                  }}
                  min={7}
                  max={50}
                />
              </div>
            </Card>
          </div>

          {/* Autocomplete Settings */}
          <div>
            <ConfigHeader title={t("Autocomplete")} variant="sm" />
            <Card>
              <div className="flex flex-col gap-4">
                <UserSetting
                  type="select"
                  title={t("Multiline Autocompletions")}
                  description={t(
                    "Controls multiline completions for autocomplete.",
                  )}
                  value={useAutocompleteMultilineCompletions}
                  onChange={(value) =>
                    handleUpdate({
                      useAutocompleteMultilineCompletions: value as
                        | "auto"
                        | "always"
                        | "never",
                    })
                  }
                  options={[
                    { label: t("Auto"), value: "auto" },
                    { label: t("Always"), value: "always" },
                    { label: t("Never"), value: "never" },
                  ]}
                />
                <UserSetting
                  type="number"
                  title={t("Autocomplete Timeout (ms)")}
                  description={t(
                    "Maximum time in milliseconds for autocomplete request/retrieval.",
                  )}
                  value={modelTimeout}
                  onChange={(val) => handleUpdate({ modelTimeout: val })}
                  min={100}
                  max={5000}
                />
                <UserSetting
                  type="number"
                  title={t("Autocomplete Debounce (ms)")}
                  description={t(
                    "Minimum time in milliseconds to trigger an autocomplete request after a change.",
                  )}
                  value={debounceDelay}
                  onChange={(val) => handleUpdate({ debounceDelay: val })}
                  min={0}
                  max={2500}
                />
                <UserSetting
                  type="input"
                  title={t("Disable autocomplete in files")}
                  description={t(
                    "List of comma-separated glob pattern to disable autocomplete in matching files.",
                  )}
                  placeholder="**/*.(txt,md)"
                  value={formDisableAutocomplete}
                  onChange={setFormDisableAutocomplete}
                  onSubmit={handleDisableAutocompleteSubmit}
                  onCancel={cancelChangeDisableAutocomplete}
                  isDirty={
                    formDisableAutocomplete !== disableAutocompleteInFiles
                  }
                  isValid={formDisableAutocomplete.trim() !== ""}
                />
              </div>
            </Card>
          </div>

          {/* Experimental Settings */}
          <div>
            <ConfigHeader title={t("Experimental")} variant="sm" />
            <Card>
              <Toggle
                isOpen={showExperimental}
                onToggle={() => setShowExperimental(!showExperimental)}
                title={t("Show Experimental Settings")}
              >
                <div className="flex flex-col gap-x-1 gap-y-4">
                  <UserSetting
                    type="toggle"
                    title={t("Add Current File by Default")}
                    description={t(
                      " the currently open file is added as context in every new conversation.",
                    )}
                    value={useCurrentFileAsContext}
                    onChange={(value) =>
                      handleUpdate({ useCurrentFileAsContext: value })
                    }
                  />
                  <UserSetting
                    type="toggle"
                    title={t("Enable experimental tools")}
                    description={t(
                      " enables access to experimental tools that are still in development.",
                    )}
                    value={enableExperimentalTools}
                    onChange={(value) =>
                      handleUpdate({ enableExperimentalTools: value })
                    }
                  />
                  <UserSetting
                    type="toggle"
                    title={t("Only use system message tools")}
                    description={t(
                      " Aivenue will not attempt to use native tool calling and will only use system message tools.",
                    )}
                    value={onlyUseSystemMessageTools}
                    onChange={(value) =>
                      handleUpdate({ onlyUseSystemMessageTools: value })
                    }
                  />
                  <UserSetting
                    type="toggle"
                    title={t("@Codebase: use tool calling only")}
                    description={t(
                      " @codebase context provider will only use tool calling for code retrieval.",
                    )}
                    value={codebaseToolCallingOnly}
                    onChange={(value) =>
                      handleUpdate({ codebaseToolCallingOnly: value })
                    }
                  />
                  <UserSetting
                    type="toggle"
                    title={t("Stream after tool rejection")}
                    description={t(
                      " streaming will continue after the tool call is rejected.",
                    )}
                    value={continueAfterToolRejection}
                    onChange={(value) =>
                      handleUpdate({ continueAfterToolRejection: value })
                    }
                  />
                </div>
              </Toggle>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
