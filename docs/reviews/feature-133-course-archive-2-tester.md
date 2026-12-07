2 bugs found

This is the student-tester report for feature #133 PR 2 (archive and restore a course). Branch `feature/133-course-archive-2`, commit `c1a3475`. Date: December 7, 2026.

## Environment

- **No live models, no production writes, no migration.** `LIVE_MODELS` was off for every process. I made no live model calls and no writes to any database. Migration `0029` was **not** applied anywhere.
- **Real app on port 3133:** started with `LIVE_MODELS=off npx next dev -p 3133`. I used it for signed-out checks only. The worktree `.env.local` points at the production Supabase project, so I created no accounts there.
- **Signed-in screens:** I used the fake-fetch fixture from PR 1, outside the repo on port 3134. It runs the real `StudentApp`, `ChatApp`, `OrbitChat`, `CourseWorkspace`, `CourseHub`, `FolderBrowser`, `ProjectDialog` and `CourseCalendar` from `c1a3475`. The fake API copies the PR's route rules:
  - `GET /api/courses` returns `{courses, archived}`.
  - `POST /api/courses/:id/archive` takes `{archived}`, checks ownership and is idempotent.
  - It has modes for a slow network, offline, a 500 (`save_failed`) and "pre-migration" (all courses active, archive returns `503 db_setup`).
  - Seed for `student-a@example.test`:
    - "Synthetic Biology 1001", with the section folder "Lab Report 1" linked from an assignment.
    - "My own notes", a plain folder linked to the course.
    - A custom event "Bio study group" on Biology.
    - A course chat, a section chat and an Orbit chat.
    - "Synthetic Calculus 1000", with a custom event "Calc review".
    - Later, a 110-character course name with `’` and an emoji.
  - Location: `C:/Users/noaht/AppData/Local/Temp/claude/s/003016037900/scratchpad/fx/` (not committed).
  - Results that come from the fake API are marked "stub-backed".
- **Browser:** built-in browser at 375×812 and 1280×800, light and dark. I used real key presses for the menu, Cancel, Escape and Try again paths.

## Bugs

### 1. The archived course page says "Nothing outstanding" even when the course has unfinished work (minor)

- **Where:** course page of an archived course, Dashboard tab, "Key tasks" panel. All sizes.
- **Code:** `components/course-hub.tsx`. `work` is built only from active `courses`, and Key tasks filters `work` by `course.id`. The PR already passes `[...courses, course]` to `CourseCalendar` for an archived course, but Key tasks gets no equivalent.
- **Steps:**
  1. Archive "Synthetic Biology 1001", which has "Lab Report 1" due in 3 days and not started.
  2. All courses → Archived courses → click the course name.
- **Expected:** Key tasks lists "Lab Report 1", as it does for the same course when active. The calendar on the same page does show it.
- **Actual:** "Nothing outstanding", with "Add assignments or review your syllabus to plan what comes next." That is misleading: the student may think the course data was lost, and the hint tells them to add work that already exists.
- **Test (fails):** `components/course-hub.test.tsx` › "Archived course page (student-tester)" › "lists the archived course's own unfinished work in Key tasks instead of 'Nothing outstanding'".

### 2. The archived banner shows the month in lower case: "archived dec 7, 2026" (minor, cosmetic)

- **Where:** the archived course page banner. `components/course-hub.tsx` builds it as `archivedOn(course.archived_at).toLowerCase()`, which lower-cases the whole formatted date, not just the word "Archived".
- **Steps:** open any archived course.
- **Expected:** "This course is archived (archived Dec 7, 2026)." The archived list row shows "Archived Dec 7, 2026" correctly.
- **Actual:** "This course is archived (archived dec 7, 2026). It’s hidden from your active lists; nothing in it was deleted." In locales where month names are capitalised, they also come out wrong.
- **Test (fails):** `components/course-hub.test.tsx` › "Archived course page (student-tester)" › "keeps the month name capitalised in the archived banner".

## What passed

| Check | Result |
|---|---|
| Menu | **Pass.** Course options shows "Archive course" above "Delete course". Each item is 40px high, and opening the menu focuses "Archive course". At 375px the menu sits at x 135–343, inside the screen. An archived course's menu offers only "Delete course". |
| Confirmation | **Pass.** The dialog is labelled ("Archive Synthetic Biology 1001?") and says the course leaves active lists, nothing is deleted, chats stay in history, and where to restore it. There is no typed name. Opening it focuses Cancel. At 375×812 it is 341px wide and fits. |
| Cancel / Escape | **Pass** with real key presses at 1280×800. Escape, and Enter on Cancel, both close the dialog with no `archive` request, and focus returns to "Course options". |
| Slow / double click | **Pass.** With a 2 s delay, "Archiving course…" (`role="status"`) shows. Cancel and "Archiving…" are disabled. Two clicks sent 1 request. Double Escape while pending kept the dialog open. |
| 500 / offline / pre-migration | **Pass.** A 500 shows the alert "Nothing changed. Please try again." with focus on "Try again". Offline shows "Orbit couldn’t be reached, so nothing changed. Check your connection, then try again." with focus on Try again. A `503 db_setup` shows "Archiving needs a database update (migration 0029) that isn’t installed yet. Nothing changed." In every case the course page stayed as it was. |
| After archive | **Pass (stub-backed).** The page lands on All courses with focus on the `h1` (`:focus-visible`, outline shown). The course is gone from the active cards, the hub sidebar (count 1), the Dashboard ("Lab Report 1" gone), the Calendar (no Biology deadline, and the custom event "Bio study group" is hidden while "Calc review" still shows), the ChatGPT course tree and the Orbit course tree. No page reload was needed. It appears under "Archived courses" as "Fall 2026 · Archived Dec 7, 2026" with "Restore". |
| Chats and folders of the archived course | **Pass (stub-backed).** "Cell membrane question" (course chat) and "Lab report outline" (section chat) moved to the plain Chats list in ChatGPT, and "Orbit biology chat" to Orbit's Chats. Both ChatGPT chats open with their messages, with no console errors. "Lab Report 1" and "My own notes" show ungrouped under Folders. Editing "My own notes" shows the course select as "Synthetic Biology 1001 (archived)", and saving sent `courseId` = the archived course, so the link is kept. |
| Restore from Archived courses | **Pass.** The button's `aria-label` is "Restore Synthetic Biology 1001". With a 500 and two clicks, 1 request was sent. During the request it reads "Restoring…" (disabled, with a status). After the failure the alert says "Nothing changed. Please try again.", the button reads "Try again" (`aria-label` "Try again: restore …") and has focus. On success (phone), focus goes to the "All courses" `h1`, the course card is back and the archived count drops. |
| Restore from the course page banner | **Pass (stub-backed).** Afterwards the banner is gone, focus is on the course `h1`, the menu offers Archive again, and Key tasks shows "Lab Report 1". The course is back in the hub sidebar, the Calendar ("Bio study group" shows again), and the ChatGPT and Orbit trees with its section and folders. Its chats are grouped under it again. The archived section is gone. |
| Only archived courses | **Pass.** Dashboard: "No active courses" with "View archived courses". All courses: "No active courses", "Create a course" and the archived list (3 rows, including the 110-character name, which wraps). |
| Pre-migration list | **Stub-backed plus route tests.** With the fake API in pre-migration mode, all courses showed as active cards and there was no Archived section. The real route fallback (`42703`/`PGRST204` on `archived_at` → all courses active, `archived: []`) and archive → `503 db_setup` are covered by `app/api/courses/archive-list.test.ts` and `app/api/courses/[id]/archive/route.test.ts`. I also read the code: the archive route's first `select('id,archived_at')` fails with `42703`, `dbError` maps that to `db_setup`, and nothing changes. **I could not check this signed in on the real server**, because signed out returns 401 before the database is read. |
| Signed out (real server 3133) | **Pass.** `POST /api/courses/<uuid>/archive` returns `401 {"error":"not_signed_in"}`. A malformed id and a junk auth cookie also return 401. `GET /api/courses` returns 401. `GET …/archive` returns 405. |
| Contrast (≥ 4.5:1) | **Pass.** Light: dialog text 18.96, Archive/Try again (`hub-primary`) 6.05, alert 16.57, status 18.96, menu "Archive course" 16.57, "Delete course" 5.61, archived heading/name/Restore 18.96, archived note and date 7.52, count 6.57, banner 16.57, banner button 18.96. Dark: dialog text 17.94, Archive/Try again 7.1, alert 16.82, menu 16.82 / 7.2, archived heading/name/Restore 17.94, note and date 8.76, count 8.21. The CSS diff uses tokens only. |
| Layout | **Pass.** `scrollWidth` is 375 at 375×812 in every state (menu, dialog, archived list, banner, after archive and restore). There is no horizontal overflow at 1280×800. On phone the Restore buttons are 40px high and full width. |
| Another student | **Route tests only:** `app/api/courses/[id]/archive/route.test.ts` (another student's id, folder id and malformed id all return 404) and `archive-list.test.ts`. Two-account isolation in a real database is awaiting staging. |
| Tests | `env -u TAVILY_API_KEY npx vitest run` on `c1a3475`: **140 files / 1403 tests passed**. With my 2 new tests: 2 fail, on bugs 1 and 2. |

## Not checked

- **Real database:** archive and restore against Supabase, RLS with two accounts, and the real pre-migration responses while signed in. The migration must not be applied, the env points at production, and there is no local database. These are awaiting staging after `0029` is applied there.
- **Sending a new message in a chat of an archived course:** this needs the real chat route.
- **Real network throttling and offline mode, and real phones:** simulated with the fake `fetch` and emulation.

## Files

- Committed: this report only.
- Test changes left **uncommitted** in the worktree: `components/course-hub.test.tsx`, which adds the 2 failing tests above.
- Fixture and logs (not committed): `C:/Users/noaht/AppData/Local/Temp/claude/s/003016037900/scratchpad/` (`fx/`, `dev3133-pr2.log`, `fx3134-pr2.log`).
- Both dev servers were stopped and the viewport was reset.
