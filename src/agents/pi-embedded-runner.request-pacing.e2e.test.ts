import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AssistantMessage } from "@mariozechner/pi-ai";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { OpenClawConfig } from "../config/config.js";
import { resetProfileRequestPacingForTests } from "./request-pacing.js";
import type { EmbeddedRunAttemptResult } from "./pi-embedded-runner/run/types.js";

const runEmbeddedAttemptMock = vi.fn<(params: unknown) => Promise<EmbeddedRunAttemptResult>>();

vi.mock("./pi-embedded-runner/run/attempt.js", () => ({
  runEmbeddedAttempt: (params: unknown) => runEmbeddedAttemptMock(params),
}));

vi.mock("./pi-embedded-runner/compact.js", () => ({
  compactEmbeddedPiSessionDirect: vi.fn(async () => {
    throw new Error("compact should not run in request pacing tests");
  }),
}));

vi.mock("./models-config.js", async (importOriginal) => {
  const mod = await importOriginal<typeof import("./models-config.js")>();
  return {
    ...mod,
    ensureOpenClawModelsJson: vi.fn(async () => ({ wrote: false })),
  };
});

let runEmbeddedPiAgent: typeof import("./pi-embedded-runner/run.js").runEmbeddedPiAgent;

beforeAll(async () => {
  ({ runEmbeddedPiAgent } = await import("./pi-embedded-runner/run.js"));
});

beforeEach(() => {
  vi.useRealTimers();
  runEmbeddedAttemptMock.mockReset();
  resetProfileRequestPacingForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

const baseUsage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

const buildAssistant = (): AssistantMessage => ({
  role: "assistant",
  content: [{ type: "text", text: "ok" }],
  api: "openai-responses",
  provider: "openai",
  model: "mock-1",
  usage: baseUsage,
  stopReason: "stop",
  timestamp: Date.now(),
});

const makeAttempt = (): EmbeddedRunAttemptResult => ({
  aborted: false,
  timedOut: false,
  timedOutDuringCompaction: false,
  promptError: null,
  sessionIdUsed: "session:test",
  systemPromptReport: undefined,
  messagesSnapshot: [],
  assistantTexts: ["ok"],
  toolMetas: [],
  lastAssistant: buildAssistant(),
  didSendViaMessagingTool: false,
  messagingToolSentTexts: [],
  messagingToolSentMediaUrls: [],
  messagingToolSentTargets: [],
  cloudCodeAssistFormatError: false,
});

const makeConfig = (): OpenClawConfig =>
  ({
    models: {
      providers: {
        openai: {
          api: "openai-responses",
          apiKey: "sk-test",
          baseUrl: "https://example.com",
          models: [
            {
              id: "mock-1",
              name: "Mock 1",
              reasoning: false,
              input: ["text"],
              cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
              contextWindow: 16_000,
              maxTokens: 2048,
            },
          ],
        },
      },
    },
  }) satisfies OpenClawConfig;

async function withAgentWorkspace<T>(
  run: (ctx: { agentDir: string; workspaceDir: string }) => Promise<T>,
) {
  const agentDir = await fs.mkdtemp(path.join(os.tmpdir(), "openclaw-agent-"));
  const workspaceDir = await fs.mkdtemp(path.join(os.tmpdir(), "openclaw-workspace-"));
  try {
    return await run({ agentDir, workspaceDir });
  } finally {
    await fs.rm(agentDir, { recursive: true, force: true });
    await fs.rm(workspaceDir, { recursive: true, force: true });
  }
}

async function writeAuthStore(agentDir: string) {
  const authPath = path.join(agentDir, "auth-profiles.json");
  await fs.writeFile(
    authPath,
    JSON.stringify({
      version: 1,
      profiles: {
        "openai:p1": { type: "api_key", provider: "openai", key: "sk-one" },
        "openai:p2": { type: "api_key", provider: "openai", key: "sk-two" },
      },
      usageStats: {
        "openai:p1": { lastUsed: 1 },
        "openai:p2": { lastUsed: 2 },
      },
    }),
  );
}

async function runOpenAiTurn(params: {
  agentDir: string;
  workspaceDir: string;
  sessionId: string;
  sessionKey: string;
  runId: string;
}) {
  return runEmbeddedPiAgent({
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    sessionFile: path.join(params.workspaceDir, `${params.sessionId}.jsonl`),
    workspaceDir: params.workspaceDir,
    agentDir: params.agentDir,
    config: makeConfig(),
    prompt: "hello",
    provider: "openai",
    model: "mock-1",
    authProfileIdSource: "auto",
    timeoutMs: 5_000,
    runId: params.runId,
  });
}

describe("runEmbeddedPiAgent request pacing", () => {
  it("waits once every profile has handled four requests inside a minute", async () => {
    await withAgentWorkspace(async ({ agentDir, workspaceDir }) => {
      await writeAuthStore(agentDir);
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-03-23T00:00:00Z"));

      runEmbeddedAttemptMock.mockImplementation(async () => makeAttempt());

      for (let index = 0; index < 8; index += 1) {
        await runOpenAiTurn({
          agentDir,
          workspaceDir,
          sessionId: `session-${index}`,
          sessionKey: `agent:test:${index}`,
          runId: `run:${index}`,
        });
        await vi.advanceTimersByTimeAsync(1);
      }

      expect(runEmbeddedAttemptMock).toHaveBeenCalledTimes(8);

      const ninthRun = runOpenAiTurn({
        agentDir,
        workspaceDir,
        sessionId: "session-9",
        sessionKey: "agent:test:9",
        runId: "run:9",
      });

      await vi.advanceTimersByTimeAsync(59_000);
      expect(runEmbeddedAttemptMock).toHaveBeenCalledTimes(8);

      await vi.advanceTimersByTimeAsync(1_000);
      await ninthRun;

      expect(runEmbeddedAttemptMock).toHaveBeenCalledTimes(9);
      const authProfileIds = runEmbeddedAttemptMock.mock.calls.map((call) => {
        const params = call[0] as { authProfileId?: string };
        return params.authProfileId;
      });
      expect(authProfileIds.slice(0, 8)).toEqual([
        "openai:p1",
        "openai:p2",
        "openai:p1",
        "openai:p2",
        "openai:p1",
        "openai:p2",
        "openai:p1",
        "openai:p2",
      ]);
    });
  });
});
