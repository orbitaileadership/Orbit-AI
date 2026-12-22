import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

// Reopen and whole-chat export of a chat past 1,000 saved messages. The fake caps every messages read at 1,000 rows and
// honors limit(), as PostgREST does (supabase/config.toml max_rows). Synthetic data only; no model call.
const state = vi.hoisted(() => ({ db: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null, signedOut: false, user: "student", failPage: 0, pageReads: 0 }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireAppUser: async () => (state.signedOut ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) } : { user: { id: state.user }, supabase: state.db!.client }),
}));
import { GET } from "./route";
import { exportOrbitChat } from "@/components/orbit-manage";

const chatId = "11111111-1111-4111-8111-111111111111";
const otherChat = "33333333-3333-4333-8333-333333333333";
const fileId = "22222222-2222-4222-8222-222222222222";
const ctx = (id = chatId) => ({ params: Promise.resolve({ id }) }) as never;
const get = (id = chatId) => GET(new Request(`http://localhost/api/conversations/${id}`), ctx(id));

const rows = (n: number, chat = chatId, owner = "student") =>
  Array.from({ length: n }, (_, i) => ({
    id: `${chat.slice(0, 4)}-m${i}`, conversation_id: chat, user_id: owner, seq: i + 1, role: i % 2 ? "assistant" : "user", kind: "text",
    content: i === 0 ? "Synthetic first message" : i === n - 1 ? "Synthetic last message" : `Synthetic ${i}`, status: "complete", attachment_ids: [] as string[],
  }));

function seed(messages: Record<string, unknown>[], conversations: Record<string, unknown>[] = [{ id: chatId, user_id: "student", provider: "openai", orbit_mode: true, title: "Synthetic long chat" }]) {
  state.db = fakeSupabase({ conversations, messages, files: [{ id: fileId, name: "synthetic-notes.pdf", kind: "pdf", status: "ready", error: null, project_id: null, user_id: "student" }] }, { messages: 1_000 }, { honorLimit: true });
  const from = state.db.client.from;
  state.db.client.from = ((table: string) => {
    const q = from(table) as unknown as { gt: (c: string, v: number) => unknown; then: unknown };
    if (table !== "messages") return q;
    const gt = q.gt.bind(q);
    q.gt = (c: string, v: number) => {
      if (c === "seq" && state.failPage && ++state.pageReads >= state.failPage) q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "synthetic page failure" } }).then(ok, bad);
      return gt(c, v);
    };
    return q;
  }) as typeof from;
}

beforeEach(() => {
  state.signedOut = false;
  state.user = "student";
  state.failPage = 0;
  state.pageReads = 0;
});

describe("GET /api/conversations/:id past 1,000 messages", () => {
  it("returns all 2,200 messages in seq order, with no duplicates or gaps", async () => {
    const saved = rows(2_200);
    seed([...saved].reverse()); // stored out of order: the read orders them
    const res = await get();
    expect(res.status).toBe(200);
    const messages = (await res.json()).messages as { id: string; content: string }[];
    expect(messages.map((m) => m.id)).toEqual(saved.map((m) => m.id));
    expect(new Set(messages.map((m) => m.id)).size).toBe(2_200);
    expect(messages[0].content).toBe("Synthetic first message");
    expect(messages.at(-1)!.content).toBe("Synthetic last message");
  });

  it("keeps attachment chips for a message past row 1,000", async () => {
    const saved = rows(2_200);
    saved[1_800].attachment_ids = [fileId];
    seed(saved);
    const messages = (await (await get()).json()).messages as { attachments: { name: string }[] }[];
    expect(messages[1_800].attachments).toEqual([expect.objectContaining({ id: fileId, name: "synthetic-notes.pdf" })]);
  });

  it("still loads every row when the database's real cap is below the page size", async () => {
    seed(rows(2_200));
    state.db = fakeSupabase({ ...state.db!.db }, { messages: 300 }, { honorLimit: true });
    expect(((await (await get()).json()).messages as unknown[]).length).toBe(2_200);
  });

  it("a failed later page is a failed load (500 load_failed), never a partial chat", async () => {
    seed(rows(2_200));
    state.failPage = 1; // every page after the first fails (the read without tool_log too)
    const res = await get();
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "load_failed" });
  });

  it("a chat under 1,000 messages returns the same rows as before", async () => {
    const saved = rows(130);
    seed(saved);
    const messages = (await (await get()).json()).messages as { id: string }[];
    expect(messages.map((m) => m.id)).toEqual(saved.map((m) => m.id));
  });

  it("another student's chat is 404, and another student's rows are never returned", async () => {
    seed([...rows(1_200), ...rows(1_200, otherChat, "student-b"), { ...rows(1)[0], id: "foreign-row", seq: 5_000, user_id: "student-b", content: "Synthetic foreign row" }],
      [{ id: chatId, user_id: "student", provider: "openai", orbit_mode: true }, { id: otherChat, user_id: "student-b", provider: "openai" }]);
    expect((await get(otherChat)).status).toBe(404);
    const messages = (await (await get()).json()).messages as { id: string; content: string }[];
    expect(messages).toHaveLength(1_200);
    expect(messages.map((m) => m.content)).not.toContain("Synthetic foreign row");
  });

  it("signed out is 401", async () => {
    seed(rows(10));
    state.signedOut = true;
    expect((await get()).status).toBe(401);
  });
});

describe("Orbit whole-chat export past 1,000 messages", () => {
  it.each(["md", "txt", "docx"] as const)("%s export contains the first and the last message", async (format) => {
    seed(rows(2_200));
    const saved: string[] = [];
    const result = await exportOrbitChat({
      fetcher: (url) => GET(new Request(`http://localhost${url}`), ctx()), id: chatId, title: "Synthetic long chat", format,
      save: (_name, text) => { saved.push(text); },
      office: async (_base, _title, md) => { saved.push(md); },
    });
    expect(result).toEqual({ ok: true });
    expect(saved[0]).toContain("Synthetic first message");
    expect(saved[0]).toContain("Synthetic last message");
    expect(saved[0]).toContain("Synthetic 1500");
  });
});

// Review round 1 (S2): a generated image's signed URL comes back for a row past 1,000, like an attachment chip.
describe("GET /api/conversations/:id image URLs past 1,000 messages", () => {
  it("returns the signed image URL for a message on row 1,800", async () => {
    const saved: Record<string, unknown>[] = rows(2_200);
    saved[1_801].image_path = "student/synthetic-diagram.png";
    seed(saved);
    const storageFrom = state.db!.client.storage.from;
    state.db!.client.storage.from = (() => ({
      ...storageFrom(),
      createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://example.invalid/${encodeURIComponent(path)}` })), error: null }),
    })) as typeof storageFrom;
    const messages = (await (await get()).json()).messages as { imageUrl?: string | null }[];
    expect(messages).toHaveLength(2_200);
    expect(messages[1_801].imageUrl).toBe("https://example.invalid/student%2Fsynthetic-diagram.png");
  });
});

// Review round 2 (S5): before migration 0004 the tool_log read fails with 42703; the route reads again without it and
// still returns every row, not a 500 or a partial chat.
describe("GET /api/conversations/:id without the tool_log column", () => {
  it("a 42703 on tool_log still returns 200 with all 2,200 messages", async () => {
    const saved = rows(2_200);
    state.db = fakeSupabase({ conversations: [{ id: chatId, user_id: "student", provider: "openai", orbit_mode: true }], messages: saved }, { messages: 1_000 }, { honorLimit: true, missingColumns: ["tool_log"] });
    const res = await get();
    expect(res.status).toBe(200);
    const messages = (await res.json()).messages as { id: string; toolLog?: unknown }[];
    expect(messages.map((m) => m.id)).toEqual(saved.map((m) => m.id));
    expect(messages.every((m) => m.toolLog === undefined)).toBe(true);
  });
});
