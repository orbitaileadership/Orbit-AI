# Feature #145 PR 3 tester report: plugin and connector privacy

Tested commit: `c2c860e` (round 1). Round 2 fixes for the bugs below are on the same branch; see "Round 2 follow-up".

## How it was tested

- A harness built outside the repo renders the real `PluginsPage`, `useExtensions` and `AccountMenu` with real Tailwind, mocked `/api/*` routes and synthetic data. Run in headed Chrome at 375×812 and 1280×800.
- Demo mode only. No live model calls, no Supabase, no real connector sign-ins.
- Targeted unit tests: `lib/browser-data.test.ts`, `lib/plugins/state.test.ts`, `app/api/plugins/read/route.plugins-audit.test.ts` (31 tests, all pass).

## Results

| Check | Result |
|---|---|
| A's tagged data, opened as B | PASS. All of A's data was removed: plugins, personal skill, Zotero, Notion, GitHub (localStorage and sessionStorage, state, return), Google (storage and memory), MSAL keys and cookie, Orbit Helper link, folder approval setting and the IndexedDB folder entry. Zero PUTs to `/api/extensions`. |
| Untagged data (saved before this release), opened as B | PASS. Same as above. |
| A opens the app again (same owner) | PASS. Everything kept. |
| Sign out from the account menu and from Settings > Account | PASS. Every plugin and connector key cleared. |
| Sign out when storage throws or IndexedDB hangs | PASS. The sign-out action still runs, after about 1.6 s. An MSAL clear that never finishes is covered by a unit test only. |
| Failed saves (PUT 500 and offline) | PASS. The message "Couldn't save that change. Check your connection and try again." appears, the change is rolled back, no false "installed"/"saved" toast. Skill text stays in the form. Retry works. The alert sits inside the sheet; contrast about 6:1. |
| `/api/plugins/read` with `x-file-name: %E0%A4%A` | PASS. 400 `{"error":"bad_name"}` signed in; 401 signed out. |
| PLUGINS-3 (sheet won't reopen after Escape) | **Not reproduced.** 5 close methods (Escape, double Escape, ✕, backdrop, script close) × 4 sheets (plugin, "Soon" plugin, skill, Connections) × 2 sizes, plus 12-step open/close cycles. Every sheet reopened. **PLUGINS-3 stays open**; no fix was guessed. |

## Bugs found (round 1)

1. Double-clicking Create skill on a slow save made two personal skills.
2. Installing Zotero with the row "+" (and the GitHub/pop-up path when sign-in failed) rolled back a failed save with no message.
3. After a failed Install/Uninstall in a sheet, focus was left on the page body.

## Round 2 follow-up (updater, same harness, phone size)

- Zotero row "+" with PUT 500: the sheet shows the alert and focus moves to it.
- Failed Install in the Wikipedia sheet: one PUT for a double click; focus on the alert.
- Failed Uninstall: the button is disabled while saving; focus on the alert; the plugin stays installed. A click after the button comes back is a new attempt (a retry), not a double send.
- Create skill double click plus Enter: one PUT, one skill.
- Account-menu Sign out: disabled with `aria-busy` while clearing; the sign-out action ran once after the 1.5 s limit with IndexedDB hanging.

The tester should confirm these round 2 fixes in their next run.

## Round 2 (student-tester, commit 99aabee)

Same mocked-route harness with real Tailwind, headed Chrome, 375×812 and 1280×800, provider and Supabase variables unset, `LIVE_MODELS=off`. No database, no live calls.

Result: 2 bugs found (both minor). Round 1's three bugs are fixed.

- **Round 1 bug 1 (double Create skill): fixed.** A double click and five quick Enters each send one PUT and make one skill, with a 1.2 s save that succeeds or fails. Same for Save (edit), Delete, plugin Install/Uninstall/"Use in chats", and built-in skill Install/Uninstall/toggle: 1 PUT every time, and the control is disabled while saving.
- **Round 1 bug 2 (silent Zotero failure): fixed.** Zotero "+" with PUT 500, a network abort, browser offline mode, or a slow 500: the sheet opens with the alert and focus on it, and Zotero isn't installed. Closing and reopening shows no stale alert. A slow successful save shows no alert and installs Zotero. The GitHub/pop-up path wasn't run (not configured here).
- **Round 1 bug 3 (focus on body after a failure): fixed.** After every failed save above, focus is on the `role=alert` inside the sheet.
- **Sign-out pending look.** Menu and Settings are disabled with `aria-busy`; a second click while pending doesn't start a second sign-out. Pending text contrast is 4.84:1 (light) and 5.97:1 (dark), measured on the hover background. The waitlist `SignOutForm` (rendered in the harness inside `AuthShell`) falls below 4.5:1 while pending; see bug B.
- **Privacy regression pass: pass.** A→B tagged and untagged: nothing of A's shown or kept, 0 PUTs. A→A: kept. Menu and Settings sign-out clear every listed key, IndexedDB and the MSAL cookie. Sign-out still runs if storage throws or IndexedDB hangs (about 1.6 s). Vitest: browser-data, plugins/state, plugins/read and extensions: 40/40 pass.

### Round 2 bugs

**A. Double-clicking Uninstall in a plugin sheet closes the sheet, and a failed save then says nothing (minor).** Both sizes. `components/plugins-page.tsx` `PluginSheet` Uninstall plus the `Sheet` backdrop click.
1. Install Wikipedia.
2. Make PUT `/api/extensions` slow and failing (1.2 s, then 500).
3. Open Wikipedia and double-click Uninstall.

Expected: the sheet stays open and shows the alert.
Actual: the first click removes Uninstall and "Use in chats" at once, so the sheet gets shorter and the second click lands on the backdrop, which closes the sheet. The save then fails and is rolled back with no alert and no toast. Wikipedia stays installed, but the student has seen the sheet close as if it worked. A single click, or Enter spam, shows the alert correctly.

**B. Waitlist Sign out text is too faint while pending (minor).** `components/sign-out-form.tsx` `SignOutButton` with `linkButtonClass` (`text-brand`, opacity 0.6 when disabled). It measures 2.78:1 on white (light) and 3.32:1 on #0a0a0a (dark), against the 4.5:1 target. WCAG exempts disabled controls, but the feature brief asks for 4.5:1. Note also that the class string carries both `disabled:opacity-45` and `disabled:opacity-60`; 0.6 was the one applied.

Minor note, not a regression from main: after a successful keyboard Install, or a "Use in chats" toggle with Space, focus drops to the page body, because the focused control is disabled or replaced while saving.

Harness: /tmp/claude-0/s/050387677479/scratchpad/tester/ (`round2.mjs`, `uninst2.mjs`, `r2misc.mjs`, `waitlist.mjs`), outside the repo.

## Round 3 (student-tester, commit ffc9f30)

Same harness and rules as round 2 (real Tailwind, headed Chrome, 375×812 and 1280×800, provider and Supabase variables unset, `LIVE_MODELS=off`, no dev server or database).

Result: no bugs found. Round 2's bugs A and B are fixed.

- **Bug A: fixed.** Double-click Uninstall with a slow failing save (two real mouse clicks 60 ms apart, and a Playwright double click): 1 PUT, the sheet stays open, the alert shows and takes focus, and Wikipedia stays installed. After the save, a backdrop click closes the sheet again.
- **✕ during a slow failing save:** for plugin Uninstall, plugin Install, Create skill and Delete skill, the sheet closes, then the "Couldn't save that change…" toast appears, after 1 PUT.
- **Escape during a save:** one Escape is ignored, a backdrop click is ignored, and once the save ends Escape closes the sheet and it reopens. Three Escapes in a row do close the sheet. That is Chrome's own rule: a repeated Escape with no click in between can't be cancelled, the same as `course-hub.tsx` notes. The result is still reported: on a failure the toast appears; on success nothing is lost. Not a bug.
- **Bug B: fixed.** Waitlist `SignOutForm`, account menu and Settings, in light and dark: "Signing out…" with `aria-disabled` and `aria-busy`, not `disabled`, at opacity 1. Contrast while pending, off hover:

  | Button | Light | Dark |
  |---|---|---|
  | Waitlist | 6.05:1 | 7.54:1 |
  | Account menu | 17.37:1 | 16.33:1 |
  | Settings | 18.64:1 | 17.95:1 |

  A click, a double click and five quick Enters each give exactly 1 sign-out call.
- **Regression pass: pass.**
  - A failed row "+" install shows the toast and rolls back.
  - A failed sheet Install shows the alert with focus on it.
  - A double Create skill plus Enter gives 1 PUT and 1 skill.
  - A→B tagged and untagged: nothing of A's shown or kept, 0 PUTs. A→A is kept.
  - Vitest (browser-data, plugins/state, plugins/read, extensions): 40/40.

Harness scripts: /tmp/claude-0/s/050387677479/scratchpad/tester/round3.mjs and r3signout.mjs, outside the repo.

## Awaiting validation

These need a real signed-in server (staging) and were not checked here:

- The real two-account switch in one browser (for example `plugins-a@example.test` then `plugins-b@example.test`): B sees and receives nothing of A's; A gets their account plugins and skills back.
- The `signOut` redirect to `/login` through `clearingFirst`.
- The waitlist page's `SignOutForm`.
- The composer plugin toggle's failure message (`alertLine`).
- Real Google, Microsoft (MSAL), GitHub and Notion sign-ins, and a real folder handle.
- Android Back gesture for PLUGINS-3.
- Dark theme.

Not checked: a second open tab of the signed-out student keeps its in-memory Google tokens until it reloads (known limit).
