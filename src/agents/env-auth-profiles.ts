import { collectProviderApiKeys } from "./live-auth-keys.js";
import { normalizeProviderIdForAuth } from "./provider-id.js";

const ENV_AUTH_PROFILE_SUFFIX = "__env_";
const ENV_AUTH_PROFILE_RE = /^([^:]+):__env_(\d+)$/;

export type EnvAuthProfile = {
  profileId: string;
  provider: string;
  apiKey: string;
  source: string;
};

export function buildEnvAuthProfileId(provider: string, index: number): string {
  return `${normalizeProviderIdForAuth(provider)}:${ENV_AUTH_PROFILE_SUFFIX}${index + 1}`;
}

export function parseEnvAuthProfileId(
  profileId: string,
): { provider: string; index: number } | null {
  const match = ENV_AUTH_PROFILE_RE.exec(profileId.trim());
  if (!match) {
    return null;
  }
  const index = Number(match[2]) - 1;
  if (!Number.isInteger(index) || index < 0) {
    return null;
  }
  return {
    provider: normalizeProviderIdForAuth(match[1]),
    index,
  };
}

export function isEnvAuthProfileId(profileId: string): boolean {
  return parseEnvAuthProfileId(profileId) !== null;
}

export function resolveEnvAuthProfileProvider(profileId: string): string | undefined {
  return parseEnvAuthProfileId(profileId)?.provider;
}

export function listEnvAuthProfiles(
  provider: string,
  env: NodeJS.ProcessEnv = process.env,
): EnvAuthProfile[] {
  const normalizedProvider = normalizeProviderIdForAuth(provider);
  return collectProviderApiKeys(normalizedProvider, env).map((apiKey, index) => ({
    profileId: buildEnvAuthProfileId(normalizedProvider, index),
    provider: normalizedProvider,
    apiKey,
    source: `env multi-key: ${normalizedProvider} (#${index + 1})`,
  }));
}

export function listEnvAuthProfileIds(
  provider: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  return listEnvAuthProfiles(provider, env).map((profile) => profile.profileId);
}

export function resolveEnvAuthProfile(
  profileId: string,
  env: NodeJS.ProcessEnv = process.env,
): EnvAuthProfile | null {
  const parsed = parseEnvAuthProfileId(profileId);
  if (!parsed) {
    return null;
  }
  return listEnvAuthProfiles(parsed.provider, env)[parsed.index] ?? null;
}
