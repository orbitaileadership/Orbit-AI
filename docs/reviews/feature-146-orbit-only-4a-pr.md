Part of #146

## What students can now do

- Start a course from one place. There is one **New course** button, which offers a syllabus upload or typing the course in by hand.
- Move around a course with four short tabs that fit on a phone: **Overview, Assignments, Quiz, Details**.
- Read the month calendar on a phone. Each day shows up to three dots and the exact number of events. Pressing a day lists its events with full titles, course and time, with buttons to add an event on that day or open the day view.
- See each event's course in words. The course colour is now only a small marker on calendar events; the rest of the course pages are black, white and blue.
- See which field to fix. Pressing Confirm with a blank item title or a bad date marks that field, says what is wrong next to it, and moves to it.
- Read a plain message when the connection drops while saving a course or an event ("You're offline, so nothing was saved. Reconnect, then try again.") instead of "Failed to fetch". What they typed stays in the form.
- Update a course from a revised syllabus without making a second course by accident.

## Actions before and after

| Where | Before | After |
|---|---|---|
| Courses sidebar | "New course" | "New course" (the only create control). On phone it shows above Dashboard, Calendar and All courses while the drawer is closed |
| Calendar and All courses page heading | "Create course" button | Removed; use New course |
| Dashboard quick actions | "Start with a syllabus" and "Create a course" cards | Removed; New course opens the same dialog with both choices |
| No courses yet (empty state) | "Create your first course" button | No button; the text points to New course |
| Archived-only, All courses | "Create a course" button | No button; the text points to New course (Dashboard keeps "View archived courses") |
| Course tabs | Dashboard, Graded Sections, Quiz, and "Course details" set apart on the right | Overview, Assignments, Quiz, Details, in one row |
| Assignments tab | "Graded sections" heading, "Manage sections", "Search sections", "No sections to show" | "Assignments", "Manage assignments", "Search assignments", "No assignments to show" |
| Assignment page back link | "← Graded Sections" | "← Assignments" |
| Calendar toolbar | Connect Google, Connect Outlook / Teams and Export for Apple / .ics always shown | The same three buttons inside a closed "Connect or export" section |
| Phone month view | Two letters of each event title per day | Dots and a count per day; pressing a day shows its list with "Add event on this day" and "Open day view" |
| Saved quizzes | "Open" in the main (blue) style | "Open" in the secondary style, named "Open <quiz> quiz" for screen readers, so Start is the one main action on Quiz |
| Revised-syllabus dialog | "Enter course manually instead" opened a blank New course form | "Edit course details instead" opens Edit course for that course. Creating a course still offers "Enter course manually instead" |
| Task rows (Overview, Assignments) | "Assignment Assignment" (badge, then the kind again) | The type once; the kind is added only when the badge is more specific, e.g. "midterm" then "Exam" |
| Calendar Previous, Next and view buttons on phone | 36×36 and 38px tall | At least 44×44 |
| Course "…" menu (Archive, Delete) | Unchanged | Unchanged |

## What changed

- **Course hub** (`components/course-hub.tsx`, `components/course-hub.css`): one New course control, the four tabs, Assignments wording, neutral course cards, and the task row fix. On phone the hub rows keep their content height, so no blank space opens under New course on short pages.
- **Course workspace** (`components/course-workspace.tsx`): tab names, Confirm marks fields to fix (`lib/courses/draft-check.ts`, same rules as the server, which still checks everything), manual-entry wording that never says "extract", and the revised-syllabus dialog fix.
- **Calendar** (`components/course-calendar.tsx`, `components/course-workspace-revamp.css`): phone month dots and day list, course colour only on events, "Connect or export" section, 44px toolbar buttons on phone.
- **Quiz** (`components/course-quiz.tsx`): saved quiz Open is a secondary button.
- **Offline wording** (`lib/courses/network.ts`): one place for the "offline" and "couldn't be reached" messages, used by course and calendar saves and loads, archive and delete.
- **Docs**: dated note in `docs/COURSE_WORKSPACE.md`; COURSE-2, COURSE-3 (partly), COURSE-4 and COURSE-8 updated in `docs/STUDENT_FEATURE_AUDIT.md`; the feature handoff.
- No saved data, API route, extraction, review, source evidence, quiz start, `config/` or database change.

## Fixes from the #145 audit

- **COURSE-2** (Confirm looked dead with a blank item title): fixed. Confirm marks the field, says what is wrong and moves to it.
- **COURSE-4** (course tabs ran off a phone screen): fixed. Four short tabs fit at 375px.
- **COURSE-8** (manual create and edit talked about extraction): fixed.
- **COURSE-3** ("Failed to fetch"): partly fixed. Course and calendar saves, loads, archive and delete now show plain wording. Uploads and quizzes still show the raw error, and an offline first load still shows the "first course" empty state (see "Left for later").

## How it was tested

Run locally on December 21, 2026 at the reviewed code, up to date with `main` (`13efd4d`), with live models off and provider keys removed. Demo replies only, no paid calls.

| Check | Result |
|---|---|
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | Passed: 165 files, 1,662 tests. 8 more are the expected failures from #145's bug audit (unchanged by this PR; one fewer than before because `main` fixed PLUGINS-6) |
| `npm run build` | Passed |
| Phone (375×812) and desktop (1280×800), light and dark | Three tester rounds, below |
| Offline, signed out, another student's data | Offline saves keep the form and retry once; signed-out course and calendar requests return 401; a second synthetic account gets 404 or 409 on the first account's course and events, and nothing of theirs changes |

New tests: `lib/courses/draft-check.test.ts`, `lib/courses/network.test.ts`, `components/course-workspace.test.tsx` and updated course hub and calendar tests.

**Student-tester findings and fixes** ([report](feature-146-orbit-only-4a-tester.md)):

- Round 1: 5 minor bugs. A blank gap under New course on phone (caused by this PR); "Failed to fetch" when saving offline; the revised-syllabus dialog could start a second course; calendar Previous, Next and view buttons under 44px on phone; task rows saying the type twice ("Assignment Assignment"). The last four were already on `main`. All fixed.
- Round 2: the round 1 fixes held, apart from one new minor bug (R2-1): saving a course offline showed "You're offline. Reconnect, then try again." without "nothing was saved", because a background reload replaced the save's message. Fixed: a failed reload no longer replaces a message that is already showing.
- Round 3: no bugs in this PR. R2-1 retested at both sizes; quick regression of events offline, tabs, the phone month view, ownership and signed-out use all passed. One older issue noted (offline first load shows the "first course" empty state), left for later.

## Review

Reviewer verdict: **PASS** in round 3, after CHANGES_REQUESTED in rounds 1 (the five tester bugs, the action table and recording decisions) and 2 (bug R2-1). Review: `docs/reviews/feature-146-orbit-only-4a.md`.

No human review required: the change touches no login, sign-up, eligibility, billing, budgets, `config/`, API routes or database, and makes no paid model calls. Safe change, so it merges automatically once required checks pass.

## Not verified yet

- Live-model paths: syllabus review and confirm, "Check source", revision comparison and real quiz cards. This feature doesn't allow live model tests.
- Real iOS and Android phones (only Chromium phone emulation was used; the phone gap fix needs Safari 15.4 or newer).
- Google and Outlook connect (not configured locally).
- Staging and production after deploy. Next step: check Courses and Calendar on the Vercel deploy at phone and desktop size once this merges.

## Left for later

- Offline wording for uploads (resources and syllabus) and quizzes (#145 COURSE-3, still open for those paths).
- An offline first load of Courses shows "Your semester starts here… add your first one" under the offline alert, so a student could think their courses are gone. It was already like this on `main`. Expected fix: a "Courses couldn't load" state with Reload, like the Quiz tab's. Tracked in the handoff and under COURSE-3 in the #145 audit.
- The "…" course menu has `role="menu"` but no arrow keys (PR 4b or later).
- The disabled Connect Google and Connect Outlook buttons are 3.67:1 in light. Disabled controls are exempt from the contrast rule, and they were like this before.

## Rollback

Revert this PR. No data or settings need restoring.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
