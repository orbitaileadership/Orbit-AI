import { describe, expect, it } from "vitest";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { parseAdaptiveRun } from "./adaptive-contracts";

const answer = { id: "call:answer", taskId: null, stage: "answer", status: "complete", reason: "direct_request", provider: "openai", modelId: "openai-default", effort: "low", durationMs: 100 };
const secondTask = { ...answer, id: "call:task2", taskId: "task:2", stage: "task", reason: "dependency_ready" };
const run = (path: string, activities: unknown[]) => ({ version: ADAPTIVE_ORBIT.version, path, status: "complete", requestedReasoning: "auto", activities });

describe("student-visible adaptive completion truthfulness", () => {
  it.each(["failed", "partial", "cancelled"])("does not claim complete with an unrecovered %s work task", status => {
    const task = { ...answer, id: "call:task", taskId: "task:1", stage: "task", status, reason: "provider_failed" };
    expect(() => parseAdaptiveRun(run("tasks", [task, secondTask, answer]))).toThrow();
  });

  it("does not describe a work-task run as a direct answer", () => {
    const task = { ...answer, id: "call:task", taskId: "task:1", stage: "task", reason: "dependency_ready" };
    expect(() => parseAdaptiveRun(run("direct", [task, answer]))).toThrow();
  });

  it("does not describe a synthesis run as a direct answer", () => {
    expect(() => parseAdaptiveRun(run("direct", [{ ...answer, stage: "synthesis", reason: "integration_needed" }]))).toThrow();
  });

  it("does not claim complete when a required work task was skipped", () => {
    const skipped = { ...answer, id: "call:task1", taskId: "task:1", stage: "task", status: "skipped", reason: "dependency_failed", modelId: null, provider: null, effort: null };
    expect(() => parseAdaptiveRun(run("tasks", [skipped, secondTask, { ...answer, stage: "synthesis", reason: "integration_needed" }]))).toThrow();
  });

  it("retains truthful failure history when the same task was successfully escalated", () => {
    const failed = { ...answer, id: "call:task", taskId: "task:1", stage: "task", status: "failed", reason: "provider_failed" };
    const recovered = { ...answer, id: "call:escalation", taskId: "task:1", stage: "escalation", reason: "deficient_task" };
    expect(parseAdaptiveRun(run("tasks", [failed, secondTask, recovered, answer])).status).toBe("complete");
  });

  it("does not treat a different task's escalation as recovery", () => {
    const failed = { ...answer, id: "call:task", taskId: "task:1", stage: "task", status: "failed", reason: "provider_failed" };
    const unrelated = { ...answer, id: "call:escalation", taskId: "task:2", stage: "escalation", reason: "deficient_task" };
    expect(() => parseAdaptiveRun(run("tasks", [failed, secondTask, unrelated, answer]))).toThrow();
  });
});
