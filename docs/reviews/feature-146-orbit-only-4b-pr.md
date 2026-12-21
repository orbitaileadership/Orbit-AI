Part of #146

Addresses #145 audit items PLUGINS-5, PLUGINS-9, PLUGINS-10 and PLUGINS-11 (#145 stays open). PR 4 was split on December 20 (issue comment): this is 4b, plugins, settings and dialogs. 4a is courses, quizzes and calendar.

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

Round 4 (docs only), after merging main (`b14eb5a`, #145 PR 4), `LIVE_MODELS=off`:
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 175 files, 1,770 passed, 3 expected failures (the same 3 as main; this PR adds none). New: `components/plugins-page.simplify.test.tsx` (Add menu Escape, outside press, focus out and focus return; GitHub sentence count with and without sign-in; Soon name and size classes; no school named in the catalog; sheet focus return; hint contrast class) and `components/settings-dialog.test.tsx` (Folders tab wording, Billing text with prices closed, disclosure markers, Settings focus target including an off-screen opener and off-screen account button, phone strip scrolling); Add > Create skill focus return
- `npm run build`: passed
- Phone (375×812, touch) and desktop (1280×800), light and dark, headless Chromium, local Supabase, two synthetic accounts, no live model calls (`docs/reviews/feature-146-orbit-only-4b-tester.md`):
  - Round 1 (`b5565a3`): 7 minor bugs, none a blocker: Billing said "Both plans" with the second plan hidden; Settings > Courses listed folders and pointed to a "New course" button that isn't there; Tab in the phone strip landed on tabs mostly off screen; focus didn't go back to the opener after closing; some text was under 4.5:1 in the ChatGPT theme; the closed price and budget sections no longer looked tappable; one "Western" was left in the composer's app list. Bugs 1–4 and 6 and the Add menu hint contrast were fixed in round 1; the older `ink-subtle` text and the composer's "Western" are outside this PR (see below).
  - Round 2 (`1e6a5b1`): 2 minor focus bugs. Add > Create skill left focus on the page body after its sheet closed; on a phone, closing Settings put focus on a button in the slid-away sidebar. Both fixed in round 3.
  - Round 3 (`cccbc91`): both fixed. Closing Settings lands on a visible control with a 2 px ring (phone "Open menu", desktop "Account and settings" or "Usage & limits"); Add > Create skill returns to Add; every plugin, skill and Connections sheet returns to its opener; the busy lock holds. Folders wording and search, Billing text, chevrons, contrast (Add menu hint at least 5.27:1 in all 5 themes), no sideways scroll, account menu, signed-out (307 to `/login`, 401 from the APIs) and two-account isolation all pass. One pre-existing bug left for #145: R3-1, below.

## Reviewer

Rounds 1–3: CHANGES_REQUESTED (focus return, wording, and in round 3 this description's first line); each list fixed and retested. Final verdict: see `docs/reviews/feature-146-orbit-only-4b.md`.

## Human review

None expected. No auth, billing, `config/`, `app/api`, migrations or paid model calls changed. Payments stay off.

## Known, not fixed here

- Older text under 4.5:1 in the ChatGPT (openai) theme, from `ink-subtle`: the plugin sheet "Try asking" heading and permissions line, Archived chats' "No archived chats.", the GitHub, Zotero and YouTube dialogs. They predate this PR and PR 10 removes the per-AI themes.
- Tools > Add from apps dialogs still drop focus on close; their state is in `app/chat/chat-app.tsx` and `components/tools-menu.tsx` (PR 3 and #145).
- `app/chat/chat-app.tsx:697` still says "Western or personal files" (PR 3's file).
- R3-1, phone: Shift+Tab from the visible "Open menu" goes to the account button in the slid-away sidebar, off screen (same as PR 3's R4-1). Fixing it needs `app/chat/chat-app.tsx` and `components/orbit-chat.tsx`. Left for #145.
- The phone Plugins page has no app switcher (back to Orbit takes Back, or Open menu > New chat > "Orbit mode"). On the Orbit screen, the account menu's Settings doesn't close the phone sidebar (`app/chat/chat-app.tsx:1483`). The Tools button is 36 px tall and the account menu items are 40 px. None of these files changed here; left for #145.
- For #145: some other unchanged controls under 44 px, accented plugin search, duplicate SKILL.md upload. `DELETE /api/memories/<another student's id>` returns 200: nothing is deleted, because the route deletes through the signed-in student's RLS-scoped client, and the same reply for "missing" and "not yours" reveals nothing. This is RLS-safe wording and idempotency, not an isolation problem.

## Not verified yet

- Real phones, signed-in staging, and connected Google, Microsoft or GitHub accounts.

## Rollback

Revert this PR. No data or settings are affected.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
