// Browser: plugin and connector data kept in this browser belongs to one student. On a shared or library computer
// the next student must never see or inherit it (#145 PLUGINS-1, PLUGINS-2):
// - an explicit sign-out forgets it (clearingFirst wraps every Sign out button);
// - the app is opened for a student whose id isn't the one this browser's data was saved for (another student, or
//   data from before this tag existed): it's dropped before anything reads it (claimBrowserData).
// A reload, or the same student signing in again after their session ran out, keeps it.
// Plugins and skills saved to the account (/api/extensions) are never touched here; they load again after sign-in.
import { GITHUB_RETURN_KEY, GITHUB_STATE_KEY } from "@/lib/connectors/github-connect";
import { setGithubAuth } from "@/lib/connectors/github";
import { googleSignOut } from "@/lib/connectors/google-drive";
import { setNotionSession } from "@/lib/connectors/notion-client";
import { forgetMicrosoft } from "@/lib/connectors/onedrive";
import { setZoteroAuth } from "@/lib/connectors/zotero";
import { saveFolder } from "@/lib/folder/browser-fs";
import { saveLink } from "@/lib/folder/helper-client";

/** The user id this browser's plugin and connector data was saved for. */
export const OWNER_KEY = "orbit.owner.v1";
/** Installed plugins and skills kept in this browser (lib/plugins/state.ts). */
export const EXTENSIONS_KEY = "orbit.extensions";
const APPROVAL_KEY = "orbit.folder.approval.v1"; // the folder's "Don't ask for edits" (browser-fs.ts, helper-client.ts)
/** The slow parts (IndexedDB, Microsoft's library) get this long; sign-out goes ahead either way. */
export const CLEAR_TIMEOUT_MS = 1500;

const quietly = (fn: () => void) => {
  try {
    fn();
  } catch {}
};

let claimed: { userId: string; done: Promise<void> } | null = null;

/** Forget this browser's plugins, skills, connector sign-ins (GitHub, Notion, Zotero, Google, Microsoft), connected
 *  folder and Orbit Helper pairing, in storage and in memory. Browser storage is cleared before this returns; the
 *  promise settles once IndexedDB and Microsoft's cache are cleared too, or after CLEAR_TIMEOUT_MS. Never throws. */
export function clearBrowserData(): Promise<void> {
  quietly(() => localStorage.removeItem(EXTENSIONS_KEY));
  quietly(() => setZoteroAuth(null));
  quietly(() => setNotionSession(null));
  quietly(() => setGithubAuth(null)); // also the older orbit.github.token, in localStorage and sessionStorage
  quietly(() => localStorage.removeItem(GITHUB_STATE_KEY));
  quietly(() => localStorage.removeItem(GITHUB_RETURN_KEY));
  quietly(() => googleSignOut()); // in-memory tokens too
  quietly(() => localStorage.removeItem("orbit.google.tokens"));
  quietly(() => saveLink(null)); // Orbit Helper pairing
  quietly(() => localStorage.removeItem(APPROVAL_KEY));
  quietly(() => localStorage.removeItem(OWNER_KEY));
  claimed = null;
  const slow = Promise.allSettled([
    Promise.resolve().then(() => saveFolder(null)), // the folder handle (IndexedDB)
    Promise.resolve().then(() => forgetMicrosoft()),
  ]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => { timer = setTimeout(resolve, CLEAR_TIMEOUT_MS); });
  return Promise.race([slow.then(() => undefined), limit]).finally(() => clearTimeout(timer));
}

/** Call when the app opens for this student, before reading plugin or connector data. Data saved for anyone else (or
 *  with no owner) is dropped at once (storage synchronously, the rest in the returned promise); then it's tagged for
 *  this student. Repeated calls for the same student do nothing. Does nothing on the server. */
export function claimBrowserData(userId: string): Promise<void> {
  if (typeof window === "undefined" || !userId) return Promise.resolve();
  if (claimed?.userId === userId) return claimed.done;
  let owner: string | null = null;
  try {
    owner = localStorage.getItem(OWNER_KEY);
  } catch {}
  const done = owner === userId ? Promise.resolve() : clearBrowserData();
  quietly(() => localStorage.setItem(OWNER_KEY, userId));
  claimed = { userId, done };
  return done;
}

/** A sign-out action that first forgets this browser's plugin and connector data. The action always runs. */
export function clearingFirst<A extends unknown[]>(action: (...args: A) => Promise<void> | void): (...args: A) => Promise<void> {
  return async (...args: A) => {
    try {
      await clearBrowserData();
    } catch {}
    await action(...args);
  };
}
