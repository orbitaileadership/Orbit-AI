Part of #146

Fixes #145 PLUGINS-5, PLUGINS-9, PLUGINS-10 and PLUGINS-11. PR 4 was split on December 20 (issue comment): this is 4b, plugins, settings and dialogs. 4a is courses, quizzes and calendar.

## What students can now do

- Close the Plugins page's Add menu with Escape, by tapping outside it, or by tabbing away. It also works with the arrow keys.
- Read GitHub's sign-in note once instead of twice.
- Tap a bigger "Soon" button on plugins that aren't ready yet. Screen readers say the plugin isn't available yet.
- Read Outlook and OneDrive descriptions that fit any school ("school or work account") instead of naming Western.
- Tap Settings and dialog buttons that are at least 44 px on a phone, and see the current Settings section in the phone tab strip. Tabbing through that strip on a phone keeps the focused section fully on screen.
- Find their folders' instructions under Settings > Folders, which now says what it lists and how to add a folder (sidebar > Folders > New folder).
- See that "How your budget works" and "Yearly and Regular prices" open (each has an arrow), and read Billing text that is true with the prices closed.
- Keep their place with a keyboard: closing a plugin sheet or Settings puts focus back on the button that opened it (the Add button for Add > Create skill). On a phone, where the sidebar has slid away, closing Settings focuses the visible menu button instead of a hidden one.

## What changed

**Plugins** (`components/plugins-page.tsx`, `lib/plugins/catalog.ts`)
- Add menu: document listeners for Escape (focus back on Add), outside pointer press and focus leaving; arrow, Home and End keys; first item focused on open. It no longer closes on mouse leave.
- GitHub sheet: the "Public repositories already work without connecting" note shows only when GitHub sign-in is set up; when it isn't, the sign-in area says it once. The GitHub description drops its own copy of that sentence.
- "Soon": at least 44×44 px, 16px text, `ink-muted` on a stronger border, accessible name "<plugin> isn't available yet — see details". Opens the same sheet.
- Bigger targets: Connections, Add, menu items, Install (+), Installed (✓), sheet ✕, and Connect/Disconnect in Connections.
- Add menu hints use `ink-muted` (at least 4.5:1 on the resting and focused background in every theme).
- Sheets remember what had focus when they opened and put it back when they close by ✕, Escape or an outside tap. Add > Create skill moves focus to the Add button before the menu closes, so its sheet returns there.
- Catalog copy only: Outlook tagline, description and one example, and OneDrive's description. No id, scope, auth, permission, action or model-facing text changed.

**Settings** (`components/settings-dialog.tsx`, `components/account-menu.tsx`)
- The "courses" tab is labelled Folders and titled "Folder instructions", because it lists folders; its empty state says "To add one, open Folders in the sidebar and choose New folder." The tab key and props are unchanged and searching "course" still finds it. Profile's note says folder and course instructions win.
- Billing says "Every paid plan includes…" (was "Both plans", with the second plan hidden), and the yearly line inside the closed section names the Student plan.
- Both closed sections show a chevron that turns when open; the summary stays 44 px.
- Focusing an item in the phone strip scrolls it fully into view.
- Closing Settings returns focus to its opener when it is on screen; otherwise to the visible "Open menu" button (phone, sidebar slid away), then a visible account menu button. The account menu focuses its button before opening Settings.
- Settings starts on the requested tab on first render (it already switched to it in an effect).
- 44 px on phones for section buttons, search, close, segmented choices, Save, Add, memory Delete and Delete all, course Edit, Try again and "How your budget works".
- The phone section strip scrolls the current section into view. A long email wraps.
- Billing: yearly and Regular prices are in a closed "Yearly and Regular prices" section. Same `ECONOMICS` values; Subscribe stays disabled ("Coming soon"), and Payments still says students won't be charged.

**Dialogs, style only** (`search-chats`, `archived-chats`, `github-dialog`, `mail-dialog`, `onedrive-dialog`, `connector-dialogs`, `project-dialog`)
- ✕ is 44×44 px. Project "Add files" and the mail 7/14/30 days buttons are 44 px tall, and the day buttons wrap if needed. No connector or folder calls, consent steps or limits changed.

**Docs**: `docs/STUDENT_FEATURE_AUDIT.md` marks PLUGINS-5, 9, 10 and 11 fixed here (PLUGINS-7 stays open); the feature handoff has a "PR 4b" section.

## Before and after: actions

| Screen | Action | Before | After |
|---|---|---|---|
| Plugins | Plugins / Skills tabs, search | top bar, page | unchanged |
| Plugins | Connections | gear, 40 px | gear, 44 px |
| Plugins | Add > Create skill, Upload skill | menu, closed only on mouse leave or choosing | same items; closes on Escape, outside tap, Tab out, choosing |
| Plugins | Install (+), Installed (✓) | 40 px | 44 px |
| Plugins | Soon | 54×26 px, 12px text | at least 44×44 px, 16px, named |
| Plugin sheet | Install, Connect, Disconnect, Choose repositories, Use in chats, Try asking, Uninstall | sheet | unchanged |
| Plugin sheet | Close | ✕ about 32 px, Escape, outside tap | ✕ 44 px, Escape, outside tap (still ignored while saving) |
| Connections sheet | Connect, Disconnect | about 36 px | 44 px |
| Skill sheet | Create, Save, Delete, Install, Use in chats, Uninstall | sheet | unchanged |
| Settings | Every section, search, close | strip, 40 px on phones | 44 px; current section kept in view |
| Settings > Billing | Yearly and Regular prices | always shown | closed "Yearly and Regular prices" section, with an arrow |
| Settings > Courses | Folder instructions, Edit | "Course instructions", pointed to a "New course" button that isn't in the sidebar | "Folders" / "Folder instructions", points to sidebar > Folders > New folder |
| Settings > Usage | How your budget works | closed section | unchanged (bigger summary) |
| Settings > Memory, Courses | Add, Delete, Delete all, Edit | small buttons | 44 px |
| Dialogs | Close ✕ | about 28–40 px | 44 px |

No action was removed.

## How it was tested

Round 3, after merging main (`d2607f7`, PR 3), `LIVE_MODELS=off`:
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 174 files, 1,745 passed, 5 expected failures (same as main; this PR adds none). New: `components/plugins-page.simplify.test.tsx` (Add menu Escape, outside press, focus out and focus return; GitHub sentence count with and without sign-in; Soon name and size classes; no school named in the catalog; sheet focus return; hint contrast class) and `components/settings-dialog.test.tsx` (Folders tab wording, Billing text with prices closed, disclosure markers, Settings focus target including an off-screen opener and off-screen account button, phone strip scrolling); Add > Create skill focus return
- `npm run build`: passed
- Phone (375×812) and desktop (1280×800): _to be filled in from the tester report_ (`docs/reviews/feature-146-orbit-only-4b-tester.md`)

## Reviewer

_To be filled in_: `docs/reviews/feature-146-orbit-only-4b.md`

## Human review

None expected. No auth, billing, `config/`, `app/api`, migrations or paid model calls changed. Payments stay off.

## Known, not fixed here

- Older text under 4.5:1 in the ChatGPT (openai) theme, from `ink-subtle`: the plugin sheet "Try asking" heading and permissions line, Archived chats' "No archived chats.", the GitHub, Zotero and YouTube dialogs. They predate this PR and PR 10 removes the per-AI themes.
- Tools > Add from apps dialogs still drop focus on close; their state is in `app/chat/chat-app.tsx` and `components/tools-menu.tsx` (PR 3 and #145).
- `app/chat/chat-app.tsx:697` still says "Western or personal files" (PR 3's file).
- For #145: some unchanged controls under 44 px, accented plugin search, duplicate SKILL.md upload. `DELETE /api/memories/<another student's id>` returns 200: nothing is deleted, because the route deletes through the signed-in student's RLS-scoped client, and the same reply for "missing" and "not yours" reveals nothing. This is RLS-safe wording and idempotency, not an isolation problem.

## Not verified yet

- Real phones, signed-in staging, and connected Google, Microsoft or GitHub accounts.

## Rollback

Revert this PR. No data or settings are affected.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
