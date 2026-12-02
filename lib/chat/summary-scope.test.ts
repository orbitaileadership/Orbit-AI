import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ reserve: vi.fn(), settle: vi.fn(), gate: vi.fn(), stream: vi.fn(), key: vi.fn() }));
vi.mock("@/lib/billing/budget", () => ({ reserve: state.reserve, settle: state.settle, adaptiveDispatchGate: state.gate, isProviderDisabled: vi.fn() }));
vi.mock("@/lib/providers", () => ({ apiKeyFor: state.key, ADAPTERS: Object.fromEntries(["openai", "anthropic", "google", "xai"].map(p => [p, { stream: state.stream }])) }));
import { updateSummary } from "./summary";
import { AdaptiveTurnAdmission } from "@/lib/orbit/admission";
import type { SupabaseClient } from "@supabase/supabase-js";

const identity = { userId: "student:1", conversationId: "chat:1", userMessageId: "message:1", turnId: "turn:1" };
function setup() {
  const updates: unknown[] = [], filters: [string, unknown][] = [];
  const result = { data: { summary: "Complete synthetic summary" }, error: null };
  const query = {
    update: (data: unknown) => { updates.push(data); return query; },
    eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
    is: (key: string, value: unknown) => { filters.push([key, value]); return query; },
    select: () => query, maybeSingle: vi.fn().mockResolvedValue(result),
  };
  const controller = new AbortController(), admission = new AdaptiveTurnAdmission(identity, ["openai-default"]);
  const options = { ...identity, supabase: { from: () => query } as unknown as SupabaseClient, provider: "openai" as const, apiKey: "synthetic-legacy-key", existing: "Existing summary", existingUpto: 1,
    dropped: [{ seq: 1, role: "user", content: "Already summarized" }, { seq: 2, role: "assistant", content: "Earlier synthetic answer" }],
    scope: { admission, modelId: "openai-luna", signal: controller.signal } };
  return { options, updates, filters, query, controller, admission };
}
beforeEach(() => {
  vi.clearAllMocks(); state.reserve.mockReset().mockResolvedValue({ ok: true }); state.settle.mockReset().mockResolvedValue(undefined);
  state.gate.mockReset().mockResolvedValue("ok"); state.key.mockReset().mockReturnValue("synthetic-key");
  state.stream.mockReset().mockImplementation(async function* () { yield { delta: "Complete synthetic summary" }; yield { usage: { input: 100, output: 20, cached: 0, reasoning: 0 } }; yield { finish: "stop" }; });
});
describe("scoped summary integration", () => {
  it("counts the summary through the shared runner and preserves owner/checkpoint writes", async () => {
    const s = setup(); await expect(updateSummary(s.options)).resolves.toBe("Complete synthetic summary");
    expect(s.admission.snapshot()).toMatchObject({ admittedCalls: 1, dispatchedCalls: 1, activeCalls: 0 });
    expect(state.reserve.mock.calls[0][5]).toMatchObject({ operation: "summary", adaptiveStage: "summary", parentRequestId: identity.turnId, dispatched: false });
    expect(s.updates).toEqual([{ summary: "Complete synthetic summary", summary_upto: 2 }]);
    expect(s.filters).toEqual(expect.arrayContaining([["id", identity.conversationId], ["user_id", identity.userId], ["summary_upto", 1]]));
    expect(state.stream.mock.calls[0][0].history[0].content).not.toContain("Already summarized");
  });
  it("keeps ordinary calls on the legacy path when scope is absent", async () => {
    const s = setup(); const { scope, ...ordinary } = s.options; void scope;
    await expect(updateSummary(ordinary)).resolves.toBe("Complete synthetic summary");
    expect(state.gate).not.toHaveBeenCalled(); expect(state.reserve.mock.calls[0][5]).toEqual({ conversationId: identity.conversationId, userMessageId: identity.userMessageId, provider: "openai", operation: "summary" });
    expect(s.admission.snapshot().admittedCalls).toBe(0); expect(state.stream.mock.calls[0][0].apiKey).toBe("synthetic-legacy-key");
  });
  it.each(["length", "unknown", undefined])("does not write incomplete or missing terminal finish %s", async finish => {
    const s = setup(); state.stream.mockImplementation(async function* () { yield { delta: "Partial summary" }; if (finish) yield { finish }; });
    await expect(updateSummary(s.options)).rejects.toThrow("orbit_incomplete_response"); expect(s.updates).toEqual([]); expect(state.settle.mock.calls[0][1]).toBe("uncertain");
  });
  it("rejects denied admission and explicit unknown models without a fallback or checkpoint write", async () => {
    const s = setup(); for (let i = 0; i < 7; i++) s.admission.admit("summary", "openai-luna", 1, s.controller.signal).finish();
    await expect(updateSummary(s.options)).rejects.toThrow("orbit_call_limit"); expect(s.updates).toEqual([]); expect(state.reserve).not.toHaveBeenCalled();
    const t = setup(); await expect(updateSummary({ ...t.options, scope: { ...t.options.scope, modelId: "unknown" } })).rejects.toThrow("orbit_provider_unavailable"); expect(t.updates).toEqual([]);
  });
  it("honors cancellation during reservation and after generation before persistence", async () => {
    const s = setup(); state.reserve.mockImplementationOnce(async () => { s.controller.abort(); return { ok: true }; });
    await expect(updateSummary(s.options)).rejects.toThrow("orbit_cancelled"); expect(s.updates).toEqual([]); expect(state.settle.mock.calls[0][1]).toBe("released");
    const t = setup(); state.settle.mockImplementationOnce(async () => { t.controller.abort(); });
    await expect(updateSummary(t.options)).rejects.toThrow("orbit_cancelled"); expect(t.updates).toEqual([]);
  });
  it("retains latest owned summary after a checkpoint conflict", async () => {
    const s = setup(); s.query.maybeSingle.mockResolvedValueOnce({ data: null, error: null } as never).mockResolvedValueOnce({ data: { summary: "Concurrent summary" }, error: null });
    await expect(updateSummary(s.options)).resolves.toBe("Concurrent summary");
    expect(s.filters.filter(([key]) => key === "user_id")).toHaveLength(2);
  });
  it("retains existing bounded one-pass batching and counts repeated batches against the same turn", async () => {
    const s = setup(); s.options.dropped = Array.from({ length: 10 }, (_, i) => ({ seq: i + 2, role: "user", content: "x".repeat(5000) }));
    await updateSummary(s.options); expect(state.stream).toHaveBeenCalledTimes(1); expect(s.updates[0]).toMatchObject({ summary_upto: 4 });
    // A later request sharing this turn still consumes its same, monotonic allowance.
    await updateSummary(s.options); expect(s.admission.snapshot().admittedCalls).toBe(2);
  });
});
