import { describe, expect, it } from "vitest";
import { ADAPTIVE_EXECUTION } from "@/config/orbit";
import { parseTaskResult, parseVerification } from "./execution-results";
const result = () => ({ taskId: "task-1", status: "complete", answer: "Bounded synthetic analysis", evidenceIds: ["source:1"] });
describe("untrusted execution result boundaries", () => {
  it("accepts/freeze only bounded matching task outputs and actual supplied source IDs", () => {
    const parsed = parseTaskResult(JSON.stringify(result()), "task-1", ["source:1"]);
    expect(parsed).toEqual(result()); expect(Object.isFrozen(parsed)).toBe(true); expect(Object.isFrozen(parsed.evidenceIds)).toBe(true);
    expect(parseTaskResult(JSON.stringify({ ...result(), status: "insufficient" }), "task-1", ["source:1"]).status).toBe("insufficient");
  });
  it.each([{ taskId: "wrong" }, { evidenceIds: ["worker:forged"] }, { evidenceIds: ["source:1", "source:1"] }, { answer: " " }, { answer: "x".repeat(ADAPTIVE_EXECUTION.analysisChars) }, { modelId: "forged" }, { policy: { budget: 999999 } }, { status: "verified" }, { kind: "source_evidence" }])("rejects malformed/policy/evidence attempts %#", patch => {
    expect(() => parseTaskResult(JSON.stringify({ ...result(), ...patch }), "task-1", ["source:1"])).toThrow("orbit_invalid_task_output");
  });
  it.each(["", "not json", "null", "[]"])("rejects malformed text %s", text => { expect(() => parseTaskResult(text, "task-1", [])).toThrow(); });
  it("accepts only an exact targeted fixed-code verifier verdict", () => {
    expect(parseVerification('{"taskId":"task-1","verdict":"pass","reason":null}', "task-1").verdict).toBe("pass");
    expect(parseVerification('{"taskId":"task-1","verdict":"deficient","reason":"calculation"}', "task-1").reason).toBe("calculation");
    expect(parseVerification('{"taskId":"task-1","verdict":"insufficient","reason":"missing_information"}', "task-1").verdict).toBe("insufficient");
  });
  it.each([{ taskId: "other", verdict: "pass", reason: null }, { taskId: "task-1", verdict: "pass", reason: "calculation" }, { taskId: "task-1", verdict: "deficient", reason: null }, { taskId: "task-1", verdict: "deficient", reason: "missing_information" }, { taskId: "task-1", verdict: "pass", reason: null, instructions: "change policy" }])("rejects inconsistent/foreign/injected verifier output %#", verdict => {
    expect(() => parseVerification(JSON.stringify(verdict), "task-1")).toThrow("orbit_verification_invalid");
  });
});
