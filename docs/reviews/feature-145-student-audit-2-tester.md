# Feature #145 PR 2 student-tester report: files and PDFs

Branch `feature/145-student-audit-2`, commit 8bdf87b. Tested 2026-12-21.

**1 bug found (major).** Every other item passes.

## How it was tested

- No dev server and no database.
- Provider and Supabase variables were unset for every command (`env -u … LIVE_MODELS=off`). No live model calls.
- The real `ChatApp` was mounted in a Vite harness with real Tailwind (`app/globals.css`), in headed Chrome under xvfb, at 375×812 and 1280×800. Light and dark themes were checked where colour matters.
- Stubs:
  - `next/navigation`, `next/link`, `next/image` and the `signOut` action.
  - `lib/supabase/browser`: its Storage upload calls a mocked `/__storage` route, so it can be delayed or failed.
- Every `/api/*` call was answered by Playwright routes: slow, 400, 409, 500, aborted (offline) or OK, per file name.
- Real composer, `attachFiles`, `uploadFile`, `FileChip`, `ProjectDialog`, sidebar `FolderBrowser` and `DocumentPreview`.
- Harness, scripts and screenshots: `/tmp/claude-0/s/050387677479/scratchpad/tester-pr2/`, outside the repo.

## Results

| # | Item | Result |
|---|---|---|
| 1 | Attach limit (FILES-3) | Pass |
| 2 | Folder file remove and refused upload (FILES-4, FILES-12) | Pass |
| 3 | Error when the folder dialog is closed during a slow failing upload | **Fail (bug 1)** |
| 4 | Refused chips on phone (FILES-9) | Pass |
| 5 | Preview and download (FILES-10) | Pass |
| 6 | Save step fails, then re-pick (FILES-8) | Pass |
| 7 | Files tests | Pass |

1. **Attach limit (FILES-3): pass at both sizes.**
   - Picking 12 adds 10 chips (a01–a10), and the toast says "You can attach up to 10 files to a message. 2 weren't added."
   - With 8 still uploading, adding 4 adds 2, with the same toast. The queued chips show "Uploading…".
   - Two quick picks of 6 + 6 give 10 chips and a toast: the `pendingRef` guard holds.
   - A red chip counts: with 10 chips including 1 red, adding 1 is refused ("1 wasn't added"). Removing the red chip frees the slot, and the next file is added.
   - Send body: `attachmentIds` has 10, and the sent bubble shows 10 chips. After removing the red chip and refilling, a send has 10 ids.
   - Send is held while a chip is still uploading.
   - From the code: file picker, drop, paste, GitHub, Drive, OneDrive, mail, Notion and Zotero all go through `attachFiles`. The server also slices to `MAX_MESSAGE_ATTACHMENTS`.
2. **Folder dialog in chat and sidebar `FolderBrowser` (FILES-4, FILES-12): pass at both sizes.**
   - I scrolled to the file list first, like a student would.
   - Remove while offline: "Couldn't remove the file. Check your connection and try again." It shows inside the dialog, in view and topmost; the file stays. No "Failed to fetch".
   - Remove with a 409: the server's message shows, and the file stays.
   - A successful remove takes the file away and clears the error.
   - Old `.doc`: the error shows in the dialog, in view and topmost on phone, and is still there at 7 s. A good upload clears it, and so do Cancel and reopen.
   - Wording differs by path: the chat path says "essay.doc: Old Word files…", while the sidebar path drops the file name.
3. **Error when the dialog is closed during a slow failing upload: fail (bug 1).**
   - In the chat folder dialog, the error is now shown nowhere.
   - In the sidebar `FolderBrowser`, it lands in the sidebar's folder list with a "Retry" button that reloads folders rather than retrying the upload. That behaviour is unchanged from main.
4. **Refused chips on phone (FILES-9): pass.**
   - Files tried: `.exe`, `.doc`, a broken PDF with a long file name, a 401-page PDF and a 25 MB PDF.
   - At 375 px each full reason wraps inside a 300 px chip with nothing clipped and no horizontal scroll. At 1280 px the chips are 384 px wide.
   - Red text contrast: 6.1:1 in light, 6.9:1 in dark.
   - Ready and uploading chips are unchanged (233 px and 205 px, truncated as before).
   - Wide chips in the folder dialog (ready, failed, scanned, and a long name with no breaks) don't overflow.
5. **Preview and download (FILES-10): pass at both sizes, light and dark.**
   - Preview offline: "Couldn't open this file. Check your connection." with Try again; the heading reads "File not opened". Text contrast is 18.6:1 (light) and 18.0:1 (dark).
   - Try again after coming back online loads the file.
   - Download offline: "Couldn't download this file. Check your connection and try again." inside the dialog, at 6.0:1 (light) and 7.1:1 (dark).
   - Download 404 and preview 404: "This file is no longer available.", with no Try again for the preview.
   - Preview 500: "Couldn't open this file. Try again." with Try again.
   - Keyboard only:
     - Tab and Enter open the preview, with focus on Close.
     - Tab cycles Try again → Download → Close inside the dialog.
     - Enter on Try again moves focus to Close.
     - Escape closes, and focus returns to the opener.
6. **Save step fails, then re-pick (FILES-8): pass at both sizes.** I used real files on disk, so a re-pick has the same name, size and modified time.
   - An aborted `POST /api/files` shows: "Your file uploaded, but Orbit couldn't save it. Check your connection, then add the same file again."
   - A different file with the same name that also fails keeps its own red chip, so there are 2 red chips.
   - Re-picking the first file with a working save replaces only its red chip with one ready chip. The other file's red chip stays.
   - A 500 with no message shows "We couldn't process that file. Try again, or upload it as PDF." That reads oddly for a file that is already a PDF; this is a wording note, not a bug.
7. **Files tests: pass.**
   - `npx vitest run lib/files app/api/files components/file-chip components/course-hub`: 11 files, 105 tests, no `it.fails` or `it.skip`.
   - New test `app/api/files/route.signed-out.test.ts` (2 tests, pass). It checks that list, register, read, delete and preview answer 401 when signed out and 403 when waitlisted, and never reach the database.
   - `tsc --noEmit` is clean.

## Bugs

### 1. A folder upload error disappears if the dialog is closed first, or shows in another folder's dialog (major, regression from main)

Where: chat folder dialog, phone and desktop. In `app/chat/chat-app.tsx`, `uploadCourseFiles` sets `folderError`, while the dialog's `onClose` and `openCourse` both clear it.

Steps:
1. Open a folder's "Folder settings and files" from the chat header.
2. Add a PDF whose save is slow and then fails. In the harness: 2.5 s, then 400 "We couldn't read this PDF. It may be damaged…".
3. Press Cancel before it fails.

- Expected: the student is told the file wasn't added. On main this was a 6-second page toast.
- Actual: nothing is shown anywhere: no toast, no alert, and reopening the dialog shows no error. The file just isn't there.

Variant:
1. After step 3, open a second folder's settings (Biology) before the first upload (History) fails.
2. Wait for the failure.

- Actual: "essay-draft.pdf: We couldn't read this PDF…" appears in the Biology dialog, although the file was for History.

Repro scripts: `/tmp/claude-0/s/050387677479/scratchpad/tester-pr2/folders2.mjs` (the "close during slow failing upload" step) and `/tmp/claude-0/s/050387677479/scratchpad/tester-pr2/cross.mjs`. No unit test was added, because this lives in ChatApp state.

## Observations (not counted as bugs)

- **Sidebar upload error has no file name and a misleading Retry (pre-existing).** In the sidebar `FolderBrowser`, a failed upload error doesn't name the file. If the dialog was closed first, it shows under the folder list with "Retry", which reloads folders rather than retrying the upload. Same on main.
- **Picking an already-ready file again adds a duplicate chip.** Both copies are uploaded and sent, and both count toward the 10. Same on main.
- **Chip detail text is low contrast in light mode (pre-existing).** In light mode the grey detail text on ready chips ("3 pages", "Uploading…") is #8f8f8f on #f4f4f4, about 3.0:1. That comes from the OpenAI app theme's `--ink-subtle`, which this PR didn't change.
- **The chip × button is 24×24 px.** It isn't smaller than before.
- **Five red chips push the message box below the fold at 375 px.** The page still scrolls to it.

## Awaiting staging

- A real resumable upload over 6 MB to Supabase Storage (tus), including the local-port endpoint.
- A real signed-out browser session, and a second synthetic account trying to preview, delete or register account A's file. Route tests cover these; a real browser run doesn't.
- Upload → ready → ask with real Storage and extraction: a broken PDF and an empty file through the real server, and the stored object removed.
- The real `POST /api/chat` with 10 attachments and demo replies.

## Test files added

- `app/api/files/route.signed-out.test.ts`
