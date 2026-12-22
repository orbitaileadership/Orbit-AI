// #146 PR 8a (second-model review, finding 2): a later Orbit round whose tools are withheld still sends the tool
// definitions, because its history holds tool calls and results, with tool choice "none" so the AI can't call one.
// Mocked fetch only: no live API calls.
import { afterEach, describe, expect, it, vi } from "vitest";
import { anthropic } from "./anthropic";
import { google } from "./google";
import { openai } from "./openai";
import { xai } from "./xai";
import type { StreamArgs } from "./types";
import { CODE_TOOLS } from "../code/tools";
import type { ModelOption } from "../../config/models";

const model = { apiModel: "test-model", label: "Test", inputPrice: 1, outputPrice: 2 } as ModelOption;
const call = { id: "c1", name: "run_python", args: { code: "print(2 + 2)" } };
const args = (extra: Partial<StreamArgs>): StreamArgs => ({
  model, system: "sys", maxOutput: 100, apiKey: "k", signal: new AbortController().signal,
  history: [
    { role: "user", content: "Calculate 2 + 2" },
    { role: "assistant", content: "Let me run it.", toolCalls: [call] },
    { role: "user", content: "", toolResults: [{ id: "c1", name: "run_python", output: "4" }] },
  ],
  ...extra,
});

/** The JSON body the adapter sends (the mocked response is an empty stream). */
async function body(adapter: typeof openai, extra: Partial<StreamArgs>) {
  const fetchMock = vi.fn(async () => new Response(new ReadableStream({ start(c) { c.close(); } }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  try { for await (const ev of adapter.stream(args(extra))) void ev; } catch { /* an empty stream may end as an error; only the request matters */ }
  return JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
}

afterEach(() => vi.unstubAllGlobals());

describe("withheld tools keep their definitions, with tool choice none", () => {
  it("Grok (xAI): tools and tool_choice none", async () => {
    const sent = await body(xai, { tools: CODE_TOOLS, toolChoice: "none" });
    expect(sent.tools.map((t: { function: { name: string } }) => t.function.name)).toEqual(["run_python"]);
    expect(sent.tool_choice).toBe("none");
  });
  it("Claude Sonnet 5.5 (Anthropic): tools and tool_choice {type: none}", async () => {
    const sent = await body(anthropic, { tools: CODE_TOOLS, toolChoice: "none" });
    expect(sent.tools.map((t: { name: string }) => t.name)).toEqual(["run_python"]);
    expect(sent.tool_choice).toEqual({ type: "none" });
    expect(sent.messages[1].content).toContainEqual(expect.objectContaining({ type: "tool_use", id: "c1" }));
  });
  it("GPT-6.1 Sol (OpenAI): tools and tool_choice none", async () => {
    const sent = await body(openai, { tools: CODE_TOOLS, toolChoice: "none" });
    expect(sent.tools.map((t: { name: string }) => t.name)).toEqual(["run_python"]);
    expect(sent.tool_choice).toBe("none");
  });
  it("Gemini: function calling mode NONE", async () => {
    const sent = await body(google, { tools: CODE_TOOLS, toolChoice: "none" });
    expect(sent.tools[0].functionDeclarations[0].name).toBe("run_python");
    expect(sent.toolConfig).toEqual({ functionCallingConfig: { mode: "NONE" } });
  });
  it.each([["xai", xai], ["anthropic", anthropic], ["openai", openai], ["google", google]] as const)(
    "%s: without a tool choice (the four chats, and offered tools) nothing changes", async (_, adapter) => {
      const sent = await body(adapter, { tools: CODE_TOOLS });
      expect(sent.tool_choice).toBeUndefined();
      expect(sent.toolConfig).toBeUndefined();
    });
});
