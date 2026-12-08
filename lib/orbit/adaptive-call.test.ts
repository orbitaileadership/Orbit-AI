import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getModel } from "@/config/models";
import { ADAPTIVE_STAGES, type AdaptiveStage } from "@/config/orbit";
import { costMicros } from "@/lib/chat/context";
import { ProviderError } from "@/lib/providers/types";
const state = vi.hoisted(() => ({ reserve: vi.fn(), settle: vi.fn(), gate: vi.fn(), stream: vi.fn(), key: vi.fn() }));
vi.mock("@/lib/billing/budget", () => ({ reserve: state.reserve, settle: state.settle, adaptiveDispatchGate: state.gate, isProviderDisabled: vi.fn() }));
vi.mock("@/lib/providers", () => ({ apiKeyFor: state.key, ADAPTERS: Object.fromEntries(["openai", "anthropic", "google", "xai"].map(p => [p, { stream: state.stream }])) }));
import { orbitCall, type AdaptiveCallOptions } from "./call";
import { AdaptiveTurnAdmission } from "./admission";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const identity = { userId: "student:1", conversationId: "chat:1", userMessageId: "message:1", turnId: "turn:1" };
const args = (stage: AdaptiveStage = "task", modelId = "openai-default"): AdaptiveCallOptions => ({
  ...identity, model: getModel(modelId)!, operation: ADAPTIVE_STAGES[stage].operation,
  adaptive: { admission: new AdaptiveTurnAdmission(identity, [modelId]), stage, ...(["task", "verification", "escalation"].includes(stage) ? { taskId: "task:1" } : {}) },
  system: "Synthetic instructions", history: [{ role: "user", content: "Synthetic question" }], maxOutput: 100, signal: new AbortController().signal,
});
beforeEach(() => {
  vi.clearAllMocks(); state.reserve.mockReset().mockResolvedValue({ ok: true }); state.settle.mockReset().mockResolvedValue(undefined);
  state.gate.mockReset().mockResolvedValue("ok"); state.key.mockReset().mockReturnValue("synthetic-key");
  state.stream.mockReset().mockImplementation(async function* () { yield { delta: "Synthetic answer" }; yield { usage }; yield { finish: "stop" }; });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("accounted adaptive stage boundary", () => {
  it.each(Object.keys(ADAPTIVE_STAGES) as AdaptiveStage[])("accounts %s with one dispatch and its real attribution", async stage => {
    const o = args(stage); await expect(orbitCall(o)).resolves.toMatchObject({ text: "Synthetic answer", finish: "stop" });
    expect(state.reserve).toHaveBeenCalledWith(identity.userId, expect.any(String), o.model.id, "text", expect.any(Number), expect.objectContaining({
      operation: ADAPTIVE_STAGES[stage].operation, adaptiveStage: stage, parentRequestId: identity.turnId, effort: "provider_default", dispatched: false,
    }));
    expect(state.settle).toHaveBeenCalledWith(expect.any(String), "settled", costMicros(o.model, usage), usage, undefined, expect.objectContaining({ dispatched: true, finishReason: "stop" }));
    expect(state.stream).toHaveBeenCalledTimes(1); expect(state.stream).toHaveBeenCalledWith(expect.not.objectContaining({ cacheKey: expect.anything(), fast: expect.anything() }));
    expect(o.adaptive.admission.snapshot()).toMatchObject({ admittedCalls: 1, dispatchedCalls: 1, activeCalls: 0 });
  });
  it("requires admission at compile/runtime boundaries and binds it to the owned turn", async () => {
    const o = args(); const { adaptive, ...unscoped } = o;
    await expect(orbitCall(unscoped as never)).rejects.toThrow("orbit_admission_required");
    await expect(orbitCall({ ...o, userId: "other:student" })).rejects.toThrow("orbit_admission_required");
    await expect(orbitCall({ ...o, adaptive: { ...adaptive, stage: "planner" } })).rejects.toThrow("orbit_admission_required");
    expect(state.reserve).not.toHaveBeenCalled();
  });
  it.each(["openai-default", "anthropic-default", "google-3-6-flash", "xai-default"])("forwards supported explicit effort for %s without optional retries", async modelId => {
    const o = { ...args("task", modelId), thinkingLevel: "high" as const }; await orbitCall(o);
    expect(state.stream).toHaveBeenCalledWith(expect.objectContaining({ model: expect.objectContaining({ id: modelId }), thinkingLevel: "high", maxOutput: 100 }));
    expect(state.stream.mock.calls[0][0]).not.toHaveProperty("cacheKey"); expect(state.stream.mock.calls[0][0]).not.toHaveProperty("fast");
  });
  it("rejects unsupported effort/output/tools/context before reservation", async () => {
    await expect(orbitCall({ ...args("planner", "openai-luna"), thinkingLevel: "high" })).rejects.toThrow("orbit_thinking_unavailable");
    await expect(orbitCall({ ...args("planner"), maxOutput: 1201 })).rejects.toThrow("orbit_output_limit");
    await expect(orbitCall({ ...args(), maxOutput: NaN })).rejects.toThrow("orbit_output_limit");
    await expect(orbitCall({ ...args(), system: "x".repeat(24000) })).rejects.toThrow("context_too_large");
    await expect(orbitCall({ ...args(), history: [{ role: "user", content: "Question", images: [{ mime: "image/png", data: "synthetic" }] }] })).rejects.toThrow("orbit_capability_unavailable");
    expect(state.reserve).not.toHaveBeenCalled();
  });
  it("uses canonical registry prices/provider instead of forged call options", async () => {
    const o = args(); await orbitCall({ ...o, model: { ...o.model, provider: "xai", inputPrice: 0, outputPrice: 0, apiModel: "forged" } });
    expect(state.stream.mock.calls[0][0].model).toMatchObject({ provider: "openai", inputPrice: o.model.inputPrice, apiModel: o.model.apiModel });
  });
  it("bounds Haiku planner/summary thinking without changing task defaults", async () => {
    await orbitCall(args("planner", "anthropic-haiku-5-5")); expect(state.stream.mock.calls[0][0].disableThinking).toBe(true);
    await orbitCall(args("summary", "anthropic-haiku-5-5")); expect(state.stream.mock.calls[1][0].disableThinking).toBe(true);
    await orbitCall(args("task", "anthropic-haiku-5-5")); expect(state.stream.mock.calls[2][0]).not.toHaveProperty("disableThinking");
  });
  it.each(["budget", "trial_expired", "global_stop", "error"])("does not dispatch on reserve failure %s or recycle admission", async reason => {
    const o = args(); state.reserve.mockResolvedValue({ ok: false, reason }); await expect(orbitCall(o)).rejects.toThrow();
    expect(state.stream).not.toHaveBeenCalled(); expect(state.settle).not.toHaveBeenCalled();
    expect(o.adaptive.admission.snapshot()).toMatchObject({ admittedCalls: 1, dispatchedCalls: 0, activeCalls: 0 });
  });
  it.each(["paused", "orbit_provider_unavailable"])("rechecks changing %s gate after reserve and releases a certain non-dispatch", async code => {
    const o = args(); state.gate.mockResolvedValueOnce("ok").mockResolvedValueOnce(code);
    await expect(orbitCall(o)).rejects.toThrow(code); expect(state.stream).not.toHaveBeenCalled();
    expect(state.settle).toHaveBeenCalledWith(expect.any(String), "released", 0, undefined, "adaptive_predispatch", expect.objectContaining({ dispatched: false }));
    expect(o.adaptive.admission.snapshot().activeCalls).toBe(0);
  });
  it("rechecks cancellation/key/model changes during reservation", async () => {
    for (const change of ["cancel", "key", "model"]) {
      const controller = new AbortController(), o = { ...args(), signal: controller.signal }, model = getModel("openai-default")!;
      state.reserve.mockImplementationOnce(async () => { if (change === "cancel") controller.abort(); if (change === "key") state.key.mockReturnValue(null); if (change === "model") model.enabled = false; return { ok: true }; });
      try { await expect(orbitCall(o)).rejects.toThrow(); expect(state.stream).not.toHaveBeenCalled(); expect(o.adaptive.admission.snapshot().activeCalls).toBe(0); }
      finally { model.enabled = true; state.key.mockReturnValue("synthetic-key"); }
    }
  });
  it("classifies uncertain reservation transport errors conservatively", async () => {
    const o = args(); state.reserve.mockRejectedValue(new Error("synthetic-private-secret"));
    await expect(orbitCall(o)).rejects.toThrow("reserve_failed"); expect(state.stream).not.toHaveBeenCalled();
    expect(state.settle).toHaveBeenCalledWith(expect.any(String), "uncertain", 0, undefined, "adaptive_predispatch", expect.objectContaining({ dispatched: false }));
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("synthetic-private-secret"); expect(o.adaptive.admission.snapshot().activeCalls).toBe(0);
  });
  it.each([false, true])("settles failed dispatched work with known usage=%s", async known => {
    const o = args(); state.stream.mockImplementation(async function* () { if (known) yield { usage }; throw new ProviderError("unavailable", 503, true); });
    await expect(orbitCall(o)).rejects.toThrow("orbit_call_failed");
    expect(state.settle.mock.calls[0][1]).toBe(known ? "settled" : "uncertain"); expect(state.settle.mock.calls[0][5].dispatched).toBe(true);
    expect(o.adaptive.admission.snapshot().activeCalls).toBe(0);
  });
  it.each(["length", "blocked", "unknown"])("settles then rejects terminal %s output", async finish => {
    state.stream.mockImplementation(async function* () { yield { delta: "partial" }; yield { usage }; yield { finish }; });
    await expect(orbitCall(args())).rejects.toThrow("orbit_incomplete_response"); expect(state.settle).toHaveBeenCalledTimes(1);
  });
  it("releases the slot on settlement or callback failures without retrying provider work", async () => {
    const a = args(); state.settle.mockRejectedValueOnce(new Error("private transport")); await expect(orbitCall(a)).rejects.toThrow("orbit_call_failed");
    expect(a.adaptive.admission.snapshot().activeCalls).toBe(0); expect(state.settle).toHaveBeenCalledTimes(1);
    const b = args(); await expect(orbitCall({ ...b, delta: () => { throw new Error("private callback"); } })).rejects.toThrow("orbit_call_failed");
    expect(b.adaptive.admission.snapshot().activeCalls).toBe(0); expect(state.stream).toHaveBeenCalledTimes(2);
  });
  it("atomically admits no more than two calls while reservations are deferred", async () => {
    const o = args(), admission = o.adaptive.admission; let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; }); state.reserve.mockImplementation(async () => { await waiting; return { ok: true }; });
    const first = orbitCall(o), second = orbitCall({ ...o, adaptive: { ...o.adaptive, admission, taskId: "task:2" } });
    await expect(orbitCall({ ...o, adaptive: { ...o.adaptive, admission, taskId: "task:3" } })).rejects.toThrow("orbit_concurrency_limit");
    release(); await Promise.all([first, second]); expect(admission.snapshot()).toMatchObject({ admittedCalls: 2, dispatchedCalls: 2, activeCalls: 0 });
  });
});
