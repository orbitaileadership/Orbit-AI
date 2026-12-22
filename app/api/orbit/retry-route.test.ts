// #146 PR 8c: Try again, Regenerate and Edit on Orbit replies (docs/reviews/feature-146-orbit-only-8c.md items 36 and
// 58–65), on the tool path (the shared chat engine), plain voting and adaptive Orbit. Mocked auth, database, ledger,
// lease, providers and Tavily (a fetch stub): no live model or search call, no money. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
type Row = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  claimed: true, rpc: vi.fn(), user: "u1",
  args: [] as { provider: string; system?: string; history: { role?: string; content?: string }[]; thinkingLevel?: string; tools?: { name: string }[] }[],
  rounds: [] as StreamEvent[][],
  // Runs before the first event of each answer stream (not votes): a look at the saved chat mid-call.
  onAnswer: null as (() => void) | null,
  // Refuse reservations for these operations (the allowance), or fail the next messages delete.
  refuse: [] as string[], failDelete: false,
  // With failRestore, the update that puts an edited question back after a failed delete fails too.
  failRestore: false, deleteFailed: false,
  // Review round 2: the history-gap read (messages before the oldest row read): counted, and failed when asked.
  gapReads: 0, failGapRead: false,
  // Review round 3 (suggestion 2): the engine's Orbit history read (lib/chat/turn.ts), failed once when asked.
  historyReads: 0, failHistoryRead: false,
}));
const HISTORY_COLUMNS = "id, seq, role, content, status, kind, attachment_ids, model_id";
vi.mock("@/lib/auth/session", () => ({ getUserAccess: async () => ({ user: { id: s.user }, access: "allowed" }) }));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
/** The fake client, with one failing delete on messages when the test asks for it. */
function client() {
  const real = s.fake!.client;
  return { ...real, from: (table: string) => {
    const q = real.from(table) as unknown as { delete: () => unknown; update: (p: Row) => unknown };
    if (table === "messages" && s.failDelete) {
      const del = q.delete.bind(q);
      q.delete = () => { s.failDelete = false; s.deleteFailed = true; const r = del() as { then: unknown }; r.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "synthetic delete failure" } }).then(ok); return r; };
    }
    if (table === "messages" && s.failRestore && s.deleteFailed) {
      const update = q.update.bind(q);
      q.update = (p: Row) => { s.failRestore = false; s.deleteFailed = false; const r = update(p) as { maybeSingle: unknown }; r.maybeSingle = async () => ({ data: null, error: { code: "XX000", message: "synthetic restore failure" } }); return r; };
    }
    if (table === "messages") {
      const q3 = q as unknown as { select: (c?: string) => unknown; limit: () => unknown };
      const select = q3.select.bind(q3);
      q3.select = (c?: string) => {
        if (c === HISTORY_COLUMNS) {
          s.historyReads++;
          if (s.failHistoryRead) { s.failHistoryRead = false; q3.limit = () => ({ then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic history read failure" } }).then(ok) }); }
        }
        return select(c);
      };
    }
    if (table === "messages") {
      const q2 = q as unknown as { lt: (c: string, v: unknown) => unknown; limit: () => unknown };
      const lt = q2.lt.bind(q2);
      q2.lt = (c: string, v: unknown) => {
        s.gapReads++;
        if (s.failGapRead) q2.limit = () => ({ then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic read failure" } }).then(ok) });
        return lt(c, v);
      };
    }
    return q;
  } };
}
vi.mock("@/lib/api", async orig => {
  const real = await orig<typeof import("@/lib/api")>();
  return { ...real, requireAppUser: async () => ({ user: { id: s.user }, supabase: client() }) };
});
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: s.rpc, from: (t: string) => s.fake!.client.from(t) }) }));
vi.mock("@/lib/billing/budget", () => ({
  reserve: vi.fn(async (userId: string, requestId: string, modelId: string, _kind: string, bound: number, metadata: Meta = {}) => {
    const ledger = (s.fake!.db.ledger ??= []);
    if (ledger.some(r => r.request_id === requestId)) return { ok: false, reason: "duplicate" };
    if (s.refuse.includes(String(metadata.operation ?? "chat"))) return { ok: false, reason: "budget" };
    ledger.push({ request_id: requestId, user_id: userId, model_id: modelId, conversation_id: metadata.conversationId ?? null, operation: metadata.operation ?? "chat", metadata, state: "reserved", reserved_micros: Math.ceil(bound), actual_micros: null });
    return { ok: true, remaining: 1 };
  }),
  settle: vi.fn(async (requestId: string, state: string, actual: number) => {
    const row = s.fake!.db.ledger?.find(r => r.request_id === requestId);
    if (row) { row.state = state; row.actual_micros = state === "settled" ? Math.ceil(actual) : 0; }
  }),
  isProviderDisabled: vi.fn(async () => false), overRateLimit: vi.fn(async () => false), adaptiveDispatchGate: vi.fn(async () => "ok"),
}));
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [],
  parseRemember: (text: string) => ({ clean: text, saved: [] }), saveMemories: vi.fn(async () => []) }));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", async () => {
  const PROVIDERS = ["xai", "anthropic", "openai", "google"];
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    // A plain-path vote: the next provider leads, no specialist.
    if (args.system?.includes("routing voter")) {
      yield { delta: JSON.stringify({ nominee: PROVIDERS[(PROVIDERS.indexOf(provider) + 1) % 4], collaborate: false, specialist: null }) };
      yield { finish: "stop" }; yield { usage: { input: 50, output: 10, reasoning: 0, cached: 0 } }; return;
    }
    // Adaptive Orbit's planner (review round 1, problem 5): a direct plan, so the next call is the adaptive answer.
    const { DIRECT_PLANNER_SYSTEM } = await import("@/lib/orbit/direct-context");
    if (args.system === DIRECT_PLANNER_SYSTEM) {
      const { ADAPTIVE_ORBIT } = await import("@/config/orbit");
      yield { delta: JSON.stringify({ version: ADAPTIVE_ORBIT.version, path: "direct", objective: "A synthetic objective", deliverable: "A synthetic answer", constraints: [], contextIds: [], evidenceIds: [],
        assessment: { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] }, tasks: [] }) };
      yield { usage: { input: 60, output: 20, reasoning: 0, cached: 0 } }; yield { finish: "stop" }; return;
    }
    s.onAnswer?.();
    const round = s.rounds.shift() ?? [{ delta: "Synthetic new answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
    for (const e of round) yield e;
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { POST } from "./route";
import * as budget from "@/lib/billing/budget";
import { readOrbitDetails } from "@/lib/orbit/details";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const page = { title: "Synthetic library news", url: "https://example.org/news", content: "The synthetic library opens at 9." };
const tavily = vi.fn();
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const msgs = (chat: string) => s.fake!.db.messages.filter(m => m.conversation_id === chat).sort((a, b) => (a.seq as number) - (b.seq as number));
const after = (chat: string, seq: number) => msgs(chat).filter(m => (m.seq as number) > seq);
const newestQuestion = (chat: string) => msgs(chat).filter(m => m.role === "user").at(-1)!;
const newestReply = (chat: string) => msgs(chat).filter(m => m.role === "assistant").at(-1)!;
const snapshot = () => JSON.stringify(s.fake!.db.messages);
const ops = () => (s.fake!.db.ledger ?? []).map(r => r.operation);
const claims = () => s.rpc.mock.calls.filter(c => c[0] === "claim_orbit_turn").length;
const tavilyCalls = () => tavily.mock.calls.filter(c => String(c[0]).includes("tavily")).length;

/** Older synthetic turns in a new chat, inserted through the fake so their seq comes first. */
async function olderChat(turns: number, user = "u1") {
  const chat = crypto.randomUUID();
  s.fake!.db.conversations.push({ id: chat, user_id: user, orbit_mode: true, mode: "chat", title: "Synthetic chat", provider: "openai", model_id: "openai-default", course_only: false,
    summary: null, summary_upto: null, project_id: null, section_folder_id: null, section_unavailable: false, study_config: null, quiz_state: null });
  const rows: Row[] = [];
  for (let i = 0; i < turns; i++) rows.push(
    { conversation_id: chat, user_id: user, role: "user", content: `Synthetic older question ${i}`, status: "complete", model_id: null },
    { conversation_id: chat, user_id: user, role: "assistant", content: `Synthetic older answer ${i}`, status: "complete", model_id: "openai-default" });
  if (rows.length) await s.fake!.client.from("messages").insert(rows);
  return chat;
}
/** A finished search (tool) turn in a chat: the question and its saved reply. */
async function searchTurn(chat?: string) {
  s.rounds = [[{ delta: "Synthetic first answer [W1]." }, { finish: "stop" }, { usage }]];
  const ev = await events(await POST(post({ content: "When does the synthetic library open?", web: true, ...(chat ? { conversationId: chat } : {}) })));
  expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
  const id = ev[0].conversationId as string;
  return { chat: id, question: newestQuestion(id), reply: newestReply(id) };
}
/** A finished plain (voting) turn. */
async function plainTurn(chat?: string) {
  s.rounds = [[{ delta: "Synthetic first plain answer." }, { finish: "stop" }, { usage }]];
  const ev = await events(await POST(post({ content: "Explain photosynthesis in one line", ...(chat ? { conversationId: chat } : {}) })));
  expect(ev.at(-1)).toMatchObject({ t: "done" });
  const id = ev[0].conversationId as string;
  return { chat: id, question: newestQuestion(id), reply: newestReply(id) };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
  s.fake = fakeSupabase({ ledger: [] }); s.live = true; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.onAnswer = null; s.refuse = []; s.failDelete = false; s.failRestore = false; s.deleteFailed = false; s.gapReads = 0; s.failGapRead = false; s.historyReads = 0; s.failHistoryRead = false;
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  tavily.mockReset(); tavily.mockResolvedValue(Response.json({ results: [page] })); vi.stubGlobal("fetch", tavily);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("tool path: Regenerate and Try again (item 36)", () => {
  it("a retry reserves its own answer before the old reply goes, then leaves exactly one new reply after the question", async () => {
    const { chat, question, reply } = await searchTurn();
    const searches = tavilyCalls(), before = s.fake!.db.ledger!.length;
    let seen: { old: boolean; reserved: number } | null = null;
    s.onAnswer = () => { seen = { old: s.fake!.db.messages.some(m => m.id === reply.id), reserved: s.fake!.db.ledger!.length - before }; };
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, userMessageId: question.id });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete", content: "Synthetic new answer." });
    expect(seen).toEqual({ old: false, reserved: 1 }); // the new answer was reserved, and the old reply already gone
    const rest = after(chat, question.seq as number);
    expect(rest).toHaveLength(1);
    expect(rest[0].id).not.toBe(reply.id);
    expect(rest[0]).toMatchObject({ role: "assistant", status: "complete", content: "Synthetic new answer." });
    expect(newestQuestion(chat)).toMatchObject({ id: question.id, content: question.content });
    // item 61: the saved search is reused with no second Tavily call or reservation.
    expect(tavilyCalls()).toBe(searches);
    expect(ops().filter(o => o === "search")).toHaveLength(1);
    expect(readOrbitDetails(rest[0].orbit_details)).toMatchObject({ tools: ["web_search"], status: "complete" });
  });
  it("a retry refused by the allowance keeps the old reply and question byte-for-byte", async () => {
    const { chat, reply } = await searchTurn();
    const saved = snapshot();
    s.refuse = ["chat"];
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(402);
    expect(snapshot()).toBe(saved);
  });
  it("a delete that fails gives the reservation back and keeps the old reply (503 save_failed)", async () => {
    const { chat, reply } = await searchTurn();
    const saved = snapshot(), args = s.args.length;
    s.failDelete = true;
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "save_failed" });
    expect(snapshot()).toBe(saved);
    expect(s.fake!.db.ledger!.at(-1)).toMatchObject({ operation: "chat", state: "released" });
    expect(s.args).toHaveLength(args); // no provider call
  });
  it("the thinking level chosen now is used, and one the same AI can't take is refused, never dropped (item 65)", async () => {
    const { chat, reply } = await searchTurn();
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id }, thinkingLevel: "high" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.at(-1)!.thinkingLevel).toBe("high");
    // A saved reply by a text AI that takes no thinking level (GPT-6 Astra): the retry with one is refused. A voice AI's
    // reply ignores the level instead (review round 5, problem 2; below).
    const latest = newestReply(chat);
    latest.orbit_details = { ...(latest.orbit_details as Row), modelId: "openai-astra", provider: "openai" };
    latest.model_id = "openai-astra";
    const saved = snapshot(), reserved = s.fake!.db.ledger!.length;
    const res = await POST(post({ conversationId: chat, retry: { replyId: latest.id }, thinkingLevel: "high" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "orbit_thinking_unavailable" });
    expect(snapshot()).toBe(saved); expect(s.fake!.db.ledger!.length).toBe(reserved);
  });
  it("the AI that wrote the reply is gone: refused, with no other AI (orbit_tool_unavailable)", async () => {
    const { chat, reply } = await searchTurn();
    const author = readOrbitDetails(reply.orbit_details) as { provider: string };
    s.keys[author.provider] = false;
    const saved = snapshot();
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "orbit_tool_unavailable" });
    expect(snapshot()).toBe(saved);
  });
});

describe("tool path: Edit (items 36, 61)", () => {
  it("an edit runs a new search for the new words inside the new reply's turn, and rewrites only the newest question", async () => {
    const chat = await olderChat(2);
    const first = await searchTurn(chat);
    const olderQuestions = msgs(chat).filter(m => m.role === "user").slice(0, -1).map(m => JSON.stringify(m));
    const searches = tavilyCalls();
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: first.reply.id }, edit: true, content: "When does the synthetic gym open?" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(tavilyCalls()).toBe(searches + 1);
    expect(JSON.parse(String(tavily.mock.calls.at(-1)![1].body)).query).toContain("gym");
    const q = newestQuestion(chat);
    expect(q).toMatchObject({ id: first.question.id, content: "When does the synthetic gym open?" });
    expect((q.web_results as { query: string }).query).toContain("gym");
    // The new search is inside the new reply's turn (parentRequestId), not the old question's.
    const search = s.fake!.db.ledger!.filter(r => r.operation === "search").at(-1)!;
    expect((search.metadata as Meta).parentRequestId).toBe(after(chat, q.seq as number)[0].id);
    expect(msgs(chat).filter(m => m.role === "user").slice(0, -1).map(m => JSON.stringify(m))).toEqual(olderQuestions);
    expect(after(chat, q.seq as number)).toHaveLength(1);
    // The AI was sent the new words, never the old reply.
    const sent = JSON.stringify(s.args.at(-1)!.history);
    expect(sent).toContain("synthetic gym"); expect(sent).not.toContain("Synthetic first answer");
  });
  it("an edit refused after its search keeps the old words and the old search together", async () => {
    const { chat, question, reply } = await searchTurn();
    const saved = snapshot();
    s.refuse = ["chat"];
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "When does the synthetic pool open?" }));
    expect(res.status).toBe(402);
    expect(snapshot()).toBe(saved);
    expect(newestQuestion(chat)).toMatchObject({ content: question.content, web_results: question.web_results });
  });
  it("an empty or too-long edit is refused before any read, lease or charge", async () => {
    const { chat, reply } = await searchTurn();
    const saved = snapshot(), leases = claims();
    for (const content of ["   ", "x".repeat(15_001)]) {
      const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content }));
      expect([400, 413]).toContain(res.status);
    }
    expect(snapshot()).toBe(saved); expect(claims()).toBe(leases);
  });
});

describe("explicit targets (items 62, 63)", () => {
  it("malformed retries are refused with 400 before anything is read", async () => {
    const { chat, reply } = await searchTurn();
    const leases = claims();
    for (const body of [
      { conversationId: chat, retry: reply.id }, { conversationId: chat, retry: { replyId: "not-a-uuid" } }, { conversationId: chat, retry: { replyId: reply.id, questionId: reply.id } },
      { conversationId: chat, edit: true, content: "x" }, { conversationId: chat, retry: { replyId: reply.id }, attachmentIds: [crypto.randomUUID()] },
      { conversationId: chat, retry: { replyId: reply.id }, mode: "explain" }, { conversationId: chat, retry: { replyId: reply.id }, continueReply: true },
      { conversationId: chat, retry: { replyId: reply.id }, voice: true }, { conversationId: chat, retry: { replyId: reply.id }, content: "words without edit" },
      { retry: { replyId: reply.id } },
    ]) expect((await POST(post(body))).status).toBe(400);
    expect(claims()).toBe(leases);
  });
  it("another student's chat or reply is 404, with nothing reserved or deleted", async () => {
    const { chat, reply } = await searchTurn();
    const saved = snapshot(), reserved = s.fake!.db.ledger!.length;
    s.user = "u2";
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(404);
    expect(snapshot()).toBe(saved); expect(s.fake!.db.ledger!.length).toBe(reserved);
  });
  it("a stale target (not the chat's newest turn) is refused with 409 and changes nothing", async () => {
    const first = await searchTurn();
    await searchTurn(first.chat);
    const saved = snapshot();
    const res = await POST(post({ conversationId: first.chat, retry: { replyId: first.reply.id } }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_retry_stale" });
    expect(snapshot()).toBe(saved);
  });
  it("two retries at once: the second gets orbit_busy from the lease", async () => {
    const { chat, reply } = await searchTurn();
    const saved = snapshot();
    s.claimed = false;
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_busy" });
    expect(snapshot()).toBe(saved);
  });
  it("a retry that names the question of a turn with no saved reply answers it once, with no second question", async () => {
    const { chat, question, reply } = await searchTurn();
    s.fake!.db.messages = s.fake!.db.messages.filter(m => m.id !== reply.id); // the send saved no reply
    const ev = await events(await POST(post({ conversationId: chat, retry: { questionId: question.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(msgs(chat).filter(m => m.role === "user")).toHaveLength(1);
    expect(after(chat, question.seq as number)).toHaveLength(1);
  });
  it("a questionId that is answered already is stale", async () => {
    const { chat, question } = await searchTurn();
    const res = await POST(post({ conversationId: chat, retry: { questionId: question.id } }));
    expect(res.status).toBe(409);
  });
  it("is not offered in a quiz chat: refused, quiz progress unchanged (D5, item 64)", async () => {
    const { chat, reply } = await searchTurn();
    const conv = s.fake!.db.conversations.find(c => c.id === chat)!;
    conv.mode = "quiz"; conv.quiz_state = { asked: 2, correct: 1, concepts: {} };
    const saved = snapshot();
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_retry_quiz" });
    expect(snapshot()).toBe(saved);
    expect(conv.quiz_state).toEqual({ asked: 2, correct: 1, concepts: {} });
  });
});

describe("rounds and long chats (items 58, 59, 60)", () => {
  const py = { id: "call_py_1", name: "run_python", args: { code: "print(4)" } };
  it("a round never carries retry, edit or a mode (item 59)", async () => {
    const { chat, reply } = await searchTurn();
    const leases = claims();
    for (const extra of [{ retry: { replyId: reply.id } }, { edit: true }, { mode: "explain" }]) {
      const res = await POST(post({ conversationId: chat, run: { replyId: reply.id, steps: [] }, code: true, ...extra }));
      expect(res.status).toBe(400);
    }
    expect(claims()).toBe(leases);
  });
  it("a waiting Python reply that is retried can't be continued: its late round is refused with no charge (item 58)", async () => {
    s.rounds = [[{ delta: "Let me check." }, { toolCall: py }, { usage }]];
    const first = await events(await POST(post({ content: "Work out 2 + 2", code: true })));
    const chat = first[0].conversationId as string, waiting = newestReply(chat);
    expect(waiting.status).not.toBe("complete");
    // Copy B (a round for the waiting reply) stalls at the lease; the retry runs and finishes meanwhile.
    let reached!: () => void, open!: () => void;
    const atLease = new Promise<void>(r => { reached = r; }), gate = new Promise<void>(r => { open = r; });
    let stall = true;
    s.rpc.mockImplementation(async (name: string) => {
      if (name === "claim_orbit_turn" && stall) { stall = false; reached(); await gate; }
      return { data: name === "claim_orbit_turn" ? s.claimed : null, error: null };
    });
    const round = { conversationId: chat, run: { replyId: waiting.id, steps: [{ text: "Let me check.", calls: [py], results: [{ id: py.id, name: py.name, output: "4", status: "ok" }] }] }, code: true };
    const b = POST(post(round));
    await atLease;
    s.rounds = [[{ delta: "2 + 2 is 4." }, { finish: "stop" }, { usage }]];
    const retried = await events(await POST(post({ conversationId: chat, retry: { replyId: waiting.id } })));
    expect(retried.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.fake!.db.messages.some(m => m.id === waiting.id)).toBe(false);
    const saved = snapshot(), ledger = JSON.stringify(s.fake!.db.ledger), calls = s.args.length;
    open();
    const res = await b;
    expect(res.status).toBe(400);
    expect(snapshot()).toBe(saved); expect(JSON.stringify(s.fake!.db.ledger)).toBe(ledger); expect(s.args).toHaveLength(calls);
  });
  it("in a chat longer than the row cap, a retry answers the newest question and deletes only its reply (tool path)", async () => {
    s.fake = fakeSupabase({ ledger: [] }, { messages: 60 });
    const chat = await olderChat(80);
    const { question, reply } = await searchTurn(chat);
    const count = s.fake!.db.messages.length;
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.fake!.db.messages.length).toBe(count); // one reply out, one in
    expect(s.fake!.db.messages.filter(m => m.role === "assistant" && String(m.content).startsWith("Synthetic older answer"))).toHaveLength(80);
    expect(after(chat, question.seq as number)).toHaveLength(1);
    // The AI was sent the newest question.
    expect(JSON.stringify(s.args.at(-1)!.history)).toContain("synthetic library open");
  });
});

describe("plain path: voting (item 36)", () => {
  it("a regenerate votes again, removes the old reply only once the lead's answer is reserved, and leaves one reply", async () => {
    const { chat, question, reply } = await plainTurn();
    expect(s.args.filter(a => a.system?.includes("routing voter"))).toHaveLength(4);
    let seen: { old: boolean; lead: boolean } | null = null;
    s.onAnswer = () => { seen = { old: s.fake!.db.messages.some(m => m.id === reply.id), lead: s.fake!.db.ledger!.filter(r => r.operation === "orbit_answer").length === 2 }; };
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.some(e => e.t === "replaced")).toBe(true);
    expect(ev.at(-1)).toMatchObject({ t: "done", content: "Synthetic new answer." });
    expect(seen).toEqual({ old: false, lead: true });
    expect(s.args.filter(a => a.system?.includes("routing voter"))).toHaveLength(8);
    const rest = after(chat, question.seq as number);
    expect(rest).toHaveLength(1);
    expect(rest[0]).toMatchObject({ status: "complete", content: "Synthetic new answer." });
    expect(rest[0].id).not.toBe(reply.id);
    expect(msgs(chat).filter(m => m.role === "user")).toHaveLength(1);
    // The AIs never saw the old reply.
    expect(JSON.stringify(s.args.slice(4))).not.toContain("Synthetic first plain answer");
  });
  it("the lead's allowance refusal keeps the old reply and question byte-for-byte; the votes stay charged", async () => {
    const { chat, reply } = await plainTurn();
    const saved = snapshot();
    s.refuse = ["orbit_answer"];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "error", code: "budget" });
    expect(ev.some(e => e.t === "replaced")).toBe(false);
    expect(snapshot()).toBe(saved);
  });
  it("a vote failure keeps the old reply and question", async () => {
    const { chat, reply } = await plainTurn();
    const saved = snapshot();
    s.refuse = ["orbit_vote"];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "error" });
    expect(snapshot()).toBe(saved);
  });
  it("an edit sends the new words to the votes and the lead, and saves them only with the lead reserved", async () => {
    const { chat, question, reply } = await plainTurn();
    let textAtLead: unknown = null;
    s.onAnswer = () => { textAtLead = s.fake!.db.messages.find(m => m.id === question.id)?.content; };
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "Explain respiration in one line" })));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    expect(textAtLead).toBe("Explain respiration in one line");
    const votes = s.args.slice(4).filter(a => a.system?.includes("routing voter"));
    expect(votes.every(v => JSON.stringify(v.history).includes("respiration") && !JSON.stringify(v.history).includes("photosynthesis"))).toBe(true);
    expect(newestQuestion(chat)).toMatchObject({ id: question.id, content: "Explain respiration in one line" });
    expect(after(chat, question.seq as number)).toHaveLength(1);
  });
  it("a failed edit (lead refused) keeps the old words", async () => {
    const { chat, question, reply } = await plainTurn();
    s.refuse = ["orbit_answer"];
    await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "Explain respiration in one line" })));
    expect(newestQuestion(chat)).toMatchObject({ content: question.content });
  });
  it("a delete that fails releases the lead's reservation and keeps the old reply", async () => {
    const { chat, reply } = await plainTurn();
    const saved = snapshot();
    s.failDelete = true;
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "error", code: "save_failed" });
    expect(snapshot()).toBe(saved);
    expect(s.fake!.db.ledger!.filter(r => r.operation === "orbit_answer").at(-1)).toMatchObject({ state: "released" });
  });
  it("in a chat longer than the row cap, the newest turn is replaced and every earlier reply stays (plain path)", async () => {
    s.fake = fakeSupabase({ ledger: [] }, { messages: 60 });
    const chat = await olderChat(80);
    const { question, reply } = await plainTurn(chat);
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    expect(s.fake!.db.messages.filter(m => m.role === "assistant" && String(m.content).startsWith("Synthetic older answer"))).toHaveLength(80);
    expect(after(chat, question.seq as number)).toHaveLength(1);
  });
});

describe("plain path: adaptive Orbit (demo, no provider call)", () => {
  it("a retry replaces the old reply once the answer would be reserved, with one reply after the question", async () => {
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "on");
    s.live = false;
    const { chat, question, reply } = await plainTurn();
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.findIndex(e => e.t === "replaced")).toBeGreaterThan(-1);
    expect(ev.findIndex(e => e.t === "replaced")).toBeLessThan(ev.findIndex(e => e.t === "delta"));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    const rest = after(chat, question.seq as number);
    expect(rest).toHaveLength(1);
    expect(rest[0].id).not.toBe(reply.id);
    expect(budget.reserve).not.toHaveBeenCalled();
  });
});

describe("plain path: adaptive Orbit, live with mocked providers (item 36; review round 1, problems 4 and 5)", () => {
  beforeEach(() => { vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "on"); });
  const adaptiveAnswers = () => s.fake!.db.ledger!.filter(r => r.operation === "orbit_adaptive_answer");
  it("the old reply goes only after the adaptive answer is reserved, and one new reply is left", async () => {
    const { chat, question, reply } = await plainTurn();
    expect(adaptiveAnswers()).toHaveLength(1);
    let seen: { old: boolean; reserved: number } | null = null;
    s.onAnswer = () => { seen = { old: s.fake!.db.messages.some(m => m.id === reply.id), reserved: adaptiveAnswers().length }; };
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.some(e => e.t === "replaced")).toBe(true);
    expect(ev.at(-1)).toMatchObject({ t: "done", content: "Synthetic new answer." });
    expect(seen).toEqual({ old: false, reserved: 2 });
    expect(s.args.some(a => a.system?.includes("routing voter"))).toBe(false); // adaptive: no votes
    const rest = after(chat, question.seq as number);
    expect(rest).toHaveLength(1);
    expect(rest[0].id).not.toBe(reply.id);
    expect(newestQuestion(chat)).toMatchObject({ id: question.id, content: question.content });
  });
  it("the adaptive answer refused by the allowance keeps the old reply and question byte-for-byte", async () => {
    const { chat, reply } = await plainTurn();
    const saved = snapshot(), calls = s.args.length;
    s.refuse = ["orbit_adaptive_answer"];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "Explain respiration in one line" })));
    expect(ev.at(-1)).toMatchObject({ t: "error", code: "budget" });
    expect(ev.some(e => e.t === "replaced")).toBe(false);
    expect(snapshot()).toBe(saved);
    expect(s.args.length - calls).toBe(1); // the planner only: no votes, and the answer was never sent
  });
  it("a dispatch gate that refuses after the reservation keeps the old reply, and releases the reservation (problem 4)", async () => {
    const { chat, reply } = await plainTurn();
    const saved = snapshot();
    // Each adaptive call checks the gate before its reservation and again after it: refuse the answer's second check.
    let gates = 0;
    vi.mocked(budget.adaptiveDispatchGate).mockImplementation(async () => (++gates === 4 ? "paused" : "ok"));
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "Explain respiration in one line" })));
    expect(gates).toBe(4);
    expect(ev.at(-1)).toMatchObject({ t: "error", code: "paused" });
    expect(ev.some(e => e.t === "replaced")).toBe(false);
    expect(snapshot()).toBe(saved);
    expect(adaptiveAnswers().at(-1)).toMatchObject({ state: "released" });
  });
  it("a delete that fails releases the adaptive answer's reservation and keeps the old reply", async () => {
    const { chat, reply } = await plainTurn();
    const saved = snapshot();
    let answered = 0;
    s.onAnswer = () => { answered++; };
    s.failDelete = true;
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "error", code: "save_failed" });
    expect(snapshot()).toBe(saved);
    expect(adaptiveAnswers()).toHaveLength(2);
    expect(adaptiveAnswers().at(-1)).toMatchObject({ state: "released" });
    expect(answered).toBe(0); // reserved, never sent
  });
});

describe("logs (item 30; review round 1, problem 5)", () => {
  it("a failed retry or edit logs no question, edit or answer text", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { chat, reply } = await searchTurn();
      s.failDelete = true;
      const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "Synthetic private edit about my landlord" }));
      expect(res.status).toBe(503);
      // And a plain edit whose delete and put-back both fail (review round 1, suggestion 1): the put-back failure is
      // checked and logged with IDs and a code only.
      const plain = await plainTurn();
      s.deleteFailed = false; s.failDelete = true; s.failRestore = true;
      const ev = await events(await POST(post({ conversationId: plain.chat, retry: { replyId: plain.reply.id }, edit: true, content: "Synthetic private edit about my doctor" })));
      expect(ev.at(-1)).toMatchObject({ t: "error", code: "save_failed" });
      expect(spy).toHaveBeenCalledWith("[orbit] retry edit not restored", { conversationId: plain.chat, questionId: plain.question.id, code: "XX000" });
      const logged = JSON.stringify(spy.mock.calls);
      for (const text of ["landlord", "doctor", "synthetic library", "photosynthesis", "Synthetic first answer", "Synthetic first plain answer"]) expect(logged).not.toContain(text);
    } finally { spy.mockRestore(); }
  });
});

describe("long tool chats: the summary checkpoint (review round 1, problem 1)", () => {
  it("rows older than the capped read and newer than the checkpoint are never summarized past, and the turn says so", async () => {
    s.fake = fakeSupabase({ ledger: [] }, { messages: 60 });
    const chat = await olderChat(80);
    const conv = s.fake!.db.conversations.find(c => c.id === chat)!;
    // An old checkpoint: rows 1–10 were summarized long ago, and rows 11 onward only exist beyond the newest-60 read.
    conv.summary = "Synthetic old summary"; conv.summary_upto = 10;
    const summary = await import("@/lib/chat/summary");
    s.rounds = [[{ delta: "Synthetic newest answer." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, dropped: true, summaryIncomplete: true, summarized: false });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete", content: "Synthetic newest answer." });
    expect(summary.updateSummary).not.toHaveBeenCalled();
    expect(conv.summary_upto).toBe(10);
    expect(readOrbitDetails(newestReply(chat).orbit_details)).toMatchObject({ notices: expect.arrayContaining(["summary_skipped"]) });
    // The newest question still reached the AI, told that older messages may be missing.
    const last = s.args.at(-1)!;
    expect(JSON.stringify(last.history)).toContain("synthetic library open");
    expect(last.system).toContain("the summary was not brought up to date");
  });
  it("a history-gap read that fails is disclosed as a gap, never as a complete history (review round 2)", async () => {
    s.fake = fakeSupabase({ ledger: [] }, { messages: 60 });
    const chat = await olderChat(80);
    const conv = s.fake!.db.conversations.find(c => c.id === chat)!;
    conv.summary = "Synthetic old summary"; conv.summary_upto = 10;
    const summary = await import("@/lib/chat/summary");
    s.failGapRead = true;
    s.rounds = [[{ delta: "Synthetic newest answer." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true })));
    expect(s.gapReads).toBe(1);
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, summaryIncomplete: true, summarized: false });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(summary.updateSummary).not.toHaveBeenCalled();
    expect(conv.summary_upto).toBe(10);
    expect(readOrbitDetails(newestReply(chat).orbit_details)).toMatchObject({ notices: expect.arrayContaining(["summary_skipped"]) });
    expect(s.args.at(-1)!.system).toContain("the summary was not brought up to date");
  });
  it("no gap read when the summary reaches the row before the oldest row read (review round 2, suggestion 3)", async () => {
    s.fake = fakeSupabase({ ledger: [] }, { messages: 60 });
    const chat = await olderChat(80);
    const conv = s.fake!.db.conversations.find(c => c.id === chat)!;
    // 160 rows now; with the new question the newest-60 read starts at what is now the 59th row from the end.
    const oldestRead = msgs(chat).at(-59)!.seq as number;
    conv.summary = "Synthetic summary"; conv.summary_upto = oldestRead - 1;
    s.failGapRead = true; // were the read made, it would count as a gap
    s.rounds = [[{ delta: "Synthetic newest answer." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true })));
    expect(s.gapReads).toBe(0);
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, summaryIncomplete: false });
    expect(readOrbitDetails(newestReply(chat).orbit_details)).not.toMatchObject({ notices: expect.arrayContaining(["summary_skipped"]) });
  });
  it("a short read under a database cap below historyRows still checks for older rows (review round 2, suggestion 3)", async () => {
    // 60 rows back is far fewer than ORBIT_TOOLS.historyRows, yet 100 older rows were never read: the read must run.
    s.fake = fakeSupabase({ ledger: [] }, { messages: 60 });
    const chat = await olderChat(80);
    const { ORBIT_TOOLS } = await import("@/config/orbit");
    expect(60).toBeLessThan(ORBIT_TOOLS.historyRows);
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true })));
    expect(s.gapReads).toBe(1);
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, summaryIncomplete: true });
  });
  it("a chat whose read reaches past its checkpoint summarizes as before", async () => {
    const chat = await olderChat(3);
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, summaryIncomplete: false });
    expect(readOrbitDetails(newestReply(chat).orbit_details)).not.toMatchObject({ notices: expect.arrayContaining(["summary_skipped"]) });
  });
});

describe("the history read (review round 3)", () => {
  const releases = () => s.rpc.mock.calls.filter(c => c[0] === "release_orbit_turn").length;
  it("a send whose history read fails is refused (503 history_unavailable) before any charge, search or AI call, and the lease is given back", async () => {
    const chat = await olderChat(2);
    const earlier = msgs(chat).map(m => JSON.stringify(m)), ledger = s.fake!.db.ledger!.length, args = s.args.length, searches = tavilyCalls();
    s.failHistoryRead = true;
    const res = await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true }));
    expect(s.historyReads).toBe(1);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "history_unavailable" });
    expect(s.fake!.db.ledger!.length).toBe(ledger); // nothing reserved
    expect(s.args).toHaveLength(args); expect(tavilyCalls()).toBe(searches);
    expect(claims()).toBe(1); expect(releases()).toBe(1);
    // Every earlier row is still there, unchanged; no reply was saved for the new question.
    expect(msgs(chat).slice(0, earlier.length).map(m => JSON.stringify(m))).toEqual(earlier);
    expect(msgs(chat).filter(m => m.role === "assistant")).toHaveLength(2);
  });
  it("a retry whose history read fails keeps the old reply and question byte-for-byte, with nothing reserved", async () => {
    const { chat, reply } = await searchTurn();
    const saved = snapshot(), ledger = s.fake!.db.ledger!.length, args = s.args.length, leases = claims(), freed = releases();
    s.failHistoryRead = true;
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(s.historyReads).toBe(2);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "history_unavailable" });
    expect(snapshot()).toBe(saved);
    expect(msgs(chat).some(m => m.id === reply.id)).toBe(true);
    expect(s.fake!.db.ledger!.length).toBe(ledger); expect(s.args).toHaveLength(args);
    expect(claims() - leases).toBe(1); expect(releases() - freed).toBe(1);
  });
  it("an edit whose history read fails keeps the old words and the old search, with no new search", async () => {
    const { chat, question, reply } = await searchTurn();
    const saved = snapshot(), searches = tavilyCalls();
    s.failHistoryRead = true;
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id }, edit: true, content: "When does the synthetic pool open?" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "history_unavailable" });
    expect(snapshot()).toBe(saved);
    expect(newestQuestion(chat)).toMatchObject({ content: question.content, web_results: question.web_results });
    expect(tavilyCalls()).toBe(searches);
  });
  it("another student's row in the same chat never reaches the AI: the read names the owner (review round 3, suggestion 1)", async () => {
    const chat = await olderChat(2);
    // A row RLS would hide, newest in the chat, so a read without the owner filter would send it.
    await s.fake!.client.from("messages").insert({ conversation_id: chat, user_id: "u2", role: "user", content: "Synthetic other student's private note", status: "complete", model_id: null });
    const ev = await events(await POST(post({ conversationId: chat, content: "When does the synthetic library open?", web: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const sent = JSON.stringify(s.args.at(-1)!.history);
    expect(sent).toContain("Synthetic older question 1"); expect(sent).toContain("synthetic library open");
    expect(sent).not.toContain("other student");
  });
});

// Review round 5 (second-model review): problems 1–4, reproduced with mocked providers and Tavily (no paid call).
describe("review round 5", () => {
  const ok = () => [{ delta: "Synthetic regenerated answer." }, { finish: "stop" as const }, { usage }];
  const tools = (row: Row) => (readOrbitDetails(row.orbit_details) as { tools?: readonly string[] } | null)?.tools ?? [];
  it("Regenerate on a Continue that only reused the earlier search runs no new search (problem 1)", async () => {
    s.rounds = [[{ delta: "Synthetic cut answer [W1]" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "When does the synthetic library open?", web: true })));
    const chat = first[0].conversationId as string;
    s.rounds = [ok()];
    await events(await POST(post({ content: "Continue", conversationId: chat, continueReply: true })));
    const cont = newestReply(chat);
    expect(tools(cont)).toContain("web_search"); // saved as a search reply, though it only reused the search
    expect(tavilyCalls()).toBe(1);
    s.rounds = [ok()];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: cont.id }, thinkingLevel: "medium" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(tavilyCalls()).toBe(1);
    expect(ops().filter(o => o === "search")).toHaveLength(1);
    // The earlier results still reach the AI.
    expect(s.args.at(-1)!.system).toContain("Synthetic library news");
  });
  it("Regenerate and Edit on a Python follow-up that reused a search run no new search (problem 1)", async () => {
    const { chat } = await searchTurn();
    s.rounds = [ok()];
    await events(await POST(post({ conversationId: chat, content: "And on Sundays?", code: true })));
    const follow = newestReply(chat);
    expect(tools(follow)).toEqual(expect.arrayContaining(["web_search", "run_python"]));
    expect(tavilyCalls()).toBe(1);
    s.rounds = [ok()];
    const regen = await events(await POST(post({ conversationId: chat, retry: { replyId: follow.id } })));
    expect(regen.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.at(-1)!.tools?.some(t => t.name === "run_python")).toBe(true); // still a Python turn
    s.rounds = [ok()];
    const edited = await events(await POST(post({ conversationId: chat, retry: { replyId: newestReply(chat).id }, edit: true, content: "And on Saturdays?" })));
    expect(edited.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(newestQuestion(chat)).toMatchObject({ content: "And on Saturdays?" });
    expect(newestQuestion(chat).web_results ?? null).toBeNull();
    expect(tavilyCalls()).toBe(1);
  });
  it("Regenerate on a question whose own search couldn't run asks for it again (problem 1)", async () => {
    vi.stubEnv("TAVILY_API_KEY", "");
    s.rounds = [ok()];
    const first = await events(await POST(post({ content: "When does the synthetic library open?", web: true })));
    const chat = first[0].conversationId as string, reply = newestReply(chat);
    expect(readOrbitDetails(reply.orbit_details)).toMatchObject({ search: "unavailable" });
    expect(tavilyCalls()).toBe(0);
    vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
    s.rounds = [ok()];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(tavilyCalls()).toBe(1);
    expect(newestQuestion(chat).web_results).toBeTruthy();
  });
  it("Regenerate on a course-only follow-up after a search is not refused with course_only_web (problem 1)", async () => {
    const courseId = crypto.randomUUID(), fileId = crypto.randomUUID();
    s.fake!.db.projects.push({ id: courseId, user_id: "u1", name: "Synthetic Biology 101", instructions: "", parent_course_id: null, course_data: null, syllabus_id: null, is_folder: false });
    s.fake!.db.files.push({ id: fileId, user_id: "u1", name: "synthetic-lecture.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 200, page_count: 1, size_bytes: 200,
      project_id: courseId, conversation_id: null, storage_path: `u1/${fileId}/file`, visual_pages: null, image_count: 0, created_at: "2026-12-01" });
    s.fake!.db.file_chunks.push({ file_id: fileId, user_id: "u1", page: 3, chunk_index: 0, content: "Synthetic osmosis passage: water moves toward more solute." });
    const chat = await olderChat(0);
    s.fake!.db.conversations.find(c => c.id === chat)!.project_id = courseId;
    await searchTurn(chat);
    s.rounds = [ok()];
    const follow = await events(await POST(post({ conversationId: chat, content: "What does my lecture say about osmosis?", courseOnly: true })));
    expect(follow.at(-1)).toMatchObject({ t: "done" });
    const reply = newestReply(chat);
    expect(tools(reply)).toContain("web_search"); // it reused the chat's search
    expect(tavilyCalls()).toBe(1);
    s.rounds = [ok()];
    const res = await POST(post({ conversationId: chat, retry: { replyId: reply.id } }));
    expect(res.status).toBe(200);
    expect((await events(res)).at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(tavilyCalls()).toBe(1);
  });
  it("Regenerate on a voice reply ignores the thinking level the screen sends, as Continue does (problem 2)", async () => {
    s.rounds = [ok()];
    const first = await events(await POST(post({ content: "What is a synthetic cell?", voice: true })));
    const chat = first[0].conversationId as string, reply = newestReply(chat);
    expect(reply.model_id).toBe("anthropic-haiku-5-5");
    s.rounds = [ok()];
    const ev = await events(await POST(post({ conversationId: chat, retry: { replyId: reply.id }, thinkingLevel: "medium" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(newestReply(chat).model_id).toBe("anthropic-haiku-5-5");
    expect(s.args.at(-1)!.thinkingLevel).toBeUndefined();
  });
  it("a long chat (1,200 older rows, a 1,000-row cap): a retried Python reply's tool round finds its waiting reply (problem 3)", async () => {
    s.fake = fakeSupabase({ ledger: [] }, { messages: 1000 });
    const chat = await olderChat(600);
    const call = { id: "c1", name: "run_python", args: { code: "print(1)" } };
    const run = () => [{ toolCall: call }, { finish: "tool_calls" as const }, { usage }];
    s.rounds = [run()];
    await events(await POST(post({ content: "Compute one", code: true, conversationId: chat })));
    const old = newestReply(chat);
    s.rounds = [run()];
    const retried = await events(await POST(post({ conversationId: chat, retry: { replyId: old.id } })));
    const waiting = retried.at(-1);
    expect(waiting).toMatchObject({ t: "tool_calls" });
    s.rounds = [[{ delta: "The answer is 1." }, { finish: "stop" }, { usage }]];
    const res = await POST(post({ conversationId: chat, code: true, run: { replyId: waiting.replyId, steps: [{ text: waiting.text, calls: waiting.calls, results: [{ id: "c1", name: "run_python", output: "1", status: "ok" }] }] } }));
    expect(res.status).toBe(200);
    expect((await events(res)).at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(newestReply(chat)).toMatchObject({ id: waiting.replyId, status: "complete", content: "The answer is 1." });
    expect(s.fake!.db.messages.filter(m => String(m.content).startsWith("Synthetic older"))).toHaveLength(1200);
  });
  it("a tool round whose read fails is refused (503 history_unavailable), never taken as an empty chat (problem 3)", async () => {
    const call = { id: "c1", name: "run_python", args: { code: "print(1)" } };
    s.rounds = [[{ toolCall: call }, { finish: "tool_calls" as const }, { usage }]];
    const first = await events(await POST(post({ content: "Compute one", code: true })));
    const chat = first[0].conversationId as string, waiting = first.at(-1);
    const realFrom = s.fake!.client.from.bind(s.fake!.client);
    let failed = 0;
    (s.fake!.client as { from: (t: string) => unknown }).from = (t: string) => {
      const q = realFrom(t) as unknown as { select: (c?: string) => unknown; limit: () => unknown };
      if (t !== "messages") return q;
      const select = q.select.bind(q);
      q.select = (c?: string) => {
        if (c === "id, role, seq, content, model_id") { failed++; q.limit = () => ({ then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic read failure" } }).then(ok) }); }
        return select(c);
      };
      return q;
    };
    const saved = snapshot(), reserved = s.fake!.db.ledger!.length, calls = s.args.length;
    const res = await POST(post({ conversationId: chat, code: true, run: { replyId: waiting.replyId, steps: [{ text: waiting.text, calls: waiting.calls, results: [{ id: "c1", name: "run_python", output: "1", status: "ok" }] }] } }));
    expect(failed).toBe(1);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "history_unavailable" });
    expect(snapshot()).toBe(saved); expect(s.fake!.db.ledger!.length).toBe(reserved); expect(s.args).toHaveLength(calls);
    expect(s.rpc.mock.calls.filter(c => c[0] === "release_orbit_turn").length).toBe(claims());
  });
  it("a study mode is saved only once the answer is reserved: a refused turn keeps the chat's mode (problem 4)", async () => {
    const { chat } = await searchTurn();
    const conv = () => s.fake!.db.conversations.find(c => c.id === chat)!;
    expect(conv().mode).toBe("chat");
    s.refuse = ["chat"];
    const res = await POST(post({ conversationId: chat, content: "Explain how the library hours are set", code: true, mode: "explain" }));
    expect(res.status).toBe(402);
    expect(conv().mode).toBe("chat");
    s.refuse = []; s.rounds = [ok()];
    const ev = await events(await POST(post({ conversationId: chat, content: "Explain how the library hours are set", code: true, mode: "explain" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(conv().mode).toBe("explain");
  });
});

// Second-model re-check after review round 6: an Orbit Regenerate, Try again or Edit picks files exactly as the original
// send did (lib/chat/turn.ts orbitLatestFiles): the retried question's own files, else the latest earlier files, never
// one attached after it. Synthetic files only; mocked providers, no money.
describe("file chats: Regenerate and Edit read the same files as the original send (review round 6 re-check)", () => {
  function upload(o: Row = {}) {
    const id = crypto.randomUUID();
    const row = { id, user_id: "u1", name: "synthetic-notes.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 200, page_count: 1, size_bytes: 200,
      project_id: null, conversation_id: null, storage_path: `u1/${id}/file`, visual_pages: null, image_count: 0, created_at: "2026-12-01", ...o };
    s.fake!.db.files.push(row);
    return row;
  }
  function textFile(marker: string) {
    const f = upload({ name: `synthetic-${marker.toLowerCase()}.txt` });
    s.fake!.db.file_chunks.push({ file_id: f.id, user_id: "u1", page: 1, chunk_index: 0, content: `${marker} synthetic passage: water moves toward more solute.` });
    return f;
  }
  async function scanFile() {
    const { PDFDocument } = await import("pdf-lib");
    const d = await PDFDocument.create(); d.addPage([200, 200]);
    const f = upload({ name: "synthetic-scan.pdf", mime: "application/pdf", status: "needs_ocr", char_count: 0, visual_pages: [1] });
    s.fake!.storage[f.storage_path as string] = { bytes: await d.save(), type: "application/pdf" };
    return f;
  }
  const sentDocs = () => (s.args.at(-1)!.history as unknown as { documents?: { mime: string }[] }[]).flatMap(t => t.documents ?? []);
  const lastSystem = () => String(s.args.at(-1)!.system);
  async function send(body: object) {
    s.rounds = [[{ delta: "Synthetic ok." }, { finish: "stop" }, { usage }]];
    const res = await POST(post(body));
    const ev = await events(res);
    return { status: res.status, done: ev.at(-1) };
  }

  it("Regenerate and Edit of a follow-up after a small text file still read the file", async () => {
    const chat = await olderChat(0);
    const f = textFile("ZEBRA-MARKER");
    expect((await send({ content: "Summarise my notes", attachmentIds: [f.id], conversationId: chat })).done).toMatchObject({ t: "done", status: "complete" });
    const original = (await send({ content: "Which way does it go?", conversationId: chat })).done;
    expect(original).toMatchObject({ t: "done", status: "complete" });
    expect(original.grounding).not.toBe("none");
    expect(lastSystem()).toContain("ZEBRA-MARKER");
    const followUp = newestQuestion(chat);

    s.args = [];
    const regen = await send({ conversationId: chat, retry: { replyId: newestReply(chat).id } });
    expect(regen.done).toMatchObject({ t: "done", status: "complete", grounding: original.grounding });
    expect(lastSystem()).toContain("ZEBRA-MARKER");
    expect(after(chat, followUp.seq as number)).toHaveLength(1);

    s.args = [];
    const edit = await send({ conversationId: chat, retry: { replyId: newestReply(chat).id }, edit: true, content: "Which way exactly?" });
    expect(edit.done).toMatchObject({ t: "done", status: "complete", grounding: original.grounding });
    expect(lastSystem()).toContain("ZEBRA-MARKER");
    expect(newestQuestion(chat)).toMatchObject({ id: followUp.id, content: "Which way exactly?" });
    expect(after(chat, followUp.seq as number)).toHaveLength(1);
  });

  it("Regenerate and Edit of a follow-up after a scanned PDF still send its pages", async () => {
    const chat = await olderChat(0);
    const f = await scanFile();
    expect((await send({ content: "Read this scan", attachmentIds: [f.id], conversationId: chat })).done).toMatchObject({ t: "done" });
    expect((await send({ content: "Which page has the diagram?", conversationId: chat })).done).toMatchObject({ t: "done" });
    expect(sentDocs()).toHaveLength(1);
    const provider = s.args.at(-1)!.provider;

    s.args = [];
    expect((await send({ conversationId: chat, retry: { replyId: newestReply(chat).id } })).done).toMatchObject({ t: "done" });
    expect(s.args.at(-1)!.provider).toBe(provider);
    expect(sentDocs()).toHaveLength(1);
    expect(sentDocs()[0].mime).toBe("application/pdf");

    s.args = [];
    expect((await send({ conversationId: chat, retry: { replyId: newestReply(chat).id }, edit: true, content: "Which page shows the diagram?" })).done).toMatchObject({ t: "done" });
    expect(sentDocs()).toHaveLength(1);
  });

  it("a retried question with its own file reads that file, as its original send did", async () => {
    const chat = await olderChat(0);
    const a = textFile("ALPHA-MARKER");
    expect((await send({ content: "Summarise my first notes", attachmentIds: [a.id], conversationId: chat })).done).toMatchObject({ t: "done" });
    const b = textFile("BRAVO-MARKER");
    expect((await send({ content: "Now summarise these notes", attachmentIds: [b.id], conversationId: chat })).done).toMatchObject({ t: "done" });
    expect(lastSystem()).toContain("BRAVO-MARKER");
    const question = newestQuestion(chat);
    expect(question.attachment_ids).toEqual([b.id]);

    s.args = [];
    expect((await send({ conversationId: chat, retry: { replyId: newestReply(chat).id } })).done).toMatchObject({ t: "done", status: "complete" });
    expect(lastSystem()).toContain("BRAVO-MARKER");

    s.args = [];
    expect((await send({ conversationId: chat, retry: { replyId: newestReply(chat).id }, edit: true, content: "Now summarise these notes briefly" })).done).toMatchObject({ t: "done", status: "complete" });
    expect(lastSystem()).toContain("BRAVO-MARKER");
    expect(newestQuestion(chat)).toMatchObject({ id: question.id, attachment_ids: [b.id] });
  });
});
