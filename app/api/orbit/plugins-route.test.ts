// #146 PR 8b: plugins, skills and Add from apps in Orbit tool turns, through the shared chat engine. Mocked auth,
// database, ledger, lease, providers and Tavily (a fetch stub): no live model, plugin or search call, no money.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  authError: null as Response | null, live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gate: "ok" as string, claimed: true, rpc: vi.fn(), args: [] as { provider: string; maxOutput: number; thinkingLevel?: string; system?: string; tools?: { name: string }[]; toolChoice?: string; history: { role?: string; content?: string; toolResults?: { output: string }[] }[]; signal?: AbortSignal }[],
  // A round is the events one provider call streams. `fail` throws a ProviderError there; `beforeYield` runs before each event.
  // `hang` waits until the request's deadline signal fires (a slow provider), then throws what the signal says.
  rounds: [] as (StreamEvent | { fail: [code: string, status: number, started: boolean] } | { hang: true })[][], user: "u1", spent: 0,
  beforeYield: null as ((index: number) => void) | null, deadlineMs: 240_000, waitlisted: false, memory: false,
  // Which turn-spend read fails (1 = the first in a request); 0 = none.
  spendReads: 0, spendFailAt: 0,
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
  return { ...real, readTurnSpend: async (...a: Parameters<typeof real.readTurnSpend>) => { if (++s.spendReads === s.spendFailAt) throw new Error("synthetic ledger outage"); const t = await real.readTurnSpend(...a); return Object.freeze({ ...t, micros: t.micros + s.spent }); } };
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
// Memory on (s.memory): a [[remember: …]] line in the answer is a memory the engine would save.
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: s.memory ? { memory_enabled: true } : null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [],
  parseRemember: (text: string) => { const m = /\[\[remember: ([^\]]+)\]\]/.exec(text); return { clean: text.replace(/\[\[remember: [^\]]+\]\]/g, "").trim(), saved: m ? [m[1]] : [] }; }, saveMemories: vi.fn(async () => []) }));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", async () => {
  const { ProviderError } = await import("@/lib/providers/types");
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    const round = s.rounds.shift() ?? [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
    for (const [i, e] of round.entries()) {
      s.beforeYield?.(i);
      if ("fail" in e) throw new ProviderError(e.fail[0] as never, e.fail[1], e.fail[2]);
      if ("hang" in e) { const signal = args.signal!; await new Promise((_, reject) => signal.aborted ? reject(signal.reason) : signal.addEventListener("abort", () => reject(signal.reason), { once: true })); continue; }
      yield e;
    }
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { GET, POST } from "./route";
import * as budget from "@/lib/billing/budget";
import * as personal from "@/lib/profile/personal";
import { callHash, roundRequestId } from "@/lib/chat/turn";
import { parseToolDetails } from "@/lib/orbit/details";
import { FOLDER_TOOLS } from "@/lib/folder/tools";
import { TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";
import { reservationMicros } from "@/lib/chat/context";
import { getModel, PROVIDERS } from "@/config/models";
import { ORBIT } from "@/config/orbit";
import { PLUGIN_BY_ID } from "@/lib/plugins/catalog";
import { SKILL_LIMITS } from "@/lib/plugins/skills";
import { APP_FILES_MARKER } from "@/lib/chat/turn";
import { streamedToolDetails, usedApps as screenUsedApps } from "@/components/orbit-chat";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const page = { title: "Synthetic library news", url: "https://example.org/news", content: "The synthetic library opens at 9." };
const tavily = vi.fn();
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;
const names = (i: number) => (s.args[i]?.tools ?? []).map(t => t.name);
const claims = () => s.rpc.mock.calls.filter(c => c[0] === "claim_orbit_turn").length;

const asks = (...calls: object[]) => [{ delta: "Let me check." }, ...calls.map(toolCall => ({ toolCall })), { usage }] as StreamEvent[];
const answer = (text = "The mean is 4.") => [{ delta: text }, { finish: "stop" }, { usage }] as StreamEvent[];
const result = (c: { id: string; name: string }, output = "4.0") => ({ id: c.id, name: c.name, output, status: "ok" });
const step = (calls: { id: string; name: string; args: object; meta?: object }[], text = "Let me check.") => ({ text, calls, results: calls.map(c => result(c)) });

/** Round 1 of a Python (or folder) turn that ends waiting for the given calls. */
async function firstRound(body: object, ...calls: { id: string; name: string; args: object }[]) {
  s.rounds = [asks(...calls)];
  const ev = await events(await POST(post({ content: "Work out the mean of 3, 4 and 5", ...body })));
  return { ev, chat: reply().conversation_id as string, replyId: reply().id as string };
}
const noCharge = (providerCalls: number) => { expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(providerCalls); };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
  s.fake = fakeSupabase({ ledger: [] }); s.authError = null; s.live = true; s.gate = "ok"; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.spent = 0;
  s.beforeYield = null; s.deadlineMs = 240_000; s.waitlisted = false; s.memory = false; s.spendReads = 0; s.spendFailAt = 0;
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  tavily.mockReset(); tavily.mockResolvedValue(Response.json({ results: [page] })); vi.stubGlobal("fetch", tavily);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const gh = { id: "call_gh_1", name: "github_my_repos", args: {} };
const notion = { id: "call_no_1", name: "notion_search", args: { query: "notes" } };
const skill = { name: "Synthetic tables", description: "When asked for a summary", instructions: "SYNTHETIC-SKILL: answer with a table." };
const toolNames = (id: string) => (PLUGIN_BY_ID.get(id as never)?.tools ?? []).map(t => t.name);
// Four legacy votes (Google votes first, then the other three in PROVIDERS order; each nominates Grok, and Grok
// nominates Claude), then the lead's answer.
const vote = (nominee: string) => [{ delta: JSON.stringify({ nominee, collaborate: false, specialist: null }) }, { finish: "stop" }, { usage }] as StreamEvent[];
const votes = () => [vote("xai"), ...PROVIDERS.filter(p => p !== "google").map(p => vote(p === "xai" ? "anthropic" : "xai")), answer("Osmosis is water moving across a membrane.")];
const systems = () => s.args.map(a => a.system ?? "").join("\n");
async function pluginChat(extra: object = {}) {
  s.rounds = [answer("Your repositories are listed.")];
  await events(await POST(post({ content: "Which repositories do I have?", plugins: ["github"], ...extra })));
  return reply().conversation_id as string;
}

describe("choosing a plugin (items 16, 59, 60)", () => {
  it("a switched-on plugin alone adds nothing: a message the suggestion rule matches, sent without a choice, is plain", async () => {
    const text = await (await POST(post({ content: "What's due this week on my calendar?" }))).text();
    expect(text).not.toContain('"orbit":true');
    expect(s.args.every(a => !a.tools?.length)).toBe(true);
    expect(budget.reserve).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.anything(), expect.anything(), expect.objectContaining({ operation: "chat" }));
  });
  it("a YouTube link with no tool chosen stays a plain Orbit turn, with no Google call", async () => {
    const text = await (await POST(post({ content: "Summarize https://youtu.be/synthetic123" }))).text();
    expect(text).not.toContain('"orbit":true');
    expect(s.args.every(a => !a.tools?.length)).toBe(true);
  });
  it.each([
    ["Wolfram and YouTube", ["wolfram", "youtube"]],
    ["an unknown plugin", ["calculator"]],
    ["a repeated plugin", ["github", "github"]],
    ["not a list", "github"],
  ])("refuses %s before anything is read, saved or charged", async (_, plugins) => {
    const res = await POST(post({ content: "Help me", plugins }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_request", tool: true });
    noCharge(0); expect(claims()).toBe(0); expect(s.fake!.db.messages).toHaveLength(0);
  });
  it("refuses an @mention of a plugin that wasn't chosen, and files from apps that aren't on the message", async () => {
    for (const body of [{ plugins: ["github"], mentions: ["notion"] }, { mentions: ["github"] }, { appFiles: [crypto.randomUUID()] }]) {
      const res = await POST(post({ content: "Help me", ...body }));
      expect(res.status).toBe(400);
    }
    noCharge(0);
  });
  it("a chosen plugin makes a tool turn that offers only its tools (from the catalog): never search, never another plugin", async () => {
    const { ev, replyId } = await firstRound({ plugins: ["github"], mentions: ["github"] }, gh);
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(names(0).sort()).toEqual(toolNames("github").sort());
    expect(names(0)).not.toContain("web_search");
    expect(s.args[0].system).toContain("The student connected these apps: GitHub");
    expect(ev.at(-1)).toMatchObject({ t: "tool_calls", replyId, calls: [expect.objectContaining({ name: gh.name })] });
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ status: "waiting", tools: ["plugin"], plugins: ["github"], waiting: [{ id: gh.id, name: gh.name, argsHash: callHash(gh) }] });
    expect(reserves()).toHaveLength(1);
  });
  it("plugins with the folder offer exactly both; with Search the web the server searches once and the AI gets no search tool", async () => {
    s.rounds = [answer()];
    await events(await POST(post({ content: "Compare my notes with my repositories", plugins: ["github"], folder: { name: "Synthetic notes" } })));
    expect(names(0).sort()).toEqual([...toolNames("github"), ...FOLDER_TOOLS.map(t => t.name)].sort());
    s.rounds = [answer()]; s.args = [];
    await events(await POST(post({ content: "Latest synthetic osmosis research", plugins: ["wikipedia"], web: true })));
    expect(tavily).toHaveBeenCalledTimes(1);
    expect(names(0)).toEqual(toolNames("wikipedia"));
    expect(reply().orbit_details).toMatchObject({ tools: ["web_search", "plugin"], plugins: ["wikipedia"] });
  });
  it("an AI call to a plugin that wasn't chosen is not kept (the reply never waits for it)", async () => {
    s.rounds = [asks(notion), answer()];
    const ev = await events(await POST(post({ content: "Search my notes", plugins: ["github"] })));
    expect(ev.some(e => e.t === "tool_calls")).toBe(false);
  });
  it("with no room for tools, none are offered, the AI is told it named GitHub, and the answer completes", async () => {
    s.keys.xai = false; // Claude Sonnet 5.5
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(getModel("anthropic-default")!, 12_000, ORBIT.answerOutput);
    const ev = await events(await POST(post({ content: "Which repositories do I have?", plugins: ["github"] })));
    expect(names(0)).toEqual([]);
    expect(s.args[0].system).toContain("The student turned on GitHub");
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(reply().orbit_details).toMatchObject({ notices: expect.arrayContaining(["tools_withheld"]), plugins: ["github"] });
  });
});

describe("a plugin round (items 58, 63)", () => {
  it("round 2 continues the same reply on the same AI with the plugin's result, under 8a's checks", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    s.rounds = [answer("You have two synthetic repositories.")];
    const done = await events(await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([gh])] } })));
    expect(done.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args[1].provider).toBe(s.args[0].provider);
    expect(names(1).sort()).toEqual(toolNames("github").sort());
    expect(reserves().map(c => c[1])).toEqual([roundRequestId(replyId, 1), roundRequestId(replyId, 2)]);
  });
  it.each([
    ["adds a plugin the turn didn't choose", { plugins: ["github", "notion"] }],
    ["drops the turn's plugin", {}],
    ["swaps the plugin", { plugins: ["notion"] }],
    ["carries an @mention", { plugins: ["github"], mentions: ["github"] }],
    ["carries files from apps", { plugins: ["github"], appFiles: [crypto.randomUUID()] }],
  ])("refuses a round that %s: no lease, reservation, provider call or write", async (_, extra) => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    vi.mocked(budget.reserve).mockClear(); s.rpc.mockClear(); s.args = [];
    const before = JSON.stringify(reply());
    const res = await POST(post({ conversationId: chat, run: { replyId, steps: [step([gh])] }, ...extra }));
    expect(res.status).toBe(400);
    noCharge(0); expect(claims()).toBe(0); expect(JSON.stringify(reply())).toBe(before);
  });
  it("refuses a round answering a call the reply didn't ask for, and a replayed round", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    const forged = await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([{ ...gh, args: { owner: "other" } }])] } }));
    expect(forged.status).toBe(400);
    s.rounds = [answer()];
    await events(await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([gh])] } })));
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    const replay = await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([gh])] } }));
    expect(replay.status).toBe(400);
    noCharge(0);
  });
  it("a failing plugin round logs nothing from the student's message or the plugin's result (item 30)", async () => {
    const logs = [vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {}), vi.spyOn(console, "log").mockImplementation(() => {})];
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    s.rounds = [[{ fail: ["provider_error", 500, false] }]];
    const secret = "SYNTHETIC-PRIVATE-REPO-LIST";
    await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [{ ...step([gh]), results: [result(gh, secret)] }] } })).then(r => r.text());
    for (const spy of logs) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(secret);
      expect(JSON.stringify(spy.mock.calls)).not.toContain("Work out the mean");
      spy.mockRestore();
    }
  });
  it("Continue doesn't re-offer plugins: Continue with plugins is refused", async () => {
    const chat = await pluginChat();
    const res = await POST(post({ content: "Continue", continueReply: true, conversationId: chat, plugins: ["github"] }));
    expect(res.status).toBe(400);
  });
});

describe("plugin and app chats (items 25, 26, 61, 62)", () => {
  it("a later plain-looking question in a plugin chat takes the tool path (one AI) with no plugin offered", async () => {
    const chat = await pluginChat();
    const ev = await events(await POST(post({ content: "Thanks, and what is osmosis?", conversationId: chat })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(names(1)).toEqual([]);
  });
  it("GET says the chat has used plugins; a plain chat hasn't", async () => {
    const chat = await pluginChat();
    expect((await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json()).usedApps).toBe(true);
    s.rounds = [answer()];
    await events(await POST(post({ content: "Latest synthetic news", web: true })));
    const other = reply().conversation_id as string;
    expect((await (await GET(new Request(`http://x/api/orbit?conversationId=${other}`))).json()).usedApps).toBe(false);
  });
  it("a long chat whose plugin reply is past the first 1,000 replies is still a plugin chat (one AI, no memory)", async () => {
    s.memory = true;
    const chat = await pluginChat();
    const older = Array.from({ length: 1_000 }, (_, i) => ({ id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq: -2_000 + i, role: "assistant", kind: "text", content: `Synthetic reply ${i}`, status: "complete", attachment_ids: [], orbit_details: null }));
    s.fake = fakeSupabase({ ...s.fake!.db, messages: [...older, ...s.fake!.db.messages] }, { messages: 1_000 });
    s.rounds = [answer("Sure. [[remember: Synthetic student studies biology]]")];
    const ev = await events(await POST(post({ content: "And osmosis?", conversationId: chat })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(personal.saveMemories).not.toHaveBeenCalled();
  });
  it("refuses the turn when the plugin check can't be read, rather than voting", async () => {
    const chat = await pluginChat();
    s.fake = fakeSupabase({ ...s.fake!.db }, {}, { missingColumns: ["orbit_details"] });
    const res = await POST(post({ content: "And osmosis?", conversationId: chat }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "load_failed", tool: true });
  });
  it("saves no memory from a plugin chat, on the plugin turn or later", async () => {
    s.memory = true;
    const chat = await pluginChat();
    s.rounds = [answer("Sure. [[remember: Synthetic student studies biology]]")];
    await events(await POST(post({ content: "And osmosis?", conversationId: chat })));
    s.rounds = [answer("Listed. [[remember: Synthetic student likes tables]]")];
    await events(await POST(post({ content: "List my repositories", plugins: ["github"] })));
    expect(personal.saveMemories).not.toHaveBeenCalled();
  });
  it("D5: files from Add from apps are an app use: one AI, no memory, and the chat stays private; other files keep today's rule", async () => {
    s.memory = true;
    const file = (id: string) => ({ id, user_id: "u1", name: "synthetic.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 40, page_count: 1, size_bytes: 40,
      conversation_id: null, project_id: null, storage_path: `u1/${id}`, text_content: "Synthetic notes about osmosis.", created_at: new Date().toISOString() });
    const a = crypto.randomUUID(), b = crypto.randomUUID();
    s.fake!.db.files.push(file(a), file(b));
    s.rounds = [answer("Done. [[remember: Synthetic student likes osmosis]]")];
    await events(await POST(post({ content: "Summarize this", attachmentIds: [a], appFiles: [a] })));
    expect(personal.saveMemories).not.toHaveBeenCalled();
    expect(reply().orbit_details).toMatchObject({ tools: ["app"] });
    const chat = reply().conversation_id as string;
    expect((await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json()).usedApps).toBe(true);
    s.rounds = [answer("Done. [[remember: Synthetic student likes cells]]")];
    await events(await POST(post({ content: "Summarize this", attachmentIds: [b] })));
    expect(personal.saveMemories).toHaveBeenCalledTimes(1);
  });
  it("voice with a plugin, or in a plugin chat, is refused with voice_tools and no charge", async () => {
    const chat = await pluginChat();
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    for (const body of [{ conversationId: chat }, { plugins: ["github"] }]) {
      const res = await POST(post({ content: "What is osmosis?", voice: true, ...body }));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "voice_tools", tool: true });
    }
    noCharge(0);
  });
  it("course-only refuses plugins; quiz chats and quiz starts refuse plugins and app files", async () => {
    const chat = crypto.randomUUID(), quiz = crypto.randomUUID();
    s.fake!.db.projects.push({ id: "p1", user_id: "u1", name: "Synthetic course" });
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "openai", mode: "chat", title: "Synthetic", summary: null, summary_upto: null, project_id: "p1", course_only: true },
      { id: quiz, user_id: "u1", orbit_mode: true, provider: "openai", mode: "quiz", title: "Synthetic quiz", summary: null, summary_upto: null, project_id: null });
    const r = await POST(post({ content: "Summarize", conversationId: chat, courseOnly: true, plugins: ["github"] }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "course_only_tools", tool: true });
    const q = await POST(post({ content: "Next question", conversationId: quiz, plugins: ["github"] }));
    expect(await q.json()).toEqual({ error: "tools_quiz_chat", tool: true });
    for (const extra of [{ plugins: ["github"] }, { appFiles: [crypto.randomUUID()] }]) {
      const start = await POST(post({ content: "Quiz me", conversationId: quiz, startQuiz: true, ...extra }));
      expect(await start.json()).toEqual({ error: "tools_quiz_chat", tool: true });
    }
    noCharge(0);
  });
});

describe("skills (item 21)", () => {
  it("a skill alone rides the plain path: the answering AI gets its text, with no extra call, and the chat isn't sticky", async () => {
    s.rounds = votes();
    await POST(post({ content: "Explain osmosis", skills: [skill] })).then(r => r.text());
    const withSkill = s.args.length;
    expect(systems()).toContain("SYNTHETIC-SKILL");
    const chat = s.fake!.db.conversations[0].id as string;
    s.args = []; s.rounds = votes();
    const text = await (await POST(post({ content: "And diffusion?", conversationId: chat }))).text();
    expect(text).not.toContain('"orbit":true');
    expect(systems()).not.toContain("SYNTHETIC-SKILL");
    expect(s.args.length).toBe(withSkill);
  });
  it("a tool turn's AI gets the skill text, on every round", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"], skills: [skill] }, gh);
    expect(s.args[0].system).toContain("SYNTHETIC-SKILL");
    s.rounds = [answer()];
    await events(await POST(post({ conversationId: chat, plugins: ["github"], skills: [skill], run: { replyId, steps: [step([gh])] } })));
    expect(s.args[1].system).toContain("SYNTHETIC-SKILL");
  });
  it("skills don't apply in quiz chats", async () => {
    const quiz = crypto.randomUUID();
    s.fake!.db.conversations.push({ id: quiz, user_id: "u1", orbit_mode: true, provider: "openai", mode: "quiz", title: "Synthetic quiz", summary: null, summary_upto: null, project_id: null, study_config: null });
    await POST(post({ content: "Next question", conversationId: quiz, skills: [skill] })).then(r => r.text());
    expect(systems()).not.toContain("SYNTHETIC-SKILL");
  });
});

describe("Wolfram is gone from Orbit (item 20)", () => {
  it("a stale wolfram_query waiting call or plugin choice is refused, and a plugin chat never offers it", async () => {
    const res = await POST(post({ content: "Integrate x^2", plugins: ["wolfram"] }));
    expect(res.status).toBe(400);
    const { chat } = await firstRound({ plugins: ["github"] }, gh);
    expect(s.args.flatMap(a => (a.tools ?? []).map(t => t.name))).not.toContain("wolfram_query");
    expect(chat).toBeTruthy();
  });
  it("signed out, a plugin turn and a plugin round get 401 with nothing charged", async () => {
    s.authError = Response.json({ error: "not_signed_in" }, { status: 401 });
    expect((await POST(post({ content: "Help", plugins: ["github"] }))).status).toBe(401);
    expect((await POST(post({ conversationId: crypto.randomUUID(), plugins: ["github"], run: { replyId: crypto.randomUUID(), steps: [] } }))).status).toBe(401);
    noCharge(0);
  });
  it("another student's plugin reply can't be continued as a round", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    s.user = "u2"; vi.mocked(budget.reserve).mockClear(); s.args = [];
    const res = await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([gh])] } }));
    expect([400, 404]).toContain(res.status);
    noCharge(0);
  });
});

// #146 PR 8b fix round 1 (reviewer findings 8, 9 and 11): new cases only.
describe("fix round 1: saved steps, shortened results and the allowance on plugin turns", () => {
  it("finding 8: GET returns each reply's saved steps (tool_log), so a reopened plugin reply shows what GitHub did", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    s.rounds = [answer("You have two synthetic repositories.")];
    await events(await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([gh])] } })));
    const data = await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
    const saved = data.messages.find((m: { id: string }) => m.id === replyId);
    expect(saved.toolLog).toEqual([expect.objectContaining({ name: gh.name, status: "ok" })]);
    expect(saved).not.toHaveProperty("tool_log");
    expect(data.messages.find((m: { role: string }) => m.role === "user")).not.toHaveProperty("toolLog");
  });
  it("finding 8: an old chat's saved Wolfram|Alpha step is still returned to read, and the chat opens normally", async () => {
    const chat = crypto.randomUUID(), old = crypto.randomUUID();
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "openai", mode: "chat", title: "Old Orbit Wolfram chat", summary: null, summary_upto: null, project_id: null });
    s.fake!.db.messages.push({ id: old, conversation_id: chat, user_id: "u1", seq: 1, role: "assistant", kind: "text", content: "It is x^3/3.", status: "complete", attachment_ids: [], orbit_details: null,
      tool_log: [{ name: "wolfram_query", label: 'Computed "integrate x^2"', status: "ok" }] });
    const res = await GET(new Request(`http://x/api/orbit?conversationId=${chat}`));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.messages[0]).toMatchObject({ id: old, content: "It is x^3/3.", toolLog: [{ name: "wolfram_query", label: 'Computed "integrate x^2"', status: "ok" }] });
    expect(s.args).toHaveLength(0);
    // The messages query names tool_log (a database without the column fails the read as not set up, 503).
    s.fake = fakeSupabase({ ...s.fake!.db }, {}, { missingColumns: ["tool_log"] });
    expect((await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).status).toBe(503);
  });
  it("finding 8: another student's chat is still not found, steps and all", async () => {
    const { chat } = await firstRound({ plugins: ["github"] }, gh);
    s.user = "u2";
    expect((await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).status).toBe(404);
  });
  it("finding 9: an over-long plugin result is shortened, and results_shortened is saved on the reply", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    s.rounds = [answer()];
    const long = { ...step([gh]), results: [result(gh, "synthetic-repository-row,".repeat(5_000))] };
    const done = await events(await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [long] } })));
    expect(done.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(reply().orbit_details).toMatchObject({ notices: expect.arrayContaining(["results_shortened"]), plugins: ["github"] });
  });
  it("finding 11: out of allowance, a plugin turn is refused before any provider call, with nothing saved as complete", async () => {
    vi.mocked(budget.reserve).mockResolvedValueOnce({ ok: false, reason: "budget" } as never);
    const res = await POST(post({ content: "Which repositories do I have?", plugins: ["github"] }));
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: "budget", tool: true });
    expect(s.args).toHaveLength(0);
    expect(s.fake!.db.messages.some(m => m.role === "assistant" && m.status === "complete")).toBe(false);
  });
  it("finding 11: out of allowance on round 2, the plugin round is refused before any provider call", async () => {
    const { chat, replyId } = await firstRound({ plugins: ["github"] }, gh);
    s.args = [];
    vi.mocked(budget.reserve).mockResolvedValueOnce({ ok: false, reason: "budget" } as never);
    const res = await POST(post({ conversationId: chat, plugins: ["github"], run: { replyId, steps: [step([gh])] } }));
    const text = await res.text();
    expect(text).toContain("budget");
    expect(s.args).toHaveLength(0);
    expect(reply().status).not.toBe("complete");
  });
});

describe("review round 3, finding 1: a saved tool reply that no longer parses still counts (fails closed)", () => {
  const getChat = async (chat: string) => (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
  it("a plugin reply naming an unlisted plugin (wolfram): voice 409, one AI on the tool path, no memory, GET usedApps", async () => {
    s.memory = true;
    const chat = await pluginChat();
    const saved = reply();
    saved.orbit_details = { ...(saved.orbit_details as object), plugins: ["wolfram"] };
    expect(parseToolDetails(saved.orbit_details)).toBeNull(); // the strict parse rejects it
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    const voice = await POST(post({ content: "What is osmosis?", voice: true, conversationId: chat }));
    expect(voice.status).toBe(409);
    expect(await voice.json()).toEqual({ error: "voice_tools", tool: true });
    noCharge(0);
    s.rounds = [answer("Sure. [[remember: Synthetic student studies biology]]")];
    const ev = await events(await POST(post({ content: "Thanks, and what is osmosis?", conversationId: chat })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(s.args).toHaveLength(1); // one AI, never four votes
    expect(names(0)).toEqual([]);
    expect(personal.saveMemories).not.toHaveBeenCalled();
    expect((await getChat(chat)).usedApps).toBe(true);
  });
  it("a folder reply saved without demo is still a folder chat: tool path, voice 409, no memory, GET usedFolder", async () => {
    s.memory = true;
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const chat = reply().conversation_id as string;
    const { demo: _demo, ...rest } = reply().orbit_details as Record<string, unknown>;
    expect(_demo).toBeTypeOf("boolean");
    reply().orbit_details = rest;
    expect(parseToolDetails(rest)).toBeNull();
    s.args = [];
    s.rounds = [answer("Sure. [[remember: Synthetic student studies biology]]")];
    const ev = await events(await POST(post({ content: "Thanks, and what is osmosis?", conversationId: chat })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(s.args).toHaveLength(1);
    expect(personal.saveMemories).not.toHaveBeenCalled();
    const voice = await POST(post({ content: "What is osmosis?", voice: true, conversationId: chat }));
    expect(voice.status).toBe(409);
    expect(await voice.json()).toEqual({ error: "voice_tools", tool: true });
    const got = await getChat(chat);
    expect(got.usedFolder).toBe(true);
    expect(got.usedApps).toBe(false);
  });
});

describe("fix round 4: app chats stay private through rounds and refusals; skills that leave no room", () => {
  const csv = (id: string) => ({ id, user_id: "u1", name: "synthetic.csv", kind: "document", status: "ready", mime: "text/csv", char_count: 40, page_count: 1, size_bytes: 40,
    conversation_id: null, project_id: null, storage_path: `u1/${id}`, text_content: "a,b\n1,2", created_at: new Date().toISOString() });
  const getChat = async (chat: string) => (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
  const tools = () => (reply().orbit_details as { tools: string[] }).tools;
  const stillPrivate = async (chat: string) => {
    expect((await getChat(chat)).usedApps).toBe(true);
    s.args = [];
    s.rounds = [answer("Done. [[remember: Synthetic student likes cells]]")];
    const ev = await events(await POST(post({ conversationId: chat, content: "Summarize it" })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true }); // one AI on the tool path, never voting
    expect(s.args).toHaveLength(1);
    expect(personal.saveMemories).not.toHaveBeenCalled();
    const voice = await POST(post({ conversationId: chat, content: "Tell me more", voice: true }));
    expect(voice.status).toBe(409);
    expect(await voice.json()).toEqual({ error: "voice_tools", tool: true });
  };

  it("problem 1: app file + Run Python keeps app on the reply after rounds 2 and 3 (and on the streamed details the screen uses)", async () => {
    s.memory = true;
    const a = crypto.randomUUID();
    s.fake!.db.files.push(csv(a));
    const py1 = { id: "call_py_1", name: "run_python", args: { code: "print(1)" } }, py2 = { id: "call_py_2", name: "run_python", args: { code: "print(2)" } };
    s.rounds = [asks(py1)];
    await events(await POST(post({ content: "Mean of this file", code: true, attachmentIds: [a], appFiles: [a] })));
    const chat = reply().conversation_id as string, replyId = reply().id as string;
    expect(tools()).toEqual(["run_python", "app"]);
    // Round 2 asks for another run; round 3 answers. Neither round sends appFiles (a round can't).
    s.rounds = [asks(py2)];
    const round2 = await events(await POST(post({ conversationId: chat, code: true, run: { replyId, steps: [step([py1])] } })));
    expect(reply().orbit_details).toMatchObject({ status: "waiting", tools: ["run_python", "app"] });
    expect(parseToolDetails(reply().orbit_details)).not.toBeNull();
    expect((await getChat(chat)).usedApps).toBe(true);
    s.rounds = [answer("The mean is 1.5. [[remember: Synthetic student likes means]]")];
    const round3 = await events(await POST(post({ conversationId: chat, code: true, run: { replyId, steps: [step([py1]), step([py2])] } })));
    expect(reply().orbit_details).toMatchObject({ status: "complete", tools: ["run_python", "app"] });
    expect(personal.saveMemories).not.toHaveBeenCalled();
    // The screen replaces the reply's details with each round's streamed ones; appsChat (usedApps) stays true.
    for (const ev of [...round2, ...round3].filter(e => e.t === "meta" || e.t === "done")) {
      const details = streamedToolDetails(ev);
      expect(details?.tools).toContain("app");
      expect(screenUsedApps([{ role: "assistant", orbit_details: details }])).toBe(true);
    }
    await stillPrivate(chat);
  });

  it("problem 2: an app-file turn refused after its question is saved (no reply row) still makes an app chat", async () => {
    s.memory = true;
    const a = crypto.randomUUID();
    s.fake!.db.files.push(csv(a));
    vi.mocked(budget.reserve).mockResolvedValueOnce({ ok: false, reason: "budget" } as never);
    const res = await POST(post({ content: "Summarize this file", attachmentIds: [a], appFiles: [a] }));
    expect(res.status).toBe(402);
    expect(s.fake!.db.messages.filter(m => m.role === "assistant")).toHaveLength(0);
    const question = s.fake!.db.messages.find(m => m.role === "user")!;
    expect(question.orbit_details).toEqual(APP_FILES_MARKER);
    const chat = question.conversation_id as string;
    expect(s.fake!.db.files.find(f => f.id === a)!.conversation_id).toBe(chat); // linked, so later turns read it
    // The marker isn't a reply's details: the screen gets null for it, and the chat opens normally.
    const got = await getChat(chat);
    expect(got.messages.find((m: { role: string }) => m.role === "user").orbit_details).toBeNull();
    await stillPrivate(chat);
  });

  it("problem 2: a question without app files carries no marker, and its chat isn't an app chat", async () => {
    const a = crypto.randomUUID();
    s.fake!.db.files.push(csv(a));
    s.rounds = [answer()];
    await events(await POST(post({ content: "Summarize this file", attachmentIds: [a] })));
    expect(s.fake!.db.messages.find(m => m.role === "user")!.orbit_details).toBeUndefined();
    expect((await getChat(reply().conversation_id as string)).usedApps).toBe(false);
  });

  it("problem 2: refused because a file went away while linking, the app files are unlinked again (not read later)", async () => {
    const a = crypto.randomUUID(), b = crypto.randomUUID();
    s.fake!.db.files.push(csv(a), csv(b));
    // A race: file b is deleted after the route's check, just before the engine links the files to the chat.
    const from = s.fake!.client.from;
    let once = true;
    s.fake!.client.from = (t: string) => {
      const q = from(t);
      if (t === "files") {
        const update = q.update.bind(q);
        q.update = (p: Record<string, unknown>) => {
          if (once && typeof p.conversation_id === "string") { once = false; s.fake!.db.files.splice(s.fake!.db.files.findIndex(f => f.id === b), 1); }
          return update(p);
        };
      }
      return q;
    };
    const res = await POST(post({ content: "Summarize these", attachmentIds: [a, b], appFiles: [a, b] }));
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "attachment_unavailable", tool: true });
    expect(once).toBe(false);
    expect(s.fake!.db.files.find(f => f.id === a)!.conversation_id).toBeNull();
    expect(s.fake!.db.messages).toHaveLength(0);
    noCharge(0);
  });

  it("problem 3: at the skill limits, legacy voting refuses before saving (naming skills) or answers; never context_too_large", async () => {
    // Twelve skills with the longest names and descriptions, and instructions up to the 16,000-character total.
    const per = Math.floor(SKILL_LIMITS.total / SKILL_LIMITS.count);
    const skills = Array.from({ length: SKILL_LIMITS.count }, (_, i) => ({ name: `Synthetic skill ${i} `.padEnd(SKILL_LIMITS.name, "n"),
      description: "d".repeat(SKILL_LIMITS.description), instructions: `SYNTHETIC-SKILL-${i} `.padEnd(per, "x") }));
    const outcomes = new Set<string>();
    for (const chars of [20, 1_000, 2_000, 3_000, 4_000, 6_000, 9_000, 12_000]) {
      vi.mocked(budget.reserve).mockClear(); s.args = []; s.rounds = votes();
      const before = s.fake!.db.messages.length;
      const res = await POST(post({ content: "y".repeat(chars), skills }));
      if (res.status === 413) {
        expect(await res.json()).toEqual({ error: "skills_too_long" });
        expect(s.fake!.db.messages).toHaveLength(before); // nothing saved
        noCharge(0);
        outcomes.add("refused");
      } else {
        const text = await res.text();
        expect(text).not.toContain("context_too_large");
        expect(text).toContain('"t":"done"');
        outcomes.add("answered");
      }
    }
    expect([...outcomes].sort()).toEqual(["answered", "refused"]);
    // Without skills the same longest question still answers: the refusal is only ever about skills.
    s.args = []; s.rounds = votes();
    const plain = await (await POST(post({ content: "y".repeat(12_000) }))).text();
    expect(plain).toContain('"t":"done"');
  });

  it("fix round 5 (R6-1): on a new chat at the skill limits, a question that fits is answered, not refused", async () => {
    // The same twelve longest skills as problem 3. A new chat has no history, so its prompt carries no omitted-history
    // notice; the refusal must measure it the same way. 230 characters fits the real preflight (it once got skills_too_long).
    const per = Math.floor(SKILL_LIMITS.total / SKILL_LIMITS.count);
    const skills = Array.from({ length: SKILL_LIMITS.count }, (_, i) => ({ name: `Synthetic skill ${i} `.padEnd(SKILL_LIMITS.name, "n"),
      description: "d".repeat(SKILL_LIMITS.description), instructions: `SYNTHETIC-SKILL-${i} `.padEnd(per, "x") }));
    s.rounds = votes();
    const text = await (await POST(post({ content: "y".repeat(230), skills }))).text();
    expect(text).not.toContain("skills_too_long");
    expect(text).toContain('"t":"done"');
    // A longer question in a new chat is still refused, naming skills, and leaves no chat.
    s.args = []; s.rounds = votes();
    const chats = s.fake!.db.conversations.length;
    const res = await POST(post({ content: "y".repeat(2_000), skills }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "skills_too_long" });
    expect(s.fake!.db.conversations).toHaveLength(chats);
  });

  it("fix round 5 (R5-1): other early refusals in a new chat (invalid_quiz) leave no empty chat either", async () => {
    const chats = s.fake!.db.conversations.length;
    const res = await POST(post({ content: "Quiz me", startQuiz: true }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "invalid_quiz" });
    expect(s.fake!.db.conversations).toHaveLength(chats);
    expect(s.fake!.db.messages).toHaveLength(0);
    noCharge(0);
  });

  it("tester round 5 (R5-1): a skills_too_long refusal in a new chat leaves no empty chat behind", async () => {
    // Four 4,000-character skills (the 16,000 total) and a 9,000-character question: refused, naming skills.
    const skills = Array.from({ length: 4 }, (_, i) => ({ name: `Synthetic long skill ${i}`, description: "Always", instructions: `SYNTHETIC-R5-${i} `.padEnd(SKILL_LIMITS.instructions, "x") }));
    s.rounds = votes();
    const chats = s.fake!.db.conversations.length, messages = s.fake!.db.messages.length;
    const res = await POST(post({ content: "y".repeat(9_000), skills }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "skills_too_long" });
    expect(s.fake!.db.messages).toHaveLength(messages);
    // "Nothing saved": no new chat either (it would show in the sidebar, titled with the question, with no messages).
    expect(s.fake!.db.conversations).toHaveLength(chats);
    noCharge(0);
  });

  it("tester round 6: at the skill limits, no question length in a new chat is let through only to fail as context_too_large", async () => {
    // Four 4,000-character skills (the 16,000 total). For every first-message length, the turn is either refused up front
    // (skills_too_long, nothing saved) or answered; never accepted and then stopped by the real preflight after saving.
    const skills = Array.from({ length: 4 }, (_, i) => ({ name: `Synthetic long skill ${i} é`, description: "Always", instructions: `SYNTHETIC-R6-${i} Évitez le jargon 📘 `.padEnd(SKILL_LIMITS.instructions, "x") }));
    const unit = "Cells divide; chromosomes pair up, é 🧬. ";
    for (let n = 200; n <= 6_000; n += 100) {
      s.args = []; s.rounds = votes();
      const chats = s.fake!.db.conversations.length;
      const res = await POST(post({ content: `R6 ${n} `.padEnd(n, unit), skills }));
      const text = await res.text();
      if (res.status === 413) { expect(JSON.parse(text), `length ${n}`).toEqual({ error: "skills_too_long" }); expect(s.fake!.db.conversations, `length ${n}`).toHaveLength(chats); continue; }
      expect(text, `length ${n}`).not.toContain("context_too_large");
      expect(text, `length ${n}`).toContain('"t":"done"');
    }
  });
});

describe("fix round 6: refusals after app files are linked unlink them; quiz chats refuse app files", () => {
  const csv = (id: string) => ({ id, user_id: "u1", name: "synthetic.csv", kind: "document", status: "ready", mime: "text/csv", char_count: 40, page_count: 1, size_bytes: 40,
    conversation_id: null, project_id: null, storage_path: `u1/${id}`, text_content: "a,b\n1,2", created_at: new Date().toISOString() });
  /** Wraps the fake client: `after` runs on each files/messages query once the engine has linked files to a chat. */
  function afterLinking(hook: (table: string, q: Record<string, unknown>) => void) {
    const from = s.fake!.client.from;
    const state = { linked: false };
    s.fake!.client.from = (t: string) => {
      const q = from(t) as unknown as Record<string, unknown>;
      if (state.linked) hook(t, q);
      if (t === "files") {
        const update = (q.update as (p: Record<string, unknown>) => unknown).bind(q);
        q.update = (p: Record<string, unknown>) => { if (typeof p.conversation_id === "string") state.linked = true; return update(p); };
      }
      return q as never;
    };
    return state;
  }
  const failing = { data: null, error: { message: "synthetic outage" }, count: null };

  it.each([false, true])("the ownership re-read fails after linking: the app files are unlinked, refused with load_failed (unlink fails too: %s)", async unlinkFails => {
    const a = crypto.randomUUID(), b = crypto.randomUUID();
    s.fake!.db.files.push(csv(a), csv(b));
    let reads = 0;
    const state = afterLinking((t, q) => {
      if (t !== "files") return;
      const update = (q.update as (p: Record<string, unknown>) => unknown).bind(q);
      // The first files read after linking is the engine's ownership re-read.
      if (++reads === 1) q.then = (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(failing).then(ok, bad);
      if (unlinkFails) q.update = (p: Record<string, unknown>) => { if (p.conversation_id === null) throw new Error("synthetic unlink outage"); return update(p); };
    });
    const res = await POST(post({ content: "Summarize these", attachmentIds: [a, b], appFiles: [a, b] }));
    expect(state.linked).toBe(true);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "load_failed" });
    for (const id of [a, b]) expect(s.fake!.db.files.find(f => f.id === id)!.conversation_id).toEqual(unlinkFails ? expect.any(String) : null);
    expect(s.fake!.db.messages).toHaveLength(0);
    noCharge(0);
  });

  it("the question insert fails after linking: only the app files this request linked are unlinked, refused with save_failed", async () => {
    // An existing chat with an earlier file (c) the student attaches again, plus two new app files (a, b).
    const chat = crypto.randomUUID(), a = crypto.randomUUID(), b = crypto.randomUUID(), c = crypto.randomUUID();
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "openai", mode: "chat", title: "Synthetic", summary: null, summary_upto: null, project_id: null });
    s.fake!.db.files.push(csv(a), csv(b), { ...csv(c), conversation_id: chat });
    afterLinking((t, q) => {
      if (t !== "messages") return;
      const insert = (q.insert as (p: Record<string, unknown>) => unknown).bind(q);
      q.insert = (p: Record<string, unknown>) => { insert(p); if (p.role === "user") q.single = async () => ({ data: null, error: { message: "synthetic outage" } }); return q; };
    });
    const res = await POST(post({ conversationId: chat, content: "Summarize these", attachmentIds: [a, b, c], appFiles: [a, b] }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "save_failed" });
    for (const id of [a, b]) expect(s.fake!.db.files.find(f => f.id === id)!.conversation_id).toBeNull();
    expect(s.fake!.db.files.find(f => f.id === c)!.conversation_id).toBe(chat); // not linked by this request: kept
    noCharge(0);
  });

  it("app files in an existing quiz chat are refused with tools_quiz_chat before any lease, reservation or write", async () => {
    const quiz = crypto.randomUUID(), a = crypto.randomUUID();
    s.fake!.db.files.push(csv(a));
    s.fake!.db.conversations.push({ id: quiz, user_id: "u1", orbit_mode: true, provider: "openai", mode: "quiz", title: "Synthetic quiz", summary: null, summary_upto: null, project_id: null });
    const res = await POST(post({ content: "Next question", conversationId: quiz, attachmentIds: [a], appFiles: [a] }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "tools_quiz_chat", tool: true });
    expect(claims()).toBe(0);
    expect(s.fake!.db.messages).toHaveLength(0);
    expect(s.fake!.db.files.find(f => f.id === a)!.conversation_id).toBeNull();
    noCharge(0);
  });
});

describe("merge with #146 PR 8c: Try again, Regenerate and Edit in plugin and app chats", () => {
  const getChat = async (chat: string) => (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
  const appFile = (id: string) => ({ id, user_id: "u1", name: "synthetic.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 40, page_count: 1, size_bytes: 40,
    conversation_id: null, project_id: null, storage_path: `u1/${id}`, text_content: "Synthetic notes about osmosis.", created_at: new Date().toISOString() });
  async function appChat() {
    const a = crypto.randomUUID();
    s.fake!.db.files.push(appFile(a));
    s.rounds = [answer("Done.")];
    await events(await POST(post({ content: "Summarize this", attachmentIds: [a], appFiles: [a] })));
    return { chat: reply().conversation_id as string, replyId: reply().id as string };
  }
  it("Regenerate in an app-files chat: still an apps chat (the new reply keeps the app kind), no memory saved, voice still refused", async () => {
    s.memory = true;
    const { chat, replyId } = await appChat();
    // The question's own app marker is taken away here, so only the reply being replaced marks the chat: the new reply
    // must keep it (keepKinds), or deleting the old reply would make this a plain chat.
    const question = s.fake!.db.messages.find(m => m.conversation_id === chat && m.role === "user")!;
    expect(question.orbit_details).toEqual(APP_FILES_MARKER);
    question.orbit_details = null;
    s.rounds = [answer("Again. [[remember: Synthetic student likes osmosis]]")];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId } })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const fresh = reply();
    expect(fresh.id).not.toBe(replyId);
    expect(s.fake!.db.messages.some(m => m.id === replyId)).toBe(false);
    expect((parseToolDetails(fresh.orbit_details)?.tools ?? [])).toContain("app");
    expect(personal.saveMemories).not.toHaveBeenCalled();
    expect((await getChat(chat)).usedApps).toBe(true);
    // One AI answered the retry (the same one), never four votes.
    expect(s.args).toHaveLength(2);
    expect(s.args[1].provider).toBe(s.args[0].provider);
    vi.mocked(budget.reserve).mockClear(); const calls = s.args.length;
    const voiceRetry = await POST(post({ conversationId: chat, retry: { replyId: fresh.id }, voice: true }));
    expect(voiceRetry.status).toBe(400);
    const voice = await POST(post({ content: "What is osmosis?", voice: true, conversationId: chat }));
    expect(voice.status).toBe(409);
    expect(await voice.json()).toEqual({ error: "voice_tools", tool: true });
    noCharge(calls);
  });
  it("Edit in an app-files chat keeps the question's app marker and saves no memory", async () => {
    s.memory = true;
    const { chat, replyId } = await appChat();
    s.rounds = [answer("Edited. [[remember: Synthetic student likes cells]]")];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId }, edit: true, content: "Summarize this in one line" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const question = s.fake!.db.messages.find(m => m.conversation_id === chat && m.role === "user")!;
    expect(question).toMatchObject({ content: "Summarize this in one line", orbit_details: APP_FILES_MARKER });
    expect((parseToolDetails(reply().orbit_details)?.tools ?? [])).toContain("app");
    expect(personal.saveMemories).not.toHaveBeenCalled();
  });
  it("Regenerate of a plugin reply runs the saved plugin again on the same AI, keeps the plugin kind and saves no memory", async () => {
    s.memory = true;
    const chat = await pluginChat();
    const old = reply(), author = parseToolDetails(old.orbit_details)!;
    expect(author.plugins).toEqual(["github"]);
    s.rounds = [answer("Listed again. [[remember: Synthetic student likes repos]]")];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: old.id }, skills: [skill] })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.at(-1)!.provider).toBe(author.provider);
    expect(names(s.args.length - 1)).toEqual(expect.arrayContaining(toolNames("github")));
    expect(s.args.at(-1)!.system).toContain("SYNTHETIC-SKILL"); // the student's skills come with the retry
    const fresh = parseToolDetails(reply().orbit_details)!;
    expect(fresh).toMatchObject({ plugins: ["github"], modelId: author.modelId });
    expect(fresh.tools).toContain("plugin");
    expect(personal.saveMemories).not.toHaveBeenCalled();
    expect((await getChat(chat)).usedApps).toBe(true);
  });
  it("a retry never takes a new plugin choice, @mention or app files from the browser (400, no charge)", async () => {
    const chat = await pluginChat();
    const id = reply().id as string;
    vi.mocked(budget.reserve).mockClear(); const calls = s.args.length;
    for (const extra of [{ plugins: ["notion"] }, { mentions: ["github"] }, { appFiles: [crypto.randomUUID()] }]) {
      const res = await POST(post({ conversationId: chat, retry: { replyId: id }, ...extra }));
      expect(res.status).toBe(400);
    }
    noCharge(calls);
  });
  it("a replaced plugin reply whose plugins can't run again (it no longer parses) is refused, never turned into a plain chat", async () => {
    const chat = await pluginChat();
    const saved = reply();
    saved.orbit_details = { ...(saved.orbit_details as object), plugins: ["wolfram"] };
    const before = JSON.stringify(s.fake!.db.messages);
    vi.mocked(budget.reserve).mockClear(); const calls = s.args.length;
    const res = await POST(post({ conversationId: chat, retry: { replyId: saved.id } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "orbit_tool_unavailable", tool: true });
    expect(JSON.stringify(s.fake!.db.messages)).toBe(before);
    noCharge(calls);
  });
  it("Quiz me is refused in a plugin or app chat, and with a plugin or app files on the message", async () => {
    const chat = await pluginChat();
    const inChat = await POST(post({ content: "Quiz me on this", conversationId: chat, mode: "quiz" }));
    expect(inChat.status).toBe(409);
    expect(await inChat.json()).toMatchObject({ error: "orbit_quiz_private" });
    const { chat: apps } = await appChat();
    const inApps = await POST(post({ content: "Quiz me on this", conversationId: apps, mode: "quiz" }));
    expect(inApps.status).toBe(409);
    vi.mocked(budget.reserve).mockClear(); const calls = s.args.length;
    for (const extra of [{ plugins: ["github"] }, { mentions: ["github"] }, { appFiles: [crypto.randomUUID()] }]) {
      const res = await POST(post({ content: "Quiz me on osmosis", mode: "quiz", ...extra }));
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: "tools_quiz_chat" });
    }
    noCharge(calls);
  });
});

describe("merge fix round (#146 PR 8b): a retry's reply row that can't be saved, and Quiz me under the lease", () => {
  const getChat = async (chat: string) => (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
  /** The next insert of a reply row into messages fails (nothing is saved), as a database outage would. */
  function failReplyInsert() {
    const from = s.fake!.client.from.bind(s.fake!.client);
    let armed = true;
    s.fake!.client.from = (t: string) => {
      const q = from(t) as unknown as Record<string, unknown>;
      if (t === "messages" && armed) {
        const insert = (q.insert as (p: Record<string, unknown>) => unknown).bind(q);
        q.insert = (p: Record<string, unknown>) => {
          if (p.role !== "assistant") return insert(p);
          armed = false;
          const failed = { select: () => failed, single: async () => ({ data: null, error: { message: "synthetic outage" } }) };
          return failed;
        };
      }
      return q as never;
    };
  }
  it("second-model note 3: Regenerate in a plugin chat whose new reply can't be saved keeps the old reply, gives the reservation back and refuses", async () => {
    const chat = await pluginChat();
    const old = reply(), before = JSON.stringify(s.fake!.db.messages), calls = s.args.length;
    vi.mocked(budget.reserve).mockClear();
    failReplyInsert();
    const res = await POST(post({ conversationId: chat, retry: { replyId: old.id } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "save_failed" });
    // The old reply, and with it the chat's only plugin marker, is exactly as it was.
    expect(JSON.stringify(s.fake!.db.messages)).toBe(before);
    expect(parseToolDetails(reply().orbit_details)?.tools).toContain("plugin");
    expect((await getChat(chat)).usedApps).toBe(true);
    // Reserved first (8c's guarantee), then given back; no provider call.
    expect(reserves()).toHaveLength(1);
    expect(s.fake!.db.ledger!.at(-1)).toMatchObject({ operation: "chat", state: "released" });
    expect(s.args).toHaveLength(calls);
  });
  it("Quiz me is refused under the lease when a plugin turn from another tab finished after the first check", async () => {
    const chat = await pluginChat();
    const saved = reply(), details = saved.orbit_details;
    // The first check (before the lease) sees a plain chat; the plugin reply lands just as the lease is claimed.
    saved.orbit_details = null;
    s.rpc.mockImplementation(async (name: string) => { if (name === "claim_orbit_turn") saved.orbit_details = details; return { data: name === "claim_orbit_turn" ? s.claimed : null, error: null }; });
    vi.mocked(budget.reserve).mockClear(); const calls = s.args.length;
    const res = await POST(post({ content: "Quiz me on this", conversationId: chat, mode: "quiz" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_quiz_private" });
    expect(s.rpc.mock.calls.filter(c => c[0] === "release_orbit_turn")).toHaveLength(claims());
    noCharge(calls);
  });
});

describe("second-model check (#146 PR 8b): a turn whose reply row can't be saved changes nothing", () => {
  const conv = (chat: string) => s.fake!.db.conversations.find(c => c.id === chat)!;
  /**
   * The next insert of a reply row into messages reports an error. `commits` saves the row first, as an insert that
   * reaches the database but loses its reply would; otherwise nothing is saved.
   */
  function failReplyInsert(commits = false) {
    const from = s.fake!.client.from.bind(s.fake!.client);
    let armed = true;
    s.fake!.client.from = (t: string) => {
      const q = from(t) as unknown as Record<string, unknown>;
      if (t === "messages" && armed) {
        const insert = (q.insert as (p: Record<string, unknown>) => { select: () => { single: () => Promise<unknown> } }).bind(q);
        q.insert = (p: Record<string, unknown>) => {
          if (p.role !== "assistant") return insert(p);
          armed = false;
          const failed = { select: () => failed, single: async () => { if (commits) await insert(p).select().single(); return { data: null, error: { message: "synthetic outage", code: "57P01" } }; } };
          return failed;
        };
      }
      return q as never;
    };
  }
  it("finding 1: a Hints turn whose reply row can't be saved is refused and leaves the chat's saved study mode as it was", async () => {
    const chat = await pluginChat();
    const mode = conv(chat).mode, before = JSON.stringify(s.fake!.db.messages.filter(m => m.role === "assistant"));
    expect(mode).not.toBe("hints");
    vi.mocked(budget.reserve).mockClear(); const calls = s.args.length;
    failReplyInsert();
    const res = await POST(post({ conversationId: chat, content: "How do I start this proof?", mode: "hints" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "save_failed" });
    expect(conv(chat).mode).toBe(mode);
    expect(JSON.stringify(s.fake!.db.messages.filter(m => m.role === "assistant"))).toBe(before);
    expect(s.fake!.db.ledger!.at(-1)).toMatchObject({ operation: "chat", state: "released" });
    expect(s.args).toHaveLength(calls);
  });
  it("finding 1: the same Hints turn, saved normally, does save the study mode", async () => {
    const chat = await pluginChat();
    s.rounds = [answer("Start from the definition.")];
    await events(await POST(post({ conversationId: chat, content: "How do I start this proof?", mode: "hints" })));
    expect(conv(chat).mode).toBe("hints");
  });
  it("finding 2: a reply insert that commits but reports an error leaves no empty unfinished row next to the old reply", async () => {
    const chat = await pluginChat();
    const old = reply(), before = JSON.stringify(s.fake!.db.messages);
    failReplyInsert(true);
    const res = await POST(post({ conversationId: chat, retry: { replyId: old.id } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "save_failed" });
    expect(JSON.stringify(s.fake!.db.messages)).toBe(before);
    expect(parseToolDetails(reply().orbit_details)?.tools).toContain("plugin");
    expect(s.fake!.db.ledger!.at(-1)).toMatchObject({ operation: "chat", state: "released" });
  });
  it("finding 2: if that row can't be removed either, only IDs and the error code are logged", async () => {
    const chat = await pluginChat();
    const old = reply();
    failReplyInsert(true);
    const from = s.fake!.client.from.bind(s.fake!.client);
    s.fake!.client.from = (t: string) => {
      const q = from(t) as unknown as Record<string, unknown>;
      if (t === "messages") q.delete = () => { const failed = { eq: () => failed, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "synthetic outage", code: "57P01" } }).then(ok) }; return failed; };
      return q as never;
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(post({ conversationId: chat, retry: { replyId: old.id } }));
    expect(res.status).toBe(503);
    const logged = log.mock.calls.find(c => c[0] === "[orbit] unsaved reply not removed");
    expect(logged?.[1]).toEqual({ conversationId: chat, replyId: expect.any(String), code: "57P01" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("Which repositories");
    log.mockRestore();
  });
});
