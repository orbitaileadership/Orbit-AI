# Review — feature #145 PR 4: course mode bugs

- Branch: `feature/145-student-audit-4`, from `origin/main` `7b8b689` (includes #146 PR 4a #155 and #145 PR 2 #156).
- Issue: #145 (student feature audit and fixes), PR 4. The PR description must say `Part of #145`.
- Sources: `docs/STUDENT_FEATURE_AUDIT.md` (COURSE-* entries and the "Course mode" table, which already mark what #146 PR 4a fixed), `docs/COURSE_WORKSPACE.md`, `docs/handoffs/2026-12-19-student-audit.md`, the comments on #145 and #146.
- Reviewer: reviewer subagent. Round 0 written 2026-12-21, before any code.

## Goal

In Courses, a lost connection, an expired session or a typing difference never leaves a student with raw browser text, a misleading "add your first course" screen, a dead Delete button or a menu covering the chat, and a new course can't store a link to a folder the student doesn't own (P1; COURSE-6 is a data-integrity fix with no data shown, also shipped here).

## In scope

| Bug | Where (code today) | What is wrong |
|---|---|---|
| COURSE-3 (rest) | `components/course-quiz.tsx:17-21` (`api()`, raw `fetch`); `components/assignment-workspace.tsx:16-20` (`call()`, raw `fetch`), `:78`, `:83`, `:92-96`; `components/course-workspace.tsx:90` (syllabus `uploadFile`), `:96` (course materials); `lib/files/upload-client.ts` | Offline, starting or loading a quiz and uploading a section resource or a syllabus can show "Failed to fetch" |
| COURSE-3 (empty state) | `components/course-hub.tsx:223` (and `:219`, "Room to breathe"); `components/course-workspace.tsx:82` | When `GET /api/courses` fails, Dashboard and All courses show "Your semester starts here… add your first one" under the alert, so a student with courses may think they're gone |
| COURSE-5 | `components/course-hub.tsx:33-34` (`confirmText`, `courseNameMatches`) | Typing "-" for a name with "–" or "—" leaves Delete course disabled |
| COURSE-6 | `app/api/courses/route.ts:29-35` (`POST`) | POST stores any `folderId` in `course_data.items`; PATCH and syllabus confirm drop unowned ones via `keepOwnedFolders` (`lib/courses/assignment-folders.ts`) |
| COURSE-9 | `components/student-app.tsx:8`, `app/chat/chat-app.tsx:173,1523` (`sidebarOpen`, Courses button), `components/orbit-chat.tsx:149,384` (`sidebar`, Courses button) | On a phone, after Start chat (or opening a section chat or quiz) the slide-in menu is still open over the chat |
| COURSE-10 | `components/course-workspace.tsx:17-20,108,121`, `components/course-calendar.tsx:17`, `components/course-quiz.tsx:17-21`, `components/assignment-workspace.tsx:16-20,92` | A 401 shows "Could not complete that action. Please try again." with a Reload that can't help; chat instead sends the student to `/` (`app/chat/chat-app.tsx:328-334`, `handleAuth`) |

Also in scope: flip the two `it.fails` tests for COURSE-5 (`components/course-audit-delete-confirm.test.ts`) and COURSE-6 (`app/api/courses/course-audit-create.test.ts`) to `it`; mark COURSE-3, 5, 6, 9 and 10 fixed in `docs/STUDENT_FEATURE_AUDIT.md` (bug entries, the "Course mode" table and the "Tests added" table); update the feature handoff; optionally one short dated entry in `docs/COURSE_WORKSPACE.md` (sign-in redirect and the new couldn't-load state).

## Out of scope

- COURSE-1 (done), COURSE-2, 4 and 8 (fixed by #146 PR 4a), COURSE-7 (Back button; waits for #146).
- Files (outside course screens), plugins and chat bugs (other PRs). Chat's own `handleAuth` behaviour stays as it is.
- Any limit, price, allowance, model ID or flag change.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, the model call path. COURSE-10 is client-side handling of a 401 the server already returns. If any fix needs these paths, the updater stops and reports.
- Course data shape, syllabus extraction, review/confirm, source evidence, version checks (409 / `course_changed` / `confirm_failed`), quiz start claim and accounting. These must behave exactly as on `main`.
- New dependencies, a DOM test library, a new network helper next to `lib/courses/network.ts`, unrelated refactors or restyling.

## Environment limits (apply to every item below)

This container exports `LIVE_MODELS=on`, real provider keys, `ORBIT_ADAPTIVE_ENABLED=on` and production Supabase credentials. Every command runs with `env -u XAI_API_KEY -u GEMINI_API_KEY -u OPENAI_API_KEY -u CLAUDE_API_KEY -u TAVILY_API_KEY -u SUPABASE_SECRET_KEY -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -u ORBIT_ADAPTIVE_ENABLED LIVE_MODELS=off`. No dev server against these credentials, no database writes. There is no `.env.local` and no Supabase here.

Proof comes from:
- **Unit / route test**: vitest, node env, `test/fake-supabase.ts` or the existing mock style. No DOM test library. Client logic goes into small exported helpers or is checked with `renderToStaticMarkup`, as `components/course-hub.test.tsx` does.
- **Harness**: the student-tester's Playwright harness kept outside the repo (as in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr2/`), mounting the real `StudentApp` / `ChatApp` / `OrbitChat` / `CourseWorkspace` / `CourseQuiz` / `AssignmentWorkspace` with real Tailwind from `app/globals.css`, mocked `/api` routes, `context.setOffline` and route aborts, at 375×812 and 1280×800. The tester's report lists each check below by number.
- **Awaiting staging**: anything that needs a real signed-in server, real Storage, a real expired session or a second real account. The PR and handoff must say so.

## Done checklist

"Phone" is 375×812, "desktop" is 1280×800. "Plain offline wording" means the `lib/courses/network.ts` text ("You’re offline, so nothing was saved. Reconnect, then try again." or the "Orbit couldn’t be reached…" form when the browser thinks it is online), or the existing PR 2 upload wording in `lib/files/upload-client.ts` ("Upload failed. Check your connection and try again.", `SAVE_STEP_FAILED`). No new wording helper.

### COURSE-3: plain wording for quizzes and uploads

1. Quiz tab, offline: loading saved quizzes, Start in selected AI (create), opening a saved quiz and loading flashcards each show plain offline wording; nothing reads "Failed to fetch", "TypeError" or "Load failed". `course-quiz.tsx` `api()` uses `courseFetch` with `unsavedResult` (POST → "nothing was saved"; GET → no result clause). Proof: unit test (the quiz `api()` helper exported, or `courseFetch` already covered by `lib/courses/network.test.ts` plus a test that the quiz helper calls it with a rejected `fetch` stub); harness offline on phone and desktop for load and Start.
2. Quiz errors from the server keep their current text (`quiz_launch_pending`, `db_setup`, generic "Could not open the quiz. Try again."). Going offline makes no quiz, makes no model call and fires no auto-submit; retrying after reconnecting works once. Proof: unit test of the helper's status mapping; harness (one POST seen after reconnect, none while offline).
3. Section resource upload, offline (Assignments → a section → Resources → add a file): the message names the file and uses plain wording, including when the section folder has to be created first (`assignment-workspace.tsx` `call()` POST) and when the upload itself fails. Nothing reads "Failed to fetch". The file isn't listed as uploaded; retry after reconnecting uploads it. Proof: harness offline on phone and desktop; unit test if `call()` is exported.
4. Syllabus upload from New course, offline, and course-details materials upload offline: plain wording, the dialog stays open, nothing raw. Proof: harness offline on desktop and phone (New course dialog).
5. Section workspace loading and file removal offline (same `call()` helper and the `DELETE /api/files/:id` at `assignment-workspace.tsx:92`) show plain wording too, since they share the helper. Proof: harness on one size. (If the updater leaves removal on its current "Could not remove that file. Please try again." text, that is acceptable: it is already not raw. Say so in the report.)
6. Server refusals during upload (empty file, too large, unsupported type, 409 `course_changed`) still show their existing messages. Proof: existing tests pass unchanged; harness for one refusal.

### COURSE-3: course list couldn't load

7. When `GET /api/courses` fails on first load (offline, 500 or abort), Courses → Dashboard and All courses show a "Courses couldn’t load" state (wording close to the Quiz tab's "Course contents couldn’t load": "Your saved courses are still there…") with a Reload button, using `HubEmpty`. Neither "Your semester starts here", "No active courses" nor "Room to breathe" is shown, and the sidebar doesn't say "Your courses will appear here." Proof: `renderToStaticMarkup` test of `CourseHub` with a load-failed prop (contains "couldn’t load" and a Reload button; does not contain "Your semester starts here" or "Room to breathe"); harness offline on phone and desktop.
8. Reload in that state calls `GET /api/courses` again; on success the student's courses show and the alert clears. Reload is disabled while a request runs (no double load). Proof: harness (mocked route fails, then succeeds); one GET per click.
9. A genuinely new student (list loads, zero courses) still sees "Your semester starts here". A student whose list loaded but a later save failed keeps seeing their courses, not the couldn't-load state. A student with only archived courses still sees "No active courses". Proof: `renderToStaticMarkup` tests for all three; harness for the first.
10. The couldn't-load state is driven by its own "list failed" state, not by the shared `error` string (which is also set by failed saves). Proof: code inspection.

### COURSE-5: delete confirmation dashes

11. For a course named "Biologie 1001 – Évolution" or "Chem — Midterm prep", typing the same name with "-" enables Delete course. Typing the real en or em dash still works. Proof: the flipped `it` in `components/course-audit-delete-confirm.test.ts`, plus a new case for the em dash.
12. Different names still don't match: an empty or whitespace-only entry, a missing word, a different number, or a name that differs only by an extra dash ("Chem -- Midterm" vs "Chem – Midterm") keep Delete disabled. The decomposed-accent case and quote normalisation still pass. Proof: unit tests.
13. The Delete dialog's behaviour is otherwise unchanged (typed-name label, Escape, focus back to Course options). Proof: existing tests pass; harness on phone for one delete with "-".

### COURSE-6: POST /api/courses folder links

14. As student A, `POST /api/courses` with an item whose `folderId` is another student's folder saves the course (200) with that link dropped; every other item field is kept. Proof: the flipped `it` in `app/api/courses/course-audit-create.test.ts`.
15. POST reuses `keepOwnedFolders` (`lib/courses/assignment-folders.ts`) as PATCH and syllabus confirm do; no new ownership helper. Because a course that doesn't exist yet can't contain folders, `keepOwnedFolders(db, userId, null, draft)` drops every `folderId` on create, including one the student owns elsewhere, which matches syllabus confirm for a new course. That is the "as editing does" behaviour. Proof: code inspection; route test that A's own loose folder id is also dropped and that no folder row is read or written for it.
16. The student's own folder still links where a link can exist: after the course is created, a PATCH with A's own section folder inside that course keeps the link, and a PATCH with B's folder drops it. Proof: the existing `lib/courses/assignment-folders.test.ts` ("keeps only links to the student's own folders inside this course") and `app/api/courses/[id]/route.test.ts` pass unchanged; add a route-level PATCH test only if those don't cover A's own folder kept + B's dropped in one request.
17. The inserted row's `user_id` is always the signed-in student's id, never a value from the body. Proof: route test that a body containing `user_id: 'student-b'` still inserts `user_id: 'student-a'`.
18. Signed out: `POST /api/courses` returns 401 `not_signed_in` and inserts nothing; a waitlisted account gets 403 and inserts nothing. Proof: route tests with `requireAppUser` returning the error response.
19. A blank-title item is still refused with 400 `invalid_draft` and nothing saved; accented and emoji text still saves. Proof: the two existing tests in the same file pass.

### COURSE-9: phone menu after Start chat

20. On phone: open menu → Courses → a course → Assignments → a section → Chats → Start chat. The chat is shown with the slide-in menu and its dark backdrop closed. This holds for Orbit (`OrbitChat` sidebar) and for a provider chat (`ChatApp` sidebar). Proof: harness on phone, both AIs; screenshot plus a check that the `aside` is translated off screen and the backdrop element is absent.
21. The same holds for opening a saved section chat from that list, and for Quiz → Start in selected AI and opening a saved quiz. Proof: harness on phone, one provider and Orbit for at least one of these.
22. The menu still opens with Open menu afterwards, and Close menu works. Desktop (where the sidebar is static) is unchanged. Going to Courses from the menu and back with "Back to chat" (no launch) behaves as on `main` or closes the menu; either is fine but must not leave the backdrop without the menu. Proof: harness on phone and desktop.
23. The fix closes the menu when Courses opens or when a course launch is applied; it doesn't change which chat, folder, prompt or quiz the launch opens, and doesn't cancel or double the quiz auto-submit. Proof: existing `lib/courses/quiz-launch.test.ts` and course launch tests pass; harness shows one quiz start request.

### COURSE-10: expired session in Courses

24. When a course request returns 401 (course list, course save, delete, archive, calendar events, quiz load/start, section workspace load), the student is sent to `/` the same way chat does (`router.replace('/')` then `router.refresh()`, mirroring `handleAuth` in `app/chat/chat-app.tsx:328-334`); signed out, `/` shows the landing page with Log In. "Could not complete that action" and its Reload are not shown. Proof: unit test of a small exported check (for example in `lib/courses/network.ts`, which already holds the course request wording) that 401, 403 and a redirected response count as signed out and 400/404/409/500 don't; harness with mocked 401s on phone and desktop (navigation to `/` observed; no alert).
25. A 403 (`waitlisted`) and a redirected response behave like chat (sent to `/`, which redirects a waitlisted student to `/waitlist`). Proof: same unit test; code inspection that the server's 403 here only means waitlisted (`lib/api.ts:11`).
26. Non-auth errors keep today's behaviour: a 409 version conflict, 400 refusal or 500 still shows its message, the form or draft keeps what was typed, and Reload stays. Offline still shows the plain offline wording, not a redirect. Proof: unit test from item 24; existing `components/course-workspace.test.tsx` and `lib/courses/network.test.ts` pass; harness for one 409.
27. Several 401s at once (list load plus calendar load) cause one navigation and no error flash or loop. Proof: harness (count navigations to `/`).
28. No change to `lib/auth`, `proxy.ts`, `app/login`, `app/signup` or any API route's auth. Proof: `git diff --stat main...HEAD`.

### Cross-cutting

29. Accessibility: the couldn't-load state has a heading and a real `<button>` for Reload, reachable by keyboard with a visible focus ring; new and changed error text is in an existing `role="alert"` or status region; after the phone menu closes on launch, focus is not left inside the hidden menu (it moves to the chat composer or the main area). Proof: `renderToStaticMarkup` test for the state's markup; harness keyboard check (Tab to Reload, Enter reloads) on desktop; `document.activeElement` check after launch on phone.
30. Text contrast is at least 4.5:1 in light and dark for the new state; only existing design tokens and `hub-*` classes; no arbitrary colours. Proof: harness contrast measurement in both themes; code inspection.
31. Phone layout: the couldn't-load state and the plain messages fit 375 px with no sideways scroll and no clipped text. Proof: harness screenshots and `scrollWidth <= clientWidth` on phone.
32. The audit doc marks COURSE-3, 5, 6, 9 and 10 fixed with their tests, updates the "Course mode" table rows (Empty state, Resources, Quiz, Section chat, Delete, Create) and the "Tests added" table (no `it.fails` left in the two course audit files). Proof: diff review.
33. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass with the environment limits above. `npm test` shows 3 expected failures (the two course `it.fails` flipped; 5 today), 0 failed. Proof: reviewer reruns them.

### Awaiting staging (cannot be proven here)

- A real expired Supabase session in Courses redirecting to `/` and then the login page.
- A real resumable syllabus or resource upload over 6 MB going offline mid-transfer.
- POST /api/courses with a second real account's folder id against real RLS.
- Phone menu behaviour on a real phone browser (iOS Safari, Android Chrome).

## Safeguards that apply

- **Secrets server-side**: no keys or tokens added to client code; no change to how the upload client gets its session. Check: diff review.
- **No student content in logs**: no `console.*` added that prints course names, file names, drafts or errors with them. Check: `git diff main...HEAD | grep -n console`.
- **Ownership and RLS**: POST /api/courses drops unowned folder links (items 14-17); every course route keeps `requireAppUser` and `user_id` filters. No route's auth changes. Check: route tests and diff review.
- **Eligibility and early access on the server**: unchanged; COURSE-10 only reacts to the server's 401/403. Check: no diff under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`.
- **Reserve → call → reconcile**: no billable call path changes. Going offline or getting a 401 during Start in selected AI must not start, retry or double a quiz generation. Check: item 2 and 23; diff review of `lib/courses/quiz-launch.ts` and the chat send path (should be untouched).
- **No silent model substitution or dropped history**: a course launch still opens the AI the student chose; closing the menu changes nothing else. Check: item 23.
- **Truthful citations and source evidence**: syllabus review, source passages and evidence protection unchanged (`docs/COURSE_WORKSPACE.md`). Check: existing course tests pass; diff review.
- **Student review and concurrent edits**: version checks and 409 messages unchanged; a failed save never clears a draft; the couldn't-load state doesn't replace a loaded list. Check: items 9, 10, 26.
- **Payments disabled**: untouched. Check: no diff in billing paths.
- **Config in `config/`**: no new limits or flags; if any value is needed it goes in `config/`. Check: diff review.
- **Design tokens and branding**: existing tokens and `hub-*` classes only (item 30).
- **Scope**: only the change, its tests and the review, tester report, handoff and PR description files are committed. No harness, screenshots, scripts, logs or temp configs in the repo. Check: `git diff --stat main...HEAD`.

## Human review needed

- None expected. No part of this PR is planned to touch auth or sign-up, billing or budgets, database migrations or live paid model tests. Live model tests are "Not allowed" for #145.
- If the diff touches `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts` or `supabase/migrations`, or makes a live model call: HUMAN REVIEW REQUIRED, and the updater stops and reports instead of continuing (it is out of scope for this PR).
- Decision recorded by the reviewer for the feature session to post on #145 (Features step 7): on create, POST drops every `folderId`, the student's own included, because a new course can't yet contain folders; this matches `keepOwnedFolders` for PATCH and syllabus confirm. The student's own folder keeps its link through PATCH once it exists inside the course.

## Rounds

<!-- Append one entry per round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-21 — `d6a239b` (updater rounds 1 `53bc11a` and 2 `d6a239b`) — PASS (conditional)

**Verdict: PASS, on condition that the student-tester's re-check of `d6a239b` (BUG-1 and the hidden top alert) reports no open bugs.** If that re-check finds a bug, this becomes CHANGES_REQUESTED for it. No HUMAN REVIEW REQUIRED: nothing under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/`, `supabase/migrations` changed, and no live model call was made.

Checks run by the reviewer on `d6a239b`, each with the environment prefix above (keys and Supabase variables unset, `LIVE_MODELS=off`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 169 files passed; 1717 passed, 3 expected fail (1720), 0 failed, exit 0.
- `npm run build`: exit 0.
- `git diff origin/main...HEAD | grep '^+.*console\.'`: nothing. `git diff --stat origin/main...HEAD -- lib/auth proxy.ts app/login app/signup lib/billing config supabase`: empty.

Scope: 20 files. App changes in `app/api/courses/route.ts`, `app/chat/chat-app.tsx`, `components/{assignment-workspace,course-hub,course-quiz,course-workspace,orbit-chat}.tsx`, `lib/courses/network.ts`, `lib/files/upload-client.ts`; tests (`*.test.ts(x)`); docs (audit, handoff, one dated `docs/COURSE_WORKSPACE.md` entry, this review, the tester report). No harness, screenshots, scripts, logs, configs or dependencies committed. `UPLOAD_FAILED` is an export of existing text, not a new wording helper.

Checklist:
1. Met. `quizApi` uses `courseFetch` + `unsavedResult`; `components/course-requests.test.ts` (POST "nothing was saved", GET plain); tester 1a-1d phone and desktop.
2. Met. Server messages kept (same test); tester 1e: 0 quiz POSTs offline, 1 after reconnect, one `submitQuiz`.
3. Met after round 2. File names in the folder-create failure (`assignment-workspace.tsx` upload catch), `UPLOAD_FAILED` per file; BUG-1 (message overwritten by the follow-up reload) fixed with `reloadError` in the load effect. Tester 2a-2c on `53bc11a`; re-check of `d6a239b` pending (condition above).
4. Met for the syllabus (tester 2d). Course materials upload: not verifiable, `CourseHub` renders no control for it (tester 2i); code path uses `UPLOAD_FAILED`.
5. Met. `sectionApi` load and `DELETE /api/files/:id` via `courseFetch` (tester 2e, 2f).
6. Met. 409 `course_changed`, empty file, `SAVE_STEP_FAILED` (tester 2g, 2h; existing tests pass).
7. Met. `components/course-hub.test.tsx` (home, week, library); tester 3a, 3f.
8. Met. `reloadList` bumps `listTry`, loading state hides the button; tester 3b: 1 GET per press.
9. Met. Three `renderToStaticMarkup` tests; tester 3c-3e.
10. Met. `listFailed` is its own state, set only when `listLoaded.current` is false (`course-workspace.tsx:85`).
11. Met. Flipped `it` plus em-dash case.
12. Met. "--", blank, missing word, number, case cases; quotes kept.
13. Met. Tester 4 (Escape, focus to Course options, one DELETE).
14. Met. Flipped `it` in `course-audit-create.test.ts`, other fields kept.
15. Met. `keepOwnedFolders(auth.supabase, auth.user.id, null, draft)`; with `courseId` null it reads nothing (`lib/courses/assignment-folders.ts:12`); route test asserts 0 reads.
16. Met. New PATCH test: own folder kept, student B's dropped in one edit.
17. Met. `user_id: auth.user.id`; test with `user_id: 'student-b'` in body and draft inserts `student-a`.
18. Met. 401 `not_signed_in` and 403 with no insert.
19. Met. Existing two tests pass.
20-23. Met. `setSidebarOpen(false)` / `setSidebar(false)` on the Courses button and on launch apply; launch logic otherwise untouched; tester 5a-5c, one quiz POST and one model request. Real phone browsers awaiting staging.
24. Met. `isSignedOut` unit test; tester 6a (24 cases per size, `replace /` + `refresh`, no alert).
25. Met. The only 401/403 sources in the course, calendar and file routes are `requireAppUser` (`lib/api.ts:10-11`); no course route sends a redirect.
26. Met. 400/404/409/429/500/503 and offline pass through (`network.test.ts`); tester 6c (409 keeps the form).
27. Met. `leaving` ref; tester 6b: one navigation.
28. Met. Empty diff on protected paths.
29. Met in substance. Couldn't-load state: `<h3>` heading, real `<button>`, keyboard Reload with a visible ring (tester 7b), panel is `role="alert"`. After a phone launch focus is on `<body>`, not inside the hidden menu, which is the requirement; the parenthetical "moves to the chat composer or the main area" is not literally met. Accepted, not blocking: `<body>` is where focus lands on `main` for desktop launches too, and forcing focus into the composer on a phone would open the keyboard unasked. Focus after Close menu staying on the off-screen button is pre-existing on `main` and out of scope.
30. Met. 8.75-18.64 light, 9.44-17.95 dark; `hub-*` classes only.
31. Met. Tester 3f, no sideways scroll at 375.
32. Met. Audit entries, "Course mode" table and "Tests added" table (no `it.fails` left in the two files).
33. Met. See checks above.

Specific asks:
- `docs/COURSE_WORKSPACE.md` rules: no change to import, confirm, source passages, review, or version checks. 409 `course_changed` / `confirm_failed` still pass through `courseFetch` to the existing `errors` map and `sectionApi` message; a failed save never clears the draft (tester 6c).
- POST ownership: `requireAppUser` first; `user_id` from the session only; folder links all dropped on create.
- Redirect: fires only on 401, 403 or `redirected`; offline rejects before the check. Guarded once per mount by `leaving`; signed-out `/` is the landing page and a waitlisted `/` goes to `/waitlist`, so it can't loop back into Courses. Same rule as chat's `handleAuth`.

Safeguards: secrets, logs, reserve → call → reconcile (no billable path changed), model substitution, citations, payments, config: all unchanged or met as above. Ownership: item 14-18.

Suggestions (not blocking; fix in the handoff/PR step if convenient):
- `docs/handoffs/2026-12-19-student-audit.md:107` — "The global alert stays above the couldn't-load state" is no longer true after round 2 — reword to say the top alert is hidden and the panel is the alert.
- `components/course-workspace.tsx:147` — the `listFailed?reloadList():…` branch in the top alert's Reload can't run now that the alert is hidden while `listFailed` — drop the branch.
- Course materials upload has no UI control (tester 2i); worth a note in the audit if it is unintended.

Awaiting staging (must be stated in the PR): real expired session, real resumable upload over 6 MB offline, POST with a second real account against RLS, phone menu on real iOS Safari and Android Chrome.
