import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => ({ select: () => ({ in: state.query }) }) }) }));
import { adaptiveDispatchGate } from "./budget";
const switches = (stop: unknown = false, disabled: unknown = []) => ({ data: [{ key: "global_stop", value: stop }, { key: "disabled_providers", value: disabled }], error: null });
beforeEach(() => { state.query.mockReset().mockResolvedValue(switches()); });
it("reads current global/provider switches without treating them as cached availability", async () => {
  expect(await adaptiveDispatchGate("openai")).toBe("ok");
  state.query.mockResolvedValue(switches(true)); expect(await adaptiveDispatchGate("openai")).toBe("paused");
  state.query.mockResolvedValue(switches(false, ["openai"])); expect(await adaptiveDispatchGate("openai")).toBe("orbit_provider_unavailable");
  expect(await adaptiveDispatchGate("google")).toBe("ok");
});
it.each([{ data: null, error: null }, { data: [], error: null }, { ...switches(), error: { code: "synthetic" } }, switches("false"), switches(false, null), switches(false, [1])])("fails closed for malformed/unreadable switches %#", async result => {
  state.query.mockResolvedValue(result); expect(await adaptiveDispatchGate("openai")).toBe("orbit_provider_unavailable");
});
it("fails closed on transport failure without exposing exception content", async () => {
  state.query.mockRejectedValue(new Error("synthetic-private-detail")); expect(await adaptiveDispatchGate("openai")).toBe("orbit_provider_unavailable");
});
