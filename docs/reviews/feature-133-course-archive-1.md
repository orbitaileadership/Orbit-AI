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

### Round 1 — 2026-12-07 — commit `509565d` (implementation `46747c3`, tester report `509565d`)

**Verdict: CHANGES_REQUESTED**

No HUMAN REVIEW REQUIRED paths are touched: no `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations` or live paid model calls. The PR stays on the safe path.

#### Checks run by the reviewer (on `509565d`, with the tester's 3 uncommitted failing tests in the worktree)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (`next typegen && tsc --noEmit`, exit 0).
- `env -u TAVILY_API_KEY npm test`: 1379 passed, 3 failed (138 files, 2 failing). The 3 failures are exactly the tester's new tests for bugs 1 and 4: `app/api/courses/[id]/route.test.ts` "keeps a plain folder the student linked to the course", and `components/course-hub.test.tsx` "accepts a straight apostrophe for a curly one" and "accepts the same accented name in either Unicode form". The 4 known `app/api/chat/route.test.ts` failures do not appear with `TAVILY_API_KEY` unset.
- `npm run build`: pass (exit 0).

#### Scope

`git diff --stat origin/main...HEAD`: 11 files. All are the change, its tests, the review file or the tester report, except two outside the checklist's file list, both accepted by the feature session and both confirmed correct:

- `lib/courses/evidence.ts`: optional `exceptProjectIds` (default `[]`) on `ownedCourseEvidenceFiles`, plus `id` in the select. The three existing callers (`app/api/projects/[id]/route.ts`, `app/api/files/[id]/route.ts`, `app/api/conversations/[id]/route.ts`) pass no third argument, so their behaviour is unchanged; the incomplete-inventory throw still runs before the exclusion. Needed for item 2.
- `app/chat/chat-app.tsx:432`: drops the deleted course from `courseProjects` on `orbit:folders-changed` `deletedId`. The same listener already refetches `/api/projects`, so deleted section folders also leave the sidebar. For a folder delete (the existing caller) the id is not a course, so the filter is a no-op. Needed for item 20.

No harnesses, screenshots, logs, configs or dependencies committed. No raw colours.

#### Required changes (most serious first)

1. `app/api/courses/[id]/route.ts:45` — **Data loss (tester bug 1, major).** The route treats every `is_folder` row with `parent_course_id = id` as a graded section, so a folder the student made and linked to the course (chat sidebar → New folder with a Course, or `PATCH /api/projects/:id` with `courseId`) is permanently deleted with its files. This contradicts the dialog text and the previous documented behaviour (detach). Done looks like: only folders whose id appears in this course's `course_data.items[].folderId` (and that are owned, `is_folder = true`, `parent_course_id = id`) are deleted with their files; every other linked folder and its files are left untouched (the existing `on delete set null` on `parent_course_id` detaches them, or the route detaches them explicitly before deleting the course); they are not in the file inventory or `exceptProjectIds`. The tester's route test "deletes the graded section but keeps a plain folder the student linked to the course, and its files" passes. Update `docs/COURSE_WORKSPACE.md:69` to say graded-section folders are deleted and other linked folders are detached, and add one line to the dialog list at `components/course-hub.tsx:47`–`49` that the student's own folders linked to the course are kept.
2. `components/course-hub.tsx:41` — **Dialog can close mid-delete and the feature becomes stuck (tester bug 3).** A second Escape (or likely an Android back gesture) closes the native `<dialog>` despite `preventDefault`, so the progress status and any error alert are never seen, and `confirming` stays `true`, so Course options → Delete course does nothing until the student leaves the page. Done looks like: the dialog's `close` event is synced to React state (or the dialog is reopened with `showModal()` while a request is in flight), so the student always sees the progress and the result/Try again, and the menu item always reopens the dialog. Checklist items 18 and 19.
3. `components/course-hub.tsx:81` (and `:33`) — **Focus is not returned (tester bug 2).** `trigger.current?.focus()` runs while the modal dialog is still open and the page is inert, then the cleanup `d.close()` restores focus to the removed menu item, leaving focus on `<body>` after Cancel and Escape. Done looks like: after Cancel or Escape, `document.activeElement` is the Course options button (for example close the dialog first, then focus the trigger after the unmount, such as in an effect on `confirming` becoming false); after a successful delete, focus lands on a sensible element on All courses (for example the page heading or the first course), not `<body>`. Checklist items 17 and 22.
4. `components/course-hub.tsx:27` — **Name match fails for curly apostrophes and decomposed accents (tester bug 4).** Done looks like: both sides are normalized to NFC and `’‘` fold to `'`, `“”` to `"`, before the trimmed comparison; letter case still counts and the rule in the doc comment and PR description says so. The tester's two `components/course-hub.test.tsx` tests pass.
5. `components/course-hub.tsx:52` and `components/course-hub.css:233` — **Label wraps into three lines and the warning is not in the danger colour (tester bug 5).** `.workspace-dialog label` is a flex column, so the label renders as "Type the course name," / name / ", to confirm"; an existing dialog paragraph rule overrides `color: var(--danger)` on `.hub-delete-warning`. Done looks like: the label reads as one sentence (for example "Type **<name>** to confirm", with the text in one inline element so the flex column does not split it), and the warning's computed colour is `--danger` in light and dark with contrast at least 4.5:1 (raise specificity using existing tokens only; no raw colours).

#### Suggestions (not blocking)

- `app/api/courses/[id]/route.ts:66`–`73`: `files.project_id` is `on delete cascade` (`0002_files_courses.sql:36`), so a file uploaded to the course between the inventory and the final row delete would lose its row without its storage object being removed. The folder delete has the same window, so this is not a regression; mention it in the PR description's known limits.
- The PR description must state the state left on a storage failure (item 11): kept files are already detached before storage removal, matching folder delete ordering.

#### Checklist status

| # | Status | Evidence |
|---|---|---|
| 1 | Met | Route test "deletes the course, its section folders and their files, storage first". |
| 2 | Met | `exceptProjectIds` in `lib/courses/evidence.ts`; covered in the success route test. Must stay met after fix 1. |
| 3 | Met | Route test "keeps chat attachments and other courses' evidence, detached from the course". |
| 4 | Met | Same route test. |
| 5 | Partly | Route does not touch `conversations`/`messages` (diff; route test "does not touch chats or messages"); FKs `0001` and `0024` are `on delete set null`. Tester saw former chats open only against a stub; a further turn in a former section chat is not verified. Not verifiable here without a database: needs staging. |
| 6 | Met by diff | Route does not touch calendar events; `0022` is `on delete set null`. UI display after delete not verified (stub limitation). |
| 7 | Met | Route test "returns 404 and changes nothing for another student's course". |
| 8 | Met | Route test "returns 404 for a malformed id". |
| 9 | Met | Route test "refuses a folder id". |
| 10 | Met | Route tests for incomplete file and evidence inventories. |
| 11 | Met | Route test "keeps the course and section rows when storage removal fails"; PR description still to state the detach-first state. |
| 12 | Met | `requireAppUser` first line; tester got 401 signed out on the real server. |
| 13 | Met | Only `not_found`, `load_failed`, `delete_failed` via `json`/`dbError`; no logging added. |
| 14 | Met | Tester: menu attributes, Escape and outside click at both sizes. |
| 15 | Not met | Content is present, but the list misdescribes what happens to student-made linked folders (fix 1). |
| 16 | Not met | Fix 4. |
| 17 | Not met | Fix 3. |
| 18 | Not met | Fix 2 (status hidden after double Escape); otherwise met with single click/double click. |
| 19 | Not met | Fix 2 (error can be silent); otherwise met for offline and 500. |
| 20 | Met (stub-backed) | Tester saw the course leave every list without reload; `chat-app.tsx` and `orbit-chat.tsx` listeners confirmed by code. |
| 21 | Met | Tester: no overflow at 375×812 or 1280×800, both themes. |
| 22 | Not met | Fix 3 (focus lost). |
| 23 | Not met | Tokens only and contrast passes, but the warning does not render in the danger token (fix 5). |
| 24 | Partly | Route test for item 7; no live two-account RLS check (production database in `.env.local`, no local Supabase). Needs staging. |
| 25 | Met | See Scope. |
| 26 | Not met | 3 failing tests on real bugs. |
| 27 | Not met | 5 open tester bugs. |
| 28 | Pending | After PASS. |

#### Safeguards

- Server-side secrets: met (no client secrets; storage removal in the route).
- No student message content in logs: met (no logging added).
- Ownership and RLS: met in the route (every query and mutation scoped by `user_id` and `is_folder`); live RLS not verifiable here.
- Destructive-action safety: inventory and storage-first ordering met; **not met** for which folders are deleted (fix 1).
- Reserve → call → reconcile: not applicable (no billable call).
- No dropped history: met by diff (chats not touched).
- Truthful citations: met (other courses' evidence retained).
- Payments disabled, config in `config/`: untouched.
- Design tokens: met (existing tokens only); fix 5 for the intended colour.

### Round 2 — 2026-12-07 — commit `a370795` (fixes `306d6cc`, tester round 2 `867465d`, bug 6 fix `a370795`)

**Verdict: PASS**

No HUMAN REVIEW REQUIRED paths are touched (no `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations` or live paid model calls). Safe path: auto-merge after the updater's post-PASS checks.

#### Checks run by the reviewer (on `a370795`, clean worktree)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `env -u TAVILY_API_KEY npm test`: 138 files, 1382 tests passed, 0 failed (includes the tester's round 1 tests, now committed in `306d6cc`).
- `npm run build`: pass (exit 0).

#### Scope

`git diff --stat origin/main...HEAD`: the same 11 files as round 1. Nothing new outside the checklist except the two files accepted in round 1. No harnesses, screenshots, logs, configs or dependencies.

#### Round 1 required changes

1. Met. `app/api/courses/[id]/route.ts` builds the section set only from UUID `course_data.items[].folderId` values, then filters them with `parent_course_id = id`, `user_id` and `is_folder = true`, with the complete-count check. Only those sections and their files are inventoried and deleted. Other linked folders are left to the existing `on delete set null` on `parent_course_id` (`0018`). Tester route test passes; docs line and dialog line updated. Side effect (safe direction): a section folder whose assignment was removed from the course is kept and detached rather than deleted.
2. Met. The `onClose` handler on the dialog reopens it with `showModal()` while a request is in flight and otherwise treats the close as Cancel, so the menu can reopen it. Tester round 2 confirmed with a double Escape during a slow 500.
3. Met. Focus returns to Course options via an effect after `confirming` becomes false (after the modal is gone); after success, the All courses `h1` (`tabIndex=-1`, `:focus-visible` outline with `--brand`) is focused. Tester confirmed at both sizes.
4. Met. `courseNameMatches` normalizes to NFC and folds curly quotes on both sides; case still counts. Tester unit tests pass.
5. Met. Label is one sentence in a `<span>`; warning computed colour is `--danger` (6.41:1 light, 7.68:1 dark per tester).

#### Tester round 2 bug 6 (focus to body after a failed delete)

Met by code inspection (`a370795`): an effect focuses the submit button when `error` is set; `submit` clears `error` first, so a repeated identical error still re-fires it, and `pending` is false in the same render, so the button is enabled when focused. This 4-line change came after tester round 2 and was not re-tested in a browser; the updater's post-PASS run or a quick tester keyboard check can confirm, but it does not block.

#### Checklist status

Items 1–4, 7–23 and 25–26 met (round 1 evidence plus the fixes above). Item 27 met: tester round 2 found all round 1 bugs fixed and its one new bug (6) is fixed in `a370795`. Item 28 pending (updater). Items 5, 6 and 24 remain **awaiting staging validation**: real Supabase delete (storage objects removed, `on delete set null` for chats, calendar events and plain folders), a further turn in a former section chat, and a live two-account RLS check could not be run locally (worktree env points at production; no local Supabase). The route tests and migration FKs cover them as far as possible here. The PR description must list these as awaiting staging validation, state that kept files are detached before storage removal (item 11), and note the shared folder-delete race where a file uploaded mid-delete loses its row via `files.project_id on delete cascade` without its storage object being removed.

#### Safeguards

All met or not applicable as in round 1; the destructive-action safeguard on which folders are deleted is now met.
