# Review — feature/145-student-audit-5c

Issue #145 (student feature audit), PR 5c: memory, voice, images, export, import and folders.
Branch `feature/145-student-audit-5c` from `origin/main` `b14eb5a`. Sibling PRs: 5b (chat and web search, built in parallel) and 5d (CHAT-7 and CHAT-9, `needs-human`).

## Goal

A student using memory, Create image, voice conversation, Export, Import and folders never gets stuck on a spinner, a raw library or network error, a silent double save, a lost edit or a voice screen they can't leave by keyboard, and another student's ids always get a plain 404. Priority: **P1** (TOOLS-2 and TOOLS-6 are P1; the rest are P2 fixes in the same area).

## Re-check at `b14eb5a` (main moved after the audit: #150, #157, #145 PRs 2–4)

| Bug | State at `b14eb5a` | Evidence |
|---|---|---|
| TOOLS-2 | **Still present** | `app/chat/chat-app.tsx:1189-1217` `sendImage` has `try/finally` with no `catch`; a rejected `fetch` leaves the reply at `status: "streaming"` ("Creating image…"). The error box's "Try again" (`:1824`) is shown for `kind === "text"` only, so a failed image has no retry. The prompt is cleared at `:840`. |
| TOOLS-3 | **Still present** | `components/settings-dialog.tsx:171-183` `addMemory` has no in-flight guard; Add (`:463`) is only disabled on empty text. |
| TOOLS-5 | **Still present** (provider chats) | `app/chat/chat-app.tsx:1624-1628` wraps the whole-chat `ExportMenu` in `hidden sm:block`. Orbit (`components/orbit-chat.tsx`), now the default screen, has no Export at all: that is a missing tool for #146 PR 8, not this PR. |
| TOOLS-6 | **Still present** | `app/api/memories/[id]/route.ts:9-11` deletes by `id` only and always answers `{ok:true}`. `it.fails` at `app/api/memories/[id]/route.tools-audit.test.ts:49`. |
| TOOLS-7 | **Still present** | `lib/import/history.ts:121-126`: `JSZip.loadAsync` and `entry.async` errors are not caught. `it.fails` at `lib/import/history.tools-audit.test.ts:24`. |
| TOOLS-8 | **Already fixed by PR 2 (#156, `7b8b689`)** | `components/folder-browser.tsx:13-14` turns a rejected fetch into "Couldn't reach Orbit. Check your connection and try again."; `app/chat/chat-app.tsx:651` and `:675` give "Check your connection" for save and delete. No code change expected; prove it only (item 8). |
| TOOLS-9 | **Still present** | `components/settings-dialog.tsx:447` saves `{...saved, memory_enabled}`, then `save()` (`:166`) runs `setProfile(out.profile)`, replacing unsaved Profile edits. |
| TOOLS-10 | **Still present** | `app/api/images/route.ts:37-42` inserts with the raw `projectId`, so RLS rejects another student's folder and the route answers 500 `save_failed`. `app/api/conversations/[id]/route.ts:78-94` relies on RLS and answers 400 `save_failed`. |
| TOOLS-10 (chat) | **Still present** | `app/api/chat/route.ts:108` inserts a new conversation with the raw `projectId`; RLS rejects another student's folder and `dbError` at `:111` answers 500 `save_failed`. Added to 5c by the feature session on 2026-12-21. |
| TOOLS-11 | **Still present** | `components/voice-mode.tsx:205-214`: when `Listener.open()` fails, the listener has no stream; later Resume or a tap calls `listen()`, `lib/voice/listener.ts:72-73` resolves `null`, and the screen goes back to "Paused". Nothing calls `open()` again. |
| TOOLS-12 | **Still present** | `components/voice-mode.tsx:270` is `role="dialog" aria-modal="true"` but has no Escape handler, no initial focus and no focus return; focus stays on the Voice button behind it (`app/chat/chat-app.tsx:1399`). |
| TOOLS-13 | **Still present** | `components/project-dialog.tsx:71,76` hard-code `id="project-name"` and `id="project-instructions"`; `FolderBrowser` (`components/folder-browser.tsx:100`) and `ChatApp` (`app/chat/chat-app.tsx:1897`) can both have one mounted. |

### Screens #146 will replace

- **Settings (TOOLS-3, TOOLS-9) and the folder dialog (TOOLS-13):** #146 PR 4b redoes settings and dialogs. Still worth fixing: students use these screens every day, the bugs lose data or labels, and each fix is a few lines of handler or id logic. Keep markup and styling unchanged so PR 4b can rebase easily.
- **Provider chat Export on phone (TOOLS-5):** #146 PR 10 removes the four chats. Still worth it only as a tiny change (the wrapper's classes and fitting the header). Orbit's missing Export goes on #146 (PR 8 "Memory, export, import… Check").
- **Create image (TOOLS-2) and voice (TOOLS-11, TOOLS-12):** #146 PR 9 moves these into Orbit and is expected to reuse `/api/images` and `components/voice-mode.tsx`, so these fixes carry over. Worth fixing.

## In scope

TOOLS-2, 3, 5, 6, 7, 9, 10 (including `POST /api/chat` with another student's folder), 11, 12 and 13; TOOLS-8 proven (no change unless a remaining raw "Failed to fetch" is found in a folder path); the review, tester report, handoff section and PR description files.

## Out of scope

- TOOLS-4 (Jake decides on editing memories) and FILES-5 (Noah decides).
- Chat and web search bugs (5b). The `POST /api/chat` "A's folder gives 500" row is **in** 5c (feature-session decision, 2026-12-21; item 15a).
- Login and sign-up (5d).
- Image or voice providers, models, prices, limits, `config/voice.ts`, `config/models.ts`, `lib/billing`, `config/economics.ts`, `/api/transcribe` and the TTS routes.
- Any new paid call or automatic retry. No new dependencies, refactors, settings or restyling.
- Whole-chat Export in Orbit (#146).

## Done checklist

Proof key: **V** = vitest in node (route tests with `test/fake-supabase.ts`, pure helpers, or `renderToStaticMarkup`; no DOM library). **H** = student-tester's harness outside the repo (Vite + Playwright mounting the real components with real Tailwind and mocked `/api`, at 375×812 and 1280×800). **S** = awaiting staging (needs a real server, database or device).

### TOOLS-2 — failed image request (P1)

1. When `fetch("/api/images")` rejects (offline, connection dropped), the image reply leaves "Creating image…" and shows a plain error, for example "Couldn't reach Orbit, so the image may not have been made. Check your connection and try again." It must not say nothing was charged. Proof: H (offline route at both sizes, after ≤ 1 s, no "Creating image…" left in the DOM).
2. A non-OK answer (500 `save_failed`, 502 provider error, 402 `budget`, 429, HTML or empty body) shows the matching `errorText`, never a stuck spinner. 401 still goes through `handleAuth`. Proof: H (mock each status once).
3. The student can try again with the same prompt by one click (Try again on the failed image that resends the same prompt in image mode, or the prompt put back in the message box with image mode on). Exactly one `POST /api/images` per click, none without a click, and a double click sends one. The retry uses the conversation id the first answer returned, if any, so no second chat is created. Proof: H (count requests).
4. No server or billing change for this item: `app/api/images/route.ts` reserve → generate → settle is untouched, and no automatic retry exists anywhere. Proof: diff review.
5. The run ends (`endRun`) and the composer is usable again after every failure path. Proof: H.

### TOOLS-3 — double Add

6. Two quick clicks or Enter twice on Add send one `POST /api/memories` and add one row. The guard is a ref (or equivalent synchronous lock), not only state, so two clicks in the same frame can't both pass. Add shows it is busy and is re-enabled after success or failure; on failure the typed text stays. Proof: H (dblclick, count requests and rows); V if the guard is a pure helper.

### TOOLS-5 — whole-chat Export on phone

7. At 375×812 a chat with at least one answer shows the whole-chat Export in the header; the header has no sideways scroll, the menu (Markdown, Word, text) opens fully on screen, and the app switcher and menu button still fit and work. Desktop is unchanged. A long folder name truncates instead of pushing Export off. Proof: H at both sizes, with and without a folder chip, plus one download.

### TOOLS-8 — folder errors (expected already fixed)

8. Offline rename, create and delete in the sidebar folder browser and in the chat's folder dialog show "Couldn't reach Orbit…" / "…Check your connection and try again.", never "Failed to fetch"; Retry or Save again works once online. Proof: H. If any folder path still shows raw text, fix it here.

### TOOLS-6 — another student's memory

9. `DELETE /api/memories/:id` filters by `id` and `auth.user.id` and returns the deleted row; another student's id, or an id that no longer exists, gets 404 `not_found` and deletes nothing; the student's own id gets 200 and is deleted; a non-UUID gets 404; signed out gets 401 with no data. The `it.fails` at `app/api/memories/[id]/route.tools-audit.test.ts:49` becomes `it`. Proof: V.
10. Settings > Memory: when Delete gets 404 (already deleted, say in another tab), the row stays removed, without a false error. Other failures still restore the row with "Couldn't delete that memory." Proof: H.

### TOOLS-7 — damaged .zip

11. A fake or damaged `.zip` (bad header; and a valid zip whose `conversations.json` entry can't be read) gives a plain sentence such as "Couldn't read that .zip. Choose the export file from ChatGPT or Claude again." with no library text or link. A valid zip without `conversations.json` still says "No conversations.json in that .zip…", and a valid zip with a real export still parses. The `it.fails` at `lib/import/history.tools-audit.test.ts:24` becomes `it`. Proof: V (zips built in the test with the existing `jszip`), H for the message on screen at both sizes.

### TOOLS-9 — memory toggle keeps Profile edits

12. Change Program (or any Profile field) without saving, switch to Memory, toggle Use memory, return to Profile: the unsaved edit is still there, `memory_enabled` shows the new value, and the toggle's PUT sends the saved profile with only `memory_enabled` changed (it must not save the unsaved edit). If the toggle fails, the checkbox goes back and the edit is still kept. Proof: H (inspect the PUT body); V if the merge is a pure helper.

### TOOLS-10 — another student's folder id

13. `POST /api/images` with `projectId` of another student's folder, or of a missing project, answers 404 `not_found`, before any conversation insert, message insert or `reserve`; nothing is written and no provider adapter is called. The student's own folder or course still works, and no `projectId` still works. Signed out gets 401. Proof: V (route test; assert no rows written and the adapter mock not called).
14. `PATCH /api/conversations/:id` with `projectId` of another student's folder or course answers 404 and changes nothing; the student's own folder, own course and own section folder still work; `projectId: null` still removes the folder; another student's conversation id still gets 404; signed out gets 401. Proof: V (extend `app/api/conversations/[id]/route.test.ts`). Real RLS with two accounts: S.
15a. `POST /api/chat` with no `conversationId` and `projectId` of another student's folder, or of a missing project, answers 404 `not_found`. The check and the 404 come before the conversation insert (`route.ts:106-111`), before the message insert and before any `reserve` (web search `:280` or model `:459`/`:465`). Nothing is written, no search and no provider adapter is called. The student's own folder or course still works, and no `projectId` or `null` still works. An existing `conversationId` path is unchanged. Signed out gets 401. Proof: V (extend `app/api/chat/route.test.ts`: assert no rows written and `reserve` and adapter mocks not called).
15b. No line of the reserve, settle, retry or budget code in `app/api/chat/route.ts` changes; the diff in that file is confined to the new-conversation block. Proof: `git diff main...HEAD -- app/api/chat/route.ts`. If any such line changes: HUMAN REVIEW REQUIRED.
15c. PR 5b also edits `app/api/chat/route.ts` (one field on an existing event, for PLUGINS-8). Whichever PR merges second merges `main` first and re-runs the four checks; the merge must not change reserve or settle lines either. Proof: round log after the merge.
15. The ownership lookup filters on `user_id = auth.user.id` server-side (not only RLS) and uses the existing `isUuid`/`json` helpers; no new helper duplicates one in `lib/api.ts`. Proof: diff review.

### TOOLS-11 — voice recovers after the microphone is allowed

16. Open Voice conversation with `getUserMedia` rejected: it shows "Microphone access was blocked…" and Paused. Allow it (the mock now resolves) and tap Resume or the circle: it calls `open()` again and reaches "Listening". If still blocked, the blocked message shows again and the screen never sticks on "Starting". Only one microphone stream is open, and closing the screen stops its tracks. Proof: H (Playwright stubs `getUserMedia` reject-then-resolve, or a fake device), at 375 and 1280. Real iOS Safari and Android Chrome permission prompts: S.
17. No transcription request is sent unless the student spoke (no extra `/api/transcribe` call from the recovery). Proof: H (count requests).

### TOOLS-12 — voice screen keyboard and focus

18. Opening the voice screen moves focus inside it (to the circle or the first control); Tab and Shift+Tab stay inside while it is open. Proof: H (`document.activeElement` after open and after Tab cycles).
19. Escape ends the conversation exactly like End (stops an unfinished answer through `onStop`, closes the screen) and does not also close another dialog or the sidebar. Proof: H.
20. On close (End, Escape), focus returns to the Voice conversation button, or to the message box if that button is disabled. Proof: H.

### TOOLS-13 — unique folder dialog ids

21. Each `ProjectDialog` uses `useId()` (or equivalent) for Name and Instructions; two dialogs rendered together have distinct ids and every `<label htmlFor>` points at its own field. Proof: V (`renderToStaticMarkup` of two dialogs in one tree), H (open the chat's folder settings while `FolderBrowser` is mounted; `getByLabel('Name')` resolves inside the open dialog).

### Across all items

22. Phone 375×812 and desktop 1280×800: no sideways scroll, no clipped text, focus visible on every new or changed control, new messages are announced (`role="alert"` or `role="status"`), and text a student sees is short and plain. Proof: H.
23. Signed-out use: `DELETE /api/memories/:id`, `POST /api/memories`, `POST /api/images`, `PATCH /api/conversations/:id`, `POST /api/chat` answer 401 with no data. Proof: V (route tests with the signed-out mock). On a real server: S.
24. Another student's data: items 9, 13, 14 and 15a (V). Two real accounts against real RLS: S.
25. Checks: `npm run lint`, `npm run typecheck`, `npm test` (both `it.fails` for TOOLS-6 and TOOLS-7 flipped, nothing newly skipped or failing) and `npm run build` pass, run with provider, Supabase and `ORBIT_ADAPTIVE_ENABLED` variables unset and `LIVE_MODELS=off`. Baseline at `b14eb5a`: 173 files, 1743 passed, 3 expected failures. Proof: command output in the round log.
26. Scope: the diff contains only the fixes above, their `*.test.ts(x)` files, this review, the tester report (`-tester.md`), the PR description (`-pr.md`) and the #145 handoff section. No harness, screenshots, logs, new dependencies or unrelated edits. Proof: `git diff --stat main...HEAD`.

## Safeguards that apply

- **Server-side secrets:** no change to provider keys or client bundles. Check that no key or provider URL moves into `components/voice-mode.tsx` or `chat-app.tsx`.
- **No student content in logs:** no `console.*` of prompts, memory text, transcripts, import contents or Profile fields in new code.
- **Ownership and RLS:** TOOLS-6 and TOOLS-10 (images, conversations PATCH and chat) add server-side `user_id` filters; RLS stays as the backstop. Other students' ids get 404.
- **Reserve → call → reconcile:** `/api/images` and `/api/chat` keep their reserve → call → settle order, retries and budget handling unchanged; the folder check runs before any write or reservation. TOOLS-2 adds no automatic retry; a retry is a new student click through the same route.
- **No silent substitution:** the image model and provider stay as chosen; error text doesn't claim success or a free failure.
- **Truthful states:** a failed image is shown as failed, never left as in progress.
- **Payments disabled:** untouched.
- **Config in `config/`:** no new limits, models or prices; any new timeout or limit goes in `config/`.
- **Design tokens:** existing classes from `app/globals.css` and `components/brand.tsx`; ≥ 4.5:1 text contrast.

## Human review needed

- `app/api/images/route.ts` contains reserve/settle code. If the diff only adds the folder check above the conversation insert (before `reserve(`), it is not a billing change. **HUMAN REVIEW REQUIRED** if any line at or after the `reserve(` call, or in `lib/billing`, changes.
- `app/api/chat/route.ts` contains reserve, settle, retry and budget code. The folder check in the new-conversation block (before line 111's insert result) is not a billing change. **HUMAN REVIEW REQUIRED** if any reserve, settle, retry or budget line in that file changes, including through the merge with PR 5b.
- Auth or sign-up: none expected. **HUMAN REVIEW REQUIRED** if anything in `lib/auth`, `proxy.ts`, `app/login` or `app/signup` changes.
- Migrations: none expected. **HUMAN REVIEW REQUIRED** if `supabase/migrations` changes.
- Live paid model tests: none allowed or needed (demo replies only). **HUMAN REVIEW REQUIRED** if any are run.

## Rounds

<!-- Append one entry per review round: date, commit SHA, verdict, problems, checks run. -->

### Round 0 — 2026-12-21, `b14eb5a`

Checklist written; no code yet. Baseline `npm test` (vitest, variables unset, `LIVE_MODELS=off`): 173 files, 1743 passed, 3 expected failures, 0 failed. Lint, typecheck and build not run in round 0.

### Round 0 addendum — 2026-12-21, `b14eb5a`

Feature session moved the `POST /api/chat` "another student's folder gives 500" bug into 5c with TOOLS-10. Added items 15a–15c and the chat route lines in signed-out, other-student, safeguards and human-review sections. No checks re-run.
