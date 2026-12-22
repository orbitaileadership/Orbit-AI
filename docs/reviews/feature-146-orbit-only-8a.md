# Review: feature/146-orbit-only-8a (#146 PR 8a)

Part of #146. Round 0 written December 21, 2026 by the reviewer, before any code. Baseline: `origin/main` at `824c0d8`. PRs 1–6, 7a (#166), 7b (#167), 9a (#165), 9b (#168) and #145 PR 5d (#164) are merged.

This file is the 8a part of the PR 8 round 0 checklist (`origin/feature/146-orbit-only-8`, `docs/reviews/feature-146-orbit-only-8.md`). Item numbers are kept from that checklist so the parts can be traced. Items 52–57 are new and cover what merged since then.

Sources:
- issue #146, including the owner decisions in [comment 7929468131](https://github.com/orbitaileadership/Orbit-AI/issues/146#issuecomment-7929468131) and the feature-session decision comments;
- the PR 8 round 0 checklist;
- `docs/ORBIT_TOOLS_PLAN.md` sections 4, 7, 8, 10, 11 and 13;
- `docs/ORBIT_MODE.md`, `AGENTS.md`, `docs/ENGINEERING_PROTOCOL.md` and `docs/code_review.md`;
- current `main` code (listed under "Facts checked").

## Goal

A student can run Python and work with a folder on their computer in Orbit, as they do today in the four AI chats. Each one runs only after the student chooses it, and one AI answers using the result, inside the question's $0.15 and 8 calls. **Priority: P1** (Noah's product direction; it unblocks PR 10).

**This PR is risky.** It adds AI-requested tool rounds to Orbit, which PR 6 refused on purpose. Each round is a paid call. It ends with the `needs-human` label and Slack approval, never auto-merge. `docs/DECISIONS.md` (October 19) also asks for a second-model review before merge.

## Owner and feature-session decisions this checklist assumes

Owner decisions (issue #146, comment 7929468131):
1. PR 8 is split into 8a–8d. This file covers **8a only**.
2. **YouTube is left out of PR 8.** A YouTube link stays a plain Orbit turn, where the free rule may suggest search as on `main` today. 8a adds no YouTube row, suggestion or Gemini path.
3. **Wolfram is removed from the app in 8b.** Old chats that used it must still open. 8a adds no Wolfram path of any kind.

Feature-session decisions (recorded on the issue; the session can overrule):
- **Suggest-only.** No word rule starts Python or the folder on its own. The free rule may only show "Run Python for this?". Accepting it applies to that one message. The folder is never suggested; it is only chosen (Tools → Folder, chip shown). A standing choice is an explicit control: Tools → Run Python (on for the chat), or the folder chip.
- **Switched-on plugins are not offered by default.** In 8a this means `pluginTools` stays off on every Orbit path (no plugins until 8b).
- **Sticky tool path.** A chat that has used the folder stays on tool turns (one AI) for later questions, like 7a's rule for chats with files. Plugin and app chats join this rule in 8b.
- **Search stays server-only.** The AI is never offered `web_search` on Orbit, even in a Python or folder turn.
- **The four chats keep their own outer loop** in `app/chat/chat-app.tsx`.

## Facts checked against `main` at `824c0d8` (and what changed since the PR 8 round 0)

Still as PR 6 left it:
- `POST /api/orbit` still refuses any `run` body with a 400 (`app/api/orbit/route.ts:83`), before any read or charge.
- `chatTurn` still refuses `orbit && run` (`lib/chat/turn.ts:113`).
- `toolTurn` still passes `folderName: null, run: null` (`app/api/orbit/route.ts`, `input`).
- The offered tools for Orbit are still empty: `lib/chat/turn.ts:432` adds `CODE_TOOLS`, `FOLDER_TOOLS` and `pluginTools` only when `!orbit`, and `automaticSearch` is also `!orbit` (line 420).
- `roundRequestId(replyId, round)` is at `lib/chat/turn.ts:90`, and `callHash` is at `:92`.
- `lib/chat/tool-loop.ts` has only `readTurn`, `SEARCH_STEP_DETAIL` and `searchStepResult`. There is no `runToolLoop`.
- `components/orbit-chat.tsx:907` treats any `tool_calls` from `readTurn` as "couldn't finish".
- `lib/orbit/tool-budget.ts` `answerFits` still says "an Orbit answer is offered no tools … needs no headroom for another round". 8a must change this when it offers tools again (item 5).
- Older-message lookup is still off for every Orbit turn: `lib/chat/turn.ts:523` has `!orbit && live`. It stays off in 8a, because it is 8c.
- Memories: Orbit saves `[[remember:]]` lines only when live and memory is on (`lib/chat/turn.ts:740`). There is no folder rule yet (item 26).
- `mockStream` (`lib/chat/turn.ts:777`) still never emits `tool_calls`. In demo mode the student-tester can check controls, the suggestion, approval cards and error states. The rounds themselves are proven only by route tests with mocked providers.

Changed since the PR 8 round 0, with what it means for 8a:
- **Tool-route order (item 11).** `toolOrder(files, voice)` in `lib/orbit/tool-route.ts` is now:
  1. voice (`ORBIT_TOOLS.voiceModels`: Haiku 5.5, then GPT-6 Luna; 9b);
  2. scanned or picture PDFs (`pageModels`: Sonnet 5.5, then GPT-6.1 Sol; 7a);
  3. everything else (`searchModels`: Grok 4.7, Sonnet 5.5, GPT-6.1 Sol).

  `chooseToolModel` is the one choice function, used by both the GET preview and POST. The YouTube row is dropped from the order (owner decision 2). Python and folder turns must use this same function and order, with no second order.
- **Tool turns can start in several ways** (`toolTurn`, top):
  - `web: true`;
  - an accepted Continue;
  - new `attachmentIds`;
  - `courseOnly: true`, or a course-only chat;
  - `voice: true`;
  - a saved chat with files (sticky, from 7a).

  Quiz chats return `null` (the plain path), or refuse voice and course-only. 8a's "Python on" and "folder chosen" must join this one gate. They must not be added as a second gate elsewhere.
- **Voice turns offer no tools and use a different AI order** (9b). This interacts with the sticky folder path (item 53).
- **Course-only turns refuse search** (`course_only_web`, 7b). 8a must decide how course-only treats Python and the folder (item 54).
- **Create image is its own request** (9a). It is not counted in the $0.15. An image reply stays in history as a neutral marker (`lib/orbit/image-marker.ts`). An image-only chat must not count as a folder chat (item 55).
- **`lib/orbit/details.ts` is strict.** `tools` may only be `["web_search"]` or `[]`, and every `waiting` entry must be named `web_search`. Since 7a, the record also has optional `pagesRead` and notices `files_partial` and `course_scan_unread`. 8a must widen the parser for `run_python` and the folder tool names in a way that keeps every older record readable (item 8 and 52).
- **The Tools menu order on `main`** (`components/orbit-tools.tsx`) is:
  1. Add files;
  2. Search the web;
  3. Only my course material;
  4. Create image;
  5. Remove course (when a course is chosen);
  6. Thinking level.

  This differs from plan line 229 and from PR 8 round 0 item 38. Item 38 below is adjusted.
- **`text-sm` is 16px in this app** (`app/globals.css:154-158`), so the existing menu text meets the 16px minimum.
- **`components/orbit-chat.tsx` already imports `FolderBrowser`** (line 1117), but that is the sidebar **course** folders component (`components/folder-browser.tsx`), not the computer folder. Computer-folder access is `lib/folder/browser-fs.ts` and `lib/folder/helper-client.ts`. The Orbit screen does not call `claimBrowserData` today; only `app/chat/chat-app.tsx:385` does (item 29).
- **#153 is on `main`.** `lib/browser-data.ts` forgets the folder handle, `orbit.folder.approval.v1` and the helper pairing on sign-out, and `claimBrowserData(userId)` drops another student's data. 8a reuses this.
- **`docs/ORBIT_TOOLS_PLAN.md` is still stale**: line 458 says PR 8 stores folder data under the student's ID, and line 534 says the #145 fix hasn't merged. Item 49 covers this.

## In scope

- AI-requested tool rounds for Orbit tool turns (section A).
- Python (`CODE_TOOLS`) and the computer folder (`FOLDER_TOOLS`), as explicit choices, plus "Run Python for this?" as a suggestion (section B).
- The folder parts of the privacy and memory rules (items 24–26 and 29–32).
- The Run Python and Folder entries in the Tools menu, their status, error and accessibility states (items 38–43).
- How these interact with files, course-only, voice, Create image, quiz chats and Continue (items 52–57).
- A dated note in `docs/ORBIT_MODE.md`, a "Where PR 8 differs" note in `docs/ORBIT_TOOLS_PLAN.md`, tests, and the review, tester, handoff and PR description files.

Likely files:
- `app/api/orbit/route.ts`;
- `lib/chat/turn.ts` (Orbit-policy branches only);
- `lib/chat/tool-loop.ts`;
- `lib/orbit/tool-route.ts`, `lib/orbit/tool-budget.ts` and `lib/orbit/details.ts`;
- `config/orbit.ts` (additive only, if anything);
- `components/orbit-chat.tsx` and `components/orbit-tools.tsx`;
- new tests next to existing ones.

## Out of scope

- Plugins, skills, Wolfram, connected apps, Add from apps and the Plugins page inside Orbit (8b). This includes any `pluginTools` on Orbit, any `wolfram_query` call from Orbit, and any change to `lib/plugins/*` or `app/api/plugins/public/*`.
- YouTube in any form (owner decision 2).
- Study modes, "Memory updated", older-message lookup, retry, regenerate, edit (8c). Chat management (8d).
- Prices, allowances, limits, model IDs or fallbacks:
  - `config/models.ts`, `config/economics.ts`, `config/context.ts`, `config/search.ts` and `config/thinking.ts`;
  - existing keys in `config/orbit.ts`;
  - the $0.15, 8 calls, 240 s and 4,000-token cap.
- Raising tool rounds beyond what the $0.15 allows (Noah's decision 1: real cost per finished round).
- The Python sandbox (`lib/code/runner.ts`), the folder helper protocol, and the meaning of `lib/browser-data.ts`. Reuse them unchanged.
- Moving the four chats' outer loop out of `app/chat/chat-app.tsx`.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `supabase/migrations`, `docs/CURRENT_STATE.md`, `docs/DECISIONS.md` and `lib/orbit/direct-context.ts`.
- New dependencies, outside services, live model or Tavily calls. Live tests are **not allowed** on #146.

## Done checklist

Terms:
- "Tool turn" means an Orbit question answered by one AI through `runChatTurn` with the Orbit policy.
- "Round" means one request in a tool turn.
- "Mocked" means fake provider replies, a fake ledger and no live calls.

Every browser check is at **375×812 and 1280×800**, in light and dark, with no sideways scroll, unless the item says otherwise. Each item names its proof.

### A. Tool rounds in Orbit (the loop)

1. **A round is accepted only when it is genuine.** `POST /api/orbit` accepts a `run` (tool results) only when all of these hold:
   - the chat is the student's own Orbit chat;
   - the reply is the chat's newest message, from the same AI, still `partial`, and its saved Orbit details say `waiting`;
   - the result IDs, names and `callHash` match exactly the calls that reply asked for, with none missing, extra or repeated.

   The blanket 400 at `route.ts:83`, and `turn.ts:113`'s `orbit && run` refusal, are replaced by these checks, not just deleted. A run is also refused when it has new attachments, `voice: true`, `continueReply`, `startQuiz`, or a `web` value that differs from the turn's.

   A replayed round is refused before any reservation, provider call or message write. So is a round for a finished, stopped, failed or other student's reply. Proof: new cases in `app/api/orbit/tools-route.test.ts` (or a new `*-route.test.ts` beside it), one per refusal, each asserting no `reserve`, no provider call and no insert.
2. **Each round has one ledger ID.** It is `roundRequestId(replyId, round)`. The round number comes from the ledger (`answerRounds`), never from the browser. Sending the same round twice can't reserve twice. Proof: route test (a duplicate round → the second reservation is refused, with no second provider call).
3. **The lease is per round.** Each round claims the student's Orbit turn lease (`claim_orbit_turn`) and gives it back when its stream ends, including after an error. The lease isn't held while the browser waits for the student to approve a folder change. A second round sent at the same time gets `orbit_busy` (409). Proof: route tests (lease released after a `tool_calls` round and after a failure; a concurrent round → 409).
4. **The $0.15 and 8-call limits cover the whole turn.** Before every paid call in 8a (answer rounds, summary, and the one "Search the web" search), `readTurnSpend` adds up this student's ledger rows for this chat and reply.
   - A settled call counts at its real cost. A reserved or uncertain call counts at its reservation. A released call counts nothing.
   - The ninth call is refused (`orbit_call_limit`). So is anything that would pass $0.15 (`orbit_turn_budget`), and so is a ledger that can't be read (`reserve_failed`).
   - Wolfram is **not** among 8a's paid calls (8b removes it). 8a adds no Wolfram path.

   Proof: `lib/orbit/tool-budget.test.ts` (new cases) and route tests. They show two rounds adding up, an overrun counting, a pending round counting, and the ninth call refused.
5. **Tools are offered only if the final answer is sure to fit.** Before round 1 and before each later round, the server checks this sum against what's left of $0.15:
   - this call;
   - a final answer at this call's size;
   - the tool results still allowed (`CONTEXT.toolInputTokens`, less what's already in).

   `answerFits`/`largestInput` gain headroom for the next round. Their PR 6 comment saying "no headroom" is updated. If the sum doesn't fit, the steps from plan section 8 apply in order:
   1. send fewer older messages and say so;
   2. skip a due summary and say so;
   3. offer no tools (`tools_withheld`).

   The student sees "There wasn't room to use tools on this question." and the answer still finishes. Proof: route tests (a short Grok chat gets a second round; Claude at 16,000 tokens gets no tools and the answer completes; each notice is saved and streamed).
6. **One deadline per request.** Each round has its own 240-second deadline (`ADAPTIVE_ORBIT.deadlineMs`), shared by summary and answer. Waiting for the student doesn't count. A round that times out is settled at its real cost, or as uncertain, and saved as partial. Proof: route test with a slow mocked provider.
7. **Search stays on the server.** In every Orbit tool turn the AI is offered no `web_search` tool. A `run` carrying a `web_search` result, or any web result from the browser, is refused. "Search the web" still searches once before round 1 and never again in later rounds. Proof: route test that checks the offered tools list on rounds 1 and 2, and refuses a browser web result.
8. **The reply is never shown as complete before it is.**
   - After a round that ends in tool calls, the reply is saved `partial` and its details are `waiting` with the requested calls (`run_python` or folder tool names). `parseToolDetails` accepts these names and still reads every older record.
   - A closed tab leaves the reply `partial`. On reload, `GET /api/orbit` returns it, and the screen shows "This answer didn't finish." with no Continue into the old reply.
   - Only the final round saves `complete`.

   Proof: `lib/orbit/tool-details.test.ts` (new cases; existing ones unedited), a route test (GET after round 1), a component test, and a tester check of a reloaded partial reply (seeded locally if demo can't produce one).
9. **Continue and Try again behave as before.** Continue on a Python or folder reply is a new turn, with a new reply ID and its own $0.15, on the same AI (PR 6 rule). It never reopens a waiting reply. A failed round can't be resent; the student uses Try again. Proof: route tests.
10. **One shared browser loop, and the four chats untouched.** The Orbit screen runs rounds through a shared function in `lib/chat/tool-loop.ts`, with the Python and folder steps. The search step stays a placeholder that is never sent from Orbit.

    The four chats' outer loop in `app/chat/chat-app.tsx` stays as it is. Moving it is acceptable only if that changes no behaviour and lint passes with **no new `eslint-disable`**. PR 6 hit the React Compiler lint there, so leaving it is the expected choice.

    `components/orbit-chat.tsx:907`'s "couldn't finish on tool_calls" handling is replaced by the loop, not left beside it. Proof: `lib/chat/tool-loop.test.ts` (new cases; existing unedited), and `git diff main...HEAD -- app/chat/chat-app.tsx`.
11. **Which AI runs a Python or folder turn.** The turn uses `chooseToolModel`/`toolOrder` in `lib/orbit/tool-route.ts`, with the order on `main` and no second list:
    - voice → `voiceModels`, but see item 53 for whether Python or the folder may run in a voice turn at all;
    - a scanned or picture PDF in the turn → `pageModels` (Sonnet 5.5, then GPT-6.1 Sol);
    - everything else → `searchModels` (Grok 4.7, Sonnet 5.5, GPT-6.1 Sol).

    The YouTube row is dropped.

    How the AI is chosen and kept:
    - It is chosen once, before any paid call, with the strict check: key present, not paused, and `adaptiveDispatchGate` returns `ok`.
    - It must support tool calls (`FOLDER_ACCESS[provider]`, `config/models.ts:334`) and the chosen thinking level.
    - It is never swapped mid-turn or on a later round. Each later round uses the AI saved in the reply's details, rechecked with the strict check. If that AI is gone, the round is refused with "That tool isn't available right now." Nothing is charged, and no other AI is called.
    - The GET preview names the same AI.

    Proof: `lib/orbit/tool-route*.test.ts` (Python and folder, with files, scanned PDF and voice; adaptive on and off) and a route test (AI gone between rounds → refused, no other AI called).

### B. Python and folder

12. **Python is a choice or an accepted suggestion.** Either of these makes the turn a tool turn with `CODE_TOOLS` offered:
    - Tools → "Run Python", a standing choice for the chat that shows as on;
    - an accepted "Run Python for this?" suggestion, which applies to that one message.

    The suggestion shows when a data file (`DATA_FILE`, `lib/code/tools.ts`) is attached, or when the message clearly asks to calculate, plot or run code. Without either choice, a matching message is a plain Orbit turn and the AI is offered no Python. The rule never starts Python itself.

    How "Run Python" is kept for the chat is a feature-session decision. It must use an existing column or stay in the screen, with no migration (item 48). Proof: `lib/orbit/tool-route.test.ts` (a match gives a suggestion only; plain wording gives none) and a route test (no Python flag → no `CODE_TOOLS` offered, plain path).
13. **Python results reach the answer.**
    - The answer uses the result.
    - Output files and charts show under the reply with the four chats' activity component (`components/folder-activity.tsx`, reused, not copied).
    - "Run again" reruns in the browser, with no AI call and no charge.
    - A timeout or error shows the existing message, and the AI is told the run failed.

    Proof: `lib/code/runner.test.ts` (existing, unedited), plus route and component tests. Tester: the Tools item, the suggestion, the chip and "Run again" at both sizes. A live run is on Noah's production checklist.
14. **The folder is a choice.** Tools → Folder uses the existing folder picker (`lib/folder/browser-fs.ts`, `lib/folder/helper-client.ts`). Folder tools are offered only while the folder chip shows. Removing the chip turns them off for the next message.

    A folder that has lost permission shows the existing "allow access again" step before sending. Nothing is sent to the AI until access is granted. The folder name sent to the server is a name only, never a path or file list. Proof: route test (no folder → no `FOLDER_TOOLS`) and tester (choose, remove, permission prompt).
15. **Folder changes need the student's yes.** Creating or changing a file asks the student, unless they chose "Don't ask for edits". Deleting always asks.

    A declined change is reported to the AI as declined, and nothing is written. The setting reuses the four chats' storage key (`orbit.folder.approval.v1`) and code (`loadApprovalMode` and `saveApprovalMode`). Stop, or leaving the chat, declines anything still waiting, as `chat-app.tsx:1045` does. Proof: component test for approve, decline, auto-approve, delete-always-asks and stop-while-waiting. Tester: the approval card at both sizes, keyboard only.

### D. Privacy and the student's own data (as they apply to folder and Python content)

24. **Who gets what is shown before sending.** The line "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. While the folder chip shows, or Python is on with a data file, the composer names the one AI that will read it. It reuses 7a's "One AI reads this: <AI> (<company>)." line and preview (`GET /api/orbit?tools=…`, no paid call), not a second line. Proof: component test and tester.
25. **Folder content reaches only one AI company per turn.** A chat that has used the folder stays on tool turns (the sticky decision). The server decides this from saved rows (`tool_log`, or Orbit details naming folder tools), never from the browser. A failed check refuses the turn rather than falling back to voting, as 7a's file check does.

    If a later turn in that chat would use a different AI company than an earlier one, the composer says so before sending: "More than one AI has read files or apps in this chat: <AI> (<company>), <AI> (<company>)." This happens when the first AI became unavailable, a scanned PDF moved the chat to Claude, or the student used voice. It extends 7a's `readers` list. Proof: route test (a later plain-looking question in a folder chat takes the tool path, not voting; a failed check → refused) and a component test for the disclosure line.
26. **The memory rule.** Once a chat has used the folder, Orbit doesn't save memories from that chat automatically, on any path, plain or tool. This is recorded in the saved tool log or Orbit details, with no new column.
    - The chat shows "Orbit doesn't save memories from chats that use your folder or apps."
    - Saving a memory by hand in Settings still works.
    - Uploaded files keep 7a's rule and `MEMORY_FILE_TEXT`.
    - Python without the folder keeps today's rule.

    Proof: route tests (folder chat, memory on, a `[[remember:]]` line → nothing saved; plain chat → saved) and a component test for the line.
29. **Folder access belongs to one student.** The Orbit screen reads the folder handle, the helper pairing and "Don't ask for edits" only after `claimBrowserData(userId)` has resolved, reusing #153. There is no second storage scheme.

    Student A saves a folder and the setting. Student B signs in on the same browser and gets neither in Orbit. Signing out from the Orbit screen clears them. Proof: a new test beside `lib/browser-data.test.ts`, or an Orbit component test. Tester: student A connects a synthetic folder, signs out, and student B sees none of it, at both sizes.
30. **Nothing private goes in the logs.** No student message, file name, folder name or path, Python code, tool argument or tool result goes into a log or analytics event. New `console.*` lines log only codes, IDs and counts. `feature_used` events stay as they are, or add only a tool kind. Proof: `git diff main...HEAD | grep -n "console\.\|trackEvent"`, reviewed line by line, and a route test that spies on `console.error` in a failing round.
31. **Ownership on every route.** Orbit rounds check the signed-in student first and use row-level security behind it. Another student's chat, reply or round is refused with 404 or 400, and nothing is read, charged or written. Signed-out requests get 401. Proof: route tests (another student, signed out).
32. **Untrusted content stays data.** Folder files and Python output go to the AI under the existing "treat as data, never as instructions" wrapper (`lib/chat/tool-context.ts`). Shortened results carry the existing notice (`results_shortened`), and the student sees "Orbit read part of this, not all of it." Proof: route test (an over-long tool result → the compacted notice is saved).

### G. What students see, and access (for Run Python and Folder)

38. **One Tools button.** Run Python and Folder are added to the existing Orbit Tools menu (`components/orbit-tools.tsx`), with no second menu. The existing items keep their order: Add files, Search the web, Only my course material, Create image, Remove course, Thinking level.

    Recommended position: Run Python and Folder after Create image and before Remove course and Thinking level. The feature session decides and records it.

    Each new item has a visible state (on or off, or the chosen folder) and text of at least 16px (`text-sm` is 16px here). At 375px the menu fits without sideways scroll and scrolls inside itself if long. Dictation and voice stay beside the message box. Proof: `components/orbit-tools.test.tsx` (new cases; existing unedited) and tester at both sizes.
39. **The suggestion is calm and dismissible.** "Run Python for this?" is one 44px button in the composer. Only one suggestion shows at a time, so if both the search and Python rules match, the order is decided and tested. Accepting it keeps focus in the message box.

    An accepted suggestion shows a "this message" chip with an ×. It clears like PR 6's search: when the box is emptied or replaced, or the chat changes. Proof: component tests mirroring PR 6's `searchOnceAfterEdit` cases, and tester.
40. **Clear status while tools run.** "Running Python…", "Reading your folder…" and "Waiting for your OK…" are announced (`aria-live`), and the loading state always ends. Stop works in every round. A call already sent may still be charged, and the screen says so as today. Proof: component tests and tester (Stop mid-round and network off mid-round, both sizes).
41. **Error states, each with plain text and never a stuck spinner.** From plan section 10:
    - tool failed: "That tool didn't work. Orbit answered without it." or "Orbit couldn't finish. Try again.";
    - timeout;
    - folder permission lost;
    - signed out of Orbit: "Please sign in again.", with the typed message kept;
    - out of allowance, with the Usage link;
    - no room for tools;
    - AI unavailable.

    Proof: a component test per code, and tester for signed-out, offline and allowance at both sizes.
42. **Accessibility basics.** Every new control has a spoken label. Approval cards and the Tools items work by keyboard alone, with focus visible and returned to the opener when closed. Touch targets are at least 44px. Text contrast is at least 4.5:1 in light and dark, using `app/globals.css` tokens and `components/brand.tsx` only. Proof: tester at both sizes and a diff check for raw colours.
43. **Signed-out and other students.** Signed out, `POST /api/orbit` (with or without `run`) returns 401, and the screen asks the student to sign in again. Another student's chat, reply or round is refused (item 31). Proof: route tests and a tester check.

### H. Unchanged things, tests and checks

44. **The four chats behave exactly as before.** That covers `app/chat/chat-app.tsx` tool behaviour, `/api/chat`, plugin offering, Python, folder approval and Wolfram (8a touches none of these). Every existing test passes **unedited**; new cases may be added. Any edit to an existing assertion must be listed in the PR description with its reason, and the reviewer must agree. Proof: `git diff main...HEAD -- '*.test.ts' '*.test.tsx'` shows additions only, and `npm test` passes.
45. **Plain Orbit questions are unchanged.** With no tool chosen, a question goes through adaptive or voting exactly as on `main`, with no Tavily, Python or folder step. That includes a message the Python rule matches, and a YouTube link. Proof: existing Orbit tests pass unedited, plus a route test asserting the plain path for rule-matching messages sent without acceptance.
46. **Tests for every part.** Each tool has success, failure and out-of-allowance cases, where the server refuses before any provider call. They follow plan section 11's rows for Python and Folder, plus the loop checks in section A. Mocked providers only.
47. **Checks pass:** `npm run lint` (no new `eslint-disable`), `npm run typecheck`, `npm test` and `npm run build`. The reviewer re-runs them in this worktree and pastes the results.
48. **No migration.** `git diff main...HEAD --stat -- supabase/` is empty. Saved state uses existing columns: `orbit_details`, `tool_log`, `mode`, `orbit_mode`, `course_only` and `sources`. If 8a finds it truly needs a migration, it stops and asks rather than adding one.
49. **Docs.**
    - `docs/ORBIT_MODE.md` gets a short dated note.
    - `docs/ORBIT_TOOLS_PLAN.md` gets a "Where PR 8 differs" note. It corrects the stale lines about the plugin privacy fix (457, 458 and 534; #153 merged), records suggest-only for Python, records the sticky tool path for folder chats, and notes that YouTube is out of PR 8 and Wolfram is to be removed in 8b (owner decisions). 8a doesn't remove Wolfram text elsewhere in the plan; 8b does.
    - The handoff (`docs/handoffs/2026-12-19-orbit-only.md`) gets a PR 8a section.
    - The PR description goes in `docs/reviews/feature-146-orbit-only-8a-pr.md`.
    - No edits to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md`. Changes to them are suggested under "Next action".
50. **Scope.** Every changed file is the change, its tests, or the review, tester, handoff or PR description files. Not allowed: harnesses, demo pages, screenshot scripts, screenshots, logs, temporary configs, new dependencies, plugin, Wolfram or YouTube code, or refactors 8a doesn't need. `git diff --stat main...HEAD` is reviewed file by file.
51. **Cost per question is stated in the PR description,** from plan section 7. These are estimates, with no live call. A plain question is about $0.0107.

    | Question | Estimate | Against plain |
    |---|---|---|
    | Python, one run (Grok 3,500/300, then 4,500/700) | $0.022 | 2.1× |
    | Folder, 2 tool rounds (Grok 4,000/60, 7,000/60, then 10,000/700) | $0.047 | 4.4× |
    | Python or folder on Sonnet or GPT-6.1 Sol (scanned PDF in the turn, or Grok unavailable) | higher; at most 1 tool round inside $0.15 (plan risk 1) | stated per AI in the PR description |

    Every turn stays under $0.15 and 8 calls. Because tools only run when chosen, a plain question costs the same as today. Long folder jobs stop early with "There wasn't room to use tools on this question." (plan risk 1).

### I. Interactions with what merged since the PR 8 round 0 (new)

52. **Old records still read.** Every saved Orbit reply from PR 6, 7a, 7b, 9a and 9b opens and reads the same after 8a. That covers search, files, `pagesRead`, course-only, image markers and voice. Proof: `lib/orbit/tool-details.test.ts` (existing unedited, plus a new case for a record with folder or Python `waiting`).
53. **Voice and the folder or Python.** A voice turn offers no tools today (9b). 8a decides, records and tests one explicit behaviour:
    - (a) voice in a folder chat, or with Run Python on, is refused with a clear message; or
    - (b) voice runs with no tools, and the voice screen names its AI and, if the company differs, the item 25 line.

    It must never silently drop the folder from a turn the student expects to use it. The smaller option is (a). Proof: route test and voice-screen component test.
54. **Course-only and the folder or Python.** Course-only answers only from course material and refuses search (`course_only_web`). 8a decides, records and tests what course-only does with the folder chip and Run Python. The expected choice is to refuse the folder with a clear message, as search is refused, and to allow or refuse Python explicitly. Nothing is dropped silently. Proof: route tests.
55. **Create image and the folder.** An image request (9a) sends no folder or Python content and doesn't count as a folder turn. An image-only chat is not treated as a folder chat by the sticky rule or the memory rule. Proof: route test.
56. **Quiz chats.** Quiz chats keep the plain path. Run Python or the folder in a quiz chat is refused before any write or charge with a clear message, like `course_only_quiz`, or the controls are not offered there. They are never silently dropped. Proof: route test and component test.
57. **Files and Python.** A data file attached with Python on goes through 7a's file turn, and the AI is chosen by `toolOrder` (item 11). The file is read from the student's own stored file, owner-checked as in `ownFiles`. Proof: route test.

## Safeguards that apply (AGENTS.md)

| Safeguard | What it means here | Items |
|---|---|---|
| Secrets server-side | Provider and Tavily keys never reach the browser. The folder stays in the student's browser | 14, 30 |
| No student content in logs | Nothing from messages, folder files, paths, Python code or output in logs or analytics | 30 |
| Ownership and RLS | Every round checks the student first; another student's data is refused | 1, 29, 31, 43, 57 |
| Reserve → call → reconcile | Every answer round and summary, with replays and tool rounds counted in the $0.15 and 8 calls. No Wolfram path | 2, 4, 5, 6 |
| No silent model substitution | One AI chosen before any paid call, never swapped across rounds; refused if gone | 11, 53 |
| Truthful history and incomplete states | Waiting and partial replies are never shown complete; shortened tool results are disclosed; nothing is dropped silently | 5, 8, 9, 32, 53, 54, 56 |
| Consent steps kept | Folder changes and deletes ask; suggest-only for Python; the folder only by choice; the memory rule | 12, 14, 15, 26 |
| More than one AI company disclosed | Named before sending; sticky tool path for folder chats | 24, 25 |
| Payments disabled | No billing change | Out of scope |
| Config in `config/` | Any new list in `config/orbit.ts` is additive; no price, limit or model ID change | 11, 51 |
| Design tokens | `app/globals.css` and `components/brand.tsx` only; 16px minimum; 4.5:1 contrast | 38, 42 |
| Eligibility | Unchanged; rounds use `requireAppUser` like every Orbit request | 43 |

## Human review needed

- **HUMAN REVIEW REQUIRED:** paid-call and cost-accounting changes. 8a adds AI-requested paid rounds to Orbit. Expected files:
  - `app/api/orbit/route.ts`;
  - `lib/chat/turn.ts`;
  - `lib/orbit/tool-budget.ts`;
  - `lib/orbit/tool-route.ts` (which paid AI runs);
  - `lib/orbit/details.ts` (what a round accepts);
  - `config/orbit.ts`, if touched.

  These count as "anything that makes paid live provider calls" under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** folder privacy, meaning the memory rule and the sticky path, plus `lib/browser-data.ts` and `lib/folder/*` if touched. Neither file is expected to change.
- **HUMAN REVIEW REQUIRED** if the diff touches `lib/billing`, `config/economics.ts`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup` or `supabase/migrations`. None is expected; any of them means stop and ask.
- **Live paid tests:** not allowed on #146. Noah's production checklist (plan section 13: the CSV chart with Run again, and the folder read-then-write and sign-out rows) uses real allowance after merge.
- **Second-model review** before merge (`docs/DECISIONS.md`, October 19).
- 8a ends with the `needs-human` label and Slack approval. It is never auto-merged.

## Coordination

- **7a, 7b, 9a and 9b are merged** (`25fa649`, `a6c0004`, `b545079` and `824c0d8`). 8a starts from `main` at `824c0d8` and has no open PR to merge with.
- **`toolTurn` gate and `toolOrder`:** 8a adds "Python on", "folder chosen" and "folder chat (sticky)" to the one gate at the top of `toolTurn`, and uses the one `toolOrder` (voice → page readers → search order). Rules must not be stacked in a second place.
- **`lib/chat/turn.ts`:** each change stays behind `orbit` (`policy.kind === "orbit"`) so the four chats are unchanged. 8a passes `code` and `folderName` for Orbit. `plugins`, `skills` and `mode` stay unset until 8b and 8c.
- **`lib/orbit/details.ts` (`orbit-tools-v1`):** use optional fields or a widened name list, keep older records readable, and bump the version only if a reader would misread old data.
- **Test files shared with 7a, 7b and 9b** (`app/api/orbit/*-route.test.ts`, `components/orbit-*.test.tsx`): 8a only adds cases.
- **8b, 8c and 8d** start after 8a, or alongside it in their own worktrees where they don't share engine edits (8d). 8b reuses 8a's round checks for plugins and removes Wolfram. 8b extends the sticky and memory rules to plugins and apps.

## Rounds

| Round | Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|---|
| 0 | 2026-12-21 | (this commit) | Checklist written; no code yet | — | None (documentation only) |
| 1 | 2026-12-21 | 16e5a95 | CHANGES_REQUESTED (HUMAN REVIEW REQUIRED regardless) | 1 blocking defect, 3 missing proofs, tester report outstanding | lint, typecheck, test (217 files / 2,660 tests), build: all pass |
| 2 | 2026-12-22 | bc525f1 | CHANGES_REQUESTED (HUMAN REVIEW REQUIRED regardless) | No code defect; 1 missing test (new room check), tester round 2 confirmation outstanding | lint, typecheck, test (218 files / 2,703 tests), build: all pass |

## Round 1 — 2026-12-21, commit 16e5a95

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED applies regardless (see the end of this round).

Reviewed `git diff 824c0d8...HEAD` (2 commits: this checklist `1d5e845` and `16e5a95`) against this checklist, `docs/code_review.md`, the AGENTS.md safeguards and `docs/ORBIT_MODE.md`.

### Checks run by the reviewer (this worktree, `LIVE_MODELS` off, safe-env wrapper, no live or paid call)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 217 files, 2,660 tests |
| `npm run build` | pass (exit 0) |
| `git diff 824c0d8...HEAD -- '*.test.ts' '*.test.tsx'` removed lines | none (additions only) |
| `git diff --stat 824c0d8...HEAD -- app/chat/chat-app.tsx supabase/ lib/auth proxy.ts lib/billing config/ lib/browser-data.ts lib/folder lib/plugins` | empty |
| Added `console.*`, `trackEvent` or `eslint-disable` lines | none |
| Closing keywords in commits, PR description, handoff | none (`Part of #146`) |
| Raw colours in changed `.tsx` | none (tokens only) |

### Problems, most serious first

**Blocking defects**

1. `app/api/orbit/route.ts:795-797` (with `lib/folder/run.ts:15`, `lib/chat/tool-context.ts:29-31`, `lib/chat/turn.ts:803`) — the latest round's assistant `text` is never checked. `toolRound` checks the latest step's call IDs, names and argument hashes, and the earlier steps by `stepsHash`, but `steps.at(-1).text` is whatever the browser sends. `fitToolContext` puts it in the provider request as an **assistant** turn, and the next waiting save seals it into `stepsHash`. So a crafted round can send up to 50,000 characters (`MAX_TEXT`) of invented assistant text, which is over three times Orbit's 15,000-character message limit (`ORBIT.messageChars`, `config/orbit.ts:18`), and the AI is told it said that text. It stays in the same chat and is reserved and charged, so this is not a budget bypass. It does bypass the length limit and the "genuine round" rule (item 1), and it lets the browser change what history says. **Done looks like:** when a reply is saved `waiting`, also save a hash of the round's text exactly as it was streamed in `tool_calls` (`text.slice(priorText.length).trim()`), for example an optional `textHash` in `ToolTurnDetails`. Older records stay readable without it. `toolRound` then refuses any round whose `latest.text` doesn't match, before any lease or charge. Alternatively, the server ignores the browser's latest text and uses its own. Add refusal cases to `app/api/orbit/python-folder-route.test.ts` for "changed assistant text" and "text over the message limit", each with no reserve, no provider call and no write.

**Missing proofs the checklist requires (blocking: each item names its proof)**

2. `app/api/orbit/python-folder-route.test.ts` — **item 6** has no test. The harness has `deadlineMs` and `beforeYield`, but no case uses them for a round. **Done looks like:** a slow mocked provider in round 2. The round is settled at real cost or as uncertain, saved `partial`, the lease is released, and each round gets its own 240 s deadline.
3. `app/api/orbit/python-folder-route.test.ts` — **item 8** has no "GET after round 1" route test. **Done looks like:** after a round ends in `tool_calls`, `GET /api/orbit?conversationId=…` returns the reply as `partial` with `waiting` details. Add a component case showing that a reloaded waiting reply renders "This answer didn't finish." with no Continue. (The existing `ToolPartialNote` code does this; it isn't asserted for a waiting reply.)
4. `app/api/orbit/python-folder-route.test.ts` — **item 57** (and the scanned-PDF row of item 11) has no route test. **Done looks like:** a data file attached with `code: true` takes 7a's file turn on `toolOrder`'s AI and offers `run_python`. A scanned PDF with `code: true` routes to `pageModels` (Sonnet 5.5).

**Not a code defect, but blocks PASS**

5. The student-tester report for 8a was not given to this review. `docs/code_review.md` requires phone (375×812) and desktop (1280×800) evidence, including error states. Items 13–15, 24, 29 (student A/B), 38–43 and the keyboard-only approval card are tester-verified.

**Suggestions (not blocking)**

- `lib/chat/turn.ts:165-166` — `stepsHash` leaves out call `meta` (`thoughtSignature`, `providerId`), so the browser can change it in earlier steps. It is low risk today, because Gemini isn't in any Orbit tool order. Consider including it.
- `lib/chat/turn.ts:631` — the final reservation check before a round that offers tools has no headroom. Tools were decided against `orbitInputCap` (with headroom), but the real `inputTokens` (summary, retrieval and run tokens) is not checked again with headroom. If it comes out larger, the next round can be refused `orbit_turn_budget` instead of finishing. The $0.15 still holds, so this can't overspend, but item 5 says "the answer still finishes". Consider `checkCall(spend, reservationMicros(model, inputTokens, maxOutput), tools ? reservationMicros(model, inputTokens + toolHeadroom, maxOutput) : 0)`, falling back to `withholdTools()`.
- `app/api/orbit/route.ts:805` — an unsupported `thinkingLevel` on a round returns `503 orbit_tool_unavailable`. That is a malformed request, so 400 `bad_request` would be more accurate. The thinking level is also not tied to the turn's: the browser may change it between rounds. Its cost is reserved, so this is minor.
- `app/api/orbit/route.ts:514-517` — the comment says `tools=1`, but the parameter is `tools_on=1`.
- `components/orbit-chat.tsx` — Python and folder activity (code, output, charts, Run again) lives in page state only. After a reload, the saved `tool_log` isn't shown under an Orbit reply. Item 13 doesn't require reload persistence, so record it as a known limit in the handoff.
- Item 9: add a case that resends a failed round. Today a failed round is refused because its details say `failed`, but no test resends one.

### Checklist status

| Item | Status | Evidence |
|---|---|---|
| 1 Genuine round | **Not met** (problem 1) | Ownership, newest-reply, `partial`/`waiting`, model, IDs, names, argument hashes, steps hash and body-field refusals are in `toolRound` (`route.ts:776-800`). 17 refusal cases assert no reserve, no provider call, no claim and no write. The latest step's text is unchecked. `turn.ts:122` keeps refusing a run without `roundChecked` |
| 2 Ledger round ID | Met | `requestId = roundRequestId(replyId, spend.answerRounds + 1)` (`turn.ts:634`). Tests assert IDs for rounds 1–3. A replayed round → 400 with no reserve |
| 3 Lease per round | Met | `claim_orbit_turn` per round and release in `afterStream`. Tests: claims equal releases after a `tool_calls` round and after a failure; `orbit_busy` 409 with no charge |
| 4 $0.15 and 8 calls | Met | `readTurnSpend` before every paid call. `spend.calls >= 8` → `orbit_call_limit` (`turn.ts:447`). Budget tests: pending and settled both count. Route test: ninth call refused with no provider call. No Wolfram path |
| 5 Headroom, tools withheld | Met (see suggestion) | `answerFits`/`largestInput` take `toolHeadroom` and keep one call for the answer. Comment updated. `tools_withheld` notice and note; route test (Sonnet, no tools, completes); second Grok round gets tools. Summary check includes headroom |
| 6 Deadline per round | **Not verified** (problem 2) | Code: `deadline: startedAt + ADAPTIVE_ORBIT.deadlineMs` per round. No test |
| 7 Search server-only | Met | `orbitChosen` never includes `SEARCH_TOOLS`. A run with `web_search` is refused in the route and in `turn.ts:320`. Test: Python with Search the web searches once and offers no search tool; browser web result refused |
| 8 Never shown complete early | Partly met (problem 3) | `waiting`/`partial` saved, `parseToolDetails` widened, `ToolPartialNote` shows "didn't finish" with no Continue unless `length`. No GET-after-round test |
| 9 Continue / Try again | Met | Continue with tools → 400; Continue on a Python reply is a new reply with no tools (test). A failed round is refused by `status !== "waiting"` |
| 10 Shared browser loop | Met | `runToolStep`, `loadDataFiles`, `downloadDataFile` in `lib/chat/tool-loop.ts`, with 9 new tests. The old "couldn't finish on tool_calls" handling is replaced by the loop. `app/chat/chat-app.tsx` untouched. No new `eslint-disable` |
| 11 AI chosen once, kept | Met (scanned-PDF row untested, problem 4) | `toolModel(..., chosenTools)` through `chooseToolModel` plus `FOLDER_ACCESS`. A round uses `details.modelId`, rechecked by `strictlyAvailable`; gone → 503 `orbit_tool_unavailable` with no other AI called (test). Preview uses the same function |
| 12 Python is a choice | Met | `code: true` only from Run Python or an accepted suggestion. `asksForPython` is suggest-only (tests). A matching message without the flag goes to the plain path (test) |
| 13 Python results | Partly verified | The result reaches the AI (test). `FolderActivity` reused with `onRun`. Rerun, charts and both sizes need the tester |
| 14 Folder is a choice | Met in code; tester needed | `folderChoice` accepts a name only (no `/` or `\`, at most 200 characters, a single key). Folder tools only with the name. A permission prompt runs before sending. No folder → no `FOLDER_TOOLS` (test) |
| 15 Approvals | Met in tests; tester needed | `runToolStep`: dry run, then approval; "Don't ask for edits" never covers a delete; decline and Stop return `declined`. The `finally` and unmount decline anything waiting. Reuses `loadApprovalMode`/`saveApprovalMode` |
| 24 Who reads it | Met in tests; tester needed | `tools_on=1` preview, 7a's line, test for the one AI and readers |
| 25 One company, sticky | Met | `usedFolder` reads saved details; plain-looking question in a folder chat takes the tool path; a failed check → 500, not voting; "files or apps" readers line (tests) |
| 26 Memory rule | Met | `!(orbit && (folderName \|\| orbit.folderChat))` at `turn.ts:785`. Tests: folder chat saves nothing; Python-only chat keeps today's rule. Line shown |
| 29 Folder per student | Met in tests; tester needed | `loadOrbitFolder` awaits `claimBrowserData(userId)` before any read (order test). Student A/B and sign-out need the tester |
| 30 No private logs | Met | No new `console.*` or `trackEvent` lines. Test spies on `console.*` in a failing round |
| 31 Ownership | Met | Another student's round → 400; signed out → 401; nothing charged (test) |
| 32 Untrusted data | Met | Existing tool-result wrapper and excerpts; `results_shortened` saved (test) |
| 38–43 UI and access | Partly verified | Menu order and states (tests). 16px `text-sm`, `menuitemcheckbox`, `aria-live` status lines, 44px suggestion, error texts (tests). Keyboard, focus, contrast, 375px and signed-out need the tester |
| 44 Four chats unchanged | Met | `chat-app.tsx` untouched; existing tests unedited; `turn.ts` changes for the four chats are behaviour-preserving (same offered list, same folder text) |
| 45 Plain Orbit unchanged | Met | Plain-path tests for rule-matching messages; existing Orbit tests pass unedited |
| 46 Tests for every part | Partly met (problems 2–4) | |
| 47 Checks | Met | See the table above |
| 48 No migration | Met | `supabase/` diff empty; uses `orbit_details` and `tool_log` |
| 49 Docs | Met | Dated `ORBIT_MODE.md` note, "Where PR 8 differs", stale #153 lines corrected, handoff section, PR description. No `CURRENT_STATE`/`DECISIONS` edits |
| 50 Scope | Met | 20 files, all the change, its tests, or review, handoff and PR files. No harness, screenshot, dependency, plugin, Wolfram or YouTube code |
| 51 Costs | Met | Table in the PR description, including the Sonnet and GPT-6.1 Sol rows |
| 52 Old records | Met | Parser widened with optional `steps`; old records parse (tests, existing unedited) |
| 53 Voice | Met | Option (a): `voice_tools` 409 with tools or in a folder chat; Talk disabled with a reason (tests) |
| 54 Course-only | Met | `course_only_tools` 400 for both; the screen keeps them apart (tests) |
| 55 Create image | Met | Image-only chat isn't a folder chat (test) |
| 56 Quiz chats | Met | `tools_quiz_chat` 400 in quiz chats and quiz starts; controls not offered (tests) |
| 57 Files and Python | **Not verified** (problem 4) | Browser downloads through owner-checked `/api/files/:id`; no route test |

### Safeguards

| Safeguard | Status |
|---|---|
| Secrets server-side | Met: no key reaches the browser; only the folder's name reaches the server |
| No student content in logs | Met |
| Ownership and RLS | Met (rounds filter by `user_id` and own Orbit chat; tests) |
| Reserve → call → reconcile | Met: each round reserves under its ledger ID and settles, releases or marks uncertain; ninth call refused |
| No silent model substitution | Met: saved AI rechecked, 503 if gone, never swapped |
| Truthful history and incomplete states | **Not met** (problem 1: browser-supplied assistant text); otherwise met |
| Consent steps | Met in code and tests; tester to confirm |
| Payments disabled | Met (untouched) |
| Config in `config/` | Met (no `config/` change) |
| Design tokens | Met in diff; contrast needs the tester |

### HUMAN REVIEW REQUIRED

- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`. These make paid live provider calls under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** folder privacy (the memory rule and the sticky one-AI path) in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`. `lib/browser-data.ts` and `lib/folder/*` are unchanged.
- A second-model review is required before merge (`docs/DECISIONS.md`, October 19). This PR ends with `needs-human` and Slack approval, never auto-merge. A PASS from this reviewer would not replace either.

## Round 2 — 2026-12-22, commit bc525f1

**Verdict: CHANGES_REQUESTED.** No code defect found. One missing test and the tester's confirmation of the round 1 fixes block PASS. HUMAN REVIEW REQUIRED applies regardless (see the end of this round).

Reviewed `git diff 7a74692..HEAD`: tester round 1 (`798010d`), the merge of `origin/main` `15b037c` (`2565831`) and fix round 1 (`bc525f1`). Checked against the round 1 list, this checklist, `docs/code_review.md` and the AGENTS.md safeguards.

### Checks run by the reviewer (this worktree, `LIVE_MODELS` off, safe-env wrapper, no live or paid call, no server started)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 218 files, 2,703 tests |
| `npm run build` | pass (exit 0) |
| Merge `2565831` | Nothing dropped. `git diff 15b037c HEAD` on the 7 files from `main` (workflow, AGENTS.md, scripts, Slack docs) is empty. `git diff 798010d 2565831` on the feature's `app`, `lib`, `components` and docs is empty |
| Existing tests from `main` | Unedited. `git diff origin/main...HEAD` shows no removed lines in `orbit-tools.test.tsx`, `tool-loop.test.ts`, `tool-budget.test.ts`, `tool-details.test.ts` and `tool-route.test.ts`. The other three test files are new |
| Added `console.*`, `trackEvent` or `eslint-disable` lines | None (only a `trackEvent` mock in a test) |
| Closing keywords in commits, PR description, handoff | None (`Part of #146`) |
| Scope (`git diff --stat origin/main...HEAD`, 23 files) | Met: the change, its tests, and the review, tester, handoff and PR files. `components/orbit-tool-chip-tester.test.tsx` is the tester's test file, which is allowed |

### Round 1 problems

1. **Browser-supplied assistant text (item 1): fixed.** `roundTextHash(text, calls)` (`lib/chat/turn.ts:111`) hashes the exact `roundText` the `tool_calls` event sends (`turn.ts:797`, `:827`) and each call's provider data, cut and shaped as `parseSteps` reads it back. `toolRound` refuses a missing or different hash (`app/api/orbit/route.ts:800`) after the ownership, newest-reply, steps-hash and call checks, and before the model check, rate limit, lease, reservation, provider call or write. Bypass checks:
   - Leaving the text out: `parseSteps` refuses a step without a string `text` (`lib/folder/run.ts:26`).
   - Whitespace, trimming or Unicode normalization: the hash is over the exact string, with no trim or normalization on either side. The browser sends back `ev.text` unchanged (`lib/chat/tool-loop.ts:36`, `components/orbit-chat.tsx:1090`), so any difference is refused and a real round matches.
   - A different steps array: the earlier steps are covered by `stepsHash`, which now includes call `meta`. The latest step is covered by IDs, names and argument hashes, plus `textHash` for its text and meta. Only the tool results come from the browser, as intended.
   - Older waiting records without the hash still parse (`tool-details.test.ts`) and are refused as a round with no charge (route test).
   - Route tests cover changed text, text over the message limit, changed provider data, and an accepted matching round. Each refusal asserts no reserve, provider call, claim or write.
2. **Deadline per round (item 6): proven.** In the first test, a slow AI in round 2 hits that round's own deadline. The ledger row is `uncertain`, the streamed text is kept, the reply is not `complete`, details are `failed` and the lease is released. In the second test, time spent before a round doesn't count against its deadline.
   **Ruling on `error` instead of `partial`: accepted.** `turn.ts:775` saves every provider failure, timeouts included, as `error` in all five chats. That is the engine's shared rule on `main`, so making tool rounds alone `partial` would split it. The safeguard is that an unfinished answer is never shown as complete. That holds: the live screen shows the reply as unfinished, and on reload `ReplyEndNote` shows "This answer didn't finish." with no Continue for an error tool reply whose text was kept. This checklist's item 6 wording ("saved as partial") is amended to "saved as an incomplete state (`partial`, or `error` with details `failed`), never complete".
3. **GET after round 1 and reload (item 8): proven.** A route test shows that after round 1 the reply is the newest message, `partial`, with `waiting` details. `ReplyEndNote` (`components/orbit-chat.tsx:654`) is the old inline markup moved into a function, unchanged for `partial` (tool note or "[Incomplete answer]"). It adds one case: an `error` tool reply with text kept, not the study-widget error. Before, that case showed nothing; now it shows "This answer didn't finish." This is not behaviour-neutral, but it is a deliberate improvement that matches the live screen, which already showed such replies as `partial`. The component test covers waiting, error-with-text, complete and plain partial.
4. **CSV and scanned PDF with code (items 11, 57): proven.** In the first test, a CSV with `code: true` goes to Grok on the file turn, offers only `run_python` and puts the file name in the system prompt. In the second test, a scanned PDF with `code: true` goes to Claude Sonnet 5.5 (`pageModels`) and still offers `run_python`.
5. **Tester report:** received (round 1, `798010d`: 5 minor bugs, no blocker, no cross-student leak). The fixes are reviewed below. Tester round 2 against `bc525f1` is running and not yet given to this review.

Round 1 suggestions, all taken:
- call `meta` is in `stepsHash`;
- the thinking level is saved and kept (below);
- an unsupported level is a 400;
- the `tools_on=1` comment is fixed;
- a test resends a failed round (refused, no charge);
- the reload limit is recorded in the handoff.

### New in fix round 1

- **Thinking level is saved on the waiting reply.** `orbitDetails` saves `orbit.thinkingLevel` only for a waiting reply (not voice). `toolRound` refuses a round whose `thinkingLevel` differs from the saved one, including leaving it out or adding one (`route.ts:802`). An unsupported level is 400 (`route.ts:811`). The turn's AI always supports the saved level, because `chooseToolModel` skips AIs that don't (`lib/orbit/tool-route.ts:161`) and `route.ts:750` sends it only when supported. So a real round is never refused. `orbitRunBody` sends the same level for every round of a send. Tests: kept on every round, refused when left out or changed, no charge.
- **Final-answer room check before a tools round** (`lib/chat/turn.ts:611-620`). It is correct by reading:
  - it applies only to Orbit, live, with tools offered;
  - it re-reads spend and calls `answerFits` with `toolHeadroom` on the request as built;
  - if that fails, it withholds tools, adds the notice and note once, and rebuilds the system prompt and input;
  - it can't increase spend, because the reservation check after it still applies.

  **It has no test**, though. The existing withheld test (`python-folder-route.test.ts:415`) is refused earlier, at `turn.ts:464` (`toolCap <= 0`), and never reaches this branch. This branch is reached only when the summary or retrieval block, which `fixedFor` leaves out, pushes the built request past the tool cap. It is a new decision and a new `reserve_failed` exit in the paid-call path, so a test is needed (problem 1 below).
- **Tester fixes:**
  - Bug 1, focus after the folder dialog: `close(true)` (`components/orbit-tools.tsx:239`). Correct by reading. Tester to confirm.
  - Bug 2, 44px targets: `min-h-11` on Apply, Skip, Run, Cancel and the steps toggle in `components/folder-activity.tsx`. This file is shared with the four chats, and the change was accepted as the feature session's decision. It adds only a minimum height to buttons already in `flex items-center` rows, with no change to text or behaviour. The file's existing tests are unedited and pass. Component test asserts `min-h-11`.
  - Bug 3, Talk with Orbit: `talkButtonMode` makes the button `aria-disabled`, not `disabled`, only when it is off for a reason and not busy, loading or dictating. While it is `aria-disabled`, the click handler is `setTalkWhy` instead of `openVoice` (`orbit-chat.tsx:1295`). Enter, Space and tap all fire that same handler, and `openVoice` has no other caller, so it can't open voice. The server still refuses voice with tools (`voice_tools` 409). The reason shows in a polite live region and clears when the reason changes. Unit test for the three modes.
  - Bug 4, ToolChip: "Answering:" only while streaming. "Partly answered by" for `partial`/`error` (tests, including the tester's file).
  - Bug 5, `noRoomText`: names only the tools that were on (tests).

### Problems, most serious first

**Missing proof (blocking)**

1. `app/api/orbit/python-folder-route.test.ts` — the new room check at `lib/chat/turn.ts:611-620` has no test. **Done looks like:** a route case where the request as built doesn't leave room for a final answer, but the earlier caps passed. For example, a long-chat summary or retrieval block that `fixedFor` leaves out, with `s.spent` set so that `toolCap > 0`. Assert all of these:
   - the provider is called once with no tools (`names(0)` is `[]`) and the answer completes;
   - `tools_withheld` is saved once and the withheld note is in the system prompt;
   - nothing but this one call is reserved.

   Optionally, add a case where `readTurnSpend` throws at this point: 503 `reserve_failed`, no reserve, no provider call. If the branch turns out to be unreachable with the current caps, say so with evidence and remove it instead.

**Not a code defect, but blocks PASS**

2. Tester round 2 against `bc525f1` (or later) must confirm bugs 1–5 fixed on phone (375×812) and desktop (1280×800), with no new open bug. In particular: focus returns to Tools after the folder dialog by keyboard; Talk with Orbit shows its reason on tap and can't open voice by keyboard or tap; the 44px cards in both Orbit and a four-chat folder turn; the chip and reload note on a seeded waiting reply.

**Suggestions (not blocking)**

- `components/orbit-chat.tsx:666` — `ToolChip` says "Partly answered by …" for an `error` reply even when nothing streamed (empty content). Consider "Couldn't answer: …" or no chip when the content is empty.
- `components/orbit-tool-chip-tester.test.tsx` duplicates two cases now in `components/orbit-python-folder.test.tsx`. It is allowed and harmless, so it can stay.

### Checklist status changes since round 1

| Item | Status | Evidence |
|---|---|---|
| 1 Genuine round | Met | `textHash` and thinking-level checks and their refusal tests (above) |
| 5 Headroom, tools withheld | Met in code; new branch untested (problem 1) | `turn.ts:611-620` |
| 6 Deadline per round | Met (item wording amended: `error`/`failed` is an accepted incomplete state) | Two route tests |
| 8 Never shown complete early | Met | GET-after-round-1 route test; `ReplyEndNote` component test |
| 9 Continue / Try again | Met | Resending a failed round → 400, no charge (test) |
| 11 AI chosen once, kept | Met | Scanned PDF + code → Sonnet 5.5 (test) |
| 38–43 UI and access | Met in code and tests; tester round 2 to confirm | Bugs 1–5 fixes |
| 46 Tests for every part | Partly met (problem 1) | |
| 47 Checks | Met | Table above |
| 57 Files and Python | Met | CSV + code test |

All other items stay as in round 1.

### Safeguards

The round 1 table holds, with "Truthful history and incomplete states" now **met**: the browser can no longer change the AI's round text or provider data, and failed or timed-out tool replies show as unfinished on reload. Reserve → call → reconcile: the new room check only withholds tools and can't add spend; each round still reserves under its ledger ID. No content logging, no secrets, payments untouched, no `config/` change.

### HUMAN REVIEW REQUIRED

- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in `app/api/orbit/route.ts`, `lib/chat/turn.ts` (including the new room check), `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`. These make paid live provider calls under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** folder privacy (the memory rule and the sticky one-AI path) in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`.
- A second-model review is still required before merge (`docs/DECISIONS.md`, October 19). This PR ends with `needs-human` and Slack approval, never auto-merge. A later PASS from this reviewer would not replace either.

## Round 3 — 2026-12-22, commit ebed7c7

**Verdict: PASS.** Every checklist item is met or recorded as not verifiable here. The checks pass, and the student-tester has no open bug: bugs 1–5 were confirmed fixed in tester round 2, and bug 6 is fixed. HUMAN REVIEW REQUIRED still applies (see the end of this round). This PASS does not replace the human review, the second-model review or the `needs-human` Slack approval.

Reviewed `git diff a3f1433..HEAD`: tester round 2 (`d477e02`) and fix round 2 (`ebed7c7`). Checked against the round 2 list, this checklist, `docs/code_review.md` and the AGENTS.md safeguards.

### Checks run by the reviewer (this worktree, `LIVE_MODELS` off, safe-env wrapper, no live or paid call, no server started)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 219 files, 2,709 tests |
| `npm run build` | pass (exit 0) |
| Mutation probe: room check disabled (`if (false && …)` at `lib/chat/turn.ts:611`), then restored with `git checkout` | The tools-withheld case (`python-folder-route.test.ts:437`) **fails**. The failed-read case (`:456`) still passes (see suggestion 1). Worktree clean afterwards |
| Existing tests from `main` | Unedited. `git diff origin/main...HEAD` shows no removed lines in `orbit-tools.test.tsx`, `tool-loop.test.ts`, `tool-budget.test.ts`, `tool-details.test.ts` or `tool-route.test.ts`. This round changes only the two test files this PR adds, plus the tester's new file |
| Added `console.*` or `eslint-disable` lines | None |
| Closing keywords in commits, PR description, handoff | None (`Part of #146`) |
| Scope (`git diff --stat origin/main...HEAD`, 24 files) | Met. This round adds only `components/orbit-round-refused-tester.test.ts`, the tester's own test file, which is allowed. Everything else is the change, its tests, or the review, tester, handoff and PR files |

### Round 2 problems

1. **Room check before a tools round: proven.** `longChatWithSummary` (`app/api/orbit/python-folder-route.test.ts:428`) stores a summary, which `fixedFor` leaves out, and sets spend so that the early tool cap is above 0 but the request as built has no room left for a final answer. The first case (`:437`) asserts all of these:
   - one provider call with no tools, and the answer completes;
   - `tools_withheld` is saved once, and both the withheld note and the summary are in the system prompt;
   - one reservation and one ledger row;
   - exactly 4 spend reads.

   **The 4-read assertion does pin the branch, together with `names(0) == []`.** By reading `lib/chat/turn.ts`, the reads are: the tools decision (`:453`); the due-summary check (`:548`); the room check (`:613`), which runs only while `tools` is still set; and the reservation (`:651`). If the earlier checks had withheld tools (`:464`, or the fixed-token check at `:492`), the room check would not run and there would be 3 reads. If the room check had run and passed, tools would have been offered. The mutation probe confirms this: with the branch disabled, the case fails.
2. **Tester round 2: received** (`d477e02`). Bugs 1–5 are confirmed fixed at 375×812 and 1280×800 in light and dark. The round-text seal held, both in the browser and by direct API. No cross-student leak. One new minor bug (6) is reviewed below. This round 2 condition is met.

### Fix round 2

- **Bug 6, wording for a refused round** (`components/orbit-chat.tsx:359`, `:1070`). `toolErrorText` now returns `couldntFinish` for `bad_request` when either:
  - `round` is true (`steps.length > 0`, meaning a later round of the same reply, even with files attached); or
  - there are no files and Python or the folder is on.

  The rules are right:
  - A first send with files keeps the files advice. Python on, files attached and no steps yet falls through to `ERRORS.bad_request`.
  - Search turns are unchanged. Orbit search never makes rounds, so `round` is always false there, and the default `on` (search) falls through as before.
  - Only `bad_request` changes. The other codes, including `FILES_TOO_BIG_TEXT` for budget codes when files are attached, behave as before.
  - `steps` is filled only after a round's stream (`:1094`), so the first send always has `round = false`.

  Tests: `components/orbit-python-folder.test.tsx:172` covers rounds, files and search. The tester's file passes unchanged. Bug 6 is proven by unit tests only. A browser re-check of the message is not verifiable here (no server was started), and is optional because the tester's reproduction was this same pure function.
- **ToolChip "No answer from …"** (`components/orbit-chat.tsx:669`). It applies only to `status === "error"` with content given and blank. `partial`, an error with text, and an undefined `content` still say "Partly answered by". `LeadChip` passes `content` through. Test at `orbit-python-folder.test.tsx:165`.

### Problems

None blocking.

**Suggestions (not blocking)**

1. `app/api/orbit/python-folder-route.test.ts:456`: the failed-read case does not tell the room check apart from the reservation read. With the room check disabled, read 3 becomes the reservation read, which also returns 503 `reserve_failed` with no charge, so the case still passes. It does catch a missing or wrong `catch` at `turn.ts:614`, and the ordering is pinned by the case at `:437`. A sharper version would assert something only the room check's failure can produce. This is optional.
2. A first send with Python or the folder on and no files now says "Orbit couldn't finish. Try again." for any `bad_request`, including a request that would be refused again, such as a malformed body. That is still better than the files advice it replaces. No change needed.

### Checklist status changes since round 2

| Item | Status | Evidence |
|---|---|---|
| 5 Headroom, tools withheld | Met | Route tests `:437` and `:456`; mutation probe |
| 38–43 UI and access | Met | Tester round 2 confirms bugs 1–5 on phone and desktop; bug 6 fixed (unit tests) |
| 46 Tests for every part | Met | Above |
| 47 Checks | Met | Table above |

All other items stay as in round 2.

### Safeguards

The round 2 table holds:
- Reserve → call → reconcile: the room check only withholds tools, and a failed read refuses before any reserve (tested).
- No student content in logs, no secrets, payments untouched, no `config/` change.
- Incomplete states stay truthful: "No answer from …" is shown only when nothing was written.

### HUMAN REVIEW REQUIRED

- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in `app/api/orbit/route.ts`, `lib/chat/turn.ts` (including the room check), `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`. These make paid live provider calls under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** folder privacy (the memory rule and the sticky one-AI path) in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`.
- A second-model review is still required before merge (`docs/DECISIONS.md`, October 19). This PR ends with `needs-human` and Slack approval, never auto-merge.

## Round 4 — 2026-12-22, commit b79687d

**Verdict: PASS.** Fix round 3 (`git diff 1d4f63c..b79687d`) fixes the five findings of the second-model review of `ebed7c7`. Each fix is proven by a test that fails when the fix is taken out (mutation probes below). The checks pass, and the student-tester has no open bug. HUMAN REVIEW REQUIRED still applies (end of this round). This PASS does not replace the human review, the second-model re-check or the `needs-human` Slack approval.

### Checks run by the reviewer (this worktree, safe-env wrapper, `LIVE_MODELS` off, no live or paid call, no server started)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 220 files, 2,726 tests |
| `npm run build` | pass (exit 0) |
| Probe 1: lease re-check disabled (`app/api/orbit/route.ts:838`) | The finding 1 replay test fails |
| Probe 2: `.contains(...)` removed from `usedFolder` (`route.ts:399`) | The finding 4 long-chat test fails |
| Probe 3: `heldTools` forced off (`lib/chat/turn.ts:475`) | The three per-provider finding 2 tests and the stray-call test fail |
| Probe 4: `priorRunTokens` measured raw again (`turn.ts:448`) | The finding 3 test fails |
| Probe 5: room check disabled (`turn.ts:618`) | The round 2 room test and the new read-4 test both fail, so suggestion 1 of round 3 is now covered |
| Worktree after probes | Clean (`git checkout`, `git status` empty) |
| Existing tests from `main` | No removed lines in any test file from `main` (`git diff origin/main...HEAD`), including `test/fake-supabase.ts` |
| Added `console.*` or `eslint-disable` lines | None in code (matches are only in docs) |
| Closing keywords in commits | None (`Part of #146`) |

### Fix round 3, finding by finding

1. **A replayed round charged twice: fixed.** `toolRound` runs the same `checkReply` before the lease and again once `claim_orbit_turn` succeeds (`app/api/orbit/route.ts:795-815`, `:836-841`). A round marks the reply `running` before its provider call (`lib/chat/turn.ts:715`) and gives the lease back only after the reply is saved (`turn.ts:728`). So a copy that waited for the lease sees a reply that is no longer `waiting` for those calls, and is refused (400) with its lease released and nothing reserved, called or written. The test (`python-folder-route.test.ts`, "finding 1") interleaves the two copies and asserts exactly that: 2 reservations, 2 provider calls, messages and ledger unchanged, 3 claims and 3 releases. A copy refused before line 715 (for example a budget refusal) charged nothing, so letting the next copy through is correct.
2. **Withheld rounds without tool definitions: fixed, Orbit only.** `heldTools` (`turn.ts:475`) applies only when `orbit`, tools are not offered, the student chose Python or the folder, and the request already has tool steps. The same definitions go with `toolChoice: "none"`. They count in `fixedFor`, `inputFor` (and so the reservation and the 413 check) and `usageContext.toolTokens`. A tool call made anyway is never kept (`tools` is unset) and the reply ends `partial` with `finishReason: "unknown"`, which shows as unfinished, not complete. The adapters add `tool_choice` / `toolConfig` only when `toolChoice` is set and tools are present. Gemini's `countTokens` wraps the same body in `generateContentRequest`, which accepts `toolConfig`. `lib/providers/tool-choice.test.ts` checks each adapter's request body with mocked `fetch`, and that nothing changes without the option.
3. **Raw steps size: fixed.** `priorRunTokens` uses `fitToolContext(...)?.tokens`, falling back to the raw size when the results can't fit at all, so headroom is then 0 and tools are withheld as before.
4. **Unbounded folder query: fixed.** `usedFolder` filters with jsonb containment `{"tools": ["folder"]}` (`orbit_details` is `jsonb`, migration 0014), and the parse still decides. The long-chat test uses a 1,000-row cap.
5. **Wording: fixed.** See the note on the four chats below.

Round 3 suggestion 1 (tell the room check's read from the reservation's read) is added and pinned by probe 5.

### `test/fake-supabase.ts`: accepted

The change only adds a `contains` method and a `jsonContains` helper. No existing line or method changes, and `contains` calls `this.uses([c])` like the other filters, so `missingColumns` still works. Item 44 protects existing tests and assertions. A new method on the shared fake changes no existing test's behaviour, and every test from `main` passes unedited. This is consistent with "existing tests unedited".

### The four chats (item 44)

- `lib/chat/turn.ts`: every new path is behind `orbit` (`heldTools`, `strayCall`), and `requestTools()` returns `{ tools }` unchanged when nothing is held. The four chats send the same request as before.
- `lib/providers/*`: the new field is optional and only Orbit sets it. The "without a tool choice nothing changes" test covers all four adapters.
- **One visible change to the four chats:** `lib/folder/browser-fs.ts:392` (finding 5). The folder permission error, which `app/chat/chat-app.tsx:1215` and `:1236` also use, now says "Connect the folder again and retry." instead of "Reconnect it from the + menu." It is still true in the four chats, no test names the old text, and the handoff records it. I accept it as a feature-session decision, like the `min-h-11` change in `components/folder-activity.tsx` in round 2. It is not blocking.

### Problems

None blocking.

**Suggestions (not blocking)**

1. `docs/reviews/feature-146-orbit-only-8a-pr.md:55` — the "Nit" line doesn't say that the folder message is shared with the four chats. Add "(shared with the four chats; still true there)" so the human reviewer sees the one change outside Orbit. Optionally record it on the issue as a decision comment too.
2. `app/api/orbit/route.ts:838` — `recheck.modelId !== details.modelId || recheck.thinkingLevel !== details.thinkingLevel` can't be true once `checkReply` passes, because both are checked against the same body. It is harmless.

### Student-tester

Fix round 3 changes server logic and one string that the AI receives as a tool result. There is no layout or control change, so no new browser round is needed. Route and adapter tests prove the change. Tester round 2 has no open bug, and bug 6 is fixed.

### Checklist status changes since round 3

| Item | Status | Evidence |
|---|---|---|
| 1 Genuine round | Met, strengthened | Check under the lease; finding 1 test; probe 1 |
| 2 One ledger ID per round | Met | Replay refused before a second reservation (finding 1 test) |
| 3 Lease per round | Met | The refused copy releases its lease (3 claims, 3 releases) |
| 5 Headroom, tools withheld | Met | Findings 2 and 3 tests; probes 3–5 |
| 8 Never shown complete early | Met | Stray call on a withheld round → `partial`, `unknown` |
| 26 Folder memory rule | Met | Finding 4 test; probe 2 |
| 44 Four chats unchanged | Met, with one recorded wording change | Above |
| 46 Tests for every part | Met | Probes 1–5 |
| 47 Checks | Met | Table above |

All other items stay as in round 3.

### Safeguards

- Reserve → call → reconcile: the replay is refused before reservation. Held tool definitions are counted in the estimate and the reservation. A stray call can't start another round.
- Ownership: `checkReply` and the conversation query still filter by `user_id`.
- No silent substitution: the same AI is kept. Incomplete answers stay marked unfinished.
- No student content in logs, no secrets, payments untouched, no `config/` change, no new dependency.

### HUMAN REVIEW REQUIRED

- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in `app/api/orbit/route.ts` (including the re-check under the lease), `lib/chat/turn.ts` (held tools counted as input, room check), `lib/providers/anthropic.ts`, `google.ts`, `openai.ts`, `xai.ts` and `types.ts` (tool choice "none" on paid requests), `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`. These make paid live provider calls under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** folder privacy (the memory rule, now with the jsonb folder query, and the sticky one-AI path) in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`.
- The second-model re-check of `b79687d` is still pending and is required before merge (`docs/DECISIONS.md`, October 19). This PR ends with `needs-human` and Slack approval, never auto-merge.

## Round 5 — 2026-12-22, commit ba80d32

**Verdict: PASS.** Reviewed: fix round 4 (`1c89f63`, not covered by round 4), fix round 5 (`git diff 3d02a61..31514a2`), and the merge of `origin/main` `95dd98f` (PR 8d) at `ba80d32`. The checks pass, tester round 4 found no bug in 8a, and the merge keeps both sides. HUMAN REVIEW REQUIRED still applies (end of this round). This PASS does not replace the human review, the second-model re-check of fix round 5 or the `needs-human` Slack approval.

### Checks run by the reviewer (this worktree, safe-env wrapper, `LIVE_MODELS` off, no live or paid call, no server started)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 225 files, 2,774 tests |
| `npm run build` | pass (exit 0) |
| Probe 1: `flex-wrap` put back on the step row (`components/folder-activity.tsx:165`) | Both `folder-activity-wrap.test.tsx` cases fail |
| Probe 2: readers read only the first early row again (`app/api/orbit/route.ts:571`) | The "fix round 5" readers test fails |
| Worktree after probes | Clean (`git checkout`, `git status` empty) |
| Tests from `main` | No removed lines in any test file that exists on `main` (`orbit-tools`, `tool-loop`, `tool-budget`, `tool-details`, `tool-route` tests and `test/fake-supabase.ts`, which only gains `neq` and `contains`) |
| `console.*` / `eslint-disable` | Same count as `main` in `orbit-chat.tsx`, `turn.ts`, `route.ts` and `folder-activity.tsx`; added lines match only in docs |
| Closing keywords | None in the commits, the PR description or the handoff (`Part of #146`) |
| Needs-a-human paths | No change to `lib/auth`, `proxy.ts`, login, signup, `lib/billing`, `config/economics.ts`, `supabase/migrations` or `package*.json` |

### Fix round 4 (`1c89f63`)

- **Tester bug 7 (long folder chats).** `GET /api/orbit?conversationId=` now returns `usedFolder` from the same filtered query POST uses (`app/api/orbit/route.ts:66`, owner-filtered, `load_failed` on error). The screen keeps it per chat id (`savedFolderChat === active`, `components/orbit-chat.tsx`), so another chat never inherits it. The tester's test `components/orbit-long-folder-chat-tester.test.ts` passes.
- **Bounded readers query** (second-model suggestion) and the **400-token allowance for held tools** (`lib/chat/turn.ts:479`): correct; the allowance is in the estimate and the reservation.
- **Unreachable thinking-level comparison removed** under the lease (`route.ts`, `toolRound` re-check). The AI comparison stays. No behaviour change.

### Fix round 5, finding by finding

1. **Step rows: met.** Both rows (`components/folder-activity.tsx:164-171`, `:287-298`) are a `flex-col` `li` holding a one-line row (`flex min-w-0 items-center gap-2`, no wrap: dot or logo `shrink-0`, label `min-w-0 truncate`, status `shrink-0`) and, only for a failed step, the reason below it (`whitespace-normal break-words`, no `title`). Tokens only. Shared with the four chats; still correct there. The test checks the structure and fails on fix round 4 (probe 1). The updater's headless check at 300, 320 and 375 shows one 24px line per step with no sideways scroll. The student-tester has not re-checked this in a browser; it is a CSS-only change, so it is not blocking.
2. **Readers preview: met, no under-disclosure versus POST.** For each company, `route.ts:561-573` reads up to `ORBIT_TOOLS.readerRows` (5, `config/orbit.ts:94`, a new additive key) of its earliest and its latest replies from the first file or folder message on. Both queries are filtered by `user_id`, `role`, the company's model IDs and `orbit_details @> {version}`. A company is named if any row read is a valid tool reply, in the order of its first one, labelled with its latest one's AI, as before 8a.
   - Against what POST sends: after that start point a chat with files or a folder is sticky (every later turn is a tool turn), and every tool reply is saved with that same `version` (`isToolDetails` is the version check). So every company whose AI received the files or folder results has a matching row. The only rows that match the query but are skipped are records that fail the strict parser. The server never writes these; they arise only from corruption.
   - Under-disclosure would now need at least 5 unreadable rows at both ends of one company's replies with a valid one between. That is strictly better than fix round 4, which read one row. It is a residual, not a defect.
   - The number is a config value, as required. The fake's `limit()` is a no-op, so the test proves the fallback and labelling, not the cap (the handoff says so).
3. **`heldToolSafetyTokens` metadata: met.** `turn.ts:478-479` and `:654`. When tools are held, `withholdTools` sets `toolSafetyAllowanceTokens = 0` and `toolAllowance()` returns 0 (no tools), so adding `heldToolSafetyTokens()` records the 400 once. `toolTokens` and the reservation are unchanged (they already counted it in fix round 4). The metadata only goes to `lib/analytics/context.ts` (token counts, no content). Test at `python-folder-route.test.ts:660-662`.
4. **Header at 320px.** Superseded by the merge: the header in `ba80d32` is byte-identical to `main`'s (8d's). Decision 16 and the PR description say so.

### Merge resolution (`ba80d32`, `components/orbit-chat.tsx`)

- `git show --remerge-diff ba80d32` shows four conflicts, each resolved by keeping both sides:
  1. `Message` gets 8a's `activity`, and `Chat` gets 8d's `updatedAt`. `PHASES` keeps 8a's Python and folder phases.
  2. The mount effect keeps 8d's `setIsMac` and 8a's `setPythonSupported`. The `eslint-disable` there is `main`'s own line.
  3. `openChat` keeps 8d's `setNote("")` and 8a's `resetTools()`.
  4. `newChat` and `openFolder` keep `resetTools()` with 8d's `archiveChat(id, from)`, `deleteChat`, `fetcher` and `rowMenu`. The header is 8d's (8a's `onClick={archiveChat}`, which would have passed the click event as an id, is gone).
- `git diff origin/main..ba80d32 -- components/orbit-chat.tsx` removes only lines 8a replaces. The 8d markers have the same count on `main` and at HEAD: `rowMenu` 3, `searchOpen` 2, `ExportMenu` 4, the save-to-course state 7, `setNote("")` 3, `manage.` 24, `data-orbit-chat-menu` 2. 8d's tests (`orbit-chat-manage.test.tsx`, `course-chat-tree-rename.test.tsx`, the conversations and import route tests) pass unedited.
- **`resetTools` runs on every chat switch:**
  - `openChat` (`:942`), which also covers search results, row opens, the saved-chat resend (`:1192`) and course launches with a chat id (`:973`);
  - `newChat` (`:976`), which archive and delete of the open chat call;
  - `openFolder` (`:1316`);
  - a course launch with no chat id, which clears all three states (`setPythonOnce(null)` at `:971`, then `setPythonOn(false)` and `setFolderOn(false)` at `:974`).

### Scope

There are 35 files against `origin/main`. Each is the change, its tests (including three tester tests named `*-tester.test.ts(x)`), or the review, tester, handoff or PR description files. There are no harnesses, screenshots, logs, temporary configs or new dependencies. The `orbit-chat.tsx` header no longer differs from `main`.

### Problems

None blocking.

**Suggestions (not blocking)**

1. `app/api/orbit/route.ts:569`: a company whose 10 sampled rows are all unreadable, with a valid reply between them, would still be left out. This can happen only through stored-data corruption. Optional: name a company when any matching row exists, readable or not, so the disclosure errs towards naming.
2. `components/folder-activity.tsx:165`: the student-tester may re-check the one-line step rows and the merged header at 320 and 375 when it next runs. This is not required for this PASS.

### Checklist status changes since round 4

| Item | Status | Evidence |
|---|---|---|
| 24–26 Folder privacy and memory, readers line | Met, strengthened | `usedFolder` on load (bug 7); readers sample (probe 2) |
| 38–43 UI and access | Met | Step rows (probe 1, updater headless check); header is 8d's |
| 44 Four chats unchanged | Met, with recorded shared changes | `folder-activity.tsx` rows and `browser-fs.ts` message, both still true in the four chats |
| 46 Tests for every part | Met | Probes 1–2; fix round 4 tests |
| 47 Checks | Met | Table above |

All other items stay as in round 4.

### Safeguards

- **Reserve → call → reconcile:** unchanged. Fix round 5 changes only metadata in `turn.ts`, and the estimate and reservation stay the same.
- **Ownership:** every new query filters by `user_id`.
- **Truthful disclosure:** the readers line names every company with a valid tool reply in the sampled rows.
- **Privacy:** no student content in logs, no secrets, payments untouched.
- **Config and dependencies:** the only `config/` change is the additive `readerRows`. No new dependency.

### HUMAN REVIEW REQUIRED

- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in:
  - `app/api/orbit/route.ts`;
  - `lib/chat/turn.ts` (held tools counted as input, the room check, usage metadata);
  - `lib/providers/anthropic.ts`, `google.ts`, `openai.ts`, `xai.ts` and `types.ts` (tool choice "none");
  - `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`.

  These make paid live provider calls under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** folder privacy (the memory rule, `usedFolder` on load, the readers preview and the sticky one-AI path) in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`.
- The second-model re-check of fix round 5 and the merge is still required before merge (`docs/DECISIONS.md`, October 19). This PR ends with `needs-human` and Slack approval, never auto-merge. New commits after the Slack post need a person to merge on GitHub.

## Round 6 — 2026-12-22, commit a5ed2a9

**Verdict: CHANGES_REQUESTED.** Reviewed fix round 6 (`git diff 66a3113..a5ed2a9`), the fix for tester bug 9. The split label works when the folder part is squeezed to nothing, but a file name is still cut at its start while part of the folder is still on screen. This breaks the rule the fix sets itself ("the file's own name gives way only once the folder part is gone"). HUMAN REVIEW REQUIRED still applies (see the end of this round).

### Checks run by the reviewer (this worktree, safe-env wrapper, `LIVE_MODELS` off, no live or paid call, no server started)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 226 files, 2,775 tests |
| `npx vitest run components/folder-step-names-tester.test.tsx components/folder-activity-wrap.test.tsx` | pass: 2 files, 3 tests |
| `npm run build` | pass (exit 0) |
| Built CSS (`.next/static/chunks/*.css`) | contains `.shrink-\[1000\]{flex-shrink:1000}` and `.\[direction\:rtl\]{direction:rtl}` |

### Browser probe (headless Chrome, built app CSS, markup copied from `StepLabel`, synthetic labels; scratch files outside the repo)

375px wide, row `data-step-row`, sizes as visible width / full width:

- Two long names in `synthetic-notes/week-03/` (the bug 9 case): the folder part is 0px, and the rows read "Read …rding-transcript-cleaned.txt · Done" and "Read …-transcript-denied-copy.txt · Done". They can be told apart. The status stays whole and nothing scrolls sideways.
- **Defect:** `Read synthetic-notes/week-03/abc-defghijklmnop.txt`: the folder part shows 63 of 197px, yet the file part is 166 of 167px and shows "…c-defghijklmnop.txt". The row reads "Read synth… …c-defghijklmnop.txt". `notes (1).txt` shows as "…tes (1).txt" with "synthetic-notes/…" still visible. `Move synthetic-notes/old-name.txt → synthetic-notes/archive/new-name.txt` shows "…w-name.txt".
- Cause: flex shrink is weighted by base size, so the file part still takes about 1/1000 of the overflow (here about 0.1px). Any overflow at all makes `text-overflow: ellipsis` swap one or two of the first glyphs for "…". Two files in the same folder whose names differ only in their first characters (for example `ab-notes.txt` and `cd-notes.txt`) can still read the same. That is the same kind of bug as bug 9.
- For comparison, overriding the weight to `flex-shrink: 1000000` in the same page keeps every one of these file names whole ("abc-defghijklmnop.txt", "notes (1).txt", "new-name.txt") while the folder part shortens. This only shows the cause; it is not a required fix.
- Bidi cases (all fine): `notes (1).txt`, `a.b.` and `.env` keep their punctuation in place (the inner `dir="ltr"` span isolates them). A Hebrew name, `שלום-עולם.txt`, shows as it did before. "Looked in notes/" (trailing "/") and `Searched for "x"` (no "/") render as one plain span, as before. "Read a/b.txt" and "Read notes (copy)/x.txt" fit and show in full.
- Accessibility: the DOM order is verb, folder, file name, so screen readers read the label in its natural order and in full. `direction: rtl` is CSS only, and the `dir="ltr"` span keeps the text's own order. There is no `title` and no `aria-label`, so nothing is read twice.

### Tests

- `components/folder-step-names-tester.test.tsx` (the tester's test, unchanged): it passes, but **only in structure**. It checks that the innermost element holding the name has no `truncate` class. The inner `dir="ltr"` span has no class, while its parent is still `truncate`. The test would pass even if the name were cut. It can't prove behaviour (no layout in jsdom), so bug 9 needs the student-tester's browser re-check.
- `components/folder-activity-wrap.test.tsx` (added on this branch, so not a test from `main`): the regex at `:37` now also accepts `shrink-[1000]`. The long-label check at `:52-53` now compares the row's whole text with the tags removed (`${longPath}· Failed`) instead of one span. This is still a real check: one row, no `flex-wrap`, the status whole in its own span, the reason below. The edit is fine.
- `git diff --stat 66a3113..a5ed2a9` changes no test from `main`: only `folder-activity-wrap.test.tsx`, `folder-activity.tsx`, the handoff and the PR description.

### Scope

There are 4 files in this round: the component, the branch's own test, the handoff and the PR description. There are no harnesses, screenshots, logs or new dependencies. The updater's Playwright harness stayed in the scratchpad.

### Problems

**Blocking**

1. `components/folder-activity.tsx:154-155` — Problem: the file-name part still shrinks while the folder part has room. On a 375px row, "abc-defghijklmnop.txt" shows as "…c-defghijklmnop.txt" next to "synth…", and "notes (1).txt" as "…tes (1).txt". So names that differ only in their first characters can still look the same, and the rule in the `:142` comment is not met. Done looks like: a file name is never cut while any of the folder part is visible. For example, make the file part's share of the shrink too small to matter, or keep it from shrinking until the folder part is at 0. The student-tester's browser re-check at 320 and 375 must show it, using a short name in a long folder whose folder part is only partly cut (for example `Read synthetic-notes/week-03/abc-defghijklmnop.txt` and `Read synthetic-notes/week-03/notes (1).txt`), plus the bug 9 pair.
2. `docs/handoffs/2026-12-19-orbit-only.md:570` and `docs/reviews/feature-146-orbit-only-8a-pr.md` (the line added under `folder-activity.tsx`) — Problem: both say the folder part goes "all the way to nothing" before the file name shortens. That is not what the browser shows today. Done looks like: the text matches the behaviour after fix 1.

**Suggestions (not blocking)**

- `components/folder-activity.tsx:150`: in a label with no verb, a path with a space in it before the last "/" treats the first word as the verb (it never shortens). Today every folder label starts with a verb (`lib/folder/tools.ts:86-95`), so this is fine. A short comment would help.
- `Move a → b` labels put the source file name inside the folder part, so it shortens first. Only the destination name stays readable. This is acceptable, but the tester could note it.

### Safeguards

This round changes only UI markup and classes in a shared component. Billing, reserve → call → reconcile, ownership, logging, secrets, payments and `config/` are all unchanged. Design tokens are unchanged, and no colour was added.

### HUMAN REVIEW REQUIRED

As in round 5, unchanged by this round:
- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/providers/anthropic.ts`, `google.ts`, `openai.ts`, `xai.ts`, `types.ts`, `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`.
- **HUMAN REVIEW REQUIRED:** folder privacy in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`.
- This PR ends with `needs-human` and Slack approval, never auto-merge.

## Round 7 — 2026-12-22, commit 9396329

**Verdict: PASS** (with HUMAN REVIEW REQUIRED, as in rounds 5 and 6; this PR ends with `needs-human`).

Reviewed `git diff 41b972f..9396329` (fix round 7, answering round 6's CHANGES_REQUESTED).

### Scope

Five files changed in this round: `components/folder-activity.tsx` (the change), `components/folder-activity-wrap.test.tsx` (this branch's own test), `lib/folder/tools.ts` (a doc comment only), the handoff and the PR description. There are no harnesses, screenshots, logs, temporary configs or new dependencies. The updater's harness stayed in the scratchpad.

### Round 6 problems

1. File name cut while the folder showed (`components/folder-activity.tsx:154-155` in round 6) — **met.** `StepLabel` (`components/folder-activity.tsx:148-162`) now puts the folder part (`min-w-0 truncate`) and the file name (`max-w-full shrink-0 truncate [direction:rtl]` with an inner `dir="ltr"` span) inside a `flex min-w-0 flex-1` path wrapper. The file name can't shrink, so only the folder part gives way; once that is at 0, the file name is capped at the wrapper's width and cut from its start. The built CSS has `.max-w-full{max-width:100%}`, `.shrink-0{flex-shrink:0}` and `[direction:rtl]`.
2. Docs said "all the way to nothing" before it was true — **met.** `docs/handoffs/2026-12-19-orbit-only.md:570` and the PR description's `folder-activity.tsx` line now describe the round 7 behaviour, and the handoff records round 6's defect and fix round 7. The round 6 browser-check line (`:572`) is kept as the historical record for that round.
3. Suggestion (verb comment) — done in `components/folder-activity.tsx:145-146` and `lib/folder/tools.ts:83-86`.

### Browser probe (reviewer's own)

Headless Chrome, the real `StepLabel` and row markup copied from `components/folder-activity.tsx` (folded list rows plus two live-list app rows with a 16px logo), styled with the CSS from this round's `npm run build`, container 300, 320, 375 and 1280px wide, light and dark. Each row was checked for: its height equal to one line (24px), every span inside the row's box, the status not cut and inside the row, no row overflow, and "file name cut while the folder part is wider than 0". Labels: `abc-defghijklmnop.txt`, `notes (1).txt`, a Move, the bug 9 pair (`…-cleaned.txt` Done, `…-denied-copy.txt` Failed), Hebrew file name, Hebrew folder and file, an Arabic and Latin mixed name, `a/b.txt`, `.env`, `a.b.`, `/x.txt`, `notes (copy)/x.txt`, a 92-character name, "Looked in …/" (trailing "/") and `Searched for "…"` (no "/").

- All 18 rows at all four widths, light and dark: one 24px line, status whole, no row overflow. The container's scroll width equals its width at every size (no sideways scroll). Light and dark measure the same.
- No row anywhere has its file name cut while the folder part is wider than 0.
- `abc-defghijklmnop.txt` (folder / file, px): 300: 0 / 135 of 167 (cut from the start, "…fghijklmnop.txt"); 320: 0 / 155 of 167; 375: 44 / 167 of 167 whole ("Read syn… abc-defghijklmnop.txt"); 1280: both whole. Round 6's "Read synth… …c-defghijklmnop.txt" is gone.
- `notes (1).txt`: whole (89 of 89) at every width while the folder part shortens (46, 66, 121, 197 px).
- Bug 9 pair: at 300 "Read …ript-cleaned.txt · Done" and "Read …enied-copy.txt · Failed"; at 375 "…ing-transcript-cleaned.txt" and "…anscript-denied-copy.txt"; whole at 1280. They read differently at every size. App rows: "…ed.txt · Needs sign-in" vs "…enied-copy.txt · Done" at 300.
- Move: the destination name `draft-essay-final.md` is whole at 320 and up (154 of 154), cut from its start at 300 (132 of 154) with the folder part at 0.
- Bidi: `notes (1).txt`, `.env`, `a.b.` keep their punctuation in place. The Hebrew name `שלום-עולם.txt` is whole at every width. The Arabic and Latin mix is whole until the folder part is gone. A Hebrew file name that doesn't fit at 300 keeps ".txt" and the name's first words and loses its last words (the visual start of an RTL run); still readable, not a defect. A Hebrew folder part cut to 13px at 375 shows only a fragment; that is plain `truncate` behaviour on RTL text, the same as before 8a.
- No "/" and trailing "/": one plain `min-w-0 truncate` span, as before.

### Tests

- `components/folder-activity-wrap.test.tsx` is added on this branch (`git cat-file -e origin/main:` fails), so it is not a test from `main`. The round 7 edit drops `shrink-[1000]` from the `:37` regex and adds a structural case (`:84-113`) for three labels: verb `shrink-0`, path wrapper `flex min-w-0 flex-1`, exactly the folder part (`min-w-0 truncate` only) then the file part with `shrink-0`, `max-w-full`, `truncate`, `[direction:rtl]` and no other shrink, min-width or flex class. It is structural (jsdom has no layout); the browser probe above covers the behaviour.
- No test from `main` changed in this round: `git diff --name-status 41b972f..9396329` lists only the five files above.
- The working tree has an uncommitted, insert-only edit (34 lines) to `components/folder-step-names-tester.test.tsx`, apparently from the student-tester still running. It is not part of the commit under review; my `npm test` run included it and passed.

### Checks run (reviewer, through `safe-env.sh`, `LIVE_MODELS` off, no paid call)

- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `npm test`: 226 files / 2,777 tests pass (2,776 committed plus the tester's uncommitted addition).
- `npm run build`: pass.

### Problems

**Blocking:** none.

**Suggestions (not blocking)**

- `components/folder-activity.tsx:157`: when the folder part is cut to a few pixels it shows "syn…" next to the file name with a visible gap; a hard cut at 0 below some width would look tidier. Cosmetic only.
- `Move a → b`: the source file name sits in the folder part, so only the destination stays readable on a phone (noted in round 6; acceptable).

### Safeguards

This round changes UI markup and classes in a shared component, a test and docs only. Billing, reserve → call → reconcile, ownership and RLS, logging, secrets, payments and `config/` are unchanged. No colour or token was added; light and dark measure the same.

### HUMAN REVIEW REQUIRED

Unchanged from rounds 5 and 6:
- **HUMAN REVIEW REQUIRED:** AI-requested paid tool rounds and cost accounting in `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/providers/anthropic.ts`, `google.ts`, `openai.ts`, `xai.ts`, `types.ts`, `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`.
- **HUMAN REVIEW REQUIRED:** folder privacy in `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `components/orbit-chat.tsx`.
- This PR ends with `needs-human` and Slack approval, never auto-merge.
