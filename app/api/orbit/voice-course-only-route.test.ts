// #146 PR 9b x PR 7b: a voice-conversation turn in an Orbit chat or draft with "Only my course material" on. Decision
// (updater, fix round 2): voice stays course-only there. It reads the same course files with the strict course prompt,
// never searches (web with course-only is refused, as for a typed question), and keeps the voice rules: the voice order
// (Haiku, then Luna), VOICE_PROMPT, no tools, the 1,200-token cap. Same mocked harness as course-only-route.test.ts:
// no live model call, no money. All course names, files and passages are synthetic.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gate: "ok" as string, claimed: true, rpc: vi.fn(), args: [] as { provider: string; maxOutput: number; system?: string; history: unknown[]; tools?: unknown[] }[],
  rounds: [] as (StreamEvent | { fail: [code: string, status: number, started: boolean] })[][], user: "u1",
}));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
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
  isProviderDisabled: vi.fn(async () => false), overRateLimit: vi.fn(async () => false), adaptiveDispatchGate: vi.fn(async () => s.gate),
}));
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [], parseRemember: (text: string) => ({ clean: text, saved: [] }), saveMemories: vi.fn(async () => []) }));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", async () => {
  const { ProviderError } = await import("@/lib/providers/types");
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    const round = s.rounds.shift() ?? [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
    for (const e of round) {
      if ("fail" in e) throw new ProviderError(e.fail[0] as never, e.fail[1], e.fail[2]);
      yield e;
    }
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { POST } from "./route";
import * as budget from "@/lib/billing/budget";
import { getModel } from "@/config/models";
import { reservationMicros, VOICE_PROMPT } from "@/lib/chat/context";
import { VOICE_MAX_OUTPUT } from "@/lib/chat/turn";
import { ORBIT } from "@/config/orbit";

const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;
const STRICT = "answer ONLY from these passages";
const PASSAGE = "Synthetic osmosis passage: water moves across a membrane toward more solute.";

function course(o: Record<string, unknown> = {}) {
  const row = { id: crypto.randomUUID(), user_id: "u1", name: "Synthetic Biology 101", instructions: "", parent_course_id: null, course_data: null, syllabus_id: null as string | null, is_folder: false, ...o };
  s.fake!.db.projects.push(row);
  return row;
}
function courseFile(projectId: string, o: Record<string, unknown> = {}, text: string | null = PASSAGE) {
  const id = crypto.randomUUID();
  const row = { id, user_id: "u1", name: "synthetic-lecture.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 200, page_count: 1, size_bytes: 200,
    project_id: projectId, conversation_id: null, storage_path: `u1/${id}/file`, visual_pages: null, image_count: 0, created_at: "2026-12-01", ...o };
  s.fake!.db.files.push(row);
  if (text) s.fake!.db.file_chunks.push({ file_id: id, user_id: row.user_id, page: 3, chunk_index: 0, content: text });
  return row;
}
function chat(o: Record<string, unknown> = {}) {
  const id = crypto.randomUUID();
  s.fake!.db.conversations.push({ id, user_id: "u1", orbit_mode: true, mode: "chat", study_config: null, quiz_state: null, project_id: null, section_folder_id: null,
    section_unavailable: false, course_only: false, title: "Synthetic chat", summary: null, summary_upto: null, provider: "openai", ...o });
  return id;
}
const conv = (id: string) => s.fake!.db.conversations.find(c => c.id === id)!;
/** Nothing saved, reserved, claimed or called. */
function expectNothingDone(before: { conversations: number; messages: number }) {
  expect(s.args).toHaveLength(0);
  expect(budget.reserve).not.toHaveBeenCalled();
  expect(s.fake!.db.conversations).toHaveLength(before.conversations);
  expect(s.fake!.db.messages).toHaveLength(before.messages);
  expect(s.rpc).not.toHaveBeenCalledWith("claim_orbit_turn", expect.anything());
}
const counts = () => ({ conversations: s.fake!.db.conversations.length, messages: s.fake!.db.messages.length });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "");
  s.fake = fakeSupabase({ ledger: [] }); s.live = true; s.gate = "ok"; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1";
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no network in tests"); }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const HAIKU = "anthropic-haiku-5-5";

describe("voice in a course-only chat", () => {
  it.each(["off", "on"])("a spoken question in a new course-only draft: Haiku, strict course prompt and passages, voice rules, 1,200 tokens (adaptive %s)", async adaptive => {
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", adaptive);
    const c = course(); courseFile(c.id);
    const ev = await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true, voice: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: HAIKU, courseOnly: true });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    const system = s.args[0].system!;
    expect(system).toContain(STRICT);
    expect(system).toContain(PASSAGE);
    expect(system).toContain(VOICE_PROMPT);
    const haiku = getModel(HAIKU)!;
    expect(s.args[0].maxOutput).toBe(Math.min(haiku.maxOutputTokens, ORBIT.answerOutput, VOICE_MAX_OUTPUT));
    const answer = reserves().find(r => r[5]?.operation === "chat")!;
    expect(answer[4]).toBe(reservationMicros(haiku, (answer[5] as { inputEstimate: number }).inputEstimate, VOICE_MAX_OUTPUT));
    expect(s.args[0].tools ?? []).toHaveLength(0);
    expect(reserves().some(r => ["orbit_plan", "orbit_vote", "orbit_specialist", "search"].includes(String(r[5]?.operation)))).toBe(false);
    expect(conv(ev[0].conversationId)).toMatchObject({ course_only: true, project_id: c.id });
    expect(reply()).toMatchObject({ model_id: HAIKU, orbit_details: { modelId: HAIKU, status: "complete" } });
  });

  it("a spoken follow-up in a saved course-only chat (no courseOnly in the body) stays strict and on the voice AI", async () => {
    const c = course(); courseFile(c.id);
    const id = chat({ project_id: c.id, course_only: true });
    const ev = await events(await POST(post({ content: "And what about osmosis in plants?", conversationId: id, voice: true })));
    expect(ev[0]).toMatchObject({ orbit: true, modelId: HAIKU, courseOnly: true });
    expect(s.args).toHaveLength(1);
    expect(s.args[0].system).toContain(STRICT);
    expect(s.args[0].system).toContain(VOICE_PROMPT);
    expect(conv(id).course_only).toBe(true);
  });

  it("Haiku paused → Luna, still course-only; none available → 503 with nothing saved or charged", async () => {
    const c = course(); courseFile(c.id);
    s.keys.anthropic = false;
    const ev = await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true, voice: true })));
    expect(ev[0]).toMatchObject({ modelId: "openai-luna", courseOnly: true });
    expect(s.args[0].system).toContain(STRICT);
    s.keys.openai = false; s.args = []; vi.clearAllMocks();
    const before = counts();
    const res = await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true, voice: true }));
    expect(res.status).toBe(503); expect(await res.json()).toEqual({ error: "orbit_tool_unavailable", tool: true });
    expectNothingDone(before);
  });

  it("never searches: web with course-only is refused (400 course_only_web), in a draft and in a saved chat", async () => {
    vi.stubEnv("TAVILY_API_KEY", "synthetic-search-key");
    const c = course(); courseFile(c.id); const saved = chat({ project_id: c.id, course_only: true }); const before = counts();
    for (const body of [{ content: "Explain osmosis", projectId: c.id, courseOnly: true, web: true, voice: true }, { content: "Explain osmosis", conversationId: saved, web: true, voice: true }]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400); expect(await res.json()).toEqual({ error: "course_only_web", tool: true });
    }
    expect(fetch).not.toHaveBeenCalled();
    expectNothingDone(before);
  });

  it("the course-only refusals apply to voice too: no course, a deleted section, a quiz chat", async () => {
    const c = course(); courseFile(c.id);
    const noCourse = chat({ course_only: true });
    const section = chat({ project_id: c.id, section_unavailable: true, course_only: true });
    const quiz = chat({ project_id: c.id, mode: "quiz" });
    const before = counts();
    const a = await POST(post({ content: "Explain osmosis", conversationId: noCourse, voice: true }));
    expect(a.status).toBe(400); expect(await a.json()).toEqual({ error: "course_only_no_course", tool: true });
    const b = await POST(post({ content: "Explain osmosis", conversationId: section, voice: true }));
    expect(b.status).toBe(409); expect(await b.json()).toEqual({ error: "section_unavailable", tool: true });
    // A quiz chat refuses voice first (409 voice_quiz_chat), whatever courseOnly says; voice with startQuiz is 400.
    const q = await POST(post({ content: "Quiz me", conversationId: quiz, voice: true, courseOnly: true }));
    expect(q.status).toBe(409); expect(await q.json()).toEqual({ error: "voice_quiz_chat", tool: true });
    const start = await POST(post({ content: "Quiz me", projectId: c.id, voice: true, courseOnly: true, startQuiz: true }));
    expect(start.status).toBe(400);
    expectNothingDone(before);
  });

  it("voice with courseOnly: false in a saved course-only chat turns it off and answers on the voice AI, not strict", async () => {
    const c = course(); courseFile(c.id);
    const id = chat({ project_id: c.id, course_only: true });
    const ev = await events(await POST(post({ content: "Explain osmosis", conversationId: id, voice: true, courseOnly: false })));
    expect(ev[0]).toMatchObject({ orbit: true, modelId: HAIKU, courseOnly: false });
    expect(s.args[0].system).not.toContain(STRICT);
    expect(s.args[0].system).toContain(VOICE_PROMPT);
    expect(conv(id).course_only).toBe(false);
  });

  it("another student's course: 404 course_unavailable, nothing reaches the prompt", async () => {
    const theirs = course({ user_id: "u2" }); courseFile(theirs.id, { user_id: "u2" }); const before = counts();
    const res = await POST(post({ content: "Explain osmosis", projectId: theirs.id, courseOnly: true, voice: true }));
    expect(res.status).toBe(404); expect((await res.json()).error).toBe("course_unavailable");
    expectNothingDone(before);
  });
});

describe("voice in a chat that already has files", () => {
  it("reads the chat's files on the voice AI, sends no new ones, and a new attachment with voice is refused", async () => {
    const id = chat();
    courseFile("", { project_id: null, conversation_id: id, name: "synthetic-notes.txt" });
    const ev = await events(await POST(post({ content: "What do my notes say about osmosis?", conversationId: id, voice: true })));
    expect(ev[0]).toMatchObject({ orbit: true, modelId: HAIKU });
    expect(s.args[0].system).toContain(PASSAGE);
    expect(s.args[0].system).toContain(VOICE_PROMPT);
    expect(s.args[0].system).not.toContain(STRICT);
    const fresh = courseFile("", { project_id: null, conversation_id: null, name: "synthetic-new.txt" }); const before = counts(); vi.clearAllMocks(); s.args = [];
    const res = await POST(post({ content: "And this one?", conversationId: id, voice: true, attachmentIds: [fresh.id] }));
    expect(res.status).toBe(400);
    expectNothingDone(before);
  });
});
