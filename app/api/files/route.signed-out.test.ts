import { beforeEach, describe, expect, it, vi } from "vitest";

// #145 PR 2 student-tester: the files routes refuse a signed-out or waitlisted request before touching
// any data. Uses the real requireAppUser with a stubbed session. Synthetic ids only.
const state = vi.hoisted(() => ({ access: null as null | { user: { id: string }; access: string }, dbTouched: false }));
vi.mock("@/lib/auth/session", () => ({ getUserAccess: async () => state.access }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => { state.dbTouched = true; throw new Error("database must not be reached"); },
}));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: async () => {} }));
import { GET as LIST, POST as REGISTER } from "./route";
import { GET as READ, DELETE as REMOVE } from "./[id]/route";
import { GET as PREVIEW } from "./[id]/preview/route";

const id = "11111111-1111-4111-8111-111111111111";
const ctx = { params: Promise.resolve({ id }) } as never;
const calls = () => [
  LIST(new Request("http://localhost/api/files?projectId=" + id)),
  REGISTER(new Request("http://localhost/api/files", { method: "POST", body: JSON.stringify({ id, path: `someone/${id}/notes.pdf`, name: "notes.pdf" }) })),
  READ(new Request(`http://localhost/api/files/${id}`), ctx),
  REMOVE(new Request(`http://localhost/api/files/${id}`, { method: "DELETE" }), ctx),
  PREVIEW(new Request(`http://localhost/api/files/${id}/preview`), ctx),
];

beforeEach(() => { state.access = null; state.dbTouched = false; });

describe("files routes without a session", () => {
  it("answer 401 and never reach the database", async () => {
    for (const res of await Promise.all(calls())) {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "not_signed_in" });
    }
    expect(state.dbTouched).toBe(false);
  });

  it("answer 403 for a waitlisted account", async () => {
    state.access = { user: { id: "student-waitlisted" }, access: "waitlist" };
    for (const res of await Promise.all(calls())) expect(res.status).toBe(403);
    expect(state.dbTouched).toBe(false);
  });
});
