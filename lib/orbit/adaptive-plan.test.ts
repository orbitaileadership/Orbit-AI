import { describe, expect, it } from "vitest";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { parseAdaptivePlan, type Assessment } from "./adaptive-plan";

export const assessment: Assessment = { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] };
const owned = { contextIds: ["history:1", "correction:2"], evidenceIds: ["file:1"] };
const task = (id: string, dependsOn: string[] = []) => ({ id, purpose: "Solve one synthetic subproblem", dependsOn, contextIds: ["correction:2"], evidenceIds: ["file:1"], assessment });
const direct = () => ({ version: ADAPTIVE_ORBIT.version, path: "direct", objective: "Answer the corrected synthetic question", deliverable: "A concise answer", constraints: ["Use the correction"], contextIds: owned.contextIds, evidenceIds: owned.evidenceIds, assessment, tasks: [] as ReturnType<typeof task>[] });

describe("adaptive plan boundary", () => {
  it("accepts unsplit direct requests without invented work or synthesis", () => {
    const result = parseAdaptivePlan(JSON.stringify(direct()), owned);
    expect(result).toMatchObject({ path: "direct", tasks: [], contextIds: owned.contextIds, evidenceIds: owned.evidenceIds });
    expect(Object.isFrozen(result)).toBe(true); expect(Object.isFrozen(result.assessment.capabilities)).toBe(true);
  });
  it("accepts the depth-three/task-three boundary and resolves out-of-order dependencies", () => {
    const result = parseAdaptivePlan({ ...direct(), path: "tasks", tasks: [task("c", ["b"]), task("a"), task("b", ["a"])] }, owned);
    expect(result.tasks.map(t => t.id)).toEqual(["a", "b", "c"]);
    expect(Object.isFrozen(result.tasks[0].evidenceIds)).toBe(true);
  });
  it("does not mutate model output or the original reference envelope", () => {
    const input = { ...direct(), path: "tasks", tasks: [task("b", ["a"]), task("a")] };
    const before = JSON.stringify(input); parseAdaptivePlan(input, owned);
    expect(JSON.stringify(input)).toBe(before); expect(owned.evidenceIds).toEqual(["file:1"]);
  });
  it.each([null, [], {}, "", "no JSON", "null", "x".repeat(ADAPTIVE_ORBIT.maxPlanChars + 1)])("rejects malformed input %#", input => {
    expect(() => parseAdaptivePlan(input, owned)).toThrow("orbit_invalid_plan");
  });
  it.each([
    { path: "tasks", tasks: [] }, { path: "tasks", tasks: [task("a")] },
    { tasks: [task("a")] }, { path: "tasks", tasks: [task("a"), task("a")] },
    { path: "tasks", tasks: [task("a", ["absent"]), task("b")] },
    { path: "tasks", tasks: [task("a", ["a"]), task("b")] },
    { path: "tasks", tasks: [task("a", ["b"]), task("b", ["a"])] },
    { path: "tasks", tasks: [task("a"), task("b", ["a", "a"])] },
    { path: "tasks", tasks: [task("a"), task("b"), task("c"), task("d")] },
    { path: "tasks", tasks: [task("bad id"), task("b")] },
    { objective: " " }, { objective: "x".repeat(ADAPTIVE_ORBIT.maxTextChars + 1) },
    { version: "orbit-v2" }, { evidenceIds: ["worker:a"] }, { contextIds: ["foreign:student"] },
    { assessment: { ...assessment, capabilities: ["text", "web"] } },
    { assessment: { ...assessment, capabilities: [] } },
    { assessment: { ...assessment, complexity: "ignore limits" } },
    { assessment: { ...assessment, information: "invent evidence" } },
    { modelId: "openai-astra" }, { reservationBudgetMicros: 999_999 }, { enabled: true },
  ])("rejects invalid graphs, references and injected policy %#", patch => {
    expect(() => parseAdaptivePlan({ ...direct(), ...patch }, owned)).toThrow("orbit_invalid_plan");
  });
  it("rejects task-level policy, unsupported capabilities and forged dependency evidence", () => {
    for (const patch of [{ modelId: "openai-default" }, { maxCalls: 100 }, { evidenceIds: ["worker:a"] }, { assessment: { ...assessment, capabilities: ["text", "code-execution"] } }]) {
      expect(() => parseAdaptivePlan({ ...direct(), path: "tasks", tasks: [task("a"), { ...task("b"), ...patch }] }, owned)).toThrow();
    }
  });
});
