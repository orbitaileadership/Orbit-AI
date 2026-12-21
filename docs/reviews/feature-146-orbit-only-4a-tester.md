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

## Round 2

1 bug found (minor, in 4a's fix for round 1 bug 2). One more minor issue seen in chat, outside 4a.

Tested commit `db46b4f` (round 1 fixes `e960b36` plus the merge of `origin/main` `8f471f2`, #151) in `/home/user/Orbit-AI-4a`. Dev server on port 3044, started through `safe-env.sh` (provider keys, remote Supabase and waitlist variables removed, `LIVE_MODELS=off`, `WAITLIST_MODE=off`), using local Supabase `http://127.0.0.1:54321` from `.env.local`. Demo replies only, no paid calls. No redirect went to port 3000. Accounts: `orbitonly4a-a@example.test` and `orbitonly4a-b@example.test`. Playwright Chromium at 375×812 (mobile, touch) and 1280×800, light and dark. Harnesses, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr4a/r2/`, outside the repo. The server was stopped at the end.

### Bug R2-1. Offline New course and Edit course show "You're offline. Reconnect, then try again." without "nothing was saved". Minor, caused by 4a's fix
- **Where:** New course (manual) → Confirm course, and Edit course details → Save changes, at 375 and 1280, light and dark. `components/course-workspace.tsx:82`: the course-list reload effect depends on `busy`. When the failed save ends and `busy` goes back to false, it runs `GET /api/courses` while still offline, and its catch calls `setError(e.message)`. That swaps the save's message for the GET's message, which has no result to name (`unsavedResult('GET')` is `undefined`). On a course page the details reload (`:83`) also fails at the same moment.
- **Steps:** 1. Sign in and open Courses. 2. Press New course, then "Enter course manually instead". 3. Type a name (for example `CHEM 1302 — Chimie organique 🧪`). 4. Turn the network off (browser offline mode). 5. Press Confirm course.
- **Expected:** "You’re offline, so nothing was saved. Reconnect, then try again." That is the wording in the PR description, and the event editor already shows it.
- **Actual:** "You’re offline. Reconnect, then try again." The request log shows `POST /api/courses` failing, then `GET /api/courses` failing right after, and the second message wins. Edit course does the same (`PATCH`, then `GET /api/courses` and `GET /api/courses/:id`). The form keeps the name, accents and emoji. After reconnecting, one more press saves exactly once (1 POST, 1 new course; 1 PATCH, value saved), and the alert clears.
- **Not affected:** when only the save request fails (for example the server refuses the connection while loads still work), both forms show "Orbit couldn’t be reached, so nothing was saved. Check your connection, then try again." Saving and deleting an event offline show "You’re offline, so nothing was saved. …" and "You’re offline, so nothing was deleted. …". Retrying both after reconnecting works once.
- **Likely fix:** keep the save error when a background reload fails (for example, don't overwrite an error that is already set, or leave that reload's error out while offline).
- **Test:** none added. The repo has no DOM test environment (no jsdom or Testing Library), and this needs React effects to run. Screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr4a/r2/shots/off-new-offline-375.png` and `off-edit-offline-1280.png`.

### Outside 4a: a long item title makes the chat page scroll sideways after a course launch. Minor, already there before 4a
- **Where:** chat at 375×812, the course chip above the composer (`components/orbit-chat.tsx:324`). 4a doesn't change this file.
- **Steps:** 1. Make a course item whose title has a long word with no spaces (I used `Midterm — chapitres 1–4` followed by 150 `x`). 2. Open it → Chats → Start chat → send. 
- **Actual:** after the send, `scrollWidth` is 653 on a 375 page. The chip's title doesn't wrap and pushes "· selected course text goes to this turn’s participating models" off the right edge. With a normal title ("Lab report 1: café enzymes ☕") there is no sideways scroll. Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/pr4a/r2/shots/launch2-375-Midter.png`. This belongs with the chat screen (PR 3).

### Round 1 fixes

| Round 1 bug | Result |
|---|---|
| 1. Gap under New course | Fixed. Archived-only and empty states, Dashboard and All courses, at 375 in light and dark: the button's bottom is at 129 and the h1's top at 153, a 24px gap (it was about 116px). No sideways scroll. With the drawer open nothing changed: one New course (top 91, 58px tall), Dashboard, Calendar and All courses, and "Your courses will appear here." It matches the round 1 drawer screenshot. Desktop is unchanged: the sidebar is its own column. |
| 2. "Failed to fetch" | Partly fixed. See bug R2-1. Every path now shows plain wording, keeps the form and retries once. New course and Edit course lose "so nothing was saved" when the browser is actually offline. |
| 3. Revised-syllabus dialog | Fixed. Details → Add syllabus, and Details → Upload revision (after I attached a synthetic syllabus file to the course in the local database): the dialog reads "Upload revised syllabus" with "Edit course details instead". Pressing it opens "Edit course" for that course, with its name, office hours and 2 items filled in. Save changes sent one `PATCH /api/courses/:id` and no POST, the course count stayed at 2, the change was saved, and `syllabus_id` was kept. A later New course shows "Enter course manually instead" and a blank New course again. Checked at 375 dark and 1280 light. |
| 4. Calendar buttons at 375 | Fixed. Previous and Next are 44×44. Day is 52×44, Week 66×44, Month 71×44 and Agenda 80×44 in every view, light and dark. No sideways scroll (the week grid scrolls inside its own box, as before). At 1280 they stay 36×36 and 38px tall. The file icon buttons are unchanged: Remove is 36×36 in list and grid view at both sizes, and Course options is 44×44. |
| 5. Type named twice | Fixed. Overview and Assignments rows read "Assignment", "Midterm Exam" (the badge, then the kind, because they differ) and "Exam 40%", each once. Dashboard rows read the badge, then the course name. Both sizes, both themes. |

### Regression pass (round 1's passing items)

| Check | Result |
|---|---|
| One New course | Pass. Exactly one on Dashboard, Calendar, All courses, empty, archived-only and with the drawer open. |
| Manual create and COURSE-2 | Pass at 375 and 1280. A blank item 2 gives `aria-invalid`, "Item 2 needs a title" and focus on the field, which is on screen (top 385 of 812 and 379 of 800). A double-click on Confirm made one course. The manual form never says "extract". A blank or spaces-only name keeps Confirm disabled, and names stop at 80 characters. |
| Tabs fit at 375 | Pass. scrollWidth 343 = clientWidth 343 with all four tabs inside, 16px, `aria-current` correct, a 2px focus ring, Enter switches. View all, task row and ← Assignments go to the right place. |
| Phone month day list | Pass. Exact counts in 16px, at most 3 dots, full wrapped titles with course name and time, "Add event on this day" prefills 2026-12-30, an empty day shows "No events on this day.", Open day view works. Phone starts on Agenda, desktop on Month. "Connect or export" is closed, .ics downloads, Connect buttons are disabled. |
| 16px and contrast | Pass. Same audit as round 1 on every hub screen, tab, the assignment page, the … menu, the create dialog and the manual form with an error, in both themes and sizes: no text under 16px. The only text under 4.5:1 is still the disabled Connect buttons (3.67, light). No sideways scroll anywhere. |
| B can't see A's data | Pass. As B with A's ids: course GET, archive, quiz GET and POST, source, conversation and DELETE return 404. Course PATCH returns 409 `course_changed`, with no change. Event PATCH returns 404, event DELETE and POST with A's id return 409 `event_conflict`, and a POST linked to A's course returns 404. B's calendar is empty, B's hub doesn't list A's course, and A's course was unchanged. |
| Signed out | Pass. `/` shows the public landing page with no hub. GET, PATCH and DELETE `/api/courses/:id`, `/archive`, `/quiz`, GET and POST `/api/courses`, `/import`, `/confirm`, `/source`, and GET, POST and DELETE `/api/course-calendar` all return 401 `not_signed_in`. |
| #151 first message in a blank chat | Pass. From a course launch (assignment → Chats → Orbit → Start chat), the composer is prefilled with "Help me get started on …", and the first Enter sends it (1 `POST /api/orbit` 200, with a demo reply) at 375 and 1280. A plain blank chat for B sends its first message too (1 `POST /api/chat` 200, with a demo reply, and the composer clears) at both sizes. |
| Errors | No page errors in any run. The only console errors (duplicate React keys) came from an item I added through the API with a copied id. They went away once I gave it its own id, so they're not an app bug. |

Also noticed, not counted: on phone the file browser's Grid view and List view toggles are 37×34 (already like this before 4a). The focused unit tests pass (`course-hub`, `course-workspace`, `course-calendar`, `network`, `draft-check`, `quiz-launch`: 74 tests).

### Not checked in round 2, and why
- Syllabus extraction, revision comparison, real quiz cards and their export: these need live models, which this feature doesn't allow.
- Google and Outlook connect: not configured here.
- Real iOS Safari and Android: only Chromium emulation. The gap fix uses CSS `:has()`, which needs Safari 15.4 or later.

### Test data I changed
I briefly set `syllabus_id` on `a-375` in the local database to reach "Upload revision", then set it back to null. I also added Midterm and Final exam items to `a-375`, uploaded `notes-synthetic.txt` to one of its sections, and created "CHEM 1302 …" test courses for A and two "BIO 1001 … b-*" courses for B. B's round 1 courses were archived, then deleted, to test the archived-only and empty states. All of it is synthetic data in local Supabase.

### Test files added or changed in round 2
None. Bug R2-1 needs a DOM test environment, which the repo doesn't have.

## Round 3

No bugs found in 4a. Bug R2-1 is fixed. One minor issue noted below; it was already there before 4a.

Tested commit `f06e10c` (round 2 fix, plus the merge `fd5a261` of `origin/main` `13efd4d`) in `/home/user/Orbit-AI-4a`. Dev server on port 3044, started through `safe-env.sh` (`LIVE_MODELS=off`, `WAITLIST_MODE=off`, provider keys and remote Supabase variables removed), using local Supabase. Demo replies only, no paid calls. No redirect went to port 3000. Accounts: `orbitonly4a-a@example.test` and `orbitonly4a-b@example.test`. Playwright Chromium at 375×812 (mobile, touch) and 1280×800. Harnesses, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr4a/r3/`, outside the repo. The server was stopped at the end.

### Bug R2-1 retest

| Check | 375×812 | 1280×800 |
|---|---|---|
| New course (manual, name `CHEM 1302 — Chimie organique 🧪 …`, office hours `Jeu. 10h ✏️`), browser offline, Confirm course | Pass. The alert reads "You’re offline, so nothing was saved. Reconnect, then try again." It was sampled 8 times over 3.2 seconds and never changed, even though the follow-up `GET /api/courses` failed too. The dialog stays open and the name, accents and emoji are kept. | Pass. The same. The first sample was blank only because the request was still running. |
| Reconnect, Confirm once | Pass. Exactly 1 `POST /api/courses`, course count +1, one course with that name, dialog closes, alert clears. | Pass, the same. |
| Edit course → Save changes offline | Pass. "You’re offline, so nothing was saved. …" stays put while the `PATCH` and both reloads (`GET /api/courses`, `GET /api/courses/:id`) fail. The edited office hours (`Ven. 9h–11h 🎓 édité …`) are kept. | Pass, the same. |
| Reconnect, Save once | Pass. Exactly 1 `PATCH`, the value is saved, dialog closes, no alert. | Pass, the same. |
| First load fails on its own (signed in, network off, then open Courses) | Pass. "You’re offline. Reconnect, then try again." with Reload and Dismiss. Reconnect → Reload loads all 14 courses and the alert goes. No sideways scroll. | Pass, the same. |

My first run reported one Edit save at 375 as "not saved". The cause was my script: earlier rounds had left three courses with the same name, and it looked up the wrong one. A rerun with unique names saved correctly at both sizes.

### Quick regression

| Check | Result |
|---|---|
| Event save and delete offline | Pass at both sizes. "You’re offline, so nothing was saved. …" and "You’re offline, so nothing was deleted. …", and the editor keeps the title (`Révision 📚 groupe …`). After reconnecting, one POST makes 1 event and one DELETE removes it. |
| One New course | Pass. Exactly 1 visible at 375 and 1280. |
| Tabs at 375 | Pass. scrollWidth 343 = clientWidth 343. Overview, Assignments, Quiz and Details sit inside 16–359, at 16px. No sideways scroll. |
| Phone month day list | Pass. December 30 lists its 7 events with the course name or "Personal event" and times. Titles wrap. "Add event on this day" prefills 2026-12-30. December 24 shows "No events on this day.". Open day view works. Day, Week and Agenda have no sideways scroll. "Connect or export" is closed, .ics downloads, and both Connect buttons are disabled. No page errors. |
| B can't see A's course | Pass. The same results as round 2. As B with A's ids: GET, archive, quiz, source, conversation and DELETE return 404. Course PATCH returns 409 `course_changed`. Event PATCH returns 404, and event DELETE and POST with A's id return 409. B's calendar is empty, B's hub doesn't show A's course, and A's course is unchanged. |
| Signed out | Pass. GET and POST `/api/courses`, GET, PATCH and DELETE `/api/courses/:id`, GET, POST and DELETE `/api/course-calendar`, and `/api/courses/source` all return 401 `not_signed_in`. |
| Landing page from PR 5 at `/`, signed out | Pass at both sizes. It shows "Four leading AIs. One $30 plan." with Pricing, Log In, Get Started and Start free trial. There is no hub, no sideways scroll and no page errors. |

### Noted, not caused by 4a: an offline first load shows the "first course" empty state
- **Severity:** minor. It was already like this on `main`: the same branch shows "Your semester starts here" with "Create your first course". 4a only reworded it.
- **Where:** Courses → Dashboard at 375 and 1280 (`components/course-hub.tsx`, the `HubEmpty` "Your semester starts here" branch). It shows whenever the course list failed to load and `courses` is still empty.
- **Steps:** 1. Sign in as a user who has courses (A has 14). 2. Turn the network off. 3. Open Courses.
- **Actual:** under the correct offline alert, the page says "Your semester starts here. Use New course to add your first one…". A student could think their courses are gone, or make duplicates. Reconnect → Reload restores everything. Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/pr4a/r3/shots/firstload-offline-375.png`.
- **Expected:** while the list couldn't load, a "Courses couldn’t load" state (like the one the Quiz tab already uses) instead of the first-course invitation.

### Not checked in round 3, and why
- Syllabus extraction, revision comparison and real quiz cards need live models, which this feature doesn't allow.
- Google and Outlook connect are not configured here.
- Real iOS Safari and Android: only Chromium emulation was used.

### Test data I changed
More synthetic "CHEM 1302 … offline-*-r3-*" courses for A in local Supabase. The test calendar events were deleted again.

### Test files added or changed in round 3
None. The fix's helper is covered by `lib/courses/network.test.ts`. The repo has no DOM test environment for the effect itself.
