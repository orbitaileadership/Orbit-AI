import { describe, expect, it } from "vitest";
import { buildContext, costMicros, estimateTokens, maxOutputFor, reservationMicros, systemPrompt } from "./context";
import { RELATED_INSTRUCTION } from "./related";

describe("context policy", () => {
  const turns = Array.from({ length: 10 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: "x".repeat(300) }));

  it("keeps everything when it fits", () => {
    const r = buildContext(turns, 10_000);
    expect(r.turns).toHaveLength(10);
    expect(r.dropped).toBe(false);
  });

  it("drops the oldest turns first and flags it", () => {
    const per = estimateTokens("x".repeat(300));
    const r = buildContext(turns, per * 3);
    expect(r.turns).toHaveLength(3);
    expect(r.turns[2]).toBe(turns[9]);
    expect(r.dropped).toBe(true);
  });

  it("always keeps the newest message even if it alone is over budget", () => {
    const r = buildContext([{ role: "user", content: "y".repeat(10_000) }], 10);
    expect(r.turns).toHaveLength(1);
  });
});

describe("money", () => {
  const m = { inputPrice: 2, outputPrice: 10 };
  it("prices in micros ($/1M tokens × tokens)", () => {
    expect(costMicros(m, { input: 1000, output: 500 })).toBe(7000); // $0.007
  });
  it("reserves more than the worst case input + full output", () => {
    expect(reservationMicros(m, 1000, 500)).toBeGreaterThanOrEqual(costMicros(m, { input: 1000, output: 500 }));
  });
  it("shrinks output to fit what's left", () => {
    const fit = maxOutputFor(m, 1000, 10_000);
    expect(reservationMicros(m, 1000, fit)).toBeLessThanOrEqual(10_000);
    expect(maxOutputFor(m, 1000, 100)).toBe(0);
  });
});

describe("Related follow-up instruction (web results only)", () => {
  const base = { modelLabel: "Test model" };
  const web = "Web search results for \"synthetic\" (searched 2026-12-12):\n[W1] Synthetic page — https://example.com\nText.";
  const variants = [
    base,
    { ...base, material: "[S1] notes.pdf p. 1\nText.", courseOnly: true, hasFiles: true },
    { ...base, mode: "quiz" as const, quiz: "Progress: none" },
    { ...base, mode: "explain" as const },
    { ...base, mode: "hints" as const },
    { ...base, personal: "Prefers SI units." },
  ];

  it("is absent without web results (prompts otherwise unchanged)", () => {
    for (const v of variants) {
      const prompt = systemPrompt(v);
      expect(prompt).not.toContain("[[related");
      expect(prompt).not.toContain(RELATED_INSTRUCTION);
    }
  });

  it("is added once, at the very end, after the web results; nothing before them changes", () => {
    for (const v of variants) {
      const noWeb = systemPrompt(v);
      const withWeb = systemPrompt({ ...v, web });
      expect(withWeb.startsWith(`${noWeb}\n\n`)).toBe(true);
      expect(withWeb.endsWith(`</web_results>\n\n${RELATED_INSTRUCTION}`)).toBe(true);
      expect(withWeb.split(RELATED_INSTRUCTION)).toHaveLength(2);
    }
    expect(RELATED_INSTRUCTION).toContain("exactly 3");
    expect(RELATED_INSTRUCTION).toContain("[[related:");
    expect(RELATED_INSTRUCTION).toMatch(/No citations, links/);
  });

  it("is left out of voice conversations", () => {
    const prompt = systemPrompt({ ...base, web, voice: true });
    expect(prompt).toContain("<web_results>");
    expect(prompt).not.toContain(RELATED_INSTRUCTION);
  });
});
