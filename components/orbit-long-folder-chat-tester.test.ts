// Student-tester round 3 for #146 PR 8a: a chat that used the folder stays a folder chat on the server however long it
// gets (one AI, no memories, no voice). The screen must know that too, or it shows Talk with Orbit as available and leaves
// out the folder privacy line. It decides from the messages GET /api/orbit returns, which are only the newest
// ORBIT.contextRows rows. Synthetic data, mocked auth and database, no network.
import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import { ORBIT, ORBIT_TOOLS } from "@/config/orbit";

const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof import("@/test/fake-supabase").fakeSupabase> | null }));
vi.mock("@/lib/api", async orig => {
  const real = await orig<typeof import("@/lib/api")>();
  return { ...real, requireAppUser: async () => ({ user: { id: "u1" }, supabase: s.fake!.client }) };
});

import { GET } from "@/app/api/orbit/route";
import { folderChatFromLoad } from "./orbit-chat";

const chat = "00000000-0000-4000-8000-000000000146";
const folderDetails = { version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai", demo: false, tools: ["folder"], status: "complete", rounds: 1, waiting: [], notices: [] };

function seed(laterExchanges: number) {
  let seq = 0;
  const msg = (role: string, content: string, orbit_details: object | null = null) =>
    ({ id: crypto.randomUUID(), conversation_id: chat, user_id: "u1", role, kind: "text", content, status: "complete", model_id: role === "assistant" ? "xai-default" : null, orbit_details, seq: ++seq, attachment_ids: [], sources: null, image_path: null });
  const messages = [msg("user", "What does week1.txt say?"), msg("assistant", "From week1.txt: cells, membranes, ATP.", folderDetails)];
  for (let i = 0; i < laterExchanges; i++) messages.push(msg("user", `Synthetic follow-up ${i}`), msg("assistant", `Synthetic answer ${i}`));
  // The fake's limit() is a no-op; its row cap (applied after ordering) stands in for the route's .limit(ORBIT.contextRows).
  s.fake = fakeSupabase({ conversations: [{ id: chat, user_id: "u1", orbit_mode: true, mode: "chat", course_only: false, project_id: null, study_config: null }], messages }, { messages: ORBIT.contextRows });
}

async function screenSeesFolderChat() {
  const res = await GET(new Request(`http://x/api/orbit?conversationId=${chat}`));
  expect(res.status).toBe(200);
  const body = await res.json() as { messages: { role: string; orbit_details?: unknown }[]; usedFolder?: unknown };
  // Fix round 4: the screen decides with folderChatFromLoad (the rows it got, or the server's usedFolder flag).
  return folderChatFromLoad(body);
}

describe("a long folder chat is still a folder chat on the screen (tester R3)", () => {
  it("a short folder chat is one (control)", async () => {
    seed(3);
    expect(await screenSeesFolderChat()).toBe(true);
  });
  it(`after more than ${ORBIT.contextRows / 2} later questions, the screen still knows the chat used the folder`, async () => {
    seed(ORBIT.contextRows / 2 + 10);
    expect(await screenSeesFolderChat()).toBe(true);
  });
});
