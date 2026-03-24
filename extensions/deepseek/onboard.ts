import {
  applyProviderConfigWithDefaultModelsPreset,
  type ModelApi,
  type OpenClawConfig,
} from "openclaw/plugin-sdk/provider-onboard";
import {
  buildDeepseekProvider,
  DEEPSEEK_BASE_URL,
  DEEPSEEK_DEFAULT_MODEL_ID,
} from "./provider-catalog.js";

export const DEEPSEEK_DEFAULT_MODEL_REF = `deepseek/${DEEPSEEK_DEFAULT_MODEL_ID}`;

function resolveDeepseekPreset(cfg: OpenClawConfig): {
  api: ModelApi;
  baseUrl: string;
  defaultModels: NonNullable<ReturnType<typeof buildDeepseekProvider>["models"]>;
} {
  const defaultProvider = buildDeepseekProvider();
  const existingProvider = cfg.models?.providers?.deepseek as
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
    baseUrl: existingBaseUrl || DEEPSEEK_BASE_URL,
    defaultModels: defaultProvider.models ?? [],
  };
}

function applyDeepseekPreset(cfg: OpenClawConfig, primaryModelRef?: string): OpenClawConfig {
  const preset = resolveDeepseekPreset(cfg);
  return applyProviderConfigWithDefaultModelsPreset(cfg, {
    providerId: "deepseek",
    api: preset.api,
    baseUrl: preset.baseUrl,
    defaultModels: preset.defaultModels,
    defaultModelId: DEEPSEEK_DEFAULT_MODEL_ID,
    aliases: [{ modelRef: DEEPSEEK_DEFAULT_MODEL_REF, alias: "DeepSeek" }],
    primaryModelRef,
  });
}

export function applyDeepseekProviderConfig(cfg: OpenClawConfig): OpenClawConfig {
  return applyDeepseekPreset(cfg);
}

export function applyDeepseekConfig(cfg: OpenClawConfig): OpenClawConfig {
  return applyDeepseekPreset(cfg, DEEPSEEK_DEFAULT_MODEL_REF);
}
