// #146 PR 6: Orbit search tool turns through the shared chat engine. Mocked auth, database, ledger, lease, providers
// and Tavily (a fetch stub): no live model or search call, no money.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  authError: null as Response | null, live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gate: "ok" as string, claimed: true, rpc: vi.fn(), args: [] as { provider: string; maxOutput: number; thinkingLevel?: string; system?: string; tools?: { name: string }[]; history: { toolResults?: { output: string }[] }[] }[],
  // A round is the events one provider call streams. `fail` throws a ProviderError there; `beforeYield` runs before each event.
  rounds: [] as (StreamEvent | { fail: [code: string, status: number, started: boolean] })[][], user: "u1", spent: 0,
  beforeYield: null as ((index: number) => void) | null, deadlineMs: 240_000, waitlisted: false,
}));
vi.mock("@/config/orbit", async orig => {
  const real = await orig<typeof import("@/config/orbit")>();
  // Same config, with a deadline a test can shorten (the slow-search case).
  const adaptive = { ...real.ADAPTIVE_ORBIT };
  Object.defineProperty(adaptive, "deadlineMs", { get: () => s.deadlineMs });
  return { ...real, ADAPTIVE_ORBIT: adaptive };
});
// A waitlisted account goes through the real requireAppUser guard.
vi.mock("@/lib/auth/session", () => ({ getUserAccess: async () => ({ user: { id: s.user }, access: "waitlist" }) }));
vi.mock("@/lib/orbit/tool-budget", async orig => {
  const real = await orig<typeof import("@/lib/orbit/tool-budget")>();
  // The real ledger read, plus whatever this test says the turn has already spent.
  return { ...real, readTurnSpend: async (...a: Parameters<typeof real.readTurnSpend>) => { const t = await real.readTurnSpend(...a); return Object.freeze({ ...t, micros: t.micros + s.spent }); } };
});
vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/api", async orig => {
  const real = await orig<typeof import("@/lib/api")>();
  return { ...real, requireAppUser: async () => s.waitlisted ? real.requireAppUser() : s.authError ? { error: s.authError } : { user: { id: s.user }, supabase: s.fake!.client } };
});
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
vi.mock("@/lib/providers", async () => {
  const { ProviderError } = await import("@/lib/providers/types");
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    const round = s.rounds.shift() ?? [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
    for (const [i, e] of round.entries()) {
      s.beforeYield?.(i);
      if ("fail" in e) throw new ProviderError(e.fail[0] as never, e.fail[1], e.fail[2]);
      yield e;
    }
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { GET, POST } from "./route";
import * as budget from "@/lib/billing/budget";
import { ORBIT } from "@/config/orbit";
import { SEARCH_RESULT_TOKENS, TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";
import { CONTINUE_TEXT } from "@/components/orbit-chat";
import { CONTINUE_INSTRUCTION } from "@/lib/orbit/tool-route";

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
  s.beforeYield = null; s.deadlineMs = 240_000; s.waitlisted = false;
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
    expect(reply().orbit_details).toMatchObject({ status: "partial", finishReason: "length" });
  });

  it("GET after a length finish returns why it stopped inside orbit_details, so a reload shows the note and Continue", async () => {
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const ev = await events(await POST(post({ content: "Latest synthetic news" })));
    const got = await (await GET(new Request(`http://x/api/orbit?conversationId=${ev[0].conversationId}`))).json();
    const saved = got.messages.at(-1);
    expect(saved).toMatchObject({ role: "assistant", status: "partial", orbit_details: { status: "partial", finishReason: "length" } });
    expect(saved).not.toHaveProperty("finishReason"); // no new column: the reason lives in the saved details
  });

  it("a finished reply saves no finish reason", async () => {
    await events(await POST(post({ content: "Latest synthetic news" })));
    expect(reply().orbit_details).toMatchObject({ status: "complete" });
    expect(reply().orbit_details).not.toHaveProperty("finishReason");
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
    // web: true, so the failed search is the path being checked.
    const ev = await events(await POST(post({ content: "Latest synthetic secret-question-7781", web: true })));
    expect(tavily).toHaveBeenCalledTimes(1);
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "failed" });
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain("secret-question-7781");
  });
});

describe("Orbit tool turns: review round 1", () => {
  const call = { id: "s1", name: "web_search", args: { query: "synthetic library hours" } };
  const chatRows = () => (s.fake!.db.ledger ?? []).filter(r => r.operation === "chat");
  /** Round 1 asks for a search; the browser passes it on; round 2 answers. Returns both rounds' events. */
  async function searchRound(question = "Is the synthetic library open right now?") {
    const first = await events(await POST(post({ content: question })));
    const r = reply();
    const run = { replyId: r.id, steps: [{ text: "", calls: [call], results: [{ id: call.id, output: "Search requested. Await server-provided results.", status: "ok" }] }] };
    const second = await events(await POST(post({ conversationId: first[0].conversationId, run })));
    return { first, second };
  }

  it("Explain binary search stays on the plain Orbit path: no tool turn, no Tavily call", async () => {
    const res = await POST(post({ content: "Explain binary search" }));
    const text = await res.text();
    expect(text).not.toContain('"orbit":true');
    expect(tavily).not.toHaveBeenCalled();
    expect(s.args.every(a => !a.tools?.length)).toBe(true);
    expect(s.fake!.db.messages.some(m => (m.orbit_details as { version?: string } | null)?.version === "orbit-tools-v1")).toBe(false);
  });

  it("an AI-requested search sends the numbered results to the AI exactly once", async () => {
    s.rounds = [[{ toolCall: call }, { finish: "tool_calls" }, { usage }], [{ delta: "Opens at 9 [W1]." }, { finish: "stop" }, { usage }]];
    const { second } = await searchRound();
    expect(second.at(-1)).toMatchObject({ t: "done", status: "complete", search: "ok" });
    const sent = s.args.at(-1)!;
    const all = JSON.stringify({ system: sent.system, history: sent.history });
    expect(all.split(`[W1] ${page.title}`).length - 1).toBe(1);
    expect(sent.system).not.toContain("<web_results>");
    expect(sent.system).toContain("web_search tool result"); // the citation instructions stay
  });

  it("round 2 after a paid search is never bigger than round 1 kept room for, even with long results", async () => {
    const long = Array.from({ length: 5 }, (_, i) => ({ title: `Synthetic page ${i} `.repeat(15), url: `https://example.org/${"x".repeat(1_500)}/${i}`, content: "Synthetic text. ".repeat(400) }));
    tavily.mockResolvedValue(Response.json({ results: long }));
    s.rounds = [[{ toolCall: call }, { finish: "tool_calls" }, { usage }], [{ delta: "Done [W1]." }, { finish: "stop" }, { usage }]];
    const { second } = await searchRound();
    expect(second.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(second.at(-1).notices).toContain("results_shortened");
    const [round1, round2] = chatRows().map(r => (r.metadata as { inputEstimate: number }).inputEstimate);
    expect(round2).toBeLessThanOrEqual(round1 + SEARCH_RESULT_TOKENS);
  });

  it("streams the same tool details it saves (chip and unfinished text match a reload)", async () => {
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const ev = await events(await POST(post({ content: "Latest synthetic news" })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, details: { version: "orbit-tools-v1", status: "running", modelId: "xai-default" } });
    expect(ev.at(-1).details).toEqual(reply().orbit_details);
    expect(ev.at(-1).details).toMatchObject({ status: "partial" });
  });

  it("a rule-routed question in demo mode says search isn't available, with no search or charge", async () => {
    s.live = false;
    const ev = await events(await POST(post({ content: "What is in the news today?" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "unavailable" });
    expect(reply().orbit_details).toMatchObject({ search: "unavailable" });
    expect(tavily).not.toHaveBeenCalled(); expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("a rule-routed question with no search key says search isn't available and offers no search", async () => {
    vi.stubEnv("TAVILY_API_KEY", "");
    const ev = await events(await POST(post({ content: "What is in the news today?" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "unavailable" });
    expect(s.args[0].tools ?? []).toHaveLength(0);
    expect(s.args[0].system).toContain("web search isn't set up yet");
    expect(tavily).not.toHaveBeenCalled();
    expect(reserves().some(c => c[5]?.operation === "search")).toBe(false);
  });

  it("says Orbit answered without searching when the AI chose not to search", async () => {
    const ev = await events(await POST(post({ content: "What is in the news today?" })));
    expect(s.args[0].tools?.map(t => t.name)).toContain("web_search");
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete", search: "not_used" });
    expect(ev.at(-1).sources).toEqual([]);
    expect(reply().orbit_details).toMatchObject({ search: "not_used" });
    expect(tavily).not.toHaveBeenCalled();
  });

  it("Stop partway: the answer round is settled at real cost, the reply isn't complete and the lease is released", async () => {
    const stop = new AbortController();
    s.rounds = [[{ delta: "First part. " }, { delta: "Second part." }, { finish: "stop" }, { usage }]];
    s.beforeYield = i => { if (i === 1) stop.abort(); };
    const res = await POST(new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify({ content: "Latest synthetic news" }), signal: stop.signal }));
    await res.text().catch(() => "");
    expect(chatRows()).toHaveLength(1);
    expect(chatRows()[0]).toMatchObject({ state: "settled" });
    expect(Number(chatRows()[0].actual_micros)).toBeGreaterThan(0);
    expect(reply().status).toBe("partial");
    expect(String(reply().content).trim()).toBe("First part."); // what the student saw
    expect(reply().orbit_details).toMatchObject({ status: "partial" });
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("Stop with no usage reported leaves the answer round uncertain (full reservation), never complete", async () => {
    const stop = new AbortController();
    s.rounds = [[{ delta: "First part. " }, { delta: "Second part." }, { finish: "stop" }]];
    s.beforeYield = i => { if (i === 1) stop.abort(); };
    const res = await POST(new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify({ content: "Latest synthetic news" }), signal: stop.signal }));
    await res.text().catch(() => "");
    expect(chatRows()[0]).toMatchObject({ state: "uncertain" });
    expect(reply().status).not.toBe("complete");
  });

  it("a slow search past the deadline: the search is settled uncertain, no answer is reserved, the lease is released", async () => {
    s.deadlineMs = 60;
    tavily.mockImplementation((_url: string, init: { signal: AbortSignal }) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))));
    const res = await POST(post({ content: "Latest synthetic news", web: true }));
    expect(res.status).toBe(504);
    expect(await res.json()).toMatchObject({ error: "orbit_turn_timeout", tool: true });
    expect(tavily).toHaveBeenCalledTimes(1);
    const search = (s.fake!.db.ledger ?? []).find(r => r.operation === "search");
    expect(search).toMatchObject({ state: "uncertain" });
    expect(chatRows()).toHaveLength(0);
    expect(s.args).toHaveLength(0);
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("the chosen AI refusing before it starts: released, saved as failed, error sent, no second AI called", async () => {
    s.rounds = [[{ fail: ["rate_limited", 429, false] }]];
    const ev = await events(await POST(post({ content: "Latest synthetic news" })));
    expect(ev.at(-1)).toMatchObject({ t: "error", details: { status: "failed" } });
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(chatRows()[0]).toMatchObject({ state: "released" });
    expect(reply().status).toBe("error");
    expect(reply().orbit_details).toMatchObject({ status: "failed", modelId: "xai-default" });
  });

  it("the chosen AI failing mid-stream: uncertain, never complete, error sent, no second AI called", async () => {
    s.rounds = [[{ delta: "Part of an answer" }, { fail: ["unknown", 500, true] }]];
    const ev = await events(await POST(post({ content: "Latest synthetic news" })));
    expect(ev.at(-1)).toMatchObject({ t: "error" });
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(chatRows()[0]).toMatchObject({ state: "uncertain" });
    expect(reply().status).not.toBe("complete");
    expect(reply().orbit_details).toMatchObject({ status: "failed" });
  });

  it("an answer citing [W9] with one result saves and returns only the real source", async () => {
    s.rounds = [[{ delta: "It opens at 9 [W1]. Also see [W9]." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "Latest synthetic library hours", web: true })));
    const done = ev.at(-1);
    expect(done.content).not.toContain("[W9]");
    expect(done.sources).toHaveLength(1);
    expect(done.sources[0]).toMatchObject({ n: 1, url: page.url });
    expect(reply().content).not.toContain("[W9]");
    expect((reply().sources as { n: number }[]).map(x => x.n)).toEqual([1]);
  });

  it("Continue on a cut-off tool answer stays on the tool path with the same AI, with no new search", async () => {
    s.keys.xai = false; // Claude Sonnet 5.5 answers the first question
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "Latest synthetic news" })));
    expect(s.args[0].provider).toBe("anthropic");
    s.keys.xai = true; // Grok is back and would be first for a new question; Continue still stays on Claude
    const ev = await events(await POST(post({ conversationId: first[0].conversationId, content: CONTINUE_TEXT, continueReply: true, web: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "anthropic-default" });
    expect(s.args.at(-1)!.provider).toBe("anthropic");
    expect(s.args.at(-1)!.tools ?? []).toHaveLength(0);
    expect(tavily).not.toHaveBeenCalled();
    expect(reserves().some(c => ["orbit_plan", "orbit_vote"].includes(String(c[5]?.operation)))).toBe(false);
    expect(reply().orbit_details).toMatchObject({ modelId: "anthropic-default", status: "complete" });
  });

  it("Continue saves \"Continue\" as the student's message; only the AI gets the full instruction, unsaved", async () => {
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "Latest synthetic news" })));
    expect(s.args[0].system).not.toContain(CONTINUE_INSTRUCTION);
    await events(await POST(post({ conversationId: first[0].conversationId, content: CONTINUE_TEXT, continueReply: true })));
    expect(CONTINUE_TEXT).toBe("Continue");
    expect(s.args.at(-1)!.system).toContain(CONTINUE_INSTRUCTION);
    const users = s.fake!.db.messages.filter(m => m.role === "user");
    expect(users.at(-1)!.content).toBe("Continue");
    expect(s.fake!.db.messages.some(m => String(m.content).includes(CONTINUE_INSTRUCTION))).toBe(false);
    const got = await (await GET(new Request(`http://x/api/orbit?conversationId=${first[0].conversationId}`))).json();
    expect(got.messages.filter((m: { role: string }) => m.role === "user").at(-1).content).toBe("Continue");
  });

  it("Continue with any other text is refused before any call or charge", async () => {
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "Latest synthetic news" })));
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    const res = await POST(post({ conversationId: first[0].conversationId, content: CONTINUE_INSTRUCTION, continueReply: true }));
    expect(res.status).toBe(400);
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("Continue is refused when the same AI is gone, and when the last reply finished", async () => {
    s.keys.xai = false;
    s.rounds = [[{ delta: "Half an answer" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "Latest synthetic news" })));
    const conversationId = first[0].conversationId;
    s.keys.anthropic = false; vi.mocked(budget.reserve).mockClear(); s.args = [];
    const gone = await POST(post({ conversationId, content: CONTINUE_TEXT, continueReply: true }));
    expect(gone.status).toBe(503);
    expect(await gone.json()).toEqual({ error: "orbit_tool_unavailable", tool: true });
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
    s.keys.anthropic = true;
    await events(await POST(post({ conversationId, content: CONTINUE_TEXT, continueReply: true }))); // now complete
    const again = await POST(post({ conversationId, content: CONTINUE_TEXT, continueReply: true }));
    expect(again.status).toBe(400);
  });

  it("a waitlisted account's tool turn is refused (403) before any reservation, lease or Tavily call", async () => {
    s.waitlisted = true;
    const res = await POST(post({ content: "Latest synthetic news", web: true }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "waitlisted" });
    expect(budget.reserve).not.toHaveBeenCalled(); expect(tavily).not.toHaveBeenCalled();
    expect(s.rpc).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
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
