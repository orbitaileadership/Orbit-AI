// #146 PR 7a: Orbit file and image questions go to one AI through the shared chat engine. Mocked auth, database,
// storage, ledger, lease and providers (same harness as tools-route.test.ts): no live model call, no money.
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
  beforeYield: null as ((index: number) => void) | null, deadlineMs: 240_000, waitlisted: false, memoryOn: false,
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
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: s.memoryOn ? { memory_enabled: true } : null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [], parseRemember: (text: string) => ({ clean: text.replace(/\[\[remember:[^\]]*\]\]/g, ""), saved: /\[\[remember:/.test(text) ? ["Synthetic fact"] : [] }), saveMemories: vi.fn(async () => []) }));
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
import { getModel } from "@/config/models";
import { ORBIT } from "@/config/orbit";
import { reservationMicros } from "@/lib/chat/context";
import { IMAGE_TOKENS, PAGE_TOKENS } from "@/lib/chat/material";
import { TOOL_TURN_LIMIT_MICROS } from "@/lib/orbit/tool-budget";
import { CONTINUE_TEXT } from "@/components/orbit-chat";
import { PDFDocument } from "pdf-lib";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
const get = (q: string) => GET(new Request(`http://x/api/orbit?${q}`));
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const reserves = () => vi.mocked(budget.reserve).mock.calls;
const reply = () => s.fake!.db.messages.filter(m => m.role === "assistant").at(-1)!;
const chatRows = () => (s.fake!.db.ledger ?? []).filter(r => r.operation === "chat");
const bytes = (text: string) => new TextEncoder().encode(text);
async function pdf(pages: number) { const d = await PDFDocument.create(); for (let i = 0; i < pages; i++) d.addPage([200, 200]); return d.save(); }

/** A synthetic upload owned by `user` (default the signed-in student), unused unless conversation_id is set. */
function file(o: Record<string, unknown> = {}) {
  const id = crypto.randomUUID();
  const row = { id, user_id: "u1", name: "lecture.txt", kind: "document", status: "ready", mime: "text/plain", char_count: 200, page_count: 1, size_bytes: 200,
    project_id: null, conversation_id: null, storage_path: `u1/${id}/file`, visual_pages: null, image_count: 0, ...o };
  s.fake!.db.files.push(row);
  return row;
}
const textDoc = (o: Record<string, unknown> = {}) => {
  const f = file({ name: "synthetic-lecture.txt", ...o });
  s.fake!.db.file_chunks.push({ file_id: f.id, user_id: f.user_id, page: 2, chunk_index: 0, content: "Synthetic osmosis passage: water moves across a membrane." });
  return f;
};
const image = (o: Record<string, unknown> = {}) => { const f = file({ name: "graph.png", kind: "image", mime: "image/png", ...o }); s.fake!.storage[f.storage_path as string] = { bytes: bytes("synthetic-png"), type: "image/png" }; return f; };
async function scan(pages = 2, o: Record<string, unknown> = {}) {
  const f = file({ name: "scan.pdf", mime: "application/pdf", status: "needs_ocr", char_count: 0, page_count: pages, visual_pages: Array.from({ length: pages }, (_, i) => i + 1), ...o });
  s.fake!.storage[f.storage_path as string] = { bytes: await pdf(pages), type: "application/pdf" };
  return f;
}
const quiz = () => { const id = crypto.randomUUID(); s.fake!.db.conversations.push({ id, user_id: "u1", orbit_mode: true, mode: "quiz", study_config: null, quiz_state: null, project_id: null, section_folder_id: null, section_unavailable: false, course_only: false, title: "Synthetic quiz", summary: null, summary_upto: null, provider: "openai" }); return id; };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off"); vi.stubEnv("TAVILY_API_KEY", "");
  s.fake = fakeSupabase({ ledger: [] }); s.authError = null; s.live = true; s.gate = "ok"; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.spent = 0;
  s.beforeYield = null; s.deadlineMs = 240_000; s.waitlisted = false; s.memoryOn = false;
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no network in tests"); }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("A. files and images on one AI", () => {
  it.each(["off", "on"])("a text document question is answered by one AI through the engine (adaptive %s)", async adaptive => {
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", adaptive);
    const f = textDoc();
    const ev = await events(await POST(post({ content: "Explain osmosis from my file", attachmentIds: [f.id] })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, modelId: "xai-default" });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.args).toHaveLength(1);
    expect(s.args[0].provider).toBe("xai");
    expect(s.args[0].system).toContain("Synthetic osmosis passage");
    expect(reserves().some(c => ["orbit_plan", "orbit_vote", "orbit_specialist"].includes(String(c[5]?.operation)))).toBe(false);
    expect(reply()).toMatchObject({ model_id: "xai-default", orbit_details: { version: "orbit-tools-v1", modelId: "xai-default", status: "complete" } });
    expect(f.conversation_id).toBe(ev[0].conversationId);
  });

  it("an image goes to Grok as an image, and the reservation counts it", async () => {
    const f = image();
    await events(await POST(post({ content: "What does this graph show?", attachmentIds: [f.id] })));
    expect(s.args[0].provider).toBe("xai");
    const sent = s.args[0].history as unknown as { images?: { mime: string }[] }[];
    expect(sent.flatMap(t => t.images ?? [])).toHaveLength(1);
    const chat = reserves().find(c => c[5]?.operation === "chat")!;
    expect(chat[4]).toBeGreaterThanOrEqual(reservationMicros(getModel("xai-default")!, IMAGE_TOKENS, 0));
    expect((chat[5] as { inputEstimate: number }).inputEstimate).toBeGreaterThanOrEqual(IMAGE_TOKENS);
  });

  // Second-model review (round 3): only the newest MAX_IMAGES images are sent; the rest are never silently dropped.
  it("6 images across 2 messages: the 2 oldest aren't sent, the AI is told which, and the reply saves files_partial", async () => {
    const first = [1, 2, 3].map(n => image({ name: `synthetic-${n}.png` }));
    const ev = await events(await POST(post({ content: "What do these show?", attachmentIds: first.map(f => f.id) })));
    expect(s.args[0].system).not.toContain("not sent, so you can't see");
    expect((reply().orbit_details as { notices: string[] }).notices ?? []).not.toContain("files_partial");
    const second = [4, 5, 6].map(n => image({ name: `synthetic-${n}.png` }));
    s.args = [];
    await events(await POST(post({ content: "And these?", conversationId: ev[0].conversationId, attachmentIds: second.map(f => f.id) })));
    const sent = s.args[0].history as unknown as { images?: unknown[] }[];
    expect(sent.flatMap(t => t.images ?? [])).toHaveLength(4);
    expect(s.args[0].system).toContain("These 2 images were not sent, so you can't see them: synthetic-1.png, synthetic-2.png.");
    expect(s.args[0].system).not.toMatch(/synthetic-[3-6]\.png/);
    expect((reply().orbit_details as { notices: string[] }).notices).toContain("files_partial");
  });

  it("a scanned PDF goes to Claude Sonnet 5.5 with its pages as a PDF, counted as page tokens", async () => {
    const f = await scan(2);
    const ev = await events(await POST(post({ content: "What is on page 2?", attachmentIds: [f.id] })));
    expect(ev[0]).toMatchObject({ modelId: "anthropic-default" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    const docs = (s.args[0].history as unknown as { documents?: { mime: string }[] }[]).flatMap(t => t.documents ?? []);
    expect(docs).toHaveLength(1);
    expect(docs[0].mime).toBe("application/pdf");
    const chat = reserves().find(c => c[5]?.operation === "chat")!;
    expect((chat[5] as { inputEstimate: number }).inputEstimate).toBeGreaterThanOrEqual(2 * PAGE_TOKENS);
  });

  it("a scan plus an image goes to Claude; with Claude unavailable, GPT-6.1 Sol", async () => {
    const a = await scan(1), b = image();
    await events(await POST(post({ content: "Compare these", attachmentIds: [a.id, b.id] })));
    expect(s.args[0].provider).toBe("anthropic");
    s.keys.anthropic = false; s.args = [];
    const c = await scan(1);
    await events(await POST(post({ content: "Read this", attachmentIds: [c.id] })));
    expect(s.args.map(x => x.provider)).toEqual(["openai"]);
  });

  it("no AI that can read scanned pages: 503 orbit_files_unavailable, nothing saved, sent or charged; Grok never chosen", async () => {
    s.keys = { xai: true, anthropic: false, openai: false, google: true };
    const f = await scan(2);
    const res = await POST(post({ content: "Read this scan", attachmentIds: [f.id] }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "orbit_files_unavailable", tool: true });
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
    expect(s.fake!.db.messages).toHaveLength(0); expect(s.fake!.db.conversations).toHaveLength(0);
    expect(f.conversation_id).toBeNull();
    expect(s.rpc).not.toHaveBeenCalledWith("claim_orbit_turn", expect.anything());
  });

  it("the student's thinking level is honoured, or the AI that can't do it is skipped", async () => {
    const f = textDoc();
    await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id], thinkingLevel: "high" })));
    expect(s.args[0].thinkingLevel).toBe("high");
    expect(s.args[0].maxOutput).toBeLessThanOrEqual(ORBIT.answerOutput);
  });

  it("a follow-up with no new file in a chat with files stays a tool turn and still reads the file", async () => {
    const f = textDoc();
    const first = await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    s.args = []; vi.mocked(budget.reserve).mockClear();
    const ev = await events(await POST(post({ conversationId: first[0].conversationId, content: "And what about osmosis in plants?" })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(s.args).toHaveLength(1);
    expect(s.args[0].system).toContain("Synthetic osmosis passage");
    expect(reserves().some(c => String(c[5]?.operation).startsWith("orbit_"))).toBe(false);
  });

  it("a follow-up in a chat with a scanned PDF sends its pages again to the same order (Claude)", async () => {
    const f = await scan(2);
    const first = await events(await POST(post({ content: "Read this", attachmentIds: [f.id] })));
    s.args = [];
    await events(await POST(post({ conversationId: first[0].conversationId, content: "Which page has the diagram?" })));
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect((s.args[0].history as unknown as { documents?: unknown[] }[]).flatMap(t => t.documents ?? [])).toHaveLength(1);
  });

  it("an image follow-up re-sends the chat's image to the same order (Grok)", async () => {
    const f = image();
    const first = await events(await POST(post({ content: "What is this?", attachmentIds: [f.id] })));
    s.args = [];
    await events(await POST(post({ conversationId: first[0].conversationId, content: "And the axis labels?" })));
    expect(s.args[0].provider).toBe("xai");
    expect((s.args[0].history as unknown as { images?: unknown[] }[]).flatMap(t => t.images ?? [])).toHaveLength(1);
  });

  it("a text-only question in a chat with no files stays on the plain path", async () => {
    const res = await POST(post({ content: "Explain the chain rule" }));
    expect(await res.text()).not.toContain('"orbit":true');
  });

  it("files with no text send; the chat is titled with the first file's name and the AI is told what to do", async () => {
    const f = image({ name: "screenshot.png" });
    const ev = await events(await POST(post({ content: "", attachmentIds: [f.id] })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    expect(s.fake!.db.conversations[0].title).toBe("screenshot.png");
    expect(s.args[0].system).toContain("sent the attached files with no question");
    expect(s.fake!.db.messages.find(m => m.role === "user")).toMatchObject({ content: "", attachment_ids: [f.id] });
  });

  it("no text and no files is still refused", async () => {
    expect((await POST(post({ content: "" }))).status).toBe(400);
    expect((await POST(post({ content: "   ", attachmentIds: [] }))).status).toBe(400);
    expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("refuses 4 files (400) and a too-long message (413), with no call", async () => {
    const ids = [textDoc().id, textDoc().id, textDoc().id, textDoc().id];
    expect((await POST(post({ content: "Compare", attachmentIds: ids }))).status).toBe(400);
    expect((await POST(post({ content: "a".repeat(ORBIT.messageChars + 30), attachmentIds: ids.slice(0, 1) }))).status).toBe(413);
    expect(s.args).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled();
  });
});

describe("A8. ownership and unusable files are refused before any write or charge", () => {
  const noWrites = () => {
    expect(s.fake!.db.conversations).toHaveLength(0); expect(s.fake!.db.messages).toHaveLength(0);
    expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
    expect(s.rpc).not.toHaveBeenCalledWith("claim_orbit_turn", expect.anything());
  };
  it.each([
    ["another student's file", () => textDoc({ user_id: "u2" })],
    ["a file already in another chat", () => textDoc({ conversation_id: crypto.randomUUID() })],
    ["a course file", () => textDoc({ project_id: crypto.randomUUID() })],
    ["a failed file", () => textDoc({ status: "failed" })],
    ["a file still processing", () => textDoc({ status: "processing" })],
    ["a missing file", () => ({ id: crypto.randomUUID() })],
  ])("%s → 404 attachment_unavailable", async (_, make) => {
    const f = make();
    const res = await POST(post({ content: "Explain this", attachmentIds: [f.id] }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "attachment_unavailable", tool: true });
    noWrites();
  });

  it("one bad file among good ones refuses the whole message and links none", async () => {
    const good = textDoc(), bad = textDoc({ user_id: "u2" });
    expect((await POST(post({ content: "Explain", attachmentIds: [good.id, bad.id] }))).status).toBe(404);
    expect(good.conversation_id).toBeNull();
    noWrites();
  });

  it("a non-UUID file ID is a 400", async () => {
    expect((await POST(post({ content: "Explain", attachmentIds: ["not-a-uuid"] }))).status).toBe(400);
    noWrites();
  });

  it("another student's chat with files is 404, and GET gives them no file data", async () => {
    const f = textDoc();
    const first = await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    vi.mocked(budget.reserve).mockClear(); s.args = []; s.user = "u2";
    expect((await POST(post({ conversationId: first[0].conversationId, content: "What's in it?" }))).status).toBe(404);
    expect((await get(`conversationId=${first[0].conversationId}`)).status).toBe(404);
    expect((await get(`tools=files&conversationId=${first[0].conversationId}`)).status).toBe(404);
    expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
  });

  it("a file already in this chat can be sent again in it (a failed send resent)", async () => {
    const f = textDoc();
    const first = await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    const ev = await events(await POST(post({ conversationId: first[0].conversationId, content: "Again please", attachmentIds: [f.id] })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
  });

  it("the engine refuses a file that was used elsewhere after the route checked it (never dropped silently)", async () => {
    const f = textDoc();
    const from = s.fake!.client.from.bind(s.fake!.client);
    let checks = 0;
    // The route's check sees the file free; by the time the engine links it, another chat has it.
    vi.spyOn(s.fake!.client, "from").mockImplementation((t: string) => { if (t === "files" && ++checks === 2) (f as Record<string, unknown>).conversation_id = "elsewhere"; return from(t); });
    const res = await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] }));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("attachment_unavailable");
    expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
  });
});

describe("A12. quiz chats keep their path; images there are refused clearly", () => {
  it.each([["an image", () => image()], ["a scanned PDF", () => scan(1)]])("%s in a quiz chat → 400 orbit_quiz_files, nothing sent", async (_, make) => {
    const conversationId = quiz(), f = await make();
    const res = await POST(post({ conversationId, content: "Quiz me on this", attachmentIds: [f.id] }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "orbit_quiz_files" });
    expect(s.fake!.db.messages).toHaveLength(0); expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
  });
});

describe("A7/A10. cost: reserve → call → reconcile, and fewer pages when too big", () => {
  it("one reservation and one settle per answer, named with the reply (parentRequestId)", async () => {
    const f = image();
    await events(await POST(post({ content: "Describe this", attachmentIds: [f.id] })));
    expect(chatRows()).toHaveLength(1);
    expect(chatRows()[0]).toMatchObject({ state: "settled" });
    for (const c of reserves()) expect(c[5]).toMatchObject({ parentRequestId: reply().id });
    expect(vi.mocked(budget.settle)).toHaveBeenCalledTimes(1);
  });

  it("a 429 before the answer starts releases the reservation; no second AI is called", async () => {
    const f = await scan(1);
    s.rounds = [[{ fail: ["rate_limited", 429, false] }]];
    const ev = await events(await POST(post({ content: "Read this", attachmentIds: [f.id] })));
    expect(ev.at(-1)).toMatchObject({ t: "error" });
    expect(s.args.map(a => a.provider)).toEqual(["anthropic"]);
    expect(chatRows()[0]).toMatchObject({ state: "released" });
  });

  it("an error mid-answer is uncertain and never complete; one provider call only", async () => {
    const f = textDoc();
    s.rounds = [[{ delta: "Part" }, { fail: ["unknown", 500, true] }]];
    const ev = await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    expect(ev.at(-1)).toMatchObject({ t: "error" });
    expect(s.args).toHaveLength(1);
    expect(chatRows()[0]).toMatchObject({ state: "uncertain" });
    expect(reply().status).not.toBe("complete");
  });

  it("too big for the question's $0.15: reads fewer scanned pages, names them, and reserves within the limit", async () => {
    const claude = getModel("anthropic-default")!;
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(claude, 10_000, ORBIT.answerOutput);
    const f = await scan(8);
    const ev = await events(await POST(post({ content: "Summarise this scan", attachmentIds: [f.id] })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const read = (reply().orbit_details as { pagesRead?: { file: string; read: number[]; skipped: number[] }[] }).pagesRead!;
    expect(read).toHaveLength(1);
    expect(read[0].file).toBe("scan.pdf");
    expect(read[0].read.length).toBeGreaterThan(0);
    expect(read[0].read.length).toBeLessThan(8);
    expect([...read[0].read, ...read[0].skipped].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(read[0].read).toEqual(Array.from({ length: read[0].read.length }, (_, i) => i + 1)); // from the start
    expect(ev.at(-1).details.pagesRead).toEqual(read); // streamed as saved
    expect(s.args[0].system).toMatch(/Orbit read pages 1.* of scan\.pdf as images, not pages/);
    const chat = reserves().find(c => c[5]?.operation === "chat")!;
    expect(s.spent + chat[4]).toBeLessThanOrEqual(TOOL_TURN_LIMIT_MICROS);
  });

  it("if not even one scanned page fits, it's refused (402) before any charge or call", async () => {
    const claude = getModel("anthropic-default")!;
    s.spent = TOOL_TURN_LIMIT_MICROS - reservationMicros(claude, 1_500, ORBIT.answerOutput);
    const f = await scan(4);
    const res = await POST(post({ content: "Summarise this scan", attachmentIds: [f.id] }));
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: "orbit_turn_budget", tool: true });
    expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("more than 8 scanned pages: the first 8 are read and the rest are named, with no budget pressure", async () => {
    const f = await scan(10);
    await events(await POST(post({ content: "Read this", attachmentIds: [f.id] })));
    expect((reply().orbit_details as { pagesRead?: unknown }).pagesRead).toEqual([{ file: "scan.pdf", read: [1, 2, 3, 4, 5, 6, 7, 8], skipped: [9, 10] }]);
  });

  it("a passage that didn't fit is saved as a partial-read notice", async () => {
    const f = file({ name: "big.txt", char_count: 500_000 });
    for (let i = 0; i < 40; i++) s.fake!.db.file_chunks.push({ file_id: f.id, user_id: "u1", page: i + 1, chunk_index: i, content: `Synthetic osmosis chunk ${i} ` + "word ".repeat(1_200) });
    await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    expect((reply().orbit_details as { notices: string[] }).notices).toContain("files_partial");
  });
});

describe("C/D. citations, Continue, memory and logs", () => {
  it("[S#] that were sent are kept and saved; invented ones are stripped; GET returns them to the owner only", async () => {
    const f = textDoc();
    s.rounds = [[{ delta: "Water moves [S1]. Also [S9]." }, { finish: "stop" }, { usage }]];
    const ev = await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    expect(ev.at(-1).content).toContain("[S1]");
    expect(ev.at(-1).content).not.toContain("[S9]");
    expect(reply().content).not.toContain("[S9]");
    expect((reply().sources as { n: number; fileName: string }[])).toEqual([expect.objectContaining({ n: 1, fileName: "synthetic-lecture.txt" })]);
    const mine = await (await get(`conversationId=${ev[0].conversationId}`)).json();
    expect(mine.messages.find((m: { role: string }) => m.role === "assistant").sources[0]).toMatchObject({ n: 1 });
    s.user = "u2";
    expect((await get(`conversationId=${ev[0].conversationId}`)).status).toBe(404);
  });

  it("a scanned page is cited by its page number", async () => {
    const f = await scan(2);
    s.rounds = [[{ delta: "Page two says so [S2]." }, { finish: "stop" }, { usage }]];
    await events(await POST(post({ content: "What is on page 2?", attachmentIds: [f.id] })));
    expect(reply().sources).toEqual([expect.objectContaining({ n: 2, page: 2, excerpt: "(page read as an image)" })]);
  });

  it("a cut-off file answer is partial, and Continue stays on the same AI and still sees the files", async () => {
    const f = await scan(1);
    s.rounds = [[{ delta: "Half" }, { finish: "length" }, { usage }]];
    const first = await events(await POST(post({ content: "Read this", attachmentIds: [f.id] })));
    expect(reply().orbit_details).toMatchObject({ status: "partial", finishReason: "length", modelId: "anthropic-default" });
    s.args = [];
    const ev = await events(await POST(post({ conversationId: first[0].conversationId, content: CONTINUE_TEXT, continueReply: true })));
    expect(ev[0]).toMatchObject({ modelId: "anthropic-default" });
    expect((s.args[0].history as unknown as { documents?: unknown[] }[]).flatMap(t => t.documents ?? [])).toHaveLength(1);
    expect(String(s.args[0].system)).toContain("scan.pdf");
  });

  it("Stop during a file answer saves it partial and settles at real cost", async () => {
    const f = textDoc();
    const stop = new AbortController();
    s.rounds = [[{ delta: "First. " }, { delta: "Second." }, { finish: "stop" }, { usage }]];
    s.beforeYield = i => { if (i === 1) stop.abort(); };
    const res = await POST(new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify({ content: "Explain osmosis", attachmentIds: [f.id] }), signal: stop.signal }));
    await res.text().catch(() => "");
    expect(reply().status).toBe("partial");
    expect(chatRows()[0]).toMatchObject({ state: "settled" });
  });

  it("memory off: no memory is saved from a file turn; memory on: it may be", async () => {
    const f = textDoc();
    s.rounds = [[{ delta: "Answer [[remember: synthetic]]" }, { finish: "stop" }, { usage }]];
    await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    expect(personal.saveMemories).not.toHaveBeenCalled();
    s.memoryOn = true;
    s.rounds = [[{ delta: "Answer [[remember: synthetic]]" }, { finish: "stop" }, { usage }]];
    await events(await POST(post({ content: "Explain osmosis", attachmentIds: [textDoc().id] })));
    expect(personal.saveMemories).toHaveBeenCalledTimes(1);
  });

  it("never logs the question, file names, passages or a provider error body", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(k => vi.spyOn(console, k).mockImplementation(() => {}));
    const f = textDoc({ name: "secret-file-4411.txt" });
    s.rounds = [[{ delta: "x" }, { fail: ["unknown", 500, true] }]];
    const ev = await events(await POST(post({ content: "secret-question-7781 osmosis", attachmentIds: [f.id] })));
    for (const spy of spies) for (const secret of ["secret-question-7781", "secret-file-4411", "Synthetic osmosis passage"]) expect(JSON.stringify(spy.mock.calls)).not.toContain(secret);
    expect(JSON.stringify(ev.at(-1))).not.toContain("Synthetic osmosis passage");
  });

  it("demo mode makes no paid call for a file turn", async () => {
    s.live = false;
    const ev = await events(await POST(post({ content: "Describe", attachmentIds: [image().id] })));
    expect(ev.at(-1)).toMatchObject({ t: "done" });
    expect(budget.reserve).not.toHaveBeenCalled();
  });
});

describe("D. GET ?tools=files names the one AI before sending", () => {
  it("image → Grok, scan → Claude, none available → null; no paid call", async () => {
    const img = image(), sc = await scan(1);
    expect(await (await get(`tools=files&ids=${img.id}`)).json()).toEqual({ files: { modelId: "xai-default", label: "Grok 4.7", company: "xAI" }, pages: false, readers: [] });
    expect(await (await get(`tools=files&ids=${sc.id}`)).json()).toMatchObject({ files: { modelId: "anthropic-default", label: "Claude Sonnet 5.5", company: "Anthropic" }, pages: true });
    s.keys = { xai: true, anthropic: false, openai: false, google: true };
    expect(await (await get(`tools=files&ids=${sc.id}`)).json()).toMatchObject({ files: null, pages: true });
    expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("refuses another student's file and bad IDs", async () => {
    expect((await get(`tools=files&ids=${textDoc({ user_id: "u2" }).id}`)).status).toBe(404);
    expect((await get("tools=files&ids=nope")).status).toBe(400);
  });

  it("names every AI company that has read files in this chat (photo with Grok, then a scan with Claude)", async () => {
    const first = await events(await POST(post({ content: "What is this?", attachmentIds: [image().id] })));
    const conversationId = first[0].conversationId;
    const one = await (await get(`tools=files&conversationId=${conversationId}`)).json();
    expect(one.readers).toEqual([{ label: "Grok 4.7", company: "xAI" }]);
    expect(one.files).toMatchObject({ modelId: "xai-default" });
    await events(await POST(post({ conversationId, content: "And this scan?", attachmentIds: [(await scan(1)).id] })));
    const two = await (await get(`tools=files&conversationId=${conversationId}`)).json();
    expect(two.readers).toEqual([{ label: "Grok 4.7", company: "xAI" }, { label: "Claude Sonnet 5.5", company: "Anthropic" }]);
    expect(two.files).toMatchObject({ modelId: "anthropic-default" }); // the chat now has a scan
  });
});

// #146 PR 7a student-tester round 1: quiz chats keep the plain (voting) path, so a text file there is read by the voters
// and the lead, not by one AI. The preview must not tell the student "One AI reads this: Grok 4.7 (xAI)" for it.
describe("tester round 1: the GET preview in a quiz chat", () => {
  it("does not name one AI for a text file in a quiz chat (it goes to the voters)", async () => {
    const conversationId = quiz(), doc = textDoc();
    const res = await get(`tools=files&conversationId=${conversationId}&ids=${doc.id}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.files?.modelId).toBeUndefined();
  });
});

// #146 PR 7a review round 1 (updater fix round 1): the defects' tests.
describe("review round 1", () => {
  it("defect 1: a 2-page scan read in full saves no files_partial notice and no pagesRead", async () => {
    const f = await scan(2);
    const ev = await events(await POST(post({ content: "Explain my scanned notes", attachmentIds: [f.id] })));
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
    const details = reply().orbit_details as { notices?: string[]; pagesRead?: unknown };
    expect(details.notices ?? []).not.toContain("files_partial");
    expect(details.pagesRead).toBeUndefined();
    expect(s.args[0].system ?? "").not.toContain("only the opening passages");
  });

  it("defect 2: the quiz preview says quiz (no single AI) for a text file, and refused for an image", async () => {
    const conversationId = quiz();
    expect(await (await get(`tools=files&conversationId=${conversationId}&ids=${textDoc().id}`)).json())
      .toEqual({ files: null, pages: false, readers: [], quiz: true, quizRefused: false });
    expect(await (await get(`tools=files&conversationId=${conversationId}&ids=${image().id}`)).json())
      .toEqual({ files: null, pages: false, readers: [], quiz: true, quizRefused: true });
    expect(await (await get(`tools=files&conversationId=${conversationId}&ids=${(await scan(1)).id}`)).json()).toMatchObject({ quiz: true, quizRefused: true });
    // Another student's file is still refused in a quiz chat.
    expect((await get(`tools=files&conversationId=${conversationId}&ids=${textDoc({ user_id: "u2" }).id}`)).status).toBe(404);
    expect(budget.reserve).not.toHaveBeenCalled();
  });

  it("defect 5: if the 'does this chat have files' check fails, 500 load_failed (tool), nothing saved or reserved", async () => {
    const f = textDoc();
    const first = await events(await POST(post({ content: "Explain osmosis", attachmentIds: [f.id] })));
    s.args = []; vi.mocked(budget.reserve).mockClear();
    const before = s.fake!.db.messages.length;
    const client = s.fake!.client as unknown as { from: (t: string) => { select: (c: string) => unknown } };
    const realFrom = client.from.bind(client);
    const failing = { eq: () => failing, limit: () => failing, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "synthetic outage" } }).then(ok) };
    client.from = (t: string) => {
      const q = realFrom(t);
      if (t !== "files") return q;
      const select = q.select.bind(q);
      q.select = (c: string) => (c === "id" ? failing : select(c));
      return q;
    };
    const res = await POST(post({ conversationId: first[0].conversationId, content: "And what about plants?" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "load_failed", tool: true });
    expect(budget.reserve).not.toHaveBeenCalled(); expect(s.args).toHaveLength(0);
    expect(s.fake!.db.messages).toHaveLength(before);
  });

  it("R2-2: a message exactly as long as the box allows is answered on the tool path", async () => {
    const ev = await events(await POST(post({ content: "a".repeat(ORBIT.messageChars), attachmentIds: [textDoc().id] })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true });
    expect(ev.at(-1)).toMatchObject({ t: "done", status: "complete" });
  });

  it("S3: the tool path uses the message box's limit (ORBIT.messageChars)", async () => {
    const res = await POST(post({ content: "a".repeat(ORBIT.messageChars + 1), attachmentIds: [textDoc().id] }));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe("context_too_large");
    expect(budget.reserve).not.toHaveBeenCalled();
  });
});
