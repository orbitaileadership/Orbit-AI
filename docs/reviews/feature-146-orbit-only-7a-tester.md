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

## Round 2

Tested commit `5b54750` (the updater's fix round 1), December 21, 2026. The setup was the same as round 1: port 3046 through the safe wrapper, LIVE_MODELS off, demo replies, local Supabase, accounts `student7a1@example.test` (A) and `student7a2@example.test` (B), and headless Chrome through Playwright at 375×812 (touch, mobile) and 1280×800, light and dark. One new synthetic file: a 10-page scanned PDF (`scan-ten.pdf`, images only). No paid or live calls were made. Harness scripts and screenshots are in the scratchpad folder `pr7a-r2/`, outside the repo and not committed. The dev server was stopped afterwards.

**2 bugs found** (1 major, 1 minor). All four round 1 bugs are fixed.

### Bug R2-1. Major: one tap on Stop after the answer has started sends the files again as an empty question

- **Where:** Orbit composer, any chat (new or saved) with a file attached, both sizes (mouse click on desktop, tap on phone). `components/orbit-chat.tsx`. The Stop and Send buttons are the same `<button>` element in a ternary (lines 728–730), so React reuses the DOM node. When Stop aborts, the node becomes `type="submit"` / "Send", and the form submits with that same node as the submitter (confirmed in the browser: `e.submitter === <the Stop node>`, `type now submit`). The `!completed` branch of the catch (line 665) has just put the sent chips back with `setFiles(sentFiles)`. Since 7a allows a files-only send (`canSend` with files and no text), this stray submit now goes through. On `main`, the box is empty at that point, so `send()` returns and nothing is sent. That makes this new in 7a.
- **Steps:**
  1. Sign in as A, open a new Orbit chat, Tools → Add files → `extra.txt`.
  2. Type "Stop after start" and press Send.
  3. Once "Demo reply from Grok 4.7" appears (the answer has started), press Stop once.
- **Expected:** the answer stops, is marked "This answer didn't finish.", and nothing else is sent.
- **Actual:** a second `POST /api/orbit` goes out straight away with `{"content":"","attachmentIds":["<the same file>"],"conversationId":"<this chat>"}`. Here it was refused with 409 `orbit_busy` because the first turn was still running, and the screen says "Another Orbit turn is running on your account. Wait for it to finish." The student only pressed Stop. Reproduced 3 of 3 times: desktop new chat, phone (tap) new chat, and desktop saved chat with a follow-up file. If the first turn had already ended on the server, which is likely when Stop lands late in a real answer, the stray request would be a real files-only question, saved and charged to the allowance without the student asking.
- **Also seen:** after Stop on a started answer, the restored chip is a file that is already saved on the stopped message. Sending again attaches it to a second message (accepted, 200), so the same file appears twice in the chat.
- **Test:** none added. The repo's component tests render to static HTML in a `node` environment with no DOM, so a click-and-rerender race can't be shown there without a new dependency. Harnesses: `pr7a-r2/r3f.js` (repro at both sizes) and `pr7a-r2/r3g.js` (DOM node identity).

### Bug R2-2. Minor: the box takes 15,000 characters, but the server refuses anything over 14,988

- **Where:** `app/api/orbit/route.ts`, the plain path (line 90) and the tool path (line 471), both use `estimateTokens(content) > 5_000`. `estimateTokens` is `ceil(length / 3) + 4` (`lib/chat/context.ts`), so 15,000 characters gives 5,004 tokens. The box's `maxLength` is `ORBIT.messageChars` (15,000).
- **Steps:**
  1. As A, open a new Orbit chat and type or fill exactly 15,000 characters (a paste of 15,000 fits without the "too long" warning).
  2. Press Send, with or without a file.
- **Expected:** a message the box accepts is sent.
- **Actual:** 413, with "This request is too large for Orbit's context limit. Split it into smaller parts." The text and chips are kept, so nothing is lost. By API: 14,988 characters → 200, 14,989 → 413, 15,000 → 413. Only a 12-character window is affected, but it breaks this PR's "the box's limit matches the server's check" promise. The existing test allows `≤ 5_004`, which hides this.
- **Test:** `lib/chat/orbit-message-limit.test.ts` (new; it fails today: "expected 5004 to be less than or equal to 5000").

### Round 1 items re-checked

1. **Scan read in full:** passed (desktop light, phone dark). `scan-notes.pdf` (2 pages): the answer and the follow-up show no "Orbit read part of your files". The saved `orbit_details.notices` is `[]` on both replies, and the source card "scan-notes.pdf, p. 1" is shown. **Partly read scan still flagged:** `scan-ten.pdf` (10 pages) shows "Orbit read pages 1–8 of scan-ten.pdf, not pages 9–10. Ask about the others in another message."
2. **Quiz chat:** passed (desktop light, phone dark). This was a saved chat set to `mode = quiz` locally. With a text file, the line reads "In a quiz chat, your files go to the AIs that answer." No single AI is named and no "More than one AI" line appears. Adding an image changes the line to "Quiz chats read text files only. Remove the image or scanned file, or ask about it in a new Orbit chat." before sending. Pressing Send anyway → 400 `orbit_quiz_files`, the same text as an alert, and the text and both chips are kept. Removing the image puts the quiz line back. Sending then takes the voting path ("Orbit demo — simulated votes"). The preview GET always includes `conversationId`.
3. **Stop or lost connection before the reply, new chat with files:** passed (desktop and phone).
   - Stop before the first event: the saved chat opens with the question, the chip and "This answer didn't finish." The typed text is back in the box and the note says "Your question was saved with its files in this chat. Check whether it was answered before you send it again." Sending again works (200) and the chat list has one chat with that title. The same happened with a two-line question and with a files-only send (title = file name).
   - Connection dropped after the server got the request (Playwright fetched the response, then reset the connection): the saved chat opens with the full answer and the same note. The resend works.
   - Offline before sending: "You're offline or the connection dropped. Your message wasn't sent. Try again." The chip and text are restored and the resend works once online.
   - The "drop the chips" path ("Your question may have been saved…") was not reached in the browser. It needs the chat list to show no match or two matches while the files are taken. Unit-test evidence only.
   - See bug R2-1 for Stop after the answer has started.
4. **Drag and drop:** passed (dispatched events, desktop light/dark and phone).
   - A file dropped on the greeting heading or on a message of a saved chat attaches. The typed draft is kept, and both `dragover` and `drop` are `defaultPrevented`.
   - The dashed "Drop files to add them" area shows over the composer while dragging over the chat area and hides on `dragleave`.
   - A file dropped on the sidebar or `body` is prevented and nothing attaches, so the URL stays `/`.
   - Text and link drags are not prevented.
   - One difference from the fix notes: a file dropped on the chat's top bar (the `header` inside `<main>`) attaches. It is not ignored. That seems harmless, so it isn't counted as a bug.

### Extras re-checked

- **No Copy under a files-only message:** passed (desktop and phone). The bubble has only the chip and no Copy button.
- **Over 15,000 characters:** 15,001 characters → 413 `context_too_large` on the tool path (with a file, and in a chat with files). A paste is capped at 15,000 with "That's too long for one message (about 15,000 characters). Send it in parts." See bug R2-2 for the 14,989–15,000 range.
- **"No AI" text:** a stubbed 503 `orbit_tool_unavailable` with a file attached → "No AI can read all of this right now. Remove it or try again later." The text and chip are kept, and the retry was answered.
- **Files check failure:** a stubbed 500 `load_failed` → "Orbit couldn't load this chat right now. Your message was not sent; try again shortly." The text and chip are kept. The real query failure is route-test evidence only.

### Main flow re-run (no regressions)

- **Paste, drop and Add files (desktop light, phone dark):**
  - A pasted screenshot attaches as `image.png`. A dropped `.txt` shows the drop area and attaches with an empty box.
  - Picking 2 more files at 2 shows "Orbit takes up to 3 files per message. Send these first, then add more." and keeps 3 chips. Tools then says "3 files added, the most for one message". A 4th dropped file is refused with the same text.
  - Chip × focus moves to the next remove button, then to "Message Orbit". Enter on × works.
  - `.exe` → "That file type can't be read…".
  - An 18,000-character paste stops at 15,000 with the warning.
- **Privacy lines:** an image or text file → "One AI reads this: Grok 4.7 (xAI)." A scan → "One AI reads this: Claude Sonnet 5.5 (Anthropic)." Memory note shown. The always-visible line is unchanged.
- **Follow-ups and sources:** a follow-up with no new file stays with the same AI and cites the file. The `[S#]` cards "study-notes.txt, part 1", "extra.txt, part 1" and "scan-notes.pdf, p. 1" are shown.
- **Another student's data:** A uploaded a fresh image (still free) and made a chat. B, using A's IDs:
  - GET preview of A's file → 404 `attachment_unavailable`.
  - GET preview with A's chat, with or without the file → 404 `not_found`.
  - POST with A's file (with text, or empty) → 404 `attachment_unavailable`.
  - POST into A's chat, with or without the file → 404 `not_found`.
  - GET A's chat → 404.
  - B's conversations, messages and files were 0 before and after, and A's file is still unlinked (`conversation_id: null`).
- **Plain Orbit question with no files:** voting path, "Simulated lead … · 1 of 4 simulated votes", 200.
- **Signed out:** every `/api/orbit` GET and POST variant and `GET /api/conversations?provider=orbit` → 401 `not_signed_in` with no data. `/` shows the signed-out landing page.
- **Contrast and layout:** chips, status and privacy lines are all 16px, measured at 5.87–17.4:1 (light) and 6.60–16.3:1 (dark), so all at least 4.5:1. The quiz line uses the same element and colour. `scrollWidth` equals the viewport width at 375 and 1280 in every run, so there is no sideways scroll. Shift+Tab from the box reaches each chip's remove (with a focus ring) and preview buttons.
- **Unit and route tests** for the touched files pass (151 tests), including the two round 1 failing tests (`lib/chat/material-scan-partial.test.ts` and the quiz block in `app/api/orbit/files-route.test.ts`).

### Not checked in round 2

- Real drag and drop from the operating system (headless; events were dispatched).
- The "Your question may have been saved…" drop-chips path in the browser (see item 3).
- Whether the bug R2-1 stray request becomes a charged files-only question in practice. Demo turns are still running when it arrives, so it got 409. It needs live models (not allowed on #146) or a slower demo.
- Live reading of images and scans, the $0.15 page cut, and Continue on a cut-off file answer: these need live models.
- A real screen reader, and pressing back or refreshing during a save.

### Tests added in round 2

- `lib/chat/orbit-message-limit.test.ts` (new; fails today, bug R2-2)

## Round 3 (HEAD 7558b11)

No bugs found. Both round 2 bugs are fixed. Two observations are listed below. Neither is counted as a bug: one is the pre-existing behaviour the updater flagged, and the other is reachable only by a direct API call.

Setup: dev server on port 3046 from this worktree through the safe-env wrapper, local Supabase, `LIVE_MODELS` off, no paid calls, synthetic `student7a1`/`student7a2@example.test`. Headless Chrome (Playwright) at 375×812 (touch, `isMobile`) and 1280×800, light and dark. No sign-in link or redirect went to port 3000. Harnesses, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr7a-r3/` and were not committed.

### R2-1 (Stop after the answer started): fixed

A file was attached, the question sent, and Stop pressed once "Demo reply from Grok 4.7" showed. This was run four ways: desktop new chat (light, click), phone new chat (dark, tap), desktop saved chat with a follow-up file (dark, click) and phone saved chat (light, tap).
- No second `POST /api/orbit` was sent (0 extra requests in all 4).
- No chip came back and the box stayed empty.
- The message shows "This answer didn't finish." and the alert "Stopped locally. A dispatched answer may still finish and use allowance. Reopen the chat to check the saved result."
- A follow-up sent afterwards goes into the same chat with no `attachmentIds`, returns 200, and does not duplicate the file.
- Stop pressed with the keyboard (focus Stop, then Enter) on a plain question also sent nothing extra.

### Stop before the reply starts: round 1 behaviour unchanged

- **Stop after the server got the request but before its first event** (the response was held 3 s): the saved chat opens with the question, its chip and "This answer didn't finish." The text is back in the box and the note says "Your question was saved with its files in this chat. Check whether it was answered before you send it again." Sending again goes to that chat (200), and the chat list has 1 chat with that title. Passed on desktop with a click and on phone with a tap.
- **Stop before the request reached the server** (the request was held): the text and chip are restored, and the resend creates one chat (200). Passed on desktop and phone.
- **Offline before sending:** "You're offline or the connection dropped. Your message wasn't sent. Try again." The text and chip are kept and the resend works. Passed on desktop and phone.
- **Connection reset after the server answered:** the saved chat opens with the full answer and the same note, and the resend works.
- **Stop very soon after Send on the real demo stream (about 300 ms):** this already counts as "after started", because meta arrives fast. No extra POST was sent and no chip came back.

### Composer still works

- Shift+Enter adds a newline ("Line one…\nLine two"), and Enter sends both lines in one POST.
- The Send button works with a click (desktop) and a tap (phone).
- **Plain Orbit question with no files:** Stop (click, tap and keyboard) sent no extra POST, and the text is back in the box. Resending it is one POST (200) into the same chat.
- **Quiz chat** (saved chat set to `mode = quiz` locally):
  - The text-file line and the image refusal line read the same as in round 2.
  - Send with an image → 400 `orbit_quiz_files`, and the text and both chips are kept.
  - After removing the image, Send → 200 on the voting path.
  - Passed at desktop light and phone dark.

### R2-2 (15,000 characters): fixed

- **By API:**
  - Plain path: 15,000 → 200 and 15,001 → 413 `context_too_large`.
  - Tool path with a file: 15,000 → 200 and 15,001 → 413.
  - A 15,000-character text mixing `é` and `🧬` → 200.
  - In a chat with files: 15,001 → 413.
- **In the box** (desktop and phone): with a file, 15,000 characters → 200 with no alert. A 15,000-character follow-up with no file → 200.

### Error event after meta (observation, as asked)

I stubbed the stream so it sends the real `meta` line and then `{"t":"error","code":"orbit_call_failed"}`. This was run on a desktop new chat and a phone saved chat.
- The alert says "Orbit couldn't finish. Try again." and the message is marked "This answer didn't finish."
- **The chip comes back** (`setFiles(sentFiles)` in both `ev.t==="error"` branches of `components/orbit-chat.tsx`).
- Sending again with that chip attaches the same file ID to a second user message. The DB shows two user messages with `attachment_ids: ['<same id>']` in that chat, and the chat shows `extra.txt` twice.
- So a resend after an error during the answer duplicates the file. This matches the round 2 "Also seen" note. It isn't counted here because the updater flagged it as pre-existing. If the files are already saved on the stopped message, `chipsToRestore({accepted:true,…})` would give the same no-chip result as Stop.

### Other observation (not counted)

A `content` ending in a lone UTF-16 surrogate, for example `"Short question 🧬".slice(0,-1)`, returns 500 `{"error":"save_failed","code":"PGRST102"}` at any length, on both paths. Students can't reach this from the box: Chrome never splits an emoji when typing or pasting at the 15,000 limit (checked at 14,999 + `🧬`). Only a direct API call can send it, so it is unrelated to this PR's limit change.

### Main flow regression: passed

- **Paste, drop and Add files** (desktop light, phone dark):
  - A pasted image attaches. A drop shows "Drop files to add them" and attaches.
  - The 3-file limit gives "Orbit takes up to 3 files per message. Send these first, then add more." and the Tools menu shows "3 files added, the most for one message". A 4th dropped file is refused.
  - Chip-removal focus moves to the next chip, then to "Message Orbit".
  - `.exe` is refused with the file-type text.
  - An 18,000-character paste is capped at 15,000 with the warning.
- **Drops:** a file dropped on the greeting, the top bar or a message attaches and keeps the draft. A drop on the sidebar or `body` is prevented and ignored. Text and link drags are not prevented.
- **Privacy lines:**
  - An image or a text file → "One AI reads this: Grok 4.7 (xAI)."
  - A scan → "One AI reads this: Claude Sonnet 5.5 (Anthropic)." with "Scanned · 2 pages · read as page images".
  - The memory note is shown and the always-visible line is unchanged.
- **Follow-ups:** a follow-up with no new file stays with Grok 4.7 and cites "study-notes.txt, part 1".
- **Failure texts with files** (offline, 402 budget, 402 turn budget, 503 ×2, 401, 500): each keeps the text and the chip, and the retry is answered.
- **Another student's data:** B, using A's free file and A's chat:
  - Every GET preview and POST → 404 (`attachment_unavailable` / `not_found`).
  - B's conversations, messages and files were 0 before and 0 after.
  - A's file is still unlinked (`conversation_id: null`).
- **Signed out:** every `/api/orbit` variant and `GET /api/conversations?provider=orbit` → 401 `not_signed_in`. `/` shows the landing page.
- **Contrast:** chip, status and privacy text is 16px, measured at 5.87–17.37:1 (light) and 6.60–16.33:1 (dark), so all at least 4.5:1. Shift+Tab from the box reaches each chip's remove (with a focus ring) and preview buttons.
- **Layout:** `scrollWidth` equals the viewport width at 375 and 1280 in every run, so there is no sideways scroll.
- **Unit and route tests:** `components/orbit-files.test.tsx`, `lib/chat/orbit-message-limit.test.ts` and `app/api/orbit/` → 7 files, 233 tests, all passed. The round 2 failing test now passes.

### Not checked in round 3

- Real operating-system drag and drop (headless; events were dispatched).
- A real screen reader, and pressing back or refreshing during a save.
- Live models: real image and scan reading, the $0.15 page cut, and Continue on a cut-off file answer. Live model tests are not allowed on #146.
- Stop with a slow real provider stream. The demo stream finishes in well under a second, so "after started" was reached on the demo stream and "before started" only with a held request or response.
- Stop and Send are 36×36 px, under a 44 px touch target. This is unchanged from `main` and not counted.

### Tests added in round 3

None. The fix commit's tests cover `ComposerAction`, `acceptSubmit` and `chipsToRestore`, and the click race needs a DOM the repo's test setup doesn't have.

## Round 4 (HEAD 3a3e142, merged with PR 9a Create image)

No bugs found.

Setup: dev server on port 3046 from this worktree, local Supabase, `LIVE_MODELS` off (demo replies only, no paid calls), synthetic student7a1 and student7a2@example.test. Headless Chrome at 375×812 (touch) and 1280×800, light and dark. Harness, images and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr7a-r4/` (not committed).

### Left-out images: passed

- 3 images (`diagram1–3.png`) then 3 more in a follow-up. The first reply has no notice (`notices: []`). The follow-up reply shows "Orbit read part of your files, not all of it." (`notices: ["files_partial"]`). After a reload and reopening the chat from the sidebar, the notice is still there. Checked on desktop light and phone dark.
- 2 images then 2 more (4 in all): no notice on either reply, before or after reopening. Checked on phone light and desktop dark.
- The notice is 16px, 9.3:1 in light and 10.6:1 in dark.

### Error after meta: passed

Same stub as round 3: the real meta line, then `{"t":"error","code":"orbit_call_failed"}`. Checked in a new chat (phone dark) and an existing chat (desktop light).
- "Orbit couldn't finish. Try again." shows, and the answer is marked "This answer didn't finish."
- No chip comes back: 0 chips. The file stays on the saved question.
- The resend POST carries no `attachmentIds`. After a reload, `extra.txt` shows once in the chat, not twice.

### Merged composer (Create image): passed

Checked on desktop light and dark, and phone light and dark.
- Tools → "Create image" (hint "Describe it and OpenAI makes it") shows the "Create image" chip, the "Describe an image" placeholder, the Create image send button and "Your description goes to OpenAI." Typing and then emptying the box keeps image mode.
- Add files is disabled, with "Turn off Create image to add files". A pasted file and a dropped file are each refused with "Turn off Create image to add files.", with 0 chips and the description "A labelled plant cell, é 🌱" kept.
- Double-clicking or double-tapping Create image sends exactly one `POST /api/images` and gets the demo reply "GPT Image 2.5 · demo". Afterwards the composer is back to normal ("Reply to Orbit…").
- In normal mode a file attaches. Create image is then disabled with "Remove the attached files first", and Send posts the file to `/api/orbit`.
- Files-only send works: Send is enabled with an empty box, posts `content: ""` with `attachmentIds`, and the reply cites "study-notes.txt, part 1".
- The Search suggestion shows for "What is the latest news on CRISPR today?" in normal mode, but not in image mode.
- Stop after the answer started (phone dark, new chat with a file): no extra POST. The text says "Stopped locally…", and the stopped answer shows "This answer didn't finish." There are 0 chips, and the follow-up is a single POST with no attachments.
- Keyboard: Shift+Tab from the box reaches "Don't create an image". The chip, the alert and the privacy line are 16px, at 9.29–18.64:1 in light and 9.98–17.95:1 in dark.

### Quick regression: passed

- **Privacy lines** (phone dark, desktop light):
  - An image or a text file → "One AI reads this: Grok 4.7 (xAI)."
  - A scan → "One AI reads this: Claude Sonnet 5.5 (Anthropic)."
  - The memory note shows, and the always-visible line is unchanged.
- **Another student's data:** B, using A's free file and A's chat:
  - Every GET and POST on `/api/orbit` → 404.
  - `POST /api/images` into A's chat → 404 `not_found`.
  - B's conversations, messages and files were 0 before and 0 after, and A's file is still unlinked.
- **Signed out:** every `/api/orbit` variant, `GET /api/conversations?provider=orbit` and `POST /api/images` → 401 `not_signed_in`.
- **Message limit:** 15,001 characters → 413, and 15,000 → 200.
- **Layout:** `scrollWidth` equals the viewport width in every run, so there is no sideways scroll.
- **Unit and route tests:** the Orbit files, image, tools, message-limit and material tests and `app/api/orbit/` → 11 files, 286 tests, all passed.

### Not checked in round 4

- Live models: whether the AI really follows the left-out-images note, and real image creation. Live model tests are not allowed on #146.
- Real operating-system drag and drop and a real screen reader (events were dispatched headlessly).
- Stop during a slow real stream. The demo stream finishes almost at once.

### Tests added in round 4

None. The fix commit's tests in `app/api/orbit/files-route.test.ts` and `components/orbit-files.test.tsx` cover the new behaviour.
