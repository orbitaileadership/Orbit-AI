# Review: feature/146-orbit-only-8d (#146 PR 8d)

Part of #146. Round 0 written December 21, 2026 by the reviewer, before any code. Baseline: `origin/main` at `824c0d8` (PRs 7a, 7b, 9a and 9b merged). **The local `main` branch in this worktree is stale (`d2607f7`)**, so `git diff main...HEAD` shows about 159 files of already-merged work. Every diff command in this file means `824c0d8...HEAD` (or an up-to-date `origin/main`), not local `main`.

Sources: the PR 8 round 0 checklist (items 31, 37, 42, 43, 44, 47, 48, 50 and "Split proposal"), the owner decision to split PR 8 into 8a–8d (issue #146, comment 7929468131), `AGENTS.md`, `docs/ENGINEERING_PROTOCOL.md`, `docs/code_review.md`, `docs/ORBIT_MODE.md`, `docs/COURSE_WORKSPACE.md`, and the code on `main` cited below.

## Goal

A student can manage Orbit chats the way they manage chats in the four AI apps. That means rename, move to a course or folder, search, save a file to a course, export, archive, delete and import past ChatGPT or Claude history into Orbit, on phone and desktop, without an AI call or a charge. **Priority: P1** (essential student experience; it unblocks PR 10, which removes the four chats).

**This PR is safe.** It makes no paid call, adds no migration and touches no human-review file. It auto-merges after PASS and required checks. That changes if the diff touches any file under "Human review needed" below.

## What already works on `main` (do not rebuild)

Checked by reading the code at `824c0d8` and the existing tests.

| Action on an Orbit chat | State on main | Evidence |
|---|---|---|
| **Archive (open chat)** | Works, desktop and phone. Header button, disabled while a turn runs | `components/orbit-chat.tsx:793-802` (`archiveChat`, PATCH `{archived:true}`), header button `:1137`. Route: `app/api/conversations/[id]/route.ts:66-75`. List filter by `orbit_mode` and `archived`: `app/api/conversations/route.ts:15-21`, tested in `app/api/conversations/archive.test.ts` (case with `provider=orbit&archived=true` at line 29, and restore paging at lines 55-60) |
| **Restore archived** | Works. "Archived chats" in the Orbit sidebar opens `ArchivedChats provider="orbit"` | `components/orbit-chat.tsx:1093`, `:1107`; `components/archived-chats.tsx:19` |
| **Delete (open chat)** | Works, with a confirm. Clears that chat's quiz and study storage. Disabled while a turn runs | `components/orbit-chat.tsx:803-811`, header button `:1138-1139`. Route ownership and file handling: `app/api/conversations/[id]/route.ts:102-131`, tests "rejects another owner's conversation before touching attachments", "preserves an attachment saved to a course…", "keeps the conversation when storage removal fails" |
| **Rename (route)** | Route works for any owned chat, Orbit included | `app/api/conversations/[id]/route.ts:76` (120-character limit, `CHAT_TITLE_MAX_CHARS`); tests "keeps a chat name to the shared 120-character limit", "still refuses to rename another student's chat" |
| **Move (route)** | Route works for any owned chat. Courses and folders have had `provider = null` since migration 0015, so an Orbit chat (stored as `provider = 'openai'`, `orbit_mode = true`) can move into any of the student's courses, sections or folders | `app/api/conversations/[id]/route.ts:77-88`; `supabase/migrations/0015_course_workspace.sql:2-8`; tests "answers 404 for another student's folder/course/a missing folder and changes nothing", "still moves into the student's own folder, course and section folder…", "refuses a signed-out request with no data" |
| **Save a file to a course (route)** | Route works for any owned file | `app/api/files/[id]/route.ts:21-39`, tests in `app/api/files/[id]/route.test.ts`, `route.files-audit.test.ts`, `route.signed-out.test.ts` |
| **Export helpers** | Shared helpers exist and are tested | `lib/export/export.ts` (`chatMarkdown`, `toPlainText`, `fileSlug`, `saveFile`), `lib/export/office.ts` (`downloadOffice`), `components/export-menu.tsx`; tests `lib/export/export.test.ts`, `lib/export/office.test.ts` |
| **Search dialog** | The component exists and takes any chat list and app name | `components/search-chats.tsx` (`SearchChats`, `matchChats`), test `components/search-chats.test.ts` |
| **Row menu** | The component exists (rename, move, archive, delete) | `components/chat-row-menu.tsx`, test `components/chat-row-menu.test.ts`. `CourseChatTree` already takes `renderChatAction`, `renamingId`, `onRenameCommit` (`components/course-chat-tree.tsx:12-20`) |

## What is missing or broken on `main` (8d builds these)

| Action | Gap | Evidence |
|---|---|---|
| **Rename** | No rename control anywhere on the Orbit screen | Orbit list rows are plain buttons (`components/orbit-chat.tsx:1121-1122`); `CourseChatTree` is called without `renderChatAction` (`:1115-1116`) |
| **Move to a course or folder** | No move control on the Orbit screen | Same lines as above |
| **Archive or delete a chat that isn't open** | Only the open chat can be archived or deleted (header buttons). The four chats do it from the row menu | `components/orbit-chat.tsx:1137-1139` versus `app/chat/chat-app.tsx:1666-1667`, `:1693-1694` |
| **Search chats** | No Search chats entry in the Orbit sidebar | `components/orbit-chat.tsx:1103-1112` (New chat, Archived chats, Courses only) |
| **Ctrl+K / Cmd+K in Orbit (bug)** | The four chats' window-wide shortcut runs while Orbit is shown. It opens the four chats' `SearchChats` dialog, which sits inside the hidden four-chat screen. `showModal()` makes the page inert, but the dialog isn't drawn, so the page looks frozen until Escape | `app/chat/chat-app.tsx:233-241` (listener, no `orbitMode` check), dialog `:2018` inside `<div hidden={orbitMode}>` (`:1614`) |
| **Ctrl+Shift+O in Orbit** | Same listener. It silently runs the hidden four-chat `newChat()` and clears the hidden app's draft instead of starting a new Orbit chat | `app/chat/chat-app.tsx:238`, `:609-618` |
| **Save a file to a course** | No "Save file to <course>" on Orbit messages with files. Orbit's chat load doesn't return `project_id` for attachments, so the screen can't tell which files are already saved | Four chats: `app/chat/chat-app.tsx:808-819`, `:1836-1844`. Orbit: no match for "Save" in `components/orbit-chat.tsx`. `app/api/orbit/route.ts:60` selects `id,name,kind,status,error` only |
| **Export (Markdown, text, Word)** | No export in Orbit at all. Orbit's screen holds only the latest `ORBIT.contextRows` (100) messages (`app/api/orbit/route.ts:55-56`, `config/orbit.ts:14`), so an export built from the screen would silently drop older messages | Four chats: `app/chat/chat-app.tsx:333-341`, `:1755-1756`. Full history route: `app/api/conversations/[id]/route.ts:9-63` (no row limit, owner only by RLS) |
| **Import into Orbit** | Settings → Import is reachable from Orbit (`SettingsDialog` is outside the hidden screens, `app/chat/chat-app.tsx:2048`), but "Put them in" lists only the four apps, and `POST /api/import` refuses anything that isn't one of them | `components/import-history.tsx:82-85`; `app/api/import/route.ts:16` (`isProvider`). Tests: `app/api/import/route.test.ts` ("saves chats into the chosen app…", "rejects bad input") have no Orbit case |
| **Signed-out handling** | Orbit's archive and delete show "Could not … Try again." on a 401 instead of asking the student to sign in again | `components/orbit-chat.tsx:799-801`, `:806-810`; the sign-in text already exists at `:235` (`not_signed_in`) |
| **Touch targets** | Orbit's header Delete is 36px (`h-9 w-9`) and Archive is about 36px tall. The shared row menu button is 28px (`h-7 w-7`) and its rows about 36px. The export button is 24–32px | `components/orbit-chat.tsx:1137-1138`; `components/chat-row-menu.tsx:64-65`, `:61`; `components/export-menu.tsx:27-28` |

## Decisions this checklist assumes (the feature session can overrule them; record on the issue)

1. **The Ctrl+K fix is part of 8d.** Search chats from Orbit is in 8d's scope, and the shortcut freezing the page in Orbit is a P0-class defect on the same control. Fix: the four chats' listener does nothing while Orbit is shown, and Orbit handles Ctrl+K (its own search) and Ctrl+Shift+O (a new Orbit chat) only while it is visible. The four chats' shortcuts stay exactly as they are when a four-chat app is shown.
2. **Reuse, don't fork.** Orbit uses `ChatRowMenu`, `SearchChats`, `ExportMenu`, `ArchivedChats`, `lib/export/*` and `ImportHistory`. A shared component may get an optional prop (for example a 44px size or an `onSaveToCourse`) whose default leaves the four chats unchanged. No copy of any of them.
3. **Export means the whole chat** (Markdown, text, Word), loaded from `GET /api/conversations/:id`, which returns every saved message. Per-answer export (PowerPoint, Excel, CSV, flashcards) is out of scope for 8d.
4. **"Save to course" means saving a chat's files to its course**, as in the four chats (`PATCH /api/files/:id`). Created images (9a) are not saved to a course in 8d.
5. **Import uses the existing `orbit_mode` column.** `POST /api/import` accepts `provider: "orbit"` and saves rows as `provider: "openai"`, `orbit_mode: true`, `model_id: "openai-default"`, the same shape `app/api/orbit/route.ts:149` uses. The existing de-duplication key (`user_id, import_key`) is kept. An export already imported into another app is reported as "already imported, skipped", and 8d doesn't change that.
6. **8d doesn't edit `app/api/orbit/route.ts` or `lib/chat/turn.ts`.** They make paid calls, and touching them makes 8d risky. Saved-to-course state comes from the files PATCH response and the course's existing file list. A repeat save is harmless (same `project_id`) and shows the same "Saved to <course>" line. If the updater finds it truly needs a field from `GET /api/orbit`, it stops and reports. It doesn't add one quietly.

## In scope

- Orbit sidebar: a row menu (rename, move to a course, section or folder, archive, delete) on Orbit chats in the course tree and in "Chats", and a "Search chats" entry.
- Ctrl+K and Ctrl+Shift+O in Orbit (decision 1).
- Whole-chat export from the open Orbit chat.
- "Save file to <course>" on Orbit messages with files, in a chat that belongs to a course.
- Import into Orbit: the "Orbit" choice in Settings → Import, `POST /api/import` with `provider: "orbit"`, and the Orbit list refreshing after an import.
- Sign-in-again text on 401 for every Orbit chat-management action. 44px targets for Orbit's chat-management controls, including the existing header Archive and Delete.

Likely files: `components/orbit-chat.tsx`, `app/chat/chat-app.tsx` (the shortcut guard and passing `onImported` to Orbit only), `components/import-history.tsx`, `app/api/import/route.ts`, and optional additive props on `components/chat-row-menu.tsx`, `components/export-menu.tsx` and `components/search-chats.tsx`. Plus new tests, a dated line in `docs/ORBIT_MODE.md`, and the review, tester report, handoff section and PR description files.

## Out of scope

- Any paid call, model or provider change. `app/api/orbit/route.ts`, `lib/chat/*`, `lib/orbit/*` (except reading types), `config/*`, `lib/billing/*`, `lib/auth/*`, `proxy.ts`, `app/login`, `app/signup`, `supabase/migrations/*`.
- Per-answer export, sharing links, pinning, bulk actions, drag-and-drop moves.
- Changing import de-duplication, import limits (`IMPORT_LIMITS`) or the parsers in `lib/import/history.ts`.
- Changing the four chats' row menu, search, export or import behaviour beyond the shortcut guard and the added "Orbit" import choice.
- `docs/CURRENT_STATE.md`, `docs/DECISIONS.md` (feature PRs don't edit them).
- PRs 8a–8c work (tools, plugins, study modes, retry).

## Done checklist

Each item says how it is proven. "Tester" means the student-tester at 375×812 and 1280×800, in light and dark, with synthetic accounts and data and `LIVE_MODELS` off.

### A. Each action on an Orbit chat

1. **Rename.** From the row menu on any Orbit chat (in a course or in Chats), the student renames the chat inline. Enter or leaving the field saves it. An empty name or the same name changes nothing. The name is cut to 120 characters. On failure the old name comes back with "Couldn't rename the chat. Try again." (or the connection text when offline). Proof: a new Orbit screen test (for example `components/orbit-chat-manage.test.tsx`) for save, empty, same name, failure and offline, plus a new route case in `app/api/conversations/[id]/route.test.ts` renaming an `orbit_mode: true` chat. Tester: rename on phone and desktop, then reload and see the name kept.
2. **Move to a course, section or folder.** The row menu lists the student's active courses, their sections and standalone folders (no archived course), shows the current one checked, and has "Remove from folder" when the chat is in one. After a move, the chat shows under its new place in the Orbit sidebar without a reload. If it's the open chat, the course name and the course line in the composer follow it straight away: the composer never names the old course. Moving a chat with Only my course material on out of its course leaves the toggle visible in Tools so it can be turned off. Sending first shows the existing `course_only_no_course` text, not a crash. Proof: screen test (move, remove, open-chat course update, failure text), new route case moving an Orbit chat (own course → 200; another student's course → 404 and `project_id` unchanged). Tester: move on both sizes, open the moved chat, and send once in demo mode.
3. **Search chats.** A "Search chats" entry in the Orbit sidebar, and Ctrl+K / Cmd+K while Orbit is shown, open `SearchChats` with `appName="Orbit"` over the Orbit chats (course chats included, archived chats not). Arrows and Enter open a match, which loads it in Orbit. "New chat" starts a new Orbit chat. Escape or ✕ closes it and focus returns to what opened it. Empty results show "No chats match …". Proof: screen test (opens from the entry, lists only Orbit chats, Enter opens the chat through `/api/orbit?conversationId=`, Escape closes). Tester: Ctrl+K in Orbit on desktop, then type, arrow, Enter and Escape; on phone, the sidebar entry.
4. **Ctrl+K bug fixed (decision 1).** While Orbit is shown, Ctrl+K never opens the four chats' hidden dialog, and the page never becomes inert. Ctrl+Shift+O starts a new Orbit chat and doesn't touch the hidden four-chat draft. With a four-chat app shown, both shortcuts work exactly as before. Pressing Ctrl+K once opens one dialog, never two. Proof: a test that mounts the app shell (or the extracted pure guard) in Orbit mode and checks that the four-chat `searchOpen` stays false and the Orbit dialog opens. Also a test that the four-chat path still toggles. Tester: in Orbit on desktop, press Ctrl+K, check the page stays usable without Escape, then switch to ChatGPT and press Ctrl+K.
5. **Save file to course.** In an Orbit chat that belongs to a course, a student message with files that aren't saved to that course shows "Save file to <course>" (or "Save N files to <course>"). It calls `PATCH /api/files/:id` for each file and then says "Saved to <course>. Every chat in this course can use it." (the four chats' wording), or "Couldn't save some files. Try again." when any fail. A chat not in a course shows no button. Failed files aren't offered. Proof: screen test (shown only with a course, calls the files route per file, success and partial-failure lines), and the existing files route tests unchanged for ownership. Tester: in a synthetic course chat with a file, save, then open another chat in that course and see the file in the course's files.
6. **Export the whole chat.** The open Orbit chat has an Export control with "Whole chat as Markdown", "Whole chat as text" and "Whole chat as Word (.docx)". The file holds every saved message from `GET /api/conversations/:id`, not only the 100 on screen. It drops Orbit's hidden markers (remember and related markers, `[S1]`/`[W1]` handled as in the four chats) and keeps sources. It names the AI for each answer where it's known, and shows a created image as a neutral line (for example "[Image]"), not a broken link or a signed URL. A reply that is partial or failed is marked as incomplete, not exported as complete. While a turn is running, export is disabled. A load failure shows "Couldn't make that file. Try again." Proof: tests for the Orbit export builder (more than 100 messages all present, markers removed, image line, incomplete marking, no signed URL), plus a screen test for the menu options. Tester: export each of the three formats on desktop and phone, open each file, and check nothing confidential (no URLs with tokens) is in it.
7. **Archive and delete from the list.** The row menu archives or deletes any Orbit chat, open or not. Delete asks first, naming the chat, and clears that chat's quiz and study storage as today. After archive or delete of the open chat, Orbit shows a new chat. The existing header Archive and Delete keep working. Both are disabled while a turn is running, on that chat and in the row menu. Proof: screen tests (row archive, row delete with confirm cancelled → no request, busy → disabled). Tester: archive a chat that isn't open, restore it from Archived chats, delete another.
8. **Import into Orbit.** Settings → Import → "Put them in" lists Orbit along with the four apps. The default stays as today (ChatGPT export → ChatGPT, Claude export → Claude). With Orbit chosen, `POST /api/import` saves the chats with `provider: "openai"`, `orbit_mode: true`, `model_id: "openai-default"`, in order, and the status says "Imported N chats into Orbit…". The Orbit chat list shows them without a reload. An imported chat opens in Orbit, shows its messages (assistant rows with no `orbit_details` render as plain answers, not as broken vote panels), and a demo send continues it. Importing the same file again reports "already imported, skipped". The analytics event carries only `feature`, `provider` and `count`. Proof: new cases in `app/api/import/route.test.ts` (Orbit rows saved with `orbit_mode: true` and appear in `GET /api/conversations?provider=orbit`; second import is all duplicates; `provider: "orbit"` and an unknown provider are handled; signed out → 401 and nothing written), a test that `import-history` offers Orbit, and a screen test that an imported Orbit chat (assistant row, `model_id` null, no `orbit_details`) renders. Tester: import a small synthetic ChatGPT export into Orbit, open a chat, send one demo message.

### B. Ownership, sign-in and cost (items 31, 43)

9. **Another student's chat or file is refused and nothing changes.** Rename, move, archive, delete, export load, save to course: each refuses another student's Orbit chat or file with 404 (or 400 for a bad ID), and the row is unchanged. Proof: route cases with an `orbit_mode: true` row owned by someone else in `app/api/conversations/[id]/route.test.ts` (PATCH title, PATCH projectId, PATCH archived, DELETE, GET) and the existing files route tests. Import never writes to another user (`user_id` comes from the session only). Proof: an import route case checking every saved conversation and message has the signed-in `user_id`, even when the body carries another.
10. **Signed out → 401 and nothing written.** `POST /api/import` (Orbit target), `PATCH`/`DELETE`/`GET /api/conversations/:id` and `PATCH /api/files/:id` answer 401 `not_signed_in` signed out, with no row written. On the Orbit screen, a 401 from any of these shows the sign-in-again text (`ERRORS.not_signed_in` or the existing sign-in line), not "Try again". Proof: route cases (import is new; the others exist, plus an Orbit-row case where missing) and screen tests for the 401 text. Tester: sign out in another tab, try rename and export, and see the sign-in text.
11. **No AI call and no charge.** No 8d action calls a provider, reserves, settles or writes a usage row. Proof: the import route test asserts no `rpc` (reserve or settle) call and no provider fetch. Screen tests assert the only requests are to `/api/conversations`, `/api/files`, `/api/import`, `/api/courses` and `/api/projects`. `git diff main...HEAD --stat -- app/api/orbit lib/chat lib/orbit lib/billing config` is empty.
12. **No migration** (item 48). `git diff main...HEAD --stat -- supabase/` is empty. Import uses the existing `orbit_mode`, `imported_from` and `import_key` columns.

### C. Unchanged things (item 44)

13. **The four chats behave exactly as before.** Their row menu, search, export, archive, delete, import default and shortcuts are unchanged when a four-chat app is shown. All existing tests pass **unedited**. Proof: `git diff main...HEAD -- '*.test.ts' '*.test.tsx'` shows additions only (new files or new cases), and `npm test` passes. Any edited assertion is listed in the PR description with its reason, and the reviewer must agree.
14. **Shared components keep their defaults.** Any new prop on `ChatRowMenu`, `ExportMenu`, `SearchChats` or `ImportHistory` is optional, and without it the rendered output is the same as on `main`. Proof: existing tests unedited, and a diff read.

### D. What students see and accessibility (item 42)

15. **Phone and desktop.** Every action works at 375×812 (sidebar drawer: the row menu opens inside the drawer without being cut off, and the drawer closes when a chat opens) and at 1280×800. Proof: tester, both sizes, light and dark.
16. **Keyboard and focus.** The row menu, Search chats, Export and the import choice work by keyboard alone (Tab, Enter or Space, arrows in Search, Escape closes). Focus is visible and returns to the opener when a menu or dialog closes. After rename, focus returns to the chat's row. Every icon-only control has a spoken label naming the chat (for example "Options for Biology notes"). Proof: screen tests for labels and Escape, plus a tester keyboard-only pass on desktop.
17. **44px targets** for Orbit's chat-management controls: the row-menu button and its items, the Search chats entry, the Export button and options, Save file to course, and the header Archive and Delete. Done through Orbit-only classes or optional props, so the four chats don't change. Proof: diff read (`min-h-11`/`h-11` or equivalent) and tester measurement at 375×812.
18. **Contrast and tokens.** Text is at least 4.5:1 in light and dark. Only `app/globals.css` tokens and `components/brand.tsx` are used, with no raw colours. Proof: `git diff main...HEAD | grep -E '#[0-9a-fA-F]{3,6}\b|rgb\(|hsl\('` finds nothing new in TSX, plus a tester check in both themes.
19. **Clear, short text.** The new strings are short and use the four chats' wording where one exists. Empty states: no Orbit chats ("Your Orbit chats appear here." stays), no search match, a chat with nothing to export (Export hidden or disabled). Proof: screen tests and tester.

### E. Checks and scope (items 47, 50)

20. **Checks pass:** `npm run lint` (no new `eslint-disable`), `npm run typecheck`, `npm test`, `npm run build`. The reviewer re-runs them in this worktree and pastes the results.
21. **Scope.** Every changed file is the change, its tests, a dated line in `docs/ORBIT_MODE.md`, or the review, tester report, handoff section and PR description files. No harnesses, demo pages, screenshot scripts, screenshots, logs, temp configs, new dependencies, or refactors 8d doesn't need. `git diff --stat main...HEAD` is reviewed file by file.
22. **Student-tester report** shows every item above at both sizes, including errors (offline, 401, a failed save), with no open bugs.

## Safeguards that apply (AGENTS.md)

| Safeguard | What it means here | Items |
|---|---|---|
| Secrets server-side | No key or token in client code; exports contain no signed image URLs | 6, 11 |
| No student content in logs | Import analytics stays `feature`/`provider`/`count`; no message text, titles or file names in logs or events | 8 |
| Ownership and RLS | Every route checks `requireAppUser` and the owner; another student's chat or file → 404 and unchanged | 9, 10 |
| Reserve → call → reconcile | Not applicable: no billable call. Proven by item 11 | 11 |
| No silent substitution or dropped history | Export includes every saved message; incomplete replies marked; imported chats keep all imported messages | 6, 8 |
| Truthful citations | Export keeps the existing source clean-up; no invented sources | 6 |
| Payments disabled | No billing change | 11 |
| Config in `config/` | Title limit reuses `CHAT_TITLE_MAX_CHARS`; no new limits outside `config/` | 1 |
| Design tokens | Tokens and `brand.tsx` only; 4.5:1 | 17, 18 |
| Eligibility | Unchanged; every route keeps `requireAppUser` | 10 |

## Human review needed

- None expected. 8d is **safe** and auto-merges after PASS and required checks.
- **HUMAN REVIEW REQUIRED** if the diff touches `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, or a file that makes paid provider calls (`app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/*`, `app/api/plugins/public/route.ts`, `lib/plugins/public.ts`). Any of these is a stop-and-report for the updater, and turns 8d into a `needs-human` PR.
- Live paid tests: not allowed on #146 and not needed here (demo mode covers every 8d check).

## Rounds

| Round | Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|---|
| 0 | 2026-12-21 | (this commit) | Checklist written; no code yet | — | None of lint/typecheck/test/build (documentation only). `git diff --stat 824c0d8 HEAD` after this commit: only this file |
| 1 | 2026-12-21 | `9cba619` | PASS, conditional on the student-tester report (item 22 not yet seen) | No blocking defect. Two suggestions (below) | lint, typecheck, test (217 files, 2,587 tests), build: all passed, run by the reviewer |
| 2 | 2026-12-21 | `788958a` | CHANGES_REQUESTED | 1 defect: a successful save to course still clears every error under the chat, including an upload failure (below). Phone layout fixes still need the tester re-check | lint, typecheck, test (218 files, 2,607 tests), build: all passed, run by the reviewer |

## Round 1 (December 21, 2026, `9cba619`)

**Verdict: PASS, conditional on the student-tester report.** The code and the checks meet every item a reviewer can check. Item 22 (and the browser half of items 1–8 and 15–18) needs the student-tester report, which the reviewer has not seen. The feature session goes on to step 5 only if that report has no open bugs. A tester bug sends this back to the updater.

**Safe.** No HUMAN REVIEW REQUIRED. `git diff --stat 824c0d8...HEAD -- app/api/orbit lib/chat lib/orbit lib/billing lib/auth config proxy.ts app/login app/signup supabase package.json package-lock.json` is empty. No paid call, migration or dependency. Auto-merge after required checks.

### Checks run by the reviewer

Run in `/home/user/Orbit-AI-8d` through `safe-env.sh` (LIVE_MODELS off, no paid calls):
- `npm run lint`: exit 0, no problems
- `npm run typecheck`: exit 0
- `npm test`: exit 0, 217 test files, 2,587 tests passed
- `npm run build`: exit 0, compiled, 43/43 static pages
- `git diff 824c0d8...HEAD -- '*.test.ts' '*.test.tsx'`: no removed lines. The existing tests are unedited, and the changes are a new file plus new cases
- Closing keywords in `git log 824c0d8..HEAD --format=%B`: 0 matches
- Raw colours in added TS/TSX (`#hex`, `rgb(`, `hsl(`, with `#146` excluded): none. No new `eslint-disable`

### Scope (`git diff --stat 824c0d8...HEAD`, 17 files)

Each file is the change, its tests, or a doc file the checklist allows: `app/api/conversations/[id]/route.ts` and its test, `app/api/import/route.ts` and `route.orbit.test.ts`, `app/chat/chat-app.tsx`, `components/{chat-row-menu,export-menu,import-history,search-chats,settings-dialog,orbit-chat}.tsx`, new `components/orbit-manage.ts` and `components/orbit-chat-manage.test.tsx`, `docs/ORBIT_MODE.md` (a dated note), the handoff section, the PR description and this file. No harnesses, screenshots, logs or configs. `settings-dialog.tsx` changes only the `onImported` type, which import into Orbit needs.

### Points checked

- **GET `/api/conversations/:id` owner filter** (`app/api/conversations/[id]/route.ts:16`): it adds `.eq("user_id", auth.user.id)` to the chat lookup, matching PATCH (`:97`) and DELETE (`:108`). The later `quiz_state` and message reads are gated by that lookup. The response shape is unchanged. The other callers (`app/chat/chat-app.tsx:503`, `:1043`, `:1088`) only load the student's own chats, and their tests pass unedited. New cases: another student's Orbit chat gives 404 for GET, PATCH (title, projectId, archived) and DELETE, with nothing changed. Signed out gives 401 for all three. A bad ID gives 404. 130 messages are all returned.
- **Import into Orbit** (`app/api/import/route.ts:18-20`, `:28`, `:51`): `provider: "orbit"` saves `provider: "openai"`, `orbit_mode: true`, `model_id: "openai-default"`. `user_id` comes from the session only, the upsert key (`user_id,import_key`) is unchanged, and messages are unchanged. Analytics are `feature`/`provider`/`count`. "Orbit" with a capital O and unknown sources get 400. `route.orbit.test.ts` covers listing under `provider=orbit` and not `openai`, de-duplication (also across apps), a body that names another user, no `rpc`, no `fetch`, and a signed-out 401 with nothing written.
- **Shortcuts:** `chatShortcut` (`components/search-chats.tsx:463-469`) is pure. The four chats' listener (`app/chat/chat-app.tsx:236-250`) reads an `orbitModeRef` that an effect keeps current, so it does nothing while Orbit is shown. Orbit's listener (`components/orbit-chat.tsx:328-335`) runs only while `visible` (`= orbitMode`, `app/chat/chat-app.tsx:1615`), and its dialog is `open={searchOpen&&visible}`. When a four-chat app is shown, `chatShortcut(e, true)` gives the same results as the old inline checks (Ctrl/Cmd+K without Shift, Ctrl/Cmd+Shift+O). Tested at `components/orbit-chat-manage.test.tsx:196-211`.
- **Shared components:** `ChatRowMenu` (`touch`, `disabled`, `moveLabel`) and `ExportMenu` (`touch`, `disabled`) props are optional. With the defaults, the class strings and labels are the same as on main, and focus-back runs only with `touch`. Static-render tests check this at `components/orbit-chat-manage.test.tsx:254-263`. `ImportHistory` defaults to `"openai"` as before and only adds Orbit to the list.
- **Export** (`components/orbit-manage.ts:117-152`): it loads every message through `GET /api/conversations/:id`. It never reads `imageUrl`, so signed URLs can't leak. An image becomes `[Image]` with no sources. An answer that isn't `complete` gets `_[Incomplete answer]_`. Markers are removed by the shared `cleanAnswer` (through `chatMarkdown`). Export is disabled while a turn runs (`components/orbit-chat.tsx:320`, `:414-415`). 401 and load failures each have their own text.
- **Save to course** (`components/orbit-manage.ts:96-105`, `components/orbit-chat.tsx:776-785`, `:1282-1286`): it sends one `PATCH /api/files/:id` per file. Ownership stays with the existing files-route tests. The saved state comes from a read-only `GET /api/files?projectId=`. Failed files are never offered. A partial failure keeps the saved IDs, and a 401 gives the sign-in text.
- **Rename, move, archive, delete** (`components/orbit-chat.tsx:824-873`, `orbit-manage.ts:39-58`): the requests go only to `/api/conversations/:id`. An offline request or a 401 each gets its own text. Rename falls back to the old name on failure unless the chat was renamed again meanwhile. Moving the open chat updates the course line, the section and the filter straight away. Delete confirms with the chat's name, does nothing if cancelled, and clears that chat's quiz and study storage as before. Every action is disabled while a turn runs or a chat opens.
- **Targets:** the row-menu button and items, Search chats, Export and its options, Save file, and the header Archive and Delete are 44px (`h-11`/`min-h-11`).
- **Updater decisions 1–6** (handoff, PR 8d section): all are small, reversible and within scope. Decision 4 (the header Delete confirm names the chat) changes wording that only Orbit shows. The reviewer accepts all six.

### Safeguards

Secrets: none in client code, and the export never reads signed URLs. Logs: no new logging, and import analytics carry no content. Ownership: GET now matches PATCH/DELETE, and import uses the session user. Reserve/reconcile: not applicable (no billable call; tested). No dropped history: export uses the full server history and marks incomplete answers. Citations: the shared `cleanAnswer` is used. Payments: untouched. Config: `CHAT_TITLE_MAX_CHARS` is reused. Tokens: no raw colours. Eligibility: every route keeps `requireAppUser`.

### Suggestions (not blocking)

1. `components/orbit-chat.tsx:1194-1195`: Search chats lists every Orbit chat, including chats in an archived course, but the course tree hides those (`:1223`, `archivedCourseIds`). Filter the search list the same way, so search never finds a chat the sidebar hides.
2. `components/course-chat-tree.tsx:19` (shared, unchanged here): the course-tree rename box has no Escape-to-cancel and uses `text-xs`, so iOS zooms in on focus. The Orbit "Chats" rename box (`components/orbit-chat.tsx:396-398`) does both correctly. Worth a small follow-up so both behave the same.

### Not verifiable here

Items 1–8 and 15–19 in a browser: phone and desktop, light and dark, keyboard and focus, the drawer, demo sends after a move or an import, and opening exported files. They depend on the student-tester report (item 22).

## Round 2 (December 21, 2026, `788958a`)

**Verdict: CHANGES_REQUESTED.** One small defect in the new error handling. Everything else in fix round 1 is correct. The two phone layout fixes can't be confirmed without a browser, so the student-tester re-check (round 2) still decides bugs 1 and 2.

**Safe.** No HUMAN REVIEW REQUIRED. `git diff --stat 15b037c...HEAD -- app/api/orbit lib config proxy.ts app/login app/signup supabase package.json package-lock.json` is empty. No paid call, migration or dependency.

Reviewed: `git diff 410c640..HEAD`. That is tester round 1 (`27ce0ec`), the merge of `origin/main` `15b037c` (`f20c916`) and fix round 1 (`788958a`).

### Problems

1. `components/orbit-chat.tsx:1049`: a successful save to course runs `setError("")`, which clears any error under the chat. That includes an upload failure from `attach` (`:895-896`), which is the only sign a file didn't upload because the file is never added. The fix round's own rule (`:824-825`) says only management text is cleared, never a send or upload error. To fix it, use `clearManageError()` there in place of `setError("");setManageError("")`. Then a save after a failed upload keeps "couldn't upload" on screen and still clears an earlier save or export failure. This predates fix round 1 (it was at `:1042` in round 1, and the reviewer missed it), but it goes against the rule this round added.

### Suggestions (not blocking)

- `components/orbit-chat.tsx:827-828`: `clearManageError` reads `manageError` from the render that started the action. That's fine for the current flows, which are one click and then one await. A ref, like `dictationError` at `:1083-1084`, would remove any doubt.

### Points checked

- **Merge `f20c916`:** no conflict hunks (`git show --cc` is empty). `git diff 27ce0ec f20c916 --stat` lists only main's 7 files, and `git diff 15b037c HEAD` on those 7 files is empty. Nothing from 8d or from main was dropped.
- **Shared `components/course-chat-tree.tsx:18-31`:** Escape puts back the old name before blurring, so `onBlur` commits the unchanged title. In the four chats, `renameChat` (`app/chat/chat-app.tsx:651-656`) returns early when `t === old` or the title is empty, so no PATCH is sent. In Orbit, `manage.renameTitle` returns nothing for an unchanged title. Focus goes back to the row's chat button only when focus fell to `<body>`, so Orbit's own `focusRow` still wins. Enter works as before. `text-[16px]` matches the Orbit "Chats" box. The four chats' tests are unedited: `git diff 15b037c...HEAD -- '*.test.ts' '*.test.tsx'` has 0 removed lines. The tester's new `components/course-chat-tree-rename.test.tsx` passes now.
- **Phone header (`components/orbit-chat.tsx:1257-1272`):** on phones Archive is a 44×44 icon with `aria-label` and `title` "Archive chat". From `sm` up it is the old text button. The phone gap is 2px and the padding 12px. The phone `ExportMenu` uses `align="left"`, and desktop is unchanged. The updater's estimate on paper fits 375px. A browser hasn't confirmed it (tester round 2).
- **Search chats (`:1202`):** it uses the same `archivedCourseIds` filter as the course tree (`:1230`). `onOpen` still looks the chat up in the full list. That's harmless, because only listed IDs can be chosen.
- **Management errors (`:824-828`):** archive and delete from the header, and export, now go through `showManageError` and `clearManageError`, which clears only when the current text is still the management text. Row-menu failures still go to the sidebar status. Save success is the exception (problem 1).
- **Save offline (`components/orbit-manage.ts:105-107`):** the connection words show only when every failed file got no answer. A 401 still comes first.
- **Test edit (`components/orbit-chat-manage.test.tsx:125-128`):** this is the PR's own new file. One assertion changes to the new offline text, and a mixed offline and 409 case is added. No test file from main was edited.
- **Closing keywords:** 0 in `git log 410c640..HEAD`.
- **Scope:** fix round 1 touches only `components/{course-chat-tree,orbit-chat}.tsx`, `components/orbit-manage.ts`, the PR's own test, the handoff and the PR description. Tester round 1 adds its report and one test. There are no harnesses, screenshots or logs.

### Checks run by the reviewer

All were run in `/home/user/Orbit-AI-8d` through `safe-env.sh` (`LIVE_MODELS` off, no paid calls). The tester's dev server on 3048 was left running.
- `npm run lint`: exit 0
- `npm run typecheck`: exit 0
- `npm test`: exit 0, 218 test files, 2,607 tests passed
- `npm run build`: exit 0, compiled, 43/43 static pages

### Not verifiable here

Tester bugs 1 and 2 (the phone Export menu position, and no sideways scroll at 375px in light and dark) need tester round 2 in a browser.

## Round 3 (December 22, 2026, `e082b20`)

**Verdict: PASS.** Reviewer round 2's one problem is fixed, with a test. Tester round 2's one minor bug (320px sideways scroll) has a narrow-only layout fix that uses tokens only. The updater measured it in headless Chrome, and the tester re-check running in parallel confirms it in the browser. If that re-check reports an open bug, the loop goes back to the updater.

**Safe.** No HUMAN REVIEW REQUIRED. `git diff --stat origin/main...HEAD -- app/api/orbit lib config proxy.ts app/login app/signup supabase package.json package-lock.json` is empty. No paid call, migration or dependency.

Reviewed: `git diff 3a5388d..HEAD`, which is tester round 2 (`0d65caa`) and fix round 2 (`e082b20`).

### Points checked

- **Save to course (`components/orbit-chat.tsx:1049`):** success now calls `clearManageError()`, and there is no blanket `setError("")`. `clearManageError` (`:828`) uses the pure `manage.errorAfterManageSuccess(current, old)` (`components/orbit-manage.ts:104`). It clears only when a management text was shown (`old !== null`) and is still the text on screen. `manageError` now starts as `null`, so an empty error can't count as a match. An upload or send error shown since stays. Tested at `components/orbit-chat-manage.test.tsx:133-148`. That test includes a source check that the save path has no `setError("")`. It is brittle to reformatting, but acceptable as a guard in the PR's own test file.
- **Dropped ref suggestion:** accepted. `react-hooks/refs` rejects reading a ref in functions that are passed to JSX during render. The state version is correct for one click and then one await, as round 2 noted.
- **Below-360px header (`:1261-1276`):** `max-[360px]` (width < 360) and `min-[360px]` (width ≥ 360) don't overlap, so exactly one of the three `ExportMenu` copies shows at any width (<360 `align="right"`, 360–639 `align="left"`, ≥640 desktop). The app icons' wrapper is `contents` except when a chat is open below 360px. There it takes a full-width second line, right-aligned. `canExport` needs `active`, so a new chat keeps one row. The header is `min-h-14`, so it can grow. Only layout utilities are used: no colours, no arbitrary values beyond the breakpoints. Export, Archive and Delete keep `h-11 w-11`. From 360px up, the classes are as before.
- **Tests from main:** none edited. `git diff origin/main...HEAD --numstat` on test files shows 0 deleted lines. This round adds 18 lines to the PR's own `components/orbit-chat-manage.test.tsx`.
- **Closing keywords:** 0 in `git log 3a5388d..HEAD`.
- **Scope:** this round touches `components/orbit-chat.tsx`, `components/orbit-manage.ts`, the PR's own test, the handoff, the PR description and the tester report. There are no harnesses, screenshots or logs. The updater's harness stayed in the scratchpad.

### Checklist status

Items 1–21 are met, with evidence in rounds 1–2 and tester rounds 1–2. Item 22 (student-tester report): round 2 is done, and its one bug is fixed in `e082b20` and measured by the updater at 320, 352, 359, 360, 375 and 1280 wide. The tester's browser re-check of that fix runs in parallel with this review.

### Suggestions (not blocking)

- `components/orbit-chat-manage.test.tsx:143-147`: the source-text assertions will break on harmless reformatting. A DOM test setup would be the better long-term guard. Don't add one in this PR.

### Checks run by the reviewer

All were run in `/home/user/Orbit-AI-8d` through `safe-env.sh` (`LIVE_MODELS` off, no paid calls). No server was started, and the tester's server on 3048 was left alone.
- `npm run lint`: exit 0
- `npm run typecheck`: exit 0
- `npm test`: exit 0, 218 test files, 2,608 tests passed
- `npm run build`: exit 0, 43/43 static pages

### Not verifiable here

The 320px layout in a real browser, real phones and iOS Safari, and screen readers.
