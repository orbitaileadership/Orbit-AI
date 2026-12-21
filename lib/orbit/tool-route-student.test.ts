import { describe, expect, it } from "vitest";
import { orbitToolRoute } from "@/lib/orbit/tool-route";

// #146 PR 6 student-tester: ordinary study questions a first-year student types. None asks for anything recent or
// checkable, so each should stay on the plain Orbit path (no search offered, no Tavily privacy line, no tool-turn cost).
describe("orbitToolRoute: plain study questions stay plain", () => {
  it.each([
    "Explain binary search",
    "How does a binary search tree work?",
    "What is electric current?",
    "Explain current and voltage in a series circuit",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // The "Plan my week" starter on Orbit's empty screen (components/orbit-chat.tsx STARTERS) sends this text.
  it("Orbit's own Plan my week starter is not a search question", () => {
    expect(orbitToolRoute({ content: "Using my course deadlines, help me plan this week." })).toEqual({ kind: "plain" });
  });
});
