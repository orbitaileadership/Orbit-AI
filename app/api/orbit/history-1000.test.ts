// Orbit chats past 1,000 saved messages (the database returns at most 1,000 rows per request, supabase/config.toml
// max_rows). The mocks of python-folder-route.test.ts, plus routing votes: mocked auth, database, ledger, lease and providers; no money.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

type Meta = Record<string, unknown>;
const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  authError: null as Response | null, live: true, keys: { xai: true, anthropic: true, openai: true, google: true } as Record<string, boolean>,
  gate: "ok" as string, claimed: true, rpc: vi.fn(), args: [] as { provider: string; maxOutput: number; thinkingLevel?: string; system?: string; tools?: { name: string }[]; toolChoice?: string; history: { role?: string; content?: string; toolResults?: { output: string }[] }[]; signal?: AbortSignal }[],
  // A round is the events one provider call streams. `fail` throws a ProviderError there; `beforeYield` runs before each event.
  // `hang` waits until the request's deadline signal fires (a slow provider), then throws what the signal says.
  rounds: [] as (StreamEvent | { fail: [code: string, status: number, started: boolean] } | { hang: true })[][], user: "u1", spent: 0,
  beforeYield: null as ((index: number) => void) | null, deadlineMs: 240_000, waitlisted: false, memory: false,
  // Which turn-spend read fails (1 = the first in a request); 0 = none.
  spendReads: 0, spendFailAt: 0, votes: false,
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
  return { ...real, readTurnSpend: async (...a: Parameters<typeof real.readTurnSpend>) => { if (++s.spendReads === s.spendFailAt) throw new Error("synthetic ledger outage"); const t = await real.readTurnSpend(...a); return Object.freeze({ ...t, micros: t.micros + s.spent }); } };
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
// Memory on (s.memory): a [[remember: …]] line in the answer is a memory the engine would save.
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: s.memory ? { memory_enabled: true } : null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [],
  parseRemember: (text: string) => { const m = /\[\[remember: ([^\]]+)\]\]/.exec(text); return { clean: text.replace(/\[\[remember: [^\]]+\]\]/g, "").trim(), saved: m ? [m[1]] : [] }; }, saveMemories: vi.fn(async () => []) }));
vi.mock("@/lib/chat/summary", async orig => ({ ...await orig<typeof import("@/lib/chat/summary")>(), updateSummary: vi.fn(async () => null) }));
vi.mock("@/lib/providers", async () => {
  const { ProviderError } = await import("@/lib/providers/types");
  const adapter = (provider: string) => ({ id: provider, async *stream(args: (typeof s.args)[number]): AsyncGenerator<StreamEvent> {
    s.args.push({ ...args, provider });
    // A routing vote (plain path): each voter nominates the next company, as app/api/orbit/route.test.ts does.
    const others = ["xai", "anthropic", "openai", "google"];
    const vote = [{ delta: JSON.stringify({ nominee: others[(others.indexOf(provider) + 1) % 4], collaborate: false, specialist: null }) }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }] as StreamEvent[];
    const round = s.votes && args.system?.includes("routing voter") ? vote : s.rounds.shift() ?? [{ delta: "Synthetic answer." }, { finish: "stop" }, { usage: { input: 100, output: 20, reasoning: 0, cached: 0 } }];
    for (const [i, e] of round.entries()) {
      s.beforeYield?.(i);
      if ("fail" in e) throw new ProviderError(e.fail[0] as never, e.fail[1], e.fail[2]);
      if ("hang" in e) { const signal = args.signal!; await new Promise((_, reject) => signal.aborted ? reject(signal.reason) : signal.addEventListener("abort", () => reject(signal.reason), { once: true })); continue; }
      yield e;
    }
  } });
  return { isLive: () => s.live, liveFor: () => s.live, apiKeyFor: (p: string) => s.keys[p] ? "synthetic-key" : null,
    ADAPTERS: { xai: adapter("xai"), anthropic: adapter("anthropic"), openai: adapter("openai"), google: adapter("google") } };
});

import { GET, POST } from "./route";
import * as budget from "@/lib/billing/budget";
import { ORBIT } from "@/config/orbit";

const usage = { input: 100, output: 20, reasoning: 0, cached: 0 };
const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
async function events(res: Response) { return (await res.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); }
const answer = (text = "Synthetic answer.") => [{ delta: text }, { finish: "stop" }, { usage }] as StreamEvent[];
const NEWEST = "Synthetic newest question";

/** A chat started through the route, then given 2,200 older saved rows (newest question and answer last). */
async function longOrbitChat(body: object) {
  s.rounds = [answer()];
  await events(await POST(post({ content: "Synthetic first question", ...body })));
  const chat = s.fake!.db.messages.at(-1)!.conversation_id as string;
  const older = Array.from({ length: 2_200 }, (_, i) => ({
    id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", seq: -10_000 + i, role: i % 2 ? "assistant" : "user", kind: "text", status: "complete", attachment_ids: [], orbit_details: null,
    model_id: i % 2 ? "xai-default" : null,
    content: i === 2_198 ? NEWEST : i === 2_199 ? "Synthetic newest answer" : i % 2 ? `Synthetic filler answer ${(i - 1) / 2}` : `Synthetic filler question ${i / 2}`,
  }));
  // The route's own first exchange is dropped so the seeded newest rows are the newest saved ones.
  s.fake = fakeSupabase({ ...s.fake!.db, messages: older }, { messages: 1_000 }, { honorLimit: true });
  s.args = [];
  vi.mocked(budget.reserve).mockClear();
  return chat;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off");
  s.fake = fakeSupabase({ ledger: [] }); s.authError = null; s.live = true; s.gate = "ok"; s.claimed = true; s.args = []; s.rounds = []; s.user = "u1"; s.spent = 0;
  s.beforeYield = null; s.deadlineMs = 240_000; s.waitlisted = false; s.memory = false; s.spendReads = 0; s.spendFailAt = 0; s.votes = false;
  s.keys = { xai: true, anthropic: true, openai: true, google: true };
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Orbit chats past 1,000 messages", () => {
  it("a tool turn (Run Python) answers after the newest rows, not row 1,000", async () => {
    const chat = await longOrbitChat({ code: true });
    s.rounds = [answer()];
    const ev = await events(await POST(post({ content: "Synthetic follow-up", conversationId: chat, code: true })));
    expect(ev[0]).toMatchObject({ t: "meta", orbit: true, dropped: true });
    const history = s.args[0].history;
    expect(history.at(-1)).toMatchObject({ role: "user", content: "Synthetic follow-up" });
    expect(history.at(-2)).toMatchObject({ role: "assistant", content: "Synthetic newest answer" });
    expect(history.at(-3)).toMatchObject({ role: "user", content: NEWEST });
  });

  it("the plain path still answers after the newest rows, and reopen still shows the newest rows with olderMessages", async () => {
    const chat = await longOrbitChat({});
    s.votes = true;
    const dbg = await events(await POST(post({ content: "Synthetic follow-up", conversationId: chat })));
    expect(dbg.at(-1)).toMatchObject({ t: "done" });
    // The answering calls (a summary call of older rows may run too) end with the follow-up, after the newest rows.
    const answers = s.args.filter(call => call.history.at(-1)?.content === "Synthetic follow-up");
    expect(answers.length).toBeGreaterThan(0);
    for (const call of answers) expect(call.history.at(-3)).toMatchObject({ role: "user", content: NEWEST });
    const body = await (await GET(new Request(`http://x/api/orbit?conversationId=${chat}`))).json();
    expect(body.messages).toHaveLength(ORBIT.contextRows);
    expect(body.olderMessages).toBe(true);
    expect(body.messages.at(-1).content).not.toContain("Synthetic filler");
  });
});
