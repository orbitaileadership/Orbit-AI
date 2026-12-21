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
