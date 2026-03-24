import { beforeEach, describe, expect, it } from "vitest";
import {
  getProfileRequestThrottleDelayMs,
  reserveProfileRequest,
  resetProfileRequestPacingForTests,
} from "./request-pacing.js";

describe("request pacing", () => {
  beforeEach(() => {
    resetProfileRequestPacingForTests();
  });

  it("keeps the default 4 requests per 60 second window", () => {
    for (let i = 0; i < 4; i += 1) {
      reserveProfileRequest("openai:test", 0);
    }

    expect(getProfileRequestThrottleDelayMs("openai:test", 0)).toBe(60_000);
    expect(getProfileRequestThrottleDelayMs("openai:test", 60_000)).toBe(0);
  });

  it("uses auth.requestPacing overrides when configured", () => {
    const cfg = {
      auth: {
        requestPacing: {
          maxRequestsPerWindow: 10,
          windowSeconds: 30,
        },
      },
    } as const;

    for (let i = 0; i < 10; i += 1) {
      reserveProfileRequest("groq:test", 0, cfg);
    }

    expect(getProfileRequestThrottleDelayMs("groq:test", 0, cfg)).toBe(30_000);
    expect(getProfileRequestThrottleDelayMs("groq:test", 30_000, cfg)).toBe(0);
    expect(getProfileRequestThrottleDelayMs("groq:test", 0)).toBe(0);
  });
});
