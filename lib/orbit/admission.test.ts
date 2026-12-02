import { afterEach, describe, expect, it, vi } from "vitest";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { getModel } from "@/config/models";
import { reservationMicros } from "@/lib/chat/context";
import { AdaptiveTurnAdmission } from "./admission";

const identity = { userId: "synthetic", conversationId: "chat:1", turnId: "turn:1" };
const make = () => new AdaptiveTurnAdmission(identity, ["openai-default"]);
const signal = () => new AbortController().signal;
afterEach(() => vi.useRealTimers());
describe("atomic turn admission", () => {
  it("prices a protected final call and freezes identity, snapshots and permits", () => {
    const turn = make(), model = getModel("openai-default")!;
    expect(turn.finalizationMicros).toBe(reservationMicros(model, 8000, 4000));
    expect(Object.isFrozen(turn)).toBe(true); expect(Object.isFrozen(turn.identity)).toBe(true);
    expect(Object.isFrozen(turn.snapshot())).toBe(true); expect(Object.isFrozen(turn.admit("planner", model.id, 10, signal()))).toBe(true);
  });
  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])("rejects invalid estimate %s", estimate => {
    const turn = make(); expect(() => turn.admit("task", "openai-default", estimate, signal())).toThrow("orbit_invalid_admission");
    expect(turn.snapshot().admittedCalls).toBe(0);
  });
  it("rejects unknown stages and unavailable final models", () => {
    expect(() => make().admit("constructor" as never, "openai-default", 10, signal())).toThrow();
    expect(() => new AdaptiveTurnAdmission(identity, ["unknown"])).toThrow();
    expect(() => new AdaptiveTurnAdmission(identity, [])).toThrow();
  });
  it("atomically caps concurrent admissions and releases each slot only once", () => {
    const turn = make(), a = turn.admit("task", "openai-default", 100, signal()), b = turn.admit("task", "openai-default", 100, signal());
    expect(() => turn.admit("task", "openai-default", 100, signal())).toThrow("orbit_concurrency_limit");
    a.dispatch(); expect(() => a.dispatch()).toThrow("orbit_permit_used"); a.finish(1); a.finish(0);
    expect(turn.snapshot()).toMatchObject({ activeCalls: 1, admittedCalls: 2, dispatchedCalls: 1, committedEstimateMicros: 200 });
    b.finish(); expect(() => b.dispatch()).toThrow("orbit_permit_used"); expect(turn.snapshot().activeCalls).toBe(0);
  });
  it("reserves the eighth call for finalization and never recycles cheaper or released attempts", () => {
    const turn = make();
    for (let i = 0; i < 7; i++) turn.admit("summary", "openai-default", 100, signal()).finish(0);
    expect(() => turn.admit("task", "openai-default", 1, signal())).toThrow("orbit_call_limit");
    const final = turn.admit("answer", "openai-default", turn.finalizationMicros, signal()); final.dispatch(); final.finish(1);
    expect(turn.snapshot()).toMatchObject({ admittedCalls: 8, dispatchedCalls: 1, committedEstimateMicros: 700 + turn.finalizationMicros });
    expect(() => turn.admit("summary", "openai-default", 1, signal())).toThrow("orbit_finalization_unavailable");
    expect(() => turn.admit("answer", "openai-default", 1, signal())).toThrow("orbit_finalization_unavailable");
  });
  it("protects monetary headroom before concurrent work and consumes it exactly once", () => {
    const turn = make(), available = ADAPTIVE_ORBIT.reservationBudgetMicros - turn.finalizationMicros;
    const first = turn.admit("task", "openai-default", available - 1, signal());
    expect(() => turn.admit("task", "openai-default", 2, signal())).toThrow("orbit_turn_budget");
    const second = turn.admit("task", "openai-default", 1, signal()); first.finish(0); second.finish(0);
    expect(() => turn.admit("summary", "openai-default", 1, signal())).toThrow("orbit_turn_budget");
    turn.admit("answer", "openai-default", turn.finalizationMicros, signal()).finish();
    expect(turn.snapshot().committedEstimateMicros).toBe(150000);
  });
  it("requires all earlier work to settle and uses only protected final models", () => {
    const turn = make(), work = turn.admit("planner", "openai-luna", 10, signal());
    expect(() => turn.admit("answer", "openai-default", 10, signal())).toThrow("orbit_finalization_unavailable");
    work.finish(); expect(() => turn.admit("answer", "google-default", 10, signal())).toThrow("orbit_finalization_unavailable");
  });
  it.each(["verification", "escalation"] as const)("admits only one %s even after a failed attempt", stage => {
    const turn = make(); turn.admit(stage, "openai-default", 10, signal()).finish();
    expect(() => turn.admit(stage, "openai-default", 10, signal())).toThrow("orbit_stage_limit");
  });
  it("accounts actual overruns immediately and blocks already-admitted undispatched work", () => {
    const turn = make(), a = turn.admit("task", "openai-default", 10, signal()), b = turn.admit("task", "openai-default", 10, signal());
    a.dispatch(); a.observeCost(160000); a.observeCost(160000);
    expect(() => b.dispatch()).toThrow("orbit_turn_budget"); a.finish(160000); b.finish();
    expect(turn.snapshot().actualOverrunMicros).toBe(159990);
    expect(() => turn.admit("answer", "openai-default", 10, signal())).toThrow("orbit_turn_budget");
  });
  it("preserves headroom time, the turn deadline and cancellation", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-01T12:00:00Z")); const turn = make();
    vi.setSystemTime(Date.now() + 220000);
    expect(() => turn.admit("task", "openai-default", 10, signal())).toThrow("orbit_turn_timeout");
    turn.admit("answer", "openai-default", 10, signal()).finish();
    vi.setSystemTime(Date.now() + 20000); expect(() => make().admit("task", "openai-default", 10, AbortSignal.abort())).toThrow("orbit_cancelled");
    expect(() => turn.admit("answer", "openai-default", 10, signal())).toThrow("orbit_turn_timeout");
  });
});
