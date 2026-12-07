# Feature #133 review — archive and restore a course (PR 2 of 2)

Branch: `feature/133-course-archive-2` · Issue: [#133](https://github.com/orbitaileadership/Orbit-AI/issues/133) · Base: `944fffd` (PR 1 merged as #134) · Risk: **risky — HUMAN REVIEW REQUIRED** (adds a migration). The PR takes the `needs-human` path; no auto-merge. The migration is applied to production by Noah or Jake before the PR merges.

## Goal

P1: a student can archive a finished course from its Course options menu so it leaves their active lists (All courses, the course sidebar, Dashboard, Calendar and chat course pickers) without losing anything, and can restore it later from an "Archived courses" section at the bottom of All courses. Engineering acceptance: Noah; product acceptance: Jake.

## In scope

- Migration `supabase/migrations/0029_<name>.sql`: `alter table public.projects add column if not exists archived_at timestamptz;` (nullable, no default, no backfill, idempotent). Existing RLS policy "own projects" (`0001_core.sql:100`) covers the column; no new policy, function, trigger or grant unless justified in the PR.
- Owner-scoped archive/restore endpoint for one course (for example `PATCH /api/courses/[id]` with an explicit archive field, or a dedicated `POST /api/courses/[id]/archive` with `archived: true|false`). The updater picks one and says why in the handoff.
- `GET /api/courses` excludes archived courses by default; archived courses are available to the All courses page (for example `?archived=1` or a separate list), owner-scoped.
- Every other place that lists courses for a picker or grouping respects the default (see item 12).
- UI in `components/course-hub.tsx` / `components/course-workspace.tsx` (and `components/course-hub.css`, existing tokens only): **Archive course** item in the existing Course options menu with a short confirmation; **Archived courses** section at the bottom of All courses with **Restore** per course.
- Route and component tests; one-line update to `docs/COURSE_WORKSPACE.md` describing archive.
- Review, tester report, feature handoff (`docs/handoffs/<date>-course-archive.md`) and PR description (`docs/reviews/feature-133-course-archive-2-pr.md`).

## Out of scope

- Deleting anything on archive (no file, folder, chat, message, calendar event or storage change).
- Auto-archive, bulk archive, archiving folders or chats, changing chat archives (`0027_chat_archives.sql`).
- Changes to delete (PR 1), billing, auth, AI context rules, model calls, `config/`, new dependencies, new tokens or raw colours.
- Backfilling `archived_at` or any data update in the migration.

## Done checklist

"Tester" means the student-tester's browser report at 375×812 and 1280×800 with synthetic accounts and data, `LIVE_MODELS` off. "Route test" means a vitest case using `test/fake-supabase`.

### Migration

1. **Shape.** `0029_*.sql` only adds nullable `archived_at timestamptz` to `public.projects` with `if not exists`; no backfill, no default, no other table, no data change; the number follows `0028`. Proof: reviewer reads the file.
2. **RLS and triggers.** No RLS change is needed; an archive update on a course row passes the existing `projects` triggers (`folder_course_owner` from `0018`, `course_syllabus_owner` from `0015`) without error. Proof: reviewer reads the triggers; route test or local Postgres check if available (say which).
3. **Rollback.** The PR description gives the rollback (`alter table public.projects drop column if exists archived_at;`) and says code must be reverted first. Proof: PR description.

### Before the migration exists (deploy safety)

4. **Lists keep working without the column.** If `archived_at` is missing (Postgres `42703` or PostgREST `PGRST204` mentioning `archived_at`), `GET /api/courses` falls back to the current query and returns all courses as active, like the existing `is_folder` fallback in `app/api/courses/route.ts`. The archived list returns an empty list (not an error). Every other changed course query has the same fallback, so no page, picker or chat breaks before the migration. Proof: route test with the fake returning `42703` for `archived_at`.
5. **Archive without the column fails clearly.** Archive/restore returns `503 db_setup` via `dbError`, and the UI shows the existing `db_setup` message (updated to name migration 0029), changes nothing, and keeps the course where it was. Proof: route test; component/code inspection.

### Server

6. **Archive.** Owner archives an active course → 200, `archived_at` set to the server time (not a client value); the course row, its folders, files, chats, messages and calendar events are unchanged. Proof: route test asserting only `archived_at` changed.
7. **Restore.** Owner restores an archived course → 200, `archived_at` null; it reappears in the default list. Proof: route test.
8. **Idempotent.** Archiving an archived course or restoring an active one succeeds without changing other fields (or returns a clear no-op), never errors. Proof: route test.
9. **Ownership.** Another student's course id → 404, nothing changes; a folder id (`is_folder = true`) → 404; malformed id → 404 (or 400 if reusing `PATCH`, stated in the PR); signed out → 401 unchanged from `requireAppUser`. Every update is scoped by `id`, `user_id` and `is_folder = false`. Proof: route tests; tester signed-out request.
10. **Strict input.** The archive field accepts only a boolean; anything else → 400. A `PATCH` that archives cannot also change the draft, and an existing draft `PATCH` cannot clear or set `archived_at` by accident. Proof: route test.
11. **Default list filter.** `GET /api/courses` returns only courses with `archived_at is null`; the archived list returns only the student's archived courses, newest archive first or by name (stated). Neither returns another student's courses. Proof: route tests with active, archived and another student's rows.
12. **Every course listing respects archive.** The updater lists, in the handoff, each place courses are listed or offered and what it does for archived courses. At minimum: `components/course-workspace.tsx` (library, sidebar, Dashboard, Calendar via `/api/courses`), `app/chat/chat-app.tsx:421` (chat course tree/picker), `components/orbit-chat.tsx:166` (Orbit course list), `components/folder-browser.tsx:39` (folder course picker and grouping), `components/project-dialog.tsx` (folder "Course" select). Archived courses do not appear in any picker for new work. Proof: diff inspection; tester checks each place at both sizes.
13. **Folders and calendar events of an archived course.** The updater decides and documents (handoff + issue comment) what the chat sidebar shows for folders whose `parent_course_id` is archived, and what the Calendar shows for custom events whose `course_id` is archived. Required either way: nothing is deleted or unlinked, nothing crashes, nothing is grouped under a course that is not shown, and the decision is tested. Recommended (smaller): hide archived courses' assignment items and custom events from Calendar and Dashboard; show the student's folders ungrouped or under an "Archived" group rather than losing them. Proof: tester; test for whichever filter is added.
14. **Opening an archived course directly.** `GET /api/courses/[id]` for an archived owned course still works (needed for Restore and for history links), and the course page shows it is archived with a Restore action (or redirects to All courses with the archived section visible; stated). Proof: route test; tester.
15. **Chats still open.** Chats of an archived course (course chats and section chats) remain in chat history and open with their messages; sending a further turn in one either works with the course context unchanged or shows an existing clear state, never a crash or silent context loss. Archive must not change chat context rules (`lib/courses/context.ts`, `app/api/chat/route.ts`) unless the issue asks. Proof: tester (stub-backed is acceptable; say so); diff inspection.
16. **Errors stay generic.** Only `json`/`dbError` codes (`not_found`, `bad_request`, `save_failed`, `load_failed`, `db_setup`); no course names, file names or message content in responses or logs. Proof: diff inspection.

### Client

17. **Archive in Course options.** The existing Course options menu gains an **Archive course** `menuitem` (above Delete course). Selecting it opens a short confirmation (dialog or inline) that says the course leaves active lists, nothing is deleted, chats stay in history, and it can be restored from All courses; Archive and Cancel buttons; no typed name. Proof: tester; component test.
18. **After archive.** The student lands on All courses; the course is gone from the active cards, hub sidebar, Dashboard, Calendar, chat course tree and Orbit list without a full reload (the `orbit:folders-changed` event or an equivalent explicit event; if `deletedId` is reused, the PR explains why it is safe since nothing was deleted). It appears in **Archived courses**. Focus lands on a sensible element (for example the All courses heading), not `<body>`. Proof: tester at both sizes.
19. **Archived courses section.** At the bottom of All courses, a labelled section lists archived courses (name, term, when archived) with a **Restore** button each; it is hidden or shows a short empty note when there are none (stated); it does not count towards the zero-course empty state from #132 in a confusing way (a student whose only course is archived sees the archived section and a way to create a course). Proof: tester; component test for empty and non-empty.
20. **Restore.** Restore moves the course back into all active lists without reload and out of the archived section; focus goes to a sensible element. Proof: tester.
21. **Loading, error and double click.** Archive and Restore show progress, disable their buttons while pending, send one request per click burst, and on failure (offline, 500, `db_setup`) show a `role="alert"` message saying nothing changed, with the course left where it was and a way to try again. Proof: tester with slow, offline and 500 responses.
22. **Phone and desktop layout.** Menu, confirmation and archived section fit at 375×812 and 1280×800 with no horizontal overflow; touch targets at least 40px; long names wrap. Proof: tester.
23. **Accessibility.** Real buttons with accessible names (Restore names its course, for example `aria-label="Restore <name>"`); keyboard path works; confirmation is labelled, traps focus if modal, Escape cancels, and focus returns to Course options on cancel. Proof: tester keyboard pass.
24. **Tokens and contrast.** Existing tokens and `hub-*` classes only; no raw colours; text contrast at least 4.5:1 in light and dark. Proof: diff inspection; tester computed colours.
25. **Another student.** Student B cannot archive, restore or list student A's course through the UI or API (404 / not listed). Proof: route tests; tester with two synthetic accounts if a database is available, otherwise stated as awaiting staging.

### Process

26. **Scope and size.** Only the migration, the archive endpoint and course-list changes, the UI files above, the course-listing call sites from item 12 that need a change, their tests, `docs/COURSE_WORKSPACE.md`, and the review, tester report, handoff and PR description files. Anything else justified or removed. Proof: `git diff --stat main...HEAD`.
27. **Checks.** `npm run lint`, `npm run typecheck`, `npm test` (with `TAVILY_API_KEY` unset locally), `npm run build` pass. Proof: reviewer reruns.
28. **Tester sign-off.** `docs/reviews/feature-133-course-archive-2-tester.md` shows no open bugs. The migration is **not** applied to any shared database by an agent; real-database checks are marked awaiting staging.
29. **Release path.** PR says `Part of #133`, includes the migration, its rollback, the pre-migration behaviour (items 4–5) and the order "apply 0029 to production, then merge". Updater adds `needs-human`, does **not** enable auto-merge, updates the feature handoff, and ticks the issue box only after merge.

## Safeguards

- Server-side secrets: no keys in client code. Diff.
- No student message content in logs. Item 16.
- Ownership and RLS: every archive/restore/list query scoped by `user_id` and `is_folder = false`; existing RLS on `projects`. Items 9, 11, 25.
- No data loss: archive changes only `archived_at`. Item 6.
- No dropped history: chats remain and open. Item 15.
- Truthful citations and context: archive does not change course context or evidence rules. Item 15.
- Reserve → call → reconcile: no billable call. Diff.
- Payments disabled: untouched. Config in `config/`: no new limits or flags expected.
- Deploy safety before the migration: items 4–5.
- Design tokens: item 24. Synthetic data only; no harnesses, screenshots or logs committed.

## Human review needed

- `supabase/migrations/0029_*.sql` — **HUMAN REVIEW REQUIRED.** Noah or Jake reviews it, applies it to production before merging, and approves in Slack. No agent applies it to a shared database.
- Auth, sign-up, billing, budgets and live paid model calls are not expected to change. If the diff touches `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts` or reserve/settle code, they are added here as HUMAN REVIEW REQUIRED.
- Live model tests are not allowed for this feature.

## Rounds

### Round 0 — 2026-12-07

Checklist written on `feature/133-course-archive-2` at `944fffd`, before any application code. Classification: risky (migration) → HUMAN REVIEW REQUIRED, `needs-human`.
