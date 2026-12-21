// #146 PR 9a: Create image in Orbit (POST /api/images with orbit: true). Mocked auth, database, ledger, lease, storage
// and image adapters: no live model or image call, no money. Synthetic students and prompts only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

const CHAT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_CHAT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FOUR_AI_CHAT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const QUIZ_CHAT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const COURSE = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const OTHER_COURSE = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const s = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  signedOut: false, live: true, key: true, disabled: false, rateLimited: false, claimed: true,
  reserve: vi.fn(), settle: vi.fn(), rpc: vi.fn(), upload: vi.fn(),
  openai: vi.fn(), google: vi.fn(), xai: vi.fn(),
}));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireAppUser: async () => s.signedOut
    ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) }
    : { user: { id: "student-a" }, supabase: { ...s.fake!.client, storage: { from: () => ({ createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://synthetic.invalid/${path}` } }) }) } } },
}));
vi.mock("@/lib/billing/budget", () => ({ reserve: s.reserve, settle: s.settle, isProviderDisabled: async () => s.disabled, overRateLimit: async () => s.rateLimited }));
vi.mock("@/lib/providers", () => ({
  isLive: () => s.live, liveFor: () => s.live && s.key, apiKeyFor: () => (s.key ? "synthetic-key" : null),
  ADAPTERS: { openai: { generateImage: s.openai }, google: { generateImage: s.google }, xai: { generateImage: s.xai }, anthropic: {} },
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: s.rpc, storage: { from: () => ({ upload: s.upload }) } }) }));

import { POST } from "./route";
import { ProviderError } from "@/lib/providers/types";
import { IMAGE_MODELS } from "@/config/models";
import { ORBIT_IMAGES } from "@/config/orbit";

const req = (body: object) => new Request("http://synthetic/api/images", { method: "POST", body: JSON.stringify({ orbit: true, prompt: "A synthetic diagram of a cell", ...body }) });
const db = () => s.fake!.db;
const price = Math.ceil(IMAGE_MODELS.openai!.pricePerImage! * 1_000_000);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on");
  Object.assign(s, { signedOut: false, live: true, key: true, disabled: false, rateLimited: false, claimed: true });
  s.fake = fakeSupabase({
    conversations: [
      { id: CHAT, user_id: "student-a", provider: "openai", orbit_mode: true, mode: "chat", title: "Synthetic Orbit chat" },
      { id: OTHER_CHAT, user_id: "student-b", provider: "openai", orbit_mode: true, mode: "chat", title: "Someone else's chat" },
      { id: FOUR_AI_CHAT, user_id: "student-a", provider: "openai", orbit_mode: false, mode: "chat", title: "ChatGPT chat" },
      { id: QUIZ_CHAT, user_id: "student-a", provider: "openai", orbit_mode: true, mode: "quiz", title: "Synthetic quiz" },
    ],
    projects: [{ id: COURSE, user_id: "student-a", name: "Synthetic course" }, { id: OTHER_COURSE, user_id: "student-b", name: "Other course" }],
  });
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? s.claimed : null, error: null }));
  // Like reserve_budget_v2: a conversationId in the metadata must already be a chat this student owns, or the RPC
  // raises 'conversation ownership' and reserve() answers { ok: false, reason: "error" }.
  s.reserve.mockImplementation(async (userId: string, _id: string, _model: string, _kind: string, _bound: number, meta: { conversationId?: string } = {}) =>
    meta.conversationId !== undefined && !db().conversations.some((c) => c.id === meta.conversationId && c.user_id === userId)
      ? { ok: false, reason: "error" } : { ok: true });
  s.settle.mockResolvedValue(undefined);
  s.upload.mockResolvedValue({ error: null });
  s.openai.mockResolvedValue({ mime: "image/png", bytes: new Uint8Array([1]), costUsdMicros: undefined });
});
afterEach(() => vi.unstubAllEnvs());

/** Makes a messages insert fail for rows that match, like a database error; other tables and rows are untouched. */
function failInsert(match: (row: Record<string, unknown>) => boolean) {
  const client = s.fake!.client as { from: (t: string) => unknown };
  const from = client.from;
  client.from = (t: string) => {
    const q = from(t) as { insert: (p: Record<string, unknown>) => unknown };
    if (t !== "messages") return q;
    const insert = q.insert.bind(q);
    q.insert = (p) => match(p) ? { select: () => ({ single: async () => ({ data: null, error: { message: "synthetic failure" } }) }) } : insert(p);
    return q;
  };
}

/** Nothing written, reserved or generated. */
function nothingHappened(messagesBefore = 0, conversationsBefore = 4) {
  expect(db().messages).toHaveLength(messagesBefore);
  expect(db().conversations).toHaveLength(conversationsBefore);
  expect(s.reserve).not.toHaveBeenCalled();
  expect(s.openai).not.toHaveBeenCalled();
  expect(s.google).not.toHaveBeenCalled();
  expect(s.xai).not.toHaveBeenCalled();
}

describe("Create image in Orbit: success", () => {
  it("a new chat is created as an Orbit chat; reserve → OpenAI → settle at the flat price, in that order", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    const out = await res.json();
    const chat = db().conversations.find((c) => c.id === out.conversationId)!;
    expect(chat).toMatchObject({ user_id: "student-a", orbit_mode: true, provider: "openai", model_id: "openai-default", project_id: null });
    expect(s.reserve).toHaveBeenCalledTimes(1);
    const [user, requestId, apiModel, kind, bound, meta] = s.reserve.mock.calls[0];
    expect([user, apiModel, kind, bound]).toEqual(["student-a", IMAGE_MODELS.openai!.apiModel, "image", price]);
    expect(meta).toMatchObject({ provider: "openai", operation: "image", costBasis: "estimated" });
    expect(s.openai).toHaveBeenCalledTimes(1);
    // settle records the new chat's id in the ledger row's metadata once the chat exists.
    expect(s.settle).toHaveBeenCalledWith(requestId, "settled", price, undefined, undefined, expect.objectContaining({ costBasis: "estimated", conversationId: out.conversationId }));
    expect(s.reserve.mock.invocationCallOrder[0]).toBeLessThan(s.openai.mock.invocationCallOrder[0]);
    expect(s.openai.mock.invocationCallOrder[0]).toBeLessThan(s.settle.mock.invocationCallOrder[0]);
    const image = db().messages.find((m) => m.role === "assistant")!;
    expect(image).toMatchObject({ kind: "image", content: "A synthetic diagram of a cell", model_id: "openai-image" });
    expect(String(image.image_path)).toMatch(/^student-a\//);
    expect(out.message).toMatchObject({ kind: "image", status: "complete", model_id: "openai-image", imageUrl: `https://synthetic.invalid/${image.image_path}` });
    // The Orbit lease is taken and released.
    expect(s.rpc.mock.calls.map((c) => c[0])).toEqual(["claim_orbit_turn", "release_orbit_turn"]);
  });

  it("a new chat's reservation never names a chat that isn't saved yet (the ledger would refuse it); an existing chat's does", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    const meta = s.reserve.mock.calls[0][5] as Record<string, unknown>;
    expect(meta).not.toHaveProperty("conversationId");
    expect((await POST(req({ conversationId: CHAT }))).status).toBe(200);
    expect(s.reserve.mock.calls[1][5]).toMatchObject({ conversationId: CHAT });
  });

  it("an existing Orbit chat of the student's gets the image; a course of theirs is used for a new chat", async () => {
    expect((await POST(req({ conversationId: CHAT }))).status).toBe(200);
    expect(db().messages.every((m) => m.conversation_id === CHAT)).toBe(true);
    const out = await (await POST(req({ projectId: COURSE }))).json();
    expect(db().conversations.find((c) => c.id === out.conversationId)).toMatchObject({ project_id: COURSE, orbit_mode: true });
  });

  it("always OpenAI: provider \"openai\" is accepted; any other provider the browser sends is refused, never honoured", async () => {
    expect((await POST(req({ provider: "openai" }))).status).toBe(200);
    vi.clearAllMocks();
    s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? true : null, error: null }));
    const before = db().messages.length, convs = db().conversations.length;
    for (const provider of ["xai", "google", "anthropic", 1]) {
      const res = await POST(req({ provider }));
      expect(res.status).toBe(400);
    }
    nothingHappened(before, convs);
  });

  it("demo mode (LIVE_MODELS off): a clearly labelled demo note, no reservation and no provider call", async () => {
    s.live = false;
    const out = await (await POST(req({}))).json();
    expect(out.message).toMatchObject({ kind: "text", demo: true, model_id: "openai-image" });
    expect(out.message.content).toContain("GPT Image 2.5 demo");
    expect(s.reserve).not.toHaveBeenCalled();
    expect(s.openai).not.toHaveBeenCalled();
  });
});

describe("Create image in Orbit: refusals come before any write or reservation", () => {
  it("Orbit switched off", async () => {
    vi.stubEnv("ORBIT_MODE_ENABLED", "off");
    const res = await POST(req({}));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "orbit_not_enabled" });
    nothingHappened();
  });

  it("signed out: 401 with nothing saved", async () => {
    s.signedOut = true;
    expect((await POST(req({}))).status).toBe(401);
    nothingHappened();
  });

  it("OpenAI has no key: 503, nothing reserved, Gemini or Grok never tried", async () => {
    s.key = false;
    const res = await POST(req({}));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "not_configured" });
    nothingHappened();
  });

  it("OpenAI paused by the team: 503, nothing reserved, no other provider", async () => {
    s.disabled = true;
    const res = await POST(req({}));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "provider_disabled" });
    nothingHappened();
  });

  it("OpenAI's image price missing: 503, nothing reserved", async () => {
    const real = IMAGE_MODELS.openai!.pricePerImage;
    (IMAGE_MODELS.openai as { pricePerImage: number | null }).pricePerImage = null;
    try {
      const res = await POST(req({}));
      expect(res.status).toBe(503);
      nothingHappened();
    } finally { (IMAGE_MODELS.openai as { pricePerImage: number | null }).pricePerImage = real; }
  });

  for (const [label, conversationId, status, error] of [
    ["another student's chat", OTHER_CHAT, 404, "not_found"],
    ["a four-AI (ChatGPT) chat", FOUR_AI_CHAT, 404, "not_found"],
    ["a missing chat", "99999999-9999-4999-8999-999999999999", 404, "not_found"],
    ["a chat id that isn't a UUID", "not-a-uuid", 400, "bad_request"],
    ["a quiz chat", QUIZ_CHAT, 409, "image_quiz_chat"],
  ] as const) {
    it(`${label}: ${status} ${error}`, async () => {
      const res = await POST(req({ conversationId }));
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual({ error });
      nothingHappened();
    });
  }

  it("another student's course: 404 before any chat is created", async () => {
    const res = await POST(req({ projectId: OTHER_COURSE }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "course_unavailable" });
    nothingHappened();
  });

  it("an empty description is refused", async () => {
    expect((await POST(req({ prompt: "   " }))).status).toBe(400);
    nothingHappened();
  });

  it("a description over the limit is refused with too_long, never cut; one at the limit is accepted", async () => {
    expect(ORBIT_IMAGES.maxPrompt).toBe(4000);
    const res = await POST(req({ prompt: "é".repeat(ORBIT_IMAGES.maxPrompt + 1) }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "too_long" });
    nothingHappened();
    expect(s.settle).not.toHaveBeenCalled();
    const ok = await POST(req({ prompt: "é".repeat(ORBIT_IMAGES.maxPrompt) }));
    expect(ok.status).toBe(200);
    expect(s.reserve).toHaveBeenCalledTimes(1);
    expect(db().messages.find((m) => m.role === "user")!.content).toBe("é".repeat(ORBIT_IMAGES.maxPrompt));
    expect(s.openai.mock.calls[0][0].prompt).toHaveLength(ORBIT_IMAGES.maxPrompt);
  });

  it("rate limit: 429 before any reservation", async () => {
    s.rateLimited = true;
    const res = await POST(req({}));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
    nothingHappened();
  });

  it("another Orbit answer running on the account: 409 orbit_busy, nothing reserved", async () => {
    s.claimed = false;
    const res = await POST(req({}));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "orbit_busy" });
    nothingHappened();
  });

  it("over the allowance: 402 budget with no provider call and nothing saved; the lease is released", async () => {
    s.reserve.mockResolvedValue({ ok: false, reason: "budget" });
    const res = await POST(req({}));
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ error: "budget" });
    expect(s.openai).not.toHaveBeenCalled();
    expect(db().messages).toHaveLength(0);
    expect(db().conversations).toHaveLength(4);
    expect(s.rpc).toHaveBeenLastCalledWith("release_orbit_turn", expect.any(Object));
  });
});

describe("Create image in Orbit: a failed save after reserving releases the reservation", () => {
  it("the new chat can't be saved: save_failed, released, no provider call", async () => {
    s.fake = fakeSupabase({}, {}, { missingColumns: ["title"] });
    const res = await POST(req({}));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "save_failed" });
    expect(s.settle).toHaveBeenCalledWith(s.reserve.mock.calls[0][1], "released", 0, undefined, "save_failed");
    expect(s.settle).toHaveBeenCalledTimes(1);
    expect(s.openai).not.toHaveBeenCalled();
  });

  it("the description can't be saved in an existing chat: save_failed with no chat id (not accepted), released, no provider call", async () => {
    failInsert((row) => row.role === "user");
    const res = await POST(req({ conversationId: CHAT }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "save_failed" });
    expect(s.settle).toHaveBeenCalledWith(s.reserve.mock.calls[0][1], "released", 0, undefined, "save_failed");
    expect(s.settle).toHaveBeenCalledTimes(1);
    expect(s.openai).not.toHaveBeenCalled();
  });
});

describe("Create image in Orbit: provider failures settle truthfully", () => {
  it("a clear refusal (429 before start) is released, with no image row", async () => {
    s.openai.mockRejectedValue(new ProviderError("rate_limit", 429, false));
    const res = await POST(req({ conversationId: CHAT }));
    expect(res.status).toBe(502);
    const out = await res.json();
    expect(out).toMatchObject({ error: "rate_limit", conversationId: CHAT });
    expect(s.settle).toHaveBeenCalledWith(s.reserve.mock.calls[0][1], "released", 0, undefined, "rate_limit", { conversationId: CHAT });
    expect(db().messages.filter((m) => m.role === "assistant")).toHaveLength(0);
  });

  it("a timeout is uncertain, never released, with no image row", async () => {
    s.openai.mockRejectedValue(new ProviderError("timeout"));
    expect((await POST(req({ conversationId: CHAT }))).status).toBe(502);
    expect(s.settle).toHaveBeenCalledWith(expect.any(String), "uncertain", 0, undefined, "timeout", { conversationId: CHAT });
    expect(db().messages.filter((m) => m.role === "assistant")).toHaveLength(0);
    expect(s.google).not.toHaveBeenCalled();
    expect(s.xai).not.toHaveBeenCalled();
  });

  it("a failed storage upload after a paid image says image_not_saved, not save_failed (the image was still settled)", async () => {
    s.upload.mockResolvedValue({ error: { message: "synthetic" } });
    const res = await POST(req({ conversationId: CHAT }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "image_not_saved", conversationId: CHAT });
    expect(s.settle).toHaveBeenCalledWith(expect.any(String), "settled", price, undefined, undefined, expect.any(Object));
    expect(s.settle).toHaveBeenCalledTimes(1);
    expect(db().messages.filter((m) => m.role === "assistant")).toHaveLength(0);
  });

  it("the image reply row can't be saved after a paid image: image_not_saved, settled (never released)", async () => {
    failInsert((row) => row.kind === "image");
    const res = await POST(req({ conversationId: CHAT }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "image_not_saved", conversationId: CHAT });
    expect(s.upload).toHaveBeenCalledTimes(1);
    expect(s.settle).toHaveBeenCalledWith(expect.any(String), "settled", price, undefined, undefined, expect.any(Object));
    expect(s.settle).toHaveBeenCalledTimes(1);
    expect(s.settle).not.toHaveBeenCalledWith(expect.any(String), "released", expect.anything(), expect.anything(), expect.anything());
  });

  it("each click is its own request with its own request ID (Try again never reuses one)", async () => {
    await POST(req({ conversationId: CHAT }));
    await POST(req({ conversationId: CHAT }));
    expect(new Set(s.reserve.mock.calls.map((c) => c[1])).size).toBe(2);
  });
});

describe("the four chats' image requests are unchanged", () => {
  it("a request without orbit: true still needs a provider and uses that provider's model", async () => {
    const res = await POST(new Request("http://synthetic/api/images", { method: "POST", body: JSON.stringify({ prompt: "Synthetic" }) }));
    expect(res.status).toBe(400);
    s.xai.mockResolvedValue({ mime: "image/jpeg", bytes: new Uint8Array([1]) });
    const ok = await POST(new Request("http://synthetic/api/images", { method: "POST", body: JSON.stringify({ provider: "xai", prompt: "Synthetic" }) }));
    expect(ok.status).toBe(200);
    expect(s.xai).toHaveBeenCalledTimes(1);
    expect(s.rpc).not.toHaveBeenCalled(); // no Orbit lease on the four chats' path
    const chat = db().conversations.at(-1)!;
    expect(chat.provider).toBe("xai");
    expect(chat.orbit_mode).toBeUndefined();
  });
});
