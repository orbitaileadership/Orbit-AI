import { describe, expect, it } from "vitest";
import { getModel, type ModelOption } from "@/config/models";
import { chooseToolModel, orbitToolRoute } from "./tool-route";

describe("orbitToolRoute (#146 PR 6)", () => {
  it.each([
    "What happened in the news this week?",
    "Look it up: the latest synthetic library hours",
    "Can you search for sources on photosynthesis?",
    "Summarize https://example.com/synthetic-article",
    "What is the current exchange rate?",
    "Who won the election in 2024?",
    "Find me sources about synthetic biology",
  ])("searches for %j", content => expect(orbitToolRoute({ content })).toEqual({ kind: "search", forced: false }));

  it.each([
    "Explain the chain rule with an example",
    "Help me outline an essay on Hamlet",
    "Check the argument in my paragraph",
    "What does `const today = new Date()` do?",
    "Solve 3x + 4 = 19",
  ])("answers %j without searching", content => expect(orbitToolRoute({ content })).toEqual({ kind: "plain" }));

  it("Search the web forces a search; only a literal true counts", () => {
    expect(orbitToolRoute({ content: "Explain the chain rule", web: true })).toEqual({ kind: "search", forced: true });
    expect(orbitToolRoute({ content: "Explain the chain rule", web: "true" as unknown as boolean })).toEqual({ kind: "plain" });
  });
});

describe("chooseToolModel", () => {
  const ids = (m: ModelOption | null) => m?.id ?? null;
  it("prefers Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol", async () => {
    expect(ids(await chooseToolModel(() => true))).toBe("xai-default");
    expect(ids(await chooseToolModel(m => m.provider !== "xai"))).toBe("anthropic-default");
    expect(ids(await chooseToolModel(m => m.provider === "openai"))).toBe("openai-default");
  });
  it("returns null when none of them is available, so nothing is sent or charged", async () => {
    expect(await chooseToolModel(() => false)).toBeNull();
    expect(await chooseToolModel(async () => false)).toBeNull();
  });
  it("only picks a model that supports the student's thinking level", async () => {
    const chosen = await chooseToolModel(() => true, "high");
    if (chosen) expect(getModel(chosen.id)?.enabled).toBe(true);
    const { supportsThinkingLevel } = await import("@/config/thinking");
    if (chosen) expect(supportsThinkingLevel(chosen.apiModel)).toBe(true);
  });
});
