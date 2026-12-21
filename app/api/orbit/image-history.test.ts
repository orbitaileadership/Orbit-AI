// #146 PR 9a: created images in Orbit chats. GET returns them (kind and a signed URL) to the owner only, and later
// plain Orbit answers see a neutral marker instead of the image's prompt. Mocked auth, database, lease and model
// calls: no live call, no money. Synthetic students and data only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import { PROVIDERS } from "@/config/models";

const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null, user: "student-a", rpc: vi.fn(), call: vi.fn(), sign: vi.fn() }));
vi.mock("@/lib/api", async orig => ({ ...await orig<typeof import("@/lib/api")>(),
  requireAppUser: async () => ({ user: { id: s.user }, supabase: { ...s.fake!.client, storage: { from: () => ({ createSignedUrls: s.sign }) } } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: s.rpc }) }));
vi.mock("@/lib/providers", () => ({ isLive: () => true, apiKeyFor: () => "synthetic-key" }));
vi.mock("@/lib/billing/budget", () => ({ isProviderDisabled: async () => false, overRateLimit: async () => false }));
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [], parseRemember: (text: string) => ({ clean: text, saved: [] }), saveMemories: vi.fn() }));
vi.mock("@/lib/chat/summary", () => ({ updateSummary: vi.fn() }));
vi.mock("@/lib/orbit/call", async orig => ({ ...await orig<typeof import("@/lib/orbit/call")>(), orbitCall: s.call }));
vi.mock("@/lib/orbit/attachments", async orig => ({ ...await orig<typeof import("@/lib/orbit/attachments")>(), attachmentContext: async () => ({ block: "", fileIds: [], names: [] }) }));

import { GET, POST } from "./route";
import { IMAGE_MARKER } from "@/lib/orbit/image-marker";

const CHAT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROMPT = "A synthetic watercolour of a lighthouse";
const get = () => GET(new Request(`http://x/api/orbit?conversationId=${CHAT}`));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on"); vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off");
  s.user = "student-a";
  s.fake = fakeSupabase({
    conversations: [{ id: CHAT, user_id: "student-a", orbit_mode: true, provider: "openai", mode: "chat", title: "Synthetic", summary: null, summary_upto: null }],
    messages: [
      { id: "q1", conversation_id: CHAT, user_id: "student-a", seq: 1, role: "user", kind: "text", content: "An older synthetic question", status: "complete" },
      { id: "a1", conversation_id: CHAT, user_id: "student-a", seq: 2, role: "assistant", kind: "text", content: "An older synthetic answer", status: "complete", model_id: "openai-default" },
      { id: "q2", conversation_id: CHAT, user_id: "student-a", seq: 3, role: "user", kind: "text", content: PROMPT, status: "complete" },
      { id: "img", conversation_id: CHAT, user_id: "student-a", seq: 4, role: "assistant", kind: "image", image_path: "student-a/synthetic.png", content: PROMPT, status: "complete", model_id: "openai-image" },
    ],
  });
  s.sign.mockImplementation(async (paths: string[]) => ({ data: paths.map(path => ({ path, signedUrl: `https://synthetic.invalid/signed/${path}` })) }));
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? true : null, error: null }));
  s.call.mockImplementation(async o => {
    if (o.operation === "orbit_vote") { const i = PROVIDERS.indexOf(o.model.provider); return { text: JSON.stringify({ nominee: PROVIDERS[(i + 1) % 4], collaborate: false, specialist: null }), finish: "stop" }; }
    o.delta?.("Synthetic final answer"); return { text: "Synthetic final answer", finish: "stop" };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/orbit with a created image", () => {
  it("returns the image with kind and a signed URL for the owner, and older text rows unchanged", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const { messages } = await res.json();
    const image = messages.find((m: { id: string }) => m.id === "img");
    expect(image).toMatchObject({ kind: "image", content: PROMPT, imageUrl: "https://synthetic.invalid/signed/student-a/synthetic.png" });
    expect(image).not.toHaveProperty("image_path"); // the storage path never goes to the browser
    const older = messages.find((m: { id: string }) => m.id === "a1");
    expect(older).toMatchObject({ kind: "text", content: "An older synthetic answer" });
    expect(older).not.toHaveProperty("imageUrl");
    expect(s.sign).toHaveBeenCalledWith(["student-a/synthetic.png"], 3600);
  });

  it("a row saved before PR 9 (no kind, no image path) still opens as text, with no signing", async () => {
    s.fake!.db.messages = s.fake!.db.messages.filter(m => m.id !== "img").map(m => { const old = { ...m }; delete old.kind; return old; });
    const { messages } = await (await get()).json();
    expect(messages).toHaveLength(3);
    expect(messages.every((m: object) => !("imageUrl" in m))).toBe(true);
    expect(s.sign).not.toHaveBeenCalled();
  });

  it("another student's chat is 404 with no URL signed", async () => {
    s.user = "student-b";
    const res = await get();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
    expect(s.sign).not.toHaveBeenCalled();
  });

  it("only paths in the student's own folder are signed", async () => {
    s.fake!.db.messages.find(m => m.id === "img")!.image_path = "student-b/not-yours.png";
    const { messages } = await (await get()).json();
    expect(messages.find((m: { id: string }) => m.id === "img").imageUrl).toBeNull();
    expect(s.sign).not.toHaveBeenCalled();
  });
});

describe("later plain Orbit answers and a created image", () => {
  it("the AIs see a neutral marker in the image's place, never its prompt as an assistant answer", async () => {
    const text = await (await POST(new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify({ conversationId: CHAT, content: "Synthetic follow-up question" }) }))).text();
    expect(text).toContain('"t":"done"');
    const answer = s.call.mock.calls.map(([o]) => o).find(o => o.operation === "orbit_answer")!;
    const history = answer.history as { role: string; content: string }[];
    expect(history).toContainEqual(expect.objectContaining({ role: "assistant", content: IMAGE_MARKER }));
    expect(history.some(t => t.role === "assistant" && t.content.includes(PROMPT))).toBe(false);
    expect(history.some(t => t.role === "user" && t.content === PROMPT)).toBe(true); // the description itself stays, as the student's message
  });
});
