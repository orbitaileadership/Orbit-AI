import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

// Chats past 1,000 saved messages (the database returns at most 1,000 rows per request, supabase/config.toml max_rows).
// The fake caps every messages read at 1,000 rows and honors limit(), as PostgREST does. Mocked auth, budget and
// providers: synthetic data only, no live model call, no money.
type Args = { system: string; history: { role: string; content: string; toolCalls?: unknown[]; toolResults?: unknown[] }[] };
const state = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  live: true,
  user: "student-a",
  calls: [] as (Args & { provider: string })[],
  events: [] as unknown[],
  failPage: 0, // fail the Nth paged (gt("seq")) messages read in a request; 0 = none
  pageReads: 0,
}));

vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () => ({ user: { id: state.user }, supabase: state.fake!.client }),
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
      state.calls.push({ ...args, provider });
      for (const e of state.events as StreamEvent[]) yield e;
    },
  });
  return {
    isLive: () => state.live,
    liveFor: () => state.live,
    apiKeyFor: () => "synthetic-key",
    ADAPTERS: { anthropic: adapter("anthropic"), google: adapter("google"), openai: adapter("openai") },
  };
});

import { POST } from "./route";
import * as budget from "@/lib/billing/budget";
import * as summary from "@/lib/chat/summary";
import * as retrieval from "@/lib/chat/retrieval";

const CHAT = "11111111-1111-4111-8111-111111111111";
const OTHER_CHAT = "22222222-2222-4222-8222-222222222222";
const NEWEST = "Synthetic newest question";
const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const req = (body: object) => new Request("http://x/api/chat", { method: "POST", body: JSON.stringify(body) });
const events = async (res: Response) => (await res.text()).trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const PROVIDERS = [{ provider: "anthropic", modelId: "anthropic-default" }, { provider: "google", modelId: "google-default" }] as const;

/** n saved rows (user, assistant, ...), oldest at seq -10,000; the newest question and answer are the last two. */
function longChat(n: number, o: { chat?: string; owner?: string; provider?: string; modelId?: string } = {}) {
  const chat = o.chat ?? CHAT;
  return Array.from({ length: n }, (_, i) => ({
    id: crypto.randomUUID(), conversation_id: chat, user_id: o.owner ?? "student-a", seq: i - 10_000,
    role: i % 2 ? "assistant" : "user", kind: "text", status: "complete", attachment_ids: [], model_id: i % 2 ? o.modelId ?? "anthropic-default" : null,
    content: i === n - 2 ? NEWEST : i === n - 1 ? "Synthetic newest answer" : i % 2 ? `Synthetic filler answer ${(i - 1) / 2}` : `Synthetic filler question ${i / 2}`,
  }));
}

/** A fake with the given rows that caps messages reads at 1,000 and honors limit(); optionally fails a later page. */
function seed(messages: Record<string, unknown>[], conversations: Record<string, unknown>[] = [chatRow()]) {
  state.fake = fakeSupabase({ conversations: [...conversations], messages: [...messages], profiles: [] }, { messages: 1_000 }, { honorLimit: true });
  const from = state.fake.client.from;
  state.fake.client.from = ((table: string) => {
    const q = from(table) as unknown as { gt: (c: string, v: number) => unknown; then: unknown };
    if (table !== "messages") return q;
    const gt = q.gt.bind(q);
    q.gt = (c: string, v: number) => {
      if (c === "seq" && ++state.pageReads === state.failPage) {
        q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic page failure" } }).then(ok, bad);
      }
      return gt(c, v);
    };
    return q;
  }) as typeof from;
}
const chatRow = (o: Record<string, unknown> = {}) => ({ id: CHAT, user_id: "student-a", provider: "anthropic", title: "Synthetic long chat", mode: "chat", course_only: false, summary: null, summary_upto: null, project_id: null, ...o });
const assistants = () => state.fake!.db.messages.filter((m) => m.role === "assistant");

beforeEach(() => {
  vi.clearAllMocks();
  state.live = true;
  state.user = "student-a";
  state.calls = [];
  state.events = [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage }];
  state.failPage = 0;
  state.pageReads = 0;
});

describe("four chats: a chat past 1,000 messages answers its newest question", () => {
  it.each(PROVIDERS)("%s: history sent ends with the newest rows, not row 1,000", async ({ provider, modelId }) => {
    seed(longChat(2_200, { modelId }), [chatRow({ provider })]);
    const ev = await events(await POST(req({ provider, modelId, conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const history = state.calls[0].history;
    expect(state.calls[0].provider).toBe(provider);
    expect(history.at(-1)).toMatchObject({ role: "user", content: "Synthetic follow-up" });
    expect(history.at(-2)).toMatchObject({ role: "assistant", content: "Synthetic newest answer" });
    expect(history.at(-3)).toMatchObject({ role: "user", content: NEWEST });
    expect(history.map((t) => t.content)).not.toContain("Synthetic filler answer 499"); // row 1,000
  });

  it("demo mode (LIVE_MODELS off): the demo reply names the newest question on a retry", async () => {
    state.live = false;
    const rows = longChat(2_200);
    rows[rows.length - 1].status = "error";
    seed(rows);
    const ev = await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, retry: true })));
    const text = ev.filter((e) => e.t === "delta").map((e) => e.v).join("");
    expect(text).toContain(`You said: "${NEWEST}"`);
    expect(text).toContain("older ones didn't fit");
    expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("discloses left-out messages and sends every unsent row, oldest first, to the summary and retrieval", async () => {
    seed(longChat(2_200));
    const ev = await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(ev[0]).toMatchObject({ t: "meta", dropped: true, summaryIncomplete: true, summarized: false });
    const dropped = vi.mocked(summary.updateSummary).mock.calls[0][0].dropped;
    const sent = state.calls[0].history.length;
    // Every saved row plus the new question, minus the turns sent, is a summary candidate: no row is skipped.
    expect(dropped).toHaveLength(2_201 - sent);
    expect(dropped[0].seq).toBe(-10_000);
    dropped.forEach((m, i) => expect(m.seq).toBe(-10_000 + i));
    expect(dropped.length).toBeGreaterThan(1_000);
    const sources = vi.mocked(retrieval.retrieveRelevant).mock.calls[0][0].sources;
    expect(sources.filter((x) => x.kind === "message")).toHaveLength(dropped.length);
  });

  it("an existing summary checkpoint is passed on unchanged; the summary still sees every unsent row", async () => {
    seed(longChat(2_200), [chatRow({ summary: "Synthetic summary", summary_upto: -9_500 })]);
    await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, content: "Synthetic follow-up" })));
    const call = vi.mocked(summary.updateSummary).mock.calls[0][0];
    expect(call).toMatchObject({ existing: "Synthetic summary", existingUpto: -9_500 });
    expect(call.dropped[0].seq).toBe(-10_000);
    expect(call.dropped.at(-1)!.seq).toBeGreaterThan(-10_000 + 1_000);
  });
});

describe("four chats: retry, edit and continue target the newest rows", () => {
  it("retry re-answers the newest question and deletes only the reply after it", async () => {
    const rows = longChat(2_200);
    rows[rows.length - 1].status = "error";
    seed(rows);
    const failed = rows[rows.length - 1].id;
    const ev = await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, retry: true })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", content: NEWEST });
    expect(state.fake!.db.messages.find((m) => m.id === failed)).toBeUndefined();
    expect(assistants()).toHaveLength(1_100); // 1,099 earlier replies kept + the new one
  });

  it("edit rewrites the newest question's own row", async () => {
    const rows = longChat(2_200);
    seed(rows);
    const question = rows[rows.length - 2];
    await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, retry: true, edit: true, content: "Synthetic edited question" })));
    expect(state.fake!.db.messages.find((m) => m.id === question.id)!.content).toBe("Synthetic edited question");
    expect(state.fake!.db.messages.filter((m) => m.content === "Synthetic filler question 499")).toHaveLength(1); // row 999 untouched
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", content: "Synthetic edited question" });
  });

  it("continue accepts the newest reply of a long chat and refuses any other", async () => {
    const readCall = { id: "c1", name: "read_file", args: { path: "notes.md" } };
    seed([], [chatRow()]);
    state.events = [{ delta: "Let me check." }, { toolCall: readCall }, { usage }];
    const first = await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, content: "fix my notes", folder: { name: "Essays" } })));
    const replyId = first.at(-1).replyId as string;
    const older = longChat(2_200);
    seed([...older, ...state.fake!.db.messages], [chatRow()]);
    const steps = [{ text: "Let me check.", calls: [readCall], results: [{ id: "c1", output: "notes.md: synthetic", status: "ok" }] }];
    const old = older[1_999].id; // a saved reply past row 1,000, but not the newest
    expect((await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, folder: { name: "Essays" }, run: { replyId: old, steps } }))).status).toBe(400);
    state.calls = [];
    state.events = [{ delta: "Fixed." }, { finish: "stop" }, { usage }];
    const ev = await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, folder: { name: "Essays" }, run: { replyId, steps } })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(state.calls[0].history.at(-1)).toMatchObject({ role: "user", toolResults: [{ id: "c1", output: "notes.md: synthetic" }] });
    expect(state.fake!.db.messages.find((m) => m.id === replyId)!.content).toBe("Let me check.\n\nFixed.");
  });
});

describe("four chats: saved web results in a long chat", () => {
  it("a follow-up reuses the newest saved search, not one from row 1,000 or earlier", async () => {
    const rows: Record<string, unknown>[] = longChat(2_200);
    const search = (title: string) => ({ query: title, at: "2026-12-01T00:00:00Z", results: [{ title, url: `https://example.org/${title.replace(/ /g, "-")}`, content: `${title} fact.` }] });
    rows[998].web_results = search("Old synthetic source"); // a user row inside the first 1,000
    rows[2_198].web_results = search("Newest synthetic source"); // the newest question
    seed(rows);
    await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(state.calls[0].system).toContain("Newest synthetic source");
    expect(state.calls[0].system).not.toContain("Old synthetic source");
  });
});

describe("four chats: a history read that fails is refused before any charge", () => {
  it.each([2, 3])("page %i fails: 503 history_unavailable, no reservation, no AI call, no reply row", async (failPage) => {
    seed(longChat(2_200));
    state.failPage = failPage;
    const res = await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, content: "Synthetic follow-up" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: "history_unavailable", conversationId: CHAT });
    expect(budget.reserve).not.toHaveBeenCalled();
    expect(state.calls).toHaveLength(0);
    expect(assistants()).toHaveLength(1_100); // only the saved replies
  });

  it("a retry whose history read fails keeps its old reply", async () => {
    const rows = longChat(2_200);
    rows[rows.length - 1].status = "error";
    seed(rows);
    state.failPage = 2;
    const res = await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, retry: true }));
    expect(res.status).toBe(503);
    expect(budget.reserve).not.toHaveBeenCalled();
    expect(state.fake!.db.messages.find((m) => m.id === rows[rows.length - 1].id)).toBeDefined();
  });
});

describe("four chats: ownership and short chats", () => {
  it("another student's long chat is not found and nothing is read into a turn", async () => {
    seed(longChat(2_200, { chat: OTHER_CHAT, owner: "student-b" }), [chatRow({ id: OTHER_CHAT, user_id: "student-b" })]);
    const res = await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: OTHER_CHAT, content: "Synthetic follow-up" }));
    expect(res.status).toBe(404);
    expect(budget.reserve).not.toHaveBeenCalled();
    expect(state.calls).toHaveLength(0);
  });

  it("a chat under 1,000 rows sends the same history as before", async () => {
    const rows = longChat(40);
    seed(rows);
    const ev = await events(await POST(req({ provider: "anthropic", modelId: "anthropic-default", conversationId: CHAT, content: "Synthetic follow-up" })));
    expect(ev[0]).toMatchObject({ t: "meta", dropped: false });
    expect(state.calls[0].history.map((t) => t.content)).toEqual([...rows.map((r) => r.content), "Synthetic follow-up"]);
    expect(summary.updateSummary).not.toHaveBeenCalled();
  });
});
