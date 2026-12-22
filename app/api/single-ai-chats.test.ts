// #146 PR 10: the server refuses new separate-AI requests while SINGLE_AI_CHATS_ENABLED is off, before reading any chat,
// counting a rate limit, reserving budget or calling an AI; Orbit's routes and old-chat management keep working.
// vitest.config.mts runs main's tests with the switch on, so every test here sets it explicitly. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

const OLD = "11111111-1111-4111-8111-111111111111"; // student-b's old ChatGPT chat
const OTHER = "22222222-2222-4222-8222-222222222222"; // student-a's old Claude chat
const ORBIT_CHAT = "33333333-3333-4333-8333-333333333333";
const COURSE = "44444444-4444-4444-8444-444444444444";
const SECTION = "55555555-5555-4555-8555-555555555555";
const SECTION_FOLDER = "66666666-6666-4666-8666-666666666666";
const LAUNCH = "77777777-7777-4777-8777-777777777777";
const REPLY = "88888888-8888-4888-8888-888888888888";

const state = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  signedOut: false,
  tables: [] as string[],
  orbitImage: vi.fn(),
  stream: vi.fn(),
  generate: vi.fn(),
}));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireAppUser: async () => state.signedOut
    ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) }
    : { user: { id: "student-b" }, supabase: { ...state.fake!.client, from: (t: string) => { state.tables.push(t); return state.fake!.client.from(t); } } },
}));
vi.mock("@/lib/billing/budget", () => ({
  reserve: vi.fn(async () => ({ ok: true, remaining: 1 })),
  settle: vi.fn(async () => {}),
  isProviderDisabled: vi.fn(async () => false),
  overRateLimit: vi.fn(async () => false),
}));
vi.mock("@/lib/providers", () => ({
  isLive: () => false, liveFor: () => false, apiKeyFor: () => "synthetic",
  ADAPTERS: new Proxy({}, { get: () => ({ async *stream(args: unknown) { state.stream(args); }, generateImage: state.generate }) }),
}));
vi.mock("@/lib/orbit/image", () => ({ orbitImage: state.orbitImage }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ storage: { from: () => ({ upload: vi.fn() }) } }) }));

import { POST as chat } from "./chat/route";
import { POST as images } from "./images/route";
import { POST as importChats } from "./import/route";
import { POST as quiz } from "./courses/[id]/quiz/route";
import { GET as list } from "./conversations/route";
import { DELETE as remove, GET as read, PATCH as patch } from "./conversations/[id]/route";
import * as budget from "@/lib/billing/budget";

const post = (url: string, body: unknown) => new Request(`http://synthetic${url}`, { method: "POST", body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const off = () => { vi.stubEnv("SINGLE_AI_CHATS_ENABLED", ""); vi.stubEnv("ORBIT_MODE_ENABLED", "on"); };
const rows = () => ({ conversations: state.fake!.db.conversations.length, messages: state.fake!.db.messages.length });
const refused = async (res: Response) => { expect(res.status).toBe(403); expect(await res.json()).toEqual({ error: "single_ai_chats_off" }); };
const nothingCharged = () => {
  expect(budget.reserve).not.toHaveBeenCalled();
  expect(budget.settle).not.toHaveBeenCalled();
  expect(budget.overRateLimit).not.toHaveBeenCalled();
  expect(budget.isProviderDisabled).not.toHaveBeenCalled();
  expect(state.stream).not.toHaveBeenCalled();
  expect(state.generate).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  state.signedOut = false;
  state.tables = [];
  state.orbitImage.mockImplementation(async () => Response.json({ ok: true }));
  state.fake = fakeSupabase({
    conversations: [
      { id: OLD, user_id: "student-b", provider: "openai", orbit_mode: false, model_id: "openai-default", title: "Synthetic old chat", archived: false, updated_at: "2026-11-01T00:00:00Z", project_id: null, section_folder_id: null },
      { id: OTHER, user_id: "student-a", provider: "anthropic", orbit_mode: false, model_id: "anthropic-default", title: "Someone else's chat", archived: false, updated_at: "2026-11-02T00:00:00Z", project_id: null, section_folder_id: null },
      { id: ORBIT_CHAT, user_id: "student-b", provider: "openai", orbit_mode: true, model_id: "openai-default", title: "Synthetic Orbit chat", archived: false, updated_at: "2026-12-01T00:00:00Z", project_id: null, section_folder_id: null },
    ],
    messages: [{ id: REPLY, conversation_id: OLD, user_id: "student-b", role: "assistant", content: "Synthetic saved answer", seq: 1, status: "complete", kind: "text", attachment_ids: [] }],
    projects: [
      { id: COURSE, user_id: "student-b", is_folder: false, name: "Synthetic Biology", course_data: { items: [{ id: SECTION, title: "Midterm 1", kind: "exam", details: "Cells", folderId: SECTION_FOLDER }] } },
      { id: SECTION_FOLDER, user_id: "student-b", is_folder: true, name: "Midterm 1", parent_course_id: COURSE },
    ],
  }, {}, { groupCourseChats: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/chat with the four chats off", () => {
  const bodies: [string, Record<string, unknown>][] = [
    ["a new chat", { provider: "openai", modelId: "openai-default", content: "Synthetic question" }],
    ["an old chat", { provider: "openai", modelId: "openai-default", content: "Synthetic follow-up", conversationId: OLD }],
    ["another student's chat", { provider: "anthropic", modelId: "anthropic-default", content: "Synthetic", conversationId: OTHER }],
    ["a missing chat", { provider: "openai", modelId: "openai-default", content: "Synthetic", conversationId: "99999999-9999-4999-8999-999999999999" }],
    ["retry", { provider: "openai", modelId: "openai-default", content: "", conversationId: OLD, retry: true }],
    ["edit", { provider: "openai", modelId: "openai-default", content: "Synthetic edit", conversationId: OLD, retry: true, edit: true }],
    ["continue (run)", { provider: "openai", modelId: "openai-default", conversationId: OLD, run: { replyId: REPLY, steps: [] } }],
    ["voice", { provider: "openai", modelId: "openai-default", content: "Synthetic spoken", voice: true }],
    ["a bad body", { nonsense: true }],
  ];
  it.each(bodies)("refuses %s with 403 before any read, write, count, reservation or AI call", async (_name, body) => {
    off();
    const before = rows();
    await refused(await chat(post("/api/chat", body)));
    expect(state.tables).toEqual([]); // the refusal comes before any lookup: it can't show whether a chat exists
    expect(rows()).toEqual(before);
    nothingCharged();
  });
  it("gives another student's chat exactly the same answer as the student's own", async () => {
    off();
    const own = await chat(post("/api/chat", { provider: "openai", modelId: "openai-default", content: "x", conversationId: OLD }));
    const theirs = await chat(post("/api/chat", { provider: "anthropic", modelId: "anthropic-default", content: "x", conversationId: OTHER }));
    expect([own.status, await own.json()]).toEqual([theirs.status, await theirs.json()]);
  });
  it("still answers signed-out requests with 401", async () => {
    off(); state.signedOut = true;
    expect((await chat(post("/api/chat", { provider: "openai", modelId: "openai-default", content: "x" }))).status).toBe(401);
  });
  it("is not refused with the switch on, or with Orbit itself off", async () => {
    vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "on"); vi.stubEnv("ORBIT_MODE_ENABLED", "on");
    expect((await chat(post("/api/chat", { nonsense: true }))).status).toBe(400);
    vi.stubEnv("SINGLE_AI_CHATS_ENABLED", ""); vi.stubEnv("ORBIT_MODE_ENABLED", "");
    expect((await chat(post("/api/chat", { nonsense: true }))).status).toBe(400);
  });
});

describe("POST /api/images with the four chats off", () => {
  it("refuses a separate AI's image before anything is read, saved or reserved", async () => {
    off();
    const before = rows();
    await refused(await images(post("/api/images", { provider: "xai", prompt: "Synthetic picture", conversationId: OLD })));
    await refused(await images(post("/api/images", { provider: "openai", prompt: "Synthetic picture" })));
    expect(state.tables).toEqual([]);
    expect(rows()).toEqual(before);
    nothingCharged();
    expect(state.orbitImage).not.toHaveBeenCalled();
  });
  it("still sends Orbit's Create image (orbit: true) to Orbit", async () => {
    off();
    const res = await images(post("/api/images", { orbit: true, prompt: "Synthetic picture" }));
    expect(res.status).toBe(200);
    expect(state.orbitImage).toHaveBeenCalledTimes(1);
  });
  it("still answers signed-out requests with 401", async () => {
    off(); state.signedOut = true;
    expect((await images(post("/api/images", { provider: "openai", prompt: "x" }))).status).toBe(401);
  });
});

describe("POST /api/import with the four chats off", () => {
  const chats = [{ key: "chatgpt:synthetic-export-1", title: "Synthetic imported chat", messages: [{ role: "user", content: "Synthetic question" }, { role: "assistant", content: "Synthetic answer" }] }];
  it("refuses a separate app as the target, saving nothing", async () => {
    off();
    const before = rows();
    await refused(await importChats(post("/api/import", { provider: "anthropic", source: "claude", chats })));
    expect(state.tables).toEqual([]);
    expect(rows()).toEqual(before);
  });
  it("still imports into Orbit", async () => {
    off();
    const res = await importChats(post("/api/import", { provider: "orbit", source: "chatgpt", chats }));
    expect(res.status).toBe(200);
    expect((await res.json()).imported).toBe(1);
    expect(state.fake!.db.conversations.at(-1)).toMatchObject({ user_id: "student-b", provider: "openai", orbit_mode: true, imported_from: "chatgpt" });
  });
});

describe("POST /api/courses/[id]/quiz with the four chats off", () => {
  const body = (provider: string) => ({ launchId: LAUNCH, sectionId: SECTION, format: "mcq", count: 5, provider });
  it("refuses a separate AI before the course is read or a chat is saved", async () => {
    off();
    const before = rows();
    await refused(await quiz(post("/quiz", body("google")), ctx(COURSE)));
    expect(state.tables).toEqual([]);
    expect(rows()).toEqual(before);
  });
  it("still starts a quiz in Orbit, with no model call", async () => {
    off();
    const res = await quiz(post("/quiz", body("orbit")), ctx(COURSE));
    expect(res.status).toBe(200);
    expect(state.fake!.db.conversations.find((c) => c.id === LAUNCH)).toMatchObject({ orbit_mode: true, mode: "quiz", user_id: "student-b" });
    nothingCharged();
  });
});

describe("old chats stay manageable with the four chats off", () => {
  const change = (id: string, b: unknown) => patch(new Request(`http://synthetic/api/conversations/${id}`, { method: "PATCH", body: JSON.stringify(b) }), ctx(id));
  it("refuses a model change before the chat is looked up, for any chat", async () => {
    off();
    await refused(await change(OLD, { modelId: "openai-default" }));
    await refused(await change(OTHER, { modelId: "anthropic-default" }));
    await refused(await change(OLD, { title: "Renamed", modelId: "openai-default" }));
    expect(state.tables).toEqual([]);
    expect(state.fake!.db.conversations.find((c) => c.id === OLD)).toMatchObject({ title: "Synthetic old chat", model_id: "openai-default" });
  });
  it("renames, moves, archives, unarchives and deletes an old chat", async () => {
    off();
    expect((await change(OLD, { title: "Synthetic renamed" })).status).toBe(200);
    expect((await change(OLD, { projectId: COURSE })).status).toBe(200);
    expect((await change(OLD, { archived: true })).status).toBe(200);
    expect((await change(OLD, { archived: false })).status).toBe(200);
    expect(state.fake!.db.conversations.find((c) => c.id === OLD)).toMatchObject({ title: "Synthetic renamed", project_id: COURSE, archived: false });
    expect((await remove(new Request(`http://synthetic/api/conversations/${OLD}`, { method: "DELETE" }), ctx(OLD))).status).toBe(200);
    expect(state.fake!.db.conversations.some((c) => c.id === OLD)).toBe(false);
  });
  it("reads an old chat in full for reopening and export", async () => {
    off();
    const res = await read(new Request(`http://synthetic/api/conversations/${OLD}`), ctx(OLD));
    expect(res.status).toBe(200);
    expect((await res.json()).messages).toEqual([expect.objectContaining({ id: REPLY, content: "Synthetic saved answer", status: "complete" })]);
  });
  it("still keeps another student's chat out of rename and read", async () => {
    off();
    expect((await change(OTHER, { title: "Taken" })).status).toBe(404);
    expect((await read(new Request(`http://synthetic/api/conversations/${OTHER}`), ctx(OTHER))).status).toBe(404);
  });
});

describe("GET /api/conversations: older and all", () => {
  const get = async (q: string) => (await (await list(new Request(`http://synthetic/api/conversations?${q}`))).json()).conversations as { id: string; app?: string }[];
  it("lists only this student's non-Orbit chats as older, naming each one's app", async () => {
    off();
    expect(await get("provider=older")).toEqual([expect.objectContaining({ id: OLD, title: "Synthetic old chat", app: "openai" })]);
  });
  it("lists old chats of every kind: each AI, a folder chat, a quiz and a saved Wolfram step", async () => {
    off();
    const add = (id: string, provider: string, extra: object = {}) => state.fake!.db.conversations.push({ id, user_id: "student-b", provider, orbit_mode: false, model_id: `${provider}-default`, title: `Synthetic ${id}`, archived: false, updated_at: `2026-10-0${state.fake!.db.conversations.length}T00:00:00Z`, project_id: null, section_folder_id: null, ...extra });
    add("claude", "anthropic", { project_id: "old-claude-folder" });
    add("gemini-quiz", "google", { mode: "quiz", project_id: COURSE, section_folder_id: SECTION_FOLDER });
    add("grok-wolfram", "xai");
    state.fake!.db.messages.push({ id: "wolfram-step", conversation_id: "grok-wolfram", user_id: "student-b", role: "assistant", content: "Synthetic", tool_log: [{ name: "wolfram_query", label: "Wolfram|Alpha", status: "done" }], seq: 2 });
    const older = await get("provider=older");
    expect(older.map((c) => [c.id, c.app])).toEqual([[OLD, "openai"], ["grok-wolfram", "xai"], ["gemini-quiz", "google"], ["claude", "anthropic"]]);
    expect(older).toContainEqual(expect.objectContaining({ id: "claude", projectId: "old-claude-folder" }));
    expect(older.some((c) => c.id === OTHER || c.id === ORBIT_CHAT)).toBe(false);
  });
  it("lists every chat of this student for all, Orbit's marked orbit", async () => {
    expect((await get("provider=all")).map((c) => [c.id, c.app])).toEqual([[ORBIT_CHAT, "orbit"], [OLD, "openai"]]);
  });
  it("keeps the archived filter: an archived old chat is listed only as archived", async () => {
    state.fake!.db.conversations[0].archived = true;
    expect(await get("provider=older")).toEqual([]);
    expect((await get("provider=all&archived=true")).map((c) => c.id)).toEqual([OLD]);
  });
  it("keeps the per-app lists as they were (no app field)", async () => {
    expect(await get("provider=openai")).toEqual([expect.not.objectContaining({ app: expect.anything() })]);
    expect((await get("provider=orbit")).map((c) => c.id)).toEqual([ORBIT_CHAT]);
  });
  it("still answers signed-out requests with 401 and unknown values with 400", async () => {
    expect((await list(new Request("http://synthetic/api/conversations?provider=bogus"))).status).toBe(400);
    state.signedOut = true;
    expect((await list(new Request("http://synthetic/api/conversations?provider=older"))).status).toBe(401);
  });
});
