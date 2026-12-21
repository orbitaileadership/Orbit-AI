# Review: feature/146-orbit-only-4a (#146 PR 4a)

## Goal

Students can find and use their courses, quizzes and calendar on a phone without crowded buttons, tabs that run off the screen, unreadable two-letter calendar entries or a Confirm button that looks dead. Today there are four "New course" buttons, the course tabs scroll sideways at 375px (COURSE-4), month-view events shrink to a couple of letters, a blank item title gives a vague error far above the screen (COURSE-2), and manual entry talks about "extracted" fields (COURSE-8). **Priority: P1.**

Part of #146 (PR 4 was split on December 20: 4a is courses, quizzes and calendar; 4b is plugins, settings and dialogs). Baseline: `origin/main` at `0ed761e` (PRs 1 and 2 merged).

## In scope

- `components/course-hub.tsx`, `components/course-workspace.tsx`, `components/course-calendar.tsx`, `components/course-quiz.tsx`, `components/course-ui.tsx`, `components/course-file-browser.tsx`, `components/course-hub.css`, `components/course-workspace-revamp.css`, and their tests.
- One "New course" button replaces the four create entry points (sidebar "New course", header "Create course", the "Start with a syllabus" and "Create a course" quick actions, and the empty-state create buttons).
- Course tabs become **Overview, Assignments, Quiz, Details** (today Dashboard, Graded Sections, Quiz, Course details).
- Phone month view: dots and a count per day; pressing a day lists that day's full titles.
- Course colours kept only as a small marker on calendar events; removed from course cards, headings, tabs, badges and section-type badges.
- Less common actions move into the "…" menu or a closed `<details>` section. No action is removed.
- Fixes for #145 COURSE-2, COURSE-4 and COURSE-8 (`docs/STUDENT_FEATURE_AUDIT.md`).
- A small pure helper (for example client-side field validation) in `lib/courses/` is allowed if it is tested and changes no saved data shape.
- A short dated note in `docs/COURSE_WORKSPACE.md` naming the new tab labels, and the feature handoff `docs/handoffs/2026-12-19-orbit-only.md`.

## Out of scope

- Plugins, settings and other dialogs (PR 4b). Chat screen and sidebar (PR 3, being built in another worktree; do not edit `app/chat/chat-app.tsx` beyond what a renamed prop strictly needs, and say so if it does).
- **Removing any AI picker** in courses, quizzes, assignments or import ("Ask with", quiz AI choice, saved-session provider logos). That is PR 10. They stay and keep working.
- #145 COURSE-1, 3, 5, 6, 7, 9 and 10. Their `it.fails` tests stay as they are.
- Any change to `app/api/`, saved course data, syllabus extraction, prompts, prices, limits, model IDs, routing, payments, `config/`, `supabase/migrations`, `lib/auth`, `proxy.ts`, `lib/billing`.
- Letting students choose course colours. New design tokens in `app/globals.css` (use the existing ones; if one is truly needed, say why in the handoff and the issue).
- `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`, new dependencies, new settings.

## Done checklist

Browser checks use synthetic accounts on local Supabase, `LIVE_MODELS=off`, at 375×812 and 1280×800, in light and dark. "Sideways scroll" means `document.scrollingElement.scrollWidth > clientWidth`.

### One way to create a course

1. **Exactly one create control.** On every course hub screen (Dashboard, Calendar, All courses, no courses, archived only) and at both sizes, exactly one visible button creates a course, labelled "New course". On phone, if it lives in the drawer, the closed-drawer screen still shows one way to reach it. *Proof:* component test counting create buttons per view in `components/course-hub.test.tsx`; tester screenshot per screen.
2. **Both ways to start still work.** "New course" opens one dialog that offers a syllabus upload and manual entry. Upload → review → confirm and manual → confirm each create a course. "Upload a revised syllabus" inside a course is an update, not a create, and stays. *Proof:* tester runs both paths at both sizes; component test that the dialog offers both.
3. **Wording that points to the button is still true.** `components/settings-dialog.tsx:508` says 'Create one with "New course" in the sidebar'. After this PR that sentence is still accurate, or the PR names it for 4b in the handoff. *Proof:* reviewer reads.

### Course tabs (COURSE-4)

4. **Four tabs: Overview, Assignments, Quiz, Details,** in that order, with the same content as Dashboard, Graded Sections, Quiz and Course details today. Links that jumped to "Graded Sections" (task rows, "View all →", "← Graded Sections") open Assignments. Opening a course still starts on Overview. *Proof:* component test for labels and that a task row opens Assignments; tester clicks each.
5. **All four tabs fit at 375px** with no tab cut off and no sideways scroll of the tab bar or page, in both themes and at text size Large. *Proof:* tester measures tab bar `scrollWidth <= clientWidth` and each tab's box inside the viewport.
6. **Tabs are accessible.** The current tab is marked (`aria-current` or `aria-selected` with a proper tablist), reachable and operable by keyboard, with visible focus. *Proof:* component test for the current marker; tester keyboard pass.

### Phone month view

7. **Dots and a count.** At 375px each month day with events shows dots and a number (for example "3"), not truncated titles or letters. Days without events show no count. Dots don't overflow the cell when a day has many events (cap the dots; the count stays exact). *Proof:* component test with 0, 1 and 6 events on a day; tester screenshot.
8. **Pressing a day lists full titles.** Pressing a day with events shows a list of that day's events with full, wrapped titles, course name and time, and each entry opens the same event or section it opens today. Pressing an empty day still lets the student add an event or reach that day as today. *Proof:* component test; tester at 375px.
9. **Accessible day buttons.** Each day button's name includes the date and event count (for example "Tuesday, March 4, 3 events"); the info isn't carried by colour or dots alone. *Proof:* component test on the accessible name.
10. **Desktop month view still shows titles**, readable and not reduced to letters. Day, week and agenda views behave as today; phone still defaults to agenda. *Proof:* tester at 1280×800; existing tests pass.

### Course colours only on calendar events

11. **Colour appears only as a small marker on calendar events** (for example the event's left edge or a dot). Course cards, course headings, the course tab bar, course badges, section-type badges and task hover use neutral tokens and blue. *Proof:* reviewer greps `--course-color` and `courseColor(` after the change: only calendar event code may use them; tester screenshots.
12. **No colour-only meaning.** Every calendar event still names its course in text or its accessible name. *Proof:* component test or reviewer read.

### Less common actions behind "…" or a closed section, nothing removed

13. **Action inventory.** The PR description has a before/after table of every course, quiz and calendar action, with where it lives now. At minimum: edit course, upload revised syllabus, open syllabus, check source, open document, add/remove item, retry extraction, cancel and delete upload, status/progress changes, archive, restore, delete, section resources upload/open/remove, section chat start, AI pickers, quiz create, open saved quiz, Download for Anki, Copy for Quizlet, add/edit/delete event, `.ics` copy, calendar connect and refresh, view switches, previous/next. Every "before" row has an "after" row. *Proof:* reviewer compares the table with the diff; tester spot-checks at least the moved ones at both sizes.
14. **Each screen has one clear main action** (for example New course on the hub, Start quiz on Quiz, Add event on Calendar) and moved actions are reachable by keyboard; "…" menus open, close with Escape and on outside click, and return focus. *Proof:* tester keyboard pass; component test for any new menu.

### #145 fixes

15. **COURSE-2.** With a course name and an item whose title is blank, pressing Confirm course marks that item's Title field (`aria-invalid`, a short message next to it naming the item, for example "Item 2 needs a title"), moves focus to it and scrolls it into view on phone. Bad dates are handled the same way. The server still refuses invalid data as today. *Proof:* new component or unit test for the blank title case; tester at 375px confirms the field is visible after pressing Confirm; `app/api/courses/course-audit-create.test.ts` still passes.
16. **COURSE-4.** Met by items 4–6.
17. **COURSE-8.** Manual create and edit show wording for manual entry, with no mention of extraction or "extracted" fields. The syllabus review still says to check extracted fields against the source. *Proof:* component test rendering manual and extracted drafts; tester reads both.
18. **Audit doc updated** for COURSE-2, 4 and 8 (fixed in #146 PR 4a), or the handoff says why not. Expected-failure count stays 9. *Proof:* reviewer reads; `npm test` output.

### Course data and student review stay intact

19. **Source evidence, review and concurrent edits unchanged** (`docs/COURSE_WORKSPACE.md`). Students still review every extracted field before confirming, Check source and Open document still work, revision review still shows the comparison, and the client still sends the same version for optimistic checks (409 conflicts still show the existing message). *Proof:* diff touches no `app/api/` or saving code; tester runs an edit in two tabs and sees the conflict message.
20. **Quizzes still start the same way.** Creating a quiz still saves its section chat and opens the chosen AI with the same auto-submit behaviour; opening a saved quiz never resubmits. No new model call happens from navigation. *Proof:* existing quiz tests pass; tester creates and reopens one quiz with demo replies.

### Readability and layout

21. **16px minimum** on every changed screen, including dot counts, menus, badges and calendar text. *Proof:* `app/design-tokens.test.ts` passes; tester measures the month view count and the "…" menu.
22. **Contrast 4.5:1** for all text in light and dark; dots and event markers at least 3:1 against their cell, or `aria-hidden` with the count carrying the meaning. Only tokens from `app/globals.css`; no raw hex or Tailwind palette colours in the course files. *Proof:* reviewer reads the diff and computes any new token pair; tester screenshots both themes.
23. **No sideways scroll at 375px** on the hub, each course tab, an assignment, Quiz, every calendar view, the create dialog and the day list. Intentional inner scrollers (week/day time grid) may scroll inside their box. *Proof:* tester table, one row per screen.
24. **Empty, loading and error states** fit and read clearly at both sizes: no courses, archived only, no events in range, no quizzes, loading course details, and a failed save with the network off (form kept, retry works). *Proof:* tester report.

### Access

25. **Signed-out and other-student access unchanged.** Signed out, Courses leads to sign-in and course APIs return 401. Student B can't see student A's course, quiz or calendar event by id. *Proof:* tester with two synthetic accounts; diff touches no route, `proxy.ts` or `lib/auth`.

### Checks

26. `npm run lint`, `npm run typecheck`, `npm test` (only the 9 known `it.fails` remain expected failures) and `npm run build` pass. *Proof:* reviewer re-runs and pastes results.

## Safeguards that apply

- Server-side secrets: no keys in client code. Diff adds none.
- No student message content in logs: no new logging.
- Ownership and RLS: no route changes; checked by item 25.
- Reserve → call → reconcile: no billable call added; quiz start unchanged (item 20).
- No silent model substitution: AI pickers stay and still send to the chosen AI.
- Truthful citations and source evidence: item 19.
- Payments disabled: untouched.
- Config values stay in `config/`: no new limits, IDs or flags.
- Design tokens only, 16px, 4.5:1, no new dependencies: items 21–23.

## Human review needed

None expected. This PR must not touch auth or sign-up, billing or budgets, migrations, or make live paid model calls. If the diff touches `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations` or adds live model calls, that part is **HUMAN REVIEW REQUIRED** and the PR gets `needs-human`. Otherwise this is a safe change and ends with auto-merge per AGENTS.md.

## Rounds

| Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|
| 2026-12-21 | 03eebca | CHANGES_REQUESTED | 5 tester bugs plus 2 of the reviewer's (see Round 1) | lint, typecheck, test (161 files, 1,605 passed, 9 expected fail), build: all pass |
| 2026-12-21 | 72114f6 | CHANGES_REQUESTED | 1: tester bug R2-1, offline save message replaced by the reload's (see Round 2) | lint, typecheck, test (162 files, 1,622 passed, 9 expected fail), build: all pass |
| 2026-12-21 | 71f3a45 | PASS | none blocking (see Round 3) | lint, typecheck, test (165 files, 1,662 passed, 8 expected fail), build: all pass |

### Round 1 — 2026-12-21, commit 03eebca (build 038561a, tester report 03eebca)

**Verdict: CHANGES_REQUESTED**

**Feature session decision, recorded here:** the 4a updater fixes all five tester bugs in this PR, because they are small and sit in 4a's own files. The reviewer agrees. Bug 2 is #145 COURSE-3, which this checklist listed as out of scope. The audit already says "Fix: PR 4", so fixing the save paths here is a small scope change the feature needs (AGENTS.md, Features step 7). It must be noted on the issue and in the handoff. The disabled Connect Google and Connect Outlook buttons at 3.67:1 (light) stay as they are. The reviewer agrees: WCAG 1.4.3 exempts text in inactive controls, and the buttons look disabled and carry a "not configured" title. They were also already like this before 4a.

**Checks I ran** (all through `safe-env.sh`, so `LIVE_MODELS=off` and no provider keys or remote Supabase):
- `npm run lint`: exit 0, no warnings.
- `npm run typecheck`: exit 0.
- `npm test`: 161 files passed; 1,605 tests passed, 9 expected fail (the #145 `it.fails`, unchanged).
- `npm run build`: exit 0.

**Scope:** `git diff --stat main...HEAD` lists 17 files. Each is the change (course hub, workspace, calendar, quiz, ui, the two CSS files, `lib/courses/draft-check.ts`), its tests, the dated note in `docs/COURSE_WORKSPACE.md`, the audit doc, the handoff, this review and the tester report. There are no harnesses, screenshots, logs, configs or dependencies, and no edits to `app/api/`, `config/`, `lib/auth`, `proxy.ts`, `lib/billing`, `supabase/migrations` or `app/chat/chat-app.tsx`.

**Problems, most serious first** (line numbers are at 03eebca):

1. `components/course-workspace.tsx:150`: "Enter course manually instead" runs `setRevision(null);setDraft(empty())` inside the revised-syllabus dialog, so a student updating a course ends up with a blank "New course" form and can make a duplicate course (tester bug 3). **Done looks like:** when `revision` is set, the button is hidden or opens Edit course for that course. Add a component test that the revision dialog doesn't lead to a blank New course draft.
2. `components/course-workspace.tsx:16` (`api()`) and `components/course-calendar.tsx:16` (`localApi()`): a network failure shows the raw "Failed to fetch" on manual create, Edit course and saving an event (tester bug 2, #145 COURSE-3 for these paths). **Done looks like:** wrap the `fetch` in a catch that gives the plain offline wording the delete and archive paths already use (`course-workspace.tsx:106`/`:119`: "You're offline, so nothing was saved. Reconnect, then try again." or "Orbit couldn't be reached…"). Reuse that wording in one place rather than a third copy. The form keeps its values. Add a component test with `fetch` rejecting. Update COURSE-3 in `docs/STUDENT_FEATURE_AUDIT.md` to say which paths are fixed in 4a and which remain (quiz and section screens, if they are not covered).
3. `components/course-hub.css:10` with the new phone rule at `:269`: in the empty and archived-only states at 375px, about 95px of blank space sits between New course and the page heading (tester bug 1, caused by 4a). **Done looks like:** `align-content: start` (or `grid-template-rows: auto 1fr`) on `.hub-layout` at phone width, with the drawer-open layout unchanged. The tester re-measures the gap at 375×812 in the empty and archived-only states.
4. `components/course-hub.css:33` (`.hub-icon-button` 36×36) and the `.calendar-view button` rule in `components/course-workspace-revamp.css:6`: on phone, the calendar Previous and Next buttons are 36px and the Day, Week, Month and Agenda buttons are 38px tall (tester bug 4). **Done looks like:** at most 700px wide, the calendar toolbar's Previous, Next and view buttons are at least 44×44. Scope the rule to `.calendar-toolbar`, because `.hub-icon-button` is also used in the file grid. The tester re-measures with no sideways scroll at 375px.
5. `components/course-hub.tsx:23` (`TaskRow`): the type badge is followed by the kind text, so rows read "Assignment Assignment" (tester bug 5). **Done looks like:** the kind text doesn't repeat the badge (show it only with `showCourse`, or only when it differs from the badge). Add a component test that a task row's text doesn't contain the type twice.
6. Checklist item 13 (action inventory) can't be checked yet. **Done looks like:** `docs/reviews/feature-146-orbit-only-4a-pr.md` has the before/after table of every course, quiz and calendar action. It must list the removed duplicates: sidebar and header "Create course", the "Start with a syllabus" and "Create a course" quick actions, and the empty-state create buttons, all now New course. It must also cover the "Connect or export" section, the "Open" button on saved quizzes (changed from primary to secondary style) and the "Course details" → Details tab. I will compare it against the diff in the next round.
7. Handoff and issue: record the decisions on bug 2 (COURSE-3 partly in 4a) and on the disabled Connect contrast in `docs/handoffs/2026-12-19-orbit-only.md` and as an issue comment.

**Suggestions (not blocking):**
- The "…" course menu has `role="menu"`, but the arrow keys don't move between its items (this predates 4a). Either drop `role="menu"` or add arrow keys, in 4b or later.
- `docs/COURSE_WORKSPACE.md:5` ends with a trailing space.

**Checklist status at 03eebca:**
- Met (component tests plus tester evidence): 1, 4, 5, 6, 7, 8, 9, 10, 11 (only calendar event code uses `--course-color` and `courseColor(`: `course-calendar.tsx:37`, `course-workspace-revamp.css:10,63`), 12, 15, 16, 17, 18, 19 (409 message shown, no saving code changed), 20, 21, 22 (dots are `aria-hidden` and the count carries the meaning; I found no raw hex or palette colours in the added lines; the disabled-control exception is above), 25, 26.
- Met in substance: 3. `settings-dialog.tsx:508` "New course in the sidebar" is still true on desktop, and on phone New course shows above the page.
- Also met: 14 (apart from the arrow-key suggestion) and 23 (no sideways scroll on any listed screen).
- Not met: 2 (the manual path works, but problem 1 turns the revision path into a create) and 24 (problems 2 and 3).
- Not verifiable here: syllabus review → confirm, Check source on extracted items, revision comparison and real quiz cards, because they need live models, which this feature doesn't allow. 13 waits for the PR description (problem 6).

**Safeguards:** no new secrets, logging, routes, billable calls, model choice changes, payment or `config/` changes. Ownership and RLS were checked by the tester with two synthetic accounts (item 25).

**Human review:** none. The diff touches no auth, sign-up, billing, budgets or migrations and makes no live paid calls. This is a safe change that ends with auto-merge once it passes.

### Round 2 — 2026-12-21, commit 72114f6 (fixes e960b36, merge of origin/main 8f471f2 at db46b4f, tester Round 2 72114f6)

**Verdict: CHANGES_REQUESTED**

**Checks I ran** at 72114f6, all through `safe-env.sh` (`LIVE_MODELS=off`, no provider keys, no remote Supabase):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 162 files passed; 1,622 tests passed, 9 expected fail (the #145 `it.fails`, unchanged). The updater reported 1,615 before the merge of `origin/main`; the extra 7 come with the merge.
- `npm run build`: exit 0.

**Scope:** `git diff --stat 8f471f2...HEAD` lists 20 files. Each is the change (course hub, workspace, calendar, quiz, ui, the two CSS files, `lib/courses/draft-check.ts`, `lib/courses/network.ts`), its tests (`*.test.ts(x)` next to them), the dated note in `docs/COURSE_WORKSPACE.md`, the audit doc, the handoff, this review, the tester report and the PR description. No harnesses, screenshots, logs, configs or dependencies. No file under `app/api/`, `config/`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing` or `supabase/`, and no `package.json` change.

**Round 1 problems:**
1. Revised-syllabus dialog: met. `manualEntry(revision)` in `components/course-workspace.tsx` gives "Edit course details instead" and opens Edit course for that course; component test in `components/course-workspace.test.tsx`; tester saw one PATCH, no POST, course count unchanged and `syllabus_id` kept.
2. "Failed to fetch": met in substance, with a regression (problem 1 below). `lib/courses/network.ts` holds the one wording; `api()`, `localApi()`, archive and delete all use it; `lib/courses/network.test.ts` covers offline, unreachable, delete and pass-through. COURSE-3 in `docs/STUDENT_FEATURE_AUDIT.md` says which paths are fixed and which remain.
3. Gap under New course: met. `align-content: start` on the closed-drawer hub layout; tester measured 24px (was about 116px), drawer-open and desktop unchanged.
4. Calendar targets: met. Rule scoped to `.calendar-toolbar` at 700px or less; tester measured 44×44 and up at 375, desktop and file icons unchanged.
5. "Assignment Assignment": met. `TaskRow` drops the kind when the badge says it; component test in `components/course-hub.test.tsx`; tester read each row once.
6. Action inventory: met. `docs/reviews/feature-146-orbit-only-4a-pr.md` has the before/after table with the removed create controls, the "Connect or export" section, the saved-quiz Open style, the Details tab, the revision dialog, the task rows and the toolbar sizes. I compared it with the diff and found no moved or removed action missing. Its "How it was tested" and "Review" sections are still drafts, which is fine until PASS.
7. Decisions recorded: met. The handoff "PR 4a" decisions and the #146 issue comment of 2026-12-21 01:53 cover COURSE-3 in 4a and the disabled Connect contrast.

**Problems, most serious first** (line numbers at 72114f6):

1. `components/course-workspace.tsx:82` — the course-list reload effect depends on `busy`, so after a failed save it runs `GET /api/courses`; offline, that GET fails too and its catch calls `setError(e.message)`, replacing "You’re offline, so nothing was saved. Reconnect, then try again." with "You’re offline. Reconnect, then try again." on New course (manual) and Edit course (tester bug R2-1, caused by 4a's own fix). The student no longer reads that nothing was saved. I agree with the feature session's view that it is fixed here. **Done looks like:** a failed background reload never replaces an error that is already showing (or the reload is skipped while `navigator.onLine` is false), decided by a small exported pure helper (for example `reloadError(current, next)`) with a unit test showing that a set save error is kept and an empty error takes the load message. Other loads that fail on their own (first load, no save error) still show the load message. The tester re-runs New course and Edit course offline at 375 and 1280 and sees "…so nothing was saved…", then one save after reconnecting.

**Suggestions (not blocking):**
- When the fix lands, update the handoff "Checks" line to the post-merge count (1,622 at 72114f6, plus any new tests).
- The tester's out-of-scope finding (long unbroken course item title in the chat course chip, `components/orbit-chat.tsx:324`, sideways scroll at 375) should go in the handoff "Left for later" for PR 3. It predates 4a.
- The "…" menu arrow-key suggestion from round 1 is already recorded for 4b or later.

**Checklist status at 72114f6:**
- Met: 1, 2 (manual and revision paths; the syllabus path still can't be run without live models), 3, 4, 5, 6, 7, 8, 9, 10, 11 (only calendar event code uses `--course-color` and `courseColor(`: `course-calendar.tsx:38`, `course-workspace-revamp.css:10,65`), 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26.
- Not met: 24 (failed save with the network off must say nothing was saved; problem 1).
- Not verifiable here: syllabus review → confirm, Check source on extracted items, revision comparison and real quiz cards (they need live models, which this feature doesn't allow); real iOS Safari and Android (Chromium emulation only; the gap fix uses `:has()`, Safari 15.4+).

**Safeguards:** unchanged from round 1. No secrets, logging, routes, billable calls, model choice, payment or `config/` changes. Ownership and RLS rechecked by the tester with two synthetic accounts (item 25), and signed-out APIs return 401.

**Human review:** none. The diff touches no auth, sign-up, eligibility, billing, budgets or migrations and makes no live paid calls. Safe change; ends with auto-merge once it passes.

### Round 3 — 2026-12-21, commit 71f3a45 (fix f06e10c, merge of origin/main 13efd4d at fd5a261, tester Round 3 71f3a45)

**Verdict: PASS**

**Checks I ran** at 71f3a45, all through `safe-env.sh` (`LIVE_MODELS=off`, no provider keys, no remote Supabase):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 165 files passed; 1,662 tests passed, 8 expected fail.
- `npm run build`: exit 0.

**Expected-failure count (item 26):** 9 → 8 comes from `main`, not from 4a. The merged `origin/main` (`13efd4d`) turned PLUGINS-6's `it.fails` in `app/api/plugins/read/route.plugins-audit.test.ts` into a passing `it`. `git diff 13efd4d...HEAD` adds, removes or flips no `it.fails` or `it.skip` in any test file. The #145 COURSE `it.fails` are unchanged. I read item 26 as "only the known `it.fails` remain", which is met.

**Scope:** `git diff --stat 13efd4d...HEAD` (the merge base is `origin/main` `13efd4d`) lists the same 20 files as round 2. Each one is the change, its tests, the dated note in `docs/COURSE_WORKSPACE.md`, the audit doc, the handoff, this review, the tester report or the PR description. No harnesses, screenshots, logs, configs or dependencies. No file under `app/api/`, `config/`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing` or `supabase/`, and no `package.json` change. The round 3 fix `f06e10c` touches only `components/course-workspace.tsx` (one line), `lib/courses/network.ts`, `lib/courses/network.test.ts` and the handoff.

**Round 2 problem:**
1. Offline save message replaced by the reload's (R2-1): met. The course-list reload's catch in `components/course-workspace.tsx:82` now calls `setError(current=>reloadError(current,e.message))`. `reloadError` in `lib/courses/network.ts` keeps an error that is already showing and only fills an empty one. `lib/courses/network.test.ts` covers both cases. A stale error can't stick: `act()` still clears the error before each new save. The tester saw "…so nothing was saved…" stay for 3.2 seconds on New course and Edit course at 375 and 1280, then exactly one POST or PATCH after reconnecting. A first load that fails on its own still shows "You’re offline. Reconnect, then try again." with Reload.

**Tester's pre-existing find (feature session decision, recorded here):** an offline first load of Courses shows the "Your semester starts here… add your first one" empty state under the offline alert (`components/course-hub.tsx`, `HubEmpty`). It is the same on `main`, where only the wording differs, and checklist item 24 doesn't list it. The feature session leaves it for later to keep 4a small. **I agree it doesn't block.** It is still a real risk: a student could think their courses are gone and make duplicates. So it needs a tracked owner. Before the PR opens, the updater must add it to the handoff "Left for later" (`docs/handoffs/2026-12-19-orbit-only.md:57`, not there yet at 71f3a45) and to the #145 audit, with the expected fix: a "Courses couldn’t load" state, like the Quiz tab's, while the list failed to load.

**Before the PR (not blocking, part of step 6):**
- Finalize the "How it was tested" and "Review" sections of `docs/reviews/feature-146-orbit-only-4a-pr.md` from tester rounds 1 to 3 and this round, and remove the "Draft" note.
- Update the handoff "Checks" line to the counts above (165 files, 1,662 passed, 8 expected fail).

**Checklist status at 71f3a45:**
- Met: 1 to 26, with the evidence from rounds 1 and 2 and the round 3 retest. Item 24's failed-save-offline case is now met.
- Not verifiable here: syllabus review → confirm, Check source on extracted items, revision comparison and real quiz cards, because they need live models, which this feature doesn't allow. Also real iOS Safari and Android, because only Chromium emulation was used (the gap fix uses `:has()`, Safari 15.4+).

**Safeguards:** unchanged. No secrets, logging, routes, billable calls, model choice, payment or `config/` changes. The tester rechecked ownership with two synthetic accounts (B gets 404 or 409 on A's ids, and A's data is unchanged), and signed-out course and calendar APIs return 401.

**Human review:** none. The diff touches no auth, sign-up, eligibility, billing, budgets or migrations and makes no live paid calls. This is a safe change: after the updater's step 5 checks and step 6, it ends with auto-merge (step 7).
