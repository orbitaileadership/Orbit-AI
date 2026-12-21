Part of #145

## What students can now do

In Courses, a lost connection, an expired session or a typing difference no longer leaves a student stuck:

- Offline, quizzes, section resources and syllabus uploads say what happened in plain words ("You’re offline, so nothing was saved. Reconnect, then try again."), never "Failed to fetch".
- If the course list can't load, Courses says "Courses couldn’t load. Your saved courses are still there." with a Reload button, instead of inviting the student to add their first course.
- Deleting a course accepts a plain "-" when the course name has an en or em dash.
- If the session has expired, Courses sends the student to the start page to sign in again, as chat does, instead of showing a Reload that can't help.
- On a phone, Start chat (or opening a section chat or quiz) shows the chat, not the menu still open over it.
- A new course can't store a link to a folder the student doesn't own.

## Course bugs from the audit

| Bug | State |
|---|---|
| COURSE-1 (first message in a blank chat) | fixed in #151 |
| COURSE-2, COURSE-4, COURSE-8 | fixed in #146 PR 4a |
| COURSE-3 (the rest: quizzes, uploads, list couldn't load) | fixed here |
| COURSE-5 (dashes in the delete confirmation) | fixed here |
| COURSE-6 (folder links on create) | fixed here |
| COURSE-9 (phone menu after Start chat) | fixed here (the Orbit menu part also landed on `main` in #157) |
| COURSE-10 (expired session in Courses) | fixed here |
| COURSE-7 (browser Back leaves Orbit) | waiting for #146 |

## What changed

**Requests and wording**
- `lib/courses/network.ts`: `courseFetch` also treats 401, 403 (waitlisted) and a redirected response as signed out, the same rule as chat's `handleAuth`. It sends an `orbit:course-signed-out` window event and rejects with `SignedOutError`, which has no message, so no error shows.
- `components/course-quiz.tsx` (`quizApi`) and `components/assignment-workspace.tsx` (`sectionApi`, and file removal) use `courseFetch`. Server messages (`quiz_launch_pending`, `db_setup`, `course_changed`) are unchanged.
- `lib/files/upload-client.ts` exports `UPLOAD_FAILED` (text unchanged). Course uploads that throw use it. When a section folder can't be created first, the message names the files.
- The section and quiz list reloads keep an action's message that is already showing (`reloadError`), so a failed upload or Start isn't replaced by the generic load message.

**Course screens**
- `components/course-workspace.tsx`: its own `listFailed` state, set only when the list never loaded (not by failed saves). Reload sends one request. It listens for the signed-out event and runs `router.replace('/')` then `router.refresh()` once. Delete and archive use `courseFetch`, with their wording unchanged.
- `components/course-hub.tsx`: the "Courses couldn’t load" panel (`HubEmpty`, `role="alert"`, a real Reload button) on Dashboard, Calendar and All courses. `courseNameMatches` reads each dash (‐ ‑ ‒ – — ― −) as one hyphen.
- `app/chat/chat-app.tsx`: the Courses button closes the phone menu first, and applying a course launch closes it too.

**API**
- `app/api/courses/route.ts`: `POST` runs `keepOwnedFolders` with no course id, as syllabus confirm does for a new course, so every `folderId` is dropped on create. `user_id` still comes from the session. No route's auth changed.

**Docs**
- `docs/STUDENT_FEATURE_AUDIT.md` (COURSE entries and tables), `docs/COURSE_WORKSPACE.md` (a dated note), `docs/handoffs/2026-12-19-student-audit.md` (PR 4 section).

## Decisions

- COURSE-6 drops every `folderId` on create, the student's own included, because no screen sends one. The student's own section folder keeps its link through later edits (PATCH).
- COURSE-10 uses a window event rather than passing the router into every course component, because the quiz, section and calendar request helpers are module-level functions.
- While "Courses couldn’t load" shows, the top alert is hidden, so the specific reason ("Orbit couldn’t be reached…") isn't on that screen.
- After a phone launch, focus goes to the page body, not the message box, so the keyboard doesn't open over the chat.
- Removing a section file offline gets the plain offline wording; a server refusal keeps "Could not remove that file. Please try again."

## How it was tested

All local, with `LIVE_MODELS` off and the provider and Supabase variables unset. No live model calls.
- `npm run lint`: pass. `npm run typecheck`: pass. `npm run build`: pass.
- `npm test`: 173 files, 1743 passed, 3 expected failures (known bugs elsewhere), 0 failed. The COURSE-5 and COURSE-6 `it.fails` tests now pass. New or extended tests: `components/course-requests.test.ts`, `lib/courses/network.test.ts`, `components/course-hub.test.tsx`, `components/course-audit-delete-confirm.test.ts`, `app/api/courses/course-audit-create.test.ts`, `app/api/courses/[id]/route.test.ts`.
- Phone (375×812) and desktop (1280×800): the student-tester mounted the real course screens and chats in headed Chrome with mocked routes, offline mode and aborted requests. Round 1 found one minor bug (a failed upload or quiz Start message was replaced by the generic load message); it was fixed and round 2 found no bugs. Report: `docs/reviews/feature-145-student-audit-4-tester.md`.
- After merging `main` (#157), all four checks were run again and passed.

## Review

Reviewer: **PASS** on `d6a239b` (`docs/reviews/feature-145-student-audit-4.md`). No HUMAN REVIEW REQUIRED: nothing under auth, sign-up, proxy, billing, budgets or migrations changed, and no live paid calls were made.

## Known limits

- The couldn't-load screen doesn't say why (offline or server error).
- Course materials upload has no control on screen (`CourseHub` takes `onUpload` but shows none). Noted in the audit doc for Noah to decide.
- A Reload branch in the top alert (`listFailed ? reloadList() : …` in `components/course-workspace.tsx`) can no longer run; listed as a follow-up cleanup.

## Not verified yet (awaiting staging)

- A real expired Supabase session in Courses redirecting to `/` and then to sign-in.
- A real resumable upload over 6 MB going offline mid-transfer.
- `POST /api/courses` with a second real account's folder id against real RLS.
- The phone menu on real iOS Safari and Android Chrome.

Next step: check these on staging after merge.

## Rollback

Revert the squash commit. There are no data or schema changes and no migration.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
