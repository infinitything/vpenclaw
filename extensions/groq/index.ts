import { definePluginEntry } from "openclaw/plugin-sdk/core";
import { createProviderApiKeyAuthMethod } from "openclaw/plugin-sdk/provider-auth";
import { buildSingleProviderApiKeyCatalog } from "openclaw/plugin-sdk/provider-catalog";
import { applyGroqConfig, GROQ_DEFAULT_MODEL_REF } from "./onboard.js";
import { buildGroqProvider } from "./provider-catalog.js";

const PROVIDER_ID = "groq";

export default definePluginEntry({
  id: PROVIDER_ID,
  name: "Groq Provider",
  description: "Bundled Groq provider plugin",
  register(api) {
    api.registerProvider({
      id: PROVIDER_ID,
      label: "Groq",
      docsPath: "/providers/models",
      envVars: ["GROQ_API_KEY"],
      auth: [
        createProviderApiKeyAuthMethod({
          providerId: PROVIDER_ID,
          methodId: "api-key",
          label: "Groq API key",
          hint: "API key",
          optionKey: "groqApiKey",
          flagName: "--groq-api-key",
          envVar: "GROQ_API_KEY",
          promptMessage: "Enter Groq API key",
          defaultModel: GROQ_DEFAULT_MODEL_REF,
          expectedProviders: ["groq"],
          applyConfig: (cfg) => applyGroqConfig(cfg),
          wizard: {
            choiceId: "groq-api-key",
            choiceLabel: "Groq API key",
            groupId: "groq",
            groupLabel: "Groq",
            groupHint: "API key",
          },
        }),
      ],
      catalog: {
        order: "simple",
        run: (ctx) =>
          buildSingleProviderApiKeyCatalog({
            ctx,
            providerId: PROVIDER_ID,
            buildProvider: buildGroqProvider,
          }),
      },
    });
  },
});
