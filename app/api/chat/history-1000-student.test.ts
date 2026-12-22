import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

// Student-tester round 1 (chat history past 1,000 messages): what a first-year student and a flaky network do in a
// very long chat. The fake caps every messages read at 1,000 rows and honors limit(), as PostgREST does
// (supabase/config.toml max_rows). Mocked auth, budget and providers: synthetic data only, no live model call.
type Args = { system: string; history: { role: string; content: string; toolResults?: unknown[] }[] };
const state = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  live: true,
  signedOut: false,
  user: "student1",
  calls: [] as Args[],
  events: [] as unknown[],
  failAt: 0, // fail the Nth paged (gt("seq")) messages read; 0 = none
  failAll: false, // with failAt: every paged read from the Nth on fails, not just the Nth
  pageReads: 0,
  reads: 0, // every messages select, for the signed-out check
}));

vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () => (state.signedOut ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) } : { user: { id: state.user }, supabase: state.fake!.client }),
}));
vi.mock("@/lib/billing/budget", () => ({
  reserve: vi.fn(async () => ({ ok: true, remaining: 1 })),
  settle: vi.fn(async () => {}),
  isProviderDisabled: vi.fn(async () => false),
  overRateLimit: vi.fn(async () => false),
}));
vi.mock("@/lib/chat/summary", async (orig) => ({ ...(await orig<typeof import("@/lib/chat/summary")>()), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/chat/retrieval", () => ({ retrieveRelevant: vi.fn(async () => ({ block: "", count: 0 })) }));
vi.mock("@/lib/providers", () => {
  const adapter = (provider: string) => ({
    id: provider,
    countTokens: async () => 3000,
    async *stream(args: Args): AsyncGenerator<StreamEvent> {
      state.calls.push(args);
      for (const e of state.events as StreamEvent[]) yield e;
    },
  });
  return { isLive: () => state.live, liveFor: () => state.live, apiKeyFor: () => "synthetic-key", ADAPTERS: { anthropic: adapter("anthropic"), openai: adapter("openai") } };
});

import { POST } from "./route";
import { GET } from "../conversations/[id]/route";
import { exportOrbitChat } from "@/components/orbit-manage";
import * as budget from "@/lib/billing/budget";

const CHAT = "11111111-1111-4111-8111-111111111111";
const B_CHAT = "22222222-2222-4222-8222-222222222222";
const FILE = "33333333-3333-4333-8333-333333333333";
const NEWEST = "Synthetic newest question";
const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const M = { provider: "anthropic", modelId: "anthropic-default" };
const req = (body: object) => new Request("http://x/api/chat", { method: "POST", body: JSON.stringify({ ...M, ...body }) });
const events = async (res: Response) => (await res.text()).trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const reopen = (id = CHAT) => GET(new Request(`http://x/api/conversations/${id}`), { params: Promise.resolve({ id }) } as never);

/** n saved rows (user, assistant, ...) of one chat; with an even n the newest question and answer are the last two. */
function longChat(n: number, o: { chat?: string; owner?: string; start?: number; step?: number } = {}) {
  return Array.from({ length: n }, (_, i) => ({
    id: crypto.randomUUID(), conversation_id: o.chat ?? CHAT, user_id: o.owner ?? "student1", seq: (o.start ?? -100_000) + i * (o.step ?? 1), // below the fake's own seq for new rows (1, 2, ...)
    role: i % 2 ? "assistant" : "user", kind: "text", status: "complete", attachment_ids: [] as string[], model_id: i % 2 ? "anthropic-default" : null,
    content: i === n - 2 && n % 2 === 0 ? NEWEST : i === n - 1 && n % 2 === 0 ? "Synthetic newest answer" : i === n - 1 ? NEWEST : i % 2 ? `Synthetic filler answer ${(i - 1) / 2}` : `Synthetic filler question ${i / 2}`,
  }));
}
const chatRow = (o: Record<string, unknown> = {}) => ({ id: CHAT, user_id: "student1", provider: "anthropic", title: "Synthetic long chat", mode: "chat", course_only: false, summary: null, summary_upto: null, project_id: null, ...o });

function seed(messages: Record<string, unknown>[], conversations: Record<string, unknown>[] = [chatRow()]) {
  state.fake = fakeSupabase({ conversations: [...conversations], messages: [...messages], profiles: [], files: [{ id: FILE, user_id: "student1", name: "synthetic-lab-notes.pdf", kind: "pdf", status: "ready", error: null, project_id: null, conversation_id: CHAT }] }, { messages: 1_000 }, { honorLimit: true });
  const from = state.fake.client.from;
  state.fake.client.from = ((table: string) => {
    const q = from(table) as unknown as { gt: (c: string, v: number) => unknown; select: (...a: unknown[]) => unknown; then: unknown };
    if (table !== "messages") return q;
    const select = q.select.bind(q);
    // The fake returns whole rows whatever columns are named; a real read without tool_log doesn't return it.
    q.select = (...a: unknown[]) => {
      state.reads++;
      if (typeof a[0] === "string" && !a[0].includes("tool_log") && !a[0].includes("*")) {
        const then = (q.then as (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise<unknown>).bind(q);
        q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
          then((r) => { const res = r as { data: unknown }; return ok(Array.isArray(res.data) ? { ...res, data: res.data.map((row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "tool_log"))) } : r); }, bad);
      }
      return select(...a);
    };
    const gt = q.gt.bind(q);
    q.gt = (c: string, v: number) => {
      const n = c === "seq" ? ++state.pageReads : 0;
      if (state.failAt && (state.failAll ? n >= state.failAt : n === state.failAt)) {
        q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic page failure" } }).then(ok, bad);
      }
      return gt(c, v);
    };
    return q;
  }) as typeof from;
}
const msgs = () => state.fake!.db.messages.filter((m) => m.conversation_id === CHAT).sort((a, b) => (a.seq as number) - (b.seq as number));

beforeEach(() => {
  vi.clearAllMocks();
  state.live = true;
  state.signedOut = false;
  state.user = "student1";
  state.calls = [];
  state.events = [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage }];
  state.failAt = 0;
  state.failAll = false;
  state.pageReads = 0;
  state.reads = 0;
});

describe("a student in a 2,200-message chat", () => {
  it("sends, presses Try again twice quickly, and every answer is for the newest question; no older row is lost", async () => {
    seed(longChat(2_200));
    const sent = await events(await POST(req({ conversationId: CHAT, content: "Synthetic follow-up 🧪 é" })));
    expect(sent.at(-1)).toMatchObject({ t: "done", status: "complete" });
    state.calls = [];
    const [a, b] = await Promise.all([POST(req({ conversationId: CHAT, retry: true })), POST(req({ conversationId: CHAT, retry: true }))]);
    await Promise.all([events(a), events(b)]);
    expect(state.calls.length).toBeGreaterThan(0);
    for (const call of state.calls) {
      expect(call.history.at(-1)).toMatchObject({ role: "user", content: "Synthetic follow-up 🧪 é" });
      expect(call.history.at(-3)).toMatchObject({ role: "user", content: NEWEST });
    }
    const rows = msgs();
    expect(rows.filter((m) => m.role === "user")).toHaveLength(1_101); // 1,100 saved questions + the follow-up, none duplicated
    expect(rows.filter((m) => m.role === "assistant" && String(m.content).startsWith("Synthetic filler answer"))).toHaveLength(1_099);
    expect(rows.find((m) => m.content === "Synthetic newest answer")).toBeDefined();
  });

  it("edits the newest question, then Continue works on the edited reply and is refused on the replaced one", async () => {
    const readCall = { id: "c1", name: "read_file", args: { path: "notes.md" } };
    seed(longChat(2_200));
    state.events = [{ delta: "Let me check." }, { toolCall: readCall }, { usage }];
    const first = await events(await POST(req({ conversationId: CHAT, content: "fix my notes", folder: { name: "Essays" } })));
    const firstReply = first.at(-1).replyId as string;
    state.calls = [];
    const edited = await events(await POST(req({ conversationId: CHAT, retry: true, edit: true, content: "fix my essay notes, très vite", folder: { name: "Essays" } })));
    const editedReply = edited.at(-1).replyId as string;
    expect(editedReply).toBeTruthy();
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", content: "fix my essay notes, très vite" });
    expect(state.calls[0].history.at(-3)).toMatchObject({ role: "user", content: NEWEST });
    expect(msgs().filter((m) => m.content === "fix my notes")).toHaveLength(0); // the edit rewrote the newest question
    const steps = [{ text: "Let me check.", calls: [readCall], results: [{ id: "c1", output: "notes.md: synthetic", status: "ok" }] }];
    // Continue on the reply the edit replaced: refused.
    expect((await POST(req({ conversationId: CHAT, folder: { name: "Essays" }, run: { replyId: firstReply, steps } }))).status).toBe(400);
    // Continue on an older saved reply: refused.
    const older = msgs().find((m) => m.content === "Synthetic filler answer 700")!.id as string;
    expect((await POST(req({ conversationId: CHAT, folder: { name: "Essays" }, run: { replyId: older, steps } }))).status).toBe(400);
    state.calls = [];
    state.events = [{ delta: "Fixed." }, { finish: "stop" }, { usage }];
    const done = await events(await POST(req({ conversationId: CHAT, folder: { name: "Essays" }, run: { replyId: editedReply, steps } })));
    expect(done.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", toolResults: [{ id: "c1", output: "notes.md: synthetic" }] });
    expect(msgs().find((m) => m.id === editedReply)!.content).toBe("Let me check.\n\nFixed.");
  });

  it("a Continue whose history read fails is refused (503 history_unavailable) after its first round was already reserved", async () => {
    const readCall = { id: "c1", name: "read_file", args: { path: "notes.md" } };
    seed(longChat(2_200));
    state.events = [{ delta: "Let me check." }, { toolCall: readCall }, { usage }];
    const first = await events(await POST(req({ conversationId: CHAT, content: "fix my notes", folder: { name: "Essays" } })));
    expect(budget.reserve).toHaveBeenCalledTimes(1); // round 1 was a paid call
    state.pageReads = 0;
    state.failAt = 2;
    const steps = [{ text: "Let me check.", calls: [readCall], results: [{ id: "c1", output: "notes.md: synthetic", status: "ok" }] }];
    const res = await POST(req({ conversationId: CHAT, folder: { name: "Essays" }, run: { replyId: first.at(-1).replyId, steps } }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "history_unavailable" });
    expect(budget.reserve).toHaveBeenCalledTimes(1); // nothing more reserved, but the reply's first round was charged
    expect(msgs().find((m) => m.id === first.at(-1).replyId)!.content).toBe("Let me check.");
  });

  it("reopens the chat after a send: every row, first to last, including the follow-up", async () => {
    seed(longChat(2_200));
    await events(await POST(req({ conversationId: CHAT, content: "Synthetic follow-up" })));
    const body = await (await reopen()).json();
    expect(body.messages).toHaveLength(2_202);
    expect(body.messages[0].content).toBe("Synthetic filler question 0");
    expect(body.messages.at(-2).content).toBe("Synthetic follow-up");
    expect(body.messages.at(-1)).toMatchObject({ role: "assistant", content: "Synthetic answer.", status: "complete" });
  });

  it("reopening while one page read fails is a clear failure, never a partial chat", async () => {
    seed(longChat(2_200));
    state.failAt = 2;
    state.failAll = true;
    const res = await reopen();
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toMatchObject({ error: "load_failed" });
    expect(body.messages).toBeUndefined();
  });

  it("reopening while one page read fails once keeps the reply's activity (tool_log), or fails; it never silently drops it", async () => {
    const rows: Record<string, unknown>[] = longChat(2_200);
    rows[2_199].tool_log = [{ name: "read_file", label: "Read notes.md", status: "ok" }];
    seed(rows);
    state.failAt = 2; // only the second page fails, once (a network blip)
    const res = await reopen();
    if (res.status === 200) {
      const body = await res.json();
      expect(body.messages).toHaveLength(2_200);
      expect(body.messages.at(-1).toolLog).toEqual([expect.objectContaining({ name: "read_file" })]);
    } else expect(res.status).toBeGreaterThanOrEqual(500);
  });

  it("exports a chat whose newest message has a file: the first line, the last question and its file are in the export", async () => {
    const rows: Record<string, unknown>[] = longChat(2_201); // odd: the newest row is the question
    rows[2_200].attachment_ids = [FILE];
    rows[2_200].content = "Synthetic newest question with my lab notes";
    seed(rows, [chatRow({ orbit_mode: true, provider: "openai" })]);
    const saved: string[] = [];
    const out = await exportOrbitChat({ fetcher: (url) => reopen(url.split("/").at(-1)!), id: CHAT, title: "Synthetic long chat", format: "md", save: (_n, text) => { saved.push(text); }, office: async () => {} });
    expect(out).toEqual({ ok: true });
    expect(saved[0]).toContain("Synthetic filler question 0");
    expect(saved[0]).toContain("Synthetic newest question with my lab notes");
    expect(saved[0]).toContain("synthetic-lab-notes.pdf");
  });
});

describe("chat sizes at the edge of the 1,000-row reply", () => {
  it.each([0, 1, 999, 1_000, 1_001, 2_000, 2_001])("%i saved rows: the send carries the newest rows and reopen returns all of them", async (n) => {
    seed(longChat(n));
    const ev = await events(await POST(req({ conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const history = state.calls[0].history;
    expect(history.at(-1)).toMatchObject({ role: "user", content: "Synthetic follow-up" });
    if (n >= 2) expect(history.map((t) => t.content)).toContain(NEWEST);
    if (n > 1_000) expect(ev[0]).toMatchObject({ t: "meta", dropped: true });
    const body = await (await reopen()).json();
    expect(body.messages).toHaveLength(n + 2);
    expect(new Set(body.messages.map((m: { id: string }) => m.id)).size).toBe(n + 2);
  });

  it("1,001 rows ending with an unanswered question: Try again answers that question", async () => {
    seed(longChat(1_001));
    expect(msgs().at(-1)!.content).toBe(NEWEST);
    const ev = await events(await POST(req({ conversationId: CHAT, retry: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", content: NEWEST });
    expect(msgs().filter((m) => m.role === "assistant")).toHaveLength(501);
  });

  it("0 rows: Try again says there is nothing to retry", async () => {
    seed([]);
    const res = await POST(req({ conversationId: CHAT, retry: true }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "nothing_to_retry" });
  });

  it("2,500 rows with gaps in seq (deleted replies) and negative seqs still read in order, without repeats", async () => {
    seed(longChat(2_500, { start: -30_000, step: 3 }));
    const body = await (await reopen()).json();
    expect(body.messages).toHaveLength(2_500);
    expect(body.messages.at(-1).content).toBe("Synthetic newest answer");
    await events(await POST(req({ conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(state.calls[0].history.at(-3)).toMatchObject({ role: "user", content: NEWEST });
  });

  it("a very long newest question (20,000 characters) in a long chat is still the one answered", async () => {
    seed(longChat(2_200));
    const long = "Synthetic long question ".repeat(850);
    await events(await POST(req({ conversationId: CHAT, content: long })));
    expect(state.calls[0].history.at(-1)!.content.startsWith("Synthetic long question")).toBe(true);
  });
});

describe("a quiz chat past 1,000 messages", () => {
  it.each([
    ["Study mode quiz", { mode: "quiz", study_config: null }],
    ["a launched section quiz, already started", { mode: "quiz", study_config: { format: "mcq", count: 5, section_id: "sec-1", start_state: "started" } }],
  ])("%s: the student's next answer follows the newest quiz question", async (_label, conv) => {
    seed(longChat(2_200), [chatRow(conv)]);
    const ev = await events(await POST(req({ conversationId: CHAT, content: "B" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", content: "B" });
    expect(state.calls[0].history.at(-2)).toMatchObject({ role: "assistant", content: "Synthetic newest answer" });
  });
});

describe("another student and signed out", () => {
  it("student2 can't send to, retry, edit, continue or reopen student1's long chat with its id", async () => {
    seed(longChat(2_200));
    const before = JSON.stringify(msgs());
    state.user = "student2";
    const steps = [{ text: "x", calls: [{ id: "c1", name: "read_file", args: { path: "a.md" } }], results: [{ id: "c1", output: "y", status: "ok" }] }];
    const last = msgs().at(-1)!.id as string;
    for (const body of [{ content: "Synthetic B question" }, { retry: true }, { retry: true, edit: true, content: "Synthetic B edit" }, { folder: { name: "Essays" }, run: { replyId: last, steps } }]) {
      const res = await POST(req({ conversationId: CHAT, ...body }));
      expect(res.status).toBe(404);
    }
    expect((await reopen()).status).toBe(404);
    expect(JSON.stringify(msgs())).toBe(before);
    expect(budget.reserve).not.toHaveBeenCalled();
    expect(state.calls).toHaveLength(0);
  });

  it("student1's own chat never sends a row saved under another student's id", async () => {
    seed([...longChat(2_200), { ...longChat(1)[0], id: "foreign", user_id: "student2", seq: -97_801.5, content: "Synthetic foreign row" /* between the newest question and its answer */ }]);
    await events(await POST(req({ conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(state.calls[0].history.map((t) => t.content)).not.toContain("Synthetic foreign row");
    expect(JSON.stringify((await (await reopen()).json()).messages)).not.toContain("Synthetic foreign row");
  });

  it("signed out: send and reopen are 401 and read no messages", async () => {
    seed(longChat(2_200, { chat: B_CHAT }));
    state.signedOut = true;
    expect((await POST(req({ conversationId: CHAT, content: "Synthetic question" }))).status).toBe(401);
    expect((await POST(req({ conversationId: CHAT, retry: true }))).status).toBe(401);
    const res = await reopen();
    expect(res.status).toBe(401);
    expect(JSON.stringify(await res.json())).not.toContain("Synthetic");
    expect(state.reads).toBe(0);
  });
});
