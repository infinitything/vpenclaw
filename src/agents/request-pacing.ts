const PROFILE_REQUEST_WINDOW_MS = 60 * 1000;
const MAX_PROFILE_REQUESTS_PER_WINDOW = 4;

const recentProfileRequests = new Map<string, number[]>();

function pruneProfileRequests(profileId: string, now: number): number[] {
  const existing = recentProfileRequests.get(profileId) ?? [];
  const recent = existing.filter((timestamp) => now - timestamp < PROFILE_REQUEST_WINDOW_MS);
  if (recent.length > 0) {
    recentProfileRequests.set(profileId, recent);
  } else {
    recentProfileRequests.delete(profileId);
  }
  return recent;
}

export function getProfileRequestThrottleDelayMs(profileId: string, now = Date.now()): number {
  const recent = pruneProfileRequests(profileId, now);
  if (recent.length < MAX_PROFILE_REQUESTS_PER_WINDOW) {
    return 0;
  }
  const oldestRecent = recent[0];
  return Math.max(0, oldestRecent + PROFILE_REQUEST_WINDOW_MS - now);
}

export function reserveProfileRequest(profileId: string, now = Date.now()): void {
  const recent = pruneProfileRequests(profileId, now);
  recent.push(now);
  recentProfileRequests.set(profileId, recent);
}

export function resetProfileRequestPacingForTests(): void {
  recentProfileRequests.clear();
}
