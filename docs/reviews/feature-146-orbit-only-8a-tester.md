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
