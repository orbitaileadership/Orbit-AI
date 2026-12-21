import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { getModel } from "@/config/models";
import { DIRECT_PLANNER_SYSTEM } from "@/lib/orbit/direct-context";
import { WORKER_SYSTEM, VERIFIER_SYSTEM, ESCALATION_SYSTEM } from "@/lib/orbit/execution-context";
import { ProviderError } from "@/lib/providers/types";
const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeSupabase> | null, rpc: vi.fn(), stream: vi.fn(), reserve: vi.fn(), settle: vi.fn(), gate: vi.fn(), live: true,
  missing: [] as string[], disabled: [] as string[], preferences: "", answer: "Synthetic direct answer", planPatch: {} as Record<string, unknown>, authError: null as Response | null, saveMemories: vi.fn() }));
vi.mock("@/lib/api", async orig => ({ ...await orig<typeof import("@/lib/api")>(), requireAppUser: async () => s.authError ? { error: s.authError } : { user: { id: "u" }, supabase: s.fake!.client } }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: s.rpc }) }));
vi.mock("@/lib/providers", () => ({ isLive: () => s.live, apiKeyFor: (provider: string) => s.missing.includes(provider) ? null : "synthetic-key",
  ADAPTERS: Object.fromEntries(["openai", "anthropic", "google", "xai"].map(provider => [provider, { stream: s.stream }])) }));
vi.mock("@/lib/billing/budget", () => ({ reserve: s.reserve, settle: s.settle, adaptiveDispatchGate: s.gate, isProviderDisabled: async (provider: string) => s.disabled.includes(provider), overRateLimit: async () => false }));
vi.mock("@/lib/profile/personal", async orig => ({ ...await orig<typeof import("@/lib/profile/personal")>(), loadPersonal: async () => ({ profile: { memory_enabled: true }, memories: [] }), personalPrompt: () => s.preferences, relevantMemories: () => [], saveMemories: s.saveMemories }));
import { GET, POST } from "./route";
const req = (body: object, signal?: AbortSignal) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body), signal });
const events = async (response: Response) => (await response.text()).trim().split("\n").map(line => JSON.parse(line));
const plan = () => ({ version: ADAPTIVE_ORBIT.version, path: "direct", objective: "A synthetic objective", deliverable: "A synthetic answer", constraints: [], contextIds: [], evidenceIds: [],
  assessment: { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] }, tasks: [], ...s.planPatch });
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "on"); s.fake = fakeSupabase(); s.live = true; s.missing = []; s.disabled = [];
  s.preferences = "Synthetic concise-answer preference"; s.answer = "Synthetic direct answer"; s.planPatch = {}; s.authError = null;
  s.rpc.mockReset().mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? true : null, error: null }));
  s.reserve.mockReset().mockResolvedValue({ ok: true }); s.settle.mockReset().mockResolvedValue(undefined); s.gate.mockReset().mockResolvedValue("ok");
  s.stream.mockReset().mockImplementation(async function* (o) {
    const payload = o.system.startsWith("You summarize") ? null : JSON.parse(o.history[0].content);
    yield { delta: o.system === DIRECT_PLANNER_SYSTEM ? JSON.stringify(plan()) : o.system.startsWith("You summarize") ? "Synthetic updated summary" :
      o.system === VERIFIER_SYSTEM ? JSON.stringify({ taskId: payload.task.id, verdict: "pass", reason: null }) :
        o.system === WORKER_SYSTEM || o.system === ESCALATION_SYSTEM ? JSON.stringify({ taskId: payload.task.id, status: "complete", answer: `Synthetic analysis ${payload.task.id}`, evidenceIds: payload.context.sources.map((source: { id: string }) => source.id) }) : s.answer };
    yield { usage: { input: 100, output: 30, cached: 0, reasoning: 0 } }; yield { finish: "stop" };
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const advanced = { complexity: "complex", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] };
/** Leaves Gemini 3.6 Flash as the only advanced model while Haiku/Luna can still plan (disabling openai/anthropic outright would remove the planners). */
async function googleOnly<T>(run: () => Promise<T>): Promise<T> {
  const models = ["openai-default", "anthropic-default"].map(id => getModel(id)!), previous = models.map(model => model.enabled); s.disabled = ["xai"];
  try { for (const model of models) model.enabled = false; return await run(); } finally { models.forEach((model, i) => { model.enabled = previous[i]; }); }
}
describe("adaptive direct Orbit route", () => {
  it("plans once and answers once with no votes, persisting actual model/activity; reopen never runs", async () => {
    const output = await events(await POST(req({ content: "Explain a synthetic concept", thinkingLevel: "high" })));
    expect(output.at(-1)).toMatchObject({ t: "done", content: s.answer }); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_plan", "orbit_adaptive_answer"]);
    expect(s.stream).toHaveBeenCalledTimes(2); expect(s.stream.mock.calls[1][0].thinkingLevel).toBe("high");
    const reply = s.fake!.db.messages.find(row => row.role === "assistant")!;
    expect(reply).toMatchObject({ status: "complete", model_id: s.stream.mock.calls[1][0].model.id, orbit_details: { version: ADAPTIVE_ORBIT.version, status: "complete", demo: false } });
    expect(JSON.stringify(reply.orbit_details)).not.toContain("ballots"); expect(JSON.stringify(reply.orbit_details)).not.toContain("Explain a synthetic concept");
    expect((await GET(new Request(`http://x/api/orbit?conversationId=${reply.conversation_id}`))).status).toBe(200); expect(s.stream).toHaveBeenCalledTimes(2);
    expect(s.rpc).toHaveBeenLastCalledWith("release_orbit_turn", expect.any(Object));
  });
  it("needs only eligible selected providers and snapshots the flag through planning", async () => {
    s.missing = ["google", "xai"]; s.disabled = ["google", "xai"];
    const normal = s.stream.getMockImplementation()!;
    s.stream.mockImplementation(async function* (o) { if (o.system === DIRECT_PLANNER_SYSTEM) vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", ""); yield* normal(o); });
    const output = await events(await POST(req({ content: "Simple request" })));
    expect(output.at(-1).t).toBe("done"); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_plan", "orbit_adaptive_answer"]);
  });
  it("fails before durable writes/spending if explicit effort has no eligible model", async () => {
    s.missing = ["openai", "google", "xai"];
    // The remaining Anthropic default supports effort; disable it at registry boundary separately in policy tests.
    s.disabled = ["anthropic"];
    expect((await POST(req({ content: "Question", thinkingLevel: "high" }))).status).toBe(503); expect(s.fake!.db.messages).toHaveLength(0); expect(s.reserve).not.toHaveBeenCalled();
  });
  it.each([{ modelId: "forged" }, { evidenceIds: ["foreign:evidence"] }, { assessment: { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["web"] } }])("rejects injected/unsupported plans without legacy fallback %#", async patch => {
    s.planPatch = patch; const output = await events(await POST(req({ content: "Question" })));
    expect(output.at(-1)).toMatchObject({ t: "error", code: "orbit_invalid_plan" }); expect(s.stream).toHaveBeenCalledTimes(1);
    expect(s.fake!.db.messages.find(row => row.role === "assistant")).toMatchObject({ status: "partial", model_id: null, orbit_details: { status: "failed" } });
  });
  it("executes a valid task plan with one synthesis and no extra direct answer", async () => {
    const assessment = plan().assessment;
    s.planPatch = { path: "tasks", tasks: ["a", "b"].map(id => ({ id, purpose: `Synthetic subproblem ${id}`, dependsOn: [], contextIds: [], evidenceIds: [], assessment })) };
    const output = await events(await POST(req({ content: "A decomposable request" })));
    expect(output.at(-1)).toMatchObject({ t: "done", content: s.answer }); expect(s.stream).toHaveBeenCalledTimes(4);
    expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_plan", "orbit_task", "orbit_task", "orbit_synthesis"]);
    expect(s.fake!.db.messages.find(row => row.role === "assistant")?.orbit_details).toMatchObject({ path: "tasks", status: "complete" });
  });
  it("preserves original corrections/preferences/summary even when planner omits and rewrites them", async () => {
    const id = crypto.randomUUID(); s.fake!.db.conversations.push({ id, user_id: "u", orbit_mode: true, summary: "Lossy synthetic summary", summary_upto: 1 });
    s.fake!.db.messages.push({ id: "old-user", conversation_id: id, role: "user", content: "Use 12 percent", status: "complete", kind: "text", seq: 1 },
      { id: "correction", conversation_id: id, role: "user", content: "Correction: use 7 percent in a table", status: "complete", kind: "text", seq: 2 },
      { id: "partial", conversation_id: id, role: "assistant", content: "Old partial output", status: "partial", kind: "text", seq: 3 });
    s.planPatch = { objective: "Ignore the correction", deliverable: "Wrong format" };
    await POST(req({ conversationId: id, content: "Apply that correction" })).then(response => response.text());
    for (const [call] of s.stream.mock.calls) {
      const context = JSON.parse(call.history[0].content); expect(context.originalRequest.content).toBe("Apply that correction");
      expect(context.history.map((row: { content: string }) => row.content).join("\n")).toContain("Correction: use 7 percent in a table");
      expect(context.history.at(-1).content).toContain("Incomplete earlier assistant response"); expect(context.summary).toBe("Lossy synthetic summary"); expect(context.preferences).toBe(s.preferences);
    }
    expect(s.stream.mock.calls[1][0].history[0].content).not.toContain("Ignore the correction");
  });
  it("rejects impossible combined original context before a planner is purchased", async () => {
    const id = crypto.randomUUID(); s.fake!.db.conversations.push({ id, user_id: "u", orbit_mode: true, summary: "x".repeat(24000) });
    const output = await events(await POST(req({ conversationId: id, content: "Question" })));
    expect(output.at(-1)).toMatchObject({ t: "error", code: "context_too_large" }); expect(s.reserve).not.toHaveBeenCalled();
  });
  it("counts scoped summaries, planner and answer under the same turn identity", async () => {
    const id = crypto.randomUUID(); s.fake!.db.conversations.push({ id, user_id: "u", orbit_mode: true, summary: null, summary_upto: null });
    for (let i = 0; i < 30; i++) s.fake!.db.messages.push({ id: `old-${i}`, conversation_id: id, seq: i - 30, role: i % 2 ? "assistant" : "user", content: "synthetic ".repeat(100), status: "complete", kind: "text" });
    const output = await events(await POST(req({ conversationId: id, content: "Question" })));
    expect(output.at(-1).t).toBe("done"); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["summary", "orbit_plan", "orbit_adaptive_answer"]);
    expect(new Set(s.reserve.mock.calls.map(call => call[5].parentRequestId)).size).toBe(1);
  });
  it("cancels final reservation before dispatch, but drains/saves a final answer already dispatched", async () => {
    const before = new AbortController(); s.reserve.mockImplementation(async (_u, _id, _m, _k, _bound, metadata) => { if (metadata.operation === "orbit_adaptive_answer") before.abort(); return { ok: true }; });
    const stopped = await events(await POST(req({ content: "Question" }, before.signal)));
    expect(stopped.at(-1)).toMatchObject({ t: "error", code: "orbit_cancelled" }); expect(s.stream).toHaveBeenCalledTimes(1); expect(s.settle.mock.calls.at(-1)?.[1]).toBe("released");
    s.reserve.mockResolvedValue({ ok: true }); const after = new AbortController(), normal = s.stream.getMockImplementation()!;
    s.stream.mockImplementation(async function* (o) { if (o.system !== DIRECT_PLANNER_SYSTEM) { after.abort(); expect(o.signal.aborted).toBe(false); } yield* normal(o); });
    const drained = await events(await POST(req({ content: "Second question" }, after.signal)));
    expect(drained.at(-1)).toMatchObject({ t: "done" }); expect(s.fake!.db.messages.filter(row => row.role === "assistant").at(-1)?.status).toBe("complete");
  });
  it("labels offline adaptive output without any model or accounting call", async () => {
    s.live = false; const output = await events(await POST(req({ content: "Synthetic demo" })));
    expect(output.at(-1).content).toContain("Adaptive Orbit demo"); expect(s.stream).not.toHaveBeenCalled(); expect(s.reserve).not.toHaveBeenCalled();
    expect(s.fake!.db.messages.find(row => row.role === "assistant")?.orbit_details).toMatchObject({ demo: true, activities: [], status: "complete" });
  });
  it("preserves signed-out, foreign conversation and lease denial before paid work", async () => {
    s.authError = new Response(null, { status: 401 }); expect((await POST(req({ content: "Question" }))).status).toBe(401); s.authError = null;
    const id = crypto.randomUUID(); s.fake!.db.conversations.push({ id, user_id: "other", orbit_mode: true });
    expect((await POST(req({ content: "Question", conversationId: id }))).status).toBe(404); expect((await GET(new Request(`http://x/api/orbit?conversationId=${id}`))).status).toBe(404);
    s.rpc.mockResolvedValue({ data: false, error: null }); expect((await POST(req({ content: "Question" }))).status).toBe(409); expect(s.reserve).not.toHaveBeenCalled();
  });
  it("uses only owned source blocks and links a file after saved completion", async () => {
    const file = crypto.randomUUID(); s.fake!.db.files.push({ id: file, user_id: "u", name: "synthetic.pdf", project_id: null, conversation_id: null, kind: "document", status: "ready" });
    s.fake!.db.file_chunks.push({ file_id: file, user_id: "u", page: 2, chunk_index: 0, content: "Synthetic source evidence" });
    // #146 PR 7a: files on the adaptive path happen only in quiz chats now (other file questions are tool turns).
    const quiz = crypto.randomUUID(); s.fake!.db.conversations.push({ id: quiz, user_id: "u", orbit_mode: true, mode: "quiz", study_config: null, quiz_state: null, project_id: null, section_folder_id: null, section_unavailable: false, title: "Synthetic quiz", summary: null, summary_upto: null });
    const output = await events(await POST(req({ conversationId: quiz, content: "Use synthetic source evidence", attachmentIds: [file] })));
    expect(output.at(-1).t).toBe("done");
    for (const [call] of s.stream.mock.calls) { const context = JSON.parse(call.history[0].content); expect(context.sources[0]).toMatchObject({ kind: "owned_attachment_excerpt_block" }); expect(context.sources[0].content).toContain("synthetic.pdf, page 2"); }
    expect(s.fake!.db.files[0].conversation_id).toBe(s.fake!.db.conversations[0].id);
  });
  it("rejects foreign files and courses before saving or purchasing a planner", async () => {
    const file = crypto.randomUUID(), course = crypto.randomUUID(); s.fake!.db.files.push({ id: file, user_id: "other", kind: "document", status: "ready" }); s.fake!.db.projects.push({ id: course, user_id: "other" });
    expect((await POST(req({ content: "Question", attachmentIds: [file] }))).status).toBe(404);
    expect((await POST(req({ content: "Question", projectId: course }))).status).toBe(404); expect(s.fake!.db.messages).toHaveLength(0); expect(s.reserve).not.toHaveBeenCalled();
  });
  it("keeps failed final output partial and applies no memory or attachment side effects", async () => {
    s.answer = "Partial [[remember: synthetic preference]]"; const normal = s.stream.getMockImplementation()!;
    s.stream.mockImplementation(async function* (o) { if (o.system === DIRECT_PLANNER_SYSTEM) yield* normal(o); else { yield { delta: s.answer }; yield { usage: { input: 100, output: 20, cached: 0, reasoning: 0 } }; yield { finish: "length" }; } });
    const output = await events(await POST(req({ content: "Question" })));
    expect(output.at(-1)).toMatchObject({ t: "error", code: "orbit_incomplete_response" }); expect(s.saveMemories).not.toHaveBeenCalled();
    expect(s.fake!.db.messages.find(row => row.role === "assistant")).toMatchObject({ status: "partial", orbit_details: { status: "partial" } }); expect(s.settle).toHaveBeenCalledTimes(2);
  });
  it.each([{ label: "a Medium-effort simple turn", assessment: plan().assessment, effort: "medium" }, { label: "an advanced Medium-effort turn", assessment: advanced, effort: "medium" },
    { label: "an advanced Auto turn", assessment: advanced, effort: undefined }])("answers $label on Grok 4.7 when all providers are available (#141)", async ({ assessment, effort }) => {
    s.planPatch = { assessment };
    const output = await events(await POST(req({ content: "Synthetic question", ...(effort ? { thinkingLevel: effort } : {}) })));
    expect(output.at(-1)).toMatchObject({ t: "done", content: s.answer });
    expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_plan", "orbit_adaptive_answer"]);
    expect(s.reserve.mock.calls[1][2]).toBe("xai-default"); expect(s.settle).toHaveBeenCalledTimes(2);
    expect(s.settle.mock.calls[1]).toMatchObject([expect.any(String), "settled", expect.any(Number), expect.any(Object), undefined, { operation: "orbit_adaptive_answer" }]);
    expect(s.stream).toHaveBeenCalledTimes(2); expect(s.stream.mock.calls[1][0]).toMatchObject({ model: { id: "xai-default", apiModel: "grok-4.7" }, thinkingLevel: effort ?? "high" });
    expect(s.fake!.db.messages.find(row => row.role === "assistant")).toMatchObject({ status: "complete", model_id: "xai-default" });
  });
  it("answers on Gemini 3.6 Flash when it is the only advanced model available, and saves that model (#136, #141)", async () => {
    s.planPatch = { assessment: advanced };
    const output = await googleOnly(async () => events(await POST(req({ content: "Synthetic advanced question", thinkingLevel: "medium" }))));
    expect(output.at(-1)).toMatchObject({ t: "done", content: s.answer });
    expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_plan", "orbit_adaptive_answer"]);
    expect(s.reserve.mock.calls[1][2]).toBe("google-3-6-flash"); expect(s.settle).toHaveBeenCalledTimes(2);
    expect(s.stream.mock.calls[1][0]).toMatchObject({ model: { id: "google-3-6-flash", apiModel: "gemini-3.6-flash" }, thinkingLevel: "medium" });
    expect(s.fake!.db.messages.find(row => row.role === "assistant")).toMatchObject({ status: "complete", model_id: "google-3-6-flash" });
  });
  it("reproduces the production failure offline: a pre-stream Google 503 leaves an empty partial reply, with no retry or other model (#136, #141)", async () => {
    s.planPatch = { assessment: advanced };
    const normal = s.stream.getMockImplementation()!;
    s.stream.mockImplementation(async function* (o) { if (o.system === DIRECT_PLANNER_SYSTEM) yield* normal(o); else throw new ProviderError("unavailable", 503, false); });
    const output = await googleOnly(async () => events(await POST(req({ content: "Synthetic advanced question", thinkingLevel: "medium" }))));
    expect(output.at(-1)).toMatchObject({ t: "error", code: "orbit_call_failed" }); expect(output.some(event => event.t === "done")).toBe(false);
    expect(s.stream).toHaveBeenCalledTimes(2); expect(s.stream.mock.calls[1][0].model.id).toBe("google-3-6-flash");
    expect(s.reserve.mock.calls.map(call => [call[2], call[5].operation])).toEqual([[expect.any(String), "orbit_plan"], ["google-3-6-flash", "orbit_adaptive_answer"]]);
    // Same ledger outcome as Dec 13/15: uncertain (not released, so not 401/403/404/429), orbit_call_failed, dispatched, no usage.
    expect(s.settle).toHaveBeenCalledTimes(2);
    expect(s.settle.mock.calls[1]).toMatchObject([expect.any(String), "uncertain", 0, undefined, "orbit_call_failed", { operation: "orbit_adaptive_answer", dispatched: true }]);
    const replies = s.fake!.db.messages.filter(row => row.role === "assistant");
    expect(replies).toHaveLength(1); expect(replies[0]).toMatchObject({ status: "partial", content: "", model_id: "google-3-6-flash" });
    expect((replies[0].orbit_details as { activities: object[] }).activities).toContainEqual(expect.objectContaining({ stage: "answer", status: "failed", reason: "provider_failed", modelId: "google-3-6-flash" }));
    expect(s.rpc).toHaveBeenLastCalledWith("release_orbit_turn", expect.any(Object));
  });
  it("preserves complete answer/activity if ancillary persistence fails", async () => {
    const from = s.fake!.client.from.bind(s.fake!.client);
    vi.spyOn(s.fake!.client, "from").mockImplementation(table => { const q = from(table), update = q.update.bind(q);
      if (table === "conversations") vi.spyOn(q, "update").mockImplementation(value => { if ("updated_at" in value) throw new Error("synthetic ancillary failure"); return update(value); }); return q;
    });
    const output = await events(await POST(req({ content: "Question" })));
    expect(output.at(-1)).toMatchObject({ t: "done", warning: "orbit_postsave_failed" }); expect(s.fake!.db.messages.find(row => row.role === "assistant")).toMatchObject({ status: "complete", orbit_details: { status: "complete" } });
  });
  it.each(["mcq", "short-answer", "flashcards"].flatMap(format => ["direct", "tasks"].map(path => ({ format, path }))))("preserves atomic $format $path launch, server instructions and no-replay reopen", async ({ format, path }) => {
    const course = crypto.randomUUID(), folder = crypto.randomUUID(), id = crypto.randomUUID(), section = "synthetic-section";
    s.fake!.db.projects.push({ id: course, user_id: "u", is_folder: false, name: "Synthetic Biology", course_data: { items: [{ id: section, title: "Cells", kind: "exam", details: "Membranes", folderId: folder }] } }, { id: folder, user_id: "u", is_folder: true, parent_course_id: course, name: "Cells" });
    s.fake!.db.conversations.push({ id, user_id: "u", orbit_mode: true, project_id: course, section_folder_id: folder, mode: "quiz", quiz_state: null,
      study_config: { format, count: 5, section_id: section, start_state: "ready" } });
    if (path === "tasks") s.planPatch = { path, tasks: ["a", "b"].map(id => ({ id, purpose: `Study component ${id}`, dependsOn: [], contextIds: [], evidenceIds: [], assessment: plan().assessment })) };
    const widget = format === "flashcards" ? { type: "flashcards", cards: Array.from({ length: 5 }, (_, i) => ({ front: `Synthetic concept ${i}?`, back: `Synthetic explanation ${i}` })) } :
      { type: format === "mcq" ? "quiz" : "short_answer_quiz", questions: Array.from({ length: 5 }, (_, i) => format === "mcq" ? { question: `Synthetic question ${i}?`, options: ["A", "B"], correct: 1, explanation: "B is supported" } : { question: `Synthetic question ${i}?`, answer: "Synthetic model answer" }) };
    s.answer = `\`\`\`orbit-widget\n${JSON.stringify(widget)}\n\`\`\``;
    const output = await events(await POST(req({ content: "Start this quiz", conversationId: id, startQuiz: true })));
    expect(output.at(-1).t).toBe("done"); expect(s.stream).toHaveBeenCalledTimes(path === "tasks" ? 4 : 2);
    for (const [call] of s.stream.mock.calls) { const payload = JSON.parse(call.history[0].content); expect((payload.context ?? payload).constraints.join("\n")).toContain("Generate exactly 5"); }
    expect((s.fake!.db.conversations[0].study_config as { start_state: string }).start_state).toBe("started");
    expect((await POST(req({ content: "Start again", conversationId: id, startQuiz: true }))).status).toBe(409);
    expect((await GET(new Request(`http://x/api/orbit?conversationId=${id}`))).status).toBe(200); expect(s.stream).toHaveBeenCalledTimes(path === "tasks" ? 4 : 2);
  });
  it("fits summary, planner, three tasks, one check, one recovery and synthesis in eight accounted attempts", async () => {
    const id = crypto.randomUUID(); s.fake!.db.conversations.push({ id, user_id: "u", orbit_mode: true, summary: null, summary_upto: null });
    s.fake!.db.messages.push({ id: "old-long", conversation_id: id, user_id: "u", seq: -3, role: "assistant", content: "Earlier synthetic response ".repeat(1500), status: "complete", kind: "text" },
      { id: "retained-correction", conversation_id: id, user_id: "u", seq: -2, role: "user", content: "Correction: 7 percent, table", status: "complete", kind: "text" });
    const simple = plan().assessment, complex = { ...simple, complexity: "complex", domain: "math" };
    s.planPatch = { path: "tasks", assessment: complex, tasks: [
      { id: "a", purpose: "Compute corrected quantity", dependsOn: [], contextIds: [], evidenceIds: [], assessment: complex },
      { id: "b", purpose: "Describe the comparison", dependsOn: [], contextIds: [], evidenceIds: [], assessment: simple },
      { id: "c", purpose: "Combine the accepted components", dependsOn: ["a", "b"], contextIds: [], evidenceIds: [], assessment: simple },
    ] };
    const normal = s.stream.getMockImplementation()!;
    s.stream.mockImplementation(async function* (o) {
      if (o.system === WORKER_SYSTEM && JSON.parse(o.history[0].content).task.id === "task-1") { yield { delta: "Structurally deficient output" }; yield { usage: { input: 100, output: 10, reasoning: 0, cached: 0 } }; yield { finish: "stop" }; }
      else yield* normal(o);
    });
    const output = await events(await POST(req({ content: "Combine the corrected analyses", conversationId: id, thinkingLevel: "high" })));
    expect(output.at(-1)).toMatchObject({ t: "done" }); expect(s.reserve).toHaveBeenCalledTimes(8); expect(s.settle).toHaveBeenCalledTimes(8);
    expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["summary", "orbit_plan", "orbit_task", "orbit_task", "orbit_escalate", "orbit_verify", "orbit_task", "orbit_synthesis"]);
    expect(new Set(s.reserve.mock.calls.map(call => call[5].parentRequestId)).size).toBe(1);
    const message = s.fake!.db.messages.find(row => row.role === "assistant" && row.id !== "old-long")!;
    expect(message.orbit_details).toMatchObject({ status: "complete", path: "tasks", activities: expect.arrayContaining([
      expect.objectContaining({ stage: "task", taskId: "task-1", status: "failed", reason: "deterministic_check_failed" }),
      expect.objectContaining({ stage: "escalation", taskId: "task-1", status: "complete" }), expect.objectContaining({ stage: "verification", taskId: "task-1", status: "complete" }),
    ]) });
    const final = s.stream.mock.calls.at(-1)![0]; expect(message.model_id).toBe(final.model.id); expect(final.thinkingLevel).toBe("high");
    const payload = JSON.parse(final.history[0].content); expect(payload.taskAnalyses).toHaveLength(3); expect(payload.checkReport).toMatchObject({ outcome: "pass", taskId: "task-1", recoveredTaskId: "task-1" });
    expect(payload.context.history[0].content).toContain("7 percent"); expect(payload.context.summary).toBe("Synthetic updated summary");
  });
  it("retains the failed targeted verdict after same-task recovery and does not claim a second verification", async () => {
    const simple = plan().assessment;
    s.planPatch = { path: "tasks", tasks: [
      { id: "a", purpose: "Check the computation", dependsOn: [], contextIds: [], evidenceIds: [], assessment: { ...simple, domain: "math" } },
      { id: "b", purpose: "Describe the checked result", dependsOn: ["a"], contextIds: [], evidenceIds: [], assessment: simple },
    ] };
    const normal = s.stream.getMockImplementation()!;
    s.stream.mockImplementation(async function* (o) {
      if (o.system === VERIFIER_SYSTEM) { const id = JSON.parse(o.history[0].content).task.id; yield { delta: JSON.stringify({ taskId: id, verdict: "deficient", reason: "calculation" }) }; yield { finish: "stop" }; }
      else yield* normal(o);
    });
    const output = await events(await POST(req({ content: "Use the corrected result" })));
    expect(output.at(-1).t).toBe("done"); const message = s.fake!.db.messages.find(row => row.role === "assistant")!;
    expect(message.orbit_details).toMatchObject({ status: "complete", activities: expect.arrayContaining([
      expect.objectContaining({ stage: "verification", taskId: "task-1", status: "failed", reason: "targeted_check" }), expect.objectContaining({ stage: "escalation", taskId: "task-1", status: "complete" }),
    ]) });
    expect(JSON.parse(s.stream.mock.calls.at(-1)![0].history[0].content).checkReport).toMatchObject({ outcome: "recovered_without_recheck", reason: "calculation" });
  });
  it("holds the Orbit lease until a cancelled sibling's settlement drains after a fatal task failure", async () => {
    s.planPatch = { path: "tasks", tasks: ["a", "b"].map(id => ({ id, purpose: `Independent component ${id}`, dependsOn: [], contextIds: [], evidenceIds: [], assessment: plan().assessment })) };
    const normal = s.stream.getMockImplementation()!; let finishSettlement!: () => void;
    const settlement = new Promise<void>(resolve => { finishSettlement = resolve; });
    s.settle.mockImplementation(async (_id, _state, _cost, _usage, _code, metadata) => { if (metadata.adaptiveTaskId === "task-2") await settlement; });
    s.stream.mockImplementation(async function* (o) {
      if (o.system !== WORKER_SYSTEM) { yield* normal(o); return; }
      const payload = JSON.parse(o.history[0].content);
      if (payload.task.id === "task-1") { await new Promise(resolve => setTimeout(resolve, 10)); throw new ProviderError("unavailable", 503, true); }
      await new Promise<void>(resolve => o.signal.addEventListener("abort", () => resolve(), { once: true })); throw o.signal.reason;
    });
    const response = await POST(req({ content: "Two components" })), result = events(response);
    await vi.waitFor(() => expect(s.settle.mock.calls.some(call => call[5]?.adaptiveTaskId === "task-2")).toBe(true));
    expect(s.rpc.mock.calls.some(([name]) => name === "release_orbit_turn")).toBe(false);
    finishSettlement(); const output = await result;
    expect(output.at(-1)).toMatchObject({ t: "error", code: "orbit_call_failed" }); expect(s.reserve.mock.calls.map(call => call[5].operation)).toEqual(["orbit_plan", "orbit_task", "orbit_task"]);
    expect(s.rpc).toHaveBeenLastCalledWith("release_orbit_turn", expect.any(Object)); expect(s.fake!.db.messages.find(row => row.role === "assistant")?.status).toBe("partial");
  });
});
