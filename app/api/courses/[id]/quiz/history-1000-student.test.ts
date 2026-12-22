import { beforeEach, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

// Student-tester round 1 (chat history past 1,000 messages): reopening a section quiz chat at the edges of the
// database's 1,000-row reply, while a page read fails, signed out, and as another student. The fake caps every
// messages read at 1,000 rows and honors limit(), as PostgREST does. Synthetic data only; no model call.
const s = vi.hoisted(() => ({ db: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null, user: "student1", signedOut: false, failAt: 0, pageReads: 0 }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () => (s.signedOut ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) } : { user: { id: s.user }, supabase: s.db!.client }),
}));
import { GET, POST } from "./route";

const course = "11111111-1111-4111-8111-111111111111", section = "22222222-2222-4222-8222-222222222222", folder = "33333333-3333-4333-8333-333333333333", launch = "44444444-4444-4444-8444-444444444444";
const ctx = () => ({ params: Promise.resolve({ id: course }) });
const reopen = () => GET(new Request(`http://local/quiz?conversationId=${launch}`), ctx());

async function quizChat(n: number) {
  s.db = fakeSupabase({ projects: [{ id: course, user_id: "student1", is_folder: false, name: "Synthetic Biology 1001", course_data: { items: [{ id: section, title: "Midterm 1", kind: "exam", details: "Cells", folderId: folder }] } }, { id: folder, user_id: "student1", is_folder: true, name: "Midterm 1", parent_course_id: course }] }, {}, { groupCourseChats: true });
  expect((await POST(new Request("http://local/quiz", { method: "POST", body: JSON.stringify({ sectionId: section, launchId: launch, format: "mcq", count: 5, provider: "openai" }) }), ctx())).status).toBe(200);
  const messages = Array.from({ length: n }, (_, i) => ({ id: `q${i}`, conversation_id: launch, user_id: "student1", seq: i + 1, role: i % 2 ? "assistant" : "user", content: i === n - 1 ? "Synthetic last quiz row" : `Synthetic quiz ${i}`, status: "complete", study_cards: null }));
  s.db = fakeSupabase({ ...s.db.db, messages }, { messages: 1_000 }, { honorLimit: true });
  const from = s.db.client.from;
  s.db.client.from = ((table: string) => {
    const q = from(table) as unknown as { gt: (c: string, v: number) => unknown; then: unknown };
    if (table !== "messages") return q;
    const gt = q.gt.bind(q);
    q.gt = (c: string, v: number) => {
      if (c === "seq" && s.failAt && ++s.pageReads === s.failAt) q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "57014", message: "synthetic page failure" } }).then(ok, bad);
      return gt(c, v);
    };
    return q;
  }) as typeof from;
  return messages;
}

beforeEach(() => { s.user = "student1"; s.signedOut = false; s.failAt = 0; s.pageReads = 0; });

it.each([0, 1, 1_000, 1_001, 2_001])("a quiz chat with %i saved messages reopens with every one, in order", async (n) => {
  const saved = await quizChat(n);
  const res = await reopen();
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.messages.map((m: { id: string }) => m.id)).toEqual(saved.map((m) => m.id));
  if (n) expect(body.messages.at(-1).content).toBe("Synthetic last quiz row");
  expect(body.prompt).toEqual(expect.any(String));
});

it("a page read that fails while reopening is a failed load, never a partial quiz", async () => {
  await quizChat(2_200);
  s.failAt = 1;
  const res = await reopen();
  expect(res.status).toBe(500);
  const body = await res.json();
  expect(body).toMatchObject({ error: "load_failed" });
  expect(body.messages).toBeUndefined();
});

it("signed out is 401 and shows no quiz", async () => {
  await quizChat(1_200);
  s.signedOut = true;
  const res = await reopen();
  expect(res.status).toBe(401);
  expect(JSON.stringify(await res.json())).not.toContain("Synthetic");
});

it("student2 with student1's quiz chat id gets 404 and no rows", async () => {
  await quizChat(1_200);
  s.user = "student2";
  const res = await reopen();
  expect(res.status).toBe(404);
  expect(JSON.stringify(await res.json())).not.toContain("Synthetic quiz");
});
