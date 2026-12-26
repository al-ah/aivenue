import { describe, expect, it } from "vitest";
import {
  SETUP_PRESETS,
  applyPreset,
  buildSetupModel,
  canContinueFromStep,
  createInitialForm,
  formatSetupYaml,
  isLocalModelDescription,
} from "./modelSetupConfig";

describe("model setup wizard config", () => {
  it("builds a complete local OpenAI-compatible model", () => {
    const form = createInitialForm();
    expect(form.name).toBe("Local");
    expect(form.provider).toBe("openai");
    expect(form.apiBase).toBe("http://127.0.0.1:1234/v1");

    const withDetails = {
      ...form,
      model: "AUTODETECT",
      contextLength: "131072",
      maxTokens: "32768",
      reasoning: true,
      imageInput: true,
      roles: {
        ...form.roles,
        autocomplete: true,
      },
    };
    const model = buildSetupModel(withDetails);

    expect(model).toMatchObject({
      title: "Local",
      provider: "openai",
      model: "AUTODETECT",
      apiBase: "http://127.0.0.1:1234/v1",
      contextLength: 131072,
      roles: ["chat", "edit", "apply", "autocomplete"],
      yamlCapabilities: ["tool_use", "image_input"],
      completionOptions: {
        maxTokens: 32768,
        reasoning: true,
        reasoningBudgetTokens: 32768,
      },
    });

    const yaml = formatSetupYaml(withDetails);
    expect(yaml).toContain("provider: openai");
    expect(yaml).toContain("- autocomplete");
    expect(yaml).toContain("reasoning: true");
  });

  it("switching prefix resets connection defaults", () => {
    const form = createInitialForm();
    const ollama = SETUP_PRESETS.find((preset) => preset.id === "ollama")!;
    const next = applyPreset(form, ollama);

    expect(next.provider).toBe("ollama");
    expect(next.apiBase).toBe("http://localhost:11434");
    expect(buildSetupModel(next).underlyingProviderName).toBe("ollama");
  });

  it("offers local servers only", () => {
    expect(SETUP_PRESETS.map((preset) => preset.id)).toEqual([
      "local",
      "ollama",
      "vllm",
      "llamacpp",
    ]);
  });

  it("lets the roles step continue to review", () => {
    const form = createInitialForm();
    expect(canContinueFromStep(0, form)).toBe(true);
    expect(canContinueFromStep(1, form)).toBe(true);
    expect(canContinueFromStep(2, form)).toBe(true);
    expect(
      canContinueFromStep(2, {
        ...form,
        roles: { ...form.roles, chat: false },
      }),
    ).toBe(true);
    expect(canContinueFromStep(3, form)).toBe(true);
    expect(canContinueFromStep(1, { ...form, name: "" })).toBe(false);
    expect(canContinueFromStep(1, { ...form, model: " " })).toBe(false);
  });

  it("detects local and cloud models", () => {
    const form = createInitialForm();
    const localModel = buildSetupModel(form);
    expect(
      isLocalModelDescription({
        ...localModel,
        sourceFile: "",
        roles: localModel.roles as any,
        capabilities: {
          tools: true,
          uploadImage: false,
          nextEdit: false,
        },
        underlyingProviderName: "openai",
      } as any),
    ).toBe(true);
    expect(
      isLocalModelDescription({
        title: "Claude",
        provider: "anthropic",
        model: "claude-sonnet-4-6",
      } as any),
    ).toBe(false);
  });
});
