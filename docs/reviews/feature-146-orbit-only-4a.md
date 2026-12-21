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
