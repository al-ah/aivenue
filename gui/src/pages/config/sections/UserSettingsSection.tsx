import {
  SharedConfigSchema,
  modifyAnyConfigWithSharedConfig,
} from "core/config/sharedConfig";
import { ReactNode, useContext, useEffect, useState } from "react";
import { Card, Toggle, useFontSize } from "../../../components/ui";
import { IdeMessengerContext } from "../../../context/IdeMessenger";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { updateConfig } from "../../../redux/slices/configSlice";
import { setLocalStorage } from "../../../util/localStorage";
import { playCompletionSound } from "../../../util/notificationSound";
import { ConfigHeader } from "../components/ConfigHeader";
import { UserSetting } from "../components/UserSetting";

import { LanguageSetting, useTranslation } from "../../../i18n";

function SettingGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      <Card>
        <div className="flex flex-col gap-4">{children}</div>
      </Card>
    </div>
  );
}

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
  const defaultMaxTokensPercent = config.ui?.defaultMaxTokensPercent ?? 25;
  const compactionTimeoutSeconds = config.ui?.compactionTimeoutSeconds ?? 600;
  const compactionMode = config.ui?.compactionMode ?? "hybrid";
  const autoCompactFallbackMechanical =
    config.ui?.autoCompactFallbackMechanical ?? true;
  const mechanicalUserBudgetPercent =
    config.ui?.mechanicalUserBudgetPercent ?? 10;
  const mechanicalSummaryBudgetPercent =
    config.ui?.mechanicalSummaryBudgetPercent ?? 6;
  const mechanicalWorkingSetPercent =
    config.ui?.mechanicalWorkingSetPercent ?? 8;
  const mechanicalKeepRecentFiles =
    config.ui?.mechanicalKeepRecentFiles ?? true;
  const autoCompactOnIdle = config.ui?.autoCompactOnIdle ?? true;
  const autoCompactIdleMinutes = config.ui?.autoCompactIdleMinutes ?? 5;
  const autoCompactOnContext = config.ui?.autoCompactOnContext ?? true;
  const autoCompactThresholdPercent =
    config.ui?.autoCompactThresholdPercent ?? 80;
  const autoCompactOnPrune = config.ui?.autoCompactOnPrune ?? true;
  const autoCompactBackgroundSummary =
    config.ui?.autoCompactBackgroundSummary ?? true;
  const readFileContextLimit = config.ui?.readFileContextLimit ?? true;
  const readFileChunked = config.ui?.readFileChunked ?? true;
  const readFileChunkLines = config.ui?.readFileChunkLines ?? 200;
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
          {/* Chat Settings */}
          <div>
            <ConfigHeader title={t("Chat")} variant="sm" />
            <div className="space-y-4">
              <SettingGroup title={t("Chat Interface")}>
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
              </SettingGroup>

              <SettingGroup title={t("Model Output")}>
                <UserSetting
                  type="number"
                  title={t("Default Max Tokens (% of Context)")}
                  description={t(
                    "Share of the context window used for maxTokens when the model config does not set maxTokens. Default: 25, which is context length / 4. The value is limited by the model output limit and, when that limit is unknown, by 32768. To set maxTokens yourself, add it to the model config.",
                  )}
                  value={defaultMaxTokensPercent}
                  onChange={(value) =>
                    handleUpdate({ defaultMaxTokensPercent: value })
                  }
                  min={5}
                  max={50}
                />
              </SettingGroup>

              <SettingGroup title={t("Sound & Speech")}>
                <UserSetting
                  type="toggle"
                  title={t("Notification Sound")}
                  description={t(
                    "Plays a sound for tool calls and when a chat finishes.",
                  )}
                  value={notificationSound}
                  onChange={(value) => {
                    handleUpdate({ notificationSound: value });
                    if (value) {
                      // Play a short preview so the user hears the sound.
                      playCompletionSound(true);
                    }
                  }}
                />
                <UserSetting
                  type="toggle"
                  title={t("Text-to-Speech Output")}
                  description={t("Reads LLM responses aloud with TTS.")}
                  value={readResponseTTS}
                  onChange={(value) => handleUpdate({ readResponseTTS: value })}
                />
              </SettingGroup>

              <SettingGroup title={t("Conversation Compaction")}>
                <UserSetting
                  type="select"
                  title={t("Compaction Mode")}
                  description={t(
                    "Hybrid uses a model summary and falls back to a mechanical summary on failure or prune. Model uses only the model. Mechanical builds the summary without calling a model.",
                  )}
                  value={compactionMode}
                  onChange={(value) =>
                    handleUpdate({
                      compactionMode: value as
                        | "hybrid"
                        | "model"
                        | "mechanical",
                    })
                  }
                  options={[
                    {
                      label: t("Hybrid (Recommended)"),
                      value: "hybrid",
                    },
                    { label: t("Model Summary Only"), value: "model" },
                    { label: t("Mechanical Only"), value: "mechanical" },
                  ]}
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
                  type="number"
                  title={t("Compaction Timeout (Seconds)")}
                  description={t(
                    "Maximum seconds to wait for a model summary before falling back to the mechanical summary in hybrid mode. Default: 600.",
                  )}
                  value={compactionTimeoutSeconds}
                  onChange={(value) =>
                    handleUpdate({ compactionTimeoutSeconds: value })
                  }
                  min={5}
                  max={600}
                />
                <UserSetting
                  type="toggle"
                  title={t("Fallback to Mechanical Summary")}
                  description={t(
                    "In hybrid mode, uses the mechanical summary when the model summary fails or old messages are pruned.",
                  )}
                  value={autoCompactFallbackMechanical}
                  onChange={(value) =>
                    handleUpdate({ autoCompactFallbackMechanical: value })
                  }
                  disabled={compactionMode !== "hybrid"}
                />
                <UserSetting
                  type="toggle"
                  title={t("Background Compaction Summary")}
                  description={t(
                    "Prepares the conversation summary in the background before the context is full, so compaction is faster when needed.",
                  )}
                  value={autoCompactBackgroundSummary}
                  onChange={(value) =>
                    handleUpdate({ autoCompactBackgroundSummary: value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Compact After Idle")}
                  description={t(
                    "Auto-compact the conversation after a period of inactivity, starting with your next message.",
                  )}
                  value={autoCompactOnIdle}
                  onChange={(value) =>
                    handleUpdate({ autoCompactOnIdle: value })
                  }
                />
                <UserSetting
                  type="number"
                  title={t("Idle Minutes Before Compaction")}
                  description={t(
                    "Minutes of inactivity before automatic compaction starts. Default: 5.",
                  )}
                  value={autoCompactIdleMinutes}
                  onChange={(value) =>
                    handleUpdate({ autoCompactIdleMinutes: value })
                  }
                  min={1}
                  max={240}
                />
                <UserSetting
                  type="toggle"
                  title={t("Compact When Context Reaches Threshold")}
                  description={t(
                    "Compacts the conversation automatically when context use reaches the threshold below.",
                  )}
                  value={autoCompactOnContext}
                  onChange={(value) =>
                    handleUpdate({ autoCompactOnContext: value })
                  }
                />
                <UserSetting
                  type="number"
                  title={t("Compaction Context Threshold (%)")}
                  description={t(
                    "Context-use percentage that starts automatic compaction. Default: 80.",
                  )}
                  value={autoCompactThresholdPercent}
                  onChange={(value) =>
                    handleUpdate({ autoCompactThresholdPercent: value })
                  }
                  min={10}
                  max={95}
                />
                <UserSetting
                  type="toggle"
                  title={t("Compact When Old Messages Are Pruned")}
                  description={t(
                    "Compacts the conversation automatically when the core has to prune old messages to fit the context.",
                  )}
                  value={autoCompactOnPrune}
                  onChange={(value) =>
                    handleUpdate({ autoCompactOnPrune: value })
                  }
                />
              </SettingGroup>

              <SettingGroup title={t("Mechanical Summary")}>
                <UserSetting
                  type="number"
                  title={t("Mechanical User Message Budget (%)")}
                  description={t(
                    "Share of the model context window kept for user messages in a mechanical summary. Default: 10.",
                  )}
                  value={mechanicalUserBudgetPercent}
                  onChange={(value) =>
                    handleUpdate({ mechanicalUserBudgetPercent: value })
                  }
                  min={1}
                  max={50}
                  disabled={compactionMode === "model"}
                />
                <UserSetting
                  type="number"
                  title={t("Mechanical Summary Budget (%)")}
                  description={t(
                    "Share of the model context window used for tool activity and assistant progress in a mechanical summary. Default: 6.",
                  )}
                  value={mechanicalSummaryBudgetPercent}
                  onChange={(value) =>
                    handleUpdate({ mechanicalSummaryBudgetPercent: value })
                  }
                  min={1}
                  max={50}
                  disabled={compactionMode === "model"}
                />
                <UserSetting
                  type="toggle"
                  title={t("Keep Recent Files in Summary")}
                  description={t(
                    "Includes recently read file contents in a mechanical summary when the files were not edited after the read.",
                  )}
                  value={mechanicalKeepRecentFiles}
                  onChange={(value) =>
                    handleUpdate({ mechanicalKeepRecentFiles: value })
                  }
                  disabled={compactionMode === "model"}
                />
                <UserSetting
                  type="number"
                  title={t("Recent Files Budget (%)")}
                  description={t(
                    "Share of the model context window used for recently read file contents in a mechanical summary. Default: 8.",
                  )}
                  value={mechanicalWorkingSetPercent}
                  onChange={(value) =>
                    handleUpdate({ mechanicalWorkingSetPercent: value })
                  }
                  min={0}
                  max={60}
                  disabled={
                    compactionMode === "model" || !mechanicalKeepRecentFiles
                  }
                />
              </SettingGroup>

              <SettingGroup title={t("Loop Guard")}>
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
              </SettingGroup>
            </div>
          </div>

          {/* Read File Settings */}
          <div>
            <ConfigHeader title={t("File Reading")} variant="sm" />
            <Card>
              <div className="flex flex-col gap-4">
                <UserSetting
                  type="toggle"
                  title={t("Limit Read File to Half Context")}
                  description={t(
                    "Limits read_file and read_file_range to half of the model's context window, showing only the lines that fit.",
                  )}
                  value={readFileContextLimit}
                  onChange={(value) =>
                    handleUpdate({ readFileContextLimit: value })
                  }
                />
                <UserSetting
                  type="toggle"
                  title={t("Read File in Chunks")}
                  description={t(
                    "Returns large files in line chunks instead of all at once, and tells the model the next offset to continue.",
                  )}
                  value={readFileChunked}
                  onChange={(value) => handleUpdate({ readFileChunked: value })}
                />
                <UserSetting
                  type="number"
                  title={t("Read File Chunk Lines")}
                  description={t(
                    "Maximum lines returned per read_file call when chunked reading is on. Default: 200.",
                  )}
                  value={readFileChunkLines}
                  onChange={(value) =>
                    handleUpdate({ readFileChunkLines: value })
                  }
                  min={1}
                  max={10000}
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
