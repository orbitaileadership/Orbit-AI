# Student-tester report: feature/145-student-audit-5c

Commit `d394996`, worktree `/home/user/orbit-145-5c`. Date: 2026-12-21.

**4 bugs found** (all minor). One of them fails checklist item 7: the phone Export menu opens partly off screen.

## How it was tested

- **Harness.** Vite + Playwright, headed Google Chrome (`/usr/bin/google-chrome`) under `xvfb-run -a`. It mounts the real `ChatApp` (which includes the sidebar `FolderBrowser`) and the real `SettingsDialog`, with real Tailwind from `app/globals.css`. Every `/api/*` call is mocked with `page.route`. Sizes are 375×812 and 1280×800. It lives outside the repo in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/` (scripts `images.mjs`, `dup.mjs`, `settings.mjs`, `importzip.mjs`, `exportphone.mjs`, `folders.mjs`, `voice.mjs`, `voicebase.mjs`, `contrast.mjs`, plus screenshots).
- **Baseline.** A second build in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c-base/` swaps in `components/voice-mode.tsx` from `b14eb5a` to compare voice behaviour.
- **Accounts and data.** Synthetic account `student1@example.test`. All names, prompts and files are made up.
- **Environment.** Every command ran with provider keys, Supabase variables and `ORBIT_ADAPTIVE_ENABLED` unset, and `LIVE_MODELS=off`. There was no `next dev`, no database and no live model calls.
- **StrictMode.** The harness renders inside `<StrictMode>` by default, as `next dev` does. `?strict=0` gives production-like single effects. Both were checked where it matters.

## Results per item

| # | Item | Result |
|---|---|---|
| 1 | Images: offline gives plain text within 1 s, no stuck "Creating image…" | **PASS**. The error showed after 85–94 ms at both sizes: "Couldn't reach Orbit, so the image may not have been made. Check your connection and try again." It is `role=alert` and has Try again. |
| 1 | 500, 502, 402, 429, HTML body, empty body | **PASS**. Each shows its `errorText` with no spinner and no raw text. 500 and 502 show "GPT Image 2.5 didn't respond. Your chat is saved." 402 shows the budget text. 429 shows "That's a lot of messages in a minute…". HTML and empty bodies show "ChatGPT returned an unexpected error. Your chat is saved; try again shortly." |
| 1 | 401 goes to "/" | **PASS**. `router.replace("/")` and `refresh()` were called. The reply stays "Creating image…" in the harness because the router is stubbed; in the app the page navigates away. |
| 1 | Try again: 1 per click, 1 on double click, 0 without a click | **PASS**. Counts were 1, 2 and 3 POSTs at both sizes; no click for 1.5 s sent 0. |
| 1 | Retry after a 500 that returned a conversationId uses that id | **PASS**. Both retries sent `conversationId` `44444444-…0001` with the same prompt. |
| 1 | Try again only on the last failed image | **PASS**. With two failed images, there were 2 alerts and 1 Try again. |
| 1 | Composer works after each case | **PASS**. In all 8 cases at both sizes, a second prompt went through and the composer was never disabled. |
| 2 | Memory: double-click Add with a slow server | **PASS**. 1 POST and 1 row. Add showed "Adding…", disabled, `aria-busy=true`. |
| 2 | Memory: Enter three times; same-frame `click(); click(); requestSubmit()` | **PASS**. 1 POST each. |
| 2 | Failed Add keeps the text | **PASS** (500, offline, malformed 200, `too_many`). The text was kept, the message was plain ("Couldn't save that memory." or "You can keep up to 100 memories…"), Add was enabled again and a retry worked. |
| 2 | Delete: 404 keeps the row gone with no error; 500 and offline restore it with an error | **PASS** |
| 3 | Program edit kept across the Memory toggle | **PASS**. After returning, Program was still "BSc Edited Program — not saved ✨". |
| 3 | PUT body of the toggle | **PASS**. It held the saved `program` ("BSc Synthetic Studies") with only `memory_enabled: false` changed. A later Save sent the edit plus `memory_enabled: false`. |
| 3 | Failed toggle (500, offline) reverts | **PASS**. The checkbox went back to checked, "Couldn't save. Try again." showed, and the edit was kept. |
| 4 | Import a fake .zip | **PASS**. The message was "Couldn't read that .zip. Choose the export file from ChatGPT or Claude again." A zip with a corrupted entry gave "Couldn't read that file…". A zip without `conversations.json` still gave "No conversations.json…". A good zip still parsed. No library text or link appeared, and there was no sideways scroll. |
| 5 | Export on phone header | **FAIL (bug 1)**. Export is visible, the header doesn't overflow and there is no sideways scroll. The switcher (tapping Claude worked), the menu button and a Markdown download all work. But at 375 the menu spans x = −25…183, so 25 px is cut off on the left. The long folder name truncates; see bug 2. Desktop is fine: the menu spans 1056…1264. |
| 6 | Folders: `getByLabel('Name')` inside the open dialog with `FolderBrowser` mounted | **PASS**. 3 ProjectDialogs were mounted (Orbit's and ChatApp's sidebar browsers, plus the chat's). The ids were unique (`_r_3_-name`, `_r_6_-name`, `_r_b_-name`), every `label[for]` pointed inside its own dialog, and the in-dialog lookup resolved to exactly 1 field and could be filled. |
| 6 | TOOLS-8: rename, create and delete offline, in both places | **PASS**. In the chat dialog: "Couldn't save the folder. Check your connection and try again." and "Couldn't delete the folder. Check your connection and try again." In the sidebar: "Couldn't reach Orbit. Check your connection and try again." for create, rename and delete. "Failed to fetch" never appeared. Save worked once back online. |
| 7 | Voice: `getUserMedia` rejects, then resolves | **PASS** in the production-like build. Resume reached "Listening…", and so did the circle, including after a second rejection that showed the blocked text again. There was 1 live stream, and End or Escape stopped its track (live 0, stopped 1). A double Resume plus a circle tap during a 400 ms prompt made 1 `getUserMedia` call. There were 0 `/api/transcribe` calls. **But see bug 3** (dev/StrictMode only). |
| 7 | Focus on circle at open, Tab cycles inside, Escape ends without reaching other handlers | **PASS**. Focus started on the circle ("Talk" or "Done talking"). Tab went Done talking → Pause → End → Done talking…, and Shift+Tab cycled back the same way; focus never left the screen. Escape closed it, and a document-level keydown listener saw 0 Escape events. **Minor: see bug 4.** |
| 7 | Focus returns to the Voice button | **PASS** after both End and Escape. |
| 8 | Contrast ≥ 4.5:1, light and dark (ChatGPT theme, measured from computed colours) | **PASS** for new text. Image error and Try again: 6.04 / 7.05. Phone Export button: 6.58 / 7.77. Voice blocked text: 6.9 / 6.38. Disabled "Adding…": 4.87 / 5.95. Memory status and zip message: 8.75 / 9.44. Exception, older than this PR: the Export menu hint line ("Questions, answers, equations and sources") measures 3.23 / 4.08. It uses `text-ink-subtle` on `bg-composer`, which is the theme token `--ink-subtle: #8f8f8f`. It is now also on phone. |
| 9 | `npx vitest run app/api/memories app/api/images app/api/conversations app/api/chat lib/import components/project-dialog components/settings` | **PASS**. 11 files, 137 tests passed. |

## Bugs

### 1. Phone Export menu opens 25 px off the left edge (minor; fails item 7)

- **Where:** a provider chat header at 375×812, `app/chat/chat-app.tsx:1651-1653` (`<ExportMenu … align="right" />`) and `components/export-menu.tsx:32` (`min-w-52`, `right-0`).
- **Steps:**
  1. Open the ChatGPT app on a phone (375 wide).
  2. Open a chat that has an answer.
  3. Tap Export in the header.
- **Expected:** the whole menu is on screen.
- **Actual:** the menu is 208 px wide, right-aligned to an Export button whose right edge is at x = 183, so it spans x = −25…183. The first letters of "Whole chat as Markdown", "Questions, answers…" and "(.docx)" are cut off. The items can still be tapped. This is the same with no folder, a short folder name or a long one. There's no page sideways scroll, because it overflows to the left. Screenshot: `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/export-long-375.png`.
- **Hint:** on phones, use `align="left"` (94 + 208 = 302 < 375) or cap the width (`max-w-[calc(100vw-2rem)]`).

### 2. Phone folder chip shrinks to the icon only; the folder name disappears (minor; regression from showing Export on phone)

- **Where:** the provider chat header at 375×812, `app/chat/chat-app.tsx:1642-1648`.
- **Steps:**
  1. On a phone, open a chat that is in a folder named "Chem 101".
  2. Make sure the chat has an answer, so Export shows.
- **Expected:** the chip shows a truncated folder name, as the checklist says: "A long folder name truncates".
- **Actual:** the chip is 36 px wide and shows only the folder icon, even for a short name like "Chem 101". Export (89 px) and the app switcher (168 px) take the rest of the row. The name is still in the DOM for screen readers, and the chip still opens folder settings. Desktop shows the name. Screenshot: `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/export-short-375-header.png`.

### 3. In `next dev` (React StrictMode), Voice always opens as "Microphone access was blocked" even when the mic is allowed (minor; dev only; regression)

- **Where:** `components/voice-mode.tsx:153-166` (`openMic`, `micOpening.current ??= …`) and the open effect at `:221-236`.
- **Steps:**
  1. Run the app under StrictMode (`npm run dev`, or the harness with `?strict=1`) with the mic allowed.
  2. Open a provider chat.
  3. Tap Voice conversation.
- **Expected:** "Listening…".
- **Actual:** "Paused | Microphone access was blocked. Allow it in your browser's site settings, then try again." The cause is StrictMode's mount, unmount and mount. The first mount's `l1.open()` promise is kept in `micOpening.current`, and the cleanup never clears it. The second mount's `openMic()` reuses that promise, which resolves `false` because `listener.current !== l1`. `getUserMedia` is called only once, and Resume then works.
  - At `b14eb5a`, the same StrictMode run reaches "Listening…" (2 `getUserMedia` calls).
  - The production-like run (`?strict=0`) reaches "Listening…" with this PR.
  - Production builds are therefore fine. But anyone testing locally sees a false "blocked" message every time.
- **Evidence:** `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/voicebase.mjs` output:
  ```
  PR d394996 strict=1 Paused | | Microphone access was blocked… gum calls 1
  PR d394996 strict=0 Listening… gum calls 1
  BASE b14eb5a strict=1 Listening… gum calls 2
  BASE b14eb5a strict=0 Listening… gum calls 1
  ```
- **Hint:** set `micOpening.current = null` in the effect cleanup, or keep the in-flight promise only for the listener that started it.

### 4. Pressing Resume while the mic prompt is slow drops keyboard focus to `<body>` (minor, accessibility)

- **Where:** `components/voice-mode.tsx:373` (Resume is `disabled={phase === "starting"}`) and `resume()` (`go("starting")`).
- **Steps:**
  1. Open Voice with the mic blocked.
  2. Allow it, so the browser's answer takes a moment.
  3. Activate Resume.
- **Expected:** focus stays on a control inside the voice screen.
- **Actual:** Resume becomes disabled during "Starting…", and `document.activeElement` becomes `BODY`. The next Tab is pulled back to the first control by the trap, so focus doesn't escape. A screen-reader user loses their place, though. This was seen at both sizes with a 400 ms `getUserMedia`.

## Updater decision: image Try again resends the same prompt

**Seen:** yes, by reasoning and on screen. `app/api/images/route.ts` saves the user message right after the conversation exists, before the gates. So a 402, 429, 502 or 503, or a 500 from the image upload, leaves the prompt saved with no answer. Try again posts the prompt again, which saves a second copy. After an offline failure the first prompt may or may not have been saved.

The client removes the failed reply and keeps one prompt bubble, so the live screen looks right. After a reload, the harness rendered the saved history (user P, user P, image) as **two identical prompt bubbles stacked**, followed by one image. Screenshot: `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/dup-reload-375.png`.

**How bad:**
- It is cosmetic: it looks like an accidental double send.
- No data is lost, there is no extra charge (the failed attempt either never reserved or settled at 0), and the model history just has a repeated user turn.
- It is not a regression: before this PR the student had to retype the prompt, which made the same duplicate.
- It is acceptable for this PR. A clean fix would be a server-side retry that reuses the last unanswered user message, as text retry does. That touches `/api/images`, a billing route that needs human review, so it should be a separate item.

## Notes (older than this PR, out of scope)

- **Image `save_failed` text.** It falls through to "GPT Image 2.5 didn't respond. Your chat is saved." This can be wrong both ways:
  - If the conversation insert failed, nothing was saved.
  - If the upload failed after `settle`, the image was made and charged but isn't shown.
- **ChatGPT theme `--ink-subtle` contrast.** It is #8f8f8f in light, and is below 4.5:1 on white or composer backgrounds (Export menu hints measure 3.23). This is a token issue, not new text.

## Awaiting staging

- **Two real accounts against real RLS:** `DELETE /api/memories/:id` with B's id, and `POST /api/images`, `POST /api/chat` and `PATCH /api/conversations/:id` with B's folder or course. Each should give 404 with nothing written. Here these are covered only by vitest with the fake Supabase.
- **A real server (`next build && next start` or Vercel preview):** signed-out 401s on the five routes, 401 → "/" navigation for images, and real folder CRUD offline.
- **Real mic permission prompts** on iOS Safari and Android Chrome, both blocked then allowed in site settings: Resume or the circle should reach Listening without reopening the screen. Also check that the track is released (the mic indicator turns off) on End and Escape.
- **A real Word (.docx) export download on a phone.** Markdown was checked here.
- **A real ChatGPT or Claude export .zip.** Only synthetic zips were used here.

## Not checked

- **Live image generation:** needs live models, which this feature doesn't allow. Demo or mocked replies only.
- **The real Next.js router and server rendering:** stubbed in the harness.

## Test files added or changed

None. The bugs above are UI behaviour in the browser, and the repo's vitest setup has no DOM library. Evidence is the harness output and screenshots listed above.

## Round 2: re-check at `435cc2c` (2026-12-21)

**No bugs found.** All four round-1 bugs are fixed.

**Setup.** I rebuilt the harness from the worktree at `435cc2c`, with the same rules and environment prefix as round 1. The harness is in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/` (`r2header.mjs`, `r2misc.mjs`, plus re-runs of `voice.mjs` and `voicebase.mjs`). I checked these widths:
- 375×812
- 640, 700 and 767 (all ×812)
- 1280×800

### Round-1 bugs

| Bug | Result |
|---|---|
| 1. Phone Export menu off screen | **Fixed.** Below 640 px, Export is a 32×32 icon button (`aria-label="Export"`, keyboard focusable). Its menu opens rightwards at x = 151…359 at 375, so it is fully on screen. From 640 to 1280 the labelled button is kept, and its menu stays on screen: 240…448 at 640, 300…508 at 700, 367…575 at 767, 1056…1264 at 1280. The Markdown download worked at every width. |
| 2. Folder chip icon only | **Fixed.** The chip is 93 px at 375 and shows "Che…" for "Chem 101" in all four themes. From 640 up, "Chem 101" shows in full (118 px). A long name truncates at 301 / 361 / 428 px (640 / 700 / 767) and shows in full at 1280. |
| 3. StrictMode false "blocked" | **Fixed.** Under StrictMode, voice opens to "Listening…": 2 `getUserMedia` calls, 1 live stream, the first stream released. Without StrictMode: 1 call. In both, End or Escape leaves 0 live tracks. |
| 4. Resume drops focus to `<body>` | **Fixed.** After a double Resume plus a circle tap during a 400 ms mic prompt, focus stays on the voice screen's Pause/Resume button (`aria-disabled` while starting). There is 1 new mic request. Tab and Shift+Tab never leave the screen. |

### Phone header in other themes (Claude, Gemini, Grok, plus ChatGPT)

- **Layout.** At 375, 640, 700 and 767, with a short and a long folder name, the header never overflows and the page never scrolls sideways.
- **Controls.** Tapping another app in the switcher worked (`aria-pressed=true`), and the menu button opened the drawer.
- **Contrast at 375** (same value for the chip text and the compact Export icon):

  | Theme | Light | Dark |
  |---|---|---|
  | ChatGPT | 6.58 | 7.77 |
  | Claude | 6.26 | 8.31 |
  | Gemini | 8.94 | 10.9 |
  | Grok | 6.52 | 7.24 |

- **Screenshot:** `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5c/r2-hdr-short-375-all.png`.

**Is "Che…" readable enough?**
- It is not a bug against the checklist: the name truncates and doesn't vanish, it's tappable, and the full name is in folder settings and in the accessible name.
- It is weak on a 375 phone. Three letters can't tell "Chem 101" from "Chem 102". The app switcher's 168 px is what squeezes it.
- I'd accept it for this PR. If it should improve later, give the chip `flex-1` to take the space between the menu button and Export (about 100 px, roughly "Chem 1…"), or show the name as a line under the header. Either is #146 header work, not a 5c blocker.

### Image `save_failed` text

At both sizes, with and without a `conversationId` in the body, the text is: "The image couldn't be saved, so it may not show in this chat. Reopen the chat to check, or try again."
- It is `role=alert`, with Try again and no spinner, at 6.04:1 contrast.
- It no longer claims the chat or image was saved, and doesn't say nothing was charged.
- Small nit, not a bug: when the conversation itself couldn't be created, there is no chat to "reopen". And if the upload failed after `settle`, Try again pays for a second image. The text doesn't warn about that, but the checklist doesn't require it.

### Short regression pass (375 and 1280)

- **Images, offline then one Try again.** The offline text showed with no "Creating image…" left. One click sent 1 more POST (2 in total), the demo image appeared, the error cleared and the composer was enabled.
- **Memory, double-click Add** (400 ms server): 1 POST, 1 row.
- **Voice, reject then Resume:** "Microphone access was blocked…" → "Listening…" with 1 live stream, and 0 after End. Reject, then the circle (blocked again), then the circle again reaches Listening. Focus starts on the circle. Escape reached no other handler (0 document-level events) and focus returned to the Voice button. 0 `/api/transcribe` calls.
- **vitest subset:** 11 files, 137 tests passed.
- **Page errors:** none in any run.

### Still awaiting staging

Same list as round 1: real RLS with two accounts, a real server, and real mic permission on iOS Safari and Android Chrome.

### Test files

None added or changed.
