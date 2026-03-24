import type { ModelProviderConfig } from "openclaw/plugin-sdk/provider-models";

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const GROQ_DEFAULT_MODEL_ID = "llama-3.3-70b-versatile";
const GROQ_DEFAULT_CONTEXT_WINDOW = 131072;
const GROQ_DEFAULT_COST = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
};

export function buildGroqProvider(): ModelProviderConfig {
  return {
    baseUrl: GROQ_BASE_URL,
    api: "openai-completions",
    models: [
      {
        id: "llama-3.1-8b-instant",
        name: "Llama 3.1 8B Instant",
        reasoning: false,
        input: ["text"],
        cost: GROQ_DEFAULT_COST,
        contextWindow: GROQ_DEFAULT_CONTEXT_WINDOW,
        maxTokens: GROQ_DEFAULT_CONTEXT_WINDOW,
      },
      {
        id: GROQ_DEFAULT_MODEL_ID,
        name: "Llama 3.3 70B Versatile",
        reasoning: false,
        input: ["text"],
        cost: GROQ_DEFAULT_COST,
        contextWindow: GROQ_DEFAULT_CONTEXT_WINDOW,
        maxTokens: 32768,
      },
      {
        id: "openai/gpt-oss-20b",
        name: "GPT OSS 20B",
        reasoning: true,
        input: ["text"],
        cost: GROQ_DEFAULT_COST,
        contextWindow: GROQ_DEFAULT_CONTEXT_WINDOW,
        maxTokens: 65536,
      },
      {
        id: "openai/gpt-oss-120b",
        name: "GPT OSS 120B",
        reasoning: true,
        input: ["text"],
        cost: GROQ_DEFAULT_COST,
        contextWindow: GROQ_DEFAULT_CONTEXT_WINDOW,
        maxTokens: 65536,
      },
    ],
  };
}
