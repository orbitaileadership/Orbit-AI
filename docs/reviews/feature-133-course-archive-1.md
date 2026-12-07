# Feature #133 review — delete a course (PR 1 of 2)

Branch: `feature/133-course-archive-1` · Issue: [#133](https://github.com/orbitaileadership/Orbit-AI/issues/133) · Risk: **safe** as scoped (new owner-scoped route and UI; no migration, auth, billing or model-call change expected). PR 2 (archive, migration) is separate and risky.

## Goal

P1: a student can permanently delete a course they own from the course's own page, after typing its name, so finished, test and duplicate courses stop cluttering the library, sidebar, Dashboard, Calendar and chat pickers, while the course's chats stay in chat history. Engineering acceptance: Noah; product acceptance: Jake.

## In scope

- New handler `DELETE` in `app/api/courses/[id]/route.ts` (alongside the existing `GET` and `PATCH`), reusing the safeguards of `DELETE` in `app/api/projects/[id]/route.ts`:
  - `requireAppUser()`; non-UUID id → 404 `not_found` (the issue says malformed ids return 404; note the existing `GET`/`PATCH` here return 400 for non-UUID, which stays unchanged);
  - load the row with `.eq('user_id', user.id).eq('is_folder', false)`; missing, another student's, or a folder → 404 and nothing changes;
  - load the course's graded-section folders (`is_folder = true`, `parent_course_id = id`, same user);
  - complete file inventory across the course and those folders with `{ count: 'exact' }`; if `count` exceeds the rows returned, stop with 500 before any change;
  - evidence check with `ownedCourseEvidenceFiles` (`lib/courses/evidence.ts`), which throws on an incomplete course inventory → 500 before any change;
  - files that are a chat attachment (`conversation_id` set) or evidence for **another** course are kept and detached (`project_id: null`); every other file is removed from storage (`uploads` bucket) **before** any row is deleted; storage failure → 500 and no project row is deleted;
  - then delete the section folders and the course row, each scoped by `user_id` and `is_folder`.
- Course options menu on the course page header in `components/course-hub.tsx` (the `hub-course-heading` block, currently ~line 86) with a **Delete course** item, and the confirmation dialog wired through `components/course-workspace.tsx` (state, `api(...,'DELETE')`, reload of courses, return to All courses).
- Route tests in `app/api/courses/[id]/route.test.ts` using the existing `test/fake-supabase` helper.
- One-line correction to `docs/COURSE_WORKSPACE.md` (~line 69, "Deleting a parent course detaches its folders rather than deleting them"), which this PR makes untrue for the new delete path.
- Review, tester report, feature handoff and PR description files.

## Out of scope

- Archive/restore, `archived_at`, any migration, filtering `GET /api/courses` (PR 2).
- Bulk delete, trash/undo period, auto-archive.
- Deleting or archiving the course's chats.
- Any change to the existing folder delete (`app/api/projects/[id]/route.ts`), `components/project-dialog.tsx`, `components/folder-browser.tsx`.
- Billing, auth, AI context rules, model calls, `config/`, new dependencies, new CSS tokens or raw colours.
- Refactoring the folder-delete code into a shared helper is allowed only if it is small, keeps the folder route's behaviour identical, and the existing folder tests still pass; otherwise keep the new route self-contained.

## Done checklist

"Tester" means the student-tester's browser report at 375×812 and 1280×800 with synthetic accounts and data, `LIVE_MODELS` off. "Route test" means a case in `app/api/courses/[id]/route.test.ts`.

### Server

1. **Success.** Owner deletes their course → 200 `{ ok: true }`; the course row and its section-folder rows are gone; the course's non-attachment files (including its own syllabus and files inside section folders) are removed from storage and their rows are gone. Proof: route test asserting the fake DB rows and the storage `remove` call list.
2. **Own evidence is not kept.** The course's own `syllabus_id` and reviewed evidence files are deleted, not detached as "retained evidence". `ownedCourseEvidenceFiles` includes the course being deleted, so the route must exclude this course's evidence (only other courses' evidence is retained). Proof: route test with a course whose `syllabus_id` and an item `sourceId` point at its own files; both are removed from storage.
3. **Chat attachments kept.** A course or section file with `conversation_id` set is not removed from storage; its row stays with `project_id` null. Proof: route test.
4. **Other courses' evidence kept.** A file in the deleted course that is evidence for another owned course is detached, not removed. Proof: route test (or code inspection if the fake cannot model it; say which).
5. **Chats keep history.** Course chats and section chats are not deleted; their messages remain; they leave the course via the existing `on delete set null` on `conversations.project_id` and `conversations.section_folder_id`. The route does not delete or update `conversations` or `messages`. Proof: diff inspection; tester opens a former course chat and a former section chat from chat history and sees the messages; a further turn in a former section chat follows existing `section_unavailable` / missing-course handling (no new context, no crash).
6. **Calendar events.** Custom calendar events lose their course link via the existing `on delete set null` (migration `0022`); the route does not touch them. Proof: diff inspection; tester sees the course gone from Calendar.
7. **Ownership.** Another student's course id → 404 and nothing changes (no storage call, no row change). Proof: route test with a course owned by a different user id asserting DB and storage unchanged.
8. **Non-UUID.** Malformed id → 404, no DB or storage call. Proof: route test.
9. **Folder id refused.** An owned folder id (`is_folder = true`) → 404, folder and its files unchanged. Proof: route test.
10. **Incomplete inventory.** When the file count exceeds rows returned, or `ownedCourseEvidenceFiles` throws, the route returns 500 and makes no storage call, detach update or row delete. Proof: route tests for both cases.
11. **Storage failure.** When storage `remove` returns an error, the route returns 500, and the course and section-folder rows still exist. Proof: route test. Any detach that happened before the failure is acceptable only if it matches folder-delete ordering; the PR description must say what state is left.
12. **Signed out.** `requireAppUser` error is returned unchanged (401). Proof: code inspection (first line of handler) and tester signed-out `DELETE` request.
13. **Errors stay generic.** Responses use `dbError`/`json` with `not_found`, `load_failed`, `delete_failed`; no file names, storage paths or message content in responses or logs. Proof: diff inspection.

### Client

14. **Menu.** The course page header shows a "Course options" button (`aria-haspopup="menu"`, `aria-expanded`) opening a menu with a **Delete course** `menuitem`, following the existing menu pattern in `components/chat-row-menu.tsx` / `components/export-menu.tsx`. Menu closes on Escape and outside click. Proof: tester at both sizes; code inspection.
15. **Dialog content.** The dialog (`role="dialog"`, `aria-modal="true"`, labelled) names the course, says it can't be undone, and lists what happens: course, graded sections and uploaded files removed; chats kept in chat history. Proof: tester; code inspection.
16. **Typed-name confirmation.** The Delete button is disabled until the typed text matches the course name (rule stated in the PR: exact or trimmed match; case handling documented). The input has a visible label. Proof: tester (wrong name, partial name, correct name); component test if feasible with `renderToStaticMarkup`, otherwise code inspection.
17. **Cancel and Escape.** Cancel and Escape close the dialog with no request sent; focus returns to the Course options button. Proof: tester keyboard pass, network panel shows no `DELETE`.
18. **Loading.** While deleting, the dialog shows a progress status (`role="status"`), the Delete and Cancel buttons are disabled, and a second click cannot send a second request. Proof: tester with throttled network; code inspection.
19. **Error and Try again.** On a failed request (offline, 500) the dialog stays open, shows a `role="alert"` message saying the course was not deleted (or what was), and offers Try again which re-sends the request. Proof: tester with network offline and with a forced failure.
20. **After success.** The dialog closes, the student lands on All courses, and the deleted course is gone from All courses, the sidebar course list, Dashboard, Calendar and chat course pickers without a full page reload (courses reloaded via `load()` in `course-workspace.tsx` and the existing `orbit:folders-changed` event or equivalent so `app/chat/chat-app.tsx` and `components/orbit-chat.tsx` refresh). Proof: tester checks each place at both sizes.
21. **Phone and desktop layout.** Menu and dialog fit at 375×812 and 1280×800 with no horizontal overflow; dialog scrolls if needed; touch targets usable. Proof: tester.
22. **Accessibility basics.** Every control is a real `<button>`/`<input>` with a visible or accessible name; full keyboard path (Tab to Course options → Enter → Delete course → type name → Delete) works; focus moves into the dialog on open and is visible throughout. Proof: tester keyboard pass.
23. **Tokens and contrast.** Only existing `app/globals.css` tokens, `hub-*` classes and existing danger tokens (`text-danger`, `bg-danger-surface`); text contrast at least 4.5:1 in light and dark themes. No raw colour values. Proof: diff inspection; tester measures computed colours in both themes.
24. **Another student.** Student B cannot see or delete student A's course through the UI or by calling `DELETE /api/courses/<A's id>` (404, A's course intact). Proof: tester with two synthetic accounts; item 7 route test.

### Process

25. **Scope and size.** `git diff --stat main...HEAD` lists only `app/api/courses/[id]/route.ts`, `app/api/courses/[id]/route.test.ts`, `components/course-hub.tsx`, `components/course-workspace.tsx`, optionally `components/course-hub.css` (existing tokens only), a component test, `docs/COURSE_WORKSPACE.md`, and the review, tester report, handoff and PR description files. Any other file must be justified or removed. Proof: reviewer diff inspection.
26. **Checks.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass. Proof: reviewer reruns and records results; updater's post-PASS run.
27. **Tester sign-off.** Student-tester report (`docs/reviews/feature-133-course-archive-1-tester.md`) shows no open bugs for items 1–24.
28. **Release path.** Updater updates the feature handoff `docs/handoffs/<YYYY-MM-DD>-course-archive.md` and writes `docs/reviews/feature-133-course-archive-1-pr.md` with `Part of #133`, then turns on auto-merge (`gh pr merge --auto --squash`) after reviewer PASS and passing checks. If the diff touches any "Needs a human" path, it adds `needs-human` instead.

## Safeguards

- Server-side secrets: storage removal runs in the route with the user's server client; no keys in client code. Verified by diff.
- No student message content in logs: no logging of file names, paths or messages. Verified by diff (item 13).
- Ownership and RLS: every query and mutation scoped by `user_id` and `is_folder`; RLS on `projects`/`files` still applies. Items 7–9, 24.
- Destructive-action safety: complete inventory before any change; storage before rows; never delete from a partial inventory. Items 10–11.
- Reserve → call → reconcile: no billable call added. Verified by diff.
- No dropped history: chats and messages are kept. Item 5.
- Truthful citations: other courses' reviewed evidence is retained. Item 4.
- Payments disabled: not touched.
- Config in `config/`: no new limits or flags expected.
- Design tokens and branding: item 23.
- Synthetic data only; no screenshots, harnesses or logs committed.

## Human review needed

None expected for PR 1. It adds no migration and does not touch `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations`, or live paid model calls. If the diff touches any of those, the reviewer writes HUMAN REVIEW REQUIRED naming the files and the PR takes the `needs-human` path. PR 2 adds a migration and is HUMAN REVIEW REQUIRED (its own review file). Live model tests are not allowed for this feature.

Note for the human owners (not blocking): this is a permanent, user-initiated destructive action on student files. The safeguards above mirror the already-merged folder delete.

## Rounds

### Round 0 — 2026-12-07

Checklist written on `feature/133-course-archive-1` before any application code. Classification: safe. Implementation, tester report and checks pending.
