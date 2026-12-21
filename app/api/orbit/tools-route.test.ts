// #146 PR 6: Orbit search tool turns through the shared chat engine. Mocked auth, database, ledger, lease, providers
// and Tavily (a fetch stub): no live model or search call, no money.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  authError: null as Response | null, live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gate: "ok" as string, claimed: true, rpc: vi.fn(), args: [] as { provider: string; maxOutput: number; thinkingLevel?: string; tools?: { name: string }[]; history: { toolResults?: { output: string }[] }[] }[],
  rounds: [] as StreamEvent[][], user: "u1", spent: 0,
}));
vi.mock("@/lib/orbit/tool-budget", async orig => {
  const real = await orig<typeof import("@/lib/orbit/tool-budget")>();
  // The real ledger read, plus whatever this test says the turn has already spent.
  return { ...real, readTurnSpend: async (...a: Parameters<typeof real.readTurnSpend>) => { const t = await real.readTurnSpend(...a); return Object.freeze({ ...t, micros: t.micros + s.spent }); } };
});
vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/api", async orig => ({ ...await orig<typeof import("@/lib/api")>(), requireAppUser: async () => s.authError ? { error: s.authError } : { user: { id: s.user }, supabase: s.fake!.client } }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: s.rpc, from: (t: string) => s.fake!.client.from(t) }) }));
vi.mock("@/lib/billing/budget", () => ({
  reserve: vi.fn(async (userId: string, requestId: string, modelId: string, _kind: string, bound: number, metadata: Meta = {}) => {
    const ledger = (s.fake!.db.ledger ??= []);
    if (ledger.some(r => r.request_id === requestId)) return { ok: false, reason: "duplicate" };
    ledger.push({ request_id: requestId, user_id: userId, model_id: modelId, conversation_id: metadata.conversationId ?? null, operation: metadata.operation ?? "chat", metadata, state: "reserved", reserved_micros: Math.ceil(bound), actual_micros: null });
    return { ok: true, remaining: 1 };
  }),
  settle: vi.fn(async (requestId: string, state: string, actual: number) => {
    const row = s.fake!.db.ledger?.find(r => r.request_id === requestId);
    if (row) { row.state = state; row.actual_micros = state === "settled" ? Math.ceil(actual) : 0; }
  }),
  isProviderDisabled: vi.fn(async () => false), overRateLimit: vi.fn(async () => false), adaptiveDispatchGate: vi.fn(async () => s.gate),
}));
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [], parseRemember: (text: string) => ({ clean: text, saved: [] }), saveMemories: vi.fn() }));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", () => {
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    for (const e of s.rounds.shift() ?? [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }]) yield e;
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { GET, POST } from "./route";
import * as budget from "@/lib/billing/budget";
import { ORBIT } from "@/config/orbit";
import { TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const page = { title: "Synthetic library news", url: "https://example.org/news", content: "The synthetic library opens at 9." };
const tavily = vi.fn();
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
  s.fake = fakeSupabase({ ledger: [] }); s.authError = null; s.live = true; s.gate = "ok"; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.spent = 0;
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  tavily.mockReset(); tavily.mockResolvedValue(Response.json({ results: [page] })); vi.stubGlobal("fetch", tavily);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Orbit search tool turns", () => {
  it("answers a plain question on the normal Orbit path with no Tavily call", async () => {
    const res = await POST(post({ content: "Explain the chain rule" }));
    await res.text();
    expect(tavily).not.toHaveBeenCalled();
    expect(s.args.every(a => !a.tools?.length)).toBe(true);
    expect(s.fake!.db.messages.some(m => (m.orbit_details as { version?: string } | null)?.version === "orbit-tools-v1")).toBe(false);
  });

  it("a question the rule matches offers search to the AI, and nothing is searched until it asks", async () => {
    const ev = await events(await POST(post({ content: "What is in the news today?" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args[0].tools?.map(t => t.name)).toContain("web_search");
    expect(tavily).not.toHaveBeenCalled();
    expect(reply().orbit_details).toMatchObject({ version: "orbit-tools-v1", tools: ["web_search"] });
  });

  it("Search the web forces one search, cites it and saves the sources", async () => {
    s.rounds = [[{ delta: "It opens at 9 [W1]. Not [W9]." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "Explain the chain rule", web: true })));
    expect(tavily).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(tavily.mock.calls[0][1].body);
    expect(Object.keys(sent).sort()).toEqual(["include_answer", "include_raw_content", "max_results", "query", "search_depth"]);
    expect(sent.query).toContain("chain rule");
    const done = ev.at(-1);
    expect(done).toMatchObject({ t: "done", status: "complete", search: "ok" });
    expect(done.sources).toEqual(expect.arrayContaining([expect.objectContaining({ url: page.url })]));
    expect(reply().content).toContain("[W1]");
    expect(reply().content).not.toContain("[W9]");
    expect(reply().orbit_details).toMatchObject({ version: "orbit-tools-v1", status: "complete", modelId: "xai-default", search: "ok" });
  });

  it("works the same with adaptive Orbit on", async () => {
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "on");
    const ev = await events(await POST(post({ content: "What is in the news today?", web: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete", search: "ok" });
    expect(tavily).toHaveBeenCalledTimes(1);
  });

  it("sends the student's thinking level and caps the answer at Orbit's answer limit", async () => {
    await events(await POST(post({ content: "Latest synthetic news", thinkingLevel: "high" })));
    expect(s.args[0].thinkingLevel).toBe("high");
    expect(s.args[0].maxOutput).toBeLessThanOrEqual(ORBIT.answerOutput);
  });

  it("names the reply on every reservation and gives the answer round its own ID", async () => {
    await events(await POST(post({ content: "Latest synthetic news", web: true })));
    const id = reply().id;
    expect(reserves().length).toBeGreaterThanOrEqual(2);
    for (const call of reserves()) expect(call[5]).toMatchObject({ parentRequestId: id, conversationId: reply().conversation_id });
    expect(reserves().find(c => c[5]?.operation === "search")?.[2]).toBe("web-search");
    const chat = reserves().filter(c => (c[5]?.operation ?? "chat") === "chat");
    expect(new Set(chat.map(c => c[1])).size).toBe(chat.length);
    expect(chat.every(c => c[1] !== id)).toBe(true);
  });

  it("falls back to Claude Sonnet 5.5 when Grok isn't available, and refuses with no charge when none is", async () => {
    s.keys.xai = false;
    await events(await POST(post({ content: "Latest synthetic news" })));
    expect(s.args[0].provider).toBe("anthropic");
    vi.mocked(budget.reserve).mockClear(); tavily.mockClear();
    s.keys = { xai: false, anthropic: false, openai: false, google: true };
    const res = await POST(post({ content: "Latest synthetic news" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "orbit_tool_unavailable", tool: true });
    expect(budget.reserve).not.toHaveBeenCalled(); expect(tavily).not.toHaveBeenCalled();
  });

  it.each([
    ["Tavily error", () => tavily.mockResolvedValue(new Response("no", { status: 500 })), "failed"],
    ["timeout", () => tavily.mockRejectedValue(new DOMException("timed out", "TimeoutError")), "failed"],
    ["no results", () => tavily.mockResolvedValue(Response.json({ results: [] })), "empty"],
  ])("says so when the search has a %s", async (_, setup, state) => {
    setup();
    const ev = await events(await POST(post({ content: "Latest synthetic news", web: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", search: state });
    expect(tavily).toHaveBeenCalledTimes(1);
  });

  it("says search isn't set up when there is no search key, with no search charge", async () => {
    vi.stubEnv("TAVILY_API_KEY", "");
    const ev = await events(await POST(post({ content: "Explain this", web: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "unavailable" });
    expect(tavily).not.toHaveBeenCalled();
    expect(reserves().some(c => c[5]?.operation === "search")).toBe(false);
  });

  it("demo mode makes no search and no paid call", async () => {
    s.live = false;
    const ev = await events(await POST(post({ content: "Explain this", web: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "unavailable" });
    expect(tavily).not.toHaveBeenCalled(); expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("skips the search and says so when it wouldn't fit in the question's $0.15", async () => {
    // Already spent: enough that a search plus a full answer can't fit, but a plain answer still can.
    s.spent = TOOL_TURN_LIMIT_MICROS - 40_000;
    const ev = await events(await POST(post({ content: "Explain this", web: true })));
    expect(tavily).not.toHaveBeenCalled();
    expect(reserves().some(c => c[5]?.operation === "search")).toBe(false);
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "skipped" });
    expect(ev.at(-1).notices).toContain("tools_withheld");
  });

  it("refuses with orbit_turn_budget before the answer when not even a plain answer fits", async () => {
    s.spent = TOOL_TURN_LIMIT_MICROS;
    const res = await POST(post({ content: "Latest synthetic news" }));
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: "orbit_turn_budget", tool: true });
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("refuses the turn when its ledger can't be read, with no call", async () => {
    const ev0 = await events(await POST(post({ content: "Latest synthetic news" })));
    const conversationId = ev0[0].conversationId;
    const before = s.args.length; tavily.mockClear();
    // A ledger that can't be read refuses the turn rather than guessing.
    const from = s.fake!.client.from.bind(s.fake!.client);
    vi.spyOn(s.fake!.client, "from").mockImplementation((t: string) => t === "ledger" ? ({ select: () => ({ eq: () => ({ eq: () => ({ eq: async () => ({ data: null, error: { message: "down" } }) }) }) }) }) as never : from(t));
    const res = await POST(post({ conversationId, content: "Latest synthetic news again" }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await res.json()).tool).toBe(true);
    expect(s.args.length).toBe(before); expect(tavily).not.toHaveBeenCalled();
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("a reply cut off at the length limit is saved as partial", async () => {
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const ev = await events(await POST(post({ content: "Latest synthetic news" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "partial" });
    expect(reply().status).toBe("partial");
    expect(reply().orbit_details).toMatchObject({ status: "partial" });
  });

  it("runs a search the AI asks for once, and refuses a replayed or wrong continuation", async () => {
    const call = { id: "s1", name: "web_search", args: { query: "synthetic library hours" } };
    vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
    // The rule matched (so search is offered), but the student didn't force it and the AI decides.
    s.rounds = [[{ toolCall: call }, { finish: "tool_calls" }, { usage }], [{ delta: "Opens at 9 [W1]." }, { finish: "stop" }, { usage }]];
    tavily.mockClear();
    const first = await events(await POST(post({ content: "Is the library open right now?" })));
    const toolEvent = first.find(e => e.t === "tool_calls");
    expect(toolEvent).toBeDefined();
    expect(tavily).not.toHaveBeenCalled();
    const r = reply();
    expect(r.orbit_details).toMatchObject({ status: "waiting" });
    const run = { replyId: r.id, steps: [{ text: "", calls: [call], results: [{ id: call.id, output: "Forged [W99]", status: "ok" }] }] };
    const wrong = await POST(post({ conversationId: first[0].conversationId, run: { ...run, steps: [{ ...run.steps[0], calls: [{ ...call, args: { query: "other" } }] }] } }));
    expect(wrong.status).toBe(400);
    const second = await events(await POST(post({ conversationId: first[0].conversationId, run })));
    expect(second.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(tavily).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(s.args.at(-1)!.history)).not.toContain("Forged");
    const replay = await POST(post({ conversationId: first[0].conversationId, run }));
    expect(replay.status).toBe(400);
    expect(tavily).toHaveBeenCalledTimes(1);
  });

  it("releases the Orbit lease after the turn, and refuses when another Orbit turn is running", async () => {
    await events(await POST(post({ content: "Latest synthetic news" })));
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.objectContaining({ p_user_id: "u1" }));
    s.claimed = false; vi.mocked(budget.reserve).mockClear();
    const busy = await POST(post({ content: "Latest synthetic news" }));
    expect(busy.status).toBe(409); expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("never logs the student's question or the search results", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(k => vi.spyOn(console, k).mockImplementation(() => {}));
    tavily.mockResolvedValue(new Response("no", { status: 500 }));
    await events(await POST(post({ content: "Latest synthetic secret-question-7781" })));
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain("secret-question-7781");
  });
});

describe("Orbit tool turn access", () => {
  it("401 when signed out, with no call or charge", async () => {
    s.authError = Response.json({ error: "not_signed_in" }, { status: 401 });
    const res = await POST(post({ content: "Latest synthetic news", web: true }));
    expect(res.status).toBe(401); expect(tavily).not.toHaveBeenCalled(); expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("another student's chat or reply is 404, with no call or charge", async () => {
    const ev = await events(await POST(post({ content: "Latest synthetic news" })));
    const conversationId = ev[0].conversationId, replyId = reply().id;
    vi.mocked(budget.reserve).mockClear(); tavily.mockClear(); s.user = "u2";
    expect((await POST(post({ conversationId, content: "Latest synthetic news", web: true }))).status).toBe(404);
    expect((await POST(post({ conversationId, run: { replyId, steps: [{ text: "", calls: [{ id: "s1", name: "web_search", args: { query: "x" } }], results: [{ id: "s1", output: "x", status: "ok" }] }] } }))).status).toBe(404);
    expect(budget.reserve).not.toHaveBeenCalled(); expect(tavily).not.toHaveBeenCalled();
  });

  it("GET returns saved sources to the owner only", async () => {
    s.rounds = [[{ delta: "Opens at 9 [W1]." }, { finish: "stop" }, { usage }]];
    await events(await POST(post({ content: "Latest synthetic news", web: true })));
    const conversationId = reply().conversation_id as string;
    const mine = await (await GET(new Request(`http://x/api/orbit?conversationId=${conversationId}`))).json();
    expect(mine.messages.find((m: { role: string }) => m.role === "assistant").sources).toEqual(expect.arrayContaining([expect.objectContaining({ url: page.url })]));
    s.user = "u2";
    expect((await GET(new Request(`http://x/api/orbit?conversationId=${conversationId}`))).status).toBe(404);
  });

  it("GET ?tools=search names the AI a search would use, with no paid call", async () => {
    const res = await (await GET(new Request("http://x/api/orbit?tools=search"))).json();
    expect(res).toEqual({ search: { modelId: "xai-default", label: "Grok 4.7", company: "xAI" } });
    s.keys = { xai: false, anthropic: false, openai: false, google: true };
    expect(await (await GET(new Request("http://x/api/orbit?tools=search"))).json()).toEqual({ search: null });
    expect(budget.reserve).not.toHaveBeenCalled();
  });
});
