// #146 PR 8a: Orbit tool rounds with Run Python and the computer folder, through the shared chat engine. Mocked auth,
// database, ledger, lease, providers and Tavily (a fetch stub): no live model or search call, no money.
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
import { callHash, roundRequestId, roundTextHash, stepsHash } from "@/lib/chat/turn";
import { parseToolDetails } from "@/lib/orbit/details";
import { FOLDER_TOOLS } from "@/lib/folder/tools";
import { TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";
import type { Step } from "@/lib/folder/run";
import { reservationMicros } from "@/lib/chat/context";
import { getModel } from "@/config/models";
import { ORBIT, ORBIT_TOOLS } from "@/config/orbit";
import { CONTEXT } from "@/config/context";
import { CODE_TOOLS } from "@/lib/code/tools";
import { estimateTokens } from "@/lib/chat/context";
import { fitToolContext } from "@/lib/chat/tool-context";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const page = { title: "Synthetic library news", url: "https://example.org/news", content: "The synthetic library opens at 9." };
const tavily = vi.fn();
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;
const names = (i: number) => (s.args[i]?.tools ?? []).map(t => t.name);
const claims = () => s.rpc.mock.calls.filter(c => c[0] === "claim_orbit_turn").length;
const releases = () => s.rpc.mock.calls.filter(c => c[0] === "release_orbit_turn").length;

const py = { id: "call_py_1", name: "run_python", args: { code: "print(sum([3, 4, 5]) / 3)" } };
const list = { id: "call_ls_1", name: "list_files", args: { path: "" } };
const write = { id: "call_wr_1", name: "write_file", args: { path: "notes.md", content: "Synthetic notes" } };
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

describe("choosing Python or the folder (items 12, 14, 45)", () => {
  it("a message the Python rule matches, sent without Run Python, is a plain Orbit turn with no tools", async () => {
    const text = await (await POST(post({ content: "Calculate the mean of 3, 4 and 5" }))).text();
    expect(text).not.toContain('"orbit":true');
    expect(s.args.every(a => !a.tools?.length)).toBe(true);
  });
  it("Run Python makes a tool turn that offers only run_python: no search tool, no folder, no plugins", async () => {
    const ev = await events(await POST(post({ content: "Calculate the mean of 3, 4 and 5", code: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(names(0)).toEqual(["run_python"]);
    expect(reply().orbit_details).toMatchObject({ tools: ["run_python"], status: "complete" });
    expect(tavily).not.toHaveBeenCalled();
  });
  it("the folder (a name only) offers the folder tools and not Python", async () => {
    await events(await POST(post({ content: "What's in my notes folder?", folder: { name: "Synthetic notes" } })));
    expect(names(0)).toEqual(FOLDER_TOOLS.map(t => t.name));
    expect(s.args[0].system).toContain("Synthetic notes");
    expect(reply().orbit_details).toMatchObject({ tools: ["folder"] });
  });
  it.each([
    ["a path", { folder: { name: "C:\\Users\\synthetic" } }],
    ["a file list", { folder: { name: "notes", files: ["a.txt"] } }],
    ["a non-boolean code", { code: "yes" }],
    ["Continue with Python", { code: true, continueReply: true, conversationId: crypto.randomUUID() }],
  ])("refuses %s before any read or charge", async (_, extra) => {
    const res = await POST(post({ content: "Synthetic question", ...extra }));
    expect(res.status).toBe(400);
    noCharge(0);
  });
  it("Search the web with Python searches once, and the AI is still offered no search tool", async () => {
    const { replyId, chat } = await firstRound({ code: true, web: true }, py);
    expect(names(0)).toEqual(["run_python"]);
    expect(tavily).toHaveBeenCalledTimes(1);
    s.rounds = [answer()];
    const ev = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(tavily).toHaveBeenCalledTimes(1);
    expect(names(1)).toEqual(["run_python"]);
    expect(reply().orbit_details).toMatchObject({ tools: ["web_search", "run_python"] });
  });
});

describe("a tool round (items 1, 2, 3, 8, 11)", () => {
  it("round 1 waits for the calls; round 2 continues the same reply on the same AI with its own ledger ID", async () => {
    const { ev, chat, replyId } = await firstRound({ code: true }, py);
    expect(ev.at(-1)).toMatchObject({ t: "tool_calls", replyId, calls: [expect.objectContaining({ id: py.id, name: "run_python" })] });
    expect(reply()).toMatchObject({ status: "partial" });
    const waiting = parseToolDetails(reply().orbit_details)!;
    expect(waiting).toMatchObject({ status: "waiting", tools: ["run_python"], waiting: [{ id: py.id, name: "run_python", argsHash: callHash(py) }], steps: stepsHash([]) });
    expect(claims()).toBe(1); expect(releases()).toBe(1); // the lease isn't held while the browser runs the code

    s.rounds = [answer()];
    const done = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
    expect(done.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(reply()).toMatchObject({ id: replyId, status: "complete" });
    expect(reply().content).toContain("The mean is 4.");
    expect(s.args[1].provider).toBe(s.args[0].provider);
    expect(JSON.stringify(s.args[1].history)).toContain("4.0"); // the result reached the AI
    const ids = reserves().map(c => c[1]);
    expect(ids).toEqual([roundRequestId(replyId, 1), roundRequestId(replyId, 2)]);
    expect(claims()).toBe(2); expect(releases()).toBe(2);
  });

  it("a folder turn can take two rounds, each saved as waiting with the earlier rounds' hash", async () => {
    const { chat, replyId } = await firstRound({ folder: { name: "Synthetic notes" } }, list);
    s.rounds = [asks(write)];
    const second = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([list])] }, folder: { name: "Synthetic notes" } })));
    expect(second.at(-1)).toMatchObject({ t: "tool_calls", calls: [expect.objectContaining({ name: "write_file" })] });
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ status: "waiting", waiting: [{ name: "write_file" }], steps: stepsHash([step([list]) as Step]) });
    s.rounds = [answer("Saved your notes.")];
    const declined = { ...step([write]), results: [{ id: write.id, name: write.name, output: "The student declined this change.", status: "declined" }] };
    const third = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([list]), declined] }, folder: { name: "Synthetic notes" } })));
    expect(third.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(reserves().map(c => c[1])).toEqual([1, 2, 3].map(n => roundRequestId(replyId, n)));
  });

  it("the same round sent twice is refused the second time, with no second charge or provider call", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    s.rounds = [answer()];
    const body = { conversationId: chat, run: { replyId, steps: [step([py])] }, code: true };
    await events(await POST(post(body)));
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    const again = await POST(post(body));
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: "bad_request", tool: true });
    noCharge(0);
  });

  it("a second round sent at the same time gets orbit_busy and nothing is charged", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.claimed = false;
    const res = await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "orbit_busy" });
    noCharge(0);
  });

  it("the lease is released after a round that fails", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    s.rounds = [[{ fail: ["server", 500, false] }]];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(k => vi.spyOn(console, k).mockImplementation(() => {}));
    await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
    expect(releases()).toBe(claims());
    // Nothing private in logs: no code, no tool result, no folder name (item 30).
    const logged = JSON.stringify(spies.flatMap(spy => spy.mock.calls));
    for (const secret of ["print(sum", "4.0", "Work out the mean"]) expect(logged).not.toContain(secret);
    spies.forEach(spy => spy.mockRestore());
  });

  it("if the AI is gone before the next round, the round is refused with nothing charged and no other AI called", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.keys.xai = false;
    const res = await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "orbit_tool_unavailable", tool: true });
    noCharge(0);
  });
});

describe("refused rounds: before any lease, reservation, provider call or write (items 1, 7, 9, 31, 43)", () => {
  type Ctx = { chat: string; replyId: string };
  const cases: [string, (c: Ctx) => object][] = [
    ["a different reply", c => ({ conversationId: c.chat, run: { replyId: crypto.randomUUID(), steps: [step([py])] }, code: true })],
    ["changed arguments", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([{ ...py, args: { code: "print(2)" } }])] }, code: true })],
    ["a missing result", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [{ text: "", calls: [], results: [] }] }, code: true })],
    ["an extra result", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([py, { ...py, id: "call_py_2" }])] }, code: true })],
    ["a repeated call", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([py, py])] }, code: true })],
    ["a renamed call", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([{ ...py, name: "read_file" }])] }, code: true })],
    ["a browser web result", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([{ id: py.id, name: "web_search", args: { query: "synthetic" } }])] }, code: true })],
    ["an earlier round that wasn't accepted", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([list]), step([py])] }, code: true })],
    ["new content", c => ({ conversationId: c.chat, content: "Something new", run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["new attachments", c => ({ conversationId: c.chat, attachmentIds: [crypto.randomUUID()], run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["voice", c => ({ conversationId: c.chat, voice: true, run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["Continue", c => ({ conversationId: c.chat, continueReply: true, run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["a quiz start", c => ({ conversationId: c.chat, startQuiz: true, run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["Search the web", c => ({ conversationId: c.chat, web: true, run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["a folder the turn didn't use", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([py])] }, code: true, folder: { name: "Synthetic" } })],
    ["no chat", c => ({ run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
    ["malformed steps", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: "all of them" } })],
    // Review round 1, problem 1: the latest round's text is the AI's, exactly as streamed; the browser can't change it.
    ["changed assistant text", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([py], "I already said the mean is 99.")] }, code: true })],
    ["assistant text over the message limit", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([py], "Let me check." + " synthetic".repeat(ORBIT.messageChars / 9))] }, code: true })],
    ["changed call provider data", c => ({ conversationId: c.chat, run: { replyId: c.replyId, steps: [step([{ ...py, meta: { thoughtSignature: "synthetic" } }])] }, code: true })],
    ["a thinking level the turn didn't use", c => ({ conversationId: c.chat, thinkingLevel: "high", run: { replyId: c.replyId, steps: [step([py])] }, code: true })],
  ];
  it.each(cases)("refuses %s", async (_, make) => {
    const ctx = await firstRound({ code: true }, py);
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.rpc.mockClear();
    const before = s.fake!.db.messages.length, saved = JSON.stringify(reply());
    const res = await POST(post(make(ctx)));
    expect(res.status).toBe(400);
    noCharge(0);
    expect(claims()).toBe(0);
    expect(s.fake!.db.messages).toHaveLength(before);
    expect(JSON.stringify(reply())).toBe(saved);
  });
  it("refuses a round for a finished reply, and a folder turn's round without its folder", async () => {
    const folder = await firstRound({ folder: { name: "Synthetic notes" } }, list);
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    expect((await POST(post({ conversationId: folder.chat, run: { replyId: folder.replyId, steps: [step([list])] } }))).status).toBe(400);
    s.rounds = [answer()];
    const plain = await events(await POST(post({ content: "Calculate 2 + 2", code: true })));
    expect(plain.at(-1)).toMatchObject({ t: "done", status: "complete" });
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    expect((await POST(post({ conversationId: reply().conversation_id, run: { replyId: reply().id, steps: [step([py])] }, code: true }))).status).toBe(400);
    noCharge(0);
  });
  it("another student's round is refused, and signed out is 401", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.user = "u2";
    expect((await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }))).status).toBe(400);
    s.authError = Response.json({ error: "not_signed_in" }, { status: 401 });
    expect((await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }))).status).toBe(401);
    noCharge(0);
  });
  it("Continue on a Python reply is a new turn with its own reply, not a reopened round", async () => {
    s.rounds = [[{ delta: "The mean" }, { finish: "length" }, { usage }]];
    await events(await POST(post({ content: "Calculate the mean", code: true })));
    const first = reply().id;
    s.rounds = [answer(" is 4.")];
    await events(await POST(post({ content: "Continue", conversationId: reply().conversation_id, continueReply: true })));
    expect(reply().id).not.toBe(first);
    expect(names(1)).toEqual([]); // Continue continues text only
  });
});

describe("review round 1: text seal, thinking level, resend, reload, deadline (items 1, 6, 8, 9)", () => {
  it("a waiting reply saves a hash of the round's streamed text; the matching round is accepted", async () => {
    const { ev, chat, replyId } = await firstRound({ code: true }, py);
    const sent = ev.at(-1);
    expect(sent).toMatchObject({ t: "tool_calls", text: "Let me check." });
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ textHash: roundTextHash("Let me check.", [{}]) });
    s.rounds = [answer()];
    const done = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py], sent.text)] }, code: true })));
    expect(done.at(-1)).toMatchObject({ t: "done", status: "complete" });
    // The AI gets back its own words, not the browser's.
    expect(JSON.stringify(s.args[1].history)).toContain("Let me check.");
  });
  it("a record waiting without the text hash (older shape) is refused before any charge", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    const older = { ...(reply().orbit_details as Record<string, unknown>) };
    delete older.textHash;
    reply().orbit_details = older;
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.rpc.mockClear();
    expect(parseToolDetails(older)).not.toBeNull(); // still readable
    expect((await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }))).status).toBe(400);
    noCharge(0); expect(claims()).toBe(0);
  });
  it("the turn's thinking level is saved and kept on every round; leaving it out later is refused", async () => {
    const { chat, replyId } = await firstRound({ code: true, thinkingLevel: "high" }, py);
    expect(s.args[0].thinkingLevel).toBe("high");
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ thinkingLevel: "high" });
    vi.mocked(budget.reserve).mockClear();
    expect((await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }))).status).toBe(400);
    expect((await POST(post({ conversationId: chat, thinkingLevel: "low", run: { replyId, steps: [step([py])] }, code: true }))).status).toBe(400);
    noCharge(1);
    s.rounds = [answer()];
    const done = await events(await POST(post({ conversationId: chat, thinkingLevel: "high", run: { replyId, steps: [step([py])] }, code: true })));
    expect(done.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args[1].thinkingLevel).toBe("high");
  });
  it("a failed round can't be resent: it is refused with no second charge or provider call (Try again is the way)", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    s.rounds = [[{ fail: ["server", 500, false] }]];
    const body = { conversationId: chat, run: { replyId, steps: [step([py])] }, code: true };
    const failed = await events(await POST(post(body)));
    expect(failed.at(-1)).toMatchObject({ t: "error", details: { status: "failed" } });
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.rpc.mockClear();
    const again = await POST(post(body));
    expect(again.status).toBe(400);
    noCharge(0); expect(claims()).toBe(0);
  });
  it("GET after round 1 returns the reply as partial and waiting (a closed tab), never complete", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    const got = await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
    const saved = got.messages.find((m: { id: string }) => m.id === replyId);
    expect(saved).toMatchObject({ role: "assistant", status: "partial", orbit_details: { status: "waiting", tools: ["run_python"], waiting: [{ name: "run_python" }] } });
    expect(got.messages.at(-1).id).toBe(replyId);
  });
  it("a slow AI in round 2 hits that round's own deadline: settled uncertain, not complete, lease released", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    s.deadlineMs = 80;
    s.rounds = [[{ delta: "Working on it" }, { hang: true }]];
    const ev = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
    expect(ev.at(-1)).toMatchObject({ t: "error", code: "timeout", details: { status: "failed" } });
    const round2 = s.fake!.db.ledger.find(r => r.request_id === roundRequestId(replyId, 2));
    expect(round2).toMatchObject({ state: "uncertain" });
    expect(reply().status).not.toBe("complete");
    expect(reply().content).toContain("Working on it"); // the part that streamed is kept
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ status: "failed" });
    expect(releases()).toBe(claims());
  });
  it("each round gets its own deadline: time spent before it (running the code, waiting for the student) doesn't count", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    await new Promise(r => setTimeout(r, 120)); // the browser runs the code, longer than the deadline below
    s.deadlineMs = 100;
    s.rounds = [answer()];
    const ev = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
  });
});

describe("files with Run Python (items 11, 57)", () => {
  const file = (o: Record<string, unknown>) => {
    const id = crypto.randomUUID();
    const row = { id, user_id: "u1", name: "synthetic.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 200, page_count: 1, size_bytes: 200,
      project_id: null, conversation_id: null, storage_path: `u1/${id}/file`, visual_pages: null, image_count: 0, ...o };
    s.fake!.db.files.push(row);
    return row;
  };
  it("a data file with Run Python takes the file turn on the tool order's AI (Grok) and offers run_python", async () => {
    const f = file({ name: "synthetic-grades.csv", mime: "text/csv" });
    s.fake!.db.file_chunks.push({ file_id: f.id, user_id: "u1", page: 1, chunk_index: 0, content: "student,grade\nA,71\nB,84" });
    s.rounds = [asks(py)];
    const ev = await events(await POST(post({ content: "Work out the mean grade", attachmentIds: [f.id], code: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "xai-default" });
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(names(0)).toEqual(["run_python"]);
    expect(s.args[0].system).toContain("synthetic-grades.csv");
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ status: "waiting", tools: ["run_python"] });
  });
  it("a scanned PDF with Run Python goes to the page models (Claude Sonnet 5.5) and still offers run_python", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const d = await PDFDocument.create(); d.addPage([200, 200]);
    const f = file({ name: "scan.pdf", mime: "application/pdf", status: "needs_ocr", char_count: 0, page_count: 1, visual_pages: [1] });
    s.fake!.storage[f.storage_path as string] = { bytes: await d.save(), type: "application/pdf" };
    s.rounds = [answer()];
    const ev = await events(await POST(post({ content: "Add up the numbers on this page", attachmentIds: [f.id], code: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "anthropic-default" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(names(0)).toEqual(["run_python"]);
  });
});

describe("limits (items 4, 5, 32)", () => {
  it("tools are withheld when a final answer after them wouldn't fit, and the answer still finishes", async () => {
    s.keys.xai = false; // Claude Sonnet 5.5
    // Room left for a plain answer of up to about 12,000 tokens, but not for a round plus a final answer after it.
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(getModel("anthropic-default")!, 12_000, ORBIT.answerOutput);
    const ev = await events(await POST(post({ content: "Calculate the mean of 3, 4 and 5", code: true })));
    expect(s.args[0].provider).toBe("anthropic");
    expect(names(0)).toEqual([]);
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(reply().orbit_details).toMatchObject({ notices: expect.arrayContaining(["tools_withheld"]) });
  });
  /** A long Grok chat whose stored summary (left out of the early caps) pushes the built request past the tool cap. */
  function longChatWithSummary() {
    const chat = crypto.randomUUID();
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "xai", mode: "chat", title: "Synthetic", summary: "Synthetic earlier study notes. ".repeat(1_000), summary_upto: -100, project_id: null });
    for (let i = 0; i < 24; i++) s.fake!.db.messages.push({ id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq: -60 + i, role: i % 2 ? "assistant" : "user", kind: "text", content: `Synthetic message ${i}. ${"Osmosis moves water. ".repeat(150)}`, status: "complete", attachment_ids: [] });
    // Room for a request of about 15,000 tokens and a final answer after a tools round, and nothing more.
    const grok = getModel("xai-default")!;
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(grok, 15_000, ORBIT.answerOutput) - reservationMicros(grok, 15_000 + 10_000, ORBIT.answerOutput);
    return chat;
  }
  it("review round 2: the request as built leaves no room for a final answer after tools, so none are offered and the answer finishes", async () => {
    const chat = longChatWithSummary();
    s.rounds = [answer()];
    const ev = await events(await POST(post({ content: "Calculate the mean of 3, 4 and 5", conversationId: chat, code: true })));
    // Tools passed the early check (the tool cap was above 0), and only the room check before the call took them away.
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "xai-default" });
    expect(s.args).toHaveLength(1);
    expect(names(0)).toEqual([]);
    expect(s.args[0].system).toContain("there wasn't room within this question's limit to use tools");
    expect(s.args[0].system).toContain("Synthetic earlier study notes.");
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const notices = (reply().orbit_details as { notices: string[] }).notices;
    expect(notices.filter(n => n === "tools_withheld")).toHaveLength(1);
    expect(reply()).toMatchObject({ status: "complete" });
    expect(reserves()).toHaveLength(1);
    expect(s.fake!.db.ledger).toHaveLength(1);
    // Four spend reads: tools decision, due summary, this room check, then the reservation check.
    expect(s.spendReads).toBe(4);
  });
  it("review round 2: a ledger read that fails at that room check refuses before any charge", async () => {
    const chat = longChatWithSummary();
    s.spendFailAt = 3; // 1: tools decision, 2: the due summary, 3: the room check before a tools round
    const res = await POST(post({ content: "Calculate the mean of 3, 4 and 5", conversationId: chat, code: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "reserve_failed" });
    noCharge(0);
    expect(s.spendReads).toBe(3);
  });
  it("review round 3 suggestion: the room check (read 3) and the reservation check (read 4) are separate reads, each refusing before any charge", async () => {
    // If the room check were gone, read 4 would never happen and this would answer instead of refusing.
    const chat = longChatWithSummary();
    s.spendFailAt = 4;
    const res = await POST(post({ content: "Calculate the mean of 3, 4 and 5", conversationId: chat, code: true }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "reserve_failed" });
    noCharge(0);
    expect(s.spendReads).toBe(4);
  });
  it("a short Grok chat gets tools on its second round", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    s.rounds = [asks({ ...py, id: "call_py_2" })];
    await events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
    expect(names(1)).toEqual(["run_python"]);
  });
  it("the ninth call in a turn is refused", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    for (let i = 0; i < 7; i++) s.fake!.db.ledger.push({ request_id: crypto.randomUUID(), user_id: "u1", conversation_id: chat, operation: "chat", metadata: { parentRequestId: replyId }, state: "settled", reserved_micros: 1, actual_micros: 1 });
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    const res = await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }));
    const text = await res.text();
    expect(text).toContain("orbit_call_limit");
    expect(s.args).toHaveLength(0);
  });
  it("an over-long tool result is shortened under the data wrapper, and the notice is saved", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    s.rounds = [answer()];
    const long = { ...step([py]), results: [result(py, "synthetic row,".repeat(5_000))] };
    await events(await POST(post({ conversationId: chat, run: { replyId, steps: [long] }, code: true })));
    expect(reply().orbit_details).toMatchObject({ notices: expect.arrayContaining(["results_shortened"]) });
  });
});

describe("the folder chat rules (items 25, 26, 53, 54, 55, 56)", () => {
  async function folderChat() {
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    return reply().conversation_id as string;
  }
  it("a later plain-looking question in a folder chat takes the tool path (one AI), not voting", async () => {
    const chat = await folderChat();
    const ev = await events(await POST(post({ content: "Thanks, and what is osmosis?", conversationId: chat })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(names(1)).toEqual([]); // the folder chip is off: no folder tools
  });
  it("a chat with only images or search isn't a folder chat", async () => {
    await events(await POST(post({ content: "Latest synthetic news", web: true })));
    const chat = reply().conversation_id as string;
    const text = await (await POST(post({ content: "Explain osmosis", conversationId: chat }))).text();
    expect(text).not.toContain('"orbit":true');
  });
  it("an image-only chat isn't a folder chat (Create image sends no folder content)", async () => {
    const chat = crypto.randomUUID(), prompt = "A synthetic diagram of a cell";
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "openai", mode: "chat", title: "Synthetic", summary: null, summary_upto: null, project_id: null });
    s.fake!.db.messages.push(
      { id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq: -2, role: "user", kind: "text", content: prompt, status: "complete", attachment_ids: [] },
      { id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq: -1, role: "assistant", kind: "image", image_path: "u1/synthetic.png", content: prompt, status: "complete", model_id: "openai-image", attachment_ids: [] });
    const text = await (await POST(post({ content: "Explain osmosis", conversationId: chat }))).text();
    expect(text).not.toContain('"orbit":true');
  });
  it("refuses the turn when the folder check can't be read, rather than voting", async () => {
    const chat = await folderChat();
    s.fake = fakeSupabase({ ...s.fake!.db }, {}, { missingColumns: ["orbit_details"] });
    const res = await POST(post({ content: "And osmosis?", conversationId: chat }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "load_failed", tool: true });
  });
  it("saves no memory from a folder chat, on the folder turn or later; a Python-only chat keeps today's rule", async () => {
    s.memory = true;
    s.rounds = [answer("Done. [[remember: Synthetic student likes tables]]")];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const chat = reply().conversation_id as string;
    s.rounds = [answer("Sure. [[remember: Synthetic student studies biology]]")];
    await events(await POST(post({ content: "And osmosis?", conversationId: chat })));
    expect(personal.saveMemories).not.toHaveBeenCalled();
    s.rounds = [answer("4. [[remember: Synthetic student likes maths]]")];
    await events(await POST(post({ content: "Calculate 2 + 2", code: true })));
    expect(personal.saveMemories).toHaveBeenCalledTimes(1);
  });
  it("voice in a folder chat, or with Python or the folder, is refused with a clear code and no charge", async () => {
    const chat = await folderChat();
    vi.mocked(budget.reserve).mockClear(); s.args = [];
    for (const body of [{ conversationId: chat }, { code: true }, { folder: { name: "Synthetic notes" } }]) {
      const res = await POST(post({ content: "What is osmosis?", voice: true, ...body }));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "voice_tools", tool: true });
    }
    noCharge(0);
  });
  it("course-only refuses Python and the folder, like search", async () => {
    const res = await POST(post({ content: "Calculate the mean", courseOnly: true, code: true, conversationId: undefined }));
    expect([400, 404]).toContain(res.status);
    const chat = crypto.randomUUID();
    s.fake!.db.projects.push({ id: "p1", user_id: "u1", name: "Synthetic course" });
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "openai", mode: "chat", title: "Synthetic", summary: null, summary_upto: null, project_id: "p1", course_only: true });
    for (const extra of [{ code: true }, { folder: { name: "Synthetic notes" } }]) {
      const r = await POST(post({ content: "Calculate the mean", conversationId: chat, courseOnly: true, ...extra }));
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "course_only_tools", tool: true });
    }
    noCharge(0);
  });
  it("quiz chats refuse Python and the folder, and so does a quiz start", async () => {
    const chat = crypto.randomUUID();
    s.fake!.db.conversations.push({ id: chat, user_id: "u1", orbit_mode: true, provider: "openai", mode: "quiz", title: "Synthetic quiz", summary: null, summary_upto: null, project_id: null });
    for (const extra of [{ code: true }, { folder: { name: "Synthetic notes" } }]) {
      const r = await POST(post({ content: "Next question", conversationId: chat, ...extra }));
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "tools_quiz_chat", tool: true });
    }
    const start = await POST(post({ content: "Start the quiz", conversationId: chat, startQuiz: true, code: true }));
    expect(start.status).toBe(400);
    noCharge(0);
  });
});

describe("who reads the folder is named before sending (items 24, 25)", () => {
  it("names the one AI for the folder or Python with no paid call, and every company that has read this folder chat", async () => {
    const none = await (await GET(new Request("http://x/api/orbit?tools=files"))).json();
    expect(none.files).toBeNull();
    const ai = await (await GET(new Request("http://x/api/orbit?tools=files&tools_on=1"))).json();
    expect(ai.files).toMatchObject({ modelId: "xai-default", label: "Grok 4.7", company: "xAI" });
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const chat = reply().conversation_id as string;
    s.keys.xai = false;
    s.rounds = [answer()];
    await events(await POST(post({ content: "And osmosis?", conversationId: chat })));
    const later = await (await GET(new Request(`http://x/api/orbit?tools=files&tools_on=1&conversationId=${chat}`))).json();
    expect(later.files).toMatchObject({ company: "Anthropic" });
    expect(later.readers.map((r: { company: string }) => r.company).sort()).toEqual(["Anthropic", "xAI"]);
    expect(budget.reserve).toHaveBeenCalledTimes(2); // the two answers; the previews cost nothing
  });
});

describe("second-model review of ebed7c7", () => {
  it("finding 1: a replayed round that passed its checks while the first copy ran is refused under the lease, with no charge, call or write", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    const body = { conversationId: chat, run: { replyId, steps: [step([py])] }, code: true };
    // Copy B stalls at the lease, after its early checks passed on the waiting reply; copy A then runs the round to the end.
    let reached!: () => void, open!: () => void;
    const atLease = new Promise<void>(r => { reached = r; }), gate = new Promise<void>(r => { open = r; });
    let stall = true;
    s.rpc.mockImplementation(async (name: string) => {
      if (name === "claim_orbit_turn" && stall) { stall = false; reached(); await gate; }
      return { data: name === "claim_orbit_turn" ? s.claimed : null, error: null };
    });
    const b = POST(post(body));
    await atLease;
    s.rounds = [answer()];
    const a = await events(await POST(post(body)));
    expect(a.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const messages = JSON.stringify(s.fake!.db.messages), ledger = JSON.stringify(s.fake!.db.ledger);
    expect(reserves()).toHaveLength(2); expect(s.args).toHaveLength(2);
    open();
    const res = await b;
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_request", tool: true });
    expect(reserves()).toHaveLength(2); expect(s.args).toHaveLength(2);
    expect(JSON.stringify(s.fake!.db.messages)).toBe(messages);
    expect(JSON.stringify(s.fake!.db.ledger)).toBe(ledger);
    expect(reply()).toMatchObject({ id: replyId, status: "complete" });
    expect(claims()).toBe(3); expect(releases()).toBe(3); // B gave its lease back
  });

  /** Round 1 on this AI with tools; then only room for a plain final answer, so round 2's tools are withheld. */
  async function withheldSecondRound(provider: string, id: string, round2: StreamEvent[]) {
    s.keys = { xai: false, anthropic: false, openai: false, google: false, [provider]: true };
    const { chat, replyId } = await firstRound({ code: true }, py);
    expect(s.args[0].provider).toBe(provider);
    expect(s.args[0].toolChoice).toBeUndefined();
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(getModel(id)!, 12_000, ORBIT.answerOutput);
    s.rounds = [round2];
    return events(await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true })));
  }
  it.each([["xai", "xai-default"], ["anthropic", "anthropic-default"], ["openai", "openai-default"]])(
    "finding 2: a later round with tools withheld on %s still sends the tools, with tool choice none, counted as input", async (provider, id) => {
      const ev = await withheldSecondRound(provider, id, answer());
      expect(s.args).toHaveLength(2);
      expect(s.args[1].provider).toBe(provider);
      expect(names(1)).toEqual(["run_python"]);
      expect(s.args[1].toolChoice).toBe("none");
      expect(s.args[1].system).toContain("there wasn't room within this question's limit to use tools");
      expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
      expect(reply().orbit_details).toMatchObject({ status: "complete", notices: expect.arrayContaining(["tools_withheld"]) });
      // The definitions count as input in the reservation, beside the earlier round's call and result.
      const meta = reserves()[1][5] as { usageContext: { toolTokens: number; offeredToolCount: number; offeredToolSchemaTokens: number; toolSafetyAllowanceTokens: number } };
      expect(meta.usageContext.offeredToolCount).toBe(0);
      // Second-model suggestion (fix round 4): with the same 400-token safety allowance as offered tools.
      expect(meta.usageContext.toolTokens).toBe(fitToolContext([step([py]) as Step], CONTEXT.toolInputTokens)!.tokens + estimateTokens(JSON.stringify(CODE_TOOLS)) + 400);
      // Second-model check (fix round 5): and the usage record lists that 400 as the allowance, as offered tools do.
      expect(meta.usageContext.toolSafetyAllowanceTokens).toBe(400);
      expect(meta.usageContext.offeredToolSchemaTokens).toBe(0);
    });
  it("finding 2: a tool call the AI makes anyway on a withheld round is never run; the reply ends unfinished", async () => {
    const ev = await withheldSecondRound("anthropic", "anthropic-default", [{ delta: "Let me run it again." }, { toolCall: { ...py, id: "call_py_2" } }, { finish: "tool_calls" }, { usage }]);
    expect(s.args[1].toolChoice).toBe("none");
    expect(ev.some(e => e.t === "tool_calls")).toBe(false);
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "partial" });
    expect(reply()).toMatchObject({ status: "partial" });
    expect(parseToolDetails(reply().orbit_details)).toMatchObject({ status: "partial", waiting: [], finishReason: "unknown" });
    expect(reserves()).toHaveLength(2);
  });
  it("finding 2: a first round with no room for tools still sends none (no tool history to keep)", async () => {
    s.keys.xai = false;
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(getModel("anthropic-default")!, 12_000, ORBIT.answerOutput);
    await events(await POST(post({ content: "Calculate the mean of 3, 4 and 5", code: true })));
    expect(names(0)).toEqual([]);
    expect(s.args[0].toolChoice).toBeUndefined();
  });

  it("finding 3: large file reads shortened to fit still leave tools on the next round", async () => {
    const reads = [1, 2, 3, 4].map(n => ({ id: `call_rd_${n}`, name: "read_file", args: { path: `notes-${n}.md` } }));
    const { chat, replyId } = await firstRound({ folder: { name: "Synthetic notes" } }, ...reads);
    // Four reads at the size limit: far past the request's limit as sent by the browser, within it once shortened.
    const big = { ...step(reads), results: reads.map(c => result(c, "Synthetic lecture line about osmosis. ".repeat(1_600))) };
    expect(estimateTokens(JSON.stringify([big]))).toBeGreaterThan(CONTEXT.maximumInputTokens);
    s.rounds = [asks(list)];
    const ev = await events(await POST(post({ conversationId: chat, run: { replyId, steps: [big] }, folder: { name: "Synthetic notes" } })));
    expect(names(1)).toEqual(FOLDER_TOOLS.map(t => t.name));
    expect(s.args[1].toolChoice).toBeUndefined();
    expect(ev.at(-1)).toMatchObject({ t: "tool_calls", calls: [expect.objectContaining({ name: "list_files" })] });
    const details = parseToolDetails(reply().orbit_details)!;
    expect(details).toMatchObject({ status: "waiting", notices: expect.arrayContaining(["results_shortened"]) });
    expect(details.notices).not.toContain("tools_withheld");
  });

  it("finding 4: a long chat whose folder reply is past the first 1,000 replies is still a folder chat (no memory saved)", async () => {
    s.memory = true;
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const chat = reply().conversation_id as string;
    // 1,000 older plain replies come first; the database returns at most 1,000 rows a query.
    const older = Array.from({ length: 1_000 }, (_, i) => ({ id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq: -2_000 + i, role: "assistant", kind: "text", content: `Synthetic reply ${i}`, status: "complete", attachment_ids: [], orbit_details: null }));
    s.fake = fakeSupabase({ ...s.fake!.db, messages: [...older, ...s.fake!.db.messages] }, { messages: 1_000 });
    s.rounds = [answer("Sure. [[remember: Synthetic student studies biology]]")];
    const ev = await events(await POST(post({ content: "And osmosis?", conversationId: chat })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(personal.saveMemories).not.toHaveBeenCalled();
  });
});

describe("fix round 4: long folder chats", () => {
  const plain = (chat: string, seq: number, role: "user" | "assistant" = "assistant") =>
    ({ id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq, role, kind: "text", content: `Synthetic line ${seq}`, status: "complete", attachment_ids: [], orbit_details: null, model_id: role === "assistant" ? "xai-default" : null });

  it("tester bug 7: GET says a chat used the folder even when the folder reply is older than the rows it returns", async () => {
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const chat = reply().conversation_id as string;
    const later = Array.from({ length: ORBIT.contextRows }, (_, i) => plain(chat, 10_000 + i, i % 2 ? "assistant" : "user"));
    s.fake = fakeSupabase({ ...s.fake!.db, messages: [...s.fake!.db.messages, ...later] }, { messages: ORBIT.contextRows });
    const body = await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
    expect(body.usedFolder).toBe(true);
    expect(JSON.stringify(body.messages)).not.toContain('"folder"'); // the rows alone no longer show it
    expect(budget.reserve).toHaveBeenCalledTimes(1); // the GET costs nothing
  });

  it("tester bug 7: GET says a plain chat, however long, has not used the folder", async () => {
    s.rounds = [answer()];
    await events(await POST(post({ content: "What is osmosis?" })));
    const chat = s.fake!.db.messages.at(-1)!.conversation_id as string;
    const later = Array.from({ length: ORBIT.contextRows }, (_, i) => plain(chat, 10_000 + i, i % 2 ? "assistant" : "user"));
    s.fake = fakeSupabase({ ...s.fake!.db, messages: [...s.fake!.db.messages, ...later] }, { messages: ORBIT.contextRows });
    expect((await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json()).usedFolder).toBe(false);
  });

  it("second-model suggestion: the readers preview finds the folder reply past the first 1,000 rows", async () => {
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const chat = reply().conversation_id as string;
    // 1,000 older plain rows come first; the database returns at most 1,000 rows a query, oldest first.
    const older = Array.from({ length: 1_000 }, (_, i) => plain(chat, -2_000 + i));
    s.fake = fakeSupabase({ ...s.fake!.db, messages: [...older, ...s.fake!.db.messages] }, { messages: 1_000 });
    // A new fake numbers its rows from 1 again: move its counter past the saved rows so later messages come after them.
    await s.fake.client.from("messages").insert([{ role: "skip" }, { role: "skip" }, { role: "skip" }]);
    s.fake.db.messages = s.fake.db.messages.filter(m => m.role !== "skip");
    s.keys.xai = false;
    s.rounds = [answer()];
    await events(await POST(post({ content: "And osmosis?", conversationId: chat })));
    const preview = await (await GET(new Request(`http://x/api/orbit?tools=files&tools_on=1&conversationId=${chat}`))).json();
    expect(preview.readers).toEqual([{ label: "Grok 4.7", company: "xAI" }, { label: "Claude Sonnet 5.5", company: "Anthropic" }]);
  });

  it("second-model check (fix round 5): an unreadable earliest reply doesn't hide a company; each is labelled with its latest AI", async () => {
    s.rounds = [answer()];
    await events(await POST(post({ content: "List my synthetic notes", folder: { name: "Synthetic notes" } })));
    const first = reply();
    const chat = first.conversation_id as string;
    const at = (seq: number, model_id: string, orbit_details: unknown) => ({ ...first, id: crypto.randomUUID(), seq, model_id, orbit_details });
    const broken = { version: ORBIT_TOOLS.version, synthetic: "not a tool record" };
    s.fake!.db.messages.push(
      // Claude's earliest replies after the folder reply can't be read; a later one can, then a later Haiku one.
      ...Array.from({ length: ORBIT_TOOLS.readerRows }, (_, i) => at(5_000 + i, "anthropic-default", broken)),
      at(6_000, "anthropic-default", first.orbit_details),
      at(7_000, "anthropic-haiku-5-5", first.orbit_details),
      // Grok answers later with the same model; a company whose only replies are unreadable stays out.
      at(8_000, "xai-default", first.orbit_details),
      at(9_000, "openai-default", broken),
    );
    const preview = await (await GET(new Request(`http://x/api/orbit?tools=files&tools_on=1&conversationId=${chat}`))).json();
    // First-answer order (Grok answered the folder turn first), each company labelled with its latest valid reply's AI.
    expect(preview.readers).toEqual([{ label: "Grok 4.7", company: "xAI" }, { label: "Claude Haiku 5.5", company: "Anthropic" }]);
  });
});

describe("the history read on a later Run Python round (review round 4, problem 1)", () => {
  it("a run round whose history read fails is refused (503 history_unavailable) with no new reservation, and the lease is given back", async () => {
    const { chat, replyId } = await firstRound({ code: true }, py);
    const saved = JSON.stringify(s.fake!.db.messages), reserved = reserves().length, calls = s.args.length, leases = claims(), freed = releases();
    // The engine's Orbit history read (lib/chat/turn.ts) fails once; every other read works as before.
    const client = s.fake!.client, from = client.from;
    let failed = 0;
    client.from = (table: string) => {
      const q = from(table) as unknown as { select: (c?: string) => unknown; limit: () => unknown };
      if (table !== "messages") return q as unknown as ReturnType<typeof from>;
      const select = q.select.bind(q);
      q.select = (c?: string) => {
        if (c === "id, seq, role, content, status, kind, attachment_ids, model_id" && !failed++)
          q.limit = () => ({ then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic history read failure" } }).then(ok) });
        return select(c);
      };
      return q as unknown as ReturnType<typeof from>;
    };
    try {
      s.rounds = [answer()];
      const res = await POST(post({ conversationId: chat, run: { replyId, steps: [step([py])] }, code: true }));
      expect(failed).toBe(1);
      expect(res.status).toBe(503);
      expect(await res.json()).toMatchObject({ error: "history_unavailable" });
    } finally { client.from = from; }
    expect(reserves()).toHaveLength(reserved); // no reservation for round 2
    expect(s.args).toHaveLength(calls); // no AI call
    expect(claims() - leases).toBe(1); expect(releases() - freed).toBe(1);
    expect(JSON.stringify(s.fake!.db.messages)).toBe(saved); // round 1's reply is kept as it was
  });
});
