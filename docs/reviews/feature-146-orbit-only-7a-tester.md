# Student tester report: feature/146-orbit-only-7a (#146 PR 7a), round 1

Part of #146. Tested commit `1ce87da` (worktree `Orbit-AI-7`), December 21, 2026.

**4 bugs found** (2 major, 2 minor).

Setup: dev server on port 3046 started through the safe wrapper (LIVE_MODELS off, no provider keys, demo replies), local throwaway Supabase at 127.0.0.1:54321. Two synthetic accounts, `student7a1@example.test` (A) and `student7a2@example.test` (B). Synthetic files: a two-page text lecture PDF (a made-up "BIOL 1999" course), a PNG of a hand-drawn graph, a two-page scanned PDF built from images (no text layer, saved as `needs_ocr`), a `.txt` with accents and an emoji, an extra `.txt`, a fake `.exe` and an 18,000-character text. Browser: headless Chrome driven by Playwright, at 375×812 (touch, mobile) and 1280×800, light and dark. No redirect to port 3000 was seen. No paid or live calls were made. Harness scripts and screenshots are in the scratchpad folder `pr7a/` outside the repo and are not committed.

## Bugs

### 1. Major: a scanned PDF that was read in full is shown as "Orbit read part of your files, not all of it."

- **Where:** every Orbit answer about a scanned PDF, at both sizes. `lib/chat/material.ts`, step 4 ("A just-attached large file without hits", about lines 173–179). That step sets `partial = true` and adds the note "only the opening passages were included…" for any just-attached file with no matching text chunks. A scan has no text chunks, so it always lands there, even though pages 1–2 are sent whole as page images. `lib/chat/turn.ts` then adds `files_partial`, and the screen shows the note.
- **Steps:**
  1. Sign in as A and open a new Orbit chat.
  2. Tools → Add files → `scan-notes.pdf` (2 scanned pages). The chip reads "Scanned · 2 pages · read as page images", and the line says "One AI reads this: Claude Sonnet 5.5 (Anthropic)."
  3. Type "Explain page 2 of my scanned notes" and send.
- **Expected:** both pages are read (8-page cap, 2 pages), so there is no partial-read note, and the AI is not told it only saw opening passages.
- **Actual:** the reply shows "Orbit read part of your files, not all of it." The saved `orbit_details.notices` is `["files_partial"]`, and the same note appears on every follow-up. The AI is also told "only the opening passages were included because the question had no indexed matches. Do not claim to have reviewed the entire file." (That AI note was already on `main`; the note students see is new in this PR.) This breaks checklist item 19 in the other direction: the student is told Orbit didn't read everything when it did.
- **Test:** `lib/chat/material-scan-partial.test.ts` fails today (both pages are sent, but `partial` is `true` and the "opening passages" note is present).

### 2. Major: in a quiz chat the privacy line says "One AI reads this: Grok 4.7 (xAI)", but the file goes to the four voters

- **Where:** quiz chats, both sizes. `app/api/orbit/route.ts` `filesPreview` never checks the chat's `mode`. The screen (`components/orbit-chat.tsx`, the `?tools=files` effect) also sends `conversationId` only when the chat already has files, so for a quiz chat with no files yet the server can't tell it is a quiz chat.
- **Steps:**
  1. As A, have a quiz chat. (I made a plain Orbit chat and set its `mode` to `quiz` in the local database, the same row shape the route tests use.)
  2. Open it and attach `study-notes.txt`. The line reads "One AI reads this: Grok 4.7 (xAI)."
  3. Type "Quiz me on my notes" and send.
- **Expected:** quiz chats keep the plain voting path (as the PR says), so the line should not promise one AI. It should say the file goes to the AIs that answer, or nothing beyond the always-visible line.
- **Actual:** the POST takes `"path":"legacy"` (voting): "Simulated lead Claude · 1 of 4 simulated votes". The line under it still says "One AI reads this: Grok 4.7 (xAI)." That is a wrong privacy statement (checklist items 12 and 20). With an image, the line also says Grok will read it, and then the send is refused with "Quiz chats read text files only…", which is right but contradicts the line.
- **Test:** the "tester round 1: the GET preview in a quiz chat" block at the end of `app/api/orbit/files-route.test.ts` fails today (`files.modelId` is `xai-default`).

### 3. Minor (can strand the student): Stop before the reply starts leaves a file chip that can no longer be sent

- **Where:** new Orbit chat with a file, both sizes. The server has already created the chat and linked the file (`files.conversation_id`) when Stop aborts the request. The screen goes back to an empty new chat with the chip and the text restored (`active` stays null). `ownFiles` then refuses the file, because it is "already in another chat". The client's "resend there" handling (`setActive(d.conversationId)`) only runs on a refused `!res.ok` response, not on abort or a dropped connection.
- **Steps:**
  1. As A, new Orbit chat → attach `study-notes.txt` → type "Stop test question kappa".
  2. Press Send, then Stop straight away (before any text streams).
  3. The screen shows "Stopped locally. A dispatched answer may still finish and use allowance. Reopen the chat to check the saved result." The chip and the text are back, but the "One AI reads this" line has disappeared (`GET ?tools=files&ids=…` now returns 404).
  4. Press Send again.
- **Expected:** the resend works, either in the chat that was already saved or with the file still usable. Or at least the screen says to reopen the saved chat.
- **Actual:** POST returns 404 `attachment_unavailable`, and the screen says "An attached file is no longer available. Remove it and attach it again." The file is shown right there, so a student won't understand why. They have to remove it and upload it again. The sidebar also gets a chat holding only the question, with no reply and no "incomplete" note. A phone that drops its connection after the server got the request would probably end the same way (not reproduced).
- **Test:** none added. It needs an abort timed after the server starts and before the first event; the existing component tests mock fetch. Harness: `t10.js` in the scratchpad folder.

### 4. Minor: dropping a file anywhere but the message box isn't caught, so the browser opens the file instead

- **Where:** desktop, Orbit screen. The drag handlers are only on the composer `<form>` (`components/orbit-chat.tsx`, the `onDragOver`/`onDrop` on the form). Checklist item 24 says "Dragging files onto the chat shows a drop area".
- **Steps:**
  1. Open a long Orbit chat on desktop and type a draft.
  2. Drag a PDF from the desktop and drop it on the messages (or the greeting on a new chat), not on the box.
- **Expected:** the drop area shows over the chat and the file attaches.
- **Actual (from event checks; a real OS drag can't be done headless):** `dragover` and `drop` on the heading or the sidebar are not `preventDefault`ed (`defaultPrevented: false`, while on the composer both are `true`). Chrome's default for an unhandled file drop is to open the file in the tab, which leaves Orbit and loses the typed draft. Dropping on the composer works, and the dashed "Drop files to add them" area shows at both sizes.

## Other observations (not counted as bugs)

- Not new in 7a: switching to another chat while an upload is still running (throttled network) adds the finished chip to the other chat's composer. It is visible, not silent. The `attach` code has the same shape on `main`.
- The copy button still shows under a files-only user message and copies empty text (phone, where it is always visible).
- Demo only: a files-only send shows `You said: ""` in the demo reply text. Real replies get the files-only instruction.
- With files attached, `orbit_tool_unavailable` reads "That tool isn't available right now." The student didn't pick a tool. The checklist allows this wording, but "No AI can read this right now" would be clearer.

## What passed

All of these were seen in the browser unless marked otherwise.

- **Attach via Tools → Add files**, both sizes, light and dark: the hint reads "Up to 3 files: documents, PDFs (scanned too) or images. You can also paste or drop them". Image chip "Image", scan chip "Scanned · 2 pages · read as page images", text "Ready", PDF "2 pages". At 3 files the hint reads "3 files added, the most for one message".
- **Paste a screenshot** (an image in the clipboard) attaches `image.png`. **Drop** a `.txt` on the box shows "Drop files to add them" and attaches it, and the box gets no text.
- **3-file limit:** picking 2 when only 1 slot is left, and dropping a 4th, both show "Orbit takes up to 3 files per message. Send these first, then add more." and keep 3 chips. API: 4 IDs → 400.
- **Long paste:** an 18,000-character paste stops at 15,000 and shows "That's too long for one message (about 15,000 characters). Send it in parts." API: 15,001 characters → 413 `context_too_large`.
- **Wrong type:** `.exe` → "That file type can't be read. Supported: PDF, Word, PowerPoint, Excel/CSV, text, code, notebooks and images." No chip.
- **Chip ×:** 44×44 px at both sizes, with a focus ring. Removing the 2nd chip moves focus to the next chip's remove button. Removing the last moves focus to "Message Orbit". Keyboard Enter on × works.
- **Send with no text:** the image sends, the bubble shows only the chip, and the chat is titled "graph-handdrawn.png" ("extra.txt" for a text file). Empty with no file → 400. Double-clicking Send → one POST.
- **Privacy lines:** image or text → "One AI reads this: Grok 4.7 (xAI).". Scan, or scan + image → "One AI reads this: Claude Sonnet 5.5 (Anthropic).". Photo then scan in one chat → "More than one AI has read files in this chat: Grok 4.7 (xAI), Claude Sonnet 5.5 (Anthropic).". Memory on → "Orbit may remember facts from this file and use them in other chats." The always-visible line is unchanged. The old "parts of it go to the AIs that answer" chip text is gone.
- **One AI per file turn:** POST meta has `orbit-tools-v1`, the photo turn uses `xai-default` and the scan turn `anthropic-default`. The reply shows "Demo reply from <AI>" and the AI name.
- **Follow-up with no new file** in a chat with files stays on the tool path (`orbit-tools-v1`, `attachmentIds: []`, the same AI: Claude after the scan, Grok for a text PDF) and still cites the file.
- **`[S#]` source cards:** "From your files · tap a source to check the passage" with "study-notes.txt, part 1", "lecture-biol1999.pdf, p. 1", and "scan-notes.pdf, p. 1" for a scanned page cited by page number.
- **Ownership (API with B's session and A's IDs):** GET preview → 404 `attachment_unavailable`. GET preview with A's chat → 404 `not_found`. POST with A's file (with or without text) → 404 `attachment_unavailable`. POST into A's chat → 404 `not_found`. GET A's chat → 404. Afterwards B has no conversation or message rows and no ledger rows. As A: a file already used in another chat → 404, a file set to `failed` → 404 (GET preview too), a non-UUID ID → 400. None of these created a chat.
- **Quiz chat:** an image → 400 with "Quiz chats read text files only. Remove the image or scanned file, or ask about it in a new Orbit chat.". A text file still works (voting path). The line is wrong, see bug 2.
- **Plain Orbit with no files:** the POST takes `"path":"legacy"` with voting, unchanged.
- **The four chats (demo):** ChatGPT and Grok with a `.txt` and a `.png` → `/api/chat` 200, with the source card shown.
- **Signed out:** every `/api/orbit` GET and POST variant → 401 `not_signed_in`, with no data. `/` shows the signed-out page.
- **Offline:** "You're offline or the connection dropped. Your message wasn't sent. Try again." The text and chip are kept.
- **Stubbed errors** (text and chips kept each time): 402 `budget` → "You've used your AI allowance for now." with an "Open Usage" button. 402 `orbit_turn_budget` with files → "This is too much to read in one question. Ask about fewer pages or files.". 503 `orbit_files_unavailable` → "No AI can read all of this right now: scanned pages. Remove it or try again later.". 503 `orbit_tool_unavailable` → "That tool isn't available right now.". 401 → "Please sign in again.". 500 → "Orbit could not start this turn. Your message was not sent; try again.". The retry after these sent and was answered.
- **The old "For images or scanned pages, use ChatGPT, Claude, Gemini or Grok" text** is not in any non-test source file (grep).
- **Text, contrast and layout:** all text in the composer, chips and lines is 16px. Measured contrast: light 5.87–17.4:1, dark 6.60–16.3:1, so all at least 4.5:1. No sideways scroll at 375 or 1280 with 3 chips, long names and the privacy lines. The message box stays on screen on a 375×812 phone with 3 chips.
- **Keyboard and screen readers:** Shift+Tab from the box reaches each chip's remove and preview buttons. The remove buttons have names like "Remove scan-notes.pdf". `aria-live` status reads "scan-notes.pdf: Scanned · 2 pages · read as page images" and the privacy lines. The file input is labelled "Add files or images".

## Not checked

- **Stop in the middle of a streaming answer:** demo replies finish before Stop can land. Only Stop before the first event was reached (bug 3). Mid-stream Stop is unit-test evidence only.
- **Continue on a cut-off file answer:** demo replies never stop for length. Unit-test evidence only.
- **Fewer pages / "Orbit read pages 1–5 of …" and the $0.15 refusal:** demo mode skips the live budget check. Unit-test evidence only. Needs live models, which are not allowed on #146.
- **Whether the AI actually reads images or scans, and real costs:** needs live models.
- **Real drag and drop from the operating system** (headless Chrome; events were dispatched), and the real "file opens in the tab" navigation in bug 4 (inferred from `defaultPrevented: false`).
- Pressing back or refreshing during a save, and emoji or accented file names (the accented and emoji text inside the `.txt` uploaded and was cited fine).
- A real screen reader (only names and `aria-live` were checked).

## Tests added

- `lib/chat/material-scan-partial.test.ts` (new; fails today, bug 1)
- `app/api/orbit/files-route.test.ts` (one `describe` block added at the end; fails today, bug 2)
