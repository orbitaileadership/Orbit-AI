Part of #146

Fixes #145 PLUGINS-5, PLUGINS-9, PLUGINS-10 and PLUGINS-11. PR 4 was split on December 20 (issue comment): this is 4b, plugins, settings and dialogs. 4a is courses, quizzes and calendar.

## What students can now do

- Close the Plugins page's Add menu with Escape, by tapping outside it, or by tabbing away. It also works with the arrow keys.
- Read GitHub's sign-in note once instead of twice.
- Tap a bigger "Soon" button on plugins that aren't ready yet. Screen readers say the plugin isn't available yet.
- Read Outlook and OneDrive descriptions that fit any school ("school or work account") instead of naming Western.
- Tap Settings and dialog buttons that are at least 44 px on a phone, and see the current Settings section in the phone tab strip.

## What changed

**Plugins** (`components/plugins-page.tsx`, `lib/plugins/catalog.ts`)
- Add menu: document listeners for Escape (focus back on Add), outside pointer press and focus leaving; arrow, Home and End keys; first item focused on open. It no longer closes on mouse leave.
- GitHub sheet: the "Public repositories already work without connecting" note shows only when GitHub sign-in is set up; when it isn't, the sign-in area says it once. The GitHub description drops its own copy of that sentence.
- "Soon": at least 44×44 px, 16px text, `ink-muted` on a stronger border, accessible name "<plugin> isn't available yet — see details". Opens the same sheet.
- Bigger targets: Connections, Add, menu items, Install (+), Installed (✓), sheet ✕, and Connect/Disconnect in Connections.
- Catalog copy only: Outlook tagline, description and one example, and OneDrive's description. No id, scope, auth, permission, action or model-facing text changed.

**Settings** (`components/settings-dialog.tsx`)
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
| Settings > Billing | Yearly and Regular prices | always shown | closed "Yearly and Regular prices" section |
| Settings > Usage | How your budget works | closed section | unchanged (bigger summary) |
| Settings > Memory, Courses | Add, Delete, Delete all, Edit | small buttons | 44 px |
| Dialogs | Close ✕ | about 28–40 px | 44 px |

No action was removed.

## How it was tested

- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 162 files, 1,630 passed, 8 expected failures (unchanged count). New: `components/plugins-page.simplify.test.tsx` (Add menu Escape, outside press, focus out and focus return; GitHub sentence count with and without sign-in; Soon name and size classes; no school named in the catalog)
- `npm run build`: passed
- Phone (375×812) and desktop (1280×800): _to be filled in from the tester report_ (`docs/reviews/feature-146-orbit-only-4b-tester.md`)

## Reviewer

_To be filled in_: `docs/reviews/feature-146-orbit-only-4b.md`

## Human review

None expected. No auth, billing, `config/`, `app/api`, migrations or paid model calls changed. Payments stay off.

## Not verified yet

- Real phones, signed-in staging, and connected Google, Microsoft or GitHub accounts.

## Rollback

Revert this PR. No data or settings are affected.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
