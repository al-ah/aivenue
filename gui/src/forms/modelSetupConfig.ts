import { ModelRole } from "@aivenue/config-yaml";
import { ModelDescription } from "core";

export type SetupPresetId = "local" | "ollama" | "vllm" | "llamacpp";

export interface SetupPreset {
  id: SetupPresetId;
  title: string;
  description: string;
  provider: string;
  apiBase: string;
  model: string;
  defaultName: string;
  modelHint: string;
  apiKeyHint?: string;
}

/**
 * Local model servers only. Cloud providers and installed agents use the
 * "Set up a model" dialog in AddModelForm.
 */
export const SETUP_PRESETS: SetupPreset[] = [
  {
    id: "local",
    title: "LM Studio / local server",
    description:
      "LM Studio, Jan or any OpenAI-compatible server on your machine",
    provider: "openai",
    apiBase: "http://127.0.0.1:1234/v1",
    model: "AUTODETECT",
    defaultName: "Local",
    modelHint:
      "Use AUTODETECT to list the models from the server, or type the exact model id.",
    apiKeyHint: "Optional. Only needed if your server requires an API key.",
  },
  {
    id: "ollama",
    title: "Ollama",
    description: "Models running locally with Ollama",
    provider: "ollama",
    apiBase: "http://localhost:11434",
    model: "llama3.1:8b",
    defaultName: "Ollama",
    modelHint: "Use a model name from `ollama list`.",
  },
  {
    id: "vllm",
    title: "vLLM",
    description: "A vLLM server on your machine or on your network",
    provider: "openai",
    apiBase: "http://localhost:8000/v1",
    model: "AUTODETECT",
    defaultName: "vLLM",
    modelHint:
      "Use AUTODETECT to list the models from the server, or type the served model id.",
  },
  {
    id: "llamacpp",
    title: "llama.cpp",
    description: "The llama.cpp server (llama-server) on your machine",
    provider: "openai",
    apiBase: "http://127.0.0.1:8080/v1",
    model: "AUTODETECT",
    defaultName: "llama.cpp",
    modelHint:
      "Use AUTODETECT to list the models from the server, or type the exact model id.",
  },
];

const LOCAL_PROVIDERS = new Set([
  "ollama",
  "lmstudio",
  "vllm",
  "llamacpp",
  "llama.cpp",
  "sglang",
  "lemonade",
  "llamafile",
  "jan",
  "docker",
  "openai-aiohttp",
]);

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "host.docker.internal",
]);

export function isLocalApiBase(apiBase?: string): boolean {
  if (!apiBase) {
    return false;
  }
  try {
    return LOCAL_HOSTS.has(new URL(apiBase).hostname);
  } catch {
    return false;
  }
}

export function isLocalModelDescription(model: ModelDescription): boolean {
  return LOCAL_PROVIDERS.has(model.provider) || isLocalApiBase(model.apiBase);
}

export const SETUP_ROLES: {
  id: SetupRole;
  title: string;
  description: string;
}[] = [
  {
    id: "chat",
    title: "Chat",
    description: "Used in Chat, Plan and Agent mode",
  },
  {
    id: "edit",
    title: "Edit",
    description: "Transforms selected code in the editor",
  },
  {
    id: "apply",
    title: "Apply",
    description: "Applies code blocks to files",
  },
  {
    id: "autocomplete",
    title: "Autocomplete",
    description: "Inline code completions while you type",
  },
];

export type SetupRole = "chat" | "edit" | "apply" | "autocomplete";

export interface ModelSetupForm {
  presetId: SetupPresetId;
  name: string;
  provider: string;
  model: string;
  apiBase: string;
  apiKey: string;
  contextLength: string;
  maxTokens: string;
  reasoning: boolean;
  toolUse: boolean;
  imageInput: boolean;
  roles: Record<SetupRole, boolean>;
}

const DEFAULT_PRESET = SETUP_PRESETS[0];

function guessPreset(initialModel?: ModelDescription | null): SetupPresetId {
  if (!initialModel) {
    return DEFAULT_PRESET.id;
  }
  if (
    initialModel.provider === "ollama" ||
    initialModel.apiBase?.includes("11434")
  ) {
    return "ollama";
  }
  if (initialModel.apiBase?.includes(":8000")) {
    return "vllm";
  }
  if (initialModel.apiBase?.includes(":8080")) {
    return "llamacpp";
  }
  return "local";
}

export function createInitialForm(
  initialModel?: ModelDescription | null,
): ModelSetupForm {
  const preset =
    SETUP_PRESETS.find((p) => p.id === guessPreset(initialModel)) ??
    DEFAULT_PRESET;
  const roles = initialModel?.roles ?? [];
  const hasRole = (role: SetupRole) => roles.includes(role as ModelRole);
  return {
    presetId: preset.id,
    name: initialModel?.title ?? preset.defaultName,
    provider: initialModel?.provider ?? preset.provider,
    model: initialModel?.model ?? preset.model,
    apiBase: initialModel ? (initialModel.apiBase ?? "") : preset.apiBase,
    apiKey: initialModel?.apiKey ?? "",
    contextLength: initialModel?.contextLength
      ? String(initialModel.contextLength)
      : "",
    maxTokens: initialModel?.completionOptions?.maxTokens
      ? String(initialModel.completionOptions.maxTokens)
      : "",
    reasoning: !!initialModel?.completionOptions?.reasoning,
    toolUse: initialModel?.capabilities?.tools !== false,
    imageInput: !!initialModel?.capabilities?.uploadImage,
    roles: {
      chat: initialModel ? hasRole("chat") : true,
      edit: initialModel ? hasRole("edit") : true,
      apply: initialModel ? hasRole("apply") : true,
      autocomplete: initialModel ? hasRole("autocomplete") : false,
    },
  };
}

export function applyPreset(
  form: ModelSetupForm,
  preset: SetupPreset,
): ModelSetupForm {
  return {
    ...form,
    presetId: preset.id,
    name: preset.defaultName,
    provider: preset.provider,
    model: preset.model,
    apiBase: preset.apiBase,
    apiKey: "",
    roles: {
      ...form.roles,
      chat: true,
      edit: true,
      apply: true,
      autocomplete: preset.id === "ollama",
    },
  };
}

export function canContinueFromStep(
  step: number,
  form: ModelSetupForm,
): boolean {
  if (step === 1) {
    return !!form.name.trim() && !!form.provider.trim() && !!form.model.trim();
  }
  return step >= 0 && step < 4;
}

function parsePositiveInt(raw: string): number | undefined {
  const value = Number(raw.trim());
  if (!raw.trim() || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.floor(value);
}

export function buildSetupModel(form: ModelSetupForm) {
  const roles: SetupRole[] = SETUP_ROLES.map((role) => role.id).filter(
    (role) => form.roles[role],
  );
  if (!roles.includes("chat")) {
    roles.unshift("chat");
  }
  const contextLength = parsePositiveInt(form.contextLength);
  const maxTokens = parsePositiveInt(form.maxTokens);
  const capabilities = [
    ...(form.toolUse ? ["tool_use"] : []),
    ...(form.imageInput ? ["image_input"] : []),
  ];
  const completionOptions = {
    ...(maxTokens ? { maxTokens } : {}),
    ...(form.reasoning
      ? {
          reasoning: true,
          ...(maxTokens ? { reasoningBudgetTokens: maxTokens } : {}),
        }
      : {}),
  };
  const provider = form.provider.trim();
  return {
    title: form.name.trim(),
    provider,
    underlyingProviderName: provider,
    model: form.model.trim(),
    ...(form.apiBase.trim() ? { apiBase: form.apiBase.trim() } : {}),
    ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
    ...(contextLength ? { contextLength } : {}),
    ...(Object.keys(completionOptions).length > 0 ? { completionOptions } : {}),
    roles,
    yamlCapabilities: capabilities,
    capabilities: {
      tools: form.toolUse,
      uploadImage: form.imageInput,
    },
  };
}

function yamlValue(value: string): string {
  return /^[A-Za-z0-9_./:@+-]+$/.test(value) ? value : JSON.stringify(value);
}

export function formatSetupYaml(form: ModelSetupForm): string {
  const model = buildSetupModel(form);
  const lines = [
    "models:",
    `  - name: ${yamlValue(model.title)}`,
    `    provider: ${yamlValue(model.provider)}`,
    `    model: ${yamlValue(model.model)}`,
  ];
  if (model.apiBase) {
    lines.push(`    apiBase: ${yamlValue(model.apiBase)}`);
  }
  if (model.apiKey) {
    lines.push('    apiKey: "••••••••"');
  }
  if (model.contextLength) {
    lines.push(`    contextLength: ${model.contextLength}`);
  }
  lines.push("    roles:");
  for (const role of model.roles) {
    lines.push(`      - ${role}`);
  }
  if (model.yamlCapabilities.length > 0) {
    lines.push("    capabilities:");
    for (const capability of model.yamlCapabilities) {
      lines.push(`      - ${capability}`);
    }
  }
  if (model.completionOptions && Object.keys(model.completionOptions).length) {
    lines.push("    defaultCompletionOptions:");
    for (const [key, value] of Object.entries(model.completionOptions)) {
      lines.push(`      ${key}: ${value}`);
    }
  }
  return lines.join("\n");
}
