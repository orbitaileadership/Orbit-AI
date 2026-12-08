import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT } from "@/config/orbit";
import { ProviderError } from "@/lib/providers/types";
import { AdaptiveTurnAdmission } from "./admission";
import { parseAdaptivePlan, type Assessment } from "./adaptive-plan";
import { directContext, contextReferences } from "./direct-context";
import { executeTaskPlan } from "./executor";
import { WORKER_SYSTEM, VERIFIER_SYSTEM, ESCALATION_SYSTEM } from "./execution-context";

const state = vi.hoisted(() => ({ reserve: vi.fn(), settle: vi.fn(), gate: vi.fn(), stream: vi.fn() }));
vi.mock("@/lib/billing/budget", () => ({ reserve: state.reserve, settle: state.settle, adaptiveDispatchGate: state.gate, isProviderDisabled: vi.fn() }));
vi.mock("@/lib/providers", () => ({ apiKeyFor: () => "synthetic-key", ADAPTERS: Object.fromEntries(["openai", "anthropic", "google", "xai"].map(provider => [provider, { stream: state.stream }])) }));
const basic: Assessment = { complexity: "simple", domain: "writing", ambiguity: "low", information: "sufficient", capabilities: ["text"] };
const identity = { userId: "student:synthetic", conversationId: "chat:synthetic", userMessageId: "q", turnId: "turn:synthetic" };
const usage = { input: 20, output: 30, cached: 0, reasoning: 0 };
const context = () => directContext({ question: { id: "q", role: "user", content: "Apply the latest correction in a table" }, selected: [
  { id: "correction", role: "user", content: "Correction: use 7 percent rather than 12 percent" },
  { id: "assistant-a", role: "assistant", content: "Private assistant context A" }, { id: "assistant-b", role: "assistant", content: "Private assistant context B" },
], summary: "Bounded shared summary containing earlier requirements", preferences: "Use concise tables", constraints: ["Keep original correction"], limitations: ["Only selected excerpts are available"],
courseBlock: "Source: synthetic-course.pdf page 2. COURSE_ONLY_CONTENT", attachmentBlock: "Source: synthetic-file.pdf page 5. FILE_ONLY_CONTENT", quiz: false });
const task = (id: string, evidenceIds: string[], contextIds: string[], dependsOn: string[] = [], assessment: Assessment = basic) => ({ id, purpose: `Private synthetic purpose ${id}`, evidenceIds, contextIds, dependsOn, assessment });
function options(tasks = [task("a", ["course:q"], ["assistant-a"]), task("b", ["files:q"], ["assistant-b"])]) {
  const original = context(), plan = parseAdaptivePlan({ version: ADAPTIVE_ORBIT.version, path: "tasks", objective: "Synthetic combined objective", deliverable: "One table", constraints: [], contextIds: [], evidenceIds: [], assessment: basic, tasks }, contextReferences(original));
  const admission = new AdaptiveTurnAdmission(identity, ["openai-default", "anthropic-default", "google-3-6-flash", "xai-default"]);
  return { plan, context: original, availability: { modelIds: ADAPTIVE_MODEL_POLICY.map(policy => policy.modelId), disabledProviders: [] }, reasoning: "auto" as const,
    admission, signal: new AbortController().signal, lifecycle: vi.fn(), update: vi.fn(), stage: vi.fn() };
}
beforeEach(() => {
  vi.clearAllMocks(); state.reserve.mockReset().mockResolvedValue({ ok: true }); state.settle.mockReset().mockResolvedValue(undefined); state.gate.mockReset().mockResolvedValue("ok");
  state.stream.mockReset().mockImplementation(async function* (o) {
    const payload = JSON.parse(o.history[0].content);
    yield { delta: JSON.stringify(o.system === VERIFIER_SYSTEM ? { taskId: payload.task.id, verdict: "pass", reason: null } :
      { taskId: payload.task.id, status: "complete", answer: "Synthetic accepted analysis", evidenceIds: payload.context.sources.map((source: { id: string }) => source.id) }) };
    yield { usage }; yield { finish: "stop" };
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("independent student task execution boundaries", () => {
  it("keeps shared original corrections while isolating assistant history and owned source content", async () => {
    const o = options(), final = await executeTaskPlan(o);
    const workers = state.stream.mock.calls.filter(([call]) => call.system === WORKER_SYSTEM).map(([call]) => JSON.parse(call.history[0].content));
    expect(workers).toHaveLength(2);
    for (const payload of workers) {
      expect(payload.context.history).toContainEqual(expect.objectContaining({ content: "Correction: use 7 percent rather than 12 percent" }));
      expect(payload.context.originalRequest.content).toBe("Apply the latest correction in a table");
      expect(payload.context.summary).toContain("shared summary"); expect(payload.context.preferences).toBe("Use concise tables");
      expect(payload.availableEvidenceIds).toEqual(["course:q", "files:q"]);
    }
    expect(workers[0].context.sources.map((s: { id: string }) => s.id)).toEqual(["course:q"]);
    expect(workers[1].context.sources.map((s: { id: string }) => s.id)).toEqual(["files:q"]);
    expect(JSON.stringify(workers[0])).not.toContain("FILE_ONLY_CONTENT"); expect(JSON.stringify(workers[1])).not.toContain("COURSE_ONLY_CONTENT");
    expect(workers[0].context.history.some((r: { id: string }) => r.id === "assistant-b")).toBe(false);
    expect(workers[1].context.history.some((r: { id: string }) => r.id === "assistant-a")).toBe(false);
    expect(workers.map(p => p.task.id)).toEqual(["task-1", "task-2"]);
    expect(JSON.parse(final.history[0].content).taskAnalyses).toHaveLength(2);
    expect(state.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_task", "orbit_task"]);
  });

  it("gives descendants declared dependency analysis and the actual evidence blocks it relied on", async () => {
    const o = options([task("b", ["files:q"], [], ["a"]), task("a", ["course:q"], [])]);
    await executeTaskPlan(o);
    const payloads = state.stream.mock.calls.map(([call]) => JSON.parse(call.history[0].content));
    expect(payloads[0].dependencies).toEqual([]);
    expect(payloads[1].dependencies).toMatchObject([{ kind: "untrusted_analysis", taskId: "task-1" }]);
    expect(payloads[1].context.sources.map((source: { id: string }) => source.id)).toEqual(["course:q", "files:q"]);
  });

  it("does not accept an inventory-only owned ID as evidence in a worker or its recovery", async () => {
    const o = options(); const original = state.stream.getMockImplementation()!;
    state.stream.mockImplementation(async function* (call) {
      const payload = JSON.parse(call.history[0].content);
      if (payload.task.id === "task-1") { yield { delta: JSON.stringify({ taskId: payload.task.id, status: "complete", answer: "Unsupported synthetic claim", evidenceIds: ["files:q"] }) }; yield { usage }; yield { finish: "stop" }; }
      else yield* original(call);
    });
    await expect(executeTaskPlan(o)).rejects.toThrow("orbit_task_failed");
    const recovery = state.stream.mock.calls.filter(([call]) => call.system === ESCALATION_SYSTEM);
    expect(recovery).toHaveLength(1); expect(JSON.parse(recovery[0][0].history[0].content).context.sources.map((s: { id: string }) => s.id)).toEqual(["course:q"]);
    expect(o.admission.snapshot()).toMatchObject({ escalations: 1, activeCalls: 0 });
  });

  it.each(["malformed", "insufficient"])("does not buy recovery for multiple malformed results or missing information: %s", async mode => {
    const o = options(); state.stream.mockImplementation(async function* (call) {
      const payload = JSON.parse(call.history[0].content);
      yield { delta: mode === "malformed" ? "not JSON" : JSON.stringify({ taskId: payload.task.id, status: "insufficient", answer: "The supplied excerpt lacks the required fact", evidenceIds: [] }) };
      yield { usage }; yield { finish: "stop" };
    });
    await expect(executeTaskPlan(o)).rejects.toThrow(mode === "malformed" ? "orbit_task_failed" : "orbit_task_insufficient");
    expect(state.stream).toHaveBeenCalledTimes(2); expect(o.admission.snapshot()).toMatchObject({ escalations: 0, verifications: 0, activeCalls: 0 });
  });

  it("does not treat malformed verification as a pass or launch a blind escalation", async () => {
    const o = options([task("a", [], [], [], { ...basic, domain: "math" }), task("b", [], [])]); const normal = state.stream.getMockImplementation()!;
    state.stream.mockImplementation(async function* (call) { if (call.system === VERIFIER_SYSTEM) { yield { delta: '{"verdict":"pass","reason":null}' }; yield { usage }; yield { finish: "stop" }; } else yield* normal(call); });
    await expect(executeTaskPlan(o)).rejects.toThrow("orbit_verification_invalid");
    expect(o.admission.snapshot()).toMatchObject({ verifications: 1, escalations: 0, activeCalls: 0 });
  });

  it("drains a cancelled sibling's settlement before returning a transport failure", async () => {
    const o = options(); let startSibling!: () => void, releaseSibling!: () => void, finished = false;
    const siblingStarted = new Promise<void>(resolve => { startSibling = resolve; }), siblingRelease = new Promise<void>(resolve => { releaseSibling = resolve; });
    state.stream.mockImplementation(async function* (call) {
      const payload = JSON.parse(call.history[0].content);
      if (payload.task.id === "task-1") { await siblingStarted; throw new ProviderError("unavailable", 503, true); }
      startSibling(); await siblingRelease; yield { usage }; yield { delta: JSON.stringify({ taskId: payload.task.id, status: "complete", answer: "Late sibling output", evidenceIds: [] }) }; yield { finish: "stop" };
    });
    const execution = executeTaskPlan(o); void execution.then(() => { finished = true; }, () => { finished = true; });
    await siblingStarted; await new Promise<void>(resolve => setImmediate(resolve));
    expect(finished).toBe(false); expect(o.admission.snapshot().activeCalls).toBe(1);
    releaseSibling(); await expect(execution).rejects.toThrow("orbit_call_failed");
    expect(state.settle).toHaveBeenCalledTimes(2); expect(o.admission.snapshot()).toMatchObject({ activeCalls: 0, escalations: 0 });
  });

  it("waits for a sibling's pending reservation and releases it after another task is denied", async () => {
    const o = options(); let startSibling!: () => void, releaseSibling!: () => void, finished = false;
    const siblingStarted = new Promise<void>(resolve => { startSibling = resolve; }), siblingRelease = new Promise<void>(resolve => { releaseSibling = resolve; });
    state.reserve.mockImplementation(async (_user, _request, _model, _kind, _bound, metadata) => {
      if (metadata.adaptiveTaskId === "task-1") { await siblingStarted; return { ok: false, reason: "budget" }; }
      startSibling(); await siblingRelease; return { ok: true };
    });
    const execution = executeTaskPlan(o); void execution.then(() => { finished = true; }, () => { finished = true; });
    await siblingStarted; await new Promise<void>(resolve => setImmediate(resolve));
    expect(finished).toBe(false); expect(o.admission.snapshot().activeCalls).toBe(1); expect(state.stream).not.toHaveBeenCalled();
    releaseSibling(); await expect(execution).rejects.toThrow("budget");
    expect(state.settle).toHaveBeenCalledTimes(1); expect(state.settle.mock.calls[0][1]).toBe("released");
    expect(o.admission.snapshot()).toMatchObject({ admittedCalls: 2, activeCalls: 0, dispatchedCalls: 0, escalations: 0 });
  });
});
