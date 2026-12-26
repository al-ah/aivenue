import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import { ModelDescription } from "core";
import { useContext, useMemo, useState } from "react";
import Alert from "../components/gui/Alert";
import { Button } from "../components/ui";
import { useAuth } from "../context/Auth";
import { IdeMessengerContext } from "../context/IdeMessenger";
import { useAppSelector } from "../redux/hooks";
import {
  ModelSetupForm,
  SETUP_PRESETS,
  SETUP_ROLES,
  SetupPreset,
  SetupRole,
  applyPreset,
  buildSetupModel,
  canContinueFromStep,
  createInitialForm,
  formatSetupYaml,
} from "./modelSetupConfig";

interface ModelSetupWizardProps {
  initialModel?: ModelDescription | null;
  onDone: () => void;
}

const STEPS = ["Server", "Model", "Roles", "Review"];
const INPUT_CLASS =
  "bg-input text-foreground placeholder:text-description-muted border-border focus:border-border-focus box-border w-full min-w-0 max-w-full rounded-md border border-solid px-2 py-1.5 text-sm outline-none";

function Field(props: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-sm font-medium">{props.label}</span>
      {props.children}
      {props.hint && (
        <span className="text-description text-xs">{props.hint}</span>
      )}
    </label>
  );
}

export function ModelSetupWizard({
  initialModel,
  onDone,
}: ModelSetupWizardProps) {
  const ideMessenger = useContext(IdeMessengerContext);
  const { selectedProfile } = useAuth();
  const modelsByRole = useAppSelector(
    (state) => state.config.config.modelsByRole,
  );
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ModelSetupForm>(() =>
    createInitialForm(initialModel),
  );
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const preset =
    SETUP_PRESETS.find((p) => p.id === form.presetId) ?? SETUP_PRESETS[0];
  const existingTitles = useMemo(
    () =>
      new Set(
        Object.values(modelsByRole)
          .flat()
          .map((model) => model.title),
      ),
    [modelsByRole],
  );
  const nameExists = existingTitles.has(form.name.trim());

  function update<K extends keyof ModelSetupForm>(
    key: K,
    value: ModelSetupForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function selectPreset(next: SetupPreset) {
    setForm((current) => applyPreset(current, next));
  }

  function toggleRole(role: SetupRole) {
    setForm((current) => ({
      ...current,
      roles: {
        ...current.roles,
        [role]: role === "chat" ? true : !current.roles[role],
      },
    }));
  }

  const canContinue = canContinueFromStep(step, form);

  async function handleApply() {
    setApplying(true);
    setError(undefined);
    try {
      const model = buildSetupModel(form);
      const result = await ideMessenger.request("config/addModel", {
        model,
        replaceExisting: nameExists,
      });
      if (result.status === "error") {
        setError(result.error);
        return;
      }
      const profileId = selectedProfile?.id ?? "local";
      for (const role of model.roles) {
        await ideMessenger.request("config/updateSelectedModel", {
          profileId,
          role,
          title: model.title,
        });
      }
      // Open the updated YAML config file so the user can see the change.
      ideMessenger.post("config/openProfile", {
        profileId: selectedProfile?.id,
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="mx-auto box-border flex w-full min-w-0 max-w-lg flex-col p-5 sm:p-6">
      <div className="mb-5">
        <h1 className="m-0 text-center text-xl font-semibold">
          {initialModel ? "Edit local model" : "Connect a local model"}
        </h1>
        <p className="text-description m-0 mt-1 text-center text-xs">
          For a model server that runs on your computer or your network. Aivenue
          writes the model to your config.
        </p>
      </div>

      <div className="mb-5 flex w-full min-w-0 items-center">
        {STEPS.map((label, index) => (
          <div
            key={label}
            className="flex min-w-0 flex-1 items-center last:flex-none"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-solid text-[11px] ${
                  index < step
                    ? "border-primary bg-primary text-primary-foreground"
                    : index === step
                      ? "border-primary text-foreground"
                      : "border-border text-description"
                }`}
              >
                {index < step ? <CheckIcon className="h-3 w-3" /> : index + 1}
              </span>
              <span
                className={`hidden truncate text-xs md:inline ${
                  index === step ? "text-foreground" : "text-description"
                }`}
              >
                {label}
              </span>
            </div>
            {index < STEPS.length - 1 && (
              <div className="bg-border mx-1.5 h-px min-w-2 flex-1" />
            )}
          </div>
        ))}
      </div>

      <div className="min-h-[280px] min-w-0">
        {step === 0 && (
          <div>
            <p className="text-description m-0 mb-2 text-xs">
              Which local server do you use?
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SETUP_PRESETS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => selectPreset(option)}
                  className={`min-w-0 cursor-pointer rounded-md border border-solid p-2.5 text-left transition-colors ${
                    form.presetId === option.id
                      ? "border-primary bg-list-active"
                      : "border-border hover:bg-list-hover"
                  }`}
                >
                  <div className="text-sm font-medium">{option.title}</div>
                  <div className="text-description mt-0.5 text-xs">
                    {option.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Display name">
                <input
                  className={INPUT_CLASS}
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  placeholder="e.g. Local"
                />
              </Field>
              <Field label="Model id" hint={preset.modelHint}>
                <input
                  className={INPUT_CLASS}
                  value={form.model}
                  onChange={(e) => update("model", e.target.value)}
                  placeholder={preset.model}
                />
              </Field>
            </div>

            <Field
              label="Server URL"
              hint="The local server address, usually ending in /v1 for OpenAI-compatible servers."
            >
              <input
                className={INPUT_CLASS}
                value={form.apiBase}
                onChange={(e) => update("apiBase", e.target.value)}
                placeholder={preset.apiBase}
              />
            </Field>

            <Field
              label="API key (optional)"
              hint={
                preset.apiKeyHint ??
                "Only needed if your server requires an API key."
              }
            >
              <input
                type="password"
                className={INPUT_CLASS}
                value={form.apiKey}
                onChange={(e) => update("apiKey", e.target.value)}
                placeholder="Leave empty if the server has no key"
                autoComplete="off"
              />
            </Field>

            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Context length" hint="Tokens, if known.">
                <input
                  type="number"
                  min={0}
                  className={INPUT_CLASS}
                  value={form.contextLength}
                  onChange={(e) => update("contextLength", e.target.value)}
                  placeholder="131072"
                />
              </Field>
              <Field label="Max output tokens" hint="Optional.">
                <input
                  type="number"
                  min={0}
                  className={INPUT_CLASS}
                  value={form.maxTokens}
                  onChange={(e) => update("maxTokens", e.target.value)}
                  placeholder="32768"
                />
              </Field>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.toolUse}
                  onChange={(e) => update("toolUse", e.target.checked)}
                />
                Tool use
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.imageInput}
                  onChange={(e) => update("imageInput", e.target.checked)}
                />
                Image input
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.reasoning}
                  onChange={(e) => update("reasoning", e.target.checked)}
                />
                Reasoning model
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-description m-0 mb-1 text-xs">
              Choose where this model should appear. You can change this later.
            </p>
            {SETUP_ROLES.map((role) => (
              <label
                key={role.id}
                className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-md border border-solid p-2.5 ${
                  form.roles[role.id]
                    ? "border-primary bg-list-active"
                    : "border-border"
                } ${role.id === "chat" ? "cursor-default" : ""}`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 flex-shrink-0"
                  checked={form.roles[role.id]}
                  disabled={role.id === "chat"}
                  onChange={() => toggleRole(role.id)}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {role.title}
                  </span>
                  <span className="text-description block text-xs">
                    {role.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="flex min-w-0 flex-col gap-3">
            <Alert type="info" size="sm">
              <span className="text-xs">
                {nameExists
                  ? `A model named "${form.name.trim()}" already exists. Applying will update it.`
                  : "Applying adds this model to your config and selects it for the chosen roles."}
              </span>
            </Alert>
            <pre className="bg-input border-border m-0 box-border w-full max-w-full overflow-auto rounded-md border border-solid p-3 font-mono text-xs leading-relaxed">
              {formatSetupYaml(form)}
            </pre>
            <button
              type="button"
              className="text-description hover:text-foreground cursor-pointer self-start border-none bg-transparent p-0 text-xs underline underline-offset-2"
              onClick={() => {
                ideMessenger.post("config/openProfile", {
                  profileId: undefined,
                });
                onDone();
              }}
            >
              Advanced: edit the config file directly
            </button>
          </div>
        )}

        {error && (
          <Alert type="error" size="sm" className="mt-3">
            <span className="text-xs">{error}</span>
          </Alert>
        )}
      </div>

      <div className="mt-5 flex min-w-0 items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="my-0"
          onClick={() => (step === 0 ? onDone() : setStep(step - 1))}
          disabled={applying}
        >
          {step === 0 ? (
            "Cancel"
          ) : (
            <>
              <ArrowLeftIcon className="mr-1 inline h-3 w-3" />
              Back
            </>
          )}
        </Button>

        {step < STEPS.length - 1 ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="my-0"
            disabled={!canContinue}
            onClick={() => setStep(step + 1)}
          >
            Next
            <ArrowRightIcon className="ml-1 inline h-3 w-3" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="my-0"
            disabled={applying}
            onClick={() => void handleApply()}
          >
            {applying ? "Applying..." : "Apply configuration"}
          </Button>
        )}
      </div>
    </div>
  );
}
