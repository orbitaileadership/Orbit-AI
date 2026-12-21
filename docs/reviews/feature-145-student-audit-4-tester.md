# Student-tester report — feature #145 PR 4 (course mode bugs)

- Branch `feature/145-student-audit-4`, commit `53bc11a`. Tested 2026-12-21.
- Checklist: `docs/reviews/feature-145-student-audit-4.md`.
- Live model tests: not allowed for #145. None were run. All replies were mocked.

**1 bug found** (minor).

## How it was tested

- Vite and Playwright harness in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr4/`, outside the repo and not committed. It mounts the real `CourseWorkspace` (`?view=cw`, the default) and the real `StudentApp`, which contains `ChatApp`, `OrbitChat` and `CourseWorkspace` (`?view=app`). It uses real Tailwind from `app/globals.css`. Every `/api` route is mocked with `page.route`.
- Headed Google Chrome (`/usr/bin/google-chrome`) under `xvfb-run -a`, at phone 375×812 and desktop 1280×800. Light and dark themes were set with `data-color`.
- "Offline" means `context.setOffline(true)` plus the mock aborting every request with `internetdisconnected`. With `setOffline` alone, Playwright still passed requests to `page.route`, so the abort was added. The mock logs each request it aborts, so "no request while offline" is counted from that log.
- The `next/navigation` stub records `router.replace` and `router.refresh` in `window.__nav`.
- Scripts: `quiz.mjs`, `section.mjs`, `transient.mjs`, `listfail.mjs`, `misc.mjs`, `signedout.mjs` and `menu.mjs`. Shared mocks are in `common.mjs`. Screenshots (`*.png`) and raw output (`signedout.out`, `menu.out`) are in the same folder.
- No dev server and no database were used. Every command ran with the provider keys and Supabase variables unset and `LIVE_MODELS=off`.

## Results by item

| # | Check | Phone | Desktop | Result |
|---|---|---|---|---|
| 1a | Quiz tab offline: load saved quizzes | "You’re offline. Reconnect, then try again." | same | PASS |
| 1b | Start in selected AI offline | plain wording, no launch | same | PASS, but see BUG-1: "…so nothing was saved" shows for a moment and is then replaced by the load message |
| 1c | Open a saved quiz offline | plain wording, no launch | same | PASS |
| 1d | Flashcards Export offline | plain wording | same | PASS |
| 1e | No quiz POST while offline; exactly one after reconnecting | 0 POSTs offline (the section POST fails first), 1 after reconnecting, 1 launch with `submitQuiz` | same | PASS |
| 2a | Section resource upload offline, folder not created yet | Plain wording and nothing listed, but the message settles on "You’re offline. Reconnect, then try again." without the file names | same | **FAIL (BUG-1)** |
| 2b | Section resource upload offline, folder already exists | "notes-c.txt: Upload failed…" is replaced by the generic load message; nothing listed | same | **FAIL (BUG-1)**, wording plain |
| 2c | Retry after reconnecting | uploads once (1 storage call) and is listed | same | PASS |
| 2d | Syllabus upload from New course, offline | "Upload failed. Check your connection and try again." in the dialog; dialog stays open; retry uploads and imports | same | PASS |
| 2e | Section load offline | plain wording plus "Reload workspace"; Reload works after reconnecting | same | PASS |
| 2f | File removal offline | file stays listed; plain wording ("…so nothing was deleted" is replaced as in BUG-1) | same | PASS (wording plain), affected by BUG-1 |
| 2g | 409 `course_changed` on folder create | "notes-d.txt: This course changed in another window. Reload courses and try again." | same | PASS |
| 2h | Empty file refusal; Storage OK but register fails | `EMPTY_FILE`; `SAVE_STEP_FAILED` | same | PASS |
| 2i | Course-level materials upload (Details) | not reachable: `CourseHub` takes `onUpload` but never renders an upload control | same | not checked (no UI) |
| 3a | First GET /api/courses aborted or 500: Dashboard, Calendar and All courses | "Courses couldn’t load" with Reload on all three. No "Your semester starts here", "No active courses" or "Room to breathe". Sidebar has no "Your courses will appear here." | same | PASS |
| 3b | Reload | button hidden behind the loading state while the request runs; a second click finds nothing; 1 GET per press; courses show and the alert clears | same | PASS |
| 3c | New student with zero courses | "Your semester starts here" and the sidebar hint | same | PASS |
| 3d | Archived courses only | "No active courses" with View archived; no couldn’t-load state | same | PASS |
| 3e | A save fails after a successful load, then the list reload fails too | alert shows; courses still listed; no couldn’t-load state | same | PASS |
| 3f | No sideways scroll | none | none | PASS |
| 4 | Delete "Chem — Midterm prep" by typing "-" | enables. "--", lower case and blank stay disabled; "—" and "−" enable. Escape closes; focus returns to Course options. Deleting with "-" sends one DELETE. | same | PASS |
| 5a | Menu → Courses → course → Assignments → section → Chats → Start chat (provider app to Orbit, provider to ChatGPT, Orbit to Orbit, Orbit to ChatGPT) | aside at `right: 0` (off screen), no backdrop, focus on `<body>`, not in the menu | sidebar static, unchanged | PASS (focus note below) |
| 5b | Saved section chat; Quiz → Start in selected AI (double-clicked); saved quiz, for ChatGPT and Orbit | menu closed, no backdrop. Start: 1 quiz POST and 1 model request (`/api/chat` for ChatGPT, `/api/orbit` for Orbit) | same | PASS |
| 5c | Open menu and Close menu after a launch; Back to chat | open shows the backdrop; close hides both; Back to chat leaves the menu closed with no backdrop | unchanged | PASS |
| 6a | 401, 403 and a 302 redirect on list, save (progress), delete, archive, calendar, quiz load, quiz start and section load | exactly `replace /, refresh` each time (24 cases); no alert ever appeared (watched with a MutationObserver); no "Could not complete that action" | same, 24 cases | PASS |
| 6b | Simultaneous 401s (PATCH, then list, detail, section and calendar reloads all 401) | 1 navigation | 1 navigation | PASS |
| 6c | 409 on Edit course → Save changes | "This course changed in another window. Reload it before saving again."; dialog open; typed name with emoji and accents kept; no navigation | same | PASS |
| 7a | Contrast of the couldn’t-load state | light: title 18.64, body 8.75, Reload 18.64, alert 17.33. dark: 17.95, 9.44, 17.95, 17.05 | same values | PASS (≥ 4.5:1) |
| 7b | Keyboard | — | Tab reaches the panel's Reload on press 8 with a 2 px solid outline; Enter sends 1 GET and the courses load | PASS |
| 8 | `npx vitest run lib/courses components/course app/api/courses` | 29 files, 247 tests passed | | PASS |

### Notes, not counted as bugs

- After a course launch on a phone, focus lands on `<body>`, not the chat composer. It is not inside the hidden menu, which is what item 29 requires. Item 29's wording ("moves to the chat composer or the main area") is not quite met. This is an observation for the reviewer.
- After Close menu, focus stays on the Close menu button inside the slid-away aside. The aside stays focusable while off screen, so Tab can reach it. This is the same on `main` and is not changed by this PR.
- When the first list load gets a 500, the top alert says "Could not complete that action. Please try again." above the new "Courses couldn’t load" panel. The wording isn't raw, but the two messages repeat each other.
- In `StudentApp`, `ChatApp` also calls its own `handleAuth` on its requests. A 401 in Courses navigated once from `CourseWorkspace`. Chat's own navigations are outside this PR's scope.

## Bugs

### BUG-1 (minor): the section upload, removal and quiz start messages are replaced a moment later by the generic offline load message

- **Where:** Courses → course → Assignments → a section → Resources (and Quiz → Start in selected AI). Phone and desktop. `components/assignment-workspace.tsx`: the load effect (about line 56) depends on `busy`, and its `.catch` calls `setError(e.message)` once `working.current` is false again. `upload()` and `remove()` set `busy` back to false in `finally`, so the effect sends another GET. Offline, that GET fails and its message replaces the upload or removal message. `components/course-quiz.tsx` `start()` does the same through `finally { setRevision(v => v + 1) }`, which reloads the quiz list.
- **Steps to reproduce:**
  1. Open Courses → a course → Assignments → a section that has no folder yet (Resources tab).
  2. Go offline.
  3. Add files `notes-a.txt` and `notes-b.txt`.
  4. Watch the alert.
- **Expected** (checklist item 3; audit entry "when the section folder can't be created first the message names the files"): the alert stays on "notes-a.txt, notes-b.txt: You’re offline, so nothing was saved. Reconnect, then try again."
- **Actual:** that text shows for a moment and is then replaced by "You’re offline. Reconnect, then try again." with no file names and no "nothing was saved". The same thing happens:
  - with the folder already created: "notes-c.txt: Upload failed. Check your connection and try again." is replaced;
  - for file removal: "…so nothing was deleted…" is replaced;
  - for Quiz → Start in selected AI: "You’re offline, so nothing was saved. Reconnect, then try again." is replaced by "You’re offline. Reconnect, then try again.".

  The wording is never raw, nothing is listed falsely, and retrying after reconnecting works. Only the file names and the "nothing was saved" reassurance are lost. Online refusals keep their text, because the reload GET succeeds (409, empty file and save-step messages all stay).
- **Evidence:** `transient.mjs` records every alert text with a MutationObserver:
  - upload: `['notes-a.txt: You’re offline, so nothing was saved. Reconnect, then try again. …', 'You’re offline. Reconnect, then try again. …']`;
  - quiz start: `['You’re offline, so nothing was saved. Reconnect, then try again.', 'You’re offline. Reconnect, then try again.']`.

  Screenshot: `sec-upload-nofolder-375.png`.
- **Possible fix direction (for the updater):** keep an existing message when the background reload fails, as `reloadError` already does for the course list.
- **Test added:** none. The effect ordering needs a DOM, and the repo has no DOM test library. Shown in the harness only.

## Couldn’t check here

- Live model replies: not allowed and not needed. Quiz generation, chat replies and syllabus extraction were mocked.
- Course-level materials upload: there is no control for it in the current UI (2i).
- A real Next.js server, real Supabase and real Storage: these were mocked in the browser.

## Awaiting staging

- A real expired Supabase session in Courses redirecting to `/` and then to the login page.
- A real resumable syllabus or resource upload over 6 MB going offline mid-transfer (TUS path; the harness covers only the under-6 MB Storage path).
- POST /api/courses with a second real account's folder id against real RLS.
- Phone menu on real iOS Safari and Android Chrome, including the Back gesture.

## Files

- Added (uncommitted): `docs/reviews/feature-145-student-audit-4-tester.md`.
- No test files were added or changed.

## Round 2 (commit `d6a239b`, 2026-12-21)

**No bugs found.** BUG-1 is fixed.

- The harness was rebuilt against `d6a239b`. It is the same harness, same browser and same limits as round 1.
- New scripts: `round2.mjs`, `round2b.mjs` and `r2reg401.mjs`, in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr4/`, plus reruns of `misc.mjs` and `menu.mjs`.
- "Alert history" below means every alert text recorded by a MutationObserver from the action onward.

| # | Check | 375×812 | 1280×800 | Result |
|---|---|---|---|---|
| 1a | Section upload offline, folder not created yet | Alert history has one entry, and it stays: "notes-a.txt, notes-b.txt: You’re offline, so nothing was saved. Reconnect, then try again." | same | PASS |
| 1b | Section upload offline, folder exists | Alert history has one entry, and it stays: "notes-c.txt: Upload failed. Check your connection and try again." The file isn't in the file list. | same | PASS |
| 1c | File removal offline (confirm accepted) | Alert history has one entry, and it stays: "You’re offline, so nothing was deleted. Reconnect, then try again." The file stays listed. 1 DELETE was attempted. | same | PASS |
| 1d | Quiz → Start in selected AI offline | Alert history has one entry, and it stays: "You’re offline, so nothing was saved. Reconnect, then try again." 0 quiz POSTs while offline; after reconnecting, 1 POST and 1 launch. | same | PASS |
| 2 | "Reload workspace" after a failed upload | Online: the alert clears and the fresh list shows (1 GET). Still offline: it shows the fresh load result "You’re offline. Reconnect, then try again.", not the old upload message. | same | PASS |
| 3 | First list load fails with 500 or offline, in light and dark | Exactly one `role="alert"` on the page: the "Courses couldn’t load" panel. The top alert is gone. Contrast: light title 18.64, body 8.75, Reload 18.64; dark 17.95, 9.44, 17.95. After Reload: 0 alerts and the courses show. | same values | PASS |
| 4a | One signed-out 401 (list) | `replace /, refresh` once, no alert | same | PASS |
| 4b | Phone menu after Start chat, saved chat, quiz start and saved quiz, for Orbit and ChatGPT | aside off screen, no backdrop, focus not in the menu. Quiz start: 1 quiz POST and 1 model request. | sidebar static, unchanged | PASS |
| 4c | Delete with "-" | Delete enables for "-", "—" and "−"; disabled for "--", lower case and blank. Escape returns focus to Course options. 1 DELETE. | same | PASS |
| 4d | Syllabus upload offline (rerun) | plain "Upload failed…" in the dialog; retry works | same | PASS |
| 5 | `npx vitest run lib/courses components/course app/api/courses` | 29 files, 247 tests passed | | PASS |

Notes:
- With the top alert hidden while the list couldn’t load, the specific reason (for example "Orbit couldn’t be reached…") is no longer shown. The panel says only "Your saved courses are still there. Reload when your connection is ready." That reads fine, and the round 1 note about the two messages repeating each other is resolved.
- The round 1 notes on focus (it lands on `<body>` after a launch, and stays on Close menu after closing) are unchanged.

The awaiting-staging list is unchanged from round 1. No test files were added or changed in round 2.
