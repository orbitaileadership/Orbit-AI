# Student-tester report: feature/146-orbit-only-4a (#146 PR 4a)

5 bugs found (all minor; 1 caused by this PR, 4 were already there before it)

Tested commit `038561a` in worktree `/home/user/Orbit-AI-4a`, dev server on port 3044, local Supabase `http://127.0.0.1:54321`, `LIVE_MODELS=off` (demo replies only, no paid calls). The server ran through `safe-env.sh`, which strips the provider keys and the remote Supabase variables. The container's shell sets `WAITLIST_MODE=on` with real early-access emails, so the server also ran with `WAITLIST_MODE=off` and `EARLY_ACCESS_EMAILS` unset. That let the synthetic accounts in without adding anyone's real email. No sign-in link or redirect sent me to port 3000.
Accounts: `orbitonly4a-a@example.test` and `orbitonly4a-b@example.test`, both synthetic and created through the local admin API. Browser: Playwright Chromium at 375×812 (mobile, touch) and 1280×800, in light and dark. Harnesses, screenshots, the test files and the logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr4a/`, outside the repo.

## Bugs

### 1. Phone: big blank gap under "New course" when there are no courses or only archived ones. Minor, caused by 4a
- **Where:** Courses hub, Dashboard and All courses, in the empty and archived-only states, at 375×812. `components/course-hub.css:10` (`.hub-layout` has `min-height: calc(100dvh - 76px)` and grid rows sized `auto`) together with the new phone rule at `course-hub.css:269`, which now shows the sidebar as its own row.
- **Steps:** 1. Sign in as a new account with no courses (or archive your only course). 2. Open Courses on a 375px phone.
- **Expected:** the heading sits right under the New course button.
- **Actual:** the grid shares out the leftover height between the two rows. The sidebar row is 156px tall for a 48px button, so there is about 95px of empty space between New course and "Dashboard". Measured: button bottom at 129px, h1 top at 245px. Screens with courses are fine, because the main column fills the height.
- **Likely fix:** `align-content: start` (or `grid-template-rows: auto 1fr`) on `.hub-layout` at phone width.
- **Test:** none added. jsdom does no layout. The screenshot is `/tmp/claude-0/s/782726663303/scratchpad/pr4a/shots/archived-only-dash-375.png`.

### 2. Offline save shows the raw error "Failed to fetch". Minor, already there before 4a (affects checklist item 24)
- **Where:** the New course manual form, Edit course details, and the calendar event editor, at both sizes. `components/course-workspace.tsx:16` (`api()`) and `components/course-calendar.tsx:17` (`localApi`) show the browser's TypeError message as it is.
- **Steps:** 1. Open a course and press Edit course details. 2. Change Office hours. 3. Turn the network off. 4. Press Save changes.
- **Expected:** a plain message such as "You're offline, so nothing was saved. Reconnect, then try again." Course delete already does this.
- **Actual:** the alert says `Failed to fetch`. The form keeps everything typed (checked with accents and emoji), and pressing Save again after reconnecting saves fine. Nothing is lost, but the message isn't clear. Creating a course offline and saving an event offline show the same text.
- **Scope:** 4a didn't change these helpers. The checklist asks for the failed-save state to "read clearly", so it's listed here.

### 3. "Enter course manually instead" in the revised-syllabus dialog drops the revision. Minor, already there before 4a
- **Where:** Course → Details → Add syllabus or Upload revision → "Enter course manually instead". `components/course-workspace.tsx:150` (`setRevision(null); setDraft(empty())`).
- **Steps:** 1. Open a course and go to Details. 2. Press Add syllabus (or Upload revision). The dialog reads "Upload revised syllabus". 3. Press "Enter course manually instead".
- **Expected:** this option is hidden when updating a course, or it opens Edit course for that course.
- **Actual:** the heading changes to "New course" with a blank form. A student who wanted to update their course ends up making a second one.

### 4. Calendar previous/next buttons are small on phone. Minor, already there before 4a
- **Where:** the calendar toolbar at 375px.
- **Actual:** "Previous period" and "Next period" are 36×36px. Day, Week, Month and Agenda are 38px tall. Other main controls are 44px or more (the "…" button is 44×44).

### 5. Task rows say the type twice. Minor, cosmetic, already there before 4a
- **Where:** Overview → Key tasks rows, and the Assignments list (`components/course-hub.tsx:23`).
- **Actual:** "**Assignment** Assignment": the section-type badge followed by the kind text. Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/pr4a/shots/tab-Overview-375-dark.png`.

Also noticed, and not counted as a bug: the "…" course menu has `role="menu"`, but the arrow keys don't move between its items. Tab does, and Escape and outside click both work. This was already the case before 4a.

## Checklist results

| # | Check | Result |
|---|---|---|
| 1 | One create control | Pass. Exactly one visible "New course" on Dashboard, Calendar, All courses, no courses, archived-only, and with the phone drawer open. On phone it shows above the page while the drawer is closed. |
| 2 | Both ways to start | Manual: pass at both sizes, and a double-click on Confirm made one course. Syllabus: a TXT upload gives "AI extraction is not enabled in this environment. You can create a course manually." A PNG gives "This file could not be read…". A 22 MB PDF gives "Files can be up to 20 MB…". "Cancel and delete upload" works. The review → confirm path needs live models, so it was not checked. |
| 4 | Tabs | Pass. Overview, Assignments, Quiz, Details. View all →, a task row and ← Assignments all go to the right place. A course opens on Overview. |
| 5 | Tabs fit at 375 | Pass. Tab bar scrollWidth 343 = clientWidth 343, every tab inside the viewport, in light and dark with `data-text=large` (which only zooms the chat transcript). |
| 6 | Tab keyboard | Pass. `aria-current="page"` is on the current tab, Tab moves along the tabs with a 2px ring, and Enter switches. |
| 7–9 | Phone month | Pass. At most 3 dots, the count is exact ("7"), the count text is 16px, and empty days show no count. Day buttons are named like "Wednesday, December 30, 7 events". Pressing a day lists full, wrapped titles with course name and time. "Add event on this day" starts the event on that date (2026-12-30). An empty day shows "No events on this day." "Open day view" works. |
| 10 | Desktop month and other views | Pass. Desktop month shows times and titles (cut short after about two lines, still readable). Phone starts on Agenda, desktop on Month. Day, week and agenda show no sideways scroll. |
| 11–12 | Course colour | Course cards, badges and tabs are neutral or blue. The colour shows only as the event's left-edge marker. Every event names its course or "Personal event" in text. |
| 13–14 | Moved actions | "Connect or export" is closed by default. Export for Apple / .ics downloaded `orbit-calendar.ics` (the events in the range on screen). Connect Google and Connect Outlook are disabled with a "not configured" tooltip. The "…" menu opens with focus on its first item, closes on Escape (focus goes back to the trigger) and on outside click. Archive → archived-only views → Restore → Delete (type the name to confirm) all work. |
| 15 | COURSE-2 | Pass at 375 and 1280. A blank item 2 title gives `aria-invalid="true"`, "Item 2 needs a title" next to the field plus a summary alert, and the field gets focus and is on screen (top 385 of 812). A blank course name leaves Confirm disabled, with the hint "Only the course name is needed". Spaces-only names stay disabled. Names stop at 80 characters. A bad date can't be typed into Chromium's date input, so it was not checked in the browser; the unit tests cover it. |
| 17 | COURSE-8 | Pass. The manual form and Edit course never say "extract". |
| 19 | 409 conflict | Pass. Two tabs edited the same course: the second save shows "This course changed in another window. Reload it before saving again." and keeps the typed value. |
| 20 | Quiz | Pass. Flashcards with Claude: a double-click on Start sent exactly one `/api/chat` POST and opened the chat with the prompt sent. The demo reply ends with "The model couldn't create the interactive study set. Try again." That is expected without live models. Reopening the saved quiz sent 0 POSTs. Export shows "No completed flashcards to export yet." Real card export needs live models. |
| 21–22 | 16px / contrast | A scripted audit of every hub screen, each tab, the assignment page, the "…" menu, the create dialog and the day list, in both themes and both sizes, found no text under 16px. The only text under 4.5:1 is the disabled Connect buttons (3.67, light). |
| 23 | No sideways scroll at 375 | Pass on every screen listed above, plus the event editor and the archived-only views. |
| 24 | Empty, error and loading states | The empty, archived-only and "No events in this range" states read well apart from bug 1. Offline save keeps the form and retry works (bug 2). |
| 25 | Access | Signed out: `/` shows the public landing page with no hub. `GET`, `PATCH` and `DELETE /api/courses/:id`, `/api/courses`, `/api/course-calendar` and `/api/courses/source` all return 401. As B with A's ids: course GET, archive, quiz GET and POST, source, conversation and DELETE return 404. Course PATCH returns 409 `course_changed`, with no data and no change. Event PATCH returns 404, event DELETE and POST with A's event id return 409, and a POST linked to A's course returns 404. B's calendar comes back empty, and A's course was unchanged afterwards. |
| — | Other mistakes | A refresh right after Confirm saved the course once, with no duplicate. Going back to chat while a course loads and returning works. Browser back with the dialog open leaves the app without errors. No page errors in any run. |

## Not checked, and why
- Syllabus extraction review, "Check source" on extracted items, revision comparison, real quiz cards and Anki/Quizlet export of completed cards: these need live models, which this feature doesn't allow.
- Google and Outlook calendar connect and refresh: not configured in this environment.
- Typing a bad date in the browser: Chromium's date input won't hold a partial date. The unit tests in `lib/courses/draft-check.test.ts` cover it.
- Real iOS Safari or Android devices: only Chromium device emulation was used.

The focused unit tests pass (`course-hub`, `course-calendar`, `course-workspace`, `draft-check`, `design-tokens`: 66 tests). I didn't run the full `npm test`, lint or build; the reviewer and updater do that.

## Test files added or changed
None. Bug 1 is layout only, which jsdom can't measure. Bugs 2–5 were already there before this PR.
