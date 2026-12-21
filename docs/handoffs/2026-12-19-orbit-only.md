# Task handoff — Orbit-only app (#146)

- Date / owner: updated December 21, 2026 / Noah (feature session builds it)
- Status: PR 1 (written plan) merged as #149. PR 2 (new look) merged as #150. PR 3 in progress in another worktree. PR 4a (courses, quizzes, calendar) on `feature/146-orbit-only-4a`: reviewer PASS in round 3 (`a8f3cbe`), up to date with `origin/main` `13efd4d` (includes PR 5); PR opened into main with auto-merge on (safe change, no `needs-human`). PR description: [PR 4a](../reviews/feature-146-orbit-only-4a-pr.md). PRs 4b–11 not started
- Task and acceptance criteria: issue #146. Checklists: [PR 1](../reviews/feature-146-orbit-only-1.md), [PR 2](../reviews/feature-146-orbit-only-2.md)
- Repository / branch / exact commit or PR: PR 2 is `feature/146-orbit-only-2`; reviewed code at `d85c629`, up to date with main at `138d784`. Find it with `gh pr list --head feature/146-orbit-only-2 --state all`
- Working tree: clean after this commit
- What changed and why (brief):
  - PR 1: [docs/ORBIT_TOOLS_PLAN.md](../ORBIT_TOOLS_PLAN.md), the plan for moving every tool into Orbit before the four AIs are removed
  - PR 2: no student text under 16px, black and white colours with a blue accent, and a fixed Orbit graphic that matches the logo
  - PR 4a: one New course button, course tabs Overview / Assignments / Quiz / Details that fit on a phone, a phone month view with dots and a count per day and a day list with full titles, course colours only on calendar events, calendar connect/export in a closed section, and fixes for #145 COURSE-2, COURSE-4 and COURSE-8. Checklist: [PR 4a](../reviews/feature-146-orbit-only-4a.md)
- Important decisions and their approval source: see "Decisions" below
- Relevant source files / documents / service records: `app/globals.css`, `app/design-tokens.test.ts`, `components/orbit-hero.tsx`, and the files cited in the plan
- Checks actually run and results; distinguish synthetic/local from live: see "Checks" below. No live model calls
- Database state: no migration. None needed for PRs 2–10
- Release state: PR 4a not deployed. It deploys when auto-merge merges it into main after required checks pass
- Known risks or unverified behavior:
  - PR 2: not tried on real phones, with live-model flashcards or with connected accounts. The dangerous folder action button was checked with a test button, not the real card
  - Plan: costs are estimates. Answer quality with tools, real costs, the Google key and the Wolfram price are untested
- Rollback/recovery: revert the PR (for PR 4a, revert its squash commit on main). No data or settings are affected
- Next action and owner:
  - Feature session: confirm PR 4a merges once required checks pass, tick PR 4a in #146, check Courses and Calendar on the Vercel deploy at phone and desktop size, then continue with PR 4b (and PR 3 in its own worktree)
  - Owner of the next course PR: the offline-first-load empty state and the rest of COURSE-3 (uploads, quizzes) in "Left for later"
  - Noah: answer section 14 of the plan. Item 5 is needed before PR 6 is approved, the rest before PR 10
  - Later, outside feature PRs: add the approved plan and the 16px minimum to `docs/CURRENT_STATE.md` and `docs/DECISIONS.md`
- Authorization still needed: Noah or Jake approval for PRs 6–11

## Why the Orbit graphic looked broken (PR 2)

It was allowed to shrink inside a column layout. Everything in it is absolutely positioned, so nothing held its height open. At 375×600 it measured 168×106, and at 1280×500 only 168×2. The logos then sat outside its box and the scroll area cut them off. It now never shrinks, every logo stays inside its box through a full turn, and short windows scroll to the top.

## Decisions

PR 1 recommends (1) one AI per tool question, (2) sharing the existing chat engine through `lib/chat/turn.ts`, (3) no change to any limit, price or model ID, and (4) no migrations.

PR 2 (feature session; Noah or Jake can overrule):

- `text-xs` and `text-sm` are now 16px, so no class names had to change.
- The Small text setting is gone, because it would go under 16px. A saved "small" loads as Medium.
- Course badges count as text and must be 16px. This overrules the first checklist. File tiles show an icon instead of letters.
- The four AIs keep their own chat colours until PR 10 removes them.
- `app/design-tokens.test.ts` fails if small text or weak default colours come back.

PR 4a (feature session; Noah or Jake can overrule):

- The one New course button stays in the course sidebar, so `components/settings-dialog.tsx` ('Create one with "New course" in the sidebar') stays true. On phone it shows above the hub pages (Dashboard, Calendar, All courses) with the drawer closed; on a course page it is in the drawer.
- Tab ids changed with their labels (`Overview`, `Assignments`, `Quiz`, `Details`). They live only in `components/course-workspace.tsx` and `components/course-hub.tsx`; `app/chat/chat-app.tsx` is untouched.
- The Assignments tab's heading and buttons say "Assignments" ("Manage assignments", "Search assignments") instead of "Graded sections".
- Calendar connect (Google, Outlook / Teams) and `.ics` export moved into a closed "Connect or export" section. Saved quiz "Open" became a secondary button so Start is the one main action on Quiz.
- The "Coming up" dashboard panel's top line uses `--line-strong` instead of a chart colour, to keep the page black, white and blue.
- Confirm checks the draft in the browser first (`lib/courses/draft-check.ts`, same rules as the server for name, item titles and dates). The server check is unchanged.
- No new design tokens. Three raw hex colours in `components/course-workspace-revamp.css` were swapped for existing tokens.
- #145 COURSE-3 ("Failed to fetch") is partly fixed in 4a, though the first checklist listed it as out of scope. The tester hit it on 4a's own save paths and the audit already said "Fix: PR 4", so it is a small scope change the feature needs (AGENTS.md, Features step 7; reviewer agreed in round 1; noted on the issue). Course and calendar requests now share one message in `lib/courses/network.ts`, which archive and delete also use. Uploads and quizzes still show the raw error; they are listed in the audit.
- The disabled Connect Google and Connect Outlook buttons stay at 3.67:1 (light). WCAG 1.4.3 exempts text in inactive controls, they look disabled and carry a "not configured" title, and they were like this before 4a. The reviewer agreed.
- A failed background reload of the course list no longer replaces an error already showing, so a failed save offline keeps "…so nothing was saved…" (tester bug R2-1). The choice is made by `reloadError` in `lib/courses/network.ts`; a first load that fails on its own still shows its message.
- The revised-syllabus dialog offers "Edit course details instead" (opens Edit course for that course) in place of "Enter course manually instead", so updating a course can't start a second one.

## Left for later

| Item | Where |
|---|---|
| Layout clean-up, "Failed to fetch" message, send error off screen on short phones | PR 3 |
| "Failed to fetch" on uploads and quizzes (#145 COURSE-3, rest of it) | Later course PR |
| Course "…" menu has `role="menu"` without arrow keys | PR 4b or later |
| Offline first load of Courses shows the "Your semester starts here… add your first one" empty state under the offline alert (`components/course-hub.tsx`, `HubEmpty`; already on `main`). A student could think their courses are gone and make duplicates. Fix: a "Courses couldn't load" state with Reload, like the Quiz tab's, while the list failed to load. In the #145 audit under COURSE-3 | Later course PR (PR 4b or after) |
| Phone month view shows two letters per event, green course colours | Fixed in PR 4a |
| Settings wording that points to "New course" | Check in PR 4b (still true after 4a) |
| Weak grey text in the old AI themes (about 3.1 to 3.6 in light) | PR 10 |
| Two small sizes in `app/signup/registration-form.tsx`, one in `components/auth-ui.tsx` (10–11px) | PR 11, needs human review |
| Chat "…" menu cut off in the sidebar | #145, CHAT-3 |
| Long unbroken course item title in the chat course chip scrolls sideways at 375 (`components/orbit-chat.tsx`, predates 4a) | Fixed in PR 3 |

## Checks

PR 4a final, at the reviewed code (`a8f3cbe`, up to date with `origin/main` `13efd4d`), run locally on December 21, 2026, live models off (`safe-env.sh`):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 165 files, 1,662 tests passed. 8 more are expected failures from #145's bug audit (9 → 8 comes from `main`, where PLUGINS-6 was fixed)
- Tester ([report](../reviews/feature-146-orbit-only-4a-tester.md)): round 1 found 5 minor bugs, all fixed; round 2 found 1 (R2-1, caused by the round 1 fix), fixed; round 3 found none in 4a and noted the pre-existing offline-first-load empty state (in "Left for later"). Phone 375×812 and desktop 1280×800, light and dark, offline, signed out, a second synthetic account
- Reviewer ([review](../reviews/feature-146-orbit-only-4a.md)): CHANGES_REQUESTED in rounds 1 and 2, PASS in round 3. No human review required
- Not verified: live-model paths (syllabus review and confirm, Check source, revision comparison, real quiz cards), Google and Outlook connect, real iOS and Android phones, staging and production after deploy

PR 4a round 2 fix, after merging `origin/main` (with PR 5), run locally on December 21, 2026, live models off (`safe-env.sh`):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 165 files, 1,662 tests passed. 8 more are expected failures from #145's bug audit
- Browser retest of bug R2-1 (New course and Edit course offline at 375 and 1280): passed in tester round 3

PR 4a round 1 fixes, run locally on December 21, 2026, live models off (`safe-env.sh`):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 162 files, 1,615 tests passed. 9 more are expected failures from #145's bug audit
- Browser retest of the five tester bugs: done in tester round 2 (four fixed; bug 2 led to R2-1)

PR 4a, run locally on December 21, 2026 before the tester and reviewer, live models off (shell variables removed with the scratch `safe-env.sh` wrapper):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 161 files, 1,605 tests passed. 9 more are expected failures from #145's bug audit
- Browser checks at 375×812 and 1280×800: tester round 1 (5 minor bugs)

PR 2, run locally on December 20, 2026 at `d85c629`, live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 158 files, 1,575 tests passed. 9 more are expected failures from #145's bug audit
- Tester: 12 bugs in round 1. The 9 assigned to this PR are fixed and retested; 3 are in the table above. No new bugs in round 2 ([report](../reviews/feature-146-orbit-only-2-tester.md))
- Reviewer: changes requested in round 1 (2 small fixes), PASS in round 2

PR 1, run locally on December 19, 2026:

- Lint, typecheck and build passed. `npm test`: 156 files, 1,558 tests passed, 9 expected failures
- Tester's fact check: 15 problems found and fixed ([report](../reviews/feature-146-orbit-only-1-tester.md))
- Reviewer: changes requested in round 1 (8 problems, all fixed), PASS in round 2

## PR 5: new home page

- Branch `feature/146-orbit-only-5`, from main at `8f471f2`. Checklist: [feature-146-orbit-only-5.md](../reviews/feature-146-orbit-only-5.md). Status: reviewer PASS in round 2 (commit `3c6cc59`); merged with `origin/main` `90f7de4`; PR opened into main with auto-merge on (safe change, no `needs-human`)
- What changed: `components/landing-page.tsx` (headline "Four leading AIs. One $30 plan." from `ECONOMICS`, student-plan/CAD/not-open line, Orbit graphic, Orbit chat preview, three benefits limited to what Orbit does today, provider non-affiliation line), `components/pricing.tsx` (wording only; trial length from config; monthly usage stated), `docs/PUBLIC_LANDING.md` (dated note), new `components/landing-page.test.tsx`
- Decisions (feature session; Noah or Jake can overrule): the provider logo row under the hero is dropped, because the Orbit graphic already shows the four logos; providers are named in the sub-line and the disclaimer. The hero small print adds "Access is subject to availability" so it doesn't promise instant access
- Checks, run locally on December 21, 2026 after merging `origin/main` `90f7de4`, live models off (`safe-env.sh`): lint, typecheck, build passed; `npm test` 161 files, 1,620 passed, 8 expected failures
- Tester ([report](../reviews/feature-146-orbit-only-5-tester.md)): round 1 at `d3a5e05` found 2 minor bugs (phone tap targets under 44px on the logo and footer links; hero hidden at first with Settings → Motion "Reduced"), both fixed in fix round 1; round 2 at `636daac` found no bugs. Phone 375×812 and desktop 1280×800, light and dark, both email modes, reduced motion (system and Settings), JavaScript off, keyboard pass, 16px text sweep
- Reviewer ([review](../reviews/feature-146-orbit-only-5.md)): round 1 CHANGES_REQUESTED (items 1–7, all fixed), round 2 PASS. No human review required: no auth, sign-up, billing, migration or paid-call file changed; the import from `lib/auth/eligibility.ts` is read-only
- Fix round 1 (reviewer round 1 items 1–7, feature-session decisions; Noah or Jake can overrule):
  - Home logo and footer links are at least 44px tall on phones (`inline-flex min-h-11 items-center`)
  - Settings → Motion "Reduced" now also sets `animation-delay: 0s` in the shared `:root[data-motion="reduced"]` rule in `app/globals.css`, so the hero no longer starts hidden. One-rule change outside the landing CSS, matching what the system setting already does
  - The school strip's email line follows `schoolEmailsOnly()` (imported from `lib/auth/eligibility.ts`, which is not edited): by default "a listed school needs that school's email; Other school takes any email"; with `SCHOOL_EMAILS_ONLY=on`, "Other school needs a school email from any university or college". Replaces the false "Any other email works too"
  - The Student card's repeated "For students" badge is dropped (no new claim about who qualifies)
  - Pricing intro says prices are in Canadian dollars and AI usage is measured in US dollars; the trial line reads "US$3 of AI usage in total" (from `ECONOMICS.trialAllowanceUsdMicros`)
  - The exchange-rate jargon is replaced by "Your monthly usage is CAD $20 converted to US dollars at the current exchange rate" (amount from config); "Access is subject to availability" now appears once, in the hero
- Left for PR 11 (risky: login and sign-up): `components/auth-ui.tsx` and the waitlist page still carry the old pitch; with `SCHOOL_EMAILS_ONLY=on`, `/signup` → Other school doesn't say a school email is needed until the student is refused (`app/signup/registration-form.tsx`, tester round 2 note)
- Not yet verified: real phones (checks used browser viewports), a screen reader, staging and production after deploy; Orbit answering in the app (Orbit mode off locally; claims checked against code)
- Database: no migration. Release: not deployed. Rollback: revert the PR
- Next action (feature session): confirm the PR merges once required checks pass, tick PR 5 in #146, check the home page on the Vercel deploy at phone and desktop size, then continue with the next PR. PR 11 owner: pick up the auth-ui/waitlist pitch and the Other-school hint above. Product question for Jake: who qualifies for the Student plan versus Regular; the page doesn't say, and must not invent an answer until Jake decides

## PR 4b

- Date / owner: December 21, 2026 / Noah (feature session builds it)
- Status: round 1 tested (7 minor bugs) and reviewed (CHANGES_REQUESTED, problems 1–6); round 1 fixes committed on the branch with origin/main (`99deaa8`, PR 4a) merged in. Awaiting tester retest and reviewer round 2. Not pushed
- Task and acceptance criteria: issue #146, PR 4b (plugins, settings and dialogs; split decision of December 20). Checklist: [PR 4b](../reviews/feature-146-orbit-only-4b.md)
- Repository / branch: `feature/146-orbit-only-4b` from main `13efd4d`. Find it with `gh pr list --head feature/146-orbit-only-4b --state all`
- What changed and why:
  - Plugins page: the Add menu closes on Escape (focus back on Add), outside taps, Tab out and after choosing; arrow keys move between items (#145 PLUGINS-5). GitHub's sheet mentions public repositories once (PLUGINS-9). "Soon" is a 44×44 px, 16px control named "<plugin> isn't available yet — see details" (PLUGINS-10). Outlook and OneDrive copy says "school or work" instead of Western (PLUGINS-11). Connections, Install, Installed, Add, menu items, sheet ✕ and Connections' Connect/Disconnect are at least 44 px
  - Settings: section strip, search, close, segmented choices, Save, Add, memory Delete, Delete all, course Edit, "How your budget works" and Try again are at least 44 px on phones; the current section scrolls into view in the phone strip; a long email wraps. Billing's yearly and Regular prices moved into a closed "Yearly and Regular prices" section (same `ECONOMICS` values)
  - Dialogs, style only: ✕ in search, archived chats, GitHub, mail, OneDrive and the other connector dialogs is 44×44 px; project "Add files" and the mail day buttons are 44 px tall
  - `docs/STUDENT_FEATURE_AUDIT.md`: PLUGINS-5, 9, 10 and 11 marked fixed in #146 PR 4b. PLUGINS-7 stays open
  - Round 1 fixes (review problems 1–6): Settings' "courses" tab is now labelled Folders, titled "Folder instructions", and its empty state says to open Folders in the sidebar and choose New folder (tab key, props and search unchanged; searching "course" still finds it). Billing says "Every paid plan includes…" so the visible text is true with the prices section closed, and the yearly line names the Student plan. Plugin sheets and Settings return focus to their opener after ✕, Escape or an outside tap/click; Settings opened from the account menu returns to the account menu button. The Add menu hints use `ink-muted`. Both closed sections show a chevron that turns when open. Focusing any item in the phone Settings strip scrolls it fully into view
- Decisions (feature session; Noah or Jake can overrule):
  - GitHub's description no longer says public repositories work without signing in; the sheet says it once, in the sign-in area, whether sign-in is set up or not
  - `PluginSheet` and a small `menuDismissHandlers` helper are exported so they can be tested without a DOM (vitest runs in node)
  - The memory privacy note (what is sent to OpenAI) stays visible rather than moving into a closed section
  - Round 1: Settings starts on the requested tab on first render (it already switched there in an effect), so each tab can be rendered in a node test. Profile's note now says "Folder and course instructions win", since the instructions it means are folder instructions. `account-menu.tsx` focuses its button before opening Settings and marks it `data-account-menu` for the fallback
  - Round 1, left out (reviewer agreed): older `ink-subtle` text under 4.5:1 in the openai theme (plugin sheet "Try asking" and permissions line, Archived chats empty state, GitHub, Zotero and YouTube dialogs; PR 10 removes the per-AI themes); focus return for Tools > Add from apps dialogs (state in `chat-app.tsx`/`tools-menu.tsx`); `app/chat/chat-app.tsx:697` "Western or personal files" (PR 3's file)
- Not touched: PR 3 and 4a files, `tools-menu.tsx`, `lib/connectors`, `lib/folder`, `lib/import`, `lib/plugins/state.ts`, `lib/browser-data.ts`, sign-out wiring, the sheet busy lock and failed-save alert, `app/api`, `config`, `lib/billing`, auth, migrations
- Checks (local, `LIVE_MODELS=off`, December 21): round 0 lint, typecheck and build passed; `npm test` 162 files, 1,630 passed, 8 expected failures. Round 1 (after merging main): lint, typecheck and build passed; `npm test` 170 files, 1,716 passed, 5 expected failures (main is at 5 since PR 4a; this PR adds none). Phone and desktop: tester round 1 in `docs/reviews/feature-146-orbit-only-4b-tester.md`; retest of the round 1 fixes still to run
- Database state: no migration
- Release state: not deployed
- Known risks: focus return and the phone strip scrolling are unit-tested as helpers only (vitest has no DOM) until the tester re-measures them in a browser. Older low-contrast `ink-subtle` text in the openai theme remains (listed above)
- Rollback: revert the PR. No data is affected
- Next action and owner: tester retests round 1 fixes at 375×812 and 1280×800 (focused element after each close, strip scrolling, chevrons, Folders and Billing text, hint contrast); reviewer round 2; then PR with auto-merge (safe). For #145 (feature session to record): unchanged controls under 44 px, accented plugin search, duplicate SKILL.md upload, and `DELETE /api/memories/<another student's id>` returning 200 (RLS-safe: nothing is deleted; a wording/idempotency choice, not an isolation problem)
- Authorization still needed: none expected (safe change)
