import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getModel } from "@/config/models";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { ProviderError } from "@/lib/providers/types";
const state = vi.hoisted(() => ({ reserve: vi.fn(), settle: vi.fn(), gate: vi.fn(), stream: vi.fn() }));
vi.mock("@/lib/billing/budget", () => ({ reserve: state.reserve, settle: state.settle, adaptiveDispatchGate: state.gate, isProviderDisabled: vi.fn() }));
vi.mock("@/lib/providers", () => ({ apiKeyFor: () => "synthetic-key", ADAPTERS: { openai: { stream: state.stream } } }));
import { orbitCall, type AdaptiveCallOptions } from "./call";
import { AdaptiveTurnAdmission } from "./admission";

const identity = { userId: "student:synthetic", conversationId: "chat:synthetic", userMessageId: "message:synthetic", turnId: "turn:synthetic" };
const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const make = () => new AdaptiveTurnAdmission(identity, ["openai-default"]);
const options = (admission: AdaptiveTurnAdmission, signal: AbortSignal): AdaptiveCallOptions => ({
  ...identity, model: getModel("openai-default")!, operation: "orbit_task", adaptive: { admission, stage: "task", taskId: "task:1" },
  system: "Synthetic instructions", history: [{ role: "user", content: "Synthetic request" }], maxOutput: 100, signal,
});
beforeEach(() => {
  vi.clearAllMocks(); state.reserve.mockReset().mockResolvedValue({ ok: true }); state.settle.mockReset().mockResolvedValue(undefined);
  state.gate.mockReset().mockResolvedValue("ok"); state.stream.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("student adaptive accounting edges", () => {
  it("does not return a completed helper after cancellation during the stream", async () => {
    const controller = new AbortController(), admission = make();
    state.stream.mockImplementation(async function* () {
      yield { delta: "Synthetic partial answer" }; controller.abort();
      yield { usage }; yield { finish: "stop" };
    });
    await expect(orbitCall(options(admission, controller.signal))).rejects.toThrow("orbit_cancelled");
    expect(state.settle).toHaveBeenCalledTimes(1);
    expect(state.settle.mock.calls[0][1]).toBe("settled");
    expect(admission.snapshot()).toMatchObject({ admittedCalls: 1, dispatchedCalls: 1, activeCalls: 0 });
  });

  it("does not return a completed helper after cancellation during settlement", async () => {
    const controller = new AbortController(), admission = make();
    state.stream.mockImplementation(async function* () { yield { delta: "Synthetic answer" }; yield { usage }; yield { finish: "stop" }; });
    state.settle.mockImplementation(async () => { controller.abort(); });
    await expect(orbitCall(options(admission, controller.signal))).rejects.toThrow("orbit_cancelled");
    expect(state.settle).toHaveBeenCalledTimes(1);
    expect(admission.snapshot().activeCalls).toBe(0);
  });

  it("preserves deadline timeout semantics when an adapter finishes after the timeout signal", async () => {
    const controller = new AbortController(), admission = make();
    state.stream.mockImplementation(async function* () {
      yield { delta: "Synthetic answer" }; controller.abort(new DOMException("Synthetic timeout", "TimeoutError"));
      yield { usage }; yield { finish: "stop" };
    });
    await expect(orbitCall(options(admission, controller.signal))).rejects.toThrow("orbit_call_timeout");
    expect(state.settle).toHaveBeenCalledTimes(1);
    expect(state.settle.mock.calls[0][1]).toBe("settled");
    expect(admission.snapshot().activeCalls).toBe(0);
  });

  it("atomically protects final budget when two ready helpers compete for the last allowance", async () => {
    const admission = make(), remaining = ADAPTIVE_ORBIT.reservationBudgetMicros - admission.finalizationMicros;
    const result = await Promise.allSettled([1, 2].map(async () => admission.admit("task", "openai-default", remaining, new AbortController().signal)));
    expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(result.filter(r => r.status === "rejected")).toHaveLength(1);
    for (const r of result) if (r.status === "fulfilled") r.value.finish(0);
    expect(admission.snapshot()).toMatchObject({ admittedCalls: 1, committedEstimateMicros: remaining, activeCalls: 0 });
    admission.admit("answer", "openai-default", admission.finalizationMicros, new AbortController().signal).finish();
    expect(admission.snapshot().committedEstimateMicros).toBe(ADAPTIVE_ORBIT.reservationBudgetMicros);
  });

  it("does not dispatch a ready second helper after the first reports unpriceable usage", async () => {
    const admission = make(), signal = new AbortController().signal;
    const first = admission.admit("task", "openai-default", 10, signal), second = admission.admit("task", "openai-default", 10, signal);
    first.dispatch(); first.observeCost(NaN);
    expect(() => second.dispatch()).toThrow("orbit_turn_budget");
    first.finish(); second.finish();
    expect(() => admission.admit("answer", "openai-default", admission.finalizationMicros, signal)).toThrow("orbit_turn_budget");
    expect(admission.snapshot()).toMatchObject({ dispatchedCalls: 1, activeCalls: 0 });
  });

  it("retains a failed final reservation as an admitted attempt and forbids whole-run retry", async () => {
    const admission = make(), o = options(admission, new AbortController().signal);
    state.reserve.mockResolvedValue({ ok: false, reason: "budget" });
    const final = { ...o, operation: "orbit_adaptive_answer" as const, adaptive: { admission, stage: "answer" as const } };
    await expect(orbitCall(final)).rejects.toThrow("budget");
    await expect(orbitCall(final)).rejects.toThrow("orbit_finalization_unavailable");
    expect(state.reserve).toHaveBeenCalledTimes(1); expect(state.stream).not.toHaveBeenCalled();
    expect(admission.snapshot()).toMatchObject({ admittedCalls: 1, activeCalls: 0, finalAdmitted: true });
  });

  it("dispatches the validated input and output snapshot despite caller mutation during reservation", async () => {
    const admission = make(), o = options(admission, new AbortController().signal);
    state.reserve.mockImplementation(async () => {
      o.maxOutput = 50_000; o.system = "x".repeat(80_000); o.history[0].content = "z".repeat(80_000); o.history.push({ role: "user", content: "y".repeat(80_000) });
      return { ok: true };
    });
    state.stream.mockImplementation(async function* () { yield { delta: "Synthetic answer" }; yield { usage }; yield { finish: "stop" }; });
    await orbitCall(o);
    const sent = state.stream.mock.calls[0][0];
    expect({ maxOutput: sent.maxOutput, systemChars: sent.system.length, historyCount: sent.history.length, firstTurnChars: sent.history[0].content.length }).toEqual({ maxOutput: 100, systemChars: "Synthetic instructions".length, historyCount: 1, firstTurnChars: "Synthetic request".length });
  });

  it.each(["adapter", "callback"])("keeps observed output uncertain despite a contrary prestart error from %s", async source => {
    const admission = make(), o = options(admission, new AbortController().signal);
    state.stream.mockImplementation(async function* () {
      yield { delta: "Observed synthetic output" };
      throw new ProviderError("rate_limit", 429, false);
    });
    if (source === "callback") o.delta = () => { throw new ProviderError("auth", 401, false); };
    await expect(orbitCall(o)).rejects.toThrow("orbit_call_failed");
    expect(state.settle).toHaveBeenCalledTimes(1);
    expect(state.settle.mock.calls[0][1]).toBe("uncertain");
    expect(admission.snapshot().activeCalls).toBe(0);
  });

  it("still releases a certain typed rejection before any stream output", async () => {
    const o = options(make(), new AbortController().signal);
    state.stream.mockImplementation(async function* () { throw new ProviderError("auth", 401, false); });
    await expect(orbitCall(o)).rejects.toThrow("orbit_call_failed");
    expect(state.settle.mock.calls[0][1]).toBe("released");
  });
});
