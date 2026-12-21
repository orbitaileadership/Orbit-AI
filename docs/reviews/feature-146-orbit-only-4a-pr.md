Part of #146

> Draft. The "How it was tested" and "Review" sections are to be finalized after the next tester and reviewer round.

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

## How it was tested

To be finalized after the next round.

| Check | Result |
|---|---|
| `npm run lint` | to be finalized |
| `npm run typecheck` | to be finalized |
| `npm test` | to be finalized |
| `npm run build` | to be finalized |
| Phone (375×812) and desktop (1280×800), light and dark | Round 1: 5 minor bugs (blank gap under New course on phone, "Failed to fetch", revised-syllabus dialog making a new course, small calendar buttons, "Assignment Assignment"). All fixed in this PR; retest to be finalized |

## Review

To be finalized. Round 1: CHANGES_REQUESTED (`docs/reviews/feature-146-orbit-only-4a.md`). No human review expected: no auth, sign-up, billing, budget, migration or paid-call changes.

## Not verified yet

Syllabus review and confirm, "Check source", revision comparison and real quiz cards (these need live models, which this feature doesn't allow), Google and Outlook connect, staging, and real iOS or Android phones.

## Left for later

- Offline wording for uploads (resources and syllabus) and quizzes (#145 COURSE-3, still open for those paths).
- The "…" course menu has `role="menu"` but no arrow keys (PR 4b or later).
- The disabled Connect Google and Connect Outlook buttons are 3.67:1 in light. Disabled controls are exempt from the contrast rule, and they were like this before.

## Rollback

Revert this PR. No data or settings need restoring.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
