import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Extensions } from "./state";

// #145 PLUGINS-1: another student's (or untagged) plugins and skills in this browser are never shown or copied into the
// signed-in student's account. PLUGINS-4: a change the account didn't save is undone and reported, not shown as done.
// Synthetic ids and text only. https://github.com/orbitaileadership/Orbit-AI/issues/145

class MemStorage {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
}

const A = "user-a-synthetic";
const B = "user-b-synthetic";
const SKILL_ID = "p-00000000-0000-4000-8000-000000000001";
const SAVED: Extensions = {
  plugins: [{ id: "wikipedia", enabled: true }],
  skills: [{ id: SKILL_ID, enabled: true }],
  personal: [{ id: SKILL_ID, name: "Synthetic skill", description: "", instructions: "Synthetic instructions" }],
};

type Call = { method: string; body?: unknown };
let local: MemStorage, calls: Call[];
/** GET /api/extensions answers `account`; PUT answers `put` (a status, or "offline" to reject). */
function fakeFetch(account: object, put: number | "offline" = 200) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url !== "/api/extensions") return Response.json({});
    calls.push({ method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "GET") return Response.json(account);
    if (put === "offline") throw new TypeError("Failed to fetch");
    return Response.json(put < 300 ? { ok: true } : { error: "save_failed" }, { status: put });
  }));
}
const accountCalls = () => calls.map((c) => c.method);

async function load() {
  vi.resetModules();
  return import("./state");
}

beforeEach(() => {
  local = new MemStorage();
  calls = [];
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", new MemStorage());
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("indexedDB", undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("openExtensions: whose plugins and skills this browser shows", () => {
  const empty = { ready: true, plugins: [], skills: [] };

  it("another student's: not shown, not copied into the empty account, and removed", async () => {
    local.setItem("orbit.owner.v1", A);
    local.setItem("orbit.extensions", JSON.stringify(SAVED));
    fakeFetch(empty);
    const { openExtensions } = await load();
    const { local: shown, server } = openExtensions(B);
    expect(shown).toEqual({ plugins: [], skills: [], personal: [] });
    expect(await server).toEqual({ mode: "account", ext: { plugins: [], skills: [], personal: [] } });
    expect(accountCalls()).toEqual(["GET"]); // B's own list only; nothing written to B's account
    expect(JSON.parse(local.getItem("orbit.extensions")!)).toEqual({ plugins: [], skills: [], personal: [] });
  });

  it("untagged (saved before this release): same as another student's", async () => {
    local.setItem("orbit.extensions", JSON.stringify(SAVED));
    fakeFetch(empty);
    const { openExtensions } = await load();
    const { local: shown, server } = openExtensions(B);
    expect(shown.personal).toEqual([]);
    await server;
    expect(accountCalls()).toEqual(["GET"]);
  });

  it("the same student's: shown, and carried over to their own account if it has none yet", async () => {
    local.setItem("orbit.owner.v1", B);
    local.setItem("orbit.extensions", JSON.stringify(SAVED));
    fakeFetch(empty);
    const { openExtensions } = await load();
    const { local: shown, server } = openExtensions(B);
    expect(shown).toEqual(SAVED);
    expect(await server).toEqual({ mode: "account", ext: null });
    expect(accountCalls()).toEqual(["GET", "PUT", "PUT"]);
  });

  it("after dropping another student's data, B's own account list is loaded and shown", async () => {
    local.setItem("orbit.owner.v1", A);
    local.setItem("orbit.extensions", JSON.stringify({ ...SAVED, plugins: [{ id: "arxiv", enabled: true }] }));
    fakeFetch({ ready: true, plugins: [{ id: "wikipedia", enabled: true }], skills: [{ id: SKILL_ID, enabled: true, name: "Synthetic skill", description: "", instructions: "Synthetic instructions" }] });
    const { openExtensions } = await load();
    const { server } = openExtensions(B);
    expect((await server).ext).toEqual(SAVED);
    expect(accountCalls()).toEqual(["GET"]);
  });

  it("account storage not set up (migration 0013): local mode", async () => {
    fakeFetch({ ready: false, plugins: [], skills: [] });
    const { openExtensions } = await load();
    expect(await openExtensions(B).server).toEqual({ mode: "local", ext: null });
  });
});

describe("commitChange: saving a change to the account (PLUGINS-4)", () => {
  async function run(make: (s: Awaited<ReturnType<typeof load>>) => import("./state").Change, start: Extensions, put: number | "offline", mode: "account" | "local" | "unknown" = "account") {
    fakeFetch({ ready: true }, put);
    const s = await load();
    let state = start;
    const ok = await s.commitChange(make(s), () => state, (fn) => { state = fn(state); }, () => mode);
    return { ok, state };
  }
  const none: Extensions = { plugins: [], skills: [], personal: [] };
  const skill = { id: SKILL_ID, name: "Synthetic skill", description: "", instructions: "Synthetic instructions" };

  for (const put of ["offline", 500] as const) {
    it(`install a plugin, ${put}: reported, and not shown as installed`, async () => {
      const r = await run((s) => s.changes.installPlugin("arxiv", true), SAVED, put);
      expect(r.ok).toBe(false);
      expect(r.state).toEqual(SAVED);
    });

    it(`save a new skill, ${put}: reported, and not shown`, async () => {
      const r = await run((s) => s.changes.saveSkill(skill), none, put);
      expect(r.ok).toBe(false);
      expect(r.state).toEqual(none);
    });
  }

  it("edit a skill, failed: the saved text comes back", async () => {
    const r = await run((s) => s.changes.saveSkill({ ...skill, instructions: "Edited synthetic instructions" }), SAVED, 500);
    expect(r.ok).toBe(false);
    expect(r.state).toEqual(SAVED);
  });

  it("delete a skill, uninstall and turn off a plugin, failed: each comes back where it was", async () => {
    const two: Extensions = { ...SAVED, plugins: [{ id: "wikipedia", enabled: true }, { id: "arxiv", enabled: true }] };
    for (const make of [
      (s: Awaited<ReturnType<typeof load>>) => s.changes.deleteSkill(SKILL_ID),
      (s: Awaited<ReturnType<typeof load>>) => s.changes.installPlugin("wikipedia", false),
      (s: Awaited<ReturnType<typeof load>>) => s.changes.enablePlugin("wikipedia", false),
      (s: Awaited<ReturnType<typeof load>>) => s.changes.installSkill(SKILL_ID, true, false),
    ]) {
      const r = await run(make, two, "offline");
      expect(r.ok).toBe(false);
      expect(r.state).toEqual(two);
    }
  });

  it("saved: kept, and the account got the change", async () => {
    const r = await run((s) => s.changes.installPlugin("arxiv", true), SAVED, 200);
    expect(r.ok).toBe(true);
    expect(r.state.plugins.map((p) => p.id)).toEqual(["wikipedia", "arxiv"]);
    expect(calls).toEqual([{ method: "PUT", body: { kind: "plugin", id: "arxiv", installed: true, enabled: true } }]);
  });

  it("local mode (account storage not set up): kept, no false error", async () => {
    const r = await run((s) => s.changes.saveSkill(skill), none, 500, "local");
    expect(r.ok).toBe(true);
    expect(r.state.personal).toEqual([skill]);
  });

  it("undoing one change leaves other changes alone", async () => {
    const s = await load();
    const before: Extensions = { ...none, plugins: [{ id: "wikipedia", enabled: true }] };
    const now: Extensions = { ...none, plugins: [{ id: "wikipedia", enabled: false }, { id: "arxiv", enabled: true }] };
    expect(s.restore(now, before, "plugin", "wikipedia").plugins).toEqual([{ id: "wikipedia", enabled: true }, { id: "arxiv", enabled: true }]);
  });
});
