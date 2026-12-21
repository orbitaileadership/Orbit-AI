// #146 PR 8d: importing ChatGPT or Claude history into Orbit. Rows are saved the way a new Orbit chat is saved, the
// de-duplication key is unchanged, the signed-in student owns every row, and nothing calls an AI or touches allowance.
// Synthetic data only.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

const state = vi.hoisted(() => ({ fake: null as unknown as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase>, signedOut: false }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () => state.signedOut
    ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) }
    : { user: { id: "u1" }, supabase: state.fake.client },
}));
const track = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: track }));

import { POST } from "./route";
import { GET as list } from "../conversations/route";

const chat = (key: string) => ({ key, title: "Synthetic cell respiration", createdAt: "2026-09-01T10:00:00.000Z", updatedAt: "2026-09-02T10:00:00.000Z",
  messages: [{ role: "user", content: "What is ATP?", at: null }, { role: "assistant", content: "Energy currency.", at: null }] });
const post = (body: object) => POST(new Request("http://x/api/import", { method: "POST", body: JSON.stringify(body) }));
const listed = async (provider: string) => (await (await list(new Request(`http://x/api/conversations?provider=${provider}`))).json()).conversations as { id: string; title: string; modelId: string }[];

beforeEach(() => {
  state.fake = fakeSupabase();
  state.signedOut = false;
  track.mockClear();
});

describe("POST /api/import into Orbit", () => {
  it("saves Orbit chats (provider openai, orbit_mode true, openai-default), in order, listed under Orbit only", async () => {
    vi.spyOn(state.fake.client, "rpc");
    const net = vi.spyOn(globalThis, "fetch");
    expect(await (await post({ provider: "orbit", source: "chatgpt", chats: [chat("chatgpt:a"), chat("chatgpt:b")] })).json()).toEqual({ imported: 2, duplicates: 0 });
    const db = state.fake.db;
    for (const c of db.conversations) expect(c).toMatchObject({ user_id: "u1", provider: "openai", orbit_mode: true, model_id: "openai-default", imported_from: "chatgpt" });
    expect(db.messages.filter((m) => m.conversation_id === db.conversations[0].id).map((m) => [m.role, m.content])).toEqual([["user", "What is ATP?"], ["assistant", "Energy currency."]]);
    // Imported answers carry no model and no Orbit details, like any plain saved answer.
    expect(db.messages.every((m) => m.model_id === undefined && m.orbit_details === undefined)).toBe(true);
    // Listed with Orbit's chats (GET /api/conversations?provider=orbit), not with ChatGPT's.
    for (const c of db.conversations) c.archived = false; // the database default (the fake has none)
    expect((await listed("orbit")).map((c) => c.title)).toEqual(["Synthetic cell respiration", "Synthetic cell respiration"]);
    expect(await listed("openai")).toEqual([]);
    // No AI call and no allowance: no reserve/settle rpc, no provider request.
    expect(state.fake.client.rpc).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    net.mockRestore();
  });

  it("keeps the de-duplication key: the same export again is all skipped, even after an import into another app", async () => {
    await post({ provider: "orbit", source: "claude", chats: [chat("claude:a")] });
    expect(await (await post({ provider: "orbit", source: "claude", chats: [chat("claude:a")] })).json()).toEqual({ imported: 0, duplicates: 1 });
    expect(await (await post({ provider: "anthropic", source: "claude", chats: [chat("claude:a")] })).json()).toEqual({ imported: 0, duplicates: 1 });
    expect(state.fake.db.conversations).toHaveLength(1);
  });

  it("saves every row for the signed-in student, whatever user the body names", async () => {
    await post({ provider: "orbit", source: "chatgpt", user_id: "someone-else", userId: "someone-else", chats: [{ ...chat("chatgpt:z"), user_id: "someone-else" }] });
    expect(state.fake.db.conversations.map((c) => c.user_id)).toEqual(["u1"]);
    expect(state.fake.db.messages.every((m) => m.user_id === "u1")).toBe(true);
  });

  it("the analytics event carries only feature, provider and count", async () => {
    await post({ provider: "orbit", source: "chatgpt", chats: [chat("chatgpt:a")] });
    expect(track).toHaveBeenCalledWith("u1", "feature_used", { feature: "import_chatgpt", provider: "orbit", count: 1 });
  });

  it("an unknown app is refused, and the four apps still import as before", async () => {
    expect((await post({ provider: "Orbit", source: "chatgpt", chats: [chat("chatgpt:a")] })).status).toBe(400);
    expect((await post({ provider: "orbit", source: "gemini", chats: [chat("chatgpt:a")] })).status).toBe(400);
    expect(await (await post({ provider: "openai", source: "chatgpt", chats: [chat("chatgpt:a")] })).json()).toEqual({ imported: 1, duplicates: 0 });
    expect(state.fake.db.conversations[0]).not.toHaveProperty("orbit_mode");
  });

  it("signed out: 401 and nothing written", async () => {
    state.signedOut = true;
    const res = await post({ provider: "orbit", source: "chatgpt", chats: [chat("chatgpt:a")] });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "not_signed_in" });
    expect(state.fake.db.conversations).toEqual([]);
    expect(state.fake.db.messages).toEqual([]);
  });
});
