Part of #133

**HUMAN REVIEW REQUIRED:** adds migration `supabase/migrations/0029_course_archive.sql`. Order: **apply 0029 to production, then merge.** No agent has applied it anywhere.

## What students can now do

Students can archive a course they're finished with. On the course's page, **Course options → Archive course** asks for a quick confirmation. The course then leaves All courses, the course sidebar, Dashboard, Calendar and the chat course lists, but nothing is deleted: its sections, files and chats are kept, and its chats stay in chat history. An **Archived courses** section at the bottom of All courses lists archived courses with a **Restore** button that brings each one back exactly as it was. Opening an archived course shows a banner saying it's archived, with Restore.

## What changed

**Database**
- `supabase/migrations/0029_course_archive.sql`: `alter table public.projects add column if not exists archived_at timestamptz;`. Nullable, no default, no backfill, no RLS, trigger, function or grant change (the existing "own projects" policy covers it; the `projects` triggers don't fire on, or don't object to, this column).
- Rollback: revert the app code first, then `alter table public.projects drop column if exists archived_at;`.

**Server**
- New `POST /api/courses/[id]/archive` with `{ "archived": true | false }`: owner-scoped by id, `user_id` and `is_folder = false`; server time only; idempotent (keeps the original archive time); another student's course, a folder or a malformed id → 404; non-boolean → 400; signed out → 401. Only `archived_at` changes. A separate route (rather than the course `PATCH`) keeps course edits and their version check unaffected.
- `GET /api/courses`: `courses` now holds active courses only; a new `archived` field lists archived courses, newest archive first.
- Before 0029 is applied: `GET /api/courses` treats every course as active and returns `archived: []`; archive/restore return `503 db_setup` and change nothing, and the app says "Archiving needs a database update (migration 0029)… Nothing changed."

**Interface**
- `components/course-hub.tsx`, `components/course-hub.css`: Archive course item and confirmation; Archived courses section with named Restore buttons; archived banner on the course page; "No active courses" state when every course is archived (instead of "Create your first course"); progress, one request per click, "Nothing changed" alerts with Try again; focus returns to Course options on cancel and to the page heading after archive or restore. An archived course's page still shows its own Key tasks.
- `components/course-workspace.tsx`: keeps the archived list, archives/restores, updates every list without a reload (`orbit:folders-changed` with `coursesChanged`).

**Where courses are listed, and what archived courses do there**
| Place | Archived courses |
|---|---|
| Courses: All courses cards, hub sidebar and count, Dashboard | Hidden; listed in Archived courses and can still be opened |
| Calendar | Assignment deadlines and custom events of archived courses hidden (custom events still show on the archived course's own page) |
| Chat sidebar course tree (`app/chat/chat-app.tsx`) | Hidden; their chats appear in the Chats list and open normally |
| Orbit course tree (`components/orbit-chat.tsx`) | Same |
| Sidebar Folders (`components/folder-browser.tsx`) | Folders of an archived course show ungrouped |
| Folder "Course" select (`components/project-dialog.tsx`) | Not offered for new links; a folder already in an archived course keeps that link ("<name> (archived)") |
| Single-course lookups (course page, chat, quiz, calendar, assignment routes, course context) | Unchanged; work for archived courses. No AI context rule changed |

**Decisions** (recorded in the handoff and on the issue)
- Folders linked to an archived course stay visible, ungrouped, rather than grouped under a hidden course.
- Custom calendar events linked to an archived course are hidden from Calendar and Dashboard; nothing is deleted or unlinked.
- A new folder created from an archived course's own page can still be linked to that course; harmless, kept.

**Tests and docs**
- `app/api/courses/archive-list.test.ts`, `app/api/courses/[id]/archive/route.test.ts`: list split and order, other students never listed, pre-migration fallbacks, archive changes only `archived_at`, restore, idempotency, 404s, strict input, 401, `db_setup` with nothing changed.
- `components/course-hub.test.tsx`: archived section, sidebar/Dashboard exclusion, only-archived states, archived page banner and Key tasks, archive dialog, calendar event filter, ungrouped folders, kept folder link.
- `test/fake-supabase.ts`: `missingColumns` option to simulate an unapplied migration. `lib/courses/types.ts`: optional `archived_at`. `docs/COURSE_WORKSPACE.md`: one line on archive.

## How it was tested

- `npm run lint`: pass. `npm run typecheck`: pass. `npm test` (with `TAVILY_API_KEY` unset): 140 files, 1405 tests passed. `npm run build`: pass.
- Student-tester: phone 375×812 and desktop 1280×800, light and dark, synthetic data with a stubbed API for signed-in screens (no local database with 0029). Round 1 found two issues (an archived course's page said "Nothing outstanding" despite open work; the banner lower-cased the month); both fixed with regression tests.
- No live model calls; no database changes.

## Review

Reviewer verdict: **PASS** (round 2) with **HUMAN REVIEW REQUIRED** for migration 0029. Review: `docs/reviews/feature-133-course-archive-2.md`. Tester report: `docs/reviews/feature-133-course-archive-2-tester.md`.

## Not verified yet (awaiting staging)

- Real archive and restore against Supabase with 0029 applied.
- Two-account RLS check: student B cannot archive, restore or see student A's courses.
- Signed-in responses before 0029 is applied (all courses active; archive/restore `db_setup`, nothing changed).
- Sending a new message in a chat of an archived course (and of one of its sections).

Next step: Noah or Jake applies 0029 to production, approves in Slack, then the staging checks above.

## Rollback

Revert the merge commit on `main`, then optionally `alter table public.projects drop column if exists archived_at;` (only archive state is lost; courses become active again).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
