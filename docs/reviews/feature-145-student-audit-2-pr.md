Part of #145

## What students get

When a file upload, removal or preview goes wrong, Orbit now says what happened and what to do, in plain words. Nothing is dropped without a message.

- Picking more than 10 files for one message adds 10 and says how many weren't added. Before, the rest just disappeared.
- Removing a folder file while offline, or one that a course still uses, shows a message in the dialog and keeps the file. Before, nothing happened.
- On a phone, the reason a file was refused can be read in full. Before, it was cut off and the rest was only in a hover tooltip.
- A preview opened offline says "Couldn't open this file. Check your connection." and has a Try again button. Download says when it fails. Before, it showed "Failed to fetch" or did nothing.
- A broken PDF gets advice that fits a PDF. An empty file says it is empty. A failed save step uses plain words, and picking the same file again replaces its red chip.
- Folder upload errors show inside the folder dialog instead of behind its dark backdrop. If the dialog was closed first, a page notice names the folder and the file.
- Files over 6 MB can upload on a local Supabase. Hosted addresses were already fine.

## Bugs

| Bug | Status |
|---|---|
| FILES-3: files after the 10th dropped with no message | Fixed |
| FILES-4: removing a folder file fails silently | Fixed (chat dialog and sidebar folders) |
| FILES-6: broken PDF told to "save it as PDF" | Fixed |
| FILES-7: empty file says "no valid size", and its stored object is left | Fixed |
| FILES-8: "registration failed" wording, old red chip stays | Fixed |
| FILES-9: refusal reason cut off on phone | Fixed |
| FILES-10: preview offline shows a raw error; Download does nothing | Fixed |
| FILES-11: local Supabase port dropped over 6 MB | Fixed (a real upload is awaiting staging) |
| FILES-12: folder upload errors behind the dialog | Fixed |
| FILES-5: removed attachments stay stored; folder x deletes without asking | **Open**, waiting on Noah's severity decision |
| FILES-1 (same as CHAT-1) / FILES-2 (same as CHAT-2) | Handled elsewhere: FILES-1 in PR 5a (#151), FILES-2 in PR 5 |

## What changed

**Chat composer** (`app/chat/chat-app.tsx`, new `lib/files/attachments.ts`)
- `attachFiles` adds files up to the limit and shows "You can attach up to 10 files to a message. N weren't added." Every picker comes through it: file input, drag and drop, paste, GitHub, Google Drive, OneDrive, mail, Notion and Zotero.
- Picking the same file again (same name, size and modified time) replaces its red chip.
- The limit is now `MAX_MESSAGE_ATTACHMENTS = 10` in `config/files.ts`. The value is unchanged. `POST /api/chat` imports it and keeps its server-side cap as a backstop. No other line of the chat route changed.

**Folder dialogs** (`app/chat/chat-app.tsx`, `components/folder-browser.tsx`, `components/project-dialog.tsx`, new `lib/files/messages.ts`)
- Both "Manage files" dialogs remove files through `removeFile`:
  - Offline: "Couldn't remove the file. Check your connection and try again."
  - A 409: the server's own course message.
  - In both cases the file stays in the list.
- In chat, a folder's errors show in `ProjectDialog`'s existing `role="alert"`. This covers upload, remove, save and delete errors.
  - The alert sits inside the top-layer dialog and scrolls into view.
  - It stays until the next successful action or until the dialog closes.
- Each error belongs to its folder (`folderErrorTarget`, `folderNotice`):
  - It shows in that folder's dialog only if that dialog is open when the error arrives.
  - Otherwise the page notice names the folder and file. It never shows in another folder's dialog.
  - The dialog's list of uploading files is filtered by folder too.
- The sidebar folder browser no longer shows "Failed to fetch", and its error clears when its dialog closes.

**File chips and preview** (`components/file-chip.tsx`, `components/document-preview.tsx`)
- A refused chip's reason wraps instead of being cut off. The chip can use the full row on a phone and up to `max-w-96` on desktop. Ready and uploading chips look as before, and the remove button stays 24×24.
- The preview maps errors to plain messages:
  - Offline: "Couldn't open this file. Check your connection." with Try again. Other server errors also get Try again.
  - A 404 keeps "This file is no longer available." with no retry.
- Download failures show an alert inside the dialog and never throw.

**Page notice** (`app/chat/chat-app.tsx`)
- The notice is now `inset-x-4 mx-auto w-fit max-w-md rounded-2xl`: the screen width minus 16 px margins on a phone, 448 px at most on desktop, and still small for short text.
- It uses the same `bg-ink` and `text-surface-000` tokens as before.
- It stays up 6 s, or about 70 ms a character for longer text, 15 s at most.

**Server and upload** (`app/api/files/route.ts`, `lib/files/upload-client.ts`)
- A PDF that can't be read: "We couldn't read this PDF. It may be damaged. Open it, save or export it as a new PDF, and upload that." Other documents keep "Try saving it as PDF". The password and too-many-pages messages are unchanged.
- A zero-byte upload returns 400 with "This file is empty. Check that it has content and upload it again." and its stored object is removed. This runs after the existing `<user.id>/<id>/` path check. The browser also refuses an empty file before it uploads.
- When the save step fails: "Your file uploaded, but Orbit couldn't save it. Check your connection, then add the same file again."
- When the server gives no message, students no longer see raw codes such as `(save_failed)` or `error 500`. A PDF is not told to "upload it as PDF".
- A non-hosted Supabase URL keeps its port for resumable uploads.

**Tests**
- New: `lib/files/attachments.test.ts`, `lib/files/messages.test.ts`, and `app/api/files/route.signed-out.test.ts` (from the tester).
- Added cases in:
  - `lib/files/upload-client.test.ts`
  - `components/file-chip.test.tsx`
  - `components/course-hub.test.tsx` (`ProjectDialog` renders the error)
  - `app/api/files/route.files-audit.test.ts` (a broken DOCX case, plus FILES-7's stored object and saved row)
- The FILES-6, FILES-7 and FILES-11 `it.fails` tests are now `it`.

**Docs**
- `docs/STUDENT_FEATURE_AUDIT.md`: the nine bugs are marked fixed, and the "Tests added" totals are now 34 passing and 5 known.
- The feature handoff `docs/handoffs/2026-12-19-student-audit.md` has a PR 2 entry.
- The review, tester report and this description are under `docs/reviews/`.

## Decisions

The feature session made these under AGENTS.md "Features" step 7:
- A failed chip counts toward the 10 until it is removed or replaced.
- All accepted chips appear at once. The ones waiting their turn show "Uploading…", since uploads still run one at a time.
- Folder save and delete errors also moved into the dialog, because the page toast was behind its backdrop too.
- Folder errors are tied to their folder, with the page notice when that folder's dialog is closed.
- The empty-file text is written in both the browser and the server code, because the server can't import the browser upload code.
- Long notices get a timeout that scales with their length, rather than staying until dismissed, because that was the smaller change.

## How it was tested

All checks ran locally with `LIVE_MODELS=off` and with the provider, Supabase and `ORBIT_ADAPTIVE_ENABLED` variables removed. No dev server, database or live model calls.

| Check | Result |
|---|---|
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm test` | 168 files; 1692 passed, 5 expected failures, 0 failed. That is 3 fewer expected failures than before this PR. |
| `npm run build` | exit 0 (only the existing `Google Sans` font warning) |

Phone (375×812) and desktop (1280×800) checks ran in headed Chrome with mocked routes. They used the real `ChatApp`, `FolderBrowser`, `ProjectDialog`, `FileChip` and `DocumentPreview`, with real Tailwind.

- **Student-tester** (`docs/reviews/feature-145-student-audit-2-tester.md`):
  - Round 1 found one major bug: a folder upload error was lost if the dialog closed first, or showed in another folder's dialog. It is fixed in `308ce6a`.
  - Round 2 confirmed that fix and found one minor bug: the long notice was squeezed and clipped on a phone. It is fixed in `26f157b`, and the reviewer measured it afterwards.
  - No open bugs.
- **Reviewer** (`docs/reviews/feature-145-student-audit-2.md`):
  - Round 1: PASS on `308ce6a`.
  - Round 2: PASS on `26f157b`. The notice was measured unclipped at both sizes. Its contrast is 13.6:1 to 19.8:1 across themes.

**No HUMAN REVIEW REQUIRED.** Nothing under `lib/auth`, `proxy.ts`, login or signup, `lib/billing`, `config/economics.ts` or `supabase/migrations` changed, and there were no paid live calls. The billable chat path is unchanged.

## Known limits

- If folder A's error arrives while folder B's dialog is open, A's page notice sits under B's dialog backdrop until B closes or the notice times out.
- The chat's folder upload still stops at 20 files with no message. The audit doesn't list this.
- In the sidebar folder browser, an upload error doesn't name the file. After its dialog closes, the error shows under the folder list next to a Retry button that reloads the folders, the same as on `main`.
- FILES-5 is still open, waiting on Noah.

## Not verified yet (awaiting staging)

- A real resumable upload over 6 MB to Storage.
- Signed-out use and a second account against a real server and real RLS. The route tests cover 401 and refusing another student's file.
- Upload → ready → ask about the file with real Storage, on phone and desktop.

Next step: check these on staging after merge.

## Rollback

Revert the squash commit. There is no migration and no data change, so nothing else needs undoing.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNH49Sh5UECHdpJzqZh
