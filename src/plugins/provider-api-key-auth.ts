import { upsertAuthProfile } from "../agents/auth-profiles/profiles.js";
import type { OpenClawConfig } from "../config/config.js";
import type { SecretInput } from "../config/types.secrets.js";
import { createLazyRuntimeSurface } from "../shared/lazy-runtime.js";
import { normalizeOptionalSecretInput } from "../utils/normalize-secret-input.js";
import type {
  ProviderAuthContext,
  ProviderAuthMethod,
  ProviderAuthMethodNonInteractiveContext,
  ProviderPluginWizardSetup,
} from "./types.js";

type ProviderApiKeyAuthMethodOptions = {
  providerId: string;
  methodId: string;
  label: string;
  hint?: string;
  wizard?: ProviderPluginWizardSetup;
  optionKey: string;
  flagName: `--${string}`;
  envVar: string;
  promptMessage: string;
  profileId?: string;
  profileIds?: string[];
  allowProfile?: boolean;
  defaultModel?: string;
  expectedProviders?: string[];
  metadata?: Record<string, string>;
  noteMessage?: string;
  noteTitle?: string;
  applyConfig?: (cfg: OpenClawConfig) => OpenClawConfig;
};

const loadProviderApiKeyAuthRuntime = createLazyRuntimeSurface(
  () => import("./provider-api-key-auth.runtime.js"),
  ({ providerApiKeyAuthRuntime }) => providerApiKeyAuthRuntime,
);

type CapturedApiKeyCredential = {
  input: SecretInput;
  mode: "plaintext" | "ref" | undefined;
};

function resolveStringOption(opts: Record<string, unknown> | undefined, optionKey: string) {
  return normalizeOptionalSecretInput(opts?.[optionKey]);
}

function resolveProfileProvider(profileId: string, fallbackProviderId: string) {
  return profileId.split(":", 1)[0]?.trim() || fallbackProviderId;
}

function resolveProfileId(params: { providerId: string; profileId?: string }) {
  return params.profileId?.trim() || `${params.providerId}:default`;
}

function resolveProfileIds(params: {
  providerId: string;
  profileId?: string;
  profileIds?: string[];
}) {
  const explicit = Array.from(
    new Set((params.profileIds ?? []).map((value) => value.trim()).filter(Boolean)),
  );
  if (explicit.length > 0) {
    return explicit;
  }
  return [resolveProfileId(params)];
}

function reserveConfiguredProfileIds(config: OpenClawConfig): Set<string> {
  return new Set(Object.keys(config.auth?.profiles ?? {}));
}

function allocateAdditionalProfileIds(params: {
  providerId: string;
  baseProfileIds: string[];
  reservedProfileIds: Set<string>;
}) {
  let attempt = 1;
  while (true) {
    const suffix = attempt === 1 ? "backup" : `backup-${attempt}`;
    const candidate = params.baseProfileIds.map((profileId) => {
      const provider = resolveProfileProvider(profileId, params.providerId);
      return `${provider}:${suffix}`;
    });
    if (candidate.every((profileId) => !params.reservedProfileIds.has(profileId))) {
      for (const profileId of candidate) {
        params.reservedProfileIds.add(profileId);
      }
      return candidate;
    }
    attempt += 1;
  }
}

async function collectInteractiveApiKeyCredentials(params: {
  ctx: ProviderAuthContext;
  providerId: string;
  envVar: string;
  promptMessage: string;
  baseProfileIds: string[];
  initialCredential: CapturedApiKeyCredential;
  config: OpenClawConfig;
  ensureApiKeyFromEnvOrPrompt: (params: {
    config: OpenClawConfig;
    provider: string;
    envLabel: string;
    promptMessage: string;
    normalize: (value: string) => string;
    validate: (value: string) => string | undefined;
    prompter: ProviderAuthContext["prompter"];
    secretInputMode?: "plaintext" | "ref";
    setCredential: (apiKey: SecretInput, mode?: "plaintext" | "ref") => Promise<void>;
  }) => Promise<string>;
  normalizeApiKeyInput: (value: string) => string;
  validateApiKeyInput: (value: string) => string | undefined;
}): Promise<Array<{ profileIds: string[]; credential: CapturedApiKeyCredential }>> {
  const groups: Array<{ profileIds: string[]; credential: CapturedApiKeyCredential }> = [
    {
      profileIds: params.baseProfileIds,
      credential: params.initialCredential,
    },
  ];

  const reservedProfileIds = reserveConfiguredProfileIds(params.config);
  for (const profileId of params.baseProfileIds) {
    reservedProfileIds.add(profileId);
  }

  while (
    await params.ctx.prompter.confirm({
      message: `Add another API key for ${params.providerId}?`,
      initialValue: false,
    })
  ) {
    const profileIds = allocateAdditionalProfileIds({
      providerId: params.providerId,
      baseProfileIds: params.baseProfileIds,
      reservedProfileIds,
    });
    let capturedCredential: CapturedApiKeyCredential | undefined;

    await params.ensureApiKeyFromEnvOrPrompt({
      config: params.config,
      provider: params.providerId,
      envLabel: params.envVar,
      promptMessage: params.promptMessage,
      normalize: params.normalizeApiKeyInput,
      validate: params.validateApiKeyInput,
      prompter: params.ctx.prompter,
      secretInputMode:
        params.ctx.allowSecretRefPrompt === false
          ? (params.ctx.secretInputMode ?? "plaintext")
          : params.ctx.secretInputMode,
      setCredential: async (apiKey, mode) => {
        capturedCredential = { input: apiKey, mode };
      },
    });

    if (!capturedCredential) {
      throw new Error(`Missing additional API key input for provider "${params.providerId}".`);
    }

    groups.push({
      profileIds,
      credential: capturedCredential,
    });
  }

  return groups;
}

async function applyApiKeyConfig(params: {
  ctx: ProviderAuthMethodNonInteractiveContext;
  providerId: string;
  profileIds: string[];
  defaultModel?: string;
  applyConfig?: (cfg: OpenClawConfig) => OpenClawConfig;
}) {
  const { applyAuthProfileConfig, applyPrimaryModel } = await loadProviderApiKeyAuthRuntime();
  let next = params.ctx.config;
  for (const profileId of params.profileIds) {
    next = applyAuthProfileConfig(next, {
      profileId,
      provider: profileId.split(":", 1)[0]?.trim() || params.providerId,
      mode: "api_key",
    });
  }
  if (params.applyConfig) {
    next = params.applyConfig(next);
  }
  return params.defaultModel ? applyPrimaryModel(next, params.defaultModel) : next;
}

export function createProviderApiKeyAuthMethod(
  params: ProviderApiKeyAuthMethodOptions,
): ProviderAuthMethod {
  return {
    id: params.methodId,
    label: params.label,
    hint: params.hint,
    kind: "api_key",
    wizard: params.wizard,
    run: async (ctx) => {
      const opts = ctx.opts as Record<string, unknown> | undefined;
      const flagValue = resolveStringOption(opts, params.optionKey);
      let capturedSecretInput: SecretInput | undefined;
      let capturedCredential = false;
      let capturedMode: "plaintext" | "ref" | undefined;
      const {
        ensureApiKeyFromEnvOrPrompt,
        buildApiKeyCredential,
        ensureApiKeyFromOptionEnvOrPrompt,
        normalizeApiKeyInput,
        validateApiKeyInput,
      } = await loadProviderApiKeyAuthRuntime();

      await ensureApiKeyFromOptionEnvOrPrompt({
        token: flagValue ?? normalizeOptionalSecretInput(ctx.opts?.token),
        tokenProvider: flagValue
          ? params.providerId
          : normalizeOptionalSecretInput(ctx.opts?.tokenProvider),
        secretInputMode:
          ctx.allowSecretRefPrompt === false
            ? (ctx.secretInputMode ?? "plaintext")
            : ctx.secretInputMode,
        config: ctx.config,
        expectedProviders: params.expectedProviders ?? [params.providerId],
        provider: params.providerId,
        envLabel: params.envVar,
        promptMessage: params.promptMessage,
        normalize: normalizeApiKeyInput,
        validate: validateApiKeyInput,
        prompter: ctx.prompter,
        noteMessage: params.noteMessage,
        noteTitle: params.noteTitle,
        setCredential: async (apiKey, mode) => {
          capturedSecretInput = apiKey;
          capturedCredential = true;
          capturedMode = mode;
        },
      });

      if (!capturedCredential) {
        throw new Error(`Missing API key input for provider "${params.providerId}".`);
      }
      const profileIds = resolveProfileIds(params);
      const profileGroups = await collectInteractiveApiKeyCredentials({
        ctx,
        providerId: params.providerId,
        envVar: params.envVar,
        promptMessage: params.promptMessage,
        baseProfileIds: profileIds,
        initialCredential: {
          input: capturedSecretInput ?? "",
          mode: capturedMode,
        },
        config: ctx.config,
        ensureApiKeyFromEnvOrPrompt,
        normalizeApiKeyInput,
        validateApiKeyInput,
      });

      return {
        profiles: profileGroups.flatMap(({ profileIds, credential }) =>
          profileIds.map((profileId) => ({
            profileId,
            credential: buildApiKeyCredential(
              resolveProfileProvider(profileId, params.providerId),
              credential.input,
              params.metadata,
              credential.mode ? { secretInputMode: credential.mode } : undefined,
            ),
          })),
        ),
        ...(params.applyConfig ? { configPatch: params.applyConfig(ctx.config) } : {}),
        ...(params.defaultModel ? { defaultModel: params.defaultModel } : {}),
      };
    },
    runNonInteractive: async (ctx) => {
      const opts = ctx.opts as Record<string, unknown> | undefined;
      const resolved = await ctx.resolveApiKey({
        provider: params.providerId,
        flagValue: resolveStringOption(opts, params.optionKey),
        flagName: params.flagName,
        envVar: params.envVar,
        ...(params.allowProfile === false ? { allowProfile: false } : {}),
      });
      if (!resolved) {
        return null;
      }

      const profileIds = resolveProfileIds(params);
      if (resolved.source !== "profile") {
        for (const profileId of profileIds) {
          const credential = ctx.toApiKeyCredential({
            provider: profileId.split(":", 1)[0]?.trim() || params.providerId,
            resolved,
            ...(params.metadata ? { metadata: params.metadata } : {}),
          });
          if (!credential) {
            return null;
          }
          upsertAuthProfile({
            profileId,
            credential,
            agentDir: ctx.agentDir,
          });
        }
      }

      return await applyApiKeyConfig({
        ctx,
        providerId: params.providerId,
        profileIds,
        defaultModel: params.defaultModel,
        applyConfig: params.applyConfig,
      });
    },
  };
}
