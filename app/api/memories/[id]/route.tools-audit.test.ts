import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

// #145 student audit (tools area): DELETE /api/memories/:id. Synthetic users and data only.
// The fake database holds only student B's rows, which is what RLS exposes to B. Student A's memory id is
// therefore invisible, and the delete removes nothing.
// https://github.com/orbitaileadership/Orbit-AI/issues/145

const MEMORY_A = "11111111-1111-4111-8111-111111111111";
const MEMORY_B = "22222222-2222-4222-8222-222222222222";
let session: "signed-out" | "student-b" = "student-b";
let fake = fakeSupabase();

vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () =>
    session === "signed-out"
      ? { error: Response.json({ error: "not_signed_in" }, { status: 401 }) }
      : { user: { id: "student-b" }, supabase: fake.client },
}));
import { DELETE } from "./route";

const call = (id: string) => DELETE(new Request(`http://test/api/memories/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) } as never);

beforeEach(() => {
  session = "student-b";
  fake = fakeSupabase({ memories: [{ id: MEMORY_B, user_id: "student-b", content: "B synthetic memory", source: "student" }] });
});

describe("DELETE /api/memories/:id", () => {
  it("refuses a signed-out request", async () => {
    session = "signed-out";
    expect((await call(MEMORY_B)).status).toBe(401);
  });

  it("deletes the student's own memory", async () => {
    const res = await call(MEMORY_B);
    expect(res.status).toBe(200);
    expect(fake.db.memories).toHaveLength(0);
  });

  it("leaves other rows alone when given another student's memory id", async () => {
    await call(MEMORY_A);
    expect(fake.db.memories.map((m) => m.id)).toEqual([MEMORY_B]);
  });

  // #145 TOOLS-6: the route answers 200 {ok:true} even though nothing was deleted (another student's id, or an
  // id that no longer exists). Expected "not found", like the folder and conversation routes.
  it.fails("answers 404 for another student's memory id", async () => {
    const res = await call(MEMORY_A);
    expect(res.status).toBe(404);
  });
});
