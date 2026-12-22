import { beforeEach, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

// Reopening a section quiz chat past 1,000 saved messages. The fake caps every messages read at 1,000 rows and honors
// limit(), as PostgREST does (supabase/config.toml max_rows). Synthetic data only; no model call.
const s = vi.hoisted(() => ({ db: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null, user: "u" }));
vi.mock("@/lib/api", async (orig) => ({ ...(await orig<typeof import("@/lib/api")>()), requireAppUser: async () => ({ user: { id: s.user }, supabase: s.db!.client }) }));
import { GET, POST } from "./route";

const course = "11111111-1111-4111-8111-111111111111", section = "22222222-2222-4222-8222-222222222222", folder = "33333333-3333-4333-8333-333333333333", launch = "44444444-4444-4444-8444-444444444444";
const ctx = () => ({ params: Promise.resolve({ id: course }) });
const reopen = () => GET(new Request(`http://local/quiz?conversationId=${launch}`), ctx());

async function quizChat(n: number, cap = 1_000) {
  s.db = fakeSupabase({ projects: [{ id: course, user_id: "u", is_folder: false, name: "Biology", course_data: { items: [{ id: section, title: "Midterm 1", kind: "exam", details: "Cells", folderId: folder }] } }, { id: folder, user_id: "u", is_folder: true, name: "Midterm 1", parent_course_id: course }] }, {}, { groupCourseChats: true });
  expect((await POST(new Request("http://local/quiz", { method: "POST", body: JSON.stringify({ sectionId: section, launchId: launch, format: "mcq", count: 5, provider: "openai" }) }), ctx())).status).toBe(200);
  const messages = Array.from({ length: n }, (_, i) => ({ id: `q${i}`, conversation_id: launch, user_id: "u", seq: i + 1, role: i % 2 ? "assistant" : "user", content: i === n - 1 ? "Synthetic last quiz reply" : `Synthetic quiz ${i}`, status: "complete", study_cards: null }));
  s.db = fakeSupabase({ ...s.db.db, messages: [...messages, { ...messages[0], id: "foreign", user_id: "v", seq: 9_999, content: "Synthetic foreign row" }] }, { messages: cap }, { honorLimit: true });
  return messages;
}

beforeEach(() => { s.user = "u"; });

it("reopens a quiz chat with every one of its 2,200 messages, in order", async () => {
  const saved = await quizChat(2_200);
  const res = await reopen();
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.messages.map((m: { id: string }) => m.id)).toEqual(saved.map((m) => m.id));
  expect(body.messages.at(-1)).toEqual({ id: "q2199", role: "assistant", content: "Synthetic last quiz reply", status: "complete", study_cards: [] });
  expect(JSON.stringify(body)).not.toContain("Synthetic foreign row");
});

it("a quiz chat under 1,000 messages reopens as before (no seq in the response)", async () => {
  await quizChat(6);
  const body = await (await reopen()).json();
  expect(body.messages).toHaveLength(6);
  expect(body.messages[0]).toEqual({ id: "q0", role: "user", content: "Synthetic quiz 0", status: "complete", study_cards: [] });
});

it("another student can't reopen it", async () => {
  await quizChat(1_200);
  s.user = "v";
  expect((await reopen()).status).toBe(404);
});
