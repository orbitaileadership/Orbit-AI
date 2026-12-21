import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import type { StreamEvent } from "@/lib/providers/types";

// #145 TOOLS-10 (chat): POST /api/chat starting a new chat in another student's folder. Synthetic users and data only.
// The fake database is not RLS-aware, so the route's own user filter is what keeps student A's folder out.
const FOLDER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FOLDER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const COURSE_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const MISSING = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const state = vi.hoisted(() => ({
  fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null,
  signedOut: false,
  live: true,
  stream: vi.fn(),
}));

vi.mock("@/lib/analytics/events", () => ({ trackEvent: vi.fn(async () => {}) }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () =>
    state.signedOut ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) } : { user: { id: "student-b" }, supabase: state.fake!.client },
}));
vi.mock("@/lib/billing/budget", () => ({
  reserve: vi.fn(async () => ({ ok: true, remaining: 1 })),
  settle: vi.fn(async () => {}),
  isProviderDisabled: vi.fn(async () => false),
  overRateLimit: vi.fn(async () => false),
}));
vi.mock("@/lib/providers", () => ({
  isLive: () => state.live,
  liveFor: () => state.live,
  apiKeyFor: () => "synthetic",
  ADAPTERS: {
    anthropic: {
      id: "anthropic",
      async *stream(args: unknown): AsyncGenerator<StreamEvent> {
        state.stream(args);
        yield { delta: "Synthetic reply" } as StreamEvent;
        yield { usage: { input: 10, output: 5, reasoning: 0, cached: 0 } } as StreamEvent;
      },
    },
  },
}));

import { POST } from "./route";
import * as budget from "@/lib/billing/budget";

const send = (projectId?: unknown, extra: object = {}) =>
  POST(new Request("http://x/api/chat", { method: "POST", body: JSON.stringify({ provider: "anthropic", modelId: "anthropic-default", content: "Synthetic question", projectId, ...extra }) }));

beforeEach(() => {
  vi.clearAllMocks();
  state.signedOut = false;
  state.live = true;
  state.fake = fakeSupabase({
    projects: [
      { id: FOLDER_A, user_id: "student-a", name: "A synthetic folder", instructions: "", is_folder: true },
      { id: FOLDER_B, user_id: "student-b", name: "B synthetic folder", instructions: "", is_folder: true },
      { id: COURSE_B, user_id: "student-b", name: "B synthetic course", instructions: "", is_folder: false },
    ],
  });
});

describe("POST /api/chat new chat folder ownership", () => {
  for (const [label, id] of [["another student's folder", FOLDER_A], ["a missing folder", MISSING]] as const) {
    it(`answers 404 for ${label} before any write, reserve, search or provider call`, async () => {
      const res = await send(id, { webSearch: true });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
      expect(state.fake!.db.conversations).toHaveLength(0);
      expect(state.fake!.db.messages).toHaveLength(0);
      expect(budget.reserve).not.toHaveBeenCalled();
      expect(state.stream).not.toHaveBeenCalled();
    });
  }

  it("still starts a chat in the student's own folder, own course, with no folder and with null", async () => {
    for (const id of [FOLDER_B, COURSE_B, undefined, null]) {
      const res = await send(id);
      expect(res.status).toBe(200);
      await res.text();
    }
    expect(state.fake!.db.conversations.map((c) => c.project_id)).toEqual([FOLDER_B, COURSE_B, null, null]);
    expect(budget.reserve).toHaveBeenCalled();
  });

  it("leaves an existing conversation's path unchanged (projectId is ignored there)", async () => {
    const chat = { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", user_id: "student-b", provider: "anthropic", title: "Synthetic", project_id: null, section_folder_id: null, section_unavailable: false, mode: "chat", study_config: null, course_only: false, summary: null, summary_upto: null, orbit_mode: false };
    state.fake!.db.conversations.push(chat);
    const res = await send(FOLDER_A, { conversationId: chat.id });
    expect(res.status).toBe(200);
    await res.text();
    expect(state.fake!.db.conversations).toHaveLength(1);
    expect(chat.project_id).toBeNull();
  });

  it("refuses a signed-out request with no data", async () => {
    state.signedOut = true;
    const res = await send(FOLDER_B);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "not_signed_in" });
    expect(state.fake!.db.conversations).toHaveLength(0);
  });
});
