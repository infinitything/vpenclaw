import {
  applyProviderConfigWithDefaultModelsPreset,
  type ModelApi,
  type OpenClawConfig,
} from "openclaw/plugin-sdk/provider-onboard";
import { buildGroqProvider, GROQ_BASE_URL, GROQ_DEFAULT_MODEL_ID } from "./provider-catalog.js";

export const GROQ_DEFAULT_MODEL_REF = `groq/${GROQ_DEFAULT_MODEL_ID}`;

function resolveGroqPreset(cfg: OpenClawConfig): {
  api: ModelApi;
  baseUrl: string;
  defaultModels: NonNullable<ReturnType<typeof buildGroqProvider>["models"]>;
} {
  const defaultProvider = buildGroqProvider();
  const existingProvider = cfg.models?.providers?.groq as
    | {
        baseUrl?: unknown;
        api?: unknown;
      }
    | undefined;
  const existingBaseUrl =
    typeof existingProvider?.baseUrl === "string" ? existingProvider.baseUrl.trim() : "";
  const api =
    typeof existingProvider?.api === "string"
      ? (existingProvider.api as ModelApi)
      : "openai-completions";

  return {
    api,
    baseUrl: existingBaseUrl || GROQ_BASE_URL,
    defaultModels: defaultProvider.models ?? [],
  };
}

function applyGroqPreset(cfg: OpenClawConfig, primaryModelRef?: string): OpenClawConfig {
  const preset = resolveGroqPreset(cfg);
  return applyProviderConfigWithDefaultModelsPreset(cfg, {
    providerId: "groq",
    api: preset.api,
    baseUrl: preset.baseUrl,
    defaultModels: preset.defaultModels,
    defaultModelId: GROQ_DEFAULT_MODEL_ID,
    aliases: [{ modelRef: GROQ_DEFAULT_MODEL_REF, alias: "Groq" }],
    primaryModelRef,
  });
}

export function applyGroqProviderConfig(cfg: OpenClawConfig): OpenClawConfig {
  return applyGroqPreset(cfg);
}

export function applyGroqConfig(cfg: OpenClawConfig): OpenClawConfig {
  return applyGroqPreset(cfg, GROQ_DEFAULT_MODEL_REF);
}
