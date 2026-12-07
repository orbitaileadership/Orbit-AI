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

### Round 1 — 2026-12-07 — commit `9cb78ea` (implementation `c1a3475`, tester report `9cb78ea`)

**Verdict: CHANGES_REQUESTED** · **HUMAN REVIEW REQUIRED:** `supabase/migrations/0029_course_archive.sql` (migration). A future PASS does not replace this: `needs-human`, no auto-merge, and Noah or Jake applies 0029 to production before merging. No other "Needs a human" path is touched (no `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code or paid model calls).

#### Checks run by the reviewer (on `9cb78ea`, with the tester's 2 uncommitted failing tests in `components/course-hub.test.tsx`)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `env -u TAVILY_API_KEY npm test`: 1403 passed, 2 failed (140 files, 1 failing). The 2 failures are exactly the tester's tests for bugs 1 and 2 ("Archived course page (student-tester)").
- `npm run build`: pass (exit 0).

#### Scope

20 files. All are the change, its tests, the handoff, the review or the tester report. Two are outside the round 0 list; both are accepted by the feature session and both are correct:

- `test/fake-supabase.ts`: an optional `missingColumns` option makes any `select`/`update`/`eq`/`is` that names the column fail with `42703`, as Postgres does. Existing callers pass no option, so their behaviour is unchanged. It is test infrastructure imported by tests, not a harness.
- `lib/courses/types.ts`: optional `archived_at` on `Course`. Type only.

No harnesses, screenshots, logs, configs, dependencies or raw colours.

#### Focus areas

- **Migration (items 1–3): met.** `0029_course_archive.sql` only runs `add column if not exists archived_at timestamptz`: no default, backfill, policy, trigger or grant. The rollback is in the file header. The existing triggers allow an archive update on a course row: `folder_course_owner` (`0018`) only rejects changes to `is_folder`/`user_id` or a bad `parent_course_id`, `course_syllabus_owner` fires only on `syllabus_id`/`user_id`, and `rehome_folder_conversations_update` fires only on `parent_course_id`. Checked by reading the triggers; no local Postgres run.
- **Before the migration (items 4–5): met.**
  - `GET /api/courses` retries without `archived_at` on `42703`/`PGRST204` naming that column, returning every course as active and `archived: []`. The `is_folder` fallback is kept, and both fallbacks combine.
  - The archive route's first select fails, so `dbError` answers `503 db_setup` before any update.
  - The UI shows an archive-specific message naming 0029.
  - Covered by route tests in `archive-list.test.ts` and `archive/route.test.ts`.
  - No other changed server query reads `archived_at`; the course detail and other single-course routes are unchanged.
- **Ownership (items 9, 11, 25): met in routes.**
  - Load and update are scoped by `id`, `user_id` and `is_folder = false`.
  - Another student's id, a folder id or a malformed id returns 404 with nothing changed. Signed out returns 401. The `archived` field must be a boolean.
  - The list is scoped by `user_id`.
  - All covered by route tests. Two-account RLS against a real database is awaiting staging.
- **No context rules changed (item 15): met.** The diff does not touch `lib/courses/context.ts`, `app/api/chat/route.ts`, `app/api/orbit/route.ts`, `lib/courses/conversation-scope.ts` or any single-course lookup. Archive only sets `archived_at` with server time; `updated_at` and the draft `PATCH` version check are untouched. Chats of archived courses move to the plain chat lists on the client only.
- **Course listings (items 12–13): met.** `course-workspace.tsx`, `chat-app.tsx`, `orbit-chat.tsx`, `folder-browser.tsx`, `project-dialog.tsx` and `course-calendar.tsx` all use `courses` (active) for trees, pickers and calendar. Folders of an archived course show ungrouped, and its custom events are hidden. The decisions are recorded in the handoff.

#### Required changes (most serious first)

1. `components/course-hub.tsx` (Dashboard tab, Key tasks: `work` is built only from active `courses`) — **tester bug 1.** On an archived course's page, Key tasks says "Nothing outstanding" and tells the student to add work that exists, which suggests data loss. Done looks like: Key tasks on a course page is built from that course's own items whether it is active or archived (for example, compute the course's outstanding work from `course` itself), while Dashboard/"On your horizon" across courses stays active-only. The tester's test "lists the archived course's own unfinished work in Key tasks" passes.
2. `components/course-hub.tsx` (archived banner, `archivedOn(course.archived_at).toLowerCase()`) — **tester bug 2.** The month is lower-cased ("archived dec 7, 2026"). Done looks like: only the word changes case (for example a separate formatter for the date, with "archived" written in the sentence), so the month keeps the locale's own capitalisation. The tester's test "keeps the month name capitalised in the archived banner" passes.

#### Suggestions (not blocking)

- `components/project-dialog.tsx`: when a new folder is created from an archived course's own page (`defaultCourseId` is archived), the select offers "<name> (archived)" and allows a new link to it. This is harmless (nothing breaks and the link is to the student's own course), but if it is kept, say so in the handoff.
- The PR description must list the checks that are awaiting staging after 0029 is applied there: real archive and restore, two-account RLS, the signed-in pre-migration responses, and a new message in a former course chat. It must also give the order: apply 0029 to production, then merge.

#### Checklist status

| # | Status | Evidence |
|---|---|---|
| 1–3 | Met | Migration file and triggers read; rollback in header (also needed in PR description). |
| 4–5 | Met | Route tests with `missingColumns`; code read. |
| 6–8 | Met | Route tests: server time, only `archived_at` changes, restore, idempotent keeps the original time. |
| 9–11 | Met | Route tests. |
| 12–13 | Met | Diff and handoff; tester (stub-backed) checked each place at both sizes. |
| 14 | Partly | Archived course page opens with banner and Restore, but Key tasks is wrong (fix 1). |
| 15 | Met by diff | Chats open (stub-backed); a further turn awaits staging. |
| 16 | Met | Only generic codes; no logging. |
| 17–18 | Met | Tester: menu, confirmation, focus to heading, lists update without reload. |
| 19–21 | Met | Tester and component tests (archived section, empty states, restore, slow/500/offline/db_setup, one request per click burst). |
| 22–24 | Met | Tester: layout at 375×812 and 1280×800, keyboard and focus, contrast in both themes, tokens only. |
| 25 | Partly | Route tests; real two-account check awaits staging. |
| 26 | Met | See Scope. |
| 27 | Not met | 2 failing tests on real bugs. |
| 28 | Not met | 2 open tester bugs. |
| 29 | Pending | After PASS: `needs-human`, no auto-merge. |

#### Safeguards

- Secrets: no keys or tokens in client code.
- Logs: no logging added, so no student content.
- Ownership: every query and update is scoped by user, and RLS is unchanged.
- No data loss: archive changes only `archived_at`.
- No dropped history: chats are kept and their context is unchanged.
- Not applicable or untouched: reserve → call → reconcile (no billable call), payments, config.
- Design tokens: met.
- Deploy safety before the migration: met.

### Round 2 — 2026-12-07 — commit `2b87c72`

**Verdict: PASS** · **HUMAN REVIEW REQUIRED:** `supabase/migrations/0029_course_archive.sql` (migration). This PASS does not replace human review: the updater adds `needs-human`, does not enable auto-merge, and Noah or Jake applies 0029 to production before merging and approves in Slack. No other "Needs a human" path is touched.

#### Checks run by the reviewer (on `2b87c72`, clean worktree)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `env -u TAVILY_API_KEY npm test`: 140 files, 1405 tests passed, 0 failed. This includes the tester's 2 regression tests, now committed.
- `npm run build`: pass (exit 0).

#### Round 1 required changes

1. Met. `components/course-hub.tsx`: Key tasks uses `courseWork = unfinished([course])`, built from the open course's own items whether it is active or archived. The cross-course `work` (Dashboard, On your horizon) still comes from active `courses` only. The tester's Key tasks test passes.
2. Met. `archivedOn(at, word)`: the banner passes `'archived'` as the word, so the formatted date keeps the locale's capitalisation. The tester's banner test passes.

The suggestion about linking a new folder to an archived course is recorded in the handoff as known and kept. Scope: `2b87c72` touches only `components/course-hub.tsx`, its test and the handoff.

The tester has not re-run these two small fixes in a browser. Their committed regression tests cover the behaviour, so this does not block.

#### Checklist status

Items 1–28 are met, except items 15 and 25, which are met here as far as local checks allow and await staging (below). Item 29 is pending with the updater: the PR description says `Part of #133`, includes the migration and its rollback, describes the behaviour before 0029 is applied, and gives the order "apply 0029 to production, then merge"; the PR gets `needs-human` with no auto-merge.

**Awaiting staging validation (after 0029 is applied there), listed in the PR description:**
- a real archive and restore against Supabase;
- a two-account RLS check;
- the signed-in responses before the migration;
- a new message in a chat of an archived course.
