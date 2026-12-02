import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADAPTIVE_MODEL_POLICY } from "@/config/orbit";
import { AdaptiveTurnAdmission } from "./admission";
import { directContext } from "./direct-context";
import { WORKER_SYSTEM, VERIFIER_SYSTEM, ESCALATION_SYSTEM } from "./execution-context";
import { executeTaskPlan, type TaskUpdate } from "./executor";
import type { AdaptivePlan, AdaptiveTask, Assessment } from "./adaptive-plan";
import type { AdaptiveCallLifecycle } from "./call";
import { ProviderError } from "@/lib/providers/types";
type TestPayload = { task: { id: string }; context: { sources: { id: string }[] } };
const s = vi.hoisted(() => ({ stream: vi.fn(), reserve: vi.fn(), settle: vi.fn(), gate: vi.fn(), output: null as null | ((args: Record<string, unknown>, payload: TestPayload) => unknown) }));
vi.mock("@/lib/billing/budget", () => ({ reserve: s.reserve, settle: s.settle, adaptiveDispatchGate: s.gate, isProviderDisabled: vi.fn() }));
vi.mock("@/lib/providers", () => ({ apiKeyFor: () => "synthetic-key", ADAPTERS: Object.fromEntries(["openai", "anthropic", "google", "xai"].map(provider => [provider, { stream: s.stream }])) }));
const assessment: Assessment = { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] };
const task = (id: string, dependsOn: string[] = [], patch: Partial<AdaptiveTask> = {}): AdaptiveTask => ({ id, purpose: `Unique subproblem ${id}`, dependsOn, contextIds: [], evidenceIds: [], assessment, ...patch });
function setup(tasks = [task("a"), task("b")]) {
  const context = directContext({ question: { id: "question", role: "user", content: "Integrate both synthetic subproblems" }, selected: [{ id: "correction", role: "user", content: "Correction: 7 percent, table" }], summary: null, preferences: "Concise", constraints: ["Preserve format"], courseBlock: "Source: synthetic.pdf, page 3", attachmentBlock: "", limitations: ["Only selected excerpts"], quiz: false });
  const plan: AdaptivePlan = { version: "orbit-adaptive-v1", path: "tasks", objective: "Original goal", deliverable: "Coherent answer", constraints: [], contextIds: [], evidenceIds: [], assessment, tasks };
  const admission = new AdaptiveTurnAdmission({ userId: "u", conversationId: "chat", userMessageId: "question", turnId: "turn" }, ADAPTIVE_MODEL_POLICY.map(policy => policy.modelId));
  const controller = new AbortController(), lifecycle: AdaptiveCallLifecycle[] = [], updates: TaskUpdate[] = [];
  const options = { plan, context, availability: { modelIds: ADAPTIVE_MODEL_POLICY.map(policy => policy.modelId), disabledProviders: [] }, reasoning: "auto" as const, admission, signal: controller.signal,
    lifecycle: (event: AdaptiveCallLifecycle) => { lifecycle.push(event); }, update: (event: TaskUpdate) => { updates.push(event); }, stage: vi.fn() };
  return { options, admission, controller, lifecycle, updates };
}
beforeEach(() => {
  vi.clearAllMocks(); s.output = null; s.reserve.mockReset().mockResolvedValue({ ok: true }); s.settle.mockReset().mockResolvedValue(undefined); s.gate.mockReset().mockResolvedValue("ok");
  s.stream.mockReset().mockImplementation(async function* (args) {
    const payload = JSON.parse(args.history[0].content), id = payload.task.id;
    const result = s.output ? s.output(args, payload) : args.system === VERIFIER_SYSTEM ? { taskId: id, verdict: "pass", reason: null } : { taskId: id, status: "complete", answer: `Bounded analysis ${id}`, evidenceIds: payload.context.sources.map((source: { id: string }) => source.id) };
    yield { delta: typeof result === "string" ? result : JSON.stringify(result) }; yield { usage: { input: 100, output: 30, reasoning: 0, cached: 0 } }; yield { finish: "stop" };
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
describe("bounded task execution", () => {
  it("runs independent simple tasks once without model verification, returns one useful synthesis payload", async () => {
    const t = setup(), final = await executeTaskPlan(t.options);
    expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_task", "orbit_task"]);
    expect(t.admission.snapshot()).toMatchObject({ admittedCalls: 2, dispatchedCalls: 2, activeCalls: 0 });
    const payload = JSON.parse(final.history[0].content); expect(payload.taskAnalyses).toHaveLength(2); expect(payload.taskAnalyses.every((item: { kind: string }) => item.kind === "untrusted_analysis")).toBe(true);
    expect(payload.context.history[0].content).toContain("7 percent"); expect(final.system).toContain("not whole-run verification");
    expect(t.lifecycle.every(event => /^task-[1-3]$/.test(event.taskId!))).toBe(true); expect(t.updates.filter(event => event.status === "complete")).toHaveLength(2);
  });
  it("resolves an out-of-order depth-three chain only after accepted dependencies", async () => {
    const t = setup([task("c", ["b"]), task("a"), task("b", ["a"])]); await executeTaskPlan(t.options);
    const payloads = s.stream.mock.calls.map(([args]) => JSON.parse(args.history[0].content));
    expect(payloads.map(payload => payload.task.id)).toEqual(["task-1", "task-2", "task-3"]);
    expect(payloads[1].dependencies[0]).toMatchObject({ kind: "untrusted_analysis", taskId: "task-1" }); expect(payloads[2].dependencies[0].taskId).toBe("task-2");
  });
  it("checks only one useful high-risk task before its dependents unlock", async () => {
    const t = setup([task("a", [], { assessment: { ...assessment, complexity: "complex", domain: "math" } }), task("b", ["a"])]);
    await executeTaskPlan(t.options); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_task", "orbit_verify", "orbit_task"]);
    expect(t.updates).toContainEqual(expect.objectContaining({ taskId: "task-1", stage: "verification", status: "complete" }));
  });
  it("selectively recovers one structurally deficient task using a different capable model", async () => {
    const t = setup(); s.output = (args, payload) => args.system === WORKER_SYSTEM && payload.task.id === "task-1" ? "bad JSON" : { taskId: payload.task.id, status: "complete", answer: "Recovered bounded analysis", evidenceIds: [] };
    await executeTaskPlan(t.options); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_task", "orbit_task", "orbit_escalate"]);
    expect(s.stream.mock.calls[0][0].model.id).not.toBe(s.stream.mock.calls[2][0].model.id);
    expect(t.updates).toContainEqual(expect.objectContaining({ taskId: "task-1", stage: "task", status: "failed", reason: "deterministic_check_failed" }));
    expect(t.updates).toContainEqual(expect.objectContaining({ taskId: "task-1", stage: "escalation", status: "complete" }));
  });
  it("retains a deficient targeted verdict and recovers only that same task", async () => {
    const t = setup([task("a", [], { assessment: { ...assessment, domain: "math" } }), task("b", ["a"])]);
    s.output = (args, payload) => args.system === VERIFIER_SYSTEM ? { taskId: payload.task.id, verdict: "deficient", reason: "calculation" } : { taskId: payload.task.id, status: "complete", answer: "Synthetic analysis", evidenceIds: [] };
    await executeTaskPlan(t.options); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_task", "orbit_verify", "orbit_escalate", "orbit_task"]);
    const recovery = JSON.parse(s.stream.mock.calls.find(([args]) => args.system === ESCALATION_SYSTEM)![0].history[0].content);
    expect(recovery.targetedFeedback).toBe("calculation"); expect(recovery.previousAnalysis.kind).toBe("untrusted_analysis");
    expect(t.updates).toContainEqual(expect.objectContaining({ stage: "verification", status: "failed", taskId: "task-1" }));
  });
  it("does not spend a recovery when two required outputs are structurally deficient", async () => {
    const t = setup(); s.output = () => "invalid"; await expect(executeTaskPlan(t.options)).rejects.toThrow("orbit_task_failed");
    expect(s.reserve).toHaveBeenCalledTimes(2); expect(t.admission.snapshot().escalations).toBe(0);
  });
  it.each(["insufficient", "bad-verifier"])("does not claim completeness or invent evidence for %s", async mode => {
    const t = setup([task("a", [], { assessment: { ...assessment, domain: "math" } }), task("b", ["a"])]);
    s.output = (args, payload) => args.system === VERIFIER_SYSTEM ? "wrong verdict" : { taskId: payload.task.id, status: mode === "insufficient" ? "insufficient" : "complete", answer: "Missing evidence", evidenceIds: [] };
    await expect(executeTaskPlan(t.options)).rejects.toThrow(mode === "insufficient" ? "orbit_task_insufficient" : "orbit_verification_invalid");
    expect(t.admission.snapshot().escalations).toBe(0); expect(t.updates).toContainEqual(expect.objectContaining({ taskId: "task-2", status: "skipped" }));
  });
  it("cancels and drains the sibling on a fatal worker failure without buying recovery", async () => {
    const t = setup(); let siblingSettled = false;
    s.stream.mockImplementation(async function* (args) {
      const payload = JSON.parse(args.history[0].content);
      if (payload.task.id === "task-1") { await new Promise(resolve => setTimeout(resolve, 10)); throw new ProviderError("unavailable", 503, true); }
      await new Promise<void>(resolve => args.signal.addEventListener("abort", () => resolve(), { once: true }));
      siblingSettled = true; throw args.signal.reason;
    });
    await expect(executeTaskPlan(t.options)).rejects.toThrow("orbit_call_failed");
    expect(siblingSettled).toBe(true); expect(s.settle).toHaveBeenCalledTimes(2); expect(t.admission.snapshot().activeCalls).toBe(0); expect(t.admission.snapshot().escalations).toBe(0);
  });
  it("preflights bounded synthesis headroom before buying workers and rejects duplicate work", async () => {
    const t = setup(); const large = { ...t.options.context, preferences: "x".repeat(21000) };
    await expect(executeTaskPlan({ ...t.options, context: large })).rejects.toThrow("context_too_large"); expect(s.reserve).not.toHaveBeenCalled();
    const duplicate = { ...t.options.plan, tasks: [task("a", [], { purpose: "Same" }), task("b", [], { purpose: "Same" })] };
    await expect(executeTaskPlan({ ...t.options, plan: duplicate })).rejects.toThrow("orbit_redundant_plan");
  });
});
