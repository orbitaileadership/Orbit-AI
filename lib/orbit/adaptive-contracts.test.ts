import { describe, expect, it } from "vitest";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { parseAdaptiveActivity, parseAdaptiveRun } from "./adaptive-contracts";
import { decide, type Ballot } from "./voting";

const activity = () => ({ id: "call:1", taskId: null, stage: "answer", status: "complete", reason: "direct_request", provider: "openai", modelId: "openai-default", effort: "low", durationMs: 100 });
const run = () => ({ version: ADAPTIVE_ORBIT.version, path: "direct", status: "complete", requestedReasoning: "auto", activities: [activity()] });
describe("versioned public adaptive activity", () => {
  it("retains actual model, effort, status, duration and fixed reason codes", () => {
    const result = parseAdaptiveRun(run()); expect(result).toEqual(run());
    expect(Object.isFrozen(result.activities[0])).toBe(true); expect(Object.isFrozen(result.activities)).toBe(true);
  });
  it("represents predispatch failures without inventing model participation", () => {
    expect(parseAdaptiveActivity({ ...activity(), modelId: null, provider: null, effort: null, status: "failed", reason: "unavailable" })).toMatchObject({ modelId: null, reason: "unavailable" });
  });
  it.each([
    { prompt: "private question" }, { reasoning: "private thought" }, { purpose: "student copied text" },
    { durationMs: -1 }, { durationMs: Infinity }, { durationMs: ADAPTIVE_ORBIT.deadlineMs + 1 },
    { reason: "arbitrary model instruction" }, { provider: "google" }, { modelId: "nonexistent" },
    { effort: "max" }, { modelId: "openai-luna", effort: "high" },
    { modelId: null, provider: null, effort: null }, { status: "pending" },
  ])("rejects private/free text fields and false attribution %#", patch => {
    expect(() => parseAdaptiveActivity({ ...activity(), ...patch })).toThrow();
  });
  it("rejects unknown versions, oversized/duplicate activities and incomplete final answers", () => {
    for (const patch of [{ version: "orbit-v2" }, { activities: [] }, { activities: [activity(), activity()] },
      { activities: Array.from({ length: ADAPTIVE_ORBIT.maxActivityEvents + 1 }, (_, i) => ({ ...activity(), id: `call:${i}` })) },
      { activities: [{ ...activity(), status: "partial" }] }]) expect(() => parseAdaptiveRun({ ...run(), ...patch })).toThrow();
  });
  it("keeps historical ballot decisions independent of adaptive contracts", () => {
    const ballots: Ballot[] = [
      { voter: "openai", nominee: "anthropic", collaborate: false, specialist: null },
      { voter: "anthropic", nominee: "openai", collaborate: false, specialist: null },
      { voter: "google", nominee: "anthropic", collaborate: false, specialist: null },
      { voter: "xai", nominee: "anthropic", collaborate: false, specialist: null },
    ];
    const legacy = decide(ballots, "synthetic");
    expect(legacy).toMatchObject({ version: "orbit-v2", lead: "anthropic", ballots });
    expect(() => parseAdaptiveRun(legacy)).toThrow();
  });
});
