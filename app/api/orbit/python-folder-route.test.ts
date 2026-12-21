// #146 PR 8a: Orbit tool rounds with Run Python and the computer folder, through the shared chat engine. Mocked auth,
// database, ledger, lease, providers and Tavily (a fetch stub): no live model or search call, no money.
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
  beforeYield: null as ((index: number) => void) | null, deadlineMs: 240_000, waitlisted: false, memory: false,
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
      yield e;
    }
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { GET, POST } from "./route";
import * as budget from "@/lib/billing/budget";
import * as personal from "@/lib/profile/personal";
import { callHash, roundRequestId, stepsHash } from "@/lib/chat/turn";
import { parseToolDetails } from "@/lib/orbit/details";
import { FOLDER_TOOLS } from "@/lib/folder/tools";
import { TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";
import type { Step } from "@/lib/folder/run";
import { reservationMicros } from "@/lib/chat/context";
import { getModel } from "@/config/models";
import { ORBIT } from "@/config/orbit";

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
const step = (calls: { id: string; name: string; args: object }[], text = "Let me check.") => ({ text, calls, results: calls.map(c => result(c)) });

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
  s.beforeYield = null; s.deadlineMs = 240_000; s.waitlisted = false; s.memory = false;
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
