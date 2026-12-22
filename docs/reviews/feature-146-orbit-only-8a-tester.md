# Student-tester report: feature/146-orbit-only-8a (#146 PR 8a), round 1

Part of #146. Tested December 21, 2026 on `feature/146-orbit-only-8a` at `16e5a95`, in the worktree `/home/user/Orbit-AI-8a`, with `next dev -p 3047` (stopped afterwards). Local Supabase. Two synthetic accounts: `student8a1@example.test` (A) and `student8a2@example.test` (B). `LIVE_MODELS` off, demo replies only, no paid or live call. Browser: headless Chrome through Playwright at 375×812 and 1280×800, light and dark.

**5 bugs found** (all minor). No blocker or major. Nothing leaked between students, and nothing was sent or written without the student's choice.

## What was faked or stubbed

- **Folder picker (faked).** Headless Chrome can't show the File System Access picker. `window.showDirectoryPicker` returned a real Origin Private File System folder named "BIOL 1001 notes" with two synthetic files (`week1.txt`, `grades.csv`). `FileSystemHandle.prototype.queryPermission` and `requestPermission` were replaced so a test could set "granted", "prompt" or "denied". Everything after the picker (saving the handle in IndexedDB, reading, writing and deleting files) used the browser's real API.
- **Tool rounds (stubbed).** Demo mode never asks for tools, so `POST /api/orbit` was answered by a Playwright route in the round tests only. Round 1 sent `meta` and then `tool_calls`. Later rounds sent `done`, more `tool_calls`, a network abort, or a call to a tool that wasn't chosen. Each stub used a real conversation ID that a demo send had just created. The stub recorded every round body the screen sent.
- **Python worker (stubbed in most runs).** `cdn.jsdelivr.net` is blocked here, so Pyodide can't load. `/python-worker.mjs` was replaced with a worker that prints `5.666666666666667` after 1.5 s. One run used the real worker, to see the sandbox failure path.
- **Seeded rows (direct database inserts with the service key, user A only).** Two Orbit chats whose newest reply is `partial` with Orbit details `waiting` (one `run_python`, one `write_file`), a quiz chat, a folder chat answered by two AI companies, and the course "BIOL 1001 Synthetic". The course was inserted directly because `POST /api/courses` with `{draft:{name,items:[]}}` returned `400 invalid_draft` on this local database. That route isn't in this PR's diff, and I didn't look into it.

The harness scripts, screenshots, dev log, synthetic CSV and seed list are in `/tmp/claude-0/s/782726663303/scratchpad/pr8a-r1/`. None of them is in the repository.

## Bugs

### 1. Closing the Folder dialog loses keyboard focus (minor)

- **Where:** Orbit composer, Tools → Folder, at both sizes. The menu closes without returning focus (`close(false)` in `components/orbit-tools.tsx`, Folder item) and opens `FolderDialog`, so the menu item that had focus is gone. Nothing in `components/orbit-chat.tsx` (`folderDialog`) moves focus back when the dialog closes.
- **Steps:**
  1. Sign in as a new student and open Orbit.
  2. Tab to Tools and press Enter. Press ArrowDown until Folder is focused, then press Enter.
  3. Press Escape. Or press Tab to "Choose folder", press Enter and pick a folder.
- **Expected:** focus goes back to Tools or the message box (item 42: "focus visible and returned to the opener when closed").
- **Actual:** `document.activeElement` is `<body>` after Escape and after Choose folder. A keyboard user has to tab again from the top of the page. ("Allow access" happens to return focus to the message box, because the send path focuses it.)

### 2. Folder change cards and the activity toggle are smaller than 44px (minor)

- **Where:** the activity under an Orbit reply while a folder change waits, at 375×812 and 1280×800. The buttons come from the four chats' component, reused as the checklist asks: `components/folder-activity.tsx:280-281` (Apply and Skip, `py-1.5`) and `:154` (the "Used your folder · N steps" toggle).
- **Steps** (stubbed round):
  1. Connect a folder (Tools → Folder → Choose folder).
  2. Send "Summarise my notes into summary.txt and tidy the folder".
  3. The AI asks for `write_file`, and the card shows.
- **Expected:** touch targets of at least 44px (item 42).
- **Actual:** Apply is 75×38, Skip 68×38, and the toggle 209×28. On a phone, Apply and Skip are the only way to approve or decline a change. The same sizes are already used in the four chats.

### 3. The reason Talk with Orbit is off can't be seen on a phone (minor)

- **Where:** Orbit composer, `components/orbit-chat.tsx:1261-1267`. The reason is in the button's `title` (a tooltip on hover) and a `sr-only` span. Nothing on screen explains it.
- **Steps:**
  1. At 375×812, turn on Tools → Run Python, or connect a folder, or open a chat that has used the folder.
  2. Tap the greyed-out Talk with Orbit button.
- **Expected:** the student can see why voice is off ("Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder."). Screen readers do get it through `aria-describedby`, which is correct.
- **Actual:** a phone has no hover, so a sighted student sees a disabled button with no reason, and tapping it does nothing. 9b's quiz reason uses the same pattern.

### 4. Unfinished tool replies still say "Answering: Grok 4.7" (minor)

- **Where:** `ToolChip` in `components/orbit-chat.tsx` (around line 636): `status === "complete" ? "Answered by" : "Answering:"`. Seen at both sizes, in light and dark.
- **Steps** (any of these):
  1. Open the seeded chat whose newest reply is `waiting` (a closed tab mid-round). Or:
  2. With a folder connected, press Stop while "Waiting for your OK…" shows. Or:
  3. Let the network fail on round 2.
- **Expected:** a reply that has stopped doesn't say it is still being written.
- **Actual:** the chip reads "Answering: Grok 4.7" directly above "This answer didn't finish." This predates 8a (any `partial` tool reply since PR 6), but 8a makes it common: every closed tab, Stop or failure during a Python or folder round ends this way.
- **Test (fails now):** `components/orbit-tool-chip-tester.test.tsx`.

### 5. The "no room" message for a Python or folder turn mentions Search the web (minor; from the code, not seen on screen)

- **Where:** `toolErrorText` in `components/orbit-chat.tsx:351`. For `orbit_turn_budget` and `orbit_call_limit`, without files, it always says "There wasn't room to use tools on this question. Try a shorter question, or turn off Search the web."
- **Steps:** a Python or folder turn that runs out of the $0.15 or reaches its 8 calls (for example a long folder job on Sonnet). Demo mode can't produce this, so it wasn't seen in the browser.
- **Expected:** advice that fits what the student turned on (Run Python or Folder).
- **Actual:** it tells a student who never turned on search to turn it off.

## What passed

Both sizes, light and dark, with no sideways scroll on any screen checked (`scrollWidth - clientWidth = 0`).

- **Tools menu order and state.** The order is Add files, Search the web, (Only my course material), Create image, Run Python, Folder, (Remove course), Thinking level. Run Python is a `menuitemcheckbox`: its `aria-checked` and hint change to "On for this chat: Orbit can run Python", and a tick shows. Folder shows "On: BIOL 1001 notes" when on. The menu scrolls inside itself at 375px. A quiz chat offers neither Run Python nor Folder, and shows no Python suggestion.
- **Run Python suggestion and chips.**
  - "Run Python for this?" shows for "plot y = x^2…", "run this python code…" and "calculate the mean…", and not for "Explain graph theory" or "chart a career path in biology".
  - Accepting it shows "Run Python: this message" and keeps focus in the message box. The chip stays when text is added to the end, and goes when the box is emptied.
  - The send carries `code:true` once, and the next message is plain. The standing Run Python chip carries `code:true` on every send until its × is pressed.
  - A plain send without accepting carries no `code`.
- **Search vs Python.** With no file attached, a message both rules match ("…exchange rate? calculate 100 USD in CAD") shows only the search suggestion. With a CSV attached, only "Run Python for this?" shows, even for search wording.
- **Folder.**
  - The connect dialog, picker, chip "Folder: BIOL 1001 notes" (44px ×) and remembered folder all work. After a reload the chip is off, and one tap on Tools → Folder turns it back on without the dialog.
  - The send body carries only `folder:{name:"BIOL 1001 notes"}`, with no path or file list.
  - The server refuses a name with `/` and a folder object with extra fields (400).
- **Permission lost.** With access set to "prompt" and the browser answering "denied", Send opens the dialog with "Allow access". It shows "Allow access to your folder to send this, or remove the folder chip.", sends no `POST /api/orbit`, and keeps the typed text. After "Allow access" is granted the error clears, and Send works.
- **Course-only.** Turning on Only my course material turns off Run Python and the folder, with "Run Python and Folder are off while Only my course material is on." The reverse turns course-only off, with "Only my course material is off while Run Python or Folder is on." There is no Python suggestion while course-only is on. The server answers `course_only_tools` (400) for `code` with `courseOnly`.
- **Privacy lines** (contrast measured, 16px):
  - "One AI reads this: Grok 4.7 (xAI)." shows for the folder chip, a folder chat, and Run Python with a data file.
  - "Orbit doesn't save memories from chats that use your folder or apps." shows with memory on, and replaces the file memory line in a folder chat.
  - A seeded folder chat answered by two companies shows "More than one AI has read files or apps in this chat: Grok 4.7 (xAI), Claude Sonnet 5.5 (Anthropic)."
- **Talk with Orbit.** It is disabled with the reason (title and `aria-describedby`) while Run Python is on, the folder chip shows, or in a folder chat. The server answers `voice_tools` (409) for voice with `code`, and for voice in a folder chat. The reason isn't visible on a phone (bug 3).
- **Signed out.**
  - With no session, `POST /api/orbit` with `code` or with `run`, `GET ?tools=files&tools_on=1`, and `GET ?conversationId=` all return 401 `not_signed_in`.
  - After cookies were cleared mid-session, sending with the folder chip on shows "Please sign in again." and keeps the typed text.
- **Offline.** With the browser offline and Run Python on, Send shows "You're offline or the connection dropped. Your message wasn't sent. Try again." The text and the chip are kept, and Enter after reconnecting sends it.
- **Seeded waiting reply.** After a reload it shows "This answer didn't finish." with no Continue, at both sizes. A new question in that chat is accepted as a new turn.
- **Student A's folder on the same browser.**
  - A connected a folder and chose "Don't ask for edits", then signed out from the account menu. `orbit.folder.approval.v1` was gone and the IndexedDB handle was gone. B saw "Connect a folder" and no chip.
  - In a second case A's cookies were cleared without signing out, and B signed in: B still saw "Connect a folder" with the setting unset (`claimBrowserData`).
- **Another student's chat.** As B, with A's IDs:
  - `GET ?conversationId=` is 404, and the files preview for A's folder chat is 404.
  - A new turn in A's chat with `code` or `folder` is 404.
  - A `run` for A's waiting reply is 400, with A's chat ID or a made-up chat ID. A's seeded reply was unchanged afterwards.
- **Run refusals (as A, own waiting reply).** Each of these is 400 `bad_request`: wrong results, a `web_search` call, a `run` with content, and `code:"yes"`.
- **Round loop (stubbed).**
  - Python: "Running Python…" shows (aria-live) during the run. Round 2 carries the result ("Ran successfully… 5.666…") for the same reply ID with `code:true`. "Ran Python" shows under the answer with Code, Output and "Edit & run". The spinner ends.
  - Folder: list_files runs straight away. write_file shows the card with "Waiting for your OK…". Apply, reached by keyboard (Tab, then Enter), wrote `summary.txt`. The next round's delete_path showed a card, and Skip, by keyboard, sent "declined" and kept `week1.txt`.
  - With "Don't ask for edits", write_file applied without a card, and delete_path still asked.
  - Stop while a change waits: nothing was written, no further round was sent, "Stopped locally…" showed, and the reply shows "This answer didn't finish.".
  - Network failure on round 2: "The connection dropped before Orbit finished. Part of the answer may be saved. Reopen the chat to check it before continuing." There was no stuck spinner, and the activity was kept.
  - A call to a tool that wasn't chosen (`send_email`): "Orbit couldn't finish. Try again." and nothing was run.
  - With the real worker and the CDN blocked: "Python run failed" showed the sandbox error, and the AI was sent an error result.
- **Other mistakes.**
  - A double-clicked Send sent one request.
  - A 15,000-character message, emoji and accents caused no sideways scroll, and the folder name and emoji went through unchanged.
  - Opening another chat clears the standing chip and the "this message" chip.
- **The four chats.** `app/chat/chat-app.tsx` isn't in `git diff 824c0d8..HEAD --stat`. ChatGPT's Tools menu still has Add files, Plugins, Add from apps, Connect a folder, Create image, Always search first, Only use my course material and Study mode.
- **Contrast** (computed against the real background):
  - light: chips 17.4:1, suggestion 15.7:1, menu hints 8.2:1, privacy and memory lines 8.8:1;
  - dark: chips 16.3:1, suggestion 13.8:1, menu hints 8.6:1, privacy and memory lines 9.4:1.
- **Touch targets of at least 44px:** composer chips and their ×, "Run Python for this?", Tools menu items, and the Connect a folder dialog. Exceptions are in bug 2.

## Observations (not counted as bugs)

- These predate 8a, but students now see them in Orbit:
  - The Stop button is 36×36 (`components/orbit-chat.tsx:241`).
  - The Python sandbox error shows the raw text "Failed to fetch dynamically imported module: https://cdn.jsdelivr.net/…" (the four chats' component).
- When a folder is remembered but off, Tools → Folder still says "Let Orbit read and change files in a folder on your computer". One tap then turns the folder on without saying which one. The chip names it straight away.
- The Python suggestion is English-only ("Calcule la moyenne…" gets none), and the single word "compute" triggers it.
- With "Run Python: this message" accepted, Talk with Orbit stays enabled. A voice turn then sends no `code`, which is consistent with the suggestion being tied to the typed text.

## What I couldn't check

- **Real tool rounds with a model** (live models aren't allowed on #146). Rounds were checked only with stubbed `/api/orbit` responses, as described above, so the server's real round acceptance is covered by the updater's route tests, not by this report.
- **Real Python** (Pyodide from `cdn.jsdelivr.net` is blocked here), including charts, output files and an actual "Edit & run".
- **The browser's own folder picker and permission prompt** (faked), and the "Folder access needs Chrome or Edge on a computer" note on browsers without the API. Headless Chrome at 375px still has the API.
- **The voice screen itself.** Only the disabled button and the server refusals were checked.
- **Allowance-out and "no room for tools" on screen** (demo mode can't produce them; bug 5 is from reading the code).
- **The 401 → sign-in redirect port.** Sign-in stayed on port 3047, with no redirect to 3000.

## Test files added

- `components/orbit-tool-chip-tester.test.tsx`: 2 cases, both failing because of bug 4. Kept as is.

# Round 2 (re-check of fix round 1)

Part of #146. Tested December 22, 2026 on `feature/146-orbit-only-8a` at `bc525f1`, in `/home/user/Orbit-AI-8a`, with `next dev -p 3047` (stopped afterwards). Local Supabase. The same synthetic accounts, `student8a1@example.test` (A) and `student8a2@example.test` (B). `LIVE_MODELS` off, demo replies only, no paid or live call (A's ledger stayed at 0 rows). Headless Chrome through Playwright at 375×812 and 1280×800, light and dark.

**1 bug found** (minor). All five round 1 bugs are fixed.

## What was faked or stubbed

- **Folder picker and permission (faked)**, as in round 1.
- **Python worker (stubbed)**: prints `5.666666666666667`, as in round 1.
- **Fully stubbed rounds**: as in round 1, `POST /api/orbit` (and, for the four chats' card check, `POST /api/chat`) answered by a Playwright route. These don't reach the server, so they check only the screen.
- **Half-stubbed rounds (new)**: only round 1 (the turn with `content`) was stubbed, with the IDs of a seeded waiting reply. Round 2 (the `run`) went to the real server, which checked the echoed `text` against the seeded `textHash`.
- **Seeded rows (new, user A only, direct SQL)**: waiting Python replies with `steps` and `textHash` worked out the way `lib/chat/turn.ts` does it ("R2 waiting python", "R2 echo ok 3", "R2 echo changed 2", and others), one without `textHash`, and a folder reply saved as `error` with its text kept and details `failed` ("R2 error kept").

The harnesses, seed script and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8a-r2/`, with the round 1 harnesses reused from `…/pr8a-r1/h/`. None of them is in the repository.

## Bug

### 6. A refused Python or folder round says "Check the attached files (up to 3)" (minor)

- **Where:** the Orbit composer error after a round is refused, at both sizes. `toolErrorText` in `components/orbit-chat.tsx` (around line 364) falls through to `ERRORS.bad_request` (line 286), which talks about attached files.
- **Steps** (half-stubbed):
  1. As A, open a chat whose newest reply is waiting for a Python round.
  2. Turn on Tools → Run Python and send "calculate the mean of 3, 5 and 9".
  3. The round comes back and the screen sends round 2, but the server refuses it with 400 `bad_request`. Here the round's text didn't match. A real student could get this from a stale round, for example after another tab added a message to the same chat.
- **Expected:** a plain "Orbit couldn't finish. Try again." or similar. The student attached no files.
- **Actual:** "That message could not be sent. Check the attached files (up to 3) and try again." The reply shows "Partly answered by Grok 4.7" and "This answer didn't finish." (correct), and nothing on the server changed (correct). Only the wording is wrong.
- **Test (fails now):** `components/orbit-round-refused-tester.test.ts`, 2 cases.

## Re-checks of round 1's bugs

- **Bug 1, folder dialog focus: fixed.** Tab to Tools, Enter, ArrowDown to Folder, Enter, then Escape: focus is on Tools. The same path with Tab to "Choose folder", Enter: the dialog closes, the chip "Folder: BIOL 1001 notes" shows, and focus is on Tools. Checked at all four sizes and themes. Opening with the mouse and then Escape or Cancel also returns focus to Tools.
- **Bug 2, 44px targets: fixed.**
  - In Orbit at 375 and 1280: Apply 75×44, Skip 68×44, the "Used your folder · 1 step" toggle 209×44. Python's Edit & run is 98×44, and after opening it, Run is 54×44 and Cancel 78×44. No button under 44px in the activity.
  - In the ChatGPT chat (stubbed `/api/chat`, write then delete): Apply 76×44, Skip 67×44, toggle 217×44. The card still lays out well at 375 and 1280 (dark), with no sideways scroll. Apply wrote `four.txt`, and Skip kept `grades.csv`.
- **Bug 3, Talk with Orbit reason: fixed.** The button is 44×44 and `aria-disabled`. A tap, or focus and Enter, shows the reason as visible text under the composer, and the voice screen doesn't open:
  - with Run Python on, with the folder chip on, and in a folder chat: "Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder.";
  - in a quiz chat: "Voice isn't available in quiz chats.".
  - With no tool on, and in a new chat after the others, a tap and Enter open "Voice conversation with Orbit" as before.
  - The reason goes away when Python is turned off. No sideways scroll at all four sizes and themes.
- **Bug 4, chip wording: fixed.** Each of these shows "Partly answered by Grok 4.7" and "This answer didn't finish." with no Continue, at 375 and 1280 in light and dark:
  - the seeded waiting reply after a reload;
  - Stop during "Waiting for your OK…" (nothing written; "Stopped locally…" shows);
  - a network failure in round 2;
  - the reply saved as `error` with its text kept, after a reload (it showed nothing before).
  `components/orbit-tool-chip-tester.test.tsx` passes.
- **Bug 5, "no room" wording: fixed** (stubbed `orbit_turn_budget` error event and 400 `orbit_call_limit`, at 375 dark). The message names only the tools that were on:
  - Run Python alone: "…or turn off Run Python.";
  - Folder alone: "…or turn off Folder.";
  - both: "…or turn off Run Python or Folder.";
  - Search alone: "…or turn off Search the web.";
  - Search and Python: "…or turn off Search the web or Run Python.".

## Round text seal (new in fix round 1)

- **Direct API, A's own seeded waiting reply.** Each of these got 400 `bad_request`, and the message rows, the reply's status and details, and A's ledger were unchanged:
  - added words;
  - one character changed;
  - the text dropped (`""`);
  - 15,001 characters;
  - provider data added to the call (`meta.thoughtSignature`);
  - a waiting record with no `textHash`;
  - a different thinking level.
- **The correct echo is accepted.** It returned 200, and the demo answer saved the reply as `complete`. Sending the same round again was 400, with no change.
- **In the browser (half-stubbed).** With the correct echoed text, Python ran, round 2 went to the real server (200), and the reply finished: Ran Python, Code, Output, then the demo answer. With a changed text, round 2 got 400. The database reply stayed `partial` / `waiting` with its original text, and the screen showed bug 6's message.
- **As B, with the correct echo on A's waiting reply.** 400, and A's reply was unchanged.

## Quick regression of round 1 (passes)

- **Tools menu.** The order and states are unchanged at 375 and 1280.
- **Run Python suggestion and chips.** The same results for all 8 phrases. "This message" carries `code:true` once, and the standing chip on every send.
- **Folder.** Connect, chip and one-tap reconnect after reload work. The body carries only `{name}`. With permission lost, "Allow access" shows, nothing is sent, the text is kept, and it sends after access is allowed.
- **Course-only.** Both notes still show, and there's no Python suggestion while it's on.
- **Privacy lines.** "One AI reads this…" and the folder memory line show. The two-company line shows in "Seeded two readers".
- **Signed out.** 401 `not_signed_in` for a `code` turn, a `run`, `?tools=files&tools_on=1` and `?conversationId=`. With cookies cleared mid-session, the screen shows "Please sign in again." and keeps the text.
- **Offline.** "You're offline…" shows, the text and chip are kept, and it sends after reconnecting.
- **Student B.** Every A ID gives 404 or 400, as in round 1. Signing out clears A's folder, and so does a new sign-in without signing out.
- **Other mistakes.** A double-clicked Send sent one POST. A 15,000-character message caused no sideways scroll. The quiz chat offers no Python and the server gives 400 `tools_quiz_chat`. Opening another chat clears the chips.
- **The four chats.** The Tools menu items are unchanged, and the card layout is as above.
- **Tests.** `orbit-tool-chip-tester.test.tsx`, `orbit-python-folder.test.tsx` and `python-folder-route.test.ts` pass: 92 tests.

## What I couldn't check (round 2)

- **Real tool rounds with a model** (live models aren't allowed on #146). The accepted round in this report was answered by demo mode.
- **Real Python** (the CDN is blocked here), and the browser's own folder picker and permission prompt.
- **The voice screen itself.** It was only seen to open.
- **The 401 → sign-in redirect port.** Still port 3047.

## Test files added (round 2)

- `components/orbit-round-refused-tester.test.ts`: 2 cases, both failing because of bug 6. It is left uncommitted in the worktree, because this round's commit holds only the report.

---

# Round 3 (re-check of fix round 3)

Part of #146. Tested December 23, 2026 at `b79687d`, in `/home/user/Orbit-AI-8a`, with `next dev -p 3046` (stopped afterwards). Local Supabase. The same two synthetic accounts (A `student8a1@example.test`, B `student8a2@example.test`). `LIVE_MODELS` off, demo replies only, no paid or live call. Headless Chrome through Playwright at 375×812 and 1280×800, light and dark.

**2 bugs found** (both minor). One more problem found outside this PR (listed separately). The round lock held in every test: no round was answered twice.

## How it was tested

- As in round 2: round 1 (the turn with `content`) was **stubbed** with a seeded waiting reply's IDs, and round 2 (the `run`) went to the **real server**. The folder picker was **faked** (an Origin Private File System folder), and the Python worker was **stubbed** (the CDN is blocked here).
- **Seeded rows (direct SQL, A only):** about 60 waiting Python and folder replies (`R3 replay …`, `R3 sweep …`, `R3 folder read …`, `R3 folder write …`, `R3 netfail …`, and `R3b`/`R3c` copies). Also three long folder chats: one with the folder reply and then 60 more exchanges (122 messages), and two with 1,100 exchanges (2,200 messages), the folder reply first in one and near the end in the other.
- To make the browser refuse folder access, `FileSystemFileHandle.prototype.getFile` was made to throw `NotAllowedError`.
- Harnesses, seed scripts, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8a-r3/`. None of them is in the repository.

## Bugs

### 7. In a folder chat with more than about 50 later questions, the screen forgets it is a folder chat (minor)

- **Where:** the Orbit composer, at 375×812 and 1280×800. `usedFolder(messages)` in `components/orbit-chat.tsx:82` reads only the messages that `GET /api/orbit?conversationId=` returns. Those are the newest `ORBIT.contextRows` (100) rows (`app/api/orbit/route.ts:56-57`). The server now finds the folder reply anywhere in the chat (`usedFolder` in `route.ts:395`, the jsonb contains query), so the screen and the server disagree.
- **Steps:**
  1. As a new student, connect a folder and ask "What does week1.txt say?". Orbit answers from the folder.
  2. Remove the folder chip. Ask 51 or more follow-up questions in the same chat. (Seeded here: "R3 folder chat 60 more", with 61 more exchanges.)
  3. Reload and open the chat. Type a question.
- **Expected:** the chat still shows as a folder chat. Talk with Orbit is off with its reason. The composer shows "One AI reads this: Grok 4.7 (xAI)." and "Orbit doesn't save memories from chats that use your folder or apps.", as it does in a short folder chat.
- **Actual:**
  - Talk with Orbit is enabled (no `aria-disabled`). Tapping it opens "Voice · Orbit", but the server refuses voice in this chat (409 `voice_tools`, checked by direct API).
  - Neither line shows. The only line is the general footer "Your message is shared with the AIs that answer it."
  - The server still sends the question to one AI (`details.tools: []`, Grok 4.7, not voting) and saves no memories. So the student's data is safe, but the screen doesn't tell them what happens.
- **Test (fails now):** `components/orbit-long-folder-chat-tester.test.ts`. The control (3 later exchanges) passes. The case with 60 later exchanges fails: `expected false to be true`.

### 8. The new "Connect the folder again and retry." can't be read: it is cut off at both sizes (minor)

- **Where:** the "Used your folder · 1 step · 1 failed" list under the reply. The error is a `truncate` span with only a `title` tooltip (`components/folder-activity.tsx:168`, the same at `:293`). The component is shared with the four chats and predates 8a, but this round's fix is the text inside it.
- **Steps:**
  1. Connect a folder. Have the browser lose access during a round (here, `getFile` throws `NotAllowedError`).
  2. Ask "What does week1.txt say?". The round finishes, and the reply shows "Used your folder · 1 step · 1 failed".
  3. Tap the line to open it.
- **Expected:** the student can read the whole error, including what to do.
- **Actual:**
  - At 375×812 the row reads "Rea… · Failed — The browser didn't allo…".
  - At 1280×800 it reads "Read week1… · Failed — The browser didn't allow access to the folder. Connect the folder agai…".
  - Only a mouse hover shows the rest. A phone has no hover.
  - The wording itself is right in the DOM: "The browser didn't allow access to the folder. Connect the folder again and retry."
  - Screenshots: `shots/folder-denied-375-expanded.png` and `shots/folder-denied-1280-expanded.png`.
- **Test:** none. `StepsSummary` starts closed and this repo has no DOM test library, so a static render can't open it.

## Outside this PR: in a chat with more than 1,000 messages, the AI answers an old message (major, pre-existing)

- **Where:** the history load in `lib/chat/turn.ts:251-255` (`.order("seq")`, ascending, no limit). PostgREST returns at most `max_rows` (1,000, `supabase/config.toml:18`) rows, so the engine gets the **oldest** 1,000 messages. The blame is earlier than 8a.
- **Steps:**
  1. Open a saved Orbit chat with more than 1,000 messages (seeded: "R3 long folder early", 2,200 messages).
  2. Ask "Synthetic follow-up: what was ATP again?".
- **Expected:** the reply is about the newest question.
- **Actual:** the demo reply says `You said: "Synthetic filler question 499". This chat has 1000 messages of history, but older ones didn't fit and weren't sent.`, which is message 1,000. The new question isn't in what the AI was sent. This needs its own issue. It isn't something fix round 3 caused.

## Fix round 3 re-checks

- **A round sent twice is answered once (fixed).** Direct API, A's own waiting replies:
  - two identical rounds at once: `200` and `409 orbit_busy`;
  - five at once: one `200` and four `409`;
  - the second sent 150 ms later: `200` and `400 bad_request`;
  - the same round again after it finished: `400`;
  - a folder round twice at once: `200` and `409`.
  
  A 40-chat sweep sent the second copy 0 to 312 ms after the first, in 8 ms steps. Every chat got exactly one `200`: 10 times with `409`, 30 times with `400`. Every reply ended `complete` with one answer, the message count stayed 2, and no lease was left (`orbit_turn_leases` empty). In demo mode no ledger rows are written, so "no charge" can only be shown as "no second answer". `python-folder-route.test.ts` covers the ledger, and it passes.
- **Two tabs, same round (browser).**
  - At 375 dark: one tab finished with the demo answer. The other showed "Another Orbit turn is running on your account. Wait for it to finish.", "Partly answered by Grok 4.7" and "This answer didn't finish.".
  - At 1280 dark: the second tab got `400` and showed "Orbit couldn't finish. Try again.".
  - The database has one complete reply. After a reload, the second tab shows that answer. A round body copied and re-sent with `fetch` from the page (as from devtools) got `400`, with no change.
  - Note, not a bug: the second tab says the answer didn't finish, although the first tab finished it.
- **Double-click Apply** on a `write_file` card (1280 dark): one round POST, `summary.txt` written once, and the reply complete.
- **Tools withheld with tool choice "none", and large reads measured after shortening:** these change only live requests (`if (orbit && live)`), so demo mode can't show them. By direct API, folder rounds carrying 60,000- and 400,000-character `read_file` results were accepted (`200`) and finished. `lib/providers/tool-choice.test.ts` passes.
- **Reconnect wording (fixed).** The failed step says "The browser didn't allow access to the folder. Connect the folder again and retry." (but see bug 8). The next send asked again for access, and after access was allowed the retry finished the read (`200`, "Used your folder · 1 step").
- **Long folder chat on the server (fixed).**
  - Both 2,200-message chats (folder reply at row 2 and at row 2,102) and the 122-message chat sent a plain follow-up to one AI on the tool path, not to voting. A new plain chat went to voting.
  - Voice was refused with `409 voice_tools` in all three.
  - Memory can't be seen in demo mode: the engine saves Orbit memories only on live turns (`lib/chat/turn.ts:823`).

## Quick regression (passes)

- **Normal Python question** (half-stubbed, 375 dark): Python ran, round 2 got `200`, and the reply shows "Ran Python", the code, `5.666666666666667` and the demo answer.
- **Normal folder question** at 375 and 1280: "Used your folder · 1 step", "One AI reads this: Grok 4.7 (xAI).", and the folder memory line.
- **Network failure mid-round:**
  - Python at 375 and 1280: "The connection dropped before Orbit finished. Part of the answer may be saved. Reopen the chat to check it before continuing." The activity is kept, and the database reply is still `partial`/`waiting`.
  - Folder at 375: "This answer didn't finish." The reply in the database is unchanged.
- **Signed out:** `401 not_signed_in` for the chat GET, a Python round, a folder round, code and folder turns, a plain turn, voice, Continue and the files preview. `/orbit` redirects to `/login` on port 3046.
- **Student B with A's IDs:** `404 not_found` for the GET, turns, voice, Continue and the files preview, and `400` for A's Python and folder rounds. A's rows were unchanged.
- **No sideways scroll** on any screen checked.
- **Tests:** `python-folder-route.test.ts`, `tool-choice.test.ts`, `orbit-tool-chip-tester.test.tsx`, `orbit-python-folder.test.tsx` and `orbit-round-refused-tester.test.ts` pass (115 tests).

## What I couldn't check (round 3)

- **Live requests** (live tests aren't allowed on #146): tools withheld with tool choice `none`, large results measured after shortening, and memories not saved in a folder chat.
- **Real Python** (the CDN is blocked), and the browser's own folder permission prompt (faked).
- **The voice screen after a spoken question** in the long folder chat: the microphone is blocked in headless Chrome. Only the server's `409` was seen.

## Test files added (round 3)

- `components/orbit-long-folder-chat-tester.test.ts`: 2 cases. The control passes. The long-chat case fails because of bug 7.

---

# Round 4 (re-check of fix round 4)

Part of #146. Tested at `1c89f63`, in `/home/user/Orbit-AI-8a`, with `next dev -p 3046` (stopped afterwards). Local Supabase. The same two synthetic accounts (A `student8a1@example.test`, B `student8a2@example.test`). `LIVE_MODELS` off, demo replies only, no paid or live call. Headless Chrome through Playwright at 375×812, 320×812 and 1280×800, light and dark.

**No bugs found in this PR.** Bugs 7 and 8 are fixed. One problem outside this PR is listed separately.

## How it was tested

- **Seeded rows (direct SQL, A only):** a folder chat with 60 more exchanges after the folder reply ("R4 folder then 60", 122 messages), a plain chat of the same length ("R4 plain 60"), and three chats of 1,100 exchanges (2,200 messages each):
  - "R4 readers 1100": a Gemini Python reply before the folder, a Grok folder reply at exchange 5 and a Claude folder reply at exchange 900;
  - "R4 readers late 1100": only a Grok folder reply, at exchange 1,095;
  - "R4 files 1100": a Gemini Python reply at exchange 100, a message with a file at exchange 1,050 and a GPT tool reply at exchange 1,060.
  
  Plus waiting folder and Python replies for the round tests.
- As before: round 1 was **stubbed** with a seeded waiting reply's IDs, and round 2 went to the **real server**. The folder picker was **faked**. To make the browser refuse access, `getFile` threw `NotAllowedError`. The Python worker was **stubbed**.
- Harnesses, seeds, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8a-r4/`. None of them is in the repository.

## Fix round 4 re-checks

- **Bug 7, long folder chat (fixed).** At 375, 320 and 1280, light and dark:
  - Opening "R4 folder then 60" from the chat list: `GET` returns 100 messages and `usedFolder: true`.
  - Talk with Orbit has `aria-disabled="true"`. Tapping it shows "Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder." No voice screen opens.
  - The composer shows "One AI reads this: Grok 4.7 (xAI)." and "Orbit doesn't save memories from chats that use your folder or apps.", before and while typing.
  - Switching straight to "R4 plain 60" (checked after 300 ms and after 5 s): `usedFolder: false`, Talk with Orbit is enabled, and neither folder line shows.
  - Fast switching: tapping the folder chat and then the plain chat 0 ms and 100 ms apart, with the folder chat's `GET` slowed by 2.5 s, left the plain chat with no folder state. The other way round, the folder chat got its folder state.
- **Bug 8, cut-off folder error (fixed).** "Used your folder · 1 step · 1 failed", opened:
  - The whole reason is readable: "— The browser didn't allow access to the folder. Connect the folder again and retry." It takes 1 line at 1280, 2 lines at 375 and 3 lines at 320. It isn't cut off (`scrollWidth` equals `clientWidth`) and ends inside its row.
  - Contrast: 6.90:1 in light and 7.84:1 in dark.
  - The toggle is 271×44, and Enter closes and opens it.
  - Nothing in the list scrolls sideways. At 375 and 1280 the page doesn't either. For the 20 px at 320, see the problem outside this PR below.
- **Readers preview in chats over 1,000 messages (correct).** `GET ?tools=files&tools_on=1`, and the composer line:
  - "R4 readers 1100": Grok 4.7 (xAI) and Claude Sonnet 5.5 (Anthropic), in that order, with "More than one AI has read files or apps in this chat: …". The Gemini reply before the folder is not counted.
  - "R4 readers late 1100": Grok 4.7 only.
  - "R4 files 1100": GPT-6.1 Sol (OpenAI) only. The Gemini reply before the file is not counted.
  - The round 3 chats "R3 long folder early" and "R3 long folder late": Grok 4.7.
- **Signed out:** `401 not_signed_in` for the chat `GET` and the files preview.
- **Student B with A's IDs:** `404 not_found` for the chat `GET` (no `usedFolder` in the reply), the files preview, and the preview with `tools_on=1`, for all five chats.

## Quick regression (passes)

- **Normal Python question** at 375 and 1280: round 2 got `200`. The reply shows "Ran Python", the code and `5.666666666666667`. The database reply went from `partial`/`waiting` to `complete`/`complete`, and the chat still has 2 messages.
- **Normal folder question** at 375 dark and 1280 dark: round 2 got `200`. The reply shows "Used your folder · 1 step" and "Read week1.txt · Done", and the composer shows the one-AI line and the memory line. Saved as `complete` with `tools: ["folder"]`.
- **Tests:** `orbit-long-folder-chat-tester.test.ts` now passes (both cases). Fix round 4 changed it to call `folderChatFromLoad`, the function the screen uses, and kept the same seed and expectations. `folder-activity-wrap.test.tsx`, `python-folder-route.test.ts` and `orbit-python-folder.test.tsx` also pass: 109 tests in all.

## Outside this PR: the chat header scrolls 20 px sideways at 320 wide (minor, pre-existing)

- **Where:** the Orbit header with a chat open, at 320×812 (not at 375). The row with Archive, Delete and the app switcher (`components/orbit-chat.tsx:1375`, from before 8a) is 290 px wide and ends at 340 px. A new, empty chat doesn't scroll.
- **Steps:**
  1. Open Orbit at 320×812.
  2. Open any saved chat from the menu.
- **Expected:** no sideways scrolling.
- **Actual:** `scrollWidth - clientWidth` = 20. The Grok logo is half off screen (`shots/denied-320-dark.png`).
- Also from before 8a: the composer's Tools button (87×36) and Send (36×36), and the reply's Copy and Read aloud (32×32), are under 44 px.

## What I couldn't check (round 4)

- **Live requests** (live tests aren't allowed on #146): memories not saved in a folder chat, and the 400-token allowance for withheld tools. The allowance is covered by `python-folder-route.test.ts`.
- **The live activity list** (`FolderActivity`, `folder-activity.tsx:293`) while a step fails mid-round: it shows too briefly to measure in the browser. I checked the saved-reply list (`StepsSummary`). `folder-activity-wrap.test.tsx` covers both.
- **Real Python** (the CDN is blocked here), and the browser's real folder permission prompt (faked).

## Test files added (round 4)

- None. `components/orbit-long-folder-chat-tester.test.ts` (round 3) now passes.

# Round 5 (re-check of fix round 5, after merging main with PR 8d)

Part of #146. Tested at `ba80d32`, in `/home/user/Orbit-AI-8a`, with `next dev -p 3046` (stopped afterwards). Local Supabase. Synthetic account A (`student8a1@example.test`). `LIVE_MODELS` off, demo replies only, no paid or live call. Headless Chrome through Playwright at 320×812, 375×812 and 1280×800 (and 359 and 360 for the header), light and dark.

**1 bug found (minor).** Everything else asked for in this round passes.

## How it was tested

- **Seeded rows (direct SQL, A only):** six waiting folder replies with two `read_file` calls each, for `synthetic-notes/week-03/lecture-recording-transcript-cleaned.txt` and `synthetic-notes/week-03/lecture-recording-transcript-denied-copy.txt` ("R5 steps …"); six plain chats for the 8d checks ("R5 mgmt …", one in the course "BIOL 1001 Synthetic"); and new waiting Python and folder replies for the regression ("R5 python …", "R5 ok …").
- As before: round 1 was **stubbed** with a seeded waiting reply's IDs, and round 2 went to the **real server**. The folder picker was **faked** (a browser-private folder with the two week-03 files). For the failure, `getFile` threw `NotAllowedError` for the "denied" file only. The Python worker was **stubbed**.
- Harnesses, seeds, exports and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8a-r5/`. None of them is in the repository.

## Bug

### 9. Two folder steps in the same long folder look the same on a phone, so the student can't tell which file failed (minor)

- **Where:** the opened "Used your folder" list (`StepsSummary`, `components/folder-activity.tsx:167`), at 320×812 and 375×812, light and dark. Not at 1280, where the whole path fits.
- **Steps:**
  1. Open Orbit at 375×812, turn on Folder and connect a folder that has `synthetic-notes/week-03/lecture-recording-transcript-cleaned.txt` and `synthetic-notes/week-03/lecture-recording-transcript-denied-copy.txt`.
  2. Ask a question that makes the AI read both files, with the browser refusing the second one.
  3. Open "Used your folder · 2 steps · 1 failed".
- **Expected:** each row shows which file it is, so the student knows which read failed and what to reconnect or retry.
- **Actual:** both rows read the same, apart from the status. At 375: "Read synthetic-notes/week-03/l… · Done" and "Read synthetic-notes/week-03/l… · Failed". At 320: "Read synthetic-notes/we… · Done" and "Read synthetic-notes/we… · Failed". The reason underneath ("— The browser didn't allow access to the folder. Connect the folder again and retry.") doesn't name the file either. There is no title or other way to see the full path on a phone (a tap only toggles the list), and the round 5 test forbids a `title` there. Screenshots: `shots/steps-375-light.png`, `shots/steps-320-dark.png`.
- **Test:** `components/folder-step-names-tester.test.tsx` (fails now). It expects each file's own name not to sit inside the cut-off text. Only the folder part may be shortened.

## Fix round 5 re-checks

- **Folder step rows (one line, passes).** At 320, 375 and 1280, light and dark, for one done and one failed read:
  - Each row is one line, 24 px tall: dot, then the label, then the status. The label is cut off with "…" at 320 and 375 (see bug 9) and shows in full at 1280. The status ("· Done", "· Failed") is never cut off.
  - The failure reason sits fully below its row (its top is at the row's bottom), starts under the label, isn't cut off (`scrollWidth` equals `clientWidth`) and ends inside the list (right edge 304 at 320, 359 at 375).
  - Contrast: label 9.29:1, status 6.69:1, reason 6.90:1 in light; 9.98:1, 7.66:1 and 7.84:1 in dark.
  - Nothing scrolls sideways: the page and every scrollable element have `scrollWidth` equal to `clientWidth`.
  - Round 2 got `200` each time, and the toggle read "Used your folder · 2 steps · 1 failed".
- **Header of an open saved chat (passes).**
  - Export, Archive chat and Delete chat are 44×44 at 320, 359, 360 and 375. At 1280, Archive chat is 114×44 with its text, and Delete is 44×44.
  - Below 360 (320 and 359) the five app icons move to a second line, right-aligned, and the header is 100 px tall. At 360 and 375 everything is on one 64 px line.
  - Nothing scrolls sideways at any of these widths, with the Export menu closed or open. The Export menu stays on screen (8–216 at 320, 47–255 at 359), and its items are at least 44 px tall.
  - Tab reaches Open menu, Export, Archive chat, Delete chat, then the five app icons, in that order.
  - The round 4 problem outside this PR (20 px sideways at 320) is fixed.
- **8d behaviour after the merge (passes)** at 320, 375 and 1280, light and dark:
  - Row menu Rename: "R5 renamé … 🧬" saves (checked through `GET /api/conversations`) and renames back.
  - Row menu Move: offers "BIOL 1001 Synthetic", the menu stays on screen (66–274 on phones), and the chat moves to that course.
  - Row menu Archive: the chat leaves the list and "Chat archived. You can restore it anytime from Archived chats." shows.
  - Row menu Delete: asks "Delete “R5 mgmt delete”? Its messages are deleted too. This can’t be undone." Cancel keeps it, OK deletes it (checked at 1280 dark).
  - Ctrl+K opens Search chats, finds "R5 mgmt export", Enter opens it. The dialog fits the screen (19–356 at 375, 19–301 at 320).
  - Export "Whole chat as text" downloads `r5-mgmt-export.txt` with the title, the date, both messages, the AI's name and the accents and emoji intact.
  - Save to course: in the course chat, after sending a synthetic `.txt`, "Save file to BIOL 1001 Synthetic" (253×44) saves it, shows "Saved to BIOL 1001 Synthetic. Every chat in this course can use it." and the button goes away.
  - Switching chats resets the tools: with Run Python and Folder chips on and the folder lines showing, opening another chat leaves only "Tools" in the composer, with no chips and no folder lines.
- **Normal Python question (passes)** at 375 light and 1280 dark: round 2 got `200`, the reply shows "Ran Python", the code and `5.666666666666667`, and the database reply went from `partial:waiting` to `complete:complete` with 2 messages in the chat.
- **Normal folder question (passes)** at 375 dark and 1280 light: round 2 got `200`, and the reply shows "Used your folder · 1 step" and "Read week1.txt · Done". The composer shows "One AI reads this: Grok 4.7 (xAI)." and the memory line. Nothing scrolls sideways.
- **Signed out:** `GET /api/orbit?conversationId=…` returns `401 not_signed_in`. `/` shows the sign-up page and no chat data.
- **Tests:** `folder-activity-wrap.test.tsx`, `python-folder-route.test.ts`, `orbit-long-folder-chat-tester.test.ts` and `orbit-python-folder.test.tsx` pass (111 tests). The new `folder-step-names-tester.test.tsx` fails (bug 9).

## Observations (not counted as bugs, from before 8a)

- The phone header's Open menu button and the five app icons (32×32) are under 44 px.

## What I couldn't check (round 5)

- **Live requests** (live tests aren't allowed on #146).
- **The live activity list** while a step fails mid-round: it shows too briefly to measure. It uses the same row, so bug 9 likely applies there too (not seen).
- **Real Python** (the CDN is blocked here), and the browser's real folder permission prompt (faked).

## Test files added (round 5)

- `components/folder-step-names-tester.test.tsx` (bug 9; fails now).

# Round 6 (re-check of fix round 6, bug 9)

Part of #146. Tested at `a5ed2a9`, in `/home/user/Orbit-AI-8a`, with `next dev -p 3046` (stopped afterwards). Local Supabase. Synthetic account A (`student8a1@example.test`). `LIVE_MODELS` off, demo replies only, no paid or live call. Headless Chrome through Playwright at 300×812, 320×812, 375×812 and 1280×800, light and dark.

**3 bugs found** (1 major for this fix, 2 minor). While I was testing, fix round 7 (`9396329`) landed in the same worktree. A short extra run on `9396329` is at the end. It is not a full round.

## How it was tested

- **Seeded rows (direct SQL, A only):** waiting folder replies ("R6 long …", "R6 odd …", "R6 plain …"), one per width and theme:
  - long: `synthetic-notes/week-03/lecture-recording-transcript-cleaned.txt` and `…-denied-copy.txt` (the bug 9 pair, the second one refused);
  - odd: `synthetic-notes/week 3 (copy)/` with `notes (1).txt`, `week 3 – summary.md`, `draft.`, `.hidden.txt` and `[final] denied (2).txt` (refused);
  - plain (no "/"): `week1.txt` and a 79-character root-level name ending in `-denied.txt` (refused).
- As in round 5: round 1 was **stubbed** with the seeded reply's IDs, round 2 went to the **real server** (`200` every time), the folder picker was **faked** and `getFile` threw `NotAllowedError` for "denied" files. For each row I measured the row height, the status, each label part's visible and full width, sideways scroll and Chrome's accessibility tree (`ariaSnapshot`), and took screenshots.
- Harnesses, seeds, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8a-r6/` (`h/steps6.mjs`, `run1.log` for `a5ed2a9`, `run7.log` for `9396329`, `shots/`). None of them is in the repository.

## Bugs (at `a5ed2a9`)

### 10. Short file names are cut at their start while part of the folder is still on screen (major for this fix; same finding as the reviewer's round 6 blocker)

- **Where:** "Used your folder" list (`StepLabel`, `components/folder-activity.tsx:154-155` at `a5ed2a9`), at 300, 320 and 375, light and dark.
- **Steps:**
  1. Open Orbit at 375×812, turn on Folder and connect a folder with `synthetic-notes/week 3 (copy)/notes (1).txt`, `week 3 – summary.md` and `.hidden.txt`.
  2. Ask a question that reads all three, then open "Used your folder · … steps".
- **Expected:** the folder part gives way first, and a file name that fits (84 px for `notes (1).txt`) shows whole.
- **Actual:** both parts show "…": "Read synthetic-notes/… …tes (1).txt · Done", "Read synth… …eek 3 – summary.md · Done", "Read synthetic-notes/… …idden.txt · Done" (`shots/odd-375-light.png`). At 320: "Read syntheti… …tes (1).txt" (`shots/odd-320-dark.png`). The file part is only a fraction of a pixel short (`scrollWidth` equals `clientWidth`, so it doesn't show up in measurements), but the first glyphs are replaced by "…". Two names that differ only at the start can still look the same.
- **Test:** `components/folder-step-names-tester.test.tsx`, new case "never lets the box that cuts a file's name shrink while the folder part can (tester round 6)". It fails against `a5ed2a9`'s component ("notes (1).txt: expected [ 'min-w-0', 'truncate', … ] to include 'shrink-0'") and passes at `9396329`. jsdom has no layout, so it checks structure only. The round 5 case passed at `a5ed2a9` even with the bug, as the reviewer noted.

### 11. A folder squeezed to a few pixels leaves a stray letter that looks like part of the file name (minor)

- **Where:** same list, 320×812 (light and dark). Still there at `9396329`.
- **Steps:** as bug 10, with `synthetic-notes/week 3 (copy)/[final] denied (2).txt` refused, at 320 wide.
- **Expected:** the folder part shows either a readable start with "…" or nothing.
- **Actual:** the folder part is 11 px wide and shows only "s" plus a cut-off dot. The row reads "Read s. …nal] denied (2).txt · Failed" at `a5ed2a9` (`shots/odd-320-dark.png`) and "Read s.[final] denied (2).txt · Failed" at `9396329` (`shots/r7-odd-320-light.png`). It looks as if the file were called "s.[final] denied (2).txt".

### 12. A long file name at the top of the folder (no "/") is still cut at its end (minor)

- **Where:** same list, plain labels, 300, 320 and 375. Same at `9396329`.
- **Steps:** as bug 9, with a file at the top of the folder whose name is long, for example `a-very-long-file-name-at-the-top-of-the-folder-with-no-slash-at-all-denied.txt`.
- **Expected:** as with paths, the end of the name (what tells two files apart, and the extension) stays readable.
- **Actual:** "Read a-very-long-file-name-at-t… · Failed" (`shots/plain-375-light.png`). Two long names at the top level that differ only near the end still look the same. This is the bug 9 case without a folder. `week1.txt` shows whole ("Read week1.txt · Done") and the row has a single plain span, as intended.

## Fix round 6 re-checks (at `a5ed2a9`)

- **Bug 9 pair (passes):** at every width and theme the folder part goes to 0 px, and the rows read "Read …rding-transcript-cleaned.txt · Done" and "Read …-transcript-denied-copy.txt · Failed" at 375, "Read …script-cleaned.txt" and "Read …-denied-copy.txt" at 300 and 320. They can be told apart. At 1280 the whole path shows.
- **One line, whole status, no sideways scroll (passes):** all 72 rows across the three sets are 24 px tall, with the status on the same line as the label and never cut. The failure reason sits below the row. Page sideways scroll is 0 everywhere.
- **Punctuation (passes):** `notes (1).txt`, `week 3 – summary.md`, `draft.`, `.hidden.txt` and `[final] denied (2).txt` keep their brackets, dash and dots in place, and in the right order, in every screenshot. At 1280 every path shows in full. The only problem is the extra "…" at the start (bug 10).
- **Screen-reader text (passes, one nit):** `textContent` reads in natural order ("Read synthetic-notes/week 3 (copy)/notes (1).txt· Done"). Chrome's accessibility tree also keeps the order, but adds a space between the folder and the file ("Read synthetic-notes/week 3 (copy)/ notes (1).txt · Done") because the parts are flex items. Not counted as a bug.
- **App (GitHub) step:** not reachable. Orbit chats accept only folder and Python calls (`components/orbit-chat.tsx:136`), and the chat that shows app steps (`app/chat/chat-app.tsx`) has no page on this branch. Not checked in the browser.

## Observations (not counted)

- `Move a → b` rows: the source name is inside the folder part, so only the destination name stays readable on a phone (also noted by the reviewer; not reached in the browser).
- Before 8a (on `main`): the summary removes everything up to the first "·" (`a.label.replace(/^[^·]+·\s*/, "")`). Folder labels have no "Folder ·" prefix, so a file named `week 3 · summary.md` would show as "summary.md", without the verb or the folder. Checked in code only.

## Extra run at `9396329` (fix round 7, not a full round)

The same three sets at 300, 320 and 375 light, 375 dark and 1280 light: round 2 `200` each time, 45 of 45 rows are 24 px with the status whole, and sideways scroll is 0. Bug 10 is fixed there: "Read synthetic-notes/…notes (1).txt", "Read synth…week 3 – summary.md" and "Read synthetic-notes/… .hidden.txt" at 375 (`shots/r7-odd-375-dark.png`). The bug 9 pair still reads differently at 300 (`shots/r7-long-300-light.png`). Bugs 11 and 12 remain.

## What I couldn't check (round 6)

- **Live requests** (live tests aren't allowed on #146).
- **App (GitHub) steps** in the browser (see above).
- **A real folder permission prompt** (faked) and real phones (headless Chrome only).

## Test files changed (round 6)

- `components/folder-step-names-tester.test.tsx`: new case for bug 10 (fails at `a5ed2a9`, passes at `9396329`).
