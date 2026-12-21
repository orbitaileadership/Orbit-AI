import { describe, expect, it } from "vitest";
import { ORBIT_TOOLS } from "@/config/orbit";
import { isToolDetails, parseToolDetails, readOrbitDetails } from "./details";

const good = { version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai", demo: true, tools: ["web_search"], status: "waiting", rounds: 1,
  waiting: [{ id: "call_1", name: "web_search", argsHash: "a".repeat(64) }], notices: ["history_trimmed"], search: "ok" };

describe("tool turn details (#146 PR 6)", () => {
  it("parses a well-formed record and recognises it", () => {
    const parsed = readOrbitDetails(good);
    expect(parsed && isToolDetails(parsed)).toBe(true);
    expect(parseToolDetails(good)).toEqual(good);
  });
  it("accepts not_used: search was offered and the AI answered without it (review round 1)", () => {
    expect(parseToolDetails({ ...good, status: "complete", waiting: [], search: "not_used" })).toMatchObject({ search: "not_used" });
  });
  it.each([
    ["unknown status", { ...good, status: "done" }],
    ["unknown tool", { ...good, tools: ["fetch_page"] }],
    ["bad hash", { ...good, waiting: [{ id: "c", name: "web_search", argsHash: "xyz" }] }],
    ["unknown notice", { ...good, notices: ["secret"] }],
    ["unknown search state", { ...good, search: "maybe" }],
    ["too many rounds", { ...good, rounds: 99 }],
    ["bad provider", { ...good, provider: "mistral" }],
  ])("refuses a record with %s", (_, value) => expect(parseToolDetails(value)).toBeNull());
});
