Part of #145

## What students get

- **Signing out on a shared or library computer is now private.** The next person who signs in on that browser no longer sees the previous student's installed plugins, personal skills or connected apps (GitHub, Notion, Zotero, Google, Microsoft). They also don't get the connected computer folder or the Orbit Helper pairing. Nothing from the previous student is copied into the new student's account.
- **A plugin or skill change that didn't save now says so.** Before, it said "installed" or "saved" and the change disappeared on reload. Now it shows "Couldn't save that change. Check your connection and try again." and puts things back as they were. Text typed into a new skill stays in the form so the student can try again.
- **One-time effect:** when this ships, every student reconnects their apps and their computer folder once, because older saved sign-ins don't say which student they belong to. Plugins and skills saved to the account aren't affected. After that, apps stay connected across reloads, and after an expired session when the same student signs in again. Only an explicit Sign out forgets them.

## Bugs

| Bug | Status |
|---|---|
| PLUGINS-1: a new account inherits the previous student's plugins and skills | Fixed |
| PLUGINS-2: connector sign-ins, folder and Helper pairing survive sign-out | Fixed |
| PLUGINS-4: a failed plugin or skill save claims success | Fixed |
| PLUGINS-6: a malformed file name crashes `/api/plugins/read` | Fixed |
| PLUGINS-3: no sheet opens after closing one with Escape | **Still open.** It couldn't be reproduced in headed Chrome (5 ways of closing × 4 sheets × phone and desktop), so no fix was guessed. It needs a check in the real signed-in app, including the Android Back gesture. |

## What changed

**Browser data ownership (new `lib/browser-data.ts`)**
- `clearBrowserData()` forgets the following, in storage and in memory:
  - installed plugins and personal skills;
  - Zotero, Notion and GitHub sign-ins;
  - Google tokens, including the in-memory token map;
  - Microsoft sign-ins (`lib/connectors/onedrive.ts` gets a new `forgetMicrosoft()` for all MSAL keys, its cookie and a client already loaded);
  - the folder handle in IndexedDB, the folder's "Don't ask for edits" setting and the Orbit Helper pairing.

  Unrelated settings (appearance, quiz progress) stay. It is capped at 1.5 s and never throws.
- `claimBrowserData(userId)` uses one owner tag per browser (`orbit.owner.v1`). When the app opens for a student, data saved for anyone else, or with no tag, is dropped before anything reads it.
- **Sign out:** every Sign out button clears first, then runs the unchanged `signOut` action. That is the account menu (all three places it appears), Settings > Account, and the waitlist page (through the new `components/sign-out-form.tsx`; who sees the waitlist and its redirect are unchanged). While pending, the button says "Signing out…" and ignores more clicks. Settings > Account now says "Apps you connected here are disconnected too."

**Plugins and skills (`lib/plugins/state.ts`, `components/plugins-page.tsx`, `app/chat/chat-app.tsx`)**
- Saves now report whether the account took the change. A failed save undoes just that change, in its old place.
  - On the Plugins page the failure appears as a toast.
  - Inside a sheet it appears as an inline alert that takes keyboard focus.
  - From the chat composer's plugin toggle it appears as the chat notice.
- If account storage isn't set up yet (`ready:false`, migration 0013), the browser copy is kept with no false error.
- **While a change is saving in a sheet:** its buttons are locked, a second click is ignored, and backdrop clicks and Escape don't close it. Installing Zotero with "+", or a pop-up sign-in that fails, now shows a failed save in the sheet. "Connected" is only said when the plugin also installed.

**API (`app/api/plugins/read/route.ts`)**
- A malformed `x-file-name` gets `400 {"error":"bad_name"}` instead of an empty 500. Signed-out requests still get 401 first.

**Not changed:** `app/login/actions.ts`, `lib/auth`, `proxy.ts`, login and sign-up pages, `app/auth`, billing, migrations, `package.json`. No new dependencies. Nothing saved on the server is deleted.

## How it was tested

Unless noted, everything ran locally with `LIVE_MODELS=off` and the provider, Supabase and `ORBIT_ADAPTIVE_ENABLED` variables unset. There were no live model calls.

- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `npm test`: 160 files, 1608 passed, 8 expected failures, 0 failed. There is one fewer expected failure than on main, because PLUGINS-6's `it.fails` is now a passing `it`.
- `npm run build`: pass.
- **New unit tests:** `lib/browser-data.test.ts` and `lib/plugins/state.test.ts`. They cover:
  - every key cleared and unrelated keys kept;
  - in-memory sign-ins gone;
  - sign-out never blocked by broken storage, a failing IndexedDB or a Microsoft clear that never finishes;
  - another student's or untagged data dropped with no write to the account;
  - the same student's data kept;
  - failed saves (offline and 500) rolled back, and local-only mode kept.
- **Phone (375×812) and desktop (1280×800):** the student-tester used a harness with the real Plugins page, account menu and Settings, real Tailwind, mocked API routes and headed Chrome. Three rounds:
  - Round 1 found three bugs: a double click on Create skill made two skills; a failed Zotero "+" install showed nothing; focus was lost after a failed save.
  - Round 2 found two more: a double click on Uninstall closed the sheet and hid the failure; the waitlist "Sign out" was too faint while pending (2.78:1).
  - All five are fixed and were re-checked. The pending waitlist link is now 6.05:1 in light and 7.54:1 in dark.
- **Reviewer:** PASS in round 3. Review file: `docs/reviews/feature-145-student-audit-3.md`. Tester report: `docs/reviews/feature-145-student-audit-3-tester.md`.

## Not verified yet (needs staging, with a real signed-in server)

- A real two-account switch in one browser (for example `plugins-a@example.test`, then `plugins-b@example.test`): B sees and receives nothing of A's, and A gets their account plugins and skills back.
- The `signOut` redirect to `/login` after the clear step.
- The waitlist page's Sign out.
- The chat composer toggle's failure message.
- Real Google, Microsoft, GitHub and Notion sign-ins, and a real computer-folder handle, being forgotten.
- PLUGINS-3 in the real app, including the Android Back gesture.
- Dark theme on the real pages.

Next step: check these on staging after merge.

## Known limit

If the student who signs out still has a second Orbit tab open, that tab keeps its in-memory Google tokens until it is reloaded or closed. A sign-out that reaches other tabs wasn't in scope.

## Human review

No HUMAN REVIEW REQUIRED items. No auth, billing, migration or paid-call files are touched, so this is a safe change and auto-merges after required checks pass.

## Rollback

Revert the squash commit. There's no server or database change. Reverting only brings back the old browser behaviour.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNH49Sh5UECHdpJzqZh
