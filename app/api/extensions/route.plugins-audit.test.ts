import { beforeEach, describe, expect, it, vi } from "vitest";

// #145 student audit (plugins area): installed plugins/skills API. Synthetic users and data only.
// The route relies on RLS for isolation; these tests pin the parts the route itself owns: signed-out refusal,
// input validation, and that a save is always stamped with the signed-in student's id (never one from the body).

type Call = { op: string; table: string; payload?: unknown; filters: [string, unknown][] };
let calls: Call[] = [];
let rows: Record<string, unknown>[] = [];
let session: "signed-out" | "waitlisted" | "student" = "student";

function recorder() {
  return {
    from(table: string) {
      const call: Call = { op: "select", table, filters: [] };
      calls.push(call);
      const q = {
        select: () => q,
        order: () => Promise.resolve({ data: rows, error: null }),
        delete: () => { call.op = "delete"; return q; },
        eq: (c: string, v: unknown) => { call.filters.push([c, v]); return q; },
        like: () => q,
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        upsert: (p: unknown) => { call.op = "upsert"; call.payload = p; return Promise.resolve({ error: null }); },
        then: (res: (v: { error: null; count: number }) => unknown) => res({ error: null, count: 0 }),
      };
      return q;
    },
  };
}

vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () => {
    if (session === "signed-out") return { error: Response.json({ error: "not_signed_in" }, { status: 401 }) };
    if (session === "waitlisted") return { error: Response.json({ error: "waitlisted" }, { status: 403 }) };
    return { user: { id: "student-b" }, supabase: recorder() };
  },
}));
import { GET, PUT } from "./route";

const put = (body: unknown) => PUT(new Request("http://x/api/extensions", { method: "PUT", headers: { "Content-Type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  calls = [];
  rows = [];
  session = "student";
});

describe("/api/extensions (plugins audit)", () => {
  it("refuses signed-out and waitlisted students without touching the database", async () => {
    session = "signed-out";
    expect((await GET()).status).toBe(401);
    expect((await put({ kind: "plugin", id: "wikipedia", installed: true })).status).toBe(401);
    session = "waitlisted";
    expect((await GET()).status).toBe(403);
    expect((await put({ kind: "plugin", id: "wikipedia", installed: true })).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it.each([
    ["not JSON", "not json"],
    ["an unknown plugin id", { kind: "plugin", id: "evil-plugin", installed: true }],
    ["an unknown kind", { kind: "connector", id: "github", installed: true }],
    ["installed that is not a boolean", { kind: "plugin", id: "github", installed: "yes" }],
    ["a personal skill id that is not p-<uuid>", { kind: "skill", id: "p-1", installed: true, skill: { name: "x", instructions: "y" } }],
    ["a personal skill with a blank name", { kind: "skill", id: "p-11111111-2222-4333-8444-555555555555", installed: true, skill: { name: "   ", instructions: "Use Canadian spelling." } }],
  ])("rejects %s with 400", async (_, body) => {
    const res = await put(body);
    expect(res.status).toBe(400);
    expect(calls.some((c) => c.op === "upsert" || c.op === "delete")).toBe(false);
  });

  it("stamps a save with the signed-in student's id, ignoring a user_id in the body", async () => {
    const res = await put({ kind: "plugin", id: "wikipedia", installed: true, enabled: false, user_id: "student-a" });
    expect(res.status).toBe(200);
    const up = calls.find((c) => c.op === "upsert");
    expect(up?.payload).toMatchObject({ user_id: "student-b", kind: "plugin", ext_id: "wikipedia", enabled: false });
  });

  it("GET drops plugin ids that are no longer in the catalog and never returns tokens", async () => {
    rows = [
      { kind: "plugin", ext_id: "wikipedia", enabled: true, data: {} },
      { kind: "plugin", ext_id: "retired-plugin", enabled: true, data: { token: "synthetic-token" } },
    ];
    const j = await (await GET()).json();
    expect(j.plugins).toEqual([{ id: "wikipedia", enabled: true }]);
    expect(JSON.stringify(j)).not.toContain("synthetic-token");
  });
});
