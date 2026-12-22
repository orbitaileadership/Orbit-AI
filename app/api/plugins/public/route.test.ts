// #146 PR 8b (item 20b): Wolfram|Alpha is removed. The old endpoint call is refused before anything runs, even while
// production still has the Wolfram variables set. Billing, auth and fetch are mocked: no network, no money.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ signedIn: true }));
const billing = vi.hoisted(() => ({ reserve: vi.fn(), settle: vi.fn(), overRateLimit: vi.fn(async () => false) }));
vi.mock("@/lib/billing/budget", () => billing);
vi.mock("@/lib/api", async orig => {
  const real = await orig<typeof import("@/lib/api")>();
  return { ...real, requireAppUser: async () => s.signedIn ? { user: { id: "u1" }, supabase: {} } : { error: Response.json({ error: "not_signed_in" }, { status: 401 }) } };
});
import { GET, POST } from "./route";

const post = (body: object) => new Request("http://x/api/plugins/public", { method: "POST", body: JSON.stringify(body) });
const fetchStub = vi.fn();

beforeEach(() => {
  vi.clearAllMocks(); s.signedIn = true;
  vi.stubEnv("WOLFRAM_APP_ID", "synthetic"); vi.stubEnv("WOLFRAM_REQUEST_USD_MICROS", "2000");
  fetchStub.mockReset(); vi.stubGlobal("fetch", fetchStub);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("/api/plugins/public after Wolfram's removal", () => {
  it("refuses wolfram_query with 400 bad_request: no reservation, no settle, no fetch", async () => {
    const res = await POST(post({ tool: "wolfram_query", args: { input: "2+2" } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_request" });
    expect(billing.reserve).not.toHaveBeenCalled();
    expect(billing.settle).not.toHaveBeenCalled();
    expect(fetchStub).not.toHaveBeenCalled();
  });
  it("GET never lists Wolfram: the ready list is empty", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ ready: [] });
  });
  it("signed out, GET and POST are 401 before anything else", async () => {
    s.signedIn = false;
    expect((await GET()).status).toBe(401);
    expect((await POST(post({ tool: "wolfram_query", args: { input: "2+2" } }))).status).toBe(401);
    expect(fetchStub).not.toHaveBeenCalled();
  });
  it("the free research tools still run, with nothing reserved", async () => {
    fetchStub.mockResolvedValue(Response.json({ query: { search: [{ title: "Osmosis", snippet: "Synthetic snippet" }] } }));
    const res = await POST(post({ tool: "wikipedia_search", args: { query: "osmosis" } }));
    expect(res.status).toBe(200);
    expect(billing.reserve).not.toHaveBeenCalled();
  });
});
