// Student-tester checks for #136 PR 1: signed-out and other-student access to Orbit, and the demo
// (LIVE_MODELS off) path naming Gemini 3.6 Flash as the Google lead without any model call.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeSupabase> | null, authError: null as Response | null, live: false, rpc: vi.fn(), call: vi.fn() }));
vi.mock("@/lib/api", async orig => ({ ...await orig<typeof import("@/lib/api")>(), requireAppUser: async () => s.authError ? { error: s.authError } : { user: { id: "student-a" }, supabase: s.fake!.client } }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: s.rpc }) }));
vi.mock("@/lib/providers", () => ({ isLive: () => s.live, apiKeyFor: () => null }));
vi.mock("@/lib/billing/budget", () => ({ isProviderDisabled: async () => false, overRateLimit: async () => false }));
vi.mock("@/lib/profile/personal", () => ({ loadPersonal: async () => ({ profile: null, memories: [] }), personalPrompt: () => "", relevantMemories: () => [], parseRemember: (text: string) => ({ clean: text, saved: [] }), saveMemories: vi.fn() }));
vi.mock("@/lib/chat/summary", () => ({ updateSummary: vi.fn() }));
vi.mock("@/lib/orbit/call", async orig => ({ ...await orig<typeof import("@/lib/orbit/call")>(), orbitCall: s.call }));
vi.mock("@/lib/orbit/attachments", async orig => ({ ...await orig<typeof import("@/lib/orbit/attachments")>(), attachmentContext: async () => ({ block: "", fileIds: [], names: [] }) }));
import { GET, POST } from "./route";

const post = (body: object) => new Request("http://x/api/orbit", { method: "POST", body: JSON.stringify(body) });
const get = (id: string) => new Request(`http://x/api/orbit?conversationId=${id}`);
const otherId = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ORBIT_MODE_ENABLED", "on");
  vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "off");
  s.fake = fakeSupabase(); s.authError = null; s.live = false;
  s.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_orbit_turn" ? true : null, error: null }));
  s.fake.db.conversations.push({ id: otherId, user_id: "student-b", orbit_mode: true, title: "B private", summary: null, summary_upto: null, project_id: null, mode: "chat" });
  s.fake.db.messages.push({ id: "b-msg", conversation_id: otherId, user_id: "student-b", seq: 1, role: "user", content: "Student B synthetic secret", status: "complete", kind: "text", model_id: null, orbit_details: null, attachment_ids: [] });
});
afterEach(() => vi.unstubAllEnvs());

describe("Orbit access (student-tester, #136)", () => {
  it("signed out: GET and POST return 401 and nothing is saved or called", async () => {
    s.authError = Response.json({ error: "not_signed_in" }, { status: 401 });
    const g = await GET(get(otherId));
    const p = await POST(post({ content: "Synthetic signed-out question" }));
    expect([g.status, p.status]).toEqual([401, 401]);
    expect(await g.text()).not.toContain("secret");
    expect(s.call).not.toHaveBeenCalled();
    expect(s.rpc).not.toHaveBeenCalled();
    expect(s.fake!.db.messages).toHaveLength(1);
  });

  it("another student's Orbit conversation: GET and POST return 404 without data, calls or writes", async () => {
    const g = await GET(get(otherId));
    expect(g.status).toBe(404);
    expect(await g.text()).not.toContain("secret");
    const p = await POST(post({ conversationId: otherId, content: "Synthetic intrusion attempt" }));
    expect(p.status).toBe(404);
    expect(s.call).not.toHaveBeenCalled();
    expect(s.fake!.db.messages).toHaveLength(1);
    expect(s.rpc).toHaveBeenCalledWith("release_orbit_turn", expect.anything());
  });

  it("demo mode: a Google-led turn names Gemini 3.6 Flash, saves complete, and makes no model call", async () => {
    let googleTurn: string | undefined;
    for (let i = 0; i < 40 && !googleTurn; i++) {
      const text = await (await POST(post({ content: `Synthetic demo question ${i}` }))).text();
      if (text.includes('"lead":"google"')) googleTurn = text;
    }
    expect(googleTurn, "no Google-led demo turn in 40 tries").toBeDefined();
    expect(googleTurn).toContain('"leadModelId":"google-3-6-flash"');
    expect(googleTurn).toContain('"t":"reply"');
    expect(googleTurn).toContain('"modelId":"google-3-6-flash"');
    expect(googleTurn).toContain('"t":"done"');
    expect(googleTurn).not.toContain("google-default");
    const saved = s.fake!.db.messages.filter(m => m.role === "assistant" && m.model_id === "google-3-6-flash");
    expect(saved.length).toBeGreaterThan(0);
    expect(saved.every(m => m.status === "complete")).toBe(true);
    expect(s.call).not.toHaveBeenCalled();
  });
});
