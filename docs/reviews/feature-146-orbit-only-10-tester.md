# Student-tester round 1: feature/146-orbit-only-10 (#146 PR 10)

6 bugs found (1 major, 5 minor).

Part of #146. Tested at HEAD `911d298`, 2026-12-22. `LIVE_MODELS` off, provider keys unset (`safe-env.sh`), no paid call, synthetic data only (`student1@example.test`).

## How it was tested

- **Local Supabase: did not get to run.** Docker Hub pulls worked this time, but `ghcr.io` blobs were refused by the network proxy (`pkg-containers.githubusercontent.com`), and Docker's disk use reached 9.5 GB while the database was still initialising, past the 6 GB limit. I stopped `supabase start`, ran `supabase stop --no-backup`, removed every container, image and volume (`docker system prune -af --volumes`, 8.3 GB reclaimed), stopped `dockerd` and deleted `/var/lib/docker`. No `.env.local` was written.
- **Browser instead:** a scratch harness outside the repo (`/tmp/claude-0/s/782726663303/scratchpad/test10/harness/`) bundled the real `StudentApp` (Orbit, the old-chat screen, Settings) with Vite and the real `app/globals.css`, with `fetch` stubbed to return synthetic rows: an Orbit chat, one old chat each from ChatGPT, Claude, Gemini and Grok, a Claude chat in a folder, a ChatGPT chat with saved Wolfram and Python steps, a Gemini quiz chat in a course, and an archived Grok chat. The stub answers `/api/chat`, `/api/images` (non-Orbit), `/api/import` (non-Orbit) and `PATCH modelId` with 403 `single_ai_chats_off`, the way the server does. Headless Chrome was driven over CDP at 375×812 and 1280×800 (plus 768×800 for bug 1), light and dark, with the switch off and on. Screenshots and scripts are in `/tmp/claude-0/s/782726663303/scratchpad/test10/`, not committed.
- Route-level behaviour (refusals, signed-out 401, another student's IDs) was checked by reading the routes and running the updater's tests: `components/single-ai-off.test.tsx`, `app/api/single-ai-chats.test.ts`, `app/page.single-ai.test.tsx`, `app/chat/single-ai.test.ts` and `config/orbit-single-ai.test.ts` (5 files, 60 tests, all pass).

## What worked

- Switch off: there's no rail, switcher or picker. Older chats lists all 7 old chats with the AI's name (each row is 60px high and has a name like "Claude: lab report review, older Claude chat"). Each one opens read-only, including the Wolfram/Python steps (shown with no Run again), the quiz chat and the folder chat. The screen has Export, Copy, Read aloud and Download, one line "This is an older ChatGPT chat. It's read-only now." and a 44px "New chat in Orbit" button. That button puts focus in "Message Orbit". Tab order on the old-chat screen has no dead or invisible stop at either size.
- Ctrl+K on the old-chat screen opens Orbit's Search chats. It lists old chats, and picking one opens it read-only. Ctrl+Shift+O opens a new Orbit chat with focus in the message box.
- Rename (with emoji and accents), move to a folder, archive, restore from Archived chats (which now lists old chats too) and delete all work from the Older chats row menu. The list updates without a reload, and a deleted chat is gone from Search. When offline, archive and delete show "Could not … this chat. Check your connection and try again." and keep the row, and a retry after reconnecting works.
- Settings → Import has no "Put them in" choice. A synthetic one-chat ChatGPT export imported with `provider: "orbit"` and showed "Imported 1 chat into Orbit." Billing lists "Monthly AI usage for Orbit, which uses AIs from OpenAI, Anthropic, Google and xAI".
- A stale tab (client switch on, server off) that sends in a Claude chat shows "This older chat is read-only now, so your message wasn't sent and nothing was charged. Start a new chat in Orbit to keep going." There's no Try again and no reload.
- Switch on: the rail, the switcher, the Claude composer and model label are back, and there's no Older chats section and no `provider=older` request.
- No page scrolls sideways at 375 or 1280. No visible text on the old-chat screen or in the Older chats list is under 4.5:1 in light or dark. The one hit was the greeting's gradient text, which the script can't measure. The focus ring is the global 2px brand outline.

## Bugs

### 1. Major: no Settings or Sign out button on a computer with the switch off

- **Where:** Orbit at 1280×800 and 768×800 (any width at the `md` breakpoint or wider), light and dark. `components/orbit-chat.tsx:1682` (the account menu was passed only to `AppRail`, which is no longer rendered) and `:1748` (the only other account menu is wrapped in `md:hidden`).
- **Steps:**
  1. Load the app with `SINGLE_AI_CHATS_ENABLED` unset and `ORBIT_MODE_ENABLED=on`.
  2. On a computer-sized window, look for the account button ("Account and settings" / the email) to open Settings or sign out.
- **Expected:** an account button with Settings and Sign out, as with the switch on (the rail's "Account and settings").
- **Actual:** no account button anywhere on screen. The visible controls are New chat, Search chats, Archived chats, Courses, folders, chats, Older chats, Usage & limits, the composer and starters. The only way in is the unrelated "Usage & limits" link, which opens Settings, then the Account tab, then Sign out. A student who wants to sign out on a shared computer won't find it. The phone sidebar still has the account row.
- **Test:** `components/single-ai-off.tester.test.tsx`, "is still reachable on a computer with the switch off, not only in the phone sidebar". It fails now: with the switch off, the only account menu in the markup sits in `class="border-t border-line px-3 py-2 md:hidden"`.

### 2. Minor: an old chat that fails to load looks like an empty chat, with no retry

- **Where:** the old-chat screen, 375×812 and 1280×800. `app/chat/chat-app.tsx` message loader (about line 518) and the empty-state branch (about line 1757).
- **Steps:**
  1. Switch off. Go offline (or make `GET /api/conversations/:id` fail).
  2. Open "Gemini quiz: Unit 2" (an old chat in a course) from Older chats.
- **Expected:** a lasting message that the chat couldn't load, with a way to try again in place.
- **Actual:** the screen shows the title, a course card stuck on "CALC 1000 Loading files…" that invites "Add lecture slides, readings or assignment specs and every chat in this course can quote them by page.", and the read-only line. The only error is a toast, "Could not open this chat. Reopen it to try again.", which disappears. A student can think their old history is gone. To reopen, they must press "New chat in Orbit" (see bug 3) and pick the chat again. That does work once online.
- **Test:** none (needs a DOM test environment). Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/test10/p-offline-open-old.png`.

### 3. Minor: "New chat in Orbit" is the only way out of an old chat, and it drops the Orbit chat you were in

- **Where:** the old-chat screen, both sizes. `app/chat/chat-app.tsx` `newOrbitChat` and `components/orbit-chat.tsx` `answerRequest`, which calls `newChat()`.
- **Steps:**
  1. Open an Orbit chat and attach a file in its composer.
  2. Open an old chat from Older chats.
  3. Press "New chat in Orbit" to go back.
- **Expected:** a way back to where you were. Reading several old chats shouldn't throw away the open Orbit chat.
- **Actual:** Orbit opens a new empty chat. The chat you had open is closed and the pending attachments are cleared (`newChat` calls `setFiles([])`). The typed draft stays. On a computer the whole Orbit sidebar disappears while an old chat is open, so each further old chat takes two clicks and the Orbit place is lost every time. Checklist item 12 asks for a single control, so this may be intended. It's noted as friction for the reviewer to decide on.

### 4. Minor: focus is lost when an old chat opens

- **Where:** both sizes, opening from Older chats or Search chats.
- **Steps:** with the keyboard, Tab to an Older chats row and press Enter.
- **Expected:** focus moves to the old chat (for example its title) so a screen reader announces it.
- **Actual:** `document.activeElement` is `<body>`. The next Tab reaches Export, so there's no dead stop, but nothing is announced.

### 5. Minor: only the newest 200 old chats can be reached

- **Where:** `app/api/conversations/route.ts` (`provider=older` uses the same `range(offset, offset + 199)`) and `components/orbit-chat.tsx` `refresh`, which loads one page with no "Load more".
- **Steps:** a student with more than 200 non-Orbit, non-archived chats across the four AIs opens Older chats or Search chats.
- **Expected:** every old chat can be found (checklist item 9).
- **Actual:** before this PR, each AI listed its own newest 200. Now all four share one list of 200, so older chats are reachable only by archiving and restoring them. Found by reading the code; not reproduced with 200 or more rows.

### 6. Minor: Search and Archived chats don't say which AI an old chat came from

- **Where:** Search chats (`components/search-chats.tsx`, fed by Orbit with old chats) and Archived chats (`provider="all"`), both sizes.
- **Actual:** rows show only the title and date (Search) or the title (Archived). Orbit chats and old read-only chats look the same, so a student can't tell which will open read-only. The Older chats sidebar does name the AI.

## Observations (not counted)

- A stale tab with a separate AI picked in a course quiz gets 403, `courseFetch` treats it as signed out, and the app reloads `/` with no explanation. This matches the handoff's known risk, and the reload lands in the correct state.
- With the switch off, the hidden ChatApp still loads `/api/conversations?provider=openai` and `/api/projects?provider=openai` 4 times, and the first old ChatGPT chat's full messages 3 times, on every app load. Main does the same with the switch on, so it's left unchanged here, but with the switch off nothing uses the result.
- "Open menu" in the phone header is 26×26, and the answer-row Copy, Read aloud and Download buttons are 32×32. Both are unchanged from main.

## Not checked

- **Anything against a real database or server:** local Supabase didn't start (blocked `ghcr.io` blobs, and Docker disk use went past the limit), so I couldn't check signed-out pages in a browser, the real routes, RLS, or a second synthetic student through the UI. The route tests cover signed-out 401, refusal before lookup with another student's ID, and owner filters on `older`/`all`.
- **Course workspace screens in a browser** (quiz without a picker, "Start in Orbit", assignment "Get started", opening an old saved quiz): there were no course fixtures in the harness. I checked them only through the updater's render tests and by reading `launchFor`.
- **Orbit's own chat transcript** in the harness: my stub didn't match Orbit's message shape. Provider logos show as broken images in the screenshots because the harness doesn't serve `/public`.
- **Anything that needs live models:** not run.

## Test files added

- `components/single-ai-off.tester.test.tsx` (fails on bug 1, by design).

---

# Round 2 (HEAD `952c232`, 2026-12-22)

4 bugs found (all minor). Round 1 bugs 1 to 5 are fixed. Bug 6 is a follow-up, so I didn't retest it.

## How it was tested

- I rebuilt the same Vite and headless Chrome harness from `/tmp/claude-0/s/782726663303/scratchpad/test10/harness/` against `952c232`. Nothing from it is committed. I didn't retry Supabase.
- I added three things to the stub:
  - paging for `provider=older`, using `offset` and 200 rows a page;
  - `&many=1`, which adds 250 synthetic old chats, for 257 in all;
  - an `/api/orbit?conversationId=` read.
- I also replaced the browser storage client with a stub, so an Orbit file attach finishes and shows a pending file (`lab-notes.txt`, synthetic).
- I ran 375×812, 768×800 and 1280×800, in light and dark, with the switch off, plus a spot check with the switch on. `LIVE_MODELS` stayed off and no paid call was made.
- The PR's tests pass: 4 files, 66 tests, including `components/single-ai-off.tester.test.tsx`, which now passes.

## Fixes confirmed

- **Bug 1:** the account menu ("student1@example.test", with Settings, Send feedback and Sign out) shows at 768 and 1280, including beside an open old chat. On a phone it's in the menu.
- **Bug 2:** offline, an old chat shows "Couldn't load this chat. Your chat is still saved." with a 44px "Try again". Contrast passes in light and dark.
  - Try again while still offline keeps the alert.
  - Online, Try again loads the chat and the alert goes away.
  - The course card above it still says "Loading files…", but the alert makes the state clear.
- **Bug 3:** "Back to Orbit" returns to the same Orbit chat. Its draft ("My draft about pH 🧪 é") and pending file (`lab-notes.txt`) are both kept, and focus goes to "Message Orbit". This held at all three sizes, light and dark.
  - Clicking the same Orbit chat in the sidebar while an old chat shows (768 and 1280) brings Orbit back with no request and nothing lost.
  - At 768 and 1280 the Orbit sidebar stays beside the old chat, and the open old chat is highlighted.
  - On a phone the old chat covers the screen, and Back to Orbit is the way out.
- **Bug 4:** opening an old chat from Older chats or Search puts focus on its title heading.
- **Bug 5:** with 257 old chats, 200 show, then "Load more" brings the list to 257 rows, all different, and the button goes away. Search finds "Bulk old chat 249", which came from page 2, and Enter opens it.
- **Other checks:**
  - Archiving or deleting the open old chat from the sidebar brings Orbit back and removes the row.
  - Search chats, Archived chats, Usage & limits (Settings) and Courses all work from the sidebar beside an old chat. Escape from the sidebar's Search returns to the old chat with focus on its title.
  - Opening the same row twice in a row, and switching fast between ChatGPT, Claude and Grok (400 ms server delay), ends on Grok's title, content and read-only line.
  - Orbit's composer can't be reached while an old chat is open.
  - Nothing scrolls sideways at any size. The old-chat screen has no text under 4.5:1.
- **Switch on:** unchanged. The rail and switcher are there, the Claude composer and model label work, and nothing is fetched for older chats. A stale tab still shows the read-only refusal text.

## Bugs

### R2-1. Minor: renaming the open old chat leaves its old title on screen and in exports

- **Where:** the old-chat screen at 768 and 1280, where the sidebar is beside it. `app/chat/chat-app.tsx`: the header `h1` and `chatOptions` (about line 361, `active?.title`) read ChatApp's own copy of the chat. Orbit's rename (`components/orbit-chat.tsx` `renameChat`) only updates Orbit's lists.
- **Steps:**
  1. Switch off, 1280×800. Open "Claude: lab report review" from Older chats.
  2. In the sidebar, open its options, choose Rename, type "Claude renamed while open" and press Enter.
- **Expected:** the header (and Export's file name and heading) show the new name.
- **Actual:**
  - The sidebar row and the server have "Claude renamed while open".
  - The open chat's header still says "Claude: lab report review".
  - Export → Whole chat uses the old title for its file name and heading.
  - Opening the chat again shows the new name.
- Moving the open old chat probably leaves the header's folder chip stale the same way. I didn't run that.

### R2-2. Minor: Ctrl+Shift+O from an old chat doesn't put focus in the message box when Orbit had a chat open

- **Where:** 1280×800 and 375×812. The ChatApp shortcut handler, then Orbit's `answerRequest` ("new"), which calls `newChat()` and then focuses `messageBox` in `requestAnimationFrame` (`components/orbit-chat.tsx`, about line 1603).
- **Steps:**
  1. Open an Orbit chat.
  2. Open an old chat.
  3. Press Ctrl+Shift+O.
- **Expected:** a new Orbit chat with focus in "Message Orbit", as the handoff and checklist item 12 describe.
- **Actual:** the new chat opens, but focus is on `<body>`. It works when Orbit had no chat open. My guess is that the open-chat composer is swapped for the empty-chat one after the focus call. The draft text also carries into the new chat, which is how Orbit's New chat already behaves.

### R2-3. Minor: Ctrl+K from an old chat closes the old chat

- **Where:** both sizes.
- **Steps:**
  1. Open an old chat.
  2. Press Ctrl+K.
  3. Press Escape.
- **Expected:** the same as the sidebar's Search chats button beside an old chat, which keeps the old chat and, after Escape, puts focus back on its title.
- **Actual:**
  - The keyboard path switches to Orbit first (`setOrbitMode(true)` in the ChatApp key handler).
  - After Escape the old chat is gone, Orbit shows, and focus is on `<body>`.

### R2-4. Minor: on a phone, Tab goes through Orbit's hidden sidebar behind an open old chat

- **Where:** 375×812. Orbit's closed phone sidebar (`components/orbit-chat.tsx`, the `aside` with `-translate-x-full`) stays focusable.
- **Steps:**
  1. Open an old chat on a phone.
  2. Press Tab past "Back to Orbit".
- **Expected:** Tab stays on what's visible.
- **Actual:** after the 7 visible controls, the next 32 Tab stops are Orbit sidebar buttons that are off-screen and covered by the old chat, such as "New chat", the Older chats rows, "Usage & limits" and the account menu. Pressing Enter on one acts unseen.
- The same off-screen stops exist on main's Orbit home screen on a phone (12 of the first 12 stops in my baseline), so the pattern is older than this PR. The new layer makes it worse, because they now sit behind a full-screen read-only chat.

## Observations (not counted)

- A synchronous double click on "Load more" sends `offset=200` twice. The guard is React state, which hasn't updated yet. `addOlderPage` removes the duplicates, so the rows stay unique. A real double tap usually sees the button already disabled.
- After archiving or deleting the open old chat from the sidebar, Orbit shows again but focus goes to `<body>`.

## Not checked

The same limits as round 1 apply: no database or server, course screens only through tests, and no live models.

## Test files added or changed in round 2

None. These bugs need a DOM test environment to pin.

---

# Round 3 (HEAD `790df3f`, 2026-12-22)

2 bugs found (both minor). The round 2 fixes for R2-1 (header and Export), R2-2 (Ctrl+Shift+O), R2-3 and R2-4 work. Focus after archiving or deleting the open old chat, which was part of the R2-2 fix, does not.

## How it was tested

- I rebuilt the same Vite and headless Chrome harness against `790df3f`, outside the repo. I didn't use Supabase.
- I ran 375×812, 768×800 and 1280×800, in light and dark, with the switch off, plus a spot check with the switch on.
- `LIVE_MODELS` stayed off and no paid call was made.

## Fixes confirmed

- **R2-4:** on a phone with an old chat open, Orbit's closed sidebar is `visibility: hidden`. Tab goes Export, Copy, Copy code, Copy, Read aloud, Download, Back to Orbit, then wraps, with no hidden stops.
  - After Back to Orbit and opening the menu, the sidebar is visible and on screen, and the Older chats rows and the account menu can be reached.
  - Ctrl+Shift+O followed by the menu also shows the sidebar. The `invisible` class was never seen on an open sidebar.
  - The old-chat screen has no menu button of its own on a phone; Back to Orbit is the way to the sidebar.
- **R2-1:** renaming the open old chat to "Claude renamed ✨ é" updates the header straight away. Export → Whole chat as Markdown saves `claude-renamed-é.md`.
  - Moving the open chat into a course (CALC 1000) or a folder updates the folder chip for an old ChatGPT chat. The exception is bug R3-2.
- **R2-3:** Ctrl+K opens Search over the old chat, and Escape returns focus to the old chat's title, at every size.
- **R2-2:** Ctrl+Shift+O from an old chat, with an Orbit chat open, puts focus in "Message Orbit" at every size.
- **Round 2 checks:**
  - Back to Orbit keeps the draft and pending file and focuses the message box at 1280 and 375.
  - Load more reaches 257 unique rows, and Search opens a page-2 chat.
  - The offline alert with Try again works.
  - The account menu shows at 768 and 1280.
  - Nothing scrolls sideways, and there are no errors in the console.
- **Switch on:** unchanged. The rail and switcher are back, Older chats is not loaded, and the Claude composer works.

## Bugs

### R3-1. Minor: focus still falls to `<body>` after archiving or deleting the open old chat

- **Where:** 768×800 and 1280×800, light and dark. On a phone the sidebar can't be opened over an old chat, so this doesn't apply there.
- **Cause:** `components/orbit-chat.tsx` `archiveChat` and `deleteChat` call `setBoxFocus` while `loading` is still true. The message box is `disabled={busy||loading}` (about line 1673), so the focus effect's `focus()` call has no effect, and nothing tries again once `loading` goes false.
- **Steps:**
  1. Switch off, 1280×800.
  2. Open "ChatGPT: essay outline 🌍 français" from Older chats.
  3. In the sidebar, open its options and choose Archive. Or do the same with Delete on another old chat.
- **Expected:** Orbit shows again with focus in "Message Orbit", as the fix round 2 notes say.
- **Actual:** Orbit shows and the row is removed, but `document.activeElement` is `<body>`. This happened every time, after 900 ms.

### R3-2. Minor: no folder chip for an old Claude, Gemini or Grok chat in a standalone folder

- **Where:** the old-chat header at 768 and 1280. `app/chat/chat-app.tsx` finds `activeProject` in `projects[provider]` (about lines 363-364). Folder lists are loaded only for the app ChatApp starts with (`openai` unless another app was saved), and `openOlder` sets `convs[p]`, so the per-app loader never runs for the old chat's app.
- **Steps:**
  1. Switch off, with no saved app, so the hidden screen starts on ChatGPT.
  2. Open "Claude chat in my folder", an old Claude chat that is already in "My folder".
  3. Or: open "Claude: lab report review" and use the sidebar menu to move it to "My folder".
- **Expected:** the header shows the "My folder" chip, as it does for an old ChatGPT chat moved to the same folder.
- **Actual:** no chip, before or after reopening.
  - A ChatGPT old chat moved to "My folder" shows the chip.
  - A Grok old chat moved to the course "CALC 1000" shows the course chip, because courses are a separate list.
  - Nothing is lost: the move is saved and the Older chats row is updated. Only the header chip, and the folder dialog it opens, are missing.
  - This existed in round 1 too (`openOlder` was the same then). I found it only in this round, when testing the move.

## Not checked

The same limits as rounds 1 and 2 apply: no database or server, course screens only through tests, and no live models.

## Test files added or changed in round 3

None. Both bugs need a DOM test environment to pin.

---

# Round 4 (HEAD `5c351ba`, 2026-12-22)

No bugs found. The R3-1 and R3-2 fixes work, and the regression pass found no regressions.

## How it was tested

- I rebuilt the same Vite and headless Chrome harness outside the repo against `5c351ba`. I didn't use Supabase.
- I added three things to the stub:
  - an old Gemini chat and an old Grok chat in the standalone folder "My folder", next to the Claude one;
  - a switch that makes `/api/projects` fail like a network error;
  - an `/api/orbit` send that streams for 3 seconds, so an Orbit turn is running.
- Sizes and themes: 768×800 and 1280×800, light and dark, with the switch off. For the regression pass I added 375×812 and a spot check with the switch on.
- `LIVE_MODELS` stayed off and no paid call was made.
- The PR's tests pass: 4 files, 73 tests.

## Results

- **R3-1 (focus after archiving or deleting the open old chat):** I ran this with a 500 ms server delay. It passed at 768 and 1280, light and dark:
  - While the archive is still loading, focus stays on the old chat's title.
  - Once loading ends, focus is in "Message Orbit". The same happens after deleting the open old chat.
- **R3-2 (folder chip):** the old Claude, Gemini and Grok chats in "My folder" each show the "My folder" chip.
  - Each app's folders are read exactly once (`/api/projects?provider=anthropic`, `google` and `xai`).
  - Moving the open old Claude chat into "My folder" now shows the chip. It was missing in round 3.
- **Folders read fails:** "Gemini chat in my folder" opens with its messages and no chip. There's one `/api/projects?provider=google` request, and none more after reopening it and opening another old Gemini chat. No console errors.
- **Archive while an Orbit turn is streaming:** this can't be reached through the screen.
  - While a turn runs, the Older chats rows and their option menus are disabled. Clicking a row opens nothing, and there's no Archive item.
  - So the open old chat can't be archived during a turn.
  - When the turn ended, focus didn't jump (it stayed on `<body>`, where I left it). No console errors.
- **Regression pass:** everything below passed. No page scrolls sideways at any size.
  - **Phone Tab:** with an old chat open, Tab reaches only the old chat's controls (Export, Copy, Copy code, Copy, Read aloud, Download, Back to Orbit) and wraps. After Back to Orbit, the menu shows the sidebar on screen with the Older chats rows and the account menu.
  - **Rename and move:** renaming the open old chat updates the header straight away, and Export saves `claude-renamed-é.md`. Moving it into "My folder" shows the chip.
  - **Shortcuts:** Ctrl+K opens Search over the old chat, and Escape returns focus to its title. Ctrl+Shift+O with an Orbit chat open puts focus in "Message Orbit", at 1280 and 375.
  - **Back to Orbit:** it keeps the draft ("My draft about pH 🧪 é") and the pending file `lab-notes.txt`, at 1280 and at 375 dark.
  - **Load more:** with 259 old chats (the two new folder chats included), the list reaches 259 unique rows. Search opens "Bulk old chat 249" from page 2.
  - **Offline:** the alert stays while still offline. Online, Try again loads the chat.
  - **Account menu:** it shows at 768 and 1280, and in the menu on a phone.
  - **Contrast:** no old-chat or sidebar text under 4.5:1 at 375.
- **Switch on:** unchanged. The rail and switcher are back, and no older chats are loaded.

## Observation (not counted, same as round 2)

- A very fast double click on Load more still sends `offset=200` twice. The rows stay unique.

## Not checked

The same limits as earlier rounds apply: no database or server, course screens only through tests, and no live models.

## Test files added or changed in round 4

None.

---

# Round 5 (HEAD `af8fb1f`, 2026-12-22)

No bugs found. The fixes for the second-model review work, and the regression pass over round 4 found no regressions.

## How it was tested

- I rebuilt the same Vite and headless Chrome harness outside the repo against `af8fb1f`. I didn't use Supabase.
- I added four things to the stub:
  - an attached file `synthetic-lab-notes.pdf` on the old "ChatGPT with Wolfram step" chat, whose preview answers "This synthetic file has no preview.";
  - 120 messages and `summarized: true` on the old Gemini calculus chat;
  - `&olderdown=1`, which makes the first `provider=older` read fail like a network error;
  - the earlier round 4 additions.
- Sizes and themes: 768×800 and 1280×800 in light and dark, plus 375×812 in light and dark, with the switch off, and a spot check with the switch on.
- `LIVE_MODELS` stayed off and no paid call was made.

## Results

- **File preview over the sidebar:** this passed at every size and theme.
  - Opening the chip "synthetic-lab-notes.pdf" puts focus on the preview's Close.
  - `elementFromPoint` at x=100 (the sidebar area at 768 and 1280), at the top-left corner and at the centre always hits the preview.
  - A real mouse click at x=100 on the "Grok: history notes" row, through the preview, opened nothing. The old chat stayed "ChatGPT with Wolfram step".
  - Escape and the Close button both close it and return focus to the chip.
- **Dialogs and menus beside an old chat:** Search (Ctrl+K at every size, and the sidebar button at 768 and 1280) and Archived chats sit on top (`elementFromPoint` hits the dialog).
  - Every item in the Older chats row menu and the account menu (Settings, Send feedback, Sign out) is on top and clickable. The old-chat layer doesn't cover them.
- **Messages on the old-chat screen:** the offline "Couldn't load this chat" alert is visible and not covered, at every size.
  - I didn't trigger a ChatApp toast on the old-chat screen. Its notice is `fixed z-50` inside the `z-40` layer, so it paints above Orbit's sidebar.
- **Phone sidebar:** after Back to Orbit, the menu opens the sidebar (visible, x=0). A real point on the "Grok: history notes" row hits it, and tapping it opens that old chat.
- **Long-chat notice:** it's absent in the old Gemini chat (all 60 answers show).
  - As a control, the same chat with the switch on shows "… Flash gets a summary of older messages plus the recent ones", so the stub does trigger the notice.
- **Archived chats text:** with the switch off it reads "Restore a chat to see it in your chat list again. Its messages and attachments stay saved." With the switch on it reads main's "Restore a chat to continue where you left off. …".
- **Failed first load of Older chats:** tested at 1280 light, 768 dark and 375 light.
  - The alert "Couldn't load your older chats. They're still saved." shows with a 95×44 Try again. It has no text under 4.5:1 in light or dark.
  - Orbit's own chats and the CALC 1000 course still show.
  - Try again while still failing keeps the alert.
  - After the network comes back, Try again loads 9 older rows and the alert goes away. That one retry sends exactly 4 requests (orbit, courses, projects, older), and nothing more followed in the next 1.5 s. No console errors.
- **Regression pass (round 4 items):** everything passed. No sideways scroll at any size, and no console errors.
  - **Focus:** after archiving or deleting the open old chat, focus is in "Message Orbit".
  - **Folder chips:** they show for the old Claude, Gemini and Grok chats in "My folder". A failed folder read leaves no chip and doesn't retry.
  - **During an Orbit turn:** old-chat rows are disabled.
  - **Phone Tab:** it reaches only the old chat's controls, and the menu still shows the sidebar after Back to Orbit.
  - **Rename and move:** they update the header, the export name (`claude-renamed-é.md`) and the chip.
  - **Shortcuts:** Ctrl+K then Escape puts focus back on the title. Ctrl+Shift+O puts focus in "Message Orbit".
  - **Back to Orbit:** it keeps the draft and file at 375.
  - **Load more:** it reaches 259 unique rows, and Search opens a page-2 chat.
  - **Offline:** Try again works.
  - **Account menu:** it shows at 768 and 1280.
- **Switch on:** unchanged. The rail is back and no older chats are loaded.

## Not checked

The same limits as earlier rounds apply: no database or server, course screens only through tests, and no live models. PDF rendering inside the preview wasn't checked, because the stub's file has no preview.

## Test files added or changed in round 5

None.
