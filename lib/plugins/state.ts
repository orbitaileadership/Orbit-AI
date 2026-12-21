"use client";
// Browser: the student's installed plugins and skills. Saved to their account (/api/extensions, migration 0013) so it
// follows them to any device; also kept in this browser so the page works before the migration is run. The browser copy
// belongs to the signed-in student only (lib/browser-data.ts): another student's is dropped, never shown or carried over.
import { useCallback, useEffect, useRef, useState } from "react";
import { isPluginId, type PluginId } from "./catalog";
import { loadServerReady } from "./connect";
import { githubConnectReady } from "@/lib/connectors/github-connect";
import { BUILTIN_SKILLS, SKILL_LIMITS, type Skill } from "./skills";
import { claimBrowserData, EXTENSIONS_KEY } from "@/lib/browser-data";

export type InstalledPlugin = { id: PluginId; enabled: boolean };
export type InstalledSkill = { id: string; enabled: boolean };
export type Extensions = { plugins: InstalledPlugin[]; skills: InstalledSkill[]; personal: Skill[] };

const KEY = EXTENSIONS_KEY;
const EMPTY: Extensions = { plugins: [], skills: [], personal: [] };
/** Shown when a change couldn't be saved to the account (it's undone on screen). */
export const SAVE_FAILED = "Couldn't save that change. Check your connection and try again.";
/** account = saved to the account; local = account storage isn't set up yet (migration 0013), so this browser's copy
 *  is the only one; unknown = the account couldn't be reached when the page opened. */
export type AccountMode = "account" | "local" | "unknown";

function loadLocal(): Extensions {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Extensions | null;
    if (!v) return EMPTY;
    return { plugins: (v.plugins ?? []).filter((p) => isPluginId(p.id)), skills: v.skills ?? [], personal: v.personal ?? [] };
  } catch {
    return EMPTY;
  }
}
function saveLocal(x: Extensions) {
  try {
    localStorage.setItem(KEY, JSON.stringify(x));
  } catch {}
}

/** true once the account has the change. */
async function put(body: object): Promise<boolean> {
  const res = await fetch("/api/extensions", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return Boolean(res?.ok);
}

/** The account's list. If the account has none yet, what this browser had (only this student's, see claimBrowserData)
 *  is carried over to it once. */
async function syncFromServer(local: Extensions): Promise<{ mode: AccountMode; ext: Extensions | null }> {
  const res = await fetch("/api/extensions").catch(() => null);
  const j = (res?.ok ? await res.json().catch(() => null) : null) as { ready?: boolean; plugins?: InstalledPlugin[]; skills?: (InstalledSkill & Partial<Skill>)[] } | null;
  if (!j) return { mode: "unknown", ext: null };
  if (!j.ready) return { mode: "local", ext: null };
  const fromServer: Extensions = {
    plugins: (j.plugins ?? []).filter((p) => isPluginId(p.id)),
    skills: (j.skills ?? []).map((s) => ({ id: s.id, enabled: s.enabled })),
    personal: (j.skills ?? []).filter((s) => s.id.startsWith("p-") && s.name && s.instructions)
      .map((s) => ({ id: s.id, name: s.name!, description: s.description ?? "", instructions: s.instructions! })),
  };
  // First time on the account: carry over what was installed in this browser.
  const empty = !fromServer.plugins.length && !fromServer.skills.length;
  if (empty && (local.plugins.length || local.skills.length)) {
    local.plugins.forEach((p) => void put({ kind: "plugin", id: p.id, installed: true, enabled: p.enabled }));
    local.skills.forEach((s) => void put({ kind: "skill", id: s.id, installed: true, enabled: s.enabled, skill: local.personal.find((x) => x.id === s.id) }));
    return { mode: "account", ext: null };
  }
  saveLocal(fromServer);
  return { mode: "account", ext: fromServer };
}

/** What the Plugins page shows when it opens for this student: this browser's copy at once (after dropping anything
 *  saved for someone else), then the account's list. */
export function openExtensions(userId: string): { local: Extensions; server: Promise<{ mode: AccountMode; ext: Extensions | null }> } {
  void claimBrowserData(userId); // clears browser storage synchronously when it isn't this student's
  const local = loadLocal();
  return { local, server: syncFromServer(local) };
}

/** One change to a plugin or skill: how it changes the list, and what's sent to the account. */
export type Change = { kind: "plugin" | "skill"; id: string; apply: (x: Extensions) => Extensions; body: object };
export const changes = {
  installPlugin: (id: PluginId, installed: boolean): Change => ({
    kind: "plugin", id, body: { kind: "plugin", id, installed, enabled: true },
    apply: (x) => ({ ...x, plugins: installed ? [...x.plugins.filter((p) => p.id !== id), { id, enabled: true }] : x.plugins.filter((p) => p.id !== id) }),
  }),
  enablePlugin: (id: PluginId, enabled: boolean): Change => ({
    kind: "plugin", id, body: { kind: "plugin", id, installed: true, enabled },
    apply: (x) => ({ ...x, plugins: x.plugins.map((p) => (p.id === id ? { ...p, enabled } : p)) }),
  }),
  installSkill: (id: string, installed: boolean, enabled: boolean, personal?: Skill): Change => ({
    kind: "skill", id, body: { kind: "skill", id, installed, enabled, skill: personal },
    apply: (x) => ({ ...x, skills: installed ? [...x.skills.filter((s) => s.id !== id), { id, enabled }] : x.skills.filter((s) => s.id !== id) }),
  }),
  saveSkill: (skill: Skill): Change => ({
    kind: "skill", id: skill.id, body: { kind: "skill", id: skill.id, installed: true, enabled: true, skill },
    apply: (x) => ({
      personal: [...x.personal.filter((p) => p.id !== skill.id), skill],
      skills: [...x.skills.filter((p) => p.id !== skill.id), { id: skill.id, enabled: true }],
      plugins: x.plugins,
    }),
  }),
  deleteSkill: (id: string): Change => ({
    kind: "skill", id, body: { kind: "skill", id, installed: false },
    apply: (x) => ({ ...x, personal: x.personal.filter((p) => p.id !== id), skills: x.skills.filter((p) => p.id !== id) }),
  }),
};

/** `list` with this id's entry as it was in `before` (removed if it wasn't there), in its old place. Pure. */
function swap<T extends { id: string }>(list: T[], before: T[], id: string): T[] {
  const at = before.findIndex((x) => x.id === id);
  const rest = list.filter((x) => x.id !== id);
  return at < 0 ? rest : [...rest.slice(0, at), before[at], ...rest.slice(at)];
}
/** Undo one change: put back what `before` had for this plugin or skill, leaving everything else as it is now. Pure. */
export function restore(now: Extensions, before: Extensions, kind: Change["kind"], id: string): Extensions {
  if (kind === "plugin") return { ...now, plugins: swap(now.plugins, before.plugins, id) };
  return { ...now, skills: swap(now.skills, before.skills, id), personal: swap(now.personal, before.personal, id) };
}

/** Shows the change at once and saves it to the account. If the account didn't take it, the change is undone on screen
 *  and false is returned, so the page can say so. In local mode the browser copy is the only one, so it stays. */
export async function commitChange(change: Change, get: () => Extensions, set: (fn: (x: Extensions) => Extensions) => void, mode: () => AccountMode): Promise<boolean> {
  const before = get();
  set(change.apply);
  if (await put(change.body)) return true;
  if (mode() === "local") return true;
  set((now) => restore(now, before, change.kind, change.id));
  return false;
}

/** Every skill the student can see: built-in ones and their own. */
export function allSkills(x: Extensions): Skill[] {
  return [...BUILTIN_SKILLS, ...x.personal];
}

/** Installed + enabled skills, ready to send with a chat request. */
export function activeSkills(x: Extensions): { name: string; description: string; instructions: string }[] {
  const on = new Set(x.skills.filter((s) => s.enabled).map((s) => s.id));
  return allSkills(x).filter((s) => on.has(s.id)).map(({ name, description, instructions }) => ({ name, description, instructions }));
}

export function useExtensions(userId: string) {
  const [ext, setExt] = useState<Extensions>(EMPTY);
  const [synced, setSynced] = useState(false); // false = account storage not available yet (migration 0013)
  const current = useRef<Extensions>(EMPTY);
  const mode = useRef<AccountMode>("unknown");
  useEffect(() => {
    current.current = ext;
  }, [ext]);

  useEffect(() => {
    let live = true;
    const { local, server } = openExtensions(userId);
    void loadServerReady(); // which server-key plugins (Wolfram|Alpha) are set up
    void githubConnectReady(); // so Connect GitHub can open its pop-up straight from a click
    current.current = local;
    setExt(local); // eslint-disable-line react-hooks/set-state-in-effect -- browser storage is only readable after mount
    void server.then((r) => {
      if (!live) return;
      mode.current = r.mode;
      setSynced(r.mode === "account");
      if (r.ext) {
        current.current = r.ext;
        setExt(r.ext);
      }
    });
    return () => {
      live = false;
    };
  }, [userId]);

  const update = useCallback((fn: (x: Extensions) => Extensions) => {
    setExt((prev) => {
      const next = fn(prev);
      saveLocal(next);
      current.current = next;
      return next;
    });
  }, []);
  const commit = useCallback((c: Change) => commitChange(c, () => current.current, update, () => mode.current), [update]);

  /** Each returns false (and undoes the change on screen) when the account didn't save it. */
  const installPlugin = useCallback((id: PluginId, installed: boolean) => commit(changes.installPlugin(id, installed)), [commit]);
  const enablePlugin = useCallback((id: PluginId, enabled: boolean) => commit(changes.enablePlugin(id, enabled)), [commit]);
  const installSkill = useCallback((id: string, installed: boolean, enabled = true) =>
    commit(changes.installSkill(id, installed, enabled, current.current.personal.find((s) => s.id === id))), [commit]);

  /** Create or edit one of the student's own skills (installed and on). */
  const saveSkill = useCallback((s: Omit<Skill, "id"> & { id?: string }) => {
    const skill: Skill = {
      id: s.id ?? `p-${crypto.randomUUID()}`,
      name: s.name.trim().slice(0, SKILL_LIMITS.name), description: s.description.trim().slice(0, SKILL_LIMITS.description),
      instructions: s.instructions.trim().slice(0, SKILL_LIMITS.instructions),
    };
    return commit(changes.saveSkill(skill));
  }, [commit]);

  const deleteSkill = useCallback((id: string) => commit(changes.deleteSkill(id)), [commit]);

  return { ext, synced, installPlugin, enablePlugin, installSkill, saveSkill, deleteSkill };
}
