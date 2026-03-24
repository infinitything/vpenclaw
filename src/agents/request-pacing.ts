import type { OpenClawConfig } from "../config/config.js";

const DEFAULT_PROFILE_REQUEST_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX_PROFILE_REQUESTS_PER_WINDOW = 4;

type ResolvedRequestPacingConfig = {
  windowMs: number;
  maxRequestsPerWindow: number;
};

const recentProfileRequests = new Map<string, number[]>();

function resolveRequestPacingConfig(cfg?: OpenClawConfig): ResolvedRequestPacingConfig {
  const configured = cfg?.auth?.requestPacing;
  const windowSeconds =
    typeof configured?.windowSeconds === "number" &&
    Number.isFinite(configured.windowSeconds) &&
    configured.windowSeconds > 0
      ? configured.windowSeconds
      : DEFAULT_PROFILE_REQUEST_WINDOW_MS / 1000;
  const maxRequestsPerWindow =
    typeof configured?.maxRequestsPerWindow === "number" &&
    Number.isFinite(configured.maxRequestsPerWindow) &&
    configured.maxRequestsPerWindow > 0
      ? configured.maxRequestsPerWindow
      : DEFAULT_MAX_PROFILE_REQUESTS_PER_WINDOW;

  return {
    windowMs: Math.round(windowSeconds * 1000),
    maxRequestsPerWindow: Math.round(maxRequestsPerWindow),
  };
}

function getPacingBucketKey(profileId: string, cfg?: OpenClawConfig): string {
  const pacing = resolveRequestPacingConfig(cfg);
  return `${profileId}|${pacing.windowMs}|${pacing.maxRequestsPerWindow}`;
}

function pruneProfileRequests(profileId: string, now: number, cfg?: OpenClawConfig): number[] {
  const pacing = resolveRequestPacingConfig(cfg);
  const bucketKey = getPacingBucketKey(profileId, cfg);
  const existing = recentProfileRequests.get(bucketKey) ?? [];
  const recent = existing.filter((timestamp) => now - timestamp < pacing.windowMs);
  if (recent.length > 0) {
    recentProfileRequests.set(bucketKey, recent);
  } else {
    recentProfileRequests.delete(bucketKey);
  }
  return recent;
}

export function getProfileRequestThrottleDelayMs(
  profileId: string,
  now = Date.now(),
  cfg?: OpenClawConfig,
): number {
  const pacing = resolveRequestPacingConfig(cfg);
  const recent = pruneProfileRequests(profileId, now, cfg);
  if (recent.length < pacing.maxRequestsPerWindow) {
    return 0;
  }
  const oldestRecent = recent[0];
  return Math.max(0, oldestRecent + pacing.windowMs - now);
}

export function reserveProfileRequest(
  profileId: string,
  now = Date.now(),
  cfg?: OpenClawConfig,
): void {
  const bucketKey = getPacingBucketKey(profileId, cfg);
  const recent = pruneProfileRequests(profileId, now, cfg);
  recent.push(now);
  recentProfileRequests.set(bucketKey, recent);
}

export function resetProfileRequestPacingForTests(): void {
  recentProfileRequests.clear();
}
