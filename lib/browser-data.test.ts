import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// #145 PLUGINS-1 and PLUGINS-2: on a shared browser, an explicit sign-out (and opening the app as a different student)
// forgets plugins, skills, connector sign-ins, the computer folder and the Orbit Helper pairing, in storage and in
// memory, without ever blocking sign-out. Synthetic ids and fake tokens only.
// https://github.com/orbitaileadership/Orbit-AI/issues/145

class MemStorage {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
class BrokenStorage {
  get length(): number { throw new Error("SecurityError"); }
  key(): string { throw new Error("SecurityError"); }
  getItem(): string { throw new Error("SecurityError"); }
  setItem() { throw new Error("QuotaExceededError"); }
  removeItem() { throw new Error("SecurityError"); }
}

// Just enough IndexedDB for lib/folder/browser-fs.ts: one database "orbit-folder" with one store "kv".
type Req = { result?: unknown; error?: unknown; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void };
function fakeIndexedDB(kv: Map<string, unknown>, log: string[]) {
  const req = (fn: () => unknown): Req => {
    const r: Req = {};
    queueMicrotask(() => { r.result = fn(); r.onsuccess?.(); });
    return r;
  };
  const store = (name: string) => ({
    get: (k: string) => req(() => kv.get(k)),
    put: (v: unknown, k: string) => req(() => { log.push(`put ${name}/${k}`); kv.set(k, v); }),
    delete: (k: string) => req(() => { log.push(`delete ${name}/${k}`); kv.delete(k); }),
  });
  const db = { createObjectStore: () => undefined, transaction: () => ({ objectStore: (n: string) => store(n) }) };
  return { open: (name: string) => { log.push(`open ${name}`); return req(() => db); } };
}

const msal = vi.hoisted(() => ({ created: 0, clearCache: vi.fn(async () => {}), accounts: [] as unknown[] }));
vi.mock("@azure/msal-browser", () => ({
  createStandardPublicClientApplication: async () => {
    msal.created++;
    return { clearCache: msal.clearCache, getAllAccounts: () => msal.accounts, acquireTokenSilent: async () => ({ accessToken: "test-ms-token" }) };
  },
}));

const A = "user-a-synthetic";
const B = "user-b-synthetic";
const later = Date.now() + 3_600_000;
const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/drive.readonly"];

/** Everything a student who connected every app would leave in the browser, plus keys that aren't theirs to lose. */
function seed(local: MemStorage, session: MemStorage, kv: Map<string, unknown>, owner: string | null) {
  if (owner) local.setItem("orbit.owner.v1", owner);
  local.setItem("orbit.extensions", JSON.stringify({ plugins: [{ id: "wikipedia", enabled: true }], skills: [{ id: "p-00000000-0000-4000-8000-000000000001", enabled: true }], personal: [{ id: "p-00000000-0000-4000-8000-000000000001", name: "Synthetic skill", description: "", instructions: "Synthetic instructions" }] }));
  local.setItem("orbit.zotero", JSON.stringify({ key: "test-zotero-key", userId: 1, username: "synthetic" }));
  local.setItem("orbit.notion", JSON.stringify({ token: "test-notion-token", workspace: "Synthetic" }));
  local.setItem("orbit.github.auth", JSON.stringify({ token: "test-gh-token", refreshToken: "test-gh-refresh", expiresAt: null, login: "synthetic" }));
  local.setItem("orbit.github.token", "test-gh-old");
  session.setItem("orbit.github.token", "test-gh-old-session");
  local.setItem("orbit.github.state", "test-state");
  local.setItem("orbit.github.return", "/");
  local.setItem("orbit.google.tokens", JSON.stringify({ [GOOGLE_SCOPES.join(" ")]: { value: "test-google-token", expires: later } }));
  local.setItem("msal.3.token.keys.test-ms-client", "[]");
  local.setItem("msal.account.keys", "[]");
  session.setItem("msal.interaction.status", "x");
  local.setItem("orbit.folder.v1", JSON.stringify({ token: "test-helper-token", name: "Synthetic folder" }));
  local.setItem("orbit.folder.approval.v1", "edits");
  kv.set("folder", { name: "Synthetic folder", kind: "directory" });
  // Not connector sign-ins or plugin data: kept.
  local.setItem("orbit.appearance", "dark");
  local.setItem(`orbit.quiz.v1.${A}:chat:1`, "{}");
}
const KEPT = ["orbit.appearance", `orbit.quiz.v1.${A}:chat:1`];

let local: MemStorage, session: MemStorage, kv: Map<string, unknown>, idbLog: string[];
async function load() {
  vi.resetModules();
  const data = await import("./browser-data");
  const github = await import("@/lib/connectors/github");
  const notion = await import("@/lib/connectors/notion-client");
  const zotero = await import("@/lib/connectors/zotero");
  const google = await import("@/lib/connectors/google-drive");
  const onedrive = await import("@/lib/connectors/onedrive");
  const helper = await import("@/lib/folder/helper-client");
  const fs = await import("@/lib/folder/browser-fs");
  const signedIn = () => ({
    github: github.githubAuth(), notion: notion.notionSession(), zotero: zotero.zoteroAuth(), google: google.googleTokenCached(GOOGLE_SCOPES),
    helper: helper.loadLink(), approval: fs.loadApprovalMode(),
  });
  return { data, onedrive, fs, signedIn };
}

beforeEach(() => {
  local = new MemStorage();
  session = new MemStorage();
  kv = new Map();
  idbLog = [];
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("indexedDB", fakeIndexedDB(kv, idbLog));
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("location", { origin: "http://localhost" });
  msal.created = 0;
  msal.clearCache.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("clearBrowserData (explicit sign-out)", () => {
  it("removes plugins, skills, every connector sign-in and the folder, and keeps unrelated keys", async () => {
    seed(local, session, kv, A);
    const { data } = await load();
    await data.clearBrowserData();
    expect([...local.map.keys()].sort()).toEqual([...KEPT].sort());
    expect([...session.map.keys()]).toEqual([]);
    expect(kv.has("folder")).toBe(false);
    expect(idbLog).toContain("delete kv/folder");
  });

  it("leaves nothing usable in memory in the same page", async () => {
    seed(local, session, kv, A);
    const { data, fs, signedIn } = await load();
    expect(signedIn()).toMatchObject({ github: { token: "test-gh-token" }, google: "test-google-token", approval: "edits" });
    await data.clearBrowserData();
    expect(signedIn()).toEqual({ github: null, notion: null, zotero: null, google: null, helper: null, approval: "ask" });
    expect(await fs.loadFolder()).toBeNull();
  });

  it("drops a Microsoft client already loaded in the page and clears its cache", async () => {
    vi.stubEnv("NEXT_PUBLIC_MICROSOFT_CLIENT_ID", "test-ms-client");
    msal.accounts = [{ homeAccountId: "synthetic" }];
    seed(local, session, kv, A);
    const { data, onedrive } = await load();
    expect(await onedrive.msTokenSilent(["Files.Read"])).toBe("test-ms-token");
    await data.clearBrowserData();
    expect(msal.clearCache).toHaveBeenCalledTimes(1);
    expect([...local.map.keys()].some((k) => k.startsWith("msal."))).toBe(false);
    msal.accounts = [];
    expect(await onedrive.msTokenSilent(["Files.Read"])).toBeNull(); // a fresh client, reading the emptied cache
    expect(msal.created).toBe(2);
  });

  it("never throws or hangs: broken storage, failing IndexedDB, and a Microsoft clear that never finishes", async () => {
    vi.stubEnv("NEXT_PUBLIC_MICROSOFT_CLIENT_ID", "test-ms-client");
    msal.accounts = [{ homeAccountId: "synthetic" }];
    const { data, onedrive } = await load();
    await onedrive.msTokenSilent(["Files.Read"]);
    msal.clearCache.mockImplementation(() => new Promise<void>(() => {}));
    vi.stubGlobal("localStorage", new BrokenStorage());
    vi.stubGlobal("sessionStorage", new BrokenStorage());
    vi.stubGlobal("indexedDB", { open: () => { throw new Error("InvalidStateError"); } });
    vi.useFakeTimers();
    let settled = false;
    const p = data.clearBrowserData().then(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(data.CLEAR_TIMEOUT_MS);
    await p;
    expect(settled).toBe(true);
  });

  it("clearingFirst clears, then always runs the sign-out action", async () => {
    seed(local, session, kv, A);
    const { data } = await load();
    const order: string[] = [];
    const signOut = vi.fn(async () => { order.push(local.getItem("orbit.zotero") === null ? "signOut after clear" : "signOut before clear"); });
    await data.clearingFirst(signOut)();
    expect(order).toEqual(["signOut after clear"]);

    vi.stubGlobal("localStorage", new BrokenStorage());
    vi.stubGlobal("indexedDB", undefined);
    const again = vi.fn(async () => {});
    await data.clearingFirst(again)();
    expect(again).toHaveBeenCalledTimes(1);
  });
});

describe("claimBrowserData (the app opens for a student)", () => {
  it("keeps data saved for the same student (reload, or signing in again after the session ran out)", async () => {
    seed(local, session, kv, A);
    const { data, signedIn, fs } = await load();
    await data.claimBrowserData(A);
    expect(signedIn()).toMatchObject({ github: { login: "synthetic" }, notion: { workspace: "Synthetic" }, zotero: { username: "synthetic" }, google: "test-google-token", helper: { name: "Synthetic folder" }, approval: "edits" });
    expect(await fs.loadFolder()).not.toBeNull();
    expect(local.getItem("orbit.extensions")).not.toBeNull();
  });

  it("drops data saved for another student before anything reads it", async () => {
    seed(local, session, kv, A);
    const { data, signedIn, fs } = await load();
    const done = data.claimBrowserData(B);
    // Browser storage is already cleared before the promise settles.
    expect(local.getItem("orbit.extensions")).toBeNull();
    expect(signedIn()).toEqual({ github: null, notion: null, zotero: null, google: null, helper: null, approval: "ask" });
    await done;
    expect(await fs.loadFolder()).toBeNull();
    expect(local.getItem("orbit.owner.v1")).toBe(B);
    expect(KEPT.every((k) => local.getItem(k) !== null)).toBe(true);
  });

  it("drops data with no owner (saved before this release) once", async () => {
    seed(local, session, kv, null);
    const { data, signedIn } = await load();
    await data.claimBrowserData(B);
    expect(signedIn()).toEqual({ github: null, notion: null, zotero: null, google: null, helper: null, approval: "ask" });
    expect(local.getItem("orbit.extensions")).toBeNull();
    // What B connects afterwards stays B's, in this page and after a reload.
    local.setItem("orbit.zotero", JSON.stringify({ key: "test-zotero-b", userId: 2, username: "synthetic-b" }));
    await data.claimBrowserData(B);
    expect(signedIn().zotero).toMatchObject({ username: "synthetic-b" });
    const reloaded = await load();
    await reloaded.data.claimBrowserData(B);
    expect(reloaded.signedIn().zotero).toMatchObject({ username: "synthetic-b" });
  });

  it("after an explicit sign-out the same student starts clean but is tagged again", async () => {
    seed(local, session, kv, A);
    const { data, signedIn } = await load();
    await data.claimBrowserData(A);
    await data.clearBrowserData();
    expect(local.getItem("orbit.owner.v1")).toBeNull();
    await data.claimBrowserData(A);
    expect(signedIn().github).toBeNull();
    expect(local.getItem("orbit.owner.v1")).toBe(A);
  });

  it("does nothing on the server", async () => {
    seed(local, session, kv, A);
    const { data } = await load();
    vi.stubGlobal("window", undefined);
    await data.claimBrowserData(B);
    expect(local.getItem("orbit.zotero")).not.toBeNull();
  });
});
