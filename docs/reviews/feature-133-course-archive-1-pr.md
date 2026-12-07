Part of #133

## What students can now do

Students can permanently delete a course they no longer want (an old term, a test course, a duplicate). On the course's page, **Course options → Delete course** opens a confirmation that names the course, says it can't be undone and explains what happens. The student types the course name to confirm. The course, its graded sections and the files uploaded to them are removed. Its chats stay in chat history, and folders the student made and linked to the course are kept. Afterwards the student lands on All courses and the course is gone from the library, sidebar, Dashboard, Calendar and chat course lists without a reload. Archiving (hide but keep) comes in PR 2.

## What changed

**Server**
- `app/api/courses/[id]/route.ts`: new `DELETE /api/courses/:id`, using the same safeguards as folder delete:
  - Signed out → 401. Malformed id, a folder id, or another student's course → 404, nothing changes. (Existing `GET`/`PATCH` keep their 400 for malformed ids.)
  - Graded sections are the folders linked from the course's assignments (`course_data.items[].folderId`), owned and inside this course. Other folders linked to the course are left alone and detached by the existing `on delete set null`.
  - Complete file inventory of the course and its sections first (exact counts); if incomplete, or the evidence check fails, 500 and nothing changes.
  - Chat attachments and files that are evidence for another course are kept and detached. The course's own syllabus and evidence are deleted.
  - Storage objects are removed before any row is deleted; then the file rows, section folders and course are deleted. Chats and messages are never touched (they leave the course via the existing `on delete set null`).
  - Generic errors only (`not_found`, `load_failed`, `delete_failed`); nothing logged.
- `lib/courses/evidence.ts`: `ownedCourseEvidenceFiles` takes optional `exceptProjectIds` (default none, so folder delete and other callers are unchanged).

**Interface**
- `components/course-hub.tsx`, `components/course-hub.css`: Course options menu on the course header and the delete dialog (native modal). Delete stays disabled until the typed name matches: trimmed, Unicode NFC, curly quotes read as straight, letter case counts. Progress status while deleting, buttons disabled, no double submit; on failure an alert with Try again (focused, so Enter retries); Cancel and Escape send nothing and return focus to Course options; after success focus moves to the All courses heading. Existing tokens and `hub-*` styles only.
- `components/course-workspace.tsx`: sends the delete, shows student-friendly messages (offline, not found, nothing deleted, partly deleted), removes the course locally and tells the other views (`orbit:folders-changed`).
- `app/chat/chat-app.tsx`: one line so the chat course tree drops the deleted course immediately.

**Docs and tests**
- `docs/COURSE_WORKSPACE.md`: corrected the line about what deleting a course does to its folders.
- `app/api/courses/[id]/route.test.ts`: success, own evidence deleted, attachments and other courses' evidence kept, chats untouched, another student's course, malformed id, folder id, incomplete file and evidence inventories, storage failure, empty course, student-made linked folder kept.
- `components/course-hub.test.tsx`: menu button, dialog content, label, name-match rule (including apostrophes and accents).

## How it was tested

- `npm run lint`: pass. `npm run typecheck`: pass. `npm test` (with `TAVILY_API_KEY` unset): 138 files, 1382 tests passed. `npm run build`: pass.
- Student-tester, two rounds, phone 375×812 and desktop 1280×800, light and dark, synthetic data (signed-in screens against a stubbed API; signed-out 401 on the real dev server). Round 1 found 5 bugs: a student-made folder linked to the course was deleted, focus was lost after Cancel/Escape, a double Escape closed the dialog mid-delete, curly apostrophes failed the name match, and the label/warning styling. All fixed and confirmed in round 2. Round 2 found focus falling to the page after a failed delete; fixed (checked by code review).
- No live model calls, no database changes.

## Review

Reviewer verdict: **PASS** (round 2). Review file: `docs/reviews/feature-133-course-archive-1.md`. Tester report: `docs/reviews/feature-133-course-archive-1-tester.md`.

HUMAN REVIEW REQUIRED: none. No auth, billing, migration, economics or paid-call code is touched.

## Not verified yet (awaiting staging validation)

- A real delete against Supabase: storage objects removed, chats, calendar events and plain folders unlinked by `on delete set null`.
- A further message in a former section chat (should follow the existing `section_unavailable` handling).
- A live two-account check that student B gets 404 for student A's course.

Next step: run these in staging with synthetic accounts after merge.

## Known limits

- On a storage failure the course is not deleted, but kept files (chat attachments, other courses' evidence) are already detached, the same order as folder delete.
- A file uploaded to the course while the delete is running loses its row through `files.project_id on delete cascade` without its storage object being removed. Folder delete has the same gap.

## Rollback

Revert the squash-merge commit on `main`. No schema change. Courses already deleted stay deleted (permanent by design).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
