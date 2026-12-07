5 bugs found

Student-tester report for feature #133 PR 1 (delete a course). Branch `feature/133-course-archive-1`, commit `46747c3`. Date: December 7, 2026.

## Environment

- `LIVE_MODELS` was off for every process. I ran `LIVE_MODELS=off npm run dev -- -p 3133`, so the process environment overrode `LIVE_MODELS=on` in the worktree `.env.local`. I made no live model calls. Live model tests are not allowed for #133.
- **Real app on port 3133:** I used it for signed-out page and API checks only.
- **No synthetic accounts in the real database.** The worktree `.env.local` points at the production Supabase project `rcfnptnaoncfsavxgybc` (`docs/ACCESS_AND_ENVIRONMENTS.md`, `docs/CURRENT_STATE.md`), and Docker, needed for a local Supabase, was not running. So I did not create the two synthetic accounts, upload files or delete anything in that database. The brief's seed (manual course, section folder, uploaded files, course and section chats, second course, second student) was built instead as synthetic data in a fixture.
- **Fixture:** the real `StudentApp`, `ChatApp`, `CourseWorkspace`, `CourseHub` and `OrbitChat` from this commit, run outside the repo on port 3134 with an in-page `fetch` stub.
  - Accounts: `student-a@example.test` and `student-b@example.test`. Courses: "Synthetic Biology 1001" (with a "Lab Report 1" section folder, a student-made folder "My own notes", a course file, a course chat, a section chat, an Orbit chat and a calendar event), "Synthetic Calculus 1000", and B's "Chimie Générale 1301".
  - The stub's `DELETE` copies the route's rules: 404 for a malformed or non-owned id, folders under the course removed, non-attachment files "removed from storage", chats and events unlinked.
  - It has modes for slow, offline and 500 responses.
  - Location: `C:/Users/noaht/AppData/Local/Temp/claude/s/003016037900/scratchpad/fx/` (not committed). Results that depend on the stub are marked as stub results below.
- **Browser:** Claude desktop built-in browser at 375×812 and 1280×800, light and dark (`prefers-color-scheme` emulation). I checked the DOM, focus and computed colours on the live page. No screenshots were saved.

## Bugs

### 1. Deleting a course also permanently deletes folders the student made and linked to the course, and their files (major)

- **Where:** `DELETE /api/courses/:id`, `app/api/courses/[id]/route.ts` lines 45–53 (the `folders` query takes every `is_folder` row with `parent_course_id = id`). Also the dialog text in `components/course-hub.tsx` (DeleteCourseDialog). Affects all screen sizes.
- **Why it happens:**
  - Students can create a normal folder with "Course (optional)" set, or move an existing folder into a course. Chat sidebar → Folders → New folder uses `components/project-dialog.tsx`, then `POST /api/projects` with `courseId`, or `PATCH /api/projects/:id` with `courseId`.
  - Those folders get `parent_course_id = course`, exactly like the graded-section folders that `app/api/courses/[id]/assignments/[itemId]/route.ts` creates.
  - The new route treats every such folder as a graded section and deletes it with all its non-attachment files.
  - The dialog only says "The course, its graded sections and the files uploaded to them are removed." Before this PR, deleting a parent course detached its folders (`on delete set null`, and the old `docs/COURSE_WORKSPACE.md` line 69).
- **Steps:**
  1. As a synthetic student, create course "Synthetic Biology 1001".
  2. In the chat sidebar, Folders → New folder, name it "My own notes", set Course to "Synthetic Biology 1001", and upload a file into it.
  3. Open the course → Course options → Delete course, type the name and press Delete course.
- **Expected:** "My own notes" and its file survive, detached from the course, because the student was only told about graded sections. Or, at minimum, the dialog names these folders before anything is deleted.
- **Actual:** the folder row is deleted and its file is removed from storage. This can't be undone.
- **Evidence:**
  - Code inspection.
  - A new route test that fails: `app/api/courses/[id]/route.test.ts` → "DELETE /api/courses/:id with a student-made folder linked to the course › deletes the graded section but keeps a plain folder the student linked to the course, and its files". It fails with `expected false to be true` at the "notes folder still exists" assertion.
  - The fixture reproduced the same outcome, but only because it copies the route's rule.
- **Suggestion:** treat only folders referenced by `course_data.items[].folderId` as graded sections. Detach other linked folders (`parent_course_id: null`) and leave their files alone.

### 2. Cancel and Escape do not return focus to the Course options button (minor)

- **Where:** course page, Course options → Delete course dialog, `components/course-hub.tsx` `CourseOptions` (`onClose={() => { setConfirming(false); trigger.current?.focus(); }}`). Tested at 1280×800 and 375×812.
- **Steps:**
  1. Open a course.
  2. Tab to Course options and press Enter, then Enter on "Delete course".
  3. Press Escape, or Tab to Cancel and press Enter.
- **Expected:** focus is back on the "Course options" button (checklist item 17).
- **Actual:** `document.activeElement` is `<body>`. Real key presses gave the same result for both Escape and Cancel.
- **Likely cause:** `trigger.focus()` runs while the native modal `<dialog>` is still open. `showModal` makes the rest of the page inert, so the focus call is ignored. Then the cleanup `d.close()` restores focus to the menu item, which has already been removed.
- **Also seen:** after a successful delete, focus is left on `<body>` on the All courses page.
- **Test:** none added. The component tests use `renderToStaticMarkup` and can't check focus.

### 3. Pressing Escape twice while deleting hides the dialog for good, and "Delete course" stops working (minor)

- **Where:** `DeleteCourseDialog` in `components/course-hub.tsx`. `onCancel` calls `preventDefault()`, but Chrome's close-watcher rules make a second cancel without new user activation non-cancelable. Tested at 1280×800 in Chrome (built-in browser). An Android back gesture during the request is likely to hit the same path, but I did not test that.
- **Steps:**
  1. Course options → Delete course, then type the exact name.
  2. On a slow connection, press Delete course.
  3. While "Deleting course…" shows, press Escape twice quickly.
- **Expected:** the dialog stays open (the request is still running), then shows the result or the error with Try again.
- **Actual:**
  - The native dialog closes (`dialog.open === false`) while React still has it mounted. The student never sees the progress status or the error alert.
  - If the request fails, the failure is silent.
  - Course options → Delete course then does nothing: `confirming` is already `true`, so no new dialog mounts and `showModal()` is not called again. It only works again after leaving the course page.
- **Possible fix:** listen for the dialog's `close` event and sync it back to React state, or reopen the dialog while `sending` is true.

### 4. Course names with a curly apostrophe or a decomposed accent can't be confirmed by typing (minor)

- **Where:** `courseNameMatches` in `components/course-hub.tsx` (strict `typed.trim() === name.trim()`). Affects all screen sizes.
- **Steps:**
  1. Have a course named "Introduction to … Children’s Literature …". Syllabus extraction and phone keyboards often produce `’`.
  2. Open the delete dialog and type the name on a desktop keyboard (straight `'`).
- **Expected:** the name the student sees and types is accepted.
- **Actual:** Delete stays disabled. The reverse also happens: iOS smart punctuation types `’` for a name stored with `'`. That reverse case is from the code; I did not check it on a real iPhone.
- **Also:** a name stored in NFD (decomposed accents, for example text pasted from some PDFs) never matches a typed NFC "é". In the fixture, the NFD value left the button disabled. Copy-paste from the bold name in the label works around both problems.
- **Tests (both fail):** `components/course-hub.test.tsx` → "Delete course name match with apostrophes and accents" (2 tests).
- **Suggestion:** normalize to NFC and fold `’‘` to `'` (and `“”` to `"`) on both sides before comparing.

### 5. Confirmation label breaks into three lines, and the warning is not shown in the danger colour (minor, cosmetic)

- **Where:** delete dialog at both sizes and in both themes. The `.workspace-dialog` label is `display:flex` (column), and the `<strong>` is a block.
- **Actual:**
  - The label reads "Type the course name," / "**Synthetic Biology 1001**" / ", to confirm". The comma is orphaned at the start of a line.
  - `.hub-delete-warning` asks for `color: var(--danger)`, but the computed colour is the muted body colour, for example `rgb(166,174,198)` in dark. An existing dialog paragraph rule overrides it. The contrast is still fine (7.52:1 light, 8.76:1 dark), but the "can't be undone" line doesn't stand out as intended.
- **Expected:** one readable sentence, for example "Type **Synthetic Biology 1001** to confirm", and the warning in the danger colour.

## What passed

| Check | Result |
|---|---|
| Menu (1280×800, 375×812) | **Pass.** "Course options" is a 44×44 button with `aria-haspopup="menu"`. `aria-expanded` toggles. Opening the menu focuses "Delete course" (`role="menuitem"`). Escape closes the menu and returns focus to the button. The menu (208px wide) fits on screen at 375px: the button is at x 299–343 and the menu is right-aligned. With a 110-character course name including an emoji, the button stays at the top right and the page has no horizontal scroll. |
| Dialog content | **Pass.** It names the course, says "This permanently deletes the course. It can’t be undone.", and lists the course, sections and files removed, chats kept, and attachments and other courses' evidence kept. `aria-modal="true"` is set, the dialog is labelled, and the input gets focus on open. At 375×812 it fits (341px wide, scrolls if needed, `scrollWidth` 375). |
| Typed name | **Pass** for the core rule. A partial name, a lowercase name, the other course's name and an empty field all keep Delete disabled. Pressing Enter with a partial name sends nothing. The exact name with leading and trailing spaces enables Delete. "Chimie Générale 1301" typed on the keyboard matches. Double spaces inside the name do not match (strict, as documented). |
| Cancel / Escape send nothing | **Pass:** no `DELETE` was recorded. The focus return fails (bug 2). |
| Loading / double click | **Pass.** With a 1.5–3 s delay, a `role="status"` "Deleting course…" appears. The input, Cancel and Delete ("Deleting…") are disabled and `aria-busy="true"` is set. A real double-click on Try again sent exactly 1 request, and two programmatic clicks also sent 1. A single Escape during the request is ignored correctly (see bug 3 for two presses). |
| Offline / 500 / Try again | **Pass.** Offline (fetch throws) shows the alert "Orbit couldn’t be reached. Check your connection, then try again." A 500 `delete_failed` shows "The course was not deleted. Some of its files may already have been removed or kept for chats. Try again to finish deleting it." The dialog stays open with the typed name kept, and the button becomes "Try again", which re-sends the request. |
| After success | **Pass (stub-backed).** The dialog closes and the page lands on "All courses". The course is gone from the library cards, the hub sidebar (Your courses), the Dashboard (its "Lab Report 1" no longer shows), the Calendar (no Biology items), the chat sidebar course tree and the Orbit course list, with no page reload. On phone, deleting B's only course showed the "Your semester starts here" empty state. |
| Former chats open | **Pass (stub-backed).** "Cell membrane question" (course chat) and "Lab report outline" (section chat) now appear under Chats and open with their messages. The Orbit chat stays listed. A follow-up turn in a former section chat was not checked: that needs the real chat route. |
| Contrast (4.5:1) | **Pass.** Light: title, label and Cancel 18.96, warning 7.52, Delete/Try again 6.41, alert 6.57, status 7.52, menu item 5.61. Dark: title and Cancel 17.94, warning 8.76, Delete/Try again 7.68, alert 8.21, status 8.76, menu item 7.2. Danger on danger-surface in dark is `#ff7a7a` on `#2a0f16` (well above 4.5). The diff uses only tokens (`--danger`, `--danger-surface`, `--ink`, `--line`, `--composer`, `--brand`), with no raw colours. |
| Layout | **Pass.** No horizontal scroll at 375×812 (`scrollWidth` 375) or 1280×800, in light or dark, with or without the dialog. |
| Signed out (real server, port 3133) | **Pass.** `DELETE /api/courses/<uuid>` returns `401 {"error":"not_signed_in"}`, and so does a malformed id or a junk auth cookie. `GET` and `PATCH` on the same id also return 401. `/chat` returns 307 → `/login` on port 3133 (not 3000). |
| Student B on A's course id, folder id, malformed id | **Route tests pass** (`app/api/courses/[id]/route.test.ts`: other student 404 with no change, folder id 404, malformed 404, incomplete inventory 500, storage failure 500 with rows kept). The fixture also returned 404 for B on A's ids, but that is only the stub's own rule and is not evidence. **No live two-account RLS check** (see below). |

Suite: `env -u TAVILY_API_KEY npx vitest run` gave 1379 passed and 3 failed out of 1382. The 3 failures are the new tester tests above, which fail on real bugs 1 and 4. Without them, everything passes. The 4 known `app/api/chat/route.test.ts` failures did not appear with `TAVILY_API_KEY` unset.

## Not checked, and why

- **Real end-to-end delete against Supabase** (storage objects really removed, `on delete set null` really moving chats and calendar events, two-account RLS): `.env.local` points at production, and creating accounts or deleting files there needs a human decision. Docker (local Supabase) was not running. Server behaviour is covered only by route tests with the fake client and by reading the migrations (`0001` conversations `project_id`, `0024` `section_folder_id`, `0022` calendar `course_id`: all `on delete set null`). **Next action:** a signed-in staging check with two synthetic accounts.
- **A further turn in a former section chat** (`section_unavailable` handling): needs the real chat route and data.
- **Real browser network throttling or DevTools offline mode:** simulated with a delayed or throwing `fetch` stub.
- **Custom calendar event display after delete:** my stub's event shape did not render in the calendar at all, so this is unverified in the UI.
- **Real iPhone smart-punctuation behaviour (bug 4):** inferred, not observed.

## Files

- Repository file committed: this report only.
- Test files changed but **not committed**, as instructed. They are left in the worktree and saved as a patch at `C:/Users/noaht/AppData/Local/Temp/claude/s/003016037900/scratchpad/tester-tests.patch`:
  - `app/api/courses/[id]/route.test.ts`: 1 test added, fails on bug 1.
  - `components/course-hub.test.tsx`: 2 tests added, fail on bug 4.
- Scratch fixture and logs: `C:/Users/noaht/AppData/Local/Temp/claude/s/003016037900/scratchpad/` (`fx/`, `dev3133.log`, `fx3134.log`).
- Both dev servers (ports 3133 and 3134) were stopped.

## Round 2: re-test of `306d6cc`

Round 2 result: **1 bug found (minor)**. All 5 round 1 bugs are fixed.

### Environment

- Date: December 7, 2026. Same setup as round 1.
- **Real server, port 3133:** started with `LIVE_MODELS=off npx next dev -p 3133` and used for signed-out checks only. No production writes and no live model calls.
- **Fixture, port 3134:** the same fake-fetch fixture outside the repo, re-synced with the six files changed in `306d6cc`. I changed the fixture's fake `DELETE` to match the new rule: only folders linked from an assignment's `folderId` count as sections, and other linked folders are detached.
- **Browser:** built-in browser at 375×812 and 1280×800, light and dark. Real keyboard input (Enter, Tab, Escape, typing) for the focus and Escape checks.

### Re-checks

| # | Check | Result |
|---|---|---|
| 1 | Graded section vs a student's own folder | **Fixed.** Route code: the section set is built from `course_data.items[].folderId` values that are UUIDs, then filtered with `.in('id', linked).eq('parent_course_id', id).eq('user_id', …).eq('is_folder', true)`, with the same complete-count check. Only those sections, and the files in them, are inventoried and deleted. Any other folder linked to the course is left in place and detached by the existing `parent_course_id … on delete set null` (migration `0018`). That detach is not modelled in the fake client, so it is checked by reading the code. The round 1 test "deletes the graded section but keeps a plain folder the student linked to the course, and its files" now passes, and the main seed now links its section through `folderId`. In the fixture, deleting "Synthetic Biology 1001" removed `lab-draft.txt` (section) and `lecture-1-notes.txt` (course). "My own notes" survived with its file and `parent_course_id: null`, and it shows under Folders in the chat sidebar. The dialog now also says "Folders you made yourself and linked to this course are kept, with their files." Side effect, which errs on the safe side: a section folder whose assignment was later removed from the course is no longer linked, so it is kept, not deleted. |
| 2 | Double Escape while deleting | **Fixed** (1280×800). With a 3 s delay and a forced 500, I pressed Enter to delete, then Escape twice. The dialog stayed `open` throughout: "Deleting…" with a status, then the alert and "Try again". 1 request was sent and there were no console errors. A single Escape after the failure closes the dialog and returns focus to Course options. The menu then opens a fresh dialog with an empty field. |
| 3 | Focus return | **Fixed.** After Escape: focus on "Course options". After Tab to Cancel and Enter: focus on "Course options". No `DELETE` was sent in either case. After a successful delete, focus is on the `h1` "All courses" with a visible 2px solid outline (`:focus-visible`). Checked at 1280×800 and 375×812. |
| 4 | Curly-apostrophe name | **Fixed.** For the course "Children’s Literature 1020", I typed `Children's Literature 1020` with a straight `'` on the keyboard. Delete was enabled, Enter deleted the course, and the page landed on All courses with the heading focused. Unit tests for both apostrophe directions and for NFC/NFD pass. |
| 5 | Label and warning | **Fixed.** The label reads "Type **Synthetic Biology 1001** to confirm" on one line: 19.5px high at a 19.5px line height, at both sizes. The warning uses `--danger`: light `rgb(180,40,40)` (`#b42828`) at 6.41:1, dark `rgb(255,122,122)` (`#ff7a7a`) at 7.68:1. |
| — | Other contrast | Light: title, label and Cancel 18.96, Delete/Try again 6.41, alert 16.57 (`p.workspace-alert` now uses `--ink`). Dark: label, Cancel and status 17.94, Delete/Try again 7.68, alert 16.82. All are 4.5:1 or higher. |
| — | Layout | 375×812: the Course options button is 44×44 at x 299–343, and the menu is at x 135–343. The dialog is 341px wide. `scrollWidth` is 375 with the dialog open, while deleting, and after success. 1280×800: no horizontal overflow. |
| — | Double click | Still 1 request per click burst (round 1 behaviour unchanged). |
| — | Signed out (real server, 3133) | `DELETE /api/courses/<uuid>`, a malformed id and a junk auth cookie each return `401 {"error":"not_signed_in"}`. `/chat` returns 307 → `http://localhost:3133/login`. |
| — | Tests | `env -u TAVILY_API_KEY npx vitest run`: **138 files / 1382 tests passed**. The focused files `app/api/courses/[id]/route.test.ts` and `components/course-hub.test.tsx`: 27/27 passed. |

### Bug (round 2)

**6. Focus falls to the page body after a failed delete (minor; it was there in round 1 and I missed it).**

- **Where:** `DeleteCourseDialog` in `components/course-hub.tsx`. Affects 1280×800 and 375×812.
- **Steps:**
  1. Course options → Delete course, then type the exact name.
  2. With a slow network that ends in a 500 or offline, press Enter.
  3. Wait for the error.
- **Expected:** focus stays in the dialog, for example on "Try again" or the input, so pressing Enter again retries.
- **Actual:** `document.activeElement` is `<body>` once the alert appears. It happens with real Enter key presses, and also after the double-Escape case.
- **Cause:** the focused input is disabled while the request is pending, so the browser drops focus. Nothing moves focus back when the error arrives.
- **Impact:** the `role="alert"` text is still announced, and Tab goes into the modal, so a keyboard user can recover. But Enter does nothing until they Tab.
- **Suggested fix:** focus the submit ("Try again") button or the input when `error` is set.
- **Test:** none added. The component tests render static markup and can't check focus.

### Still not checked (unchanged from round 1)

- Real Supabase end-to-end delete: storage objects removed, `on delete set null` for chats, events and plain folders, and two-account RLS. The worktree env points at production and Docker was not running.
- A further turn in a former section chat.
- Real throttling or offline mode, and a real iPhone.

### Files

- This report section, committed on its own.
- No test files were changed in round 2. The round 1 tester tests are now in `306d6cc`.
- Fixture and logs (not committed): `C:/Users/noaht/AppData/Local/Temp/claude/s/003016037900/scratchpad/` (`fx/`, `dev3133-r2.log`, `fx3134-r2.log`).
- Both dev servers were stopped and the viewport was reset.
