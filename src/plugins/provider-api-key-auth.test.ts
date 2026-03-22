import { describe, expect, it, vi } from "vitest";
import { createNonExitingRuntime } from "../runtime.js";
import type {
  WizardConfirmParams,
  WizardMultiSelectParams,
  WizardProgress,
  WizardPrompter,
  WizardSelectParams,
  WizardTextParams,
} from "../wizard/prompts.js";
import { createProviderApiKeyAuthMethod } from "./provider-api-key-auth.js";

function createProgress(): WizardProgress {
  return {
    update() {},
    stop() {},
  };
}

function createPrompter(params?: {
  confirm?: (input: WizardConfirmParams) => Promise<boolean>;
  text?: (input: WizardTextParams) => Promise<string>;
  select?: <T>(input: WizardSelectParams<T>) => Promise<T>;
  multiselect?: <T>(input: WizardMultiSelectParams<T>) => Promise<T[]>;
}) {
  const confirm =
    params?.confirm ??
    (async () => {
      return false;
    });
  const text =
    params?.text ??
    (async () => {
      return "";
    });
  const select =
    params?.select ??
    (async <T>(input: WizardSelectParams<T>) => {
      const option = input.options[0];
      if (!option) {
        throw new Error("missing select option");
      }
      return option.value;
    });
  const multiselect =
    params?.multiselect ??
    (async <T>(_input: WizardMultiSelectParams<T>) => {
      return [];
    });

  const prompter: WizardPrompter = {
    intro: async () => {},
    outro: async () => {},
    note: async () => {},
    confirm,
    text,
    select,
    multiselect,
    progress: () => createProgress(),
  };
  return { prompter, confirm, text, select, multiselect };
}

describe("createProviderApiKeyAuthMethod", () => {
  it("collects additional backup API keys during interactive auth", async () => {
    const method = createProviderApiKeyAuthMethod({
      providerId: "google",
      methodId: "api-key",
      label: "Google Gemini API key",
      optionKey: "geminiApiKey",
      flagName: "--gemini-api-key",
      envVar: "GEMINI_API_KEY",
      promptMessage: "Enter Gemini API key",
    });
    const text = vi
      .fn<(params: WizardTextParams) => Promise<string>>()
      .mockResolvedValueOnce("gk-backup");
    const confirm = vi
      .fn<(params: WizardConfirmParams) => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const { prompter } = createPrompter({ text, confirm });

    const result = await method.run({
      config: {},
      opts: {
        token: "gk-primary",
        tokenProvider: "google",
      },
      prompter,
      runtime: createNonExitingRuntime(),
      allowSecretRefPrompt: false,
      isRemote: false,
      openUrl: async () => {},
      oauth: {
        createVpsAwareHandlers: vi.fn(),
      },
    });

    expect(result).toEqual({
      profiles: [
        {
          profileId: "google:default",
          credential: {
            type: "api_key",
            provider: "google",
            key: "gk-primary",
          },
        },
        {
          profileId: "google:backup",
          credential: {
            type: "api_key",
            provider: "google",
            key: "gk-backup",
          },
        },
      ],
    });
    expect(confirm).toHaveBeenNthCalledWith(1, {
      message: "Add another API key for google?",
      initialValue: false,
    });
  });

  it("creates matching backup profiles for shared multi-provider API key auth", async () => {
    const method = createProviderApiKeyAuthMethod({
      providerId: "opencode",
      methodId: "api-key",
      label: "OpenCode Zen catalog",
      optionKey: "opencodeZenApiKey",
      flagName: "--opencode-zen-api-key",
      envVar: "OPENCODE_API_KEY",
      promptMessage: "Enter OpenCode API key",
      profileIds: ["opencode:default", "opencode-go:default"],
    });
    const confirm = vi
      .fn<(params: WizardConfirmParams) => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const text = vi
      .fn<(params: WizardTextParams) => Promise<string>>()
      .mockResolvedValueOnce("backup-opencode-key");
    const { prompter } = createPrompter({ confirm, text });

    const result = await method.run({
      config: {},
      opts: {
        token: "primary-opencode-key",
        tokenProvider: "opencode",
      },
      prompter,
      runtime: createNonExitingRuntime(),
      allowSecretRefPrompt: false,
      isRemote: false,
      openUrl: async () => {},
      oauth: {
        createVpsAwareHandlers: vi.fn(),
      },
    });

    expect(result).toEqual({
      profiles: [
        {
          profileId: "opencode:default",
          credential: {
            type: "api_key",
            provider: "opencode",
            key: "primary-opencode-key",
          },
        },
        {
          profileId: "opencode-go:default",
          credential: {
            type: "api_key",
            provider: "opencode-go",
            key: "primary-opencode-key",
          },
        },
        {
          profileId: "opencode:backup",
          credential: {
            type: "api_key",
            provider: "opencode",
            key: "backup-opencode-key",
          },
        },
        {
          profileId: "opencode-go:backup",
          credential: {
            type: "api_key",
            provider: "opencode-go",
            key: "backup-opencode-key",
          },
        },
      ],
    });
  });
});
