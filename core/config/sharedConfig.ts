import z from "zod";

import {
  BrowserSerializedAivenueConfig,
  Config,
  AivenueConfig,
  SerializedAivenueConfig,
} from "..";

export const sharedConfigSchema = z
  .object({
    // boolean fields in config.json
    disableIndexing: z.boolean(),
    disableSessionTitles: z.boolean(),

    // `experimental` in `AivenueConfig`
    useChromiumForDocsCrawling: z.boolean(),
    readResponseTTS: z.boolean(),
    promptPath: z.string(),
    useCurrentFileAsContext: z.boolean(),
    enableExperimentalTools: z.boolean(),
    onlyUseSystemMessageTools: z.boolean(),
    codebaseToolCallingOnly: z.boolean(),
    enableStaticContextualization: z.boolean(),

    // `ui` in `AivenueConfig`
    showSessionTabs: z.boolean(),
    codeBlockToolbarPosition: z.enum(["top", "bottom"]),
    fontSize: z.number(),
    codeWrap: z.boolean(),
    displayRawMarkdown: z.boolean(),
    showChatScrollbar: z.boolean(),
    notificationSound: z.boolean(),
    continueAfterToolRejection: z.boolean(),
    compactionMaxTokens: z.number().int().min(512).max(32768),
    defaultMaxTokensPercent: z.number().int().min(5).max(50),
    compactionTimeoutSeconds: z.number().int().min(5).max(600),
    compactionMode: z.enum(["hybrid", "model", "mechanical"]),
    autoCompactFallbackMechanical: z.boolean(),
    mechanicalUserBudgetPercent: z.number().int().min(1).max(50),
    mechanicalSummaryBudgetPercent: z.number().int().min(1).max(50),
    mechanicalWorkingSetPercent: z.number().int().min(0).max(60),
    mechanicalKeepRecentFiles: z.boolean(),
    autoCompactOnIdle: z.boolean(),
    autoCompactIdleMinutes: z.number().int().min(1).max(240),
    autoCompactOnContext: z.boolean(),
    autoCompactThresholdPercent: z.number().int().min(10).max(95),
    autoCompactOnPrune: z.boolean(),
    autoCompactBackgroundSummary: z.boolean(),
    readFileContextLimit: z.boolean(),
    readFileChunked: z.boolean(),
    readFileChunkLines: z.number().int().min(1).max(10000),
    loopGuardGeneration: z.boolean(),
    loopGuardToolArgs: z.boolean(),
    loopGuardToolCalls: z.boolean(),

    // `tabAutocompleteOptions` in `AivenueConfig`
    useAutocompleteCache: z.boolean(),
    useAutocompleteMultilineCompletions: z.enum(["always", "never", "auto"]),
    disableAutocompleteInFiles: z.array(z.string()),
    modelTimeout: z.number(),
    debounceDelay: z.number(),
  })
  .partial();

export type SharedConfigSchema = z.infer<typeof sharedConfigSchema>;

// For security in case of damaged config file, try to salvage any security-related values
export function salvageSharedConfig(sharedConfig: object): SharedConfigSchema {
  const salvagedConfig: SharedConfigSchema = {};
  if ("disableIndexing" in sharedConfig) {
    const val = z.boolean().safeParse(sharedConfig.disableIndexing);
    if (val.success) {
      salvagedConfig.disableIndexing = val.data;
    }
  }
  if ("disableSessionTitles" in sharedConfig) {
    const val = z.boolean().safeParse(sharedConfig.disableSessionTitles);
    if (val.success) {
      salvagedConfig.disableSessionTitles = val.data;
    }
  }
  if ("disableAutocompleteInFiles" in sharedConfig) {
    const val = sharedConfigSchema.shape.disableAutocompleteInFiles.safeParse(
      sharedConfig.disableAutocompleteInFiles,
    );
    if (val.success) {
      salvagedConfig.disableAutocompleteInFiles = val.data;
    }
  }
  return salvagedConfig;
}

// Apply shared config to all forms of config
// - SerializedAivenueConfig (config.json)
// - Config ("intermediate") - passed to config.ts
// - AivenueConfig
// - BrowserSerializedAivenueConfig (final converted to be passed to GUI)

// This modify function is split into two steps
// - rectifySharedModelsFromSharedConfig - includes boolean flags like disableIndexing which
//   must be added BEFORE config.ts and remote server config apply for JSON
//   for security reasons
// - setSharedModelsFromSharedConfig - exists because of selectedModelsByRole
//   Which don't exist on SerializedAivenueConfig/Config types, so must be added after the fact
export function modifyAnyConfigWithSharedConfig<
  T extends
    | AivenueConfig
    | BrowserSerializedAivenueConfig
    | Config
    | SerializedAivenueConfig,
>(aivenueConfig: T, sharedConfig: SharedConfigSchema): T {
  const configCopy = { ...aivenueConfig };
  configCopy.tabAutocompleteOptions = {
    ...configCopy.tabAutocompleteOptions,
  };
  if (sharedConfig.useAutocompleteCache !== undefined) {
    configCopy.tabAutocompleteOptions.useCache =
      sharedConfig.useAutocompleteCache;
  }
  if (sharedConfig.useAutocompleteMultilineCompletions !== undefined) {
    configCopy.tabAutocompleteOptions.multilineCompletions =
      sharedConfig.useAutocompleteMultilineCompletions;
  }
  if (sharedConfig.disableAutocompleteInFiles !== undefined) {
    configCopy.tabAutocompleteOptions.disableInFiles =
      sharedConfig.disableAutocompleteInFiles;
  }
  if (sharedConfig.modelTimeout !== undefined) {
    configCopy.tabAutocompleteOptions.modelTimeout = sharedConfig.modelTimeout;
  }
  if (sharedConfig.debounceDelay !== undefined) {
    configCopy.tabAutocompleteOptions.debounceDelay =
      sharedConfig.debounceDelay;
  }

  configCopy.ui = {
    ...configCopy.ui,
  };

  if (sharedConfig.codeBlockToolbarPosition !== undefined) {
    configCopy.ui.codeBlockToolbarPosition =
      sharedConfig.codeBlockToolbarPosition;
  }
  if (sharedConfig.fontSize !== undefined) {
    configCopy.ui.fontSize = sharedConfig.fontSize;
  }
  if (sharedConfig.codeWrap !== undefined) {
    configCopy.ui.codeWrap = sharedConfig.codeWrap;
  }
  if (sharedConfig.displayRawMarkdown !== undefined) {
    configCopy.ui.displayRawMarkdown = sharedConfig.displayRawMarkdown;
  }
  if (sharedConfig.showChatScrollbar !== undefined) {
    configCopy.ui.showChatScrollbar = sharedConfig.showChatScrollbar;
  }
  if (sharedConfig.notificationSound !== undefined) {
    configCopy.ui.notificationSound = sharedConfig.notificationSound;
  }
  if (sharedConfig.compactionMaxTokens !== undefined) {
    configCopy.ui.compactionMaxTokens = sharedConfig.compactionMaxTokens;
  }
  if (sharedConfig.defaultMaxTokensPercent !== undefined) {
    configCopy.ui.defaultMaxTokensPercent =
      sharedConfig.defaultMaxTokensPercent;
  }
  if (sharedConfig.compactionTimeoutSeconds !== undefined) {
    configCopy.ui.compactionTimeoutSeconds =
      sharedConfig.compactionTimeoutSeconds;
  }
  if (sharedConfig.compactionMode !== undefined) {
    configCopy.ui.compactionMode = sharedConfig.compactionMode;
  }
  if (sharedConfig.autoCompactFallbackMechanical !== undefined) {
    configCopy.ui.autoCompactFallbackMechanical =
      sharedConfig.autoCompactFallbackMechanical;
  }
  if (sharedConfig.mechanicalUserBudgetPercent !== undefined) {
    configCopy.ui.mechanicalUserBudgetPercent =
      sharedConfig.mechanicalUserBudgetPercent;
  }
  if (sharedConfig.mechanicalSummaryBudgetPercent !== undefined) {
    configCopy.ui.mechanicalSummaryBudgetPercent =
      sharedConfig.mechanicalSummaryBudgetPercent;
  }
  if (sharedConfig.mechanicalWorkingSetPercent !== undefined) {
    configCopy.ui.mechanicalWorkingSetPercent =
      sharedConfig.mechanicalWorkingSetPercent;
  }
  if (sharedConfig.mechanicalKeepRecentFiles !== undefined) {
    configCopy.ui.mechanicalKeepRecentFiles =
      sharedConfig.mechanicalKeepRecentFiles;
  }
  if (sharedConfig.autoCompactOnIdle !== undefined) {
    configCopy.ui.autoCompactOnIdle = sharedConfig.autoCompactOnIdle;
  }
  if (sharedConfig.autoCompactIdleMinutes !== undefined) {
    configCopy.ui.autoCompactIdleMinutes = sharedConfig.autoCompactIdleMinutes;
  }
  if (sharedConfig.autoCompactOnContext !== undefined) {
    configCopy.ui.autoCompactOnContext = sharedConfig.autoCompactOnContext;
  }
  if (sharedConfig.autoCompactThresholdPercent !== undefined) {
    configCopy.ui.autoCompactThresholdPercent =
      sharedConfig.autoCompactThresholdPercent;
  }
  if (sharedConfig.autoCompactOnPrune !== undefined) {
    configCopy.ui.autoCompactOnPrune = sharedConfig.autoCompactOnPrune;
  }
  if (sharedConfig.autoCompactBackgroundSummary !== undefined) {
    configCopy.ui.autoCompactBackgroundSummary =
      sharedConfig.autoCompactBackgroundSummary;
  }
  if (sharedConfig.readFileContextLimit !== undefined) {
    configCopy.ui.readFileContextLimit = sharedConfig.readFileContextLimit;
  }
  if (sharedConfig.readFileChunked !== undefined) {
    configCopy.ui.readFileChunked = sharedConfig.readFileChunked;
  }
  if (sharedConfig.readFileChunkLines !== undefined) {
    configCopy.ui.readFileChunkLines = sharedConfig.readFileChunkLines;
  }
  if (sharedConfig.loopGuardGeneration !== undefined) {
    configCopy.ui.loopGuardGeneration = sharedConfig.loopGuardGeneration;
  }
  if (sharedConfig.loopGuardToolArgs !== undefined) {
    configCopy.ui.loopGuardToolArgs = sharedConfig.loopGuardToolArgs;
  }
  if (sharedConfig.loopGuardToolCalls !== undefined) {
    configCopy.ui.loopGuardToolCalls = sharedConfig.loopGuardToolCalls;
  }

  // Indexing is deprecated, so it's off unless the user turned it on
  configCopy.disableIndexing =
    sharedConfig.disableIndexing ?? configCopy.disableIndexing ?? true;
  if (sharedConfig.disableSessionTitles !== undefined) {
    configCopy.disableSessionTitles = sharedConfig.disableSessionTitles;
  }

  if (sharedConfig.showSessionTabs !== undefined) {
    configCopy.ui.showSessionTabs = sharedConfig.showSessionTabs;
  }

  if (sharedConfig.continueAfterToolRejection !== undefined) {
    configCopy.ui.continueAfterToolRejection =
      sharedConfig.continueAfterToolRejection;
  }

  configCopy.experimental = {
    ...configCopy.experimental,
  };

  if (sharedConfig.enableExperimentalTools !== undefined) {
    configCopy.experimental.enableExperimentalTools =
      sharedConfig.enableExperimentalTools;
  }

  if (sharedConfig.promptPath !== undefined) {
    configCopy.experimental.promptPath = sharedConfig.promptPath;
  }
  if (sharedConfig.useChromiumForDocsCrawling !== undefined) {
    configCopy.experimental.useChromiumForDocsCrawling =
      sharedConfig.useChromiumForDocsCrawling;
  }
  if (sharedConfig.readResponseTTS !== undefined) {
    configCopy.experimental.readResponseTTS = sharedConfig.readResponseTTS;
  }
  if (sharedConfig.useCurrentFileAsContext !== undefined) {
    configCopy.experimental.useCurrentFileAsContext =
      sharedConfig.useCurrentFileAsContext;
  }

  if (sharedConfig.onlyUseSystemMessageTools !== undefined) {
    configCopy.experimental.onlyUseSystemMessageTools =
      sharedConfig.onlyUseSystemMessageTools;
  }

  if (sharedConfig.codebaseToolCallingOnly !== undefined) {
    configCopy.experimental.codebaseToolCallingOnly =
      sharedConfig.codebaseToolCallingOnly;
  }
  if (sharedConfig.enableStaticContextualization !== undefined) {
    configCopy.experimental.enableStaticContextualization =
      sharedConfig.enableStaticContextualization;
  }

  return configCopy;
}
