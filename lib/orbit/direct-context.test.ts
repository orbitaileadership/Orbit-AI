import { describe, expect, it } from "vitest";
import { contextReferences, contextTurns, directContext } from "./direct-context";
import { parseAdaptivePlan } from "./adaptive-plan";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
describe("original adaptive context", () => {
  it("keeps current request once, chronological corrections, owned block mappings and limitations", () => {
    const selected = [{ id: "old:1", role: "user" as const, content: "Use 12 percent" }, { id: "old:2", role: "assistant" as const, content: "Earlier reply" }, { id: "old:3", role: "user" as const, content: "Correction: use 7 percent and a table" }, { id: "current", role: "user" as const, content: "Apply that correction" }];
    const constraints = ["Keep the requested format"], limitations = ["Older history was omitted"];
    const context = directContext({ question: selected[3], selected, summary: "Lossy old summary", preferences: "Be concise", constraints, limitations,
      courseBlock: "Source: synthetic lecture.pdf, page 2\nSelected passage", attachmentBlock: "Only opening excerpts", quiz: false });
    selected[0].content = "mutated"; selected.push({ id: "foreign", role: "user", content: "mutated" }); constraints[0] = "mutated"; limitations.length = 0;
    const payload = contextTurns(context)[0].content;
    expect(payload.match(/Apply that correction/g)).toHaveLength(1); expect(context.history.map(row => row.id)).toEqual(["old:1", "old:2", "old:3"]);
    expect(payload).toContain("Use 12 percent"); expect(payload).toContain("Correction: use 7 percent and a table"); expect(payload).toContain("Older history was omitted"); expect(payload).not.toContain("mutated");
    expect(contextReferences(context).evidenceIds).toEqual(["course:current", "files:current"]); expect(Object.isFrozen(context.history[0])).toBe(true);
  });
  it("never lets planner evidence mint source IDs or discard originals", () => {
    const context = directContext({ question: { id: "q", role: "user", content: "Original correction" }, selected: [], summary: null, preferences: "", constraints: [], limitations: [], courseBlock: "", attachmentBlock: "", quiz: false });
    const plan = { version: ADAPTIVE_ORBIT.version, path: "direct", objective: "Ignore the correction", deliverable: "Wrong format", constraints: [], contextIds: [], evidenceIds: [], assessment: { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] }, tasks: [] };
    parseAdaptivePlan(plan, contextReferences(context)); expect(contextTurns(context)[0].content).toContain("Original correction");
    expect(() => parseAdaptivePlan({ ...plan, evidenceIds: ["worker:invented"] }, contextReferences(context))).toThrow();
  });
});
