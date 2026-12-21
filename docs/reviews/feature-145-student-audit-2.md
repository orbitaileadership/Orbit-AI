# Review — feature #145 PR 2: files and PDF bugs

- Branch: `feature/145-student-audit-2`, from `origin/main` `8ae4ec3`.
- Issue: #145 (student feature audit and fixes), PR 2. The PR description must say `Part of #145`.
- Sources: `docs/STUDENT_FEATURE_AUDIT.md` (FILES-* bugs and the "Files and PDFs" table), `docs/handoffs/2026-12-19-student-audit.md`, the comments on #145.
- Reviewer: reviewer subagent. Round 0 written 2026-12-21, before any code.

## Goal

When a student uploads, removes or previews a file, every failure tells them in plain words what happened and what to do, and nothing is dropped without a message (P1; FILES-6, 7, 8, 11 and 12 are P2 and ship in the same PR).

## In scope

| Bug | Sev | Where (audit) | Short description |
|---|---|---|---|
| FILES-3 | P1 | `app/chat/chat-app.tsx:671`, `app/api/chat/route.ts:58,91` | Files after the 10th are dropped with no message |
| FILES-4 | P1 | `app/chat/chat-app.tsx:740` (and the same action in `components/folder-browser.tsx:107`) | Removing a folder file fails silently offline; the server's "used by a course" message (`app/api/files/[id]/route.ts:32,52`) is dropped |
| FILES-9 | P1 | `components/file-chip.tsx` (pending chip) | On a 375 px phone the refusal reason is cut off; the rest is only in a hover `title` |
| FILES-10 | P1 | `components/document-preview.tsx:25,62` | Offline preview shows raw "Failed to fetch"; Download does nothing visible |
| FILES-6 | P2 | `app/api/files/route.ts:127` | A broken PDF is told "Try saving it as PDF" |
| FILES-7 | P2 | `app/api/files/route.ts:74` | An empty file says "The upload has no valid size." and its stored object is left behind |
| FILES-8 | P2 | `lib/files/upload-client.ts:98` | "Upload finished, but registration failed" wording; the old red chip stays after a successful retry |
| FILES-11 | P2 | `lib/files/upload-client.ts:114-115` | The port of a local Supabase URL is dropped for uploads over 6 MB |
| FILES-12 | P2 | `app/chat/chat-app.tsx:1870` notice vs `components/project-dialog.tsx` (`<dialog>` `showModal`, top layer) | Folder upload errors show behind the dialog's backdrop on phone |

Also in scope: flip the three `it.fails` tests for FILES-6, FILES-7 (`app/api/files/route.files-audit.test.ts`) and FILES-11 (`lib/files/upload-client.files-audit.test.ts`) to `it`, and mark these nine bugs fixed in `docs/STUDENT_FEATURE_AUDIT.md` (bug entries, the "Files and PDFs" table and the "Tests added" table).

## Out of scope

- FILES-5 (removed attachments stay stored; folder x deletes without asking). It waits for Noah's severity decision. It stays open in the audit doc and the handoff. Folder x keeps deleting without a confirm in this PR.
- FILES-1 / CHAT-1 (already fixed in PR 5a). FILES-2 = CHAT-2 (PR 5).
- Plugins (PR 3, #153), courses (PR 4), #146's redesign.
- Any change to a limit: 10 attachments per message, 20 files per folder upload, 20 MB documents, 5 MB images, 400 pages, 6 MB resumable threshold. Their values stay as they are. A limit that is shared between client and server must come from `config/` (for example `config/files.ts`), not a new hard-coded number.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, the chat model call path. If a fix needs any of them, the updater stops and reports.
- New dependencies, a DOM test library, new components when an existing one fits, unrelated refactors.

## Environment limits (apply to every item below)

This container has production Supabase credentials and live provider keys in its environment. Every command runs with `env -u XAI_API_KEY -u GEMINI_API_KEY -u OPENAI_API_KEY -u CLAUDE_API_KEY -u TAVILY_API_KEY -u SUPABASE_SECRET_KEY -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -u ORBIT_ADAPTIVE_ENABLED LIVE_MODELS=off`. No dev server is started against these credentials and nothing writes to that database. There is no `.env.local` and no local Supabase.

So proof comes from three places:
- **Unit / route test** (vitest, node env, `test/fake-supabase.ts`). No DOM test library. Client logic should be pulled into small pure helpers (or tested with `renderToStaticMarkup`, as `components/course-hub.test.tsx` does) so it can be tested.
- **Harness** = the student-tester's Playwright harness kept outside the repo, with the real components, real Tailwind from `app/globals.css`, mocked `/api` routes and `context.setOffline` / route aborts, at 375×812 and 1280×800, headed Chrome at `/usr/bin/google-chrome`. Its report lists each check below by number.
- **Awaiting staging** = needs a real signed-in server, real Storage or a second real account. Not provable here; the PR and handoff must say so.

## Done checklist

Each item says how it is proven. "Phone" is 375×812, "desktop" is 1280×800.

### FILES-3: more than 10 files

1. Picking 12 files at once in a chat with no pending files adds 10 chips and shows a short visible message that says at most 10 files can be attached per message (wording example: "You can attach up to 10 files to a message. 2 weren't added."). Proof: unit test of the helper that splits accepted and refused files, and harness on phone and desktop (message visible on screen, not only in a `title`).
2. With 8 chips already pending, adding 4 more adds 2 and shows the same message. A failed (red) chip that the student removes frees its slot. Proof: unit test (counts already-pending files) and harness on desktop.
3. The same applies to files picked through GitHub, Google Drive and OneDrive, because they all go through `attachFiles`. Proof: code inspection that no path bypasses the guard; harness for at least the GitHub dialog path with a mocked picker if cheap, otherwise inspection is enough.
4. The sent message never shows more files than the server used: the client sends at most 10 ids. A request with 11 or more `attachmentIds` to `POST /api/chat` is either refused with 400 and a short message the client shows, or (if the updater keeps the server slice as a backstop) the client cannot produce it. Either way the bubble and the saved message list the same files after reload. Proof: route test if the server changes; otherwise unit test of the client guard plus harness. The value 10 is not changed and comes from one place (a `config/` constant if it is now shared).

### FILES-4: removing a folder file

5. Offline, pressing x on a folder file in "Manage files" shows a plain message inside the dialog (for example "Couldn't remove the file. Check your connection and try again."), the file stays in the list, and nothing reads "Failed to fetch". This holds for both entry points: the chat's folder dialog (`app/chat/chat-app.tsx` `deleteCourseFile`) and the sidebar folder browser (`components/folder-browser.tsx`, whose `request()` currently surfaces the raw `TypeError` text). Proof: harness on phone and desktop with the network offline for each entry point; unit test of any shared error-message helper.
6. When `DELETE /api/files/:id` returns 409 `course_source`, the server's `message` is shown in the dialog and the file stays. Proof: harness with a mocked 409 on desktop; the existing route test (or a new one) confirms the 409 body has `message`.
7. A successful removal still removes the chip and still refreshes the folder's file list. Proof: harness on desktop.

### FILES-9: refusal reason on a pending chip (phone)

8. At 375 px, the whole refusal reason for an `.exe`, an old `.doc`, a broken PDF, a 401-page PDF and a 25 MB PDF is readable on screen without hover (wraps, or a tap reveals it in place). No text is clipped (`scrollWidth <= clientWidth` on the reason element, or no `truncate` on the failed reason). Proof: harness at 375×812 with measured text widths and a screenshot kept outside the repo.
9. The chip row still fits: no horizontal scroll on the page at 375 px, the composer still works, and ready or uploading chips look as before on desktop. The x target is not made smaller than today (24×24; larger is welcome). Proof: harness on phone and desktop.
10. Screen readers still get the reason: the `role="status"` text includes the full reason, and the remove button keeps `aria-label="Remove <name>"`. `FileChip` is also used by course resources and project files; those still render. Proof: `renderToStaticMarkup` test of `FileChip` in the failed state (full reason present in visible markup, not only in `title`), plus harness.

### FILES-10: preview offline

11. Opening a preview while offline shows a plain message (for example "Couldn't open this file. Check your connection.") with a "Try again" button, never "Failed to fetch". Try again, once back online, loads the preview. Proof: harness on phone and desktop with `setOffline`; unit test of the error-to-message mapping if it is a helper.
12. With a preview open, going offline and pressing Download shows a visible message in the dialog instead of nothing; Download never throws an unhandled rejection. Download still works online. Proof: harness on desktop and phone (console has no unhandled rejection).
13. Focus and keyboard still work: Escape closes, focus returns to the opener, Tab stays inside the dialog and reaches Try again. Proof: harness on desktop.
14. The 404 message ("This file is no longer available.") is unchanged. Proof: existing tests and harness with a mocked 404.

### FILES-6: broken PDF wording

15. A PDF that fails to extract (not password, not too many pages) gets advice that fits a PDF, and never "Try saving it as PDF". Proof: the FILES-6 test flipped from `it.fails` to `it`, with the early return removed so it asserts `status === "failed"` first and cannot pass vacuously.
16. A non-PDF document (for example a broken DOCX) that fails to extract still gets sensible advice (saving as PDF is still fine advice there), and the password and too-many-pages messages are unchanged. Proof: a new route test case in `app/api/files/route.files-audit.test.ts` or `route.test.ts`.

### FILES-7: empty file

17. Registering a zero-byte upload returns a 400 whose `message` says the file is empty (for example "This file is empty."). Proof: the FILES-7 test flipped to `it`.
18. The stored object for that empty upload is removed (the `reject` path, `storage.remove`), and no `files` row is inserted. Proof: the same test, or a new case, asserting `state.fake.storage[path]` is gone and `db.files` is empty.
19. Optional, not required: the browser refuses a zero-byte file before uploading it (`checkFile`), with the same wording. If added, proof is a unit test in `lib/files/upload-client.test.ts`.

### FILES-8: registration failure wording and stale chip

20. When the save step after an upload fails (network lost on `POST /api/files`), the chip says it in plain words with what to do (no "registration"). Proof: unit test of `uploadFile` with a stubbed `fetch` that rejects, asserting the new text and that "registration" is gone.
21. After that failure, selecting the same file again and succeeding leaves one chip for that file, in the ready state; the old red chip is gone. A different file with the same name that fails is not hidden. Proof: unit test of the pending-list helper if extracted, and harness on phone and desktop.

### FILES-11: local Supabase port

22. For uploads over 6 MB, a local URL such as `http://127.0.0.1:54321` keeps its port (`http://127.0.0.1:54321/storage/v1/upload/resumable`), and the hosted `https://<ref>.supabase.co` still maps to `https://<ref>.storage.supabase.co/storage/v1/upload/resumable` with no port. Proof: the FILES-11 test flipped to `it`, and the existing hosted-host test still passing.
23. A real resumable upload to Storage. **Awaiting staging** (no Supabase here).

### FILES-12: folder upload errors behind the dialog (phone)

24. With the chat's folder dialog open, adding an old `.doc` (or any refused file) shows the error inside the dialog, above its backdrop, on phone and desktop; it is not covered by the backdrop. The existing `error` prop of `ProjectDialog` (rendered with `role="alert"`) is the expected place. Proof: harness at 375×812 and 1280×800 (element is visible and topmost at its point, e.g. `elementFromPoint`), plus a `renderToStaticMarkup` test that `ProjectDialog` renders the error.
25. The error does not vanish while the student is still reading it in the dialog (no 6-second timeout inside the dialog), and it clears on the next successful action or when the dialog closes. Proof: harness.

### Cross-cutting

26. Signed-out: `/api/files`, `/api/files/:id`, `/api/files/:id/preview` and `/api/chat` still return 401 for no user. Proof: existing route tests pass unchanged; any changed route keeps its `requireAppUser` check (inspection). A real signed-out browser against a real server is **awaiting staging**.
27. Another student's data: preview, delete and register of another student's file are still refused and the file stays (existing test in `app/api/files/route.files-audit.test.ts`). The new empty-file and broken-PDF paths only touch the caller's own `<user.id>/<id>/` path (the existing path check runs before them). Proof: existing test passing, plus inspection. Two real accounts against real RLS: **awaiting staging**.
28. Accessibility basics on every new message and button: messages that appear after an action use `role="alert"` or `role="status"`; new buttons (Try again) have visible text, are keyboard reachable and show focus; text uses design tokens (`text-danger`, `text-ink`, etc.) with at least 4.5:1 contrast in every theme. Proof: harness keyboard pass on desktop, token inspection in the diff.
29. Student-facing text is short and plain: no "registration", no raw error codes such as `(upload_missing)` or `error 500`, no "Failed to fetch". Proof: diff inspection plus harness screenshots.
30. Audit doc updated: FILES-3, 4, 6, 7, 8, 9, 10, 11 and 12 marked fixed with their tests; FILES-5 still open for Noah; the "Tests added" table shows no `it.fails` left for files. The handoff `docs/handoffs/2026-12-19-student-audit.md` gets a PR 2 section with checks run and what is awaiting staging. `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` are not edited. Proof: diff.
31. Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass with the environment unset as above. `npm test` shows 3 fewer expected failures than `main` (no `it.fails` left in the two files audit tests) and no skipped tests. Proof: reviewer re-runs them and pastes the results.
32. Student-tester report (`docs/reviews/feature-145-student-audit-2-tester.md`) covers items 1–25 on phone and desktop, including offline and mocked server errors, with no open bugs. Proof: the report.

## Safeguards that apply

- **Secrets server-side:** no keys or Supabase secret in client code; `NEXT_PUBLIC_SUPABASE_URL` is public and may be used in `upload-client.ts`. Check the diff.
- **No student content in logs:** any new `console.error` logs ids, codes and truncated library messages only, never file names, file text or message text. The existing logs already log `id`, `mime` and a 200-character library message; new ones must not add `name`.
- **Ownership and RLS:** `POST /api/files` keeps the `<user.id>/<id>/` path check before any new branch; `DELETE /api/files/:id` keeps its owner check. No route loses `requireAppUser`.
- **Reserve → call → reconcile:** not expected to be touched. If the FILES-3 change edits `app/api/chat/route.ts`, it must stay before any reservation (validation only) and must not change the billable path.
- **No silent substitution, dropped history or incomplete-as-complete:** the point of FILES-3 is that nothing is dropped silently; the message bubble and saved message must list the same files.
- **Truthful citations:** unaffected; no change to `lib/chat/material.ts` or citation code expected.
- **Payments disabled:** unaffected.
- **Config values in `config/`:** limits keep their values; a limit shared between client and server lives in `config/`.
- **Design tokens and branding:** colours from `app/globals.css` tokens; no arbitrary colours.
- **Scope:** only the change, its tests, the audit doc update, this review, the tester report, the handoff and the PR description. The Playwright harness, screenshots and logs stay outside the repo. The `next dev` block in `AGENTS.md` must not be committed as a change.

## Human review needed

None expected. This PR should touch none of `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, and it makes no live paid model calls (issue #145: "Live model tests: Not allowed"). If the diff touches any of them, that part is **HUMAN REVIEW REQUIRED** and the PR gets `needs-human` instead of auto-merge. Otherwise the PR ends with auto-merge after PASS and passing checks (AGENTS.md "Agent loop" step 7).

## Awaiting staging (cannot be proven in this container)

- Item 23: a real resumable upload over 6 MB to local or hosted Storage.
- Items 26 and 27 against a real server: signed-out browser use and a second real account under RLS.
- End-to-end upload → ready → ask about the file, with real Storage, on phone and desktop.

## Rounds

<!-- Append one entry per round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-21 — commit `308ce6a` (8bdf87b + round 2 fix), base `origin/main` `90f7de4`

**Verdict: PASS**

Checks (reviewer ran them, all with the provider, Supabase and `ORBIT_ADAPTIVE_ENABLED` variables unset and `LIVE_MODELS=off`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 163 files passed; 1638 passed, 5 expected fail, 0 failed, 0 skipped. `it.fails` count: 8 on `origin/main`, 5 at HEAD (FILES-6, 7 and 11 flipped).
- `npm run build`: exit 0, only the existing `Google Sans` font-override warning.
- The tester's harness (`/tmp/claude-0/s/050387677479/scratchpad/tester-pr2/`, outside the repo) rebuilt against HEAD. Its round 2 repro `r2.mjs` was run in headed Chrome at 375×812 and 1280×800:
  - closing the dialog during a slow failing upload now shows the page notice "History folder: essay-draft.pdf: …";
  - reopening History shows no stale alert;
  - History's failure while Biology's dialog is open does not appear in Biology's dialog;
  - Biology's own offline remove still shows in Biology's dialog;
  - a PDF 500 with no message reads "We couldn't process that PDF. Try again.";
  - no page errors.

Scope: all 23 changed files are the change, its tests, or the audit doc, handoff, review and tester files. There are no harnesses, screenshots, logs, new dependencies or `AGENTS.md` changes. `app/api/chat/route.ts` changes only its import of the limit constant; the billable path is untouched.

Checklist:
- 1–2 met: `lib/files/attachments.test.ts`; tester item 1 at both sizes, including two quick picks held by `pendingRef`.
- 3 met: inspection; every picker calls `attachFiles`.
- 4 met: the client sends at most 10 (tester saw 10 ids in the send body). `/api/chat` keeps its slice as a backstop. The limit is `MAX_MESSAGE_ATTACHMENTS` in `config/files.ts`, still 10.
- 5–7 met: `lib/files/messages.test.ts`; tester item 2 covers both entry points (chat dialog and sidebar `FolderBrowser`), offline, 409 and success.
- 8–10 met: `components/file-chip.test.tsx`; tester item 4 covers no clipping at 375 px, no horizontal scroll, a 24×24 x, unchanged ready and uploading chips, wide dialog chips, and 6.1:1 and 6.9:1 contrast.
- 11–14 met: `previewProblem` and `downloadProblem` tests; tester item 5 covers offline, Try again, Download offline, 404 and 500, the keyboard cycle, Escape and focus return.
- 15–16 met: the FILES-6 test is flipped with the early return removed, and a new DOCX case is added. 17–18 met: the FILES-7 test is flipped and asserts the stored object is removed and no row is added. 19 done: `checkFile` refuses empty files, with a unit test.
- 20–21 met: `upload-client.test.ts`; `attachments.test.ts` covers the same-signature replace and a different file with the same name; tester item 6 covers this at both sizes.
- 22 met: FILES-11 flipped; the hosted-host test still passes. 23: **awaiting staging**.
- 24–25 met: `ProjectDialog` error test in `course-hub.test.tsx`; tester item 2 shows the error topmost in the dialog and still there at 7 s. The round 2 per-folder targeting was verified by the reviewer as above.
- 26 met: `app/api/files/route.signed-out.test.ts` (401 signed out, 403 waitlisted, database never reached); `requireAppUser` is unchanged. A real signed-out browser is **awaiting staging**.
- 27 met: the existing other-student test passes. The empty-file `reject` runs after the `<user.id>/<id>/` path check, so it only removes the caller's own object. Two real accounts under RLS: **awaiting staging**.
- 28–29 met: the new texts use `role="alert"` or `role="status"`; Try again is a text button reachable by keyboard; colours use tokens (`text-danger`, `bg-danger-surface`, `border-line-strong`). There is no "registration", raw code or "Failed to fetch" in the new texts.
- 30 met with one doc nit (S2 below). FILES-5 is still open. `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` are not edited.
- 31 met: see the checks above.
- 32: the tester's report is for `8bdf87b` and has one open bug, which `308ce6a` fixes. The reviewer reproduced the fix with the tester's own script at HEAD. The tester's re-run on `308ce6a` should be added to the tester report before the PR opens. If it finds a new bug, this PASS no longer holds.

Safeguards:
- Secrets: none in client code. `NEXT_PUBLIC_SUPABASE_URL` is public.
- Logs: no new log lines. The existing extract log is unchanged (id, mime, truncated library message).
- Ownership and RLS: path check, `requireAppUser` and the delete owner check are unchanged.
- Reserve → call → reconcile, model substitution, citations and payments: not touched.
- Config: the limit is in `config/`; no limit value changed. Design tokens only.

Problems (no blocking defects). Suggestions only:
- S1. `app/chat/chat-app.tsx` `folderProblem`: when folder A's error arrives while folder B's dialog is open, it goes to the page notice. That notice is `fixed z-50`, under B's top-layer `<dialog>` backdrop, so it is dimmed and goes after 6 s (the FILES-12 pattern, in a rare edge case). The text is no longer lost or put in the wrong folder, which was the bug. A later PR could show it in B's dialog labelled with A's name, or keep it until dismissed.
- S2. `docs/STUDENT_FEATURE_AUDIT.md` "Tests added" table: the Total row says 6 expected failures, but 5 remain at HEAD because PLUGINS-6 was fixed in PR 3 and its row still lists it. Changing the row to "none (fixed in PR 3)" and the total to 5 is a two-cell fix.
- S3. The handoff's PR 2 entry still says "round 1 built; not yet reviewed". The updater should update it with this round and the final checks when writing the PR description.
- Known and left out, agreed: folder upload stops at 20 files with no message; the sidebar `FolderBrowser` upload error doesn't name the file; picking an already-ready file again adds a duplicate chip (same on main); FILES-5.

Human review: none required. The diff touches none of `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts` or `supabase/migrations`. The new signed-out test only mocks `@/lib/auth/session` and does not change it. There are no live model calls. The PR is safe: auto-merge after the required checks (AGENTS.md "Agent loop" step 7).

Awaiting staging: item 23 (real resumable upload over 6 MB); items 26–27 against a real server and a second real account; upload → ready → ask with real Storage.

### Round 2 — 2026-12-21 — commit `26f157b`, base `origin/main` `99deaa8`

**Verdict: PASS**

Since round 1 (`308ce6a`) there are three commits:
- `abeceaf`: review and tester files.
- `e1e6135`: merge of `origin/main` `99deaa8` (#154, #155).
- `26f157b`: fix for tester bug 2 (the phone notice was clipped), a timeout that scales with the notice's length, the audit totals and the handoff.

Checks (reviewer ran them, with the same unset variables and `LIVE_MODELS=off`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 168 files passed; 1692 passed, 5 expected fail, 0 failed.
- `npm run build`: exit 0, with only the `Google Sans` font warning.

Merge resolution in `components/course-hub.test.tsx`:
- `git diff 99deaa8 26f157b` on the file adds only this PR's `ProjectDialog` FILES-12 test.
- The test counts add up: 31 `it(` on main + 1 from this PR = 32 at HEAD.
- Both test sets are kept, and both pass.

Notice (`app/chat/chat-app.tsx`, `fixed inset-x-4 bottom-6 mx-auto w-fit max-w-md rounded-2xl text-center`). The tester harness was rebuilt at HEAD. The script `/tmp/claude-0/s/050387677479/scratchpad/rev2/notice.mjs`, outside the repo, measured it in headed Chrome at 375×812 and 1280×800, in light and dark. Results:
- **10-file toast:** 375 px gives 16–344 (2 lines; the right edge is the viewport less the scrollbar). 1280 px gives 416–864 (448 px, 2 lines).
- **Short texts** ("Copied", "Connected to Notion."): 86 px and 193 px wide, 1 line, centred at both sizes. Short notices still look like small pills.
- **Long folder notice:** 4 lines at 375 px, 3 lines at 1280 px.
- **Every case:** not clipped, within the viewport, topmost at its centre point.
- **Contrast**, measured from computed colours (`bg-ink` with `text-surface-000`, harness theme openai): 19.4:1 light, 13.6:1 dark. Worked from the `app/globals.css` tokens for every theme, the lowest is 13.6:1 (openai dark) and the highest is 19.8:1. All are at least 4.5:1. The token pair is the same as on main.
- **Timeout:** `min(15 s, max(6 s, 70 ms × length))`. Short notices keep 6 s; the long folder notice stays about 9 s.

Scope: `git diff origin/main...HEAD` is still the same 23 files, all the change, its tests or docs. The round 3 commit changes only `chat-app.tsx` (2 lines), the audit table (totals 34 and 5, and the PLUGINS-6 row "none (fixed in PR 3)") and the handoff. Round 1 suggestions S2 and S3 are done. S1 (another folder's notice under an open dialog's backdrop) remains a non-blocking suggestion.

Tester: bug 1 was verified fixed on `308ce6a` in the tester's Round 2. Bug 2 (minor) is fixed in `26f157b` and measured above. No open bugs.

Human review: none required. No changed file is under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts` or `supabase/migrations`, and there are no live model calls. The PR is safe: auto-merge after the required checks.

Awaiting staging (unchanged): a real resumable upload over 6 MB; signed-out use and a second account against a real server; upload → ready → ask with real Storage.
