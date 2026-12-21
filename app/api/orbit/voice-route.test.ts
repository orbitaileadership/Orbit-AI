// #146 PR 9b: voice conversation in Orbit. One AI from ORBIT_TOOLS.voiceModels (Claude Haiku 5.5, then GPT-6 Luna)
// through the shared chat engine, at most VOICE_MAX_OUTPUT tokens, no tools, no thinking level. Mocked auth, database,
// ledger, lease, providers and Tavily (a fetch stub), same harness as tools-route.test.ts: no live call, no money.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  authError: null as Response | null, live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gates: {} as Record<string, string>, claimed: true, rpc: vi.fn(),
  args: [] as { provider: string; model: { id: string }; maxOutput: number; thinkingLevel?: string; system?: string; fast?: boolean; tools?: { name: string }[] }[],
  rounds: [] as (StreamEvent | { fail: [code: string, status: number, started: boolean] })[][], user: "u1", spent: 0,
  beforeYield: null as ((index: number) => void) | null, waitlisted: false,
}));
vi.mock("@/lib/auth/session", () => ({ getUserAccess: async () => ({ user: { id: s.user }, access: "waitlist" }) }));
vi.mock("@/lib/orbit/tool-budget", async orig => {
  const real = await orig<typeof import("@/lib/orbit/tool-budget")>();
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
  // A provider can be paused on its own (adaptiveDispatchGate "paused").
  isProviderDisabled: vi.fn(async () => false), overRateLimit: vi.fn(async () => false), adaptiveDispatchGate: vi.fn(async (p: string) => s.gates[p] ?? "ok"),
}));
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [], parseRemember: (text: string) => ({ clean: text, saved: [] }), saveMemories: vi.fn() }));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", async () => {
  const { ProviderError } = await import("@/lib/providers/types");
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    const round = s.rounds.shift() ?? [{ delta: "Synthetic spoken answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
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
import { getModel } from "@/config/models";
import { ORBIT, ORBIT_TOOLS } from "@/config/orbit";
import { reservationMicros } from "@/lib/chat/context";
import { VOICE_MAX_OUTPUT } from "@/lib/chat/turn";
import { TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";
import { VOICE_PROMPT } from "@/lib/chat/context";
import { CONTINUE_TEXT } from "@/components/orbit-chat";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const page = { title: "Synthetic library news", url: "https://example.org/news", content: "The synthetic library opens at 9." };
const tavily = vi.fn();
const post = (body: object, signal?: AbortSignal) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body), ...(signal ? { signal } : {}) });
const get = (q: string) => GET(new Request(`http://x/api/orbit?${q}`));
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;
const chatRows = () => (s.fake!.db.ledger ?? []).filter(r => r.operation === "chat");
const claims = () => s.rpc.mock.calls.filter(c => c[0] === "claim_orbit_turn");
/** Nothing saved, reserved, leased or called. */
function nothingHappened() {
  expect(s.fake!.db.messages).toHaveLength(0);
  expect(budget.reserve).not.toHaveBeenCalled();
  expect(claims()).toHaveLength(0);
  expect(s.args).toHaveLength(0);
}
const chat = (o: Record<string, unknown> = {}) => {
  const id = crypto.randomUUID();
  s.fake!.db.conversations.push({ id, user_id: "u1", orbit_mode: true, mode: "chat", study_config: null, quiz_state: null, project_id: null, section_folder_id: null, section_unavailable: false, course_only: false, title: "Synthetic chat", summary: null, summary_upto: null, provider: "openai", ...o });
  return id;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
  s.fake = fakeSupabase({ ledger: [] }); s.authError = null; s.live = true; s.gates = {}; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.spent = 0;
  s.beforeYield = null; s.waitlisted = false;
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  tavily.mockReset(); tavily.mockResolvedValue(Response.json({ results: [page] })); vi.stubGlobal("fetch", tavily);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("C. voice conversation: one AI from the voice order", () => {
  it.each(["off", "on"])("a voice turn goes to Claude Haiku 5.5 on the tool path (adaptive %s), with no voting or planner", async adaptive => {
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", adaptive);
    const ev = await events(await POST(post({ content: "What is osmosis?", voice: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "anthropic-haiku-5-5" });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(reserves().some(c => ["orbit_plan", "orbit_vote", "orbit_specialist", "orbit_task"].includes(String(c[5]?.operation)))).toBe(false);
    expect(reply()).toMatchObject({ model_id: "anthropic-haiku-5-5", orbit_details: { version: ORBIT_TOOLS.version, modelId: "anthropic-haiku-5-5", status: "complete" } });
    // Saved as text in the chat: the heard question and the answer.
    expect(s.fake!.db.messages.find(m => m.role === "user")!.content).toBe("What is osmosis?");
  });

  it("Haiku paused → GPT-6 Luna; both unavailable → 503 orbit_tool_unavailable with nothing saved, leased or charged", async () => {
    s.gates.anthropic = "paused";
    const ev = await events(await POST(post({ content: "What is osmosis?", voice: true })));
    expect(ev[0]).toMatchObject({ modelId: "openai-luna" });
    expect(s.args.map(a => a.provider)).toEqual(["openai"]);
    s.fake = fakeSupabase({ ledger: [] }); s.args = []; vi.mocked(budget.reserve).mockClear(); s.rpc.mockClear();
    s.keys.openai = false;
    const res = await POST(post({ content: "What is osmosis?", voice: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "orbit_tool_unavailable", tool: true });
    nothingHappened();
    expect(s.fake.db.conversations).toHaveLength(0);
  });

  it("never uses the search or page-reader AIs, even when they are available and the chat has a scanned PDF", async () => {
    const conversationId = chat();
    s.fake!.db.files.push({ id: crypto.randomUUID(), user_id: "u1", name: "scan.pdf", kind: "document", status: "needs_ocr", mime: "application/pdf", visual_pages: [1], project_id: null, conversation_id: conversationId, storage_path: "u1/x/file", char_count: 0, page_count: 1, size_bytes: 10 });
    const res = await POST(post({ content: "What does page 1 say?", voice: true, conversationId }));
    const ev = await events(res);
    expect(ev[0]).toMatchObject({ modelId: "anthropic-haiku-5-5" });
  });

  it("ignores the thinking level: Haiku still answers and no level reaches the adapter; an invalid one is still 400", async () => {
    const ev = await events(await POST(post({ content: "What is osmosis?", voice: true, thinkingLevel: "high" })));
    expect(ev[0]).toMatchObject({ modelId: "anthropic-haiku-5-5" });
    expect(s.args[0].thinkingLevel).toBeUndefined();
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    const bad = await POST(post({ content: "What is osmosis?", voice: true, thinkingLevel: "extreme" }));
    expect(bad.status).toBe(400);
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("answers in at most 1,200 tokens, with no tools, VOICE_PROMPT and fast, and the reservation is sized at 1,200", async () => {
    await events(await POST(post({ content: "What is osmosis?", voice: true })));
    const haiku = getModel("anthropic-haiku-5-5")!;
    expect(VOICE_MAX_OUTPUT).toBe(1_200);
    expect(s.args[0].maxOutput).toBe(Math.min(haiku.maxOutputTokens, ORBIT.answerOutput, VOICE_MAX_OUTPUT));
    expect(s.args[0].tools ?? []).toHaveLength(0);
    expect(s.args[0].fast).toBe(true);
    expect(s.args[0].system).toContain(VOICE_PROMPT);
    const answer = reserves().find(c => c[5]?.operation === "chat")!;
    const input = (answer[5] as { inputEstimate: number }).inputEstimate;
    expect(answer[4]).toBe(reservationMicros(haiku, input, VOICE_MAX_OUTPUT));
    // Every paid call names the reply.
    expect((answer[5] as { parentRequestId: string }).parentRequestId).toBe(reply().id);
  });

  it("a non-voice tool turn still gets 4,000 tokens and the student's thinking level", async () => {
    await events(await POST(post({ content: "Latest synthetic news", web: true, thinkingLevel: "high" })));
    expect(s.args[0].thinkingLevel).toBe("high");
    expect(s.args[0].maxOutput).toBe(Math.min(getModel("xai-default")!.maxOutputTokens, ORBIT.answerOutput));
    expect(s.args[0].fast).toBeFalsy();
  });

  it("is refused before reserve when it doesn't fit the turn's $0.15 (orbit_turn_budget)", async () => {
    s.spent = TOOL_TURN_LIMIT_MICROS;
    const res = await POST(post({ content: "What is osmosis?", voice: true }));
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: "orbit_turn_budget", tool: true });
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("searches once, only with Search the web on, under the reply's ID, then answers on the voice AI", async () => {
    await events(await POST(post({ content: "What's in the synthetic news today?", voice: true })));
    expect(tavily).not.toHaveBeenCalled();
    s.fake = fakeSupabase({ ledger: [] }); s.args = []; vi.mocked(budget.reserve).mockClear();
    const ev = await events(await POST(post({ content: "What's in the synthetic news today?", voice: true, web: true })));
    expect(tavily).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(tavily.mock.calls[0][1].body)).query).not.toContain("u1");
    expect(ev[0]).toMatchObject({ modelId: "anthropic-haiku-5-5" });
    const search = reserves().find(c => c[5]?.operation === "search")!;
    expect((search[5] as { parentRequestId: string }).parentRequestId).toBe(reply().id);
    expect(s.args).toHaveLength(1);
    expect(ev.at(-1)).toMatchObject({ t: "done", search: "ok" });
  });

  it("a cut-off voice answer is saved as partial, never complete", async () => {
    s.rounds = [[{ delta: "Half a spoken answer" }, { finish: "length" }, { usage }]];
    const ev = await events(await POST(post({ content: "What is osmosis?", voice: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "partial" });
    expect(reply()).toMatchObject({ status: "partial", orbit_details: { status: "partial", finishReason: "length" } });
  });

  it("decision 1: Continue on a cut-off voice reply stays on Haiku as a text turn at 4,000 tokens, never swapped", async () => {
    s.rounds = [[{ delta: "Half a spoken answer" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "What is osmosis?", voice: true })));
    const conversationId = first[0].conversationId;
    const ev = await events(await POST(post({ conversationId, content: CONTINUE_TEXT, continueReply: true, thinkingLevel: "medium" })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "anthropic-haiku-5-5" });
    expect(s.args.at(-1)!.maxOutput).toBe(Math.min(getModel("anthropic-haiku-5-5")!.maxOutputTokens, ORBIT.answerOutput));
    expect(s.args.at(-1)!.fast).toBeFalsy();
    expect(s.args.at(-1)!.thinkingLevel).toBeUndefined();
    // Haiku gone: refused, not swapped to Luna.
    s.rounds = [[{ delta: "Half again" }, { finish: "length" }, { usage }]];
    await events(await POST(post({ content: "And diffusion?", voice: true, conversationId })));
    s.keys.anthropic = false; s.args = [];
    const gone = await POST(post({ conversationId, content: CONTINUE_TEXT, continueReply: true }));
    expect(gone.status).toBe(503);
    expect(await gone.json()).toEqual({ error: "orbit_tool_unavailable", tool: true });
    expect(s.args).toHaveLength(0);
  });

  it("the AI failing after it starts: never complete, no second AI called", async () => {
    s.rounds = [[{ delta: "Part of an answer" }, { fail: ["unknown", 500, true] }]];
    const ev = await events(await POST(post({ content: "What is osmosis?", voice: true })));
    expect(ev.at(-1)).toMatchObject({ t: "error" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(chatRows()[0]).toMatchObject({ state: "uncertain" });
    expect(reply().status).not.toBe("complete");
  });

  it("Stop partway: the answer round is settled at real cost and saved as partial, and the lease is released", async () => {
    const stop = new AbortController();
    s.rounds = [[{ delta: "First part. " }, { delta: "Second part." }, { finish: "stop" }, { usage }]];
    s.beforeYield = i => { if (i === 1) stop.abort(); };
    const res = await POST(post({ content: "What is osmosis?", voice: true }, stop.signal));
    await res.text().catch(() => "");
    expect(chatRows()[0]).toMatchObject({ state: "settled" });
    expect(reply().status).toBe("partial");
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("takes and releases the Orbit lease; a second utterance while one runs is orbit_busy with nothing reserved", async () => {
    await events(await POST(post({ content: "What is osmosis?", voice: true })));
    expect(claims()).toHaveLength(1);
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.objectContaining({ p_user_id: "u1" }));
    s.claimed = false; vi.mocked(budget.reserve).mockClear();
    const busy = await POST(post({ content: "And diffusion?", voice: true }));
    expect(busy.status).toBe(409);
    expect(await busy.json()).toEqual({ error: "orbit_busy", tool: true });
    expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("the first utterance creates the chat in the chosen course; the next goes to that chat", async () => {
    const course = crypto.randomUUID();
    s.fake!.db.projects.push({ id: course, user_id: "u1", name: "Synthetic Biology 101", instructions: "" });
    const first = await events(await POST(post({ content: "What is osmosis?", voice: true, projectId: course })));
    const conversationId = first[0].conversationId;
    expect(s.fake!.db.conversations.find(c => c.id === conversationId)).toMatchObject({ project_id: course, orbit_mode: true });
    await events(await POST(post({ content: "And diffusion?", voice: true, conversationId })));
    expect(s.fake!.db.conversations).toHaveLength(1);
    expect(s.fake!.db.messages.filter(m => m.conversation_id === conversationId)).toHaveLength(4);
  });

  it("never logs what was heard", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(k => vi.spyOn(console, k).mockImplementation(() => {}));
    s.rounds = [[{ delta: "Part" }, { fail: ["unknown", 500, true] }]];
    await events(await POST(post({ content: "synthetic-heard-question-4417", voice: true })));
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain("synthetic-heard-question-4417");
  });
});

describe("C. strict request rules: refused before anything is saved, leased or charged", () => {
  it.each([
    ["voice is a string", { content: "Hi", voice: "yes" }],
    ["voice is a number", { content: "Hi", voice: 1 }],
    ["voice with continueReply", { content: CONTINUE_TEXT, voice: true, continueReply: true }],
    ["voice with continueReply false", { content: "Hi", voice: true, continueReply: false }],
    ["voice with new files", { content: "Hi", voice: true, attachmentIds: [crypto.randomUUID()] }],
    ["voice with no files array", { content: "Hi", voice: true, attachmentIds: [] }],
    ["voice starting a quiz", { content: "Hi", voice: true, startQuiz: true }],
    ["voice with nothing heard", { content: "  ", voice: true }],
    ["voice with web not a boolean", { content: "Hi", voice: true, web: "on" }],
  ])("%s → 400", async (_, body) => {
    const conversationId = chat();
    const res = await POST(post({ conversationId, ...body }));
    expect(res.status).toBe(400);
    nothingHappened();
  });

  it("decision 2: a quiz chat refuses voice with 409 voice_quiz_chat, and never falls to the voting path", async () => {
    const conversationId = chat({ mode: "quiz" });
    const res = await POST(post({ conversationId, content: "What is osmosis?", voice: true }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "voice_quiz_chat", tool: true });
    nothingHappened();
  });

  it("another student's chat, a four-AI chat or a missing chat → 404; another student's course → 404", async () => {
    const theirs = chat({ user_id: "u2" }), fourAI = chat({ orbit_mode: false });
    for (const conversationId of [theirs, fourAI, crypto.randomUUID()]) {
      const res = await POST(post({ conversationId, content: "What is osmosis?", voice: true }));
      expect(res.status).toBe(404);
    }
    const course = crypto.randomUUID();
    s.fake!.db.projects.push({ id: course, user_id: "u2", name: "Their course", instructions: "" });
    expect((await POST(post({ projectId: course, content: "What is osmosis?", voice: true }))).status).toBe(404);
    nothingHappened();
  });

  it("401 signed out, 403 waitlisted, 503 with Orbit off: nothing saved or charged", async () => {
    s.authError = Response.json({ error: "not_signed_in" }, { status: 401 });
    expect((await POST(post({ content: "Hi", voice: true }))).status).toBe(401);
    s.authError = null; s.waitlisted = true;
    expect((await POST(post({ content: "Hi", voice: true }))).status).toBe(403);
    s.waitlisted = false; vi.stubEnv("ORBIT_MODE_ENABLED", "off");
    expect((await POST(post({ content: "Hi", voice: true }))).status).toBe(503);
    nothingHappened();
  });
});

describe("C. GET ?tools=voice names the AI before the student speaks", () => {
  it("Haiku, then Luna when Haiku is paused, then none; no paid call", async () => {
    expect(await (await get("tools=voice")).json()).toEqual({ voice: { modelId: "anthropic-haiku-5-5", label: "Claude Haiku 5.5", company: "Anthropic" }, quiz: false });
    s.gates.anthropic = "paused";
    expect((await (await get("tools=voice")).json()).voice).toMatchObject({ modelId: "openai-luna", label: "GPT-6 Luna", company: "OpenAI" });
    s.keys.openai = false;
    expect((await (await get("tools=voice")).json()).voice).toBeNull();
    expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0); expect(tavily).not.toHaveBeenCalled();
  });

  it("says when a saved chat is a quiz chat, for its owner only", async () => {
    const quiz = chat({ mode: "quiz" }), plain = chat(), theirs = chat({ user_id: "u2" });
    expect((await (await get(`tools=voice&conversationId=${quiz}`)).json()).quiz).toBe(true);
    expect((await (await get(`tools=voice&conversationId=${plain}`)).json()).quiz).toBe(false);
    expect((await get(`tools=voice&conversationId=${theirs}`)).status).toBe(404);
    expect((await get("tools=voice&conversationId=not-a-uuid")).status).toBe(400);
  });

  it("401 signed out, 403 waitlisted, 503 with Orbit off", async () => {
    s.authError = Response.json({ error: "not_signed_in" }, { status: 401 });
    expect((await get("tools=voice")).status).toBe(401);
    s.authError = null; s.waitlisted = true;
    expect((await get("tools=voice")).status).toBe(403);
    s.waitlisted = false; vi.stubEnv("ORBIT_MODE_ENABLED", "off");
    expect((await get("tools=voice")).status).toBe(503);
  });
});
