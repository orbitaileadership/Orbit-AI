# Task handoff — Orbit-only app (#146)

- Date / owner: updated December 21, 2026 / Noah (feature session builds it)
- Status: PR 1 (plan) merged as #149, PR 2 (new look) merged as #150, PR 5 (home page) merged as #154, PR 4a (courses, quizzes, calendar) merged as #155. PR 3 (Orbit by default, simpler chat screen) on `feature/146-orbit-only-3`: reviewer rounds 1–3 asked for 6, 2 and 2 fixes, all made and retested; reviewer PASS in round 4 (`231e675`); merged with `origin/main` `7b8b689` (#156, #145 PR 2); PR opened into main with auto-merge on (safe change, no `needs-human`). PRs 4b and 6–11: see #146
- Task and acceptance criteria: issue #146. Checklists: [PR 1](../reviews/feature-146-orbit-only-1.md), [PR 2](../reviews/feature-146-orbit-only-2.md), [PR 3](../reviews/feature-146-orbit-only-3.md), [PR 4a](../reviews/feature-146-orbit-only-4a.md)
- Repository / branch / exact commit or PR: PR 3 is `feature/146-orbit-only-3` (reviewed at `d4eb8ee`, PASS recorded at `231e675`, then merged with `origin/main` `7b8b689`), pushed and opened as a PR into main. PR 4a was `feature/146-orbit-only-4a` (reviewed at `a8f3cbe`). PR 2 was `feature/146-orbit-only-2` (reviewed at `d85c629`). Find any with `gh pr list --head <branch> --state all`
- Working tree: clean after this commit
- What changed and why (brief):
  - PR 1: [docs/ORBIT_TOOLS_PLAN.md](../ORBIT_TOOLS_PLAN.md), the plan for moving every tool into Orbit before the four AIs are removed
  - PR 2: no student text under 16px, black and white colours with a blue accent, and a fixed Orbit graphic that matches the logo
  - PR 3: Orbit opens by default; its screen has one message box, one Tools button (Add files, the chosen course, Thinking level) and short plain sentences; errors show above the message box
  - PR 4a: one New course button, course tabs Overview / Assignments / Quiz / Details that fit on a phone, a phone month view with dots and a count per day and a day list with full titles, course colours only on calendar events, calendar connect/export in a closed section, and fixes for #145 COURSE-2, COURSE-4 and COURSE-8. Checklist: [PR 4a](../reviews/feature-146-orbit-only-4a.md)
- Important decisions and their approval source: see "Decisions" below
- Relevant source files / documents / service records: `app/globals.css`, `app/design-tokens.test.ts`, `components/orbit-hero.tsx`, and the files cited in the plan
- Checks actually run and results; distinguish synthetic/local from live: see "Checks" below. No live model calls
- Database state: no migration. None needed for PRs 2–10
- Release state: PR 3 not deployed; it deploys when auto-merge squash-merges it into main after required checks pass. PR 4a merged into main as #155 (deployed by Vercel from main; not checked on the deploy yet)
- Known risks or unverified behavior:
  - PR 3: checked only locally with demo replies (`LIVE_MODELS` off) and synthetic accounts in headless Chromium; not on real phones, with a real screen reader or the on-screen keyboard, or on staging/production. The merge with #156 (file messages) touched `components/file-chip.tsx`; the conflict was resolved by keeping both PR 3's `relative` and #156's wider error chip, and the four checks pass on the merged code, but the tester did not re-run the browser checks after that merge
  - PR 2: not tried on real phones, with live-model flashcards or with connected accounts. The dangerous folder action button was checked with a test button, not the real card
  - Plan: costs are estimates. Answer quality with tools, real costs, the Google key and the Wolfram price are untested
- Rollback/recovery: revert the PR (for PR 4a, revert its squash commit on main). No data or settings are affected
- Next action and owner:
  - Feature session: confirm PR 3 merges once required checks pass, tick PR 3 in #146, then check Orbit's start screen, Tools and the course line on the Vercel deploy at 375×812 and 1280×800 (signed in with a synthetic account)
  - #145 (student audit): R4-1, keyboard Tab goes into the closed Orbit drawer on phones (see "Left for later")
  - #145 (student audit): signed in, `/chat` is a 404, because the app lives at `/` and `/chat` only redirects when signed out. Pre-existing, not PR 3; found by PR 3's tester
  - Feature session: PR 4a merged as #155; tick it in #146 if not done, check Courses and Calendar on the Vercel deploy at phone and desktop size, then continue with PR 4b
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

PR 3 (feature session; Noah or Jake can overrule):

- Orbit always opens first, even when the browser last saved one of the four AIs. That AI's chat still loads behind Orbit and is one tap away in the rail or switcher. Course launches that name a separate AI still open it. The rule is `app/chat/start-app.ts`.
- Orbit's Tools button is its own small component (`components/orbit-tools.tsx`) rather than a changed `components/tools-menu.tsx`, so the four separate chats are untouched until PR 10 removes them. It holds Add files, the chosen course (removable only before a chat is saved, as today) and Thinking level (Auto, Low, Medium, High; Medium by default).
- Errors now show just above the message box on both the empty screen and in a chat, so short phones see them. A lost connection never shows the browser's "Failed to fetch".

PR 3 review round 1 fixes (feature session, following the reviewer's decisions; Noah or Jake can overrule):

1. A file chip's hidden screen-reader status no longer makes the page taller than the screen: the chip is now `relative` (`components/file-chip.tsx`). This is the one change shared with the four chats; it only contains that hidden text.
2. The Tools menu measures itself and the space below the chat header (and inside the empty screen's scroll area), then opens upward if it fits, else downward if it fits, else toward the bigger side and scrolls inside. It never sits under the header (`placeMenu` in `components/orbit-tools.tsx`).
3. With Orbit switched off, the message says where the other AIs are: the icons at the top on a phone and the bar on the left on a computer.
4. A second tap or click within 400 ms of opening Tools is ignored, so a double tap leaves it open. Keyboard Enter/Space and a later single tap still toggle.
5. File messages use plain words: "Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok." and "A file is still being read. Send once it shows Ready." The chip itself still says "Indexing…" in every chat; that shared label is left for PR 10.
6. Choosing a course in Orbit's sidebar keeps the attached files (Orbit uploads aren't tied to a course). New chat and opening a saved chat still clear them, and choosing a course still clears typed text, as before.
- Also: the course row and thinking text in the Tools menu are marked as static text for screen readers, Remove is labelled with the course name, and the thinking label uses a unique id.

PR 3 review round 2 fixes (feature session, following the reviewer's decisions; Noah or Jake can overrule):

1. On screens under 704 px tall (for example 375×600 and 375×667) the empty screen hides the Orbit graphic and tightens its margins, so the message box, Tools, Send and the disclosure line stay on screen with a long course name. Taller screens (375×812, 1280×800) look as before. Opening Tools moves focus to Add files without scrolling the page (`focus({ preventScroll: true })`), so the menu's measured place still fits.
2. The student's message bubble breaks one long word (`wrap-anywhere`, `USER_BUBBLE_CLASS` in `components/orbit-chat.tsx`), so a course item title with no spaces no longer makes the page wider than a phone. This was pre-existing, a #145-type find by the PR 4a tester, and is fixed in PR 3 under checklist 13.

PR 3 review round 3 fixes (feature session, following the reviewer's decisions; Noah or Jake can overrule):

1. The Tools menu no longer repeats the course name: it is already shown in the course line just above the message box. When the course can be removed (before a chat is saved), Tools shows one compact "Remove course" item (one line, at least 44px tall, read aloud as "Remove course <name>"); in a saved chat it shows no course item. Checklist 6 is read as: the course is shown in the course line and cleared from Tools. Estimated menu height without the course row: 2px border + 12px padding + Add files 88px (title plus a two-line hint) + thinking group 136px = 238px, plus 48px for Remove course = about 286px, which fits the 319–365px above Tools on the 375×600 and 375×667 empty screen (600 − 56px header = 544px in all). So the full-height sheet fallback was not needed and `placeMenu` is unchanged.
2. Pressing Courses in Orbit's phone drawer now closes the drawer (`setSidebar(false)` before `onCourses`), like Archived chats and the usage shortcut, and a course launch applied to Orbit also closes it. Pre-existing, a #145-type find by PR 3's tester (R3-2), fixed in PR 3 because Orbit is now the default and this is the normal phone path into Courses.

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
| Layout clean-up, "Failed to fetch" message, send error off screen on short phones, message box off screen on short phones, long word widening the page, Tools menu scrolling inside on short phones, drawer staying open after Courses | Fixed in PR 3 (rounds 1–3; retested in tester round 4; reviewer PASS round 4) |
| R4-1: on a phone, keyboard Tab goes into the closed Orbit drawer (14 hidden controls before ☰). The drawer is only moved off screen with `-translate-x-full` and has no `inert` (`components/orbit-chat.tsx:391`, same line on main). Fix: `inert` only while closed below `md`, never on the desktop sidebar, with a layout test | #145 |
| OneDrive hint says "Western or personal files" in the four-chat Tools menu (`app/chat/chat-app.tsx:697`); should not assume one school | PR 8 (connected apps in Orbit) or PR 10 |
| File chip says "Indexing…" while a file is read (shared by all chats) | PR 10 |
| Signed-in `/chat` is a 404 (app lives at `/`) | #145 |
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

PR 3 final, after merging `origin/main` `7b8b689` (#156) into the reviewed code, run locally on December 21, 2026, live models off (`safe-env.sh`):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed (build prints the existing `Google Sans` font override warning)
- `npm test`: 172 files, 1,718 tests passed, 5 expected failures from #145's bug audit (8 → 5 comes from `main`)
- Merge conflict in `components/file-chip.tsx` resolved by keeping both changes (PR 3's `relative`; #156's `max-w-full sm:max-w-96` for error chips)
- Tester round 4 ([report](../reviews/feature-146-orbit-only-3-tester.md)): both round 3 fixes pass at 375×600, 375×667, 375×812 and 1280×800, light and dark; 1 pre-existing bug (R4-1) left for #145. Not checked: flag off this round (passed in round 3), on-screen keyboard, real screen reader, real touch timing, live models
- Reviewer ([review](../reviews/feature-146-orbit-only-3.md)): CHANGES_REQUESTED in rounds 1–3, PASS in round 4 at `d4eb8ee`. No human review required
- Not verified: real iOS and Android phones, a screen reader, staging and production after deploy, live model replies

PR 3, round 3 fixes, run locally on December 21, 2026 after merging main (#155, PR 4a), live models off (`safe-env.sh`):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 169 files, 1,688 tests passed, 8 expected failures from #145's bug audit
- Tester: round 3 fixes retested in round 4 (passed)
- Reviewer: changes requested in round 3 (2 items, both fixed); PASS in round 4

PR 3, round 2 fixes, run locally on December 21, 2026 after merging main (#154), live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 165 files, 1,645 tests passed, 8 expected failures from #145's bug audit
- Tester: retest of round 2 fixes pending
- Reviewer: changes requested in round 2 (2 items, both fixed); round 3 pending

PR 3, round 1 fixes, run locally on December 21, 2026 after merging main (#151), live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 162 files, 1,606 tests passed. 9 more are expected failures from #145's bug audit (PR 3's own `it.fails` is now a passing test)
- Tester: 4 bugs in round 1 plus one pre-existing (files cleared on choosing a course), all fixed; retest pending ([report](../reviews/feature-146-orbit-only-3-tester.md))
- Reviewer: changes requested in round 1 (6 items, all fixed); round 2 pending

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
- Status: rounds 1–3 tested and reviewed. Tester round 3 (`543e928`, testing `0bdef34`): R2-1 and R2-2 fixed, one pre-existing bug (R3-1) left for #145. Reviewer round 3 (`ef80e8e`): CHANGES_REQUESTED on docs only (the PR description's first line used a GitHub closing keyword in front of #145, which stays open); fixed, PR description finished, and origin/main `b14eb5a` (#145 PR 4) merged in. Reviewer round 4 (`76098b4`): PASS. PR opened with auto-merge (squash); no commit message, PR description or handoff uses a closing keyword
- Task and acceptance criteria: issue #146, PR 4b (plugins, settings and dialogs; split decision of December 20). Checklist: [PR 4b](../reviews/feature-146-orbit-only-4b.md)
- Repository / branch: `feature/146-orbit-only-4b` from main `13efd4d`. Find it with `gh pr list --head feature/146-orbit-only-4b --state all`
- What changed and why:
  - Plugins page: the Add menu closes on Escape (focus back on Add), outside taps, Tab out and after choosing; arrow keys move between items (#145 PLUGINS-5). GitHub's sheet mentions public repositories once (PLUGINS-9). "Soon" is a 44×44 px, 16px control named "<plugin> isn't available yet — see details" (PLUGINS-10). Outlook and OneDrive copy says "school or work" instead of Western (PLUGINS-11). Connections, Install, Installed, Add, menu items, sheet ✕ and Connections' Connect/Disconnect are at least 44 px
  - Settings: section strip, search, close, segmented choices, Save, Add, memory Delete, Delete all, course Edit, "How your budget works" and Try again are at least 44 px on phones; the current section scrolls into view in the phone strip; a long email wraps. Billing's yearly and Regular prices moved into a closed "Yearly and Regular prices" section (same `ECONOMICS` values)
  - Dialogs, style only: ✕ in search, archived chats, GitHub, mail, OneDrive and the other connector dialogs is 44×44 px; project "Add files" and the mail day buttons are 44 px tall
  - `docs/STUDENT_FEATURE_AUDIT.md`: PLUGINS-5, 9, 10 and 11 marked fixed in #146 PR 4b. PLUGINS-7 stays open
  - Round 1 fixes (review problems 1–6): Settings' "courses" tab is now labelled Folders, titled "Folder instructions", and its empty state says to open Folders in the sidebar and choose New folder (tab key, props and search unchanged; searching "course" still finds it). Billing says "Every paid plan includes…" so the visible text is true with the prices section closed, and the yearly line names the Student plan. Plugin sheets and Settings return focus to their opener after ✕, Escape or an outside tap/click; Settings opened from the account menu returns to the account menu button. The Add menu hints use `ink-muted`. Both closed sections show a chevron that turns when open. Focusing any item in the phone Settings strip scrolls it fully into view
  - Round 3 fixes (review round 2 problems 1–2): closing Settings focuses its opener only when it is on screen; on a phone with the sidebar slid away it focuses the visible "Open menu" button instead, then any visible account menu button (no `chat-app.tsx` change). Add > Create skill moves focus to the Add button before the menu closes, so the skill sheet returns focus there after ✕, Escape or an outside tap
- Decisions (feature session; Noah or Jake can overrule):
  - GitHub's description no longer says public repositories work without signing in; the sheet says it once, in the sign-in area, whether sign-in is set up or not
  - `PluginSheet` and a small `menuDismissHandlers` helper are exported so they can be tested without a DOM (vitest runs in node)
  - The memory privacy note (what is sent to OpenAI) stays visible rather than moving into a closed section
  - Round 1: Settings starts on the requested tab on first render (it already switched there in an effect), so each tab can be rendered in a node test. Profile's note now says "Folder and course instructions win", since the instructions it means are folder instructions. `account-menu.tsx` focuses its button before opening Settings and marks it `data-account-menu` for the fallback
  - Round 1, left out (reviewer agreed): older `ink-subtle` text under 4.5:1 in the openai theme (plugin sheet "Try asking" and permissions line, Archived chats empty state, GitHub, Zotero and YouTube dialogs; PR 10 removes the per-AI themes); focus return for Tools > Add from apps dialogs (state in `chat-app.tsx`/`tools-menu.tsx`); `app/chat/chat-app.tsx:697` "Western or personal files" (PR 3's file)
- Not touched: PR 3 and 4a files, `tools-menu.tsx`, `lib/connectors`, `lib/folder`, `lib/import`, `lib/plugins/state.ts`, `lib/browser-data.ts`, sign-out wiring, the sheet busy lock and failed-save alert, `app/api`, `config`, `lib/billing`, auth, migrations
- Checks (local, `LIVE_MODELS=off`, December 21): round 0 lint, typecheck and build passed; `npm test` 162 files, 1,630 passed, 8 expected failures. Round 1 (after merging main): lint, typecheck and build passed; `npm test` 170 files, 1,716 passed, 5 expected failures (main is at 5 since PR 4a; this PR adds none). Phone and desktop: tester round 1 in `docs/reviews/feature-146-orbit-only-4b-tester.md`; tester round 2 in the same file. Round 3 (after merging main `d2607f7`): lint, typecheck and build passed; `npm test` 174 files, 1,745 passed, 5 expected failures (same as main). Tester round 3 retested the fixes at 375×812 and 1280×800, light and dark: all pass except R3-1 (pre-existing). Round 4, docs only (after merging main `b14eb5a`): lint, typecheck and build passed; `npm test` 175 files, 1,770 passed, 3 expected failures (same 3 `it.fails` files as main; #145 PR 4 retired two; this PR adds none)
- Database state: no migration
- Release state: not deployed
- Known risks: focus return and the phone strip scrolling are unit-tested as helpers only (vitest has no DOM); the tester measured them in headless Chromium, not on real phones, Safari or Firefox. Older low-contrast `ink-subtle` text in the openai theme remains (listed above)
- Rollback: revert the PR. No data is affected
- Next action and owner: reviewer diff-checks round 4; then push and open the PR with auto-merge (safe, no `needs-human`); feature session ticks PR 4b in #146 once merged. For #145 (feature session to record on the issue):
  - R3-1: on a phone, Shift+Tab from the visible "Open menu" goes to the account button in the slid-away sidebar, off screen (same as PR 3's R4-1). Fix: make the closed sidebar inert or hidden in `app/chat/chat-app.tsx` and `components/orbit-chat.tsx`
  - The phone Plugins page has no app switcher; getting back to Orbit takes Back, or Open menu > New chat > "Orbit mode"
  - On the Orbit screen, the account menu's Settings doesn't close the phone sidebar (`app/chat/chat-app.tsx:1483`); it does on the ChatGPT screen, and "Usage & limits" closes it on both
  - The Tools button is 36 px tall and the account menu items are 40 px
  - Also: other unchanged controls under 44 px, accented plugin search, duplicate SKILL.md upload, and `DELETE /api/memories/<another student's id>` returning 200 (RLS-safe: nothing is deleted; a wording/idempotency choice, not an isolation problem)
- Authorization still needed: none expected (safe change)

## PR 6: web search in Orbit, with sources, citations and Related questions

- Date / owner: December 21, 2026, feature session for #146 (updater). Status: reviewer round 5 at `7c41e1f` PASS, HUMAN REVIEW REQUIRED (CHANGES_REQUESTED at `262543c`, `03ac2de`, `5805579` and `101481b`; tester round 4 at `c6260bb`, round 5 at `6701f77`, round 6 at `35cc883`, round 7 at `7a8d9f7`, round 8 at `5d3b15d`, round 9 at `cf3a7a0`, round 10 at `7c41e1f` with no bugs); the Related-question change (item 15) came after the PASS and is covered by the second-model review. Second-model review at `07ae2bc`: PASS, no blocking defect, HUMAN REVIEW REQUIRED stands (section "Second-model review" in the review file). **PR open with `needs-human`, no auto-merge, waiting for Noah or Jake**
- Branch `feature/146-orbit-only-6`, from main at `d2607f7`. Checklist: [feature-146-orbit-only-6.md](../reviews/feature-146-orbit-only-6.md). Pushed; PR description: [feature-146-orbit-only-6-pr.md](../reviews/feature-146-orbit-only-6-pr.md)
- Commits, in the order `docs/ORBIT_TOOLS_PLAN.md` section 3 asks for, each reviewable on its own:
  1. `524e43c` the chat turn engine moves from `app/api/chat/route.ts` to `lib/chat/turn.ts` with no behaviour change; existing chat tests pass unedited
  2. `cd31c21` the reply ID is made before the first paid call and is `parentRequestId` on every reservation (answer, search, summary, older-message lookup); the reply row is still added where it was. Retry and edit now reserve the answer **before** deleting the old reply or changing the question
  3. `c483a7f` the browser tool reader and search step move to `lib/chat/tool-loop.ts`, no behaviour change
  4. Orbit search: the free rule, the one-AI choice, the $0.15 turn check, the Orbit policy in the engine, `/api/orbit` tool turns, the screen, and tests
  5. These docs, the PR description, `docs/ORBIT_MODE.md` note and `docs/ORBIT_TOOLS_PLAN.md` differences
  6. Review round 1 fixes, after merging `origin/main` (`c8ae2a2`, #145 PR 4, no conflicts): `48214f4` the rule triggers on clear intent only; `896835b` results sent once, round-2 room matches round-1 headroom, truthful "search didn't run" notes, details streamed, Continue on the same AI; `c567a65` the screen (live chip, 44px targets, focus after turning search off); `3bd5f0b` route tests
  7. Review round 2 fixes: `0fa0540` merge `origin/main` `f34e9dc` (#160, #161) with #161's folder check carried into `lib/chat/turn.ts`; `ae6930b` the rule (own material, news, latest, right now); `f39214e` the saved finish reason; `382f17a` the "Continue" bubble and the split Continue checks
  8. Review round 3 fix: the conservative study-context rule (no `origin/main` merge needed; main still `f34e9dc`)
  9. Review round 4 fix: explicit web phrases only (tester R4-1, R4-2; main still `f34e9dc`)
  10. Decision round 5 fix: new decision order, own material and writing prompts stay plain (tester R5-1, R5-2, R5-3; main still `f34e9dc`)
  11. Decision round 6: `3cf92d5` merge `origin/main` `cd25850` (#145 PR 5b; its `webSkipped` flag carried into `lib/chat/turn.ts`, the chat screen keeps `readTurn` plus main's retry plan); `96abdd0` the free rule only suggests search, the server searches only for Search the web or Continue, and the R6-1/R6-2 guard and writing words
  12. Fix round 7 (review round 4 at `101481b`; main still `cd25850`, no merge): `f6de3aa` an explicit web-search imperative at the start suggests search even with a study word (R7-2); `f320d61` every `run` body is refused 400 at the top of `POST /api/orbit`; `fcd00a5` the engine's Orbit-only tool-round code that can no longer run is removed and `chatTurn` refuses `orbit && run`; `956ded8` an accepted suggestion searches one message (R7-1) and a live search send shows "Searching the web…"
  13. Fix round 8 (tester R8-1): `a04821d` the one-message search clears, with its chip, when the box is emptied or its text is replaced (starter, Prepare retry, course launch); typing more keeps it (`searchOnceAfterEdit`, tested)
  14. Fix round 9 (tester R9-1; main still `cd25850`, no merge): the one-message search holds the trimmed text it was accepted for and stays on only while the box's trimmed text starts with it, so select-all + paste or type-over, or cutting the text short, clears it; typing more and a failed send keep it (tested)
  15. Review round 5 suggestion (accepted by the feature session): a tapped Related question never takes a one-message search accepted for the typed text; only Tools → Search the web applies to it, and the accepted search stays for the typed text (`searchForSend` with `related`, tested)
- What students can do: turn on Tools → Search the web (every message in that chat searches until it's turned off), or tap the "Search the web for this?" suggestion that shows when what they typed looks like it needs the web (that one message searches; fix round 7), and get one AI's answer that searched the web, with numbered `[W#]` citations, the sources under the answer and Related questions. Without Search the web on, every question is a plain Orbit answer with no search, unchanged
- Decisions (feature session; Noah or Jake can overrule): ~~the free rule *offers* search to the AI~~ (superseded by decision round 6: the rule only suggests search on the screen; the AI is offered no tools); only "Search the web" forces a search up front (Noah's decision 5). The search AI order is Grok 4.7, Claude Sonnet 5.5, GPT-6.1 Sol (`ORBIT_TOOLS.searchModels`, existing IDs). Older-message lookup is off on tool turns until PR 8. A due summary is pre-checked with an estimate and skipped (with a notice) if it doesn't fit. The four chats' screen keeps its outer tool loop (React Compiler lint on older code; see the plan note). An existing Orbit test question "Synthetic current question" became "Synthetic follow-up question", because "current" matched the search rule at the time
- Round 1 decisions (feature session, after tester bug 1 and review problems 1–5 and suggestion 7):
  - **The free rule was tightened to clear intent.** It offers search only on an explicit ask to search, look up, check online or find sources; a link; news, "latest", "today's" (with a world noun such as weather or prices) or "right now"; "current" next to a world noun (exchange rate, events, president…); or a recent year or date together with a factual question. A bare "search", "current", "this week" or "breaking" doesn't count, and "my latest draft" doesn't either. "Explain binary search", "What is electric current?" and the Plan my week starter stay plain. Some questions that would benefit will be missed; Search the web covers them
  - **Continue on a cut-off tool answer stays on the tool path with the same AI** (one AI per tool question). The screen sends `continueReply: true`; the server accepts it only when the newest reply is an unfinished tool-turn reply, keeps that reply's AI (refused with "That tool isn't available right now." if it's gone, never swapped), offers no search, ignores Search the web for that message and never routes it to voting. Previous search results are reused for citations
  - ~~**Results are sent once on Orbit**, as the `web_search` tool result; the system prompt keeps the citation and Related instructions. The search round's results get at most `SEARCH_RESULT_TOKENS` (the room round 1 kept), shortened with the existing notice if longer~~ (superseded by decision round 6: Orbit has no search round; the server's one search goes in the prompt once, as `<web_results>`. The round-2 cap and the tool-result path were removed in fix round 7)
  - ~~**"Search didn't run" notes:**~~ (superseded by decision round 6: no rule-routed search and no `not_used` state) a rule-routed question in demo mode or with no search key shows the same "This tool isn't available yet." as Search the web, and the AI is told to say so. When the AI chose not to search, the reply shows "Orbit answered without searching the web." (new search state `not_used` in `orbit-tools-v1`; older records still parse)
- Round 2 decisions (feature session and reviewer, after tester R2-1 and R2-2 and review round 2 problems 1–5):
  - **Own material stays plain.** A search or look-up ask aimed at the student's own notes, slides, lecture, readings, files, assignment, quiz, class, chapter or uploaded files stays plain unless the message also says the web, online or the internet; finding sources is still a web ask. "news"/"headlines" need a world subject, "latest" must be about the world and never about the student's own material, and "right now" counts only inside a world question
  - **The finish reason is saved in `orbit-tools-v1`** (optional `finishReason`, "length" or "unknown"), so a reload shows the length note and Continue. No new column or migration; older records still parse; a stopped or failed reply saves none
  - **Continue bubble (reviewer's decision):** the student's bubble and saved message are just "Continue". The server accepts `continueReply` only with that text and, only after the Continue checks pass, gives the AI the full instruction as an unsaved system note (`systemNote` on the Orbit policy; the four chats never set it). A visible short bubble was chosen over none so the transcript stays truthful and the chat keeps a user turn between the two replies
  - **#161 carry-over:** #161 added a 404 in `app/api/chat/route.ts` for a new chat in another student's or a missing folder. On this branch the new-chat insert is in `lib/chat/turn.ts`, so the merge keeps this branch's thin route and the check runs in `lib/chat/turn.ts` for the four chats only, before any insert or reservation (Orbit checks its course in `app/api/orbit/route.ts` first). #161's `app/api/chat/route.ownership.test.ts` and #160's tests pass unedited
- Round 3 decisions (feature session, after tester R3-1 and review round 3 problem 1 and suggestion 2):
  - **The free rule is conservative on purpose.** One study-context guard in `lib/orbit/tool-route.ts` (next to the rule, with a why-comment) replaces the own-material list: if a message mentions the student's own or course material (notes, slides, lecture, essay, paper, PDF, document, file, upload, syllabus, course outline, study guide, lab, textbook, reading, chapter, assignment, homework, problem set, quiz, midterm, exam, final, grade, mark, class, course but not "of course", tutorial, study group, prof/professor/TA/instructor, transcript), it stays plain unless it also has an explicit web word (web, online, internet, Google), a find-sources ask or a link. Dates, "latest" and "right now" never override it. Some real web asks stay plain on purpose (for example "What's the latest research on my essay topic?"); the student can turn on **Search the web** by hand. Why: a missed web ask costs one tap, a false match sends the student's own-work words to Tavily and costs a tool turn. The list is routing text, kept in code rather than `config/`
  - **A link counts as an explicit web signal**, checked before the guard, because the plain path can't open a pasted link: "Summarize https://example.test/article for my class" searches
  - **A web word needs an ask verb** (feature session, after the updater flagged it): web, online, internet or Google count as explicit web only with search, look, find, check or "google" as a verb, so "Explain how the internet works", "What is web development?" and "Is online learning effective?" stay plain; "Search my notes online…" and "google my professor's research paper" still search
- Round 4 decision (feature session, after tester R4-1 and R4-2): the web-word-plus-ask-verb rule is dropped. Only explicit web phrases count before the study guard: a link; "search/look/check/browse … online / on the web / the internet" with the web phrase as the place to search, not part of a noun ("online quiz" stays plain); "search the web", "check online", "go online and"; "google" as a verb; find-sources with up to three words before "sources". Topic mentions of the web, internet, Google or search engines never count
- Decision round 5 (feature session, after tester R5-1, R5-2 and R5-3; supersedes rounds 3–4 where they conflict): The feature session changed the rule's decision order (superseding rounds 3–4 where they conflict): (1) "Search the web" on → search; (2) a link → search; (3) the student's own or course material (the study guard, now also "reading list", and not "reading week") → plain, even with "online", "the web", "google" or "find sources" in the message; (4) a writing or explaining prompt (starts with write, explain, describe, define, compare, "what does … mean", why, how does/do/is) → plain; (5) explicit web phrases ("search/look/check/browse … online / on the web / the internet", "search the web", "check online", "go online and", "google" as a verb, find-sources only as an imperative at the start or after "can you", "please", "I need you to") and search asks ("look it up", "can you look up") → search; the bare "cite sources" / "online sources" triggers are removed; (6) news, latest, right now or a recent date with a factual question about the world → search; (7) else plain. A bare plural asked "for" with no my/the ("look online for cheap textbooks", "search google scholar for papers on sleep") isn't counted as own material. Longer-gap web asks (R5-3) stay plain by design; the student can turn on "Search the web" by hand. Flipped test cases (each was "search", now "plain"; moved to the block "Decision round 5: own material and writing prompts stay plain" with a comment naming the deciding step; no other case changed): in `lib/orbit/tool-route.test.ts`: "Can you search my notes and the web for entropy?", "Could you look up my textbook's topic online?", "Find sources for my essay on climate change", "Search my notes online for more chain rule examples", "google my professor's research paper", "Can you search my notes and also online for more on mitosis?" (all step 3). In `lib/orbit/tool-route-student.test.ts`: "Find sources for my essay on climate change" (round 2), "Can you search my notes and also online for more on mitosis?" (round 3), "Find me some articles on climate change for my essay" (rounds 3 and 4, two copies, now one), "Search my notes online for more chain rule examples", "google my professor's research paper", "Can you check online for my course textbook price?" (round 4), "search online for my prof's office hours" (round 5) (all step 3); and the three R5-3 cases accepted as plain by design: "Can you search for reviews of my prof online" (step 3), "search up the latest iPhone price online", "Find me five peer reviewed journal articles about microplastics" (step 7).
- Decision round 6 (feature session, after tester R6-1 and R6-2; supersedes round 1's "the free rule offers search to the AI" and the `not_used` state; reversible, and it fits Noah's answer that the free rule decides when to *offer* search): six rounds showed a word rule can't be made safe enough when its guess sends the student's words to Tavily and buys a tool turn automatically, so **the free rule only suggests search; it never starts one.** When it matches and Search the web is off, the composer shows "Search the web for this?" (44px, existing tokens); ~~accepting turns Search the web on~~ (superseded by fix round 7: accepting searches that one message) and keeps focus in the message box. The Tavily privacy line and the low-allowance search warning show only while Search the web is on. `/api/orbit` takes the tool path only for `web: true` or an accepted Continue on a tool reply; a rule match without it is a plain (voting or adaptive) turn with no Tavily call. The Orbit engine policy loses `offerSearch`: the server searches before the answer and the AI is offered no tools, so continuation runs are refused (400) and the rule-routed "search didn't run" note and `not_used` state are removed. The rule still decides the suggestion, so its study guard gained the R6-1 nouns (draft, thesis, outline, cover letter, resume/CV, flashcards, timetable, deadlines, paragraph, proposal, presentation, "my … work/answers/project/report", "<articles/studies/…> I pasted/saved/bookmarked/uploaded") and the writing check the R6-2 starters (what happens, tell me, summarize, how can I, is it safe, teach me, what's a good way, give me tips, rewrite, translate, proofread); the tester's round 6 block passes unedited and no other rule test changed. Route, details and component tests that assumed auto-routing were changed; each is listed with why in the PR description, item 10. `docs/ORBIT_TOOLS_PLAN.md` section 4 step 2 and section 6's Web search row describe the old automatic offer; the plan's "Where PR 6 differs" note and `docs/ORBIT_MODE.md` now record the change
- Fix round 7 decisions (feature session, after tester R7-1 and R7-2 and review round 4; reversible):
  - **An accepted suggestion searches one message only.** Accepting "Search the web for this?" sets a separate one-message state; Tools → Search the web (the standing choice) is unchanged. That send carries `web: true`; once the server accepts the turn the state clears and the next message is plain. A send that fails before the server accepts it (offline, signed out, refused) keeps it, so Send searches again. While it's on, the composer shows a "Search the web: this message" chip with a 44px × (focus stays in the box), the Tavily line and the low-allowance warning. Opening another chat, New chat and choosing a folder clear it; Continue and a quiz start never carry `web`
  - **An explicit web-search imperative at the start suggests search even with a study word** ("search online for exam tips", "google the final score of the Raptors game"), checked after the link and before the study guard, unless the message has my/our or "I/we" + pasted/saved/uploaded/bookmarked/attached/wrote/shared/sent. Why: since decision round 6 a wrong suggestion costs a tap and nothing goes to Tavily unless accepted. The tester's student file passes unedited
  - **"Searching the web…"** shows from send until the answer starts when a live send carries `web` (the server searches first, up to 20 seconds); demo mode stays "Preparing this turn…"
  - **Dead code removed (reviewer's decision):** any `run` body is refused 400 at the top of `POST /api/orbit`, and `chatTurn` refuses `orbit && run` before any read, write or reservation. The Orbit-only waiting check, results-once-in-the-tool-result path (`webOnceInTool`; `lib/chat/context.ts` is back to main), tools-offered budget path, round-2 `SEARCH_RESULT_TOKENS` cap and `toolHeadroom` term are gone; `toolHeadroom` and the tools argument of `largestInput`/`answerFits` are removed from `lib/orbit/tool-budget.ts`; `runToolLoop` (no caller) is removed from `lib/chat/tool-loop.ts`. The four chats' lines are unchanged and their tests pass unedited
- Relevant files: `config/orbit.ts` (`ORBIT_TOOLS`, addition only), `lib/orbit/tool-route.ts`, `lib/orbit/tool-budget.ts`, `lib/orbit/details.ts`, `lib/chat/turn.ts`, `lib/chat/tool-loop.ts`, `app/api/orbit/route.ts`, `components/orbit-chat.tsx`, `components/orbit-tools.tsx`, `components/orbit-vote-panel.tsx`; tests `lib/orbit/tool-route.test.ts`, `lib/orbit/tool-budget.test.ts`, `lib/orbit/tool-details.test.ts`, `app/api/orbit/tools-route.test.ts`, `components/orbit-search.test.tsx`, `lib/chat/tool-loop.test.ts`, new cases in `app/api/chat/route.test.ts`
- Checks, run locally on December 21, 2026 through `safe-env.sh` (live models off, no live keys, local Supabase), after the Related-question change (`origin/main` still `cd25850`): lint passed (0 problems); typecheck passed; `npm test` 188 files, 2,186 passed, 0 failing; build passed. (After fix round 9: 2,184; after fix round 7, `956ded8`: 2,178; after decision round 6, `96abdd0`: 2,147.) All search and model calls were mocked; no live model or Tavily call was made. Earlier rounds: tester round 2 (`03ac2de`, at `8bc3e19`) confirmed the round 1 fixes at 375×812 and 1280×800 and found R2-1 and R2-2, both fixed in round 2. Tester round 3 (`5805579`) found R3-1, fixed in round 3. Tester round 5 (`6701f77`) found R5-1 to R5-3, fixed by the decision round 5 order. Tester round 6 (`35cc883`) found R6-1 and R6-2, fixed by decision round 6. Tester round 7 (`7a8d9f7`) found R7-1 and R7-2, fixed in fix round 7. Tester round 8 (at `3dd4d34`) found R8-1, fixed in fix round 8. Tester round 9 (at `a04821d`) confirmed R8-1 fixed at 375×812 and 1280×800, light and dark, and found R9-1, fixed in fix round 9
- Not yet verified: the Related-question change in a browser (unit tests only); "Searching the web…" (needs a live session, so in demo it stays "Preparing…"); Prepare retry and a course launch after accepting (unit tests only, not reachable in demo); a real Tavily search, real answer quality and real costs, Google as a search AI (not in the order), staging and production
- Database: no migration (`orbit_details` and `sources` columns already exist). Release: not deployed
- Known risks: paid-call accounting across rounds (the ledger read is the source of truth; a ledger that can't be read refuses the turn); hidden thinking tokens aren't in the cost estimates; the summary pre-check is an estimate, not the summary's own reservation
- Rollback: revert the PR. Saved `orbit-tools-v1` replies stay readable as plain text if reverted (older code ignores unknown details)
- Next action: **Noah** (or Jake) reviews the HUMAN REVIEW REQUIRED files and approves in Slack. Before merge, Noah verifies once against a **staging ledger** that a turn's search and answer rows come back through the `metadata->>parentRequestId` filter (`lib/orbit/tool-budget.ts` about lines 44-47 accepts an empty ledger result as "no spend", so the $0.15 and 8-call limits rely on that filter; second-model suggestion 1). Second-model suggestions left for later (non-blocking): Stop during the summary still buys the answer (same as main); earlier partial replies go to the AI unlabelled on the search path; the other five are in the review file. **Jake:** the public privacy page doesn't mention Tavily (it didn't for the four chats either); it should say search words go to Tavily before or soon after this ships. The four chats still send search results twice (as the tool result and in `<web_results>`) on an AI-requested search; unchanged here and worth a separate small fix (cost). Later: update `docs/ORBIT_TOOLS_PLAN.md` sections 4 and 6, which still describe the free rule offering search automatically, to match decision round 6 (the rule only suggests). For shared docs after merge: `docs/CURRENT_STATE.md` should say Orbit can search the web. Post the fix round 7 decisions (one-message acceptance; explicit imperatives with a study word) and the fix round 9 decision (the one-message search belongs to the exact text it was accepted for) as an issue comment (feature session). Next PRs: PR 7 and PR 9 can start after PR 6 merges; PR 8 also waits on #145's plugin privacy fix; PR 10 waits on Noah's production check
- Authorization still needed: human review of paid calls and cost accounting (Noah or Jake, approve in Slack) and the staging ledger check; any live search or model test (not allowed in this PR). The second-model review is done (PASS)
