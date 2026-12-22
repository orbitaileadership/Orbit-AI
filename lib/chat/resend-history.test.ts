import { describe, expect, it } from "vitest";
import { historyUnavailableText, refusalText } from "./resend";

// Review round 1 (problem 1) and tester round 1 (bug 1): a history_unavailable refusal on a later round of a
// folder-tool reply (a Continue after `meta`) must not say the answer wasn't started or that nothing was charged.
describe("history_unavailable refusal text", () => {
  const coded = (code: string) => `coded:${code}`;
  it("before the question is saved (new send, Try again, Edit): nothing was started or charged", () => {
    const text = refusalText("history_unavailable", { accepted: false, conversationId: "c1" }, coded);
    expect(text).toBe(historyUnavailableText(false));
    expect(text).toContain("wasn't started and nothing was charged");
  });
  it("on a Continue round: the answer already started, part may be saved, earlier steps may use allowance", () => {
    const text = refusalText("history_unavailable", { accepted: true, conversationId: "c1" }, coded);
    expect(text).toBe(historyUnavailableText(true));
    expect(text).not.toMatch(/wasn't started|nothing was charged/);
    expect(text).toContain("Part of the answer may be saved");
    expect(text).not.toContain("Part of the answer is saved");
    expect(text).toContain("earlier steps may use allowance");
  });
});
