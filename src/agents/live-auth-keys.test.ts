import { afterEach, describe, expect, it } from "vitest";
import { collectProviderApiKeys } from "./live-auth-keys.js";

const ORIGINAL_ENV = {
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  GROQ_API_KEYS: process.env.GROQ_API_KEYS,
  GROQ_API_KEY_1: process.env.GROQ_API_KEY_1,
  GROQ_API_KEY_2: process.env.GROQ_API_KEY_2,
};

describe("collectProviderApiKeys", () => {
  afterEach(() => {
    process.env.GROQ_API_KEY = ORIGINAL_ENV.GROQ_API_KEY;
    process.env.GROQ_API_KEYS = ORIGINAL_ENV.GROQ_API_KEYS;
    process.env.GROQ_API_KEY_1 = ORIGINAL_ENV.GROQ_API_KEY_1;
    process.env.GROQ_API_KEY_2 = ORIGINAL_ENV.GROQ_API_KEY_2;
  });

  it("collects Groq API keys from list, primary, and numbered env vars", () => {
    process.env.GROQ_API_KEYS = "gk-list-1 gk-list-2";
    process.env.GROQ_API_KEY = "gk-primary";
    process.env.GROQ_API_KEY_1 = "gk-extra-1";
    process.env.GROQ_API_KEY_2 = "gk-extra-2";

    expect(collectProviderApiKeys("groq")).toEqual([
      "gk-list-1",
      "gk-list-2",
      "gk-primary",
      "gk-extra-1",
      "gk-extra-2",
    ]);
  });
});
