// #146 PR 7b: "Only my course material" in Orbit. A course-only question goes to one AI through the shared chat engine
// with the strict course prompt. Mocked auth, database, storage, ledger, lease and providers (same harness as
// files-route.test.ts): no live model call, no money. All course names, files and passages are synthetic.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gate: "ok" as string, claimed: true, rpc: vi.fn(), args: [] as { provider: string; maxOutput: number; system?: string; history: unknown[] }[],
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

import { GET, POST } from "./route";
import * as budget from "@/lib/billing/budget";
import { getModel } from "@/config/models";
import { estimateTokens, reservationMicros, systemPrompt } from "@/lib/chat/context";
import { CONTINUE_INSTRUCTION } from "@/lib/orbit/tool-route";
import { CONTINUE_TEXT } from "@/components/orbit-chat";
import { PDFDocument } from "pdf-lib";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
const get = (q: string) => GET(new Request(`http://x/api/orbit?${q}`));
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;
const STRICT = "answer ONLY from these passages";
const NOTHING_MATCHED = "nothing in their files matched this question";
const NO_FILES_YET = "this chat has no course files yet";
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
async function scannedCourseFile(projectId: string, o: Record<string, unknown> = {}) {
  const d = await PDFDocument.create(); d.addPage([200, 200]);
  const f = courseFile(projectId, { name: "synthetic-syllabus-scan.pdf", mime: "application/pdf", status: "needs_ocr", char_count: 0, visual_pages: [1], ...o }, null);
  s.fake!.storage[f.storage_path as string] = { bytes: await d.save(), type: "application/pdf" };
  return f;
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

describe("B. the server sends a course-only question to one AI", () => {
  it.each(["off", "on"])("a course-only question in a new course chat goes to one AI with the strict prompt (adaptive %s)", async adaptive => {
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", adaptive);
    const c = course(); courseFile(c.id);
    const ev = await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "xai-default", courseOnly: true });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(s.args[0].system).toContain(STRICT);
    expect(s.args[0].system).toContain(PASSAGE);
    expect(reserves().some(c => ["orbit_plan", "orbit_vote", "orbit_specialist"].includes(String(c[5]?.operation)))).toBe(false);
    expect(reply()).toMatchObject({ model_id: "xai-default", orbit_details: { version: "orbit-tools-v1", modelId: "xai-default", status: "complete" } });
    expect(conv(ev[0].conversationId)).toMatchObject({ course_only: true, project_id: c.id });
  });

  it("a follow-up in a saved course-only chat, with no courseOnly in the body, still takes the tool path and stays strict", async () => {
    const c = course(); courseFile(c.id);
    const id = chat({ project_id: c.id, course_only: true });
    const ev = await events(await POST(post({ content: "And what about osmosis in plants?", conversationId: id })));
    expect(ev[0]).toMatchObject({ orbit: true, courseOnly: true });
    expect(s.args).toHaveLength(1);
    expect(s.args[0].system).toContain(STRICT);
    expect(reserves().some(c => String(c[5]?.operation).startsWith("orbit_"))).toBe(false);
  });

  it("turning it off in a chat with no files: saved off on that send, the question is a plain turn, and so is the next", async () => {
    s.live = false; // the plain demo path: no provider call at all
    const c = course(); courseFile(c.id);
    const id = chat({ project_id: c.id, course_only: true });
    const ev = await events(await POST(post({ content: "Explain osmosis", conversationId: id, courseOnly: false })));
    expect(ev[0]).toMatchObject({ t: "meta" });
    expect(ev[0].orbit).toBeUndefined();
    expect(ev[0].path).toBe("legacy");
    expect(conv(id).course_only).toBe(false);
    const next = await events(await POST(post({ content: "Explain diffusion", conversationId: id })));
    expect(next[0].orbit).toBeUndefined();
    expect(s.args).toHaveLength(0);
    const got = await (await get(`conversationId=${id}`)).json();
    expect(got.courseOnly).toBe(false);
  });

  it("turning it off in a chat with files: a file turn that is not strict, saved off", async () => {
    const c = course(); courseFile(c.id);
    const id = chat({ project_id: c.id, course_only: true });
    courseFile("", { project_id: null, conversation_id: id, name: "synthetic-notes.txt" });
    const ev = await events(await POST(post({ content: "Explain osmosis", conversationId: id, courseOnly: false })));
    expect(ev[0]).toMatchObject({ orbit: true, courseOnly: false });
    expect(s.args[0].system).not.toContain("Only use my course material");
    expect(conv(id).course_only).toBe(false);
  });

  it("a course chat with course-only off and no files stays on the plain path (unchanged)", async () => {
    s.live = false;
    const c = course(); courseFile(c.id);
    const ev = await events(await POST(post({ content: "Explain osmosis", projectId: c.id })));
    expect(ev[0].orbit).toBeUndefined();
    expect(s.args).toHaveLength(0);
  });
});

describe("B. refused before anything is saved or charged", () => {
  it("courseOnly that isn't a boolean → 400", async () => {
    const c = course(); const before = counts();
    const res = await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: "yes" }));
    expect(res.status).toBe(400); expect(await res.json()).toMatchObject({ error: "bad_request" });
    expectNothingDone(before);
  });

  it("D1: a draft or chat with no course → 400 course_only_no_course", async () => {
    const id = chat(); const before = counts();
    for (const body of [{ content: "Explain osmosis", courseOnly: true }, { content: "Explain osmosis", conversationId: id, courseOnly: true }]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400); expect(await res.json()).toEqual({ error: "course_only_no_course", tool: true });
    }
    // Saved on, then moved out of its course: the next question is refused too, never answered as a plain turn.
    const moved = chat({ course_only: true });
    const res = await POST(post({ content: "Explain osmosis", conversationId: moved }));
    expect(res.status).toBe(400); expect((await res.json()).error).toBe("course_only_no_course");
    expectNothingDone({ ...before, conversations: before.conversations + 1 });
  });

  it("D2: in a quiz chat, or with startQuiz → 400 course_only_quiz", async () => {
    const c = course(); const id = chat({ project_id: c.id, mode: "quiz" }); const before = counts();
    for (const body of [{ content: "Quiz me", conversationId: id, courseOnly: true }, { content: "Quiz me", conversationId: id, courseOnly: true, startQuiz: true }]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400); expect(await res.json()).toEqual({ error: "course_only_quiz", tool: true });
    }
    expectNothingDone(before);
  });

  it("D3: with web: true → 400 course_only_web, never a silent drop of the search", async () => {
    const c = course(); courseFile(c.id); const saved = chat({ project_id: c.id, course_only: true }); const before = counts();
    for (const body of [{ content: "Explain osmosis", projectId: c.id, courseOnly: true, web: true }, { content: "Explain osmosis", conversationId: saved, web: true }]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400); expect(await res.json()).toEqual({ error: "course_only_web", tool: true });
    }
    expectNothingDone(before);
  });

  it("another student's chat → 404; another student's course → course_unavailable 404", async () => {
    const theirs = course({ user_id: "u2" }); courseFile(theirs.id, { user_id: "u2" });
    const theirChat = chat({ user_id: "u2", project_id: theirs.id, course_only: true }); const before = counts();
    const a = await POST(post({ content: "Explain osmosis", conversationId: theirChat, courseOnly: true }));
    expect(a.status).toBe(404); expect((await a.json()).error).toBe("not_found");
    const b = await POST(post({ content: "Explain osmosis", projectId: theirs.id, courseOnly: true }));
    expect(b.status).toBe(404); expect((await b.json()).error).toBe("course_unavailable");
    expectNothingDone(before);
  });

  it("a deleted section → 409 section_unavailable, never the whole course", async () => {
    const c = course(); courseFile(c.id);
    const flagged = chat({ project_id: c.id, section_unavailable: true, course_only: true });
    const gone = chat({ project_id: c.id, section_folder_id: crypto.randomUUID(), course_only: true });
    const before = counts();
    for (const id of [flagged, gone]) {
      const res = await POST(post({ content: "Explain osmosis", conversationId: id }));
      expect(res.status).toBe(409); expect(await res.json()).toEqual({ error: "section_unavailable", tool: true });
    }
    expectNothingDone(before);
  });
});

describe("B. ownership, section scope and the AI named before sending", () => {
  it("a second student's course files never reach the prompt; their file can't be attached", async () => {
    const mine = course(); courseFile(mine.id);
    const theirs = course({ user_id: "u2", name: "Their synthetic course" });
    courseFile(theirs.id, { user_id: "u2", name: "their-notes.txt" }, "Their private osmosis passage, synthetic.");
    const ev = await events(await POST(post({ content: "Explain osmosis", projectId: mine.id, courseOnly: true })));
    expect(s.args[0].system).toContain(PASSAGE);
    expect(s.args[0].system).not.toContain("Their private osmosis passage");
    const foreign = courseFile("", { user_id: "u2", project_id: null, name: "foreign.txt" });
    const before = counts(); vi.mocked(budget.reserve).mockClear(); s.args = []; s.rpc.mockClear();
    const res = await POST(post({ content: "Explain osmosis", conversationId: ev[0].conversationId, attachmentIds: [foreign.id] }));
    expect(res.status).toBe(404); expect((await res.json()).error).toBe("attachment_unavailable");
    expectNothingDone(before);
  });

  it("a section chat reads its section's files, not the rest of the course; [S#] true, invented ones stripped, sources saved", async () => {
    const parent = course({ name: "Synthetic Chem 200", course_data: { items: [] } });
    const syllabus = courseFile(parent.id, { name: "synthetic-syllabus.txt" }, "Synthetic syllabus: osmosis lab is week 3.");
    parent.syllabus_id = syllabus.id;
    courseFile(parent.id, { name: "other-course-notes.txt" }, "Other course notes about osmosis, not in this section.");
    const section = course({ name: "Week 3 lab", is_folder: true, parent_course_id: parent.id });
    courseFile(section.id, { name: "synthetic-lab.txt" });
    const id = chat({ project_id: parent.id, section_folder_id: section.id, course_only: true });
    s.rounds = [[{ delta: "Water moves toward more solute [S1]. Also [S9]." }, { finish: "stop" }, { usage }]];
    await events(await POST(post({ content: "Explain osmosis", conversationId: id })));
    expect(s.args[0].system).toContain(STRICT);
    expect(s.args[0].system).toContain(`[S1] synthetic-lab.txt`);
    expect(s.args[0].system).not.toContain("Other course notes about osmosis");
    expect(reply().content).toContain("[S1]");
    expect(reply().content).not.toContain("[S9]");
    expect(reply().sources).toEqual([expect.objectContaining({ n: 1, fileName: "synthetic-lab.txt", page: 3 })]);
    const got = await (await get(`conversationId=${id}`)).json();
    expect(got.courseOnly).toBe(true);
    expect(got.messages.at(-1).sources).toEqual([expect.objectContaining({ fileName: "synthetic-lab.txt" })]);
    s.user = "u2";
    expect((await get(`conversationId=${id}`)).status).toBe(404);
  });

  it("D4: text-only course → Grok; a question naming the scanned syllabus → Claude; Claude unavailable → Sol; none → nothing charged", async () => {
    const text = course(); courseFile(text.id);
    const preview = async (projectId: string) => (await get(`tools=files&courseOnly=1&projectId=${projectId}`)).json();
    expect(await preview(text.id)).toEqual({ files: { modelId: "xai-default", label: "Grok 4.7", company: "xAI" }, pages: false, readers: [] });
    const scanned = course({ course_data: { items: [] } });
    const syl = await scannedCourseFile(scanned.id); scanned.syllabus_id = syl.id;
    // Review round 1 (problem 1): the preview has no question, so it names the AI for one that doesn't name the scan, and
    // the AI that reads the scan when a question names it.
    expect(await preview(scanned.id)).toMatchObject({ files: { modelId: "xai-default" }, pages: false, scans: { ai: { modelId: "anthropic-default", company: "Anthropic" } } });
    await events(await POST(post({ content: "What is on the syllabus?", projectId: scanned.id, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    s.keys.anthropic = false;
    expect(await preview(scanned.id)).toMatchObject({ files: { modelId: "xai-default" }, scans: { ai: { modelId: expect.stringMatching(/^openai/), company: "OpenAI" } } });
    s.keys.openai = false; s.args = []; vi.mocked(budget.reserve).mockClear(); s.rpc.mockClear();
    expect(await preview(scanned.id)).toMatchObject({ files: { modelId: "xai-default" }, pages: false, scans: { ai: null } });
    const before = counts();
    const res = await POST(post({ content: "What is on the syllabus?", projectId: scanned.id, courseOnly: true }));
    expect(res.status).toBe(503); expect(await res.json()).toEqual({ error: "orbit_files_unavailable", tool: true });
    expectNothingDone(before);
  });

  it("a section's scanned parent syllabus counts too (Claude), and the preview checks the course is the student's", async () => {
    const parent = course({ course_data: { items: [] } });
    const syl = await scannedCourseFile(parent.id); parent.syllabus_id = syl.id;
    const section = course({ is_folder: true, parent_course_id: parent.id }); courseFile(section.id);
    const id = chat({ project_id: parent.id, section_folder_id: section.id, course_only: true });
    expect(await (await get(`tools=files&courseOnly=1&conversationId=${id}`)).json()).toMatchObject({ files: { modelId: "xai-default" }, pages: false, scans: { ai: { modelId: "anthropic-default" } } });
    await events(await POST(post({ content: "What does the syllabus scan say?", conversationId: id })));
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    // Without courseOnly=1 the course files don't count (7a's preview, unchanged).
    expect(await (await get(`tools=files&conversationId=${id}`)).json()).toEqual({ files: null, pages: false, readers: [] });
    const theirs = course({ user_id: "u2" });
    expect((await get(`tools=files&courseOnly=1&projectId=${theirs.id}`)).status).toBe(404);
  });
});

describe("C. answers that stay in the course", () => {
  it("no matching passage → told to say it couldn't find it; no course files → 'no course files yet'", async () => {
    const c = course(); courseFile(c.id);
    await events(await POST(post({ content: "Who won the football cup?", projectId: c.id, courseOnly: true })));
    expect(s.args[0].system).toContain(NOTHING_MATCHED);
    expect(s.args[0].system).toContain("I couldn't find this in your course files");
    expect(s.args[0].system).not.toContain("answer from general knowledge (clearly marked");
    const empty = course({ name: "Empty synthetic course" });
    await events(await POST(post({ content: "Explain osmosis", projectId: empty.id, courseOnly: true })));
    expect(s.args[1].system).toContain(NO_FILES_YET);
  });

  it("D5: an image with no matching text is not 'nothing matched'; the AI answers from the image it was shown", async () => {
    const c = course(); courseFile(c.id);
    const img = courseFile("", { project_id: null, name: "synthetic-graph.png", kind: "image", mime: "image/png" }, null);
    s.fake!.storage[img.storage_path as string] = { bytes: new TextEncoder().encode("synthetic-png"), type: "image/png" };
    await events(await POST(post({ content: "What does this show?", projectId: c.id, courseOnly: true, attachmentIds: [img.id] })));
    const sent = s.args[0].history as { images?: unknown[] }[];
    expect(sent.flatMap(t => t.images ?? [])).toHaveLength(1);
    expect(s.args[0].system).not.toContain(NOTHING_MATCHED);
    expect(s.args[0].system).toContain("you were shown their images");
  });

  it("D5 in the shared prompt: images shown changes only the course-only 'nothing matched' case", () => {
    const base = { modelLabel: "Synthetic AI", hasFiles: true };
    expect(systemPrompt({ ...base, courseOnly: true, imagesShown: true })).toContain("you were shown their images");
    expect(systemPrompt({ ...base, courseOnly: true, imagesShown: true })).not.toContain(NOTHING_MATCHED);
    expect(systemPrompt({ ...base, courseOnly: true })).toContain(NOTHING_MATCHED);
    expect(systemPrompt({ ...base, courseOnly: false, imagesShown: true })).not.toContain("you were shown their images");
    expect(systemPrompt({ ...base, courseOnly: true, imagesShown: true, material: "[S1] x" })).toContain(STRICT);
  });

  it("a course file still processing is never cited: the AI is told it is still being indexed", async () => {
    const c = course(); courseFile(c.id); courseFile(c.id, { name: "synthetic-week9.pdf", status: "processing" }, "Week nine osmosis passage not indexed yet.");
    await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
    expect(s.args[0].system).toContain("synthetic-week9.pdf is still being indexed");
    expect(s.args[0].system).not.toContain("Week nine osmosis passage");
  });
});

describe("D. cost, failure and incomplete states", () => {
  it("one reserve and one settle for the answer, with parentRequestId = the reply; passages counted; no search", async () => {
    const c = course(); courseFile(c.id);
    await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
    expect(reserves()).toHaveLength(1);
    const [, , modelId, , micros, meta] = reserves()[0];
    expect(modelId).toBe("xai-default");
    expect(meta).toMatchObject({ operation: "chat", parentRequestId: reply().id });
    expect((meta as { inputEstimate: number }).inputEstimate).toBeGreaterThanOrEqual(estimateTokens(PASSAGE));
    expect(micros).toBeGreaterThanOrEqual(reservationMicros(getModel("xai-default")!, estimateTokens(PASSAGE), 0));
    expect(vi.mocked(budget.settle)).toHaveBeenCalledTimes(1);
    expect(s.fake!.db.ledger!.some(r => r.model_id === "web-search")).toBe(false);
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("out of allowance: 402 budget with tool: true, no provider call", async () => {
    const c = course(); courseFile(c.id);
    vi.mocked(budget.reserve).mockResolvedValueOnce({ ok: false, reason: "budget" } as never);
    const res = await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true }));
    expect(res.status).toBe(402); expect(await res.json()).toMatchObject({ error: "budget", tool: true });
    expect(s.args).toHaveLength(0);
  });

  it("a provider error or timeout ends the turn with an error; the setting stays saved", async () => {
    const c = course(); courseFile(c.id);
    for (const fail of [["unknown", 500, true], ["timeout", 504, false]] as const) {
      s.rounds = [[{ delta: "Part" }, { fail: [...fail] }]];
      const ev = await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
      expect(ev.at(-1)).toMatchObject({ t: "error" });
      expect(reply().status).not.toBe("complete");
      expect(conv(ev[0].conversationId).course_only).toBe(true);
    }
  });

  it("a cut-off answer is partial; Continue stays strict and on the same AI", async () => {
    const parent = course({ course_data: { items: [] } });
    const syl = await scannedCourseFile(parent.id); parent.syllabus_id = syl.id;
    s.rounds = [[{ delta: "Half" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "Summarize the syllabus", projectId: parent.id, courseOnly: true })));
    expect(reply()).toMatchObject({ status: "partial", orbit_details: { finishReason: "length", modelId: "anthropic-default" } });
    s.args = [];
    const ev = await events(await POST(post({ conversationId: first[0].conversationId, content: CONTINUE_TEXT, continueReply: true })));
    expect(ev[0]).toMatchObject({ orbit: true, modelId: "anthropic-default", courseOnly: true });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(s.args[0].system).toContain("Only use my course material");
    expect(s.args[0].system).toContain(CONTINUE_INSTRUCTION);
  });
});

describe("tester round 1: a scanned course syllabus with course-only on", () => {
  // Seen in the browser on local Supabase too: "How long does Brightwake last?" in a course whose syllabus is a scanned
  // PDF went to Claude Sonnet 5.5 ("One AI reads your course material: Claude Sonnet 5.5"), with no page sent, no source
  // and notices []. pickVisualPages (lib/chat/material.ts) only sends scanned pages of chat attachments or of a file the
  // question names. (The fake database can't run the engine's and(...) file filter, so here the AI is even told the
  // course has no files; on real Supabase it is told nothing matched.)
  it("a question that doesn't name the scanned syllabus: the AI is sent its pages, or the student is told it wasn't read", async () => {
    const c = course({ course_data: { items: [] } });
    const syl = await scannedCourseFile(c.id); c.syllabus_id = syl.id;
    const ev = await events(await POST(post({ content: "How long does the first phase last?", projectId: c.id, courseOnly: true })));
    // D4 picks a page reader (Claude) because of the scanned syllabus.
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    const history = s.args[0].history as { documents?: unknown[] }[];
    const pagesSent = history.some(t => (t.documents ?? []).length > 0);
    const notices = (reply().orbit_details as { notices?: string[] } | null)?.notices ?? [];
    // Either Claude actually sees the scanned pages, or the student is told the scanned file wasn't read this time,
    // never "One AI reads your course material: Claude" followed by a silent "I couldn't find this".
    expect(pagesSent || notices.length > 0, JSON.stringify({ notices, system: s.args[0].system?.slice(-600), done: ev.at(-1) })).toBe(true);
  });
});

describe("review round 1", () => {
  const SCAN_NOTE = "synthetic-syllabus-scan.pdf is a scanned file with no searchable text and wasn't read for this question";
  const noticesOf = (m: Record<string, unknown>) => (m.orbit_details as { notices?: string[] } | null)?.notices ?? [];

  it("problem 1 (i): a question that doesn't name the scanned syllabus → Grok; the AI and the student are told it wasn't read, also after reload", async () => {
    const c = course({ course_data: { items: [] } });
    const syl = await scannedCourseFile(c.id); c.syllabus_id = syl.id;
    const ev = await events(await POST(post({ content: "How long does the first phase last?", projectId: c.id, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(s.args[0].system).toContain(SCAN_NOTE);
    expect(noticesOf(reply())).toContain("course_scan_unread");
    expect(ev.at(-1)).toMatchObject({ t: "done", notices: expect.arrayContaining(["course_scan_unread"]) });
    const got = await (await get(`conversationId=${ev[0].conversationId}`)).json();
    expect(got.messages.at(-1).orbit_details.notices).toContain("course_scan_unread");
  });

  it("problem 1 (ii): naming the scanned file and a page → Claude, the page sent as [S1], no unread notice", async () => {
    const c = course(); await scannedCourseFile(c.id);
    s.rounds = [[{ delta: "The first phase lasts 40 days [S1]." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "What does the syllabus scan say on page 1?", projectId: c.id, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(s.args[0].system).toContain("[S1] synthetic-syllabus-scan.pdf, p. 1");
    expect(s.args[0].system).not.toContain(SCAN_NOTE);
    expect((s.args[0].history as { documents?: unknown[] }[]).some(t => (t.documents ?? []).length > 0)).toBe(true);
    expect(ev.at(-1).sources).toEqual([expect.objectContaining({ n: 1, fileName: "synthetic-syllabus-scan.pdf", page: 1 })]);
    expect(noticesOf(reply())).not.toContain("course_scan_unread");
  });

  it("problem 1 (iii): Claude unavailable → Sol reads the named scan; neither → 503 with nothing saved or charged", async () => {
    const c = course(); await scannedCourseFile(c.id);
    s.keys.anthropic = false;
    await events(await POST(post({ content: "What does the syllabus scan say on page 1?", projectId: c.id, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["openai"]);
    s.keys.openai = false; s.args = []; vi.mocked(budget.reserve).mockClear(); s.rpc.mockClear();
    const before = counts();
    const res = await POST(post({ content: "What does the syllabus scan say on page 1?", projectId: c.id, courseOnly: true }));
    expect(res.status).toBe(503); expect(await res.json()).toEqual({ error: "orbit_files_unavailable", tool: true });
    expectNothingDone(before);
    // A question that doesn't name it still goes to Grok, told the scan wasn't read.
    await events(await POST(post({ content: "When is the first lab?", projectId: c.id, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(s.args[0].system).toContain(SCAN_NOTE);
  });

  it("problem 2: a chat that left its course, turned off → courseOnly: false is a plain turn and saved off", async () => {
    s.live = false;
    const id = chat({ course_only: true });
    const ev = await events(await POST(post({ content: "Explain osmosis", conversationId: id, courseOnly: false })));
    expect(ev[0]).toMatchObject({ t: "meta", path: "legacy" });
    expect(ev[0].orbit).toBeUndefined();
    expect(conv(id).course_only).toBe(false);
    expect(s.args).toHaveLength(0);
    expect((await (await get(`conversationId=${id}`)).json()).courseOnly).toBe(false);
  });

  it("problem 3: a course-only turn with no attachments says when only part of a course file was read, also after reload", async () => {
    const c = course(); courseFile(c.id, { name: "synthetic-big-reader.pdf", mime: "application/pdf", size_bytes: 25 * 1024 * 1024 });
    const ev = await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
    expect(s.args[0].system).toContain("synthetic-big-reader.pdf: background indexing captured text only");
    expect(noticesOf(reply())).toContain("files_partial");
    expect(ev.at(-1)).toMatchObject({ t: "done", notices: expect.arrayContaining(["files_partial"]) });
    const got = await (await get(`conversationId=${ev[0].conversationId}`)).json();
    expect(got.messages.at(-1).orbit_details.notices).toContain("files_partial");
  });

  it("problem 3: a course-only turn that read everything has no partial notice", async () => {
    const c = course(); courseFile(c.id);
    await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
    expect(noticesOf(reply())).toEqual([]);
  });

  it("problem 5: a quiz chat saved with course_only reads as off (GET), and its preview names no course AI", async () => {
    const c = course(); courseFile(c.id);
    const id = chat({ project_id: c.id, mode: "quiz", course_only: true });
    const got = await (await get(`conversationId=${id}`)).json();
    expect(got).toMatchObject({ courseOnly: false, quiz: true });
    expect(await (await get(`tools=files&courseOnly=1&conversationId=${id}`)).json()).toMatchObject({ files: null, quiz: true });
  });
});

describe("tester round 2: a follow-up about a scanned course file that doesn't repeat its name", () => {
  // Seen in the browser on local Supabase: after "What does page 2 of scanned-notes.pdf say?" (Claude, [S1]), the
  // follow-up "and page 1?" went to Grok. gatherMaterial resolves the follow-up to the same scanned file through the
  // previous question and picks page 1, but choiceFiles (route.ts) only looks at this question, so the AI chosen can't
  // read pages and page 1 is dropped. The reply then shows both "A scanned course file wasn't read… Ask about it by name"
  // and "Orbit couldn't read page 1 of scanned-notes.pdf this time. Ask about fewer pages in another message.", which is
  // wrong advice: the student asked about one page.
  it("the page is sent to an AI that reads it, or the reply doesn't say to ask about fewer pages", async () => {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 1 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    s.args = [];
    await events(await POST(post({ content: "and page 2?", conversationId: first[0].conversationId, courseOnly: true })));
    const pagesSent = (s.args[0].history as { documents?: unknown[] }[]).some(t => (t.documents ?? []).length > 0);
    const details = reply().orbit_details as { pagesRead?: { skipped: number[] }[] } | null;
    const toldFewerPages = (details?.pagesRead ?? []).some(p => p.skipped.length > 0);
    expect(pagesSent || !toldFewerPages, JSON.stringify({ provider: s.args[0].provider, details })).toBe(true);
  });
});

describe("tester round 2 fix: a follow-up goes where its file's pages go", () => {
  const noticesOf = (m: Record<string, unknown>) => (m.orbit_details as { notices?: string[] } | null)?.notices ?? [];

  it("\"and page 2?\" after naming the scan → Claude reads page 2 as [S1]; no unread notice and no fewer-pages advice", async () => {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 1 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    s.args = [];
    const ev = await events(await POST(post({ content: "and page 2?", conversationId: first[0].conversationId, courseOnly: true })));
    expect(ev[0]).toMatchObject({ orbit: true, modelId: "anthropic-default" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(s.args[0].system).toContain("[S1] synthetic-syllabus-scan.pdf, p. 2");
    expect(noticesOf(reply())).toEqual([]);
    expect((reply().orbit_details as { pagesRead?: unknown }).pagesRead).toBeUndefined();
  });

  it("the follow-up with no page reader available → 503, nothing saved or charged", async () => {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 1 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    s.keys.anthropic = false; s.keys.openai = false; s.args = []; vi.mocked(budget.reserve).mockClear(); s.rpc.mockClear();
    const before = counts();
    const res = await POST(post({ content: "and page 2?", conversationId: first[0].conversationId, courseOnly: true }));
    expect(res.status).toBe(503); expect(await res.json()).toEqual({ error: "orbit_files_unavailable", tool: true });
    expectNothingDone(before);
  });

  it("a follow-up to a question that named no scan stays with Grok, told the scan wasn't read", async () => {
    const c = course(); await scannedCourseFile(c.id); courseFile(c.id);
    const first = await events(await POST(post({ content: "Explain osmosis", projectId: c.id, courseOnly: true })));
    s.args = [];
    await events(await POST(post({ content: "and why?", conversationId: first[0].conversationId, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["xai"]);
    expect(noticesOf(reply())).toContain("course_scan_unread");
  });
});

describe("tester round 3: a second follow-up in a row about the same scanned course file", () => {
  // Seen in the browser on local Supabase (SCAN 1010): "What does page 2 of scanned-notes.pdf say?" → Claude, [1] p. 2;
  // "and page 1?" → Claude, [1] p. 1; "and page 2 again?" → Grok with "A scanned course file wasn't read for this
  // question. Ask about it by name to read it." The follow-up rule only looks one question back, and that question
  // ("and page 1?") names no file, so the scan the whole thread is about drops out on the third message.
  it("\"and page 2 again?\" after \"and page 1?\" still reaches the page reader", async () => {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 2 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    await events(await POST(post({ content: "and page 1?", conversationId: first[0].conversationId, courseOnly: true })));
    s.args = [];
    await events(await POST(post({ content: "and page 2 again?", conversationId: first[0].conversationId, courseOnly: true })));
    const notices = (reply().orbit_details as { notices?: string[] } | null)?.notices ?? [];
    expect({ provider: s.args[0]?.provider, notices }).toEqual({ provider: "anthropic", notices: [] });
  });
});

describe("fix round 3: a chain of follow-ups, and its earlier questions failing to load", () => {
  it("the third question in the chain reads page 2 of the scan named two questions back", async () => {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 2 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    await events(await POST(post({ content: "and page 1?", conversationId: first[0].conversationId, courseOnly: true })));
    s.args = [];
    await events(await POST(post({ content: "and page 2 again?", conversationId: first[0].conversationId, courseOnly: true })));
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(s.args[0].system).toContain("[S1] synthetic-syllabus-scan.pdf, p. 2");
  });

  it("the earlier questions can't be loaded → 500 load_failed, nothing saved, claimed or reserved", async () => {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 1 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    type Builder = { select: (cols?: string, o?: { count?: string }) => unknown };
    const client = s.fake!.client as unknown as { from: (t: string) => Builder };
    const from = client.from.bind(client);
    // Only the route's earlier-questions read fails; every other read works.
    client.from = (t: string) => {
      const q = from(t);
      if (t !== "messages") return q;
      const select = q.select.bind(q);
      q.select = (cols, o) => cols === "content, kind, status, attachment_ids"
        ? { eq() { return this; }, order() { return this; }, range: async () => ({ data: null, error: { message: "synthetic failure" } }) }
        : select(cols, o);
      return q;
    };
    vi.mocked(budget.reserve).mockClear(); s.rpc.mockClear(); s.args = [];
    const before = counts();
    const res = await POST(post({ content: "and page 2?", conversationId: first[0].conversationId, courseOnly: true }));
    expect(res.status).toBe(500); expect(await res.json()).toEqual({ error: "load_failed", tool: true });
    expectNothingDone(before);
    expect(s.args).toEqual([]);
  });
});

// Second-model re-check after review round 7: a retry or an edit of the third follow-up after the question that named
// a scanned course file looks back over the same earlier questions as its original send (route.ts earlierQuestions,
// only questions before the retried one), so it goes to the same page reader with the same pages. Synthetic data only.
describe("fix round 7: a retry or edit at the end of a follow-up chain picks the AI and pages the original send did", () => {
  const noticesOf = (m: Record<string, unknown>) => (m.orbit_details as { notices?: string[] } | null)?.notices ?? [];
  const pagesSent = () => (s.args.at(-1)!.history as { documents?: unknown[] }[]).flatMap(t => t.documents ?? []).length;
  async function chain() {
    const c = course(); await scannedCourseFile(c.id, { visual_pages: [1, 2], page_count: 2 });
    const first = await events(await POST(post({ content: "What does page 1 of synthetic-syllabus-scan.pdf say?", projectId: c.id, courseOnly: true })));
    const id = first[0].conversationId as string;
    await events(await POST(post({ content: "and page 2?", conversationId: id, courseOnly: true })));
    await events(await POST(post({ content: "and page 1 again?", conversationId: id, courseOnly: true })));
    s.args = [];
    await events(await POST(post({ content: "and why?", conversationId: id, courseOnly: true })));
    const original = { provider: s.args.at(-1)!.provider, pages: pagesSent(), notices: noticesOf(reply()) };
    expect(original).toEqual({ provider: "anthropic", pages: 1, notices: [] });
    const question = s.fake!.db.messages.filter(m => m.role === "user" && m.conversation_id === id).at(-1)!;
    return { id, original, question };
  }

  it("Regenerate of \"and why?\" goes to the same AI with the same page", async () => {
    const { id, original } = await chain();
    s.args = [];
    const ev = await events(await POST(post({ conversationId: id, retry: { replyId: reply().id } })));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    expect({ provider: s.args.at(-1)?.provider, pages: pagesSent(), notices: noticesOf(reply()) }).toEqual(original);
  });

  it("Try again of \"and why?\" with no saved reply (by questionId) goes to the same AI with the same page", async () => {
    const { id, original, question } = await chain();
    s.fake!.db.messages = s.fake!.db.messages.filter(m => m.id !== reply().id);
    s.args = [];
    const ev = await events(await POST(post({ conversationId: id, retry: { questionId: question.id } })));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    expect({ provider: s.args.at(-1)?.provider, pages: pagesSent(), notices: noticesOf(reply()) }).toEqual(original);
  });

  // A Regenerate or an edit of a saved tool reply stays on the AI that wrote it (item 65); with no saved reply, the AI is
  // picked again, from the questions before the edited one, never from its old words.
  it("an edit of \"and why?\" with no saved reply, into another follow-up, goes to the same AI with the same page", async () => {
    const { id, original, question } = await chain();
    s.fake!.db.messages = s.fake!.db.messages.filter(m => m.id !== reply().id);
    s.args = [];
    const ev = await events(await POST(post({ conversationId: id, retry: { questionId: question.id }, edit: true, content: "and how?" })));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    expect({ provider: s.args.at(-1)?.provider, pages: pagesSent(), notices: noticesOf(reply()) }).toEqual(original);
    expect(s.fake!.db.messages.find(m => m.id === question.id)).toMatchObject({ content: "and how?" });
  });
});
