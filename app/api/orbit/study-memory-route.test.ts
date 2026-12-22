// #146 PR 8c: study modes, quiz progress, "Memory updated" and the older-message lookup in Orbit
// (docs/reviews/feature-146-orbit-only-8c.md items 27, 28, 34, 35 and 59; D1, D2, D4). Mocked auth, database, ledger,
// lease, providers, embeddings and Tavily: no live model, search or embedding call, no money. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  live: true, claimed: true, rpc: vi.fn(), user: "u1",
  args: [] as { provider: string; system?: string; history: { role?: string; content?: string }[] }[],
  rounds: [] as StreamEvent[][],
  memory: false, memories: 0, extraCalls: 0, failLookupRead: false, armed: false,
  // Review round 1 (problem 5): spend already made in the turn (micros), and what the lookup's own check was given.
  extraMicros: 0, lookupCheck: null as null | { spend: number; call: number; headroom: number },
}));
vi.mock("@/lib/auth/session", () => ({ getUserAccess: async () => ({ user: { id: s.user }, access: "allowed" }) }));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/orbit/tool-budget", async orig => {
  const real = await orig<typeof import("@/lib/orbit/tool-budget")>();
  // The real ledger read, plus calls the turn has already made. With failLookupRead, the read right after the lookup's
  // bound is worked out (the lookup's own check) fails as if the ledger were down.
  return { ...real, lookupBoundMicros: () => { s.armed = true; return real.lookupBoundMicros(); },
    checkCall: (spend: Parameters<typeof real.checkCall>[0], call: number, headroom?: number) => {
      if (call === real.lookupBoundMicros()) s.lookupCheck = { spend: spend.micros, call, headroom: headroom ?? 0 };
      return real.checkCall(spend, call, headroom);
    },
    readTurnSpend: async (...a: Parameters<typeof real.readTurnSpend>) => {
      if (s.armed && s.failLookupRead) { s.armed = false; throw new real.ToolBudgetError("orbit_budget_unreadable"); }
      s.armed = false;
      const t = await real.readTurnSpend(...a); return Object.freeze({ ...t, calls: t.calls + s.extraCalls, micros: t.micros + s.extraMicros }); } };
});
vi.mock("@/lib/api", async orig => {
  const real = await orig<typeof import("@/lib/api")>();
  return { ...real, requireAppUser: async () => ({ user: { id: s.user }, supabase: s.fake!.client }) };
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
  isProviderDisabled: vi.fn(async () => false), overRateLimit: vi.fn(async () => false), adaptiveDispatchGate: vi.fn(async () => "ok"),
}));
vi.mock("@/lib/profile/personal", () => ({
  loadPersonal: async () => ({ profile: s.memory ? { memory_enabled: true } : null,
    memories: Array.from({ length: s.memories }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, content: `Synthetic memory ${i}`, source: "student", created_at: "2026-01-01T00:00:00Z" })) }),
  personalPrompt: () => "", relevantMemories: () => [],
  parseRemember: (text: string) => { const m = /\[\[remember: ([^\]]+)\]\]/.exec(text); return { clean: text.replace(/\[\[remember: [^\]]+\]\]/g, "").trim(), saved: m ? [m[1]] : [] }; },
  saveMemories: vi.fn(async (_s: unknown, _u: string, _c: string, _e: unknown, items: string[]) => items.map((content, i) => ({ id: `m${i}`, content, source: "ai", created_at: "2026-01-01T00:00:00Z" }))),
}));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", async () => {
  const PROVIDERS = ["xai", "anthropic", "openai", "google"];
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    if (args.system?.includes("routing voter")) {
      yield { delta: JSON.stringify({ nominee: PROVIDERS[(PROVIDERS.indexOf(provider) + 1) % 4], collaborate: false, specialist: null }) };
      yield { finish: "stop" }; yield { usage: { input: 50, output: 10, reasoning: 0, cached: 0 } }; return;
    }
    const round = s.rounds.shift() ?? [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
    for (const e of round) yield e;
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: () => "synthetic-key",
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { GET, POST } from "./route";
import * as personal from "@/lib/profile/personal";
import { MODE_PROMPTS } from "@/lib/chat/context";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const page = { title: "Synthetic library news", url: "https://example.org/news", content: "The synthetic library opens at 9." };
const net = vi.fn();
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
const get = (chat: string) => GET(new Request(`http://x/api/orbit?conversationId=${chat}`));
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const conv = (chat: string) => s.fake!.db.conversations.find(c => c.id === chat)!;
const claims = () => s.rpc.mock.calls.filter(c => c[0] === "claim_orbit_turn").length;
const leads = () => s.args.filter(a => !a.system?.includes("routing voter"));
const embeddings = () => (s.fake!.db.ledger ?? []).filter(r => r.operation === "embedding");
/** A saved Orbit chat of this student (or another), with a mode and optional quiz settings. */
function chatRow(o: { mode?: string; study_config?: unknown; quiz_state?: unknown; course_only?: boolean; user?: string } = {}) {
  const id = crypto.randomUUID();
  s.fake!.db.conversations.push({ id, user_id: o.user ?? "u1", orbit_mode: true, mode: o.mode ?? "chat", title: "Synthetic chat", provider: "openai", model_id: "openai-default",
    course_only: o.course_only ?? false, summary: null, summary_upto: null, project_id: null, section_folder_id: null, section_unavailable: false, study_config: o.study_config ?? null, quiz_state: o.quiz_state ?? null });
  return id;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
  vi.stubEnv("SMART_MEMORY_ENABLED", "off"); vi.stubEnv("OPENAI_API_KEY", "synthetic-openai-key");
  s.fake = fakeSupabase({ ledger: [], profiles: [{ user_id: "u1", memory_enabled: true }], context_embeddings: [] });
  s.live = true; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.memory = false; s.memories = 0; s.extraCalls = 0; s.failLookupRead = false; s.armed = false;
  s.extraMicros = 0; s.lookupCheck = null;
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  net.mockReset();
  net.mockImplementation(async (url: string) => String(url).includes("api.openai.com")
    ? Response.json({ data: [], usage: { prompt_tokens: 10, total_tokens: 10 } }) : Response.json({ results: [page] }));
  vi.stubGlobal("fetch", net);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("study modes (item 34, D1)", () => {
  it("a mode that isn't one of the study modes is a 400 before any read, lease or charge", async () => {
    for (const mode of ["teach", 3, null, ""]) expect((await POST(post({ content: "Synthetic question", mode }))).status).toBe(400);
    expect(claims()).toBe(0);
  });
  it("Explain on the plain path: saved with a new chat, and its prompt reaches the lead (voting)", async () => {
    const ev = await events(await POST(post({ content: "Explain osmosis", mode: "explain" })));
    expect(ev[0]).toMatchObject({ t: "meta", mode: "explain" });
    expect(ev[0].orbit).toBeUndefined();
    expect(conv(ev[0].conversationId).mode).toBe("explain");
    expect(leads().at(-1)!.system).toContain(MODE_PROMPTS.explain);
  });
  it("Hints only in a saved chat is saved there and reaches the lead; Chat turns it off", async () => {
    const chat = chatRow();
    await events(await POST(post({ conversationId: chat, content: "How do I start this proof?", mode: "hints" })));
    expect(conv(chat).mode).toBe("hints");
    expect(leads().at(-1)!.system).toContain(MODE_PROMPTS.hints);
    // The chat keeps its mode without sending it again.
    await events(await POST(post({ conversationId: chat, content: "And the next step?" })));
    expect(leads().at(-1)!.system).toContain(MODE_PROMPTS.hints);
    await events(await POST(post({ conversationId: chat, content: "Thanks", mode: "chat" })));
    expect(conv(chat).mode).toBe("chat");
    expect(leads().at(-1)!.system).not.toContain(MODE_PROMPTS.hints);
  });
  it("on a tool turn the engine's system prompt carries the mode", async () => {
    s.rounds = [[{ delta: "Synthetic hint." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "When does the synthetic library open?", web: true, mode: "explain" })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, mode: "explain" });
    expect(conv(ev[0].conversationId).mode).toBe("explain");
    expect(s.args.at(-1)!.system).toContain(MODE_PROMPTS.explain);
  });
  it("another student's chat: a mode is refused with 404 and nothing is saved", async () => {
    const chat = chatRow({ user: "u2" });
    const res = await POST(post({ conversationId: chat, content: "Synthetic question", mode: "explain" }));
    expect(res.status).toBe(404);
    expect(conv(chat).mode).toBe("chat"); expect(claims()).toBe(0);
  });
  it("a course quiz chat keeps its mode: any change is refused before the lease", async () => {
    const chat = chatRow({ mode: "quiz", study_config: { start_state: "used" } });
    const res = await POST(post({ conversationId: chat, content: "Synthetic question", mode: "chat" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_mode_locked" });
    expect(conv(chat).mode).toBe("quiz"); expect(claims()).toBe(0);
  });
});

describe("Quiz me (D2, items 34 and 35)", () => {
  it("makes a quiz chat on the plain path, with quiz progress in done", async () => {
    s.rounds = [[{ delta: "Question 1: What is 2 + 2?" }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "Quiz me on arithmetic", mode: "quiz" })));
    expect(ev[0].orbit).toBeUndefined();
    const chat = ev[0].conversationId as string;
    expect(conv(chat).mode).toBe("quiz");
    expect(conv(chat).study_config ?? null).toBeNull();
    expect(ev.at(-1)).toMatchObject({ t: "done", quiz: null });
  });
  it("is refused in a chat with files, with Python or the folder, with course-only and with voice", async () => {
    const files = chatRow();
    s.fake!.db.files.push({ id: crypto.randomUUID(), user_id: "u1", conversation_id: files, project_id: null, name: "synthetic.txt" });
    const course = chatRow({ course_only: true });
    const cases: [object, number, string][] = [
      [{ conversationId: files, content: "Quiz me", mode: "quiz" }, 409, "orbit_quiz_private"],
      [{ conversationId: course, content: "Quiz me", mode: "quiz" }, 409, "orbit_quiz_private"],
      [{ content: "Quiz me", mode: "quiz", attachmentIds: [crypto.randomUUID()] }, 409, "orbit_quiz_private"],
      [{ content: "Quiz me", mode: "quiz", code: true }, 400, "tools_quiz_chat"],
      [{ content: "Quiz me", mode: "quiz", folder: { name: "Synthetic notes" } }, 400, "tools_quiz_chat"],
      [{ content: "Quiz me", mode: "quiz", courseOnly: true }, 400, "course_only_quiz"],
      [{ content: "Quiz me", mode: "quiz", voice: true }, 409, "voice_quiz_chat"],
    ];
    for (const [body, status, error] of cases) {
      const res = await POST(post(body));
      expect(res.status, error).toBe(status);
      expect(await res.json()).toMatchObject({ error });
    }
    expect(conv(files).mode).toBe("chat"); expect(conv(course).mode).toBe("chat");
    expect(claims()).toBe(0);
  });
  it("is refused in a chat that has used the folder", async () => {
    s.rounds = [[{ delta: "Your folder has notes." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "What's in my folder?", folder: { name: "Synthetic notes" } })));
    const chat = ev[0].conversationId as string;
    expect((await (await get(chat)).json()).usedFolder).toBe(true);
    const res = await POST(post({ conversationId: chat, content: "Quiz me", mode: "quiz" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_quiz_private" });
  });
  it("a quiz chat switched back to Chat takes the usual path again", async () => {
    const chat = chatRow({ mode: "quiz", quiz_state: { asked: 1, correct: 1, concepts: {} } });
    s.rounds = [[{ delta: "Synthetic search answer." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true, mode: "chat" })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(conv(chat).mode).toBe("chat");
  });
  it("a round can't change the mode (item 59)", async () => {
    const chat = chatRow();
    const res = await POST(post({ conversationId: chat, run: { replyId: crypto.randomUUID(), steps: [] }, code: true, mode: "quiz" }));
    expect(res.status).toBe(400);
    expect(conv(chat).mode).toBe("chat");
  });
});

describe("GET: mode and quiz progress after a reload (items 34, 35)", () => {
  it("returns the chat's mode, its quiz progress and whether its mode is fixed, to the owner only", async () => {
    const quiz = { asked: 3, correct: 2, concepts: { mitosis: { right: 1, wrong: 1 } } };
    const legacy = chatRow({ mode: "quiz", quiz_state: quiz });
    const course = chatRow({ mode: "quiz", quiz_state: quiz, study_config: { start_state: "used" } });
    const plain = chatRow({ mode: "hints", quiz_state: quiz });
    expect(await (await get(legacy)).json()).toMatchObject({ mode: "quiz", quiz: true, quizState: quiz, modeLocked: false });
    expect(await (await get(course)).json()).toMatchObject({ mode: "quiz", quizState: quiz, modeLocked: true });
    expect(await (await get(plain)).json()).toMatchObject({ mode: "hints", quizState: null, modeLocked: false });
    s.user = "u2";
    expect((await get(legacy)).status).toBe(404);
  });
});

describe("Memory updated (item 27)", () => {
  it("the plain path's done names the memories it saved", async () => {
    s.memory = true;
    s.rounds = [[{ delta: "Noted. [[remember: Prefers worked examples]]" }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "I learn best from worked examples" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", content: "Noted.", remembered: [{ content: "Prefers worked examples" }] });
    expect(personal.saveMemories).toHaveBeenCalledTimes(1);
  });
  it("with memory off nothing is saved and done names nothing", async () => {
    s.rounds = [[{ delta: "Noted. [[remember: Prefers worked examples]]" }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "I learn best from worked examples" })));
    expect(ev.at(-1).remembered).toBeUndefined();
    expect(personal.saveMemories).not.toHaveBeenCalled();
  });
});

describe("older-message lookup on tool turns (item 28, D4)", () => {
  async function run(body: object = {}) { s.rounds = [[{ delta: "Synthetic answer." }, { finish: "stop" }, { usage }]]; return events(await POST(post({ content: "When does the synthetic library open?", web: true, ...body }))); }
  it("with memory on and SMART_MEMORY_ENABLED=on: one embedding reservation, inside the reply's turn", async () => {
    vi.stubEnv("SMART_MEMORY_ENABLED", "on"); s.memory = true; s.memories = 13;
    const ev = await run();
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(embeddings()).toHaveLength(1);
    const meta = embeddings()[0].metadata as Meta;
    expect(meta.parentRequestId).toBe(ev[0].replyId);
    expect(meta.userMessageId).toBe(ev[0].userMessageId);
    expect(net.mock.calls.some(c => String(c[0]).includes("api.openai.com"))).toBe(true);
  });
  it("memory off, or the server switch off: no embedding call or reservation", async () => {
    s.memories = 13;
    vi.stubEnv("SMART_MEMORY_ENABLED", "on");
    await run();
    s.memory = true; vi.stubEnv("SMART_MEMORY_ENABLED", "off");
    await run();
    expect(embeddings()).toHaveLength(0);
    expect(net.mock.calls.some(c => String(c[0]).includes("api.openai.com"))).toBe(false);
  });
  it("never in a folder chat", async () => {
    vi.stubEnv("SMART_MEMORY_ENABLED", "on"); s.memory = true; s.memories = 13;
    s.rounds = [[{ delta: "Your folder has notes." }, { finish: "stop" }, { usage }]];
    await events(await POST(post({ content: "What's in my folder?", folder: { name: "Synthetic notes" } })));
    expect(embeddings()).toHaveLength(0);
  });
  it("skipped, not refused, when it and the answer don't fit the turn's 8 calls", async () => {
    vi.stubEnv("SMART_MEMORY_ENABLED", "on"); s.memory = true; s.memories = 13; s.extraCalls = 6;
    const ev = await run();
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(embeddings()).toHaveLength(0);
  });
  it("a ledger that can't be read at the lookup's check refuses the turn (503) before the answer is reserved", async () => {
    vi.stubEnv("SMART_MEMORY_ENABLED", "on"); s.memory = true; s.memories = 13; s.failLookupRead = true;
    const res = await POST(post({ content: "When does the synthetic library open?", web: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "reserve_failed" });
    expect((s.fake!.db.ledger ?? []).filter(r => r.operation === "chat")).toHaveLength(0);
    expect(embeddings()).toHaveLength(0);
  });
});

describe("folder chats: retry, edit and memory (items 25, 26; review round 1, problem 5)", () => {
  const voters = () => s.args.filter(a => a.system?.includes("routing voter")).length;
  async function folderTurn() {
    s.rounds = [[{ delta: "Your folder has notes." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "What's in my folder?", folder: { name: "Synthetic notes" } })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const chat = ev[0].conversationId as string;
    const reply = s.fake!.db.messages.filter(m => m.conversation_id === chat && m.role === "assistant").at(-1)!;
    return { chat, reply, provider: s.args.at(-1)!.provider };
  }
  it("Regenerate and Edit stay on the tool path with the same AI, and no voter is called", async () => {
    const first = await folderTurn();
    const ev = await events(await POST(post({ conversationId: first.chat, retry: { replyId: first.reply.id }, folder: { name: "Synthetic notes" } })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: first.reply.model_id });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.at(-1)!.provider).toBe(first.provider);
    const second = s.fake!.db.messages.filter(m => m.conversation_id === first.chat && m.role === "assistant").at(-1)!;
    const edited = await events(await POST(post({ conversationId: first.chat, retry: { replyId: second.id }, edit: true, content: "Which notes are in my folder?", folder: { name: "Synthetic notes" } })));
    expect(edited[0]).toMatchObject({ t: "meta", orbit: true, modelId: first.reply.model_id });
    expect(edited.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.at(-1)!.provider).toBe(first.provider);
    expect(voters()).toBe(0);
  });
  it("a retry with memory on and a remember line saves no memory and names none", async () => {
    const first = await folderTurn();
    s.memory = true;
    s.rounds = [[{ delta: "Your folder has notes. [[remember: Keeps notes in a synthetic folder]]" }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ conversationId: first.chat, retry: { replyId: first.reply.id }, folder: { name: "Synthetic notes" } })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(ev.at(-1).remembered).toBeUndefined();
    expect(ev.some(e => e.remembered !== undefined)).toBe(false);
    expect(personal.saveMemories).not.toHaveBeenCalled();
    expect(voters()).toBe(0);
  });
});

describe("older-message lookup: budget, rounds and folder chats (item 28; review round 1, problem 5)", () => {
  const on = () => { vi.stubEnv("SMART_MEMORY_ENABLED", "on"); s.memory = true; s.memories = 13; };
  const ask = async (body: object = {}) => { s.rounds = [[{ delta: "Synthetic answer." }, { finish: "stop" }, { usage }]]; return events(await POST(post({ content: "When does the synthetic library open?", web: true, ...body }))); };
  it("a turn near its $0.15 skips the lookup and still completes, with one answer reservation", async () => {
    on();
    await ask();
    expect(embeddings()).toHaveLength(1);
    const check = s.lookupCheck!;
    expect(check).not.toBeNull();
    // Spend so far leaves room for the answer but not for the lookup as well.
    const { TOOL_TURN_LIMIT_MICROS } = await import("@/lib/orbit/tool-budget");
    s.extraMicros = TOOL_TURN_LIMIT_MICROS - (check.spend + check.call + check.headroom) + 1;
    const before = (s.fake!.db.ledger ?? []).length;
    const ev = await ask();
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const turn = (s.fake!.db.ledger ?? []).slice(before);
    expect(turn.filter(r => r.operation === "embedding")).toHaveLength(0);
    expect(turn.filter(r => r.operation === "chat")).toHaveLength(1);
  });
  it("a two-round Python turn makes one embedding in the whole turn", async () => {
    on();
    const py = { id: "call_py_1", name: "run_python", args: { code: "print(4)" } };
    s.rounds = [[{ delta: "Let me check." }, { toolCall: py }, { usage }]];
    const first = await events(await POST(post({ content: "Work out 2 + 2", code: true })));
    const chat = first[0].conversationId as string, replyId = first[0].replyId as string;
    expect(embeddings()).toHaveLength(1);
    s.rounds = [[{ delta: "2 + 2 is 4." }, { finish: "stop" }, { usage }]];
    const second = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [{ text: "Let me check.", calls: [py], results: [{ id: py.id, name: py.name, output: "4", status: "ok" }] }] }, code: true })));
    expect(second.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(embeddings()).toHaveLength(1);
    expect((embeddings()[0].metadata as Meta).parentRequestId).toBe(replyId);
  });
  it("a later turn in a folder chat, sent without the folder, makes no embedding", async () => {
    on();
    s.rounds = [[{ delta: "Your folder has notes." }, { finish: "stop" }, { usage }]];
    const first = await events(await POST(post({ content: "What's in my folder?", folder: { name: "Synthetic notes" } })));
    const chat = first[0].conversationId as string;
    const ev = await ask({ conversationId: chat });
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(embeddings()).toHaveLength(0);
    expect(net.mock.calls.some(c => String(c[0]).includes("api.openai.com"))).toBe(false);
  });
  it("a failed lookup logs no question, memory or excerpt text, and the answer still comes", async () => {
    on();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      net.mockImplementation(async (url: string) => String(url).includes("api.openai.com") ? new Response("synthetic embedding outage", { status: 500 }) : Response.json({ results: [page] }));
      s.rounds = [[{ delta: "Synthetic answer." }, { finish: "stop" }, { usage }]];
      const ev = await events(await POST(post({ content: "When does the synthetic library open for my private essay?", web: true })));
      expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
      expect(net.mock.calls.some(c => String(c[0]).includes("api.openai.com"))).toBe(true);
      const logged = JSON.stringify(spy.mock.calls);
      for (const text of ["private essay", "synthetic library", "Synthetic memory", "The synthetic library opens"]) expect(logged).not.toContain(text);
    } finally { spy.mockRestore(); }
  });
});

describe("Quiz me under the lease (review round 1, suggestion 2)", () => {
  it("a folder turn that finished after the first check is caught under the lease, with nothing saved", async () => {
    // Real saved details of a folder reply, from a folder turn in another chat.
    s.rounds = [[{ delta: "Your folder has notes." }, { finish: "stop" }, { usage }]];
    const other = (await events(await POST(post({ content: "What's in my folder?", folder: { name: "Synthetic notes" } }))))[0].conversationId as string;
    const details = s.fake!.db.messages.find(m => m.conversation_id === other && m.role === "assistant")!.orbit_details;
    const chat = chatRow(), calls = s.args.length, releases = s.rpc.mock.calls.filter(c => c[0] === "release_orbit_turn").length;
    // The first check (before the lease) sees a plain chat; the folder reply lands while the lease is being claimed.
    s.rpc.mockImplementation(async (name: string) => {
      if (name === "claim_orbit_turn" && !s.fake!.db.messages.some(m => m.conversation_id === chat)) {
        s.fake!.db.messages.push({ id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", role: "assistant", content: "Synthetic folder reply", status: "complete", kind: "text", seq: 1,
          orbit_details: details });
      }
      return { data: name === "claim_orbit_turn" ? s.claimed : null, error: null };
    });
    const res = await POST(post({ conversationId: chat, content: "Quiz me", mode: "quiz" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_quiz_private" });
    expect(conv(chat).mode).toBe("chat");
    expect(s.args).toHaveLength(calls);
    expect(s.rpc.mock.calls.filter(c => c[0] === "release_orbit_turn")).toHaveLength(releases + 1);
  });
});
