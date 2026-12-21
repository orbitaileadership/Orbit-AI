import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

// #145 TOOLS-10: POST /api/images with another student's folder id. Synthetic users and data only.
// The fake database is not RLS-aware, so the route's own user filter is what keeps student A's folder out.
const FOLDER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FOLDER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MISSING = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const state = vi.hoisted(() => ({ fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null, signedOut: false, reserve: vi.fn(), settle: vi.fn(), generate: vi.fn(), upload: vi.fn() }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireAppUser: async () =>
    state.signedOut
      ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) }
      : { user: { id: "student-b" }, supabase: { ...state.fake!.client, storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://synthetic.invalid/image" } }) }) } } },
}));
vi.mock("@/lib/billing/budget", () => ({ reserve: state.reserve, settle: state.settle, isProviderDisabled: async () => false, overRateLimit: async () => false }));
vi.mock("@/lib/providers", () => ({ liveFor: () => true, apiKeyFor: () => "synthetic", ADAPTERS: { xai: { generateImage: state.generate } } }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ storage: { from: () => ({ upload: state.upload }) } }) }));
import { POST } from "./route";

const req = (projectId?: unknown) => new Request("http://synthetic/api/images", { method: "POST", body: JSON.stringify({ provider: "xai", prompt: "Synthetic test image", projectId }) });

beforeEach(() => {
  vi.clearAllMocks();
  state.signedOut = false;
  state.fake = fakeSupabase({
    projects: [
      { id: FOLDER_A, user_id: "student-a", name: "A synthetic folder", is_folder: true },
      { id: FOLDER_B, user_id: "student-b", name: "B synthetic folder", is_folder: true },
    ],
  });
  state.reserve.mockResolvedValue({ ok: true });
  state.settle.mockResolvedValue(undefined);
  state.upload.mockResolvedValue({ error: null });
  state.generate.mockResolvedValue({ mime: "image/jpeg", bytes: new Uint8Array([1]), costUsdMicros: 200, costInUsdTicks: "2000000" });
});

describe("POST /api/images folder ownership", () => {
  for (const [label, id] of [["another student's folder", FOLDER_A], ["a missing folder", MISSING]] as const) {
    it(`answers 404 for ${label} before any write, reserve or provider call`, async () => {
      const res = await POST(req(id));
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
      expect(state.fake!.db.conversations).toHaveLength(0);
      expect(state.fake!.db.messages).toHaveLength(0);
      expect(state.reserve).not.toHaveBeenCalled();
      expect(state.generate).not.toHaveBeenCalled();
    });
  }

  it("still works in the student's own folder and with no folder", async () => {
    expect((await POST(req(FOLDER_B))).status).toBe(200);
    expect((await POST(req())).status).toBe(200);
    expect(state.fake!.db.conversations.map((c) => c.project_id)).toEqual([FOLDER_B, null]);
    expect(state.reserve).toHaveBeenCalledTimes(2);
  });

  it("refuses a signed-out request with no data", async () => {
    state.signedOut = true;
    const res = await POST(req(FOLDER_B));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "not_signed_in" });
    expect(state.fake!.db.conversations).toHaveLength(0);
  });
});
