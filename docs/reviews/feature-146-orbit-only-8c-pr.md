Part of #146

## What students can now do

- Pick a **study mode** in Orbit's Tools menu: Chat, Explain (step by step, then a check question), Hints only (nudges, never the full answer) or Quiz me. The chat remembers it until they change it, also after a reload.
- In a quiz chat, see their **score and what to review**, and tap **Practise what I missed** for another round on the missed topics.
- See **"Memory updated"** under an Orbit answer that saved something about them, with **Manage** to open Settings → Memory.
- **Try again** an answer that didn't finish, **Regenerate** a finished one, or **Edit** their last question and send it again. Only the newest turn, never in quiz chats or on images. If Orbit can't take the new try (for example, out of allowance), the old question and answer stay exactly as they were.
- See which study mode is on from a chip by the message box, and turn it off there.
- If Orbit can't read a chat's earlier messages, it says so and answers nothing, instead of answering without them. Nothing is charged and nothing is removed.
- If an Edit is refused (for example, out of allowance, offline, or Stop), the edit box opens again with what they typed, so they can send it again without retyping.
- While Orbit is answering, other chats in the sidebar, and the course and section names, look dimmed as well as being unavailable.
- Regenerating an answer that only reused an earlier web search (a Continue, or a follow-up) doesn't buy a new search. Regenerating a voice answer works with any thinking level chosen.
- In long chats, Orbit's tool answers (search, files, Python, folder) can now look up **older messages** when the student has memory turned on and the server allows it.

## What changed

**Retry, Regenerate and Edit**
- New `lib/orbit/retry.ts` (request shape, which saved message the screen names, wording) and `lib/orbit/retry-target.ts` (finds the newest question and the replies after it, newest first and bounded; swaps them only once the new answer is reserved).
- `app/api/orbit/route.ts`: `retry` and `edit` checked before any lease or charge; quiz chats refused; stale targets refused (also under the lease); a tool reply runs again on the same AI with its own search and Python and the thinking level chosen now; the plain path saves no new question and swaps the old reply in a new `onReserved` hook after the lead answer's reservation (`lib/orbit/call.ts`, `lib/orbit/direct.ts`), then sends `{t:"replaced"}`. A failure or refusal before that removes the placeholder and leaves the chat as it was.
- `lib/chat/turn.ts` (Orbit only): the retry target comes from the route; the swap after the reservation checks the delete's error and releases the reservation on failure; an edit never reuses the old question's search; the history and saved-search reads are newest first and bounded (`ORBIT_TOOLS.historyRows` in `config/orbit.ts`). The four chats' retry is unchanged.
- `toolRound` refuses `retry`, `edit` and `mode`.

**Study modes, quiz progress, memory**
- New `lib/orbit/study.ts`: mode checked as one of the four; Quiz me refused in chats with files, the folder or Only my course material; a course quiz keeps its mode. Explain and Hints only add fixed text to the lead (voting) and the adaptive answer; tool turns already carry it.
- `GET /api/orbit` returns the chat's `mode`, `quizState` and `modeLocked`; the plain path's `done` now carries `remembered` and `quiz`.

**Older-message lookup**
- On Orbit tool turns only: round 1, never in folder chats, only with memory on and `SMART_MEMORY_ENABLED=on`, and only if it fits the turn's $0.15 and 8 calls (skipped otherwise). It is reserved and reconciled with the reply as its parent (`lookupBoundMicros` in `lib/orbit/tool-budget.ts`).

**Screen**
- New `components/orbit-study-mode.tsx`: Study mode group, quiz progress, Memory updated, Regenerate / Try again, Edit with Save and send and Cancel. All 44px targets, 16px text, design tokens only.
- `components/orbit-chat.tsx`, `components/orbit-tools.tsx`: call sites. `app/chat/chat-app.tsx`: one `onMemory` prop line.

**Fix round 1 (reviewer round 1 and tester round 1)**
- Long tool chats: if saved messages sit between the summary's checkpoint and the oldest message Orbit read, the summary isn't moved past them, and the answer says older messages may be missing (`lib/chat/turn.ts`).
- Adaptive Orbit: an old reply is removed only after the last dispatch check, right before the answer is sent (`lib/orbit/call.ts`).
- Quiz me's private-chat check runs again under the one-turn lease (`app/api/orbit/route.ts`). A failed put-back of an edited question is checked and logged with IDs and a code only (`lib/orbit/retry-target.ts`).
- Screen: the open Edit box no longer fades out on a computer; an unavailable Quiz me is reachable by keyboard and its reason is readable (4.5:1 or better); the quiz panel wraps on a phone; a study-mode chip; Regenerate keeps the old answer, marked "Trying again…", until Orbit replaces it; Search the web isn't offered in quiz chats; Open Usage shows on any allowance refusal; Try again with Python or the folder on says when it goes without them.

**Fix round 2 (tester round 2 and reviewer round 2)**
- Screen (`components/orbit-chat.tsx`): while a Regenerate or Edit waits, the edited question shows at once above the old answer marked "Trying again…" (a refusal still puts everything back exactly); the "Trying again without Run Python or the folder" note goes away when the try ends; Open Usage also shows when the allowance refusal arrives inside the reply stream (retries, plain sends and tool sends).
- Long tool chats (`lib/chat/turn.ts`): the history and older-message checks also filter by the student's ID, on top of database row security. The older-message check is skipped when the summary already reaches the oldest message read; a short read is not taken as the whole chat, because the database's own reply cap can be smaller than Orbit's.

**Fix round 3 (reviewer round 3 and tester round 3)**
- `lib/chat/turn.ts` (Orbit only): if the history read fails, the turn is refused with 503 `history_unavailable` before any reservation, search or model call; the lease is given back, and a retry or edit keeps the old question, answer and search exactly. The four chats' read is unchanged (follow-up in the handoff). Screen text in `components/orbit-chat.tsx`.
- Screen (`components/orbit-chat.tsx`, `lib/orbit/retry.ts`, `components/orbit-study-mode.tsx`): a refusal that arrives after the student opened another chat leaves that chat's screen alone, and is shown in the chat it was sent from when it's open again ("While you were in another chat, your last request here didn't go through." and the reason), with Open Usage if it applies, the edit box reopened with the typed words, or a refused message's words back in the message box.

**Fix round 4 (reviewer round 4 and tester round 4)**
- Removed fix round 3's chat-switch handling (`lib/orbit/retry.ts`, `components/orbit-chat.tsx`, `components/orbit-away-refusal.test.tsx`). Tester round 4 found that case can't happen: while a request is pending, every chat row, New chat, Search chats, Archived chats and the course tree are disabled. Round 3's report came from a test script clicking a disabled row. The extra handling caused two bugs: an old edit box reopening after Cancel, and a late reply event taking over the open chat. The history-read refusal from round 3 stays.
- A refused Edit in the open chat reopens the edit box with the typed words, after a stream error before the old answer is replaced, or a 402, 409, 503, lost connection or Stop (`components/orbit-chat.tsx`). The words are used once: they are cleared when the box takes them, on Cancel, when any send, retry or Create image starts, and when another chat opens (`components/orbit-study-mode.tsx` `onRestoreUsed`).
- The history-read refusal on a later Run Python or folder round (after round 1 was charged) now says the reply may be partly saved, that finished calls may have used allowance, and to reopen the chat (`orbitErrorText` in `components/orbit-chat.tsx`).
- Disabled chat rows are dimmed like New chat (`components/orbit-chat.tsx`, `components/course-chat-tree.tsx`; the tree is shared, so the four chats' disabled tree rows dim too).

**Fix round 5 (second-model review and tester round 5)**
- No unasked search on a retry (`lib/orbit/retry-target.ts`): a Regenerate, Try again or Edit searches only if the replaced question had its own search, or asked for one that couldn't run (search unavailable, or no room in its $0.15). A reply that only reused an earlier search (a Continue, or a follow-up in a files, folder, Python or course chat) reuses it again with no Tavily call, and a course-only follow-up's Regenerate is no longer refused for asking to search.
- Voice replies (`app/api/orbit/route.ts`): a retry of a reply by a voice AI (Haiku 5.5 or Luna) ignores the thinking level, as Continue does. This is an exception to checklist item 65: the level doesn't apply to those AIs and never affected the original reply. A text AI that can't take the level is still refused.
- Long chats (`lib/chat/turn.ts`, Orbit only): a Run Python or folder round reads the chat's newest rows, owner-filtered and bounded, so in a chat over 1,000 messages it finds its waiting reply. A failed read is refused (503 `history_unavailable`), never treated as an empty chat.
- Study mode (`lib/chat/turn.ts`, Orbit tool turns): a new mode is saved on the chat only once the answer is reserved, so a refused turn leaves the saved mode matching the screen.
- Screen: on a phone, the edit box that reopens after a refused Edit scrolls fully into view below the top bar, with the alert still visible (`components/orbit-study-mode.tsx`); the course and section names dim when disabled (`components/course-chat-tree.tsx`).

**Fix round 6 (second-model re-check)**
- Files on retry (`lib/chat/turn.ts`, Orbit only): Regenerate, Try again or Edit on a follow-up in a file chat now reads the same files the original send did: the question's own files, else the latest earlier files, never a file attached after it. Before, a follow-up's retry read no file (no file text, no scanned pages, `grounding: "none"`) and replaced a grounded answer. The four chats are unchanged.

**Fix round 7 (second-model re-check)**
- Course-only retry (`app/api/orbit/route.ts`): Try again or Edit on a follow-up with no saved reply, in a course-only chat with a scanned course file, now picks the AI from the questions before it, as the original send did. Before, the retried question (or its old words) counted as an earlier question, so the third follow-up after naming the file could go to an AI that doesn't read the page (paid, with "A scanned course file wasn't read"). New sends and the four chats are unchanged.

**Docs**: `docs/ORBIT_MODE.md` dated note; `docs/ORBIT_TOOLS_PLAN.md` "Where PR 8 differs" line; handoff PR 8c section.

## Shared code the four chats also use

Most of this PR is Orbit-only. These parts touch code the four single-AI chats (OpenAI, Claude, Gemini, Grok) share:

- `lib/chat/turn.ts`: every change is behind the engine's `orbit` flag (retry target from the route, reserve before delete, newest-first bounded history and saved-search reads, the 503 `history_unavailable` refusal, the study mode saved after the reservation, the files a retry reads). The four chats' retry, delete, history read and file rules are unchanged; their history read still ignores a read error (follow-up).
- `lib/orbit/call.ts` and `lib/orbit/direct.ts`: a new optional `onReserved` hook, called only by Orbit's plain path. Callers that don't pass it behave as before.
- `components/course-chat-tree.tsx` (shared sidebar tree): disabled chat rows and course and section names now dim (`disabled:opacity-50`). In the four chats this is visible only while their tree is already disabled; nothing else changes.
- `app/chat/chat-app.tsx`: one prop line passing `onMemory` to `OrbitChat`, which bumps the memory list and can open Settings → Memory. The four chats' code is unchanged.
- No migration, no new column, no new dependency, no config change outside `config/orbit.ts` (`ORBIT_TOOLS.historyRows`).

## Cost per question (estimates from plan section 7, no live call)

- A retry, regenerate or edit is a new turn with its own $0.15 limit: about the same as the first try (plain question about $0.0107; search about $0.0272, with no second search on a plain retry; an edit with search on pays one new search, $0.008).
- The older-message lookup is at most about $0.0001 (nine 600-token embedding inputs at $0.02 per million).
- Study modes, quiz progress and Memory updated add no call.

## How it was tested

- **Final checks (round 8 head `97f0b71`, `origin/main` `6ad0dc6` unchanged, `LIVE_MODELS` off, synthetic data, mocked providers, no paid call):** `npm run lint`: pass, no warnings. `npm run typecheck`: pass. `npm test`: 232 files, 2,904 tests pass. `npm run build`: pass (only the existing Google Sans font fallback warning).
- Fix round 1: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 231 files, 2,867 tests pass. `npm run build`: pass. Local, synthetic data, `LIVE_MODELS` off, mocked providers, Tavily and embeddings; no paid call.
- New tests: `app/api/orbit/retry-route.test.ts` (tool, voting and adaptive paths: reserve before delete, one reply after the question, refused retries byte-for-byte, delete failure releases, edit search, thinking level, other student 404, stale, busy, quiz chats, waiting-reply round, long chats with a row cap), `app/api/orbit/study-memory-route.test.ts` (modes, Quiz me refusals, locked mode, GET fields, Memory updated, lookup), `lib/orbit/retry.test.ts`, `components/orbit-study-retry.test.tsx`. No test from `main` edited.
- Fix round 1 added 21 tests: adaptive retries with mocked live providers (swap after the reservation, allowance refusal and a late dispatch refusal keep the old turn byte-for-byte, a failed delete releases the reservation), folder-chat retry and edit (tool path, same AI, no voting, no memory saved), the lookup near $0.15, across two Python rounds and in folder chats, logs during failed retries and lookups (no student text), the summary checkpoint with a row cap, and Quiz me under the lease. Each server test was checked to fail with its fix reverted.
- Fix round 2: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 231 files, 2,874 tests pass. `npm run build`: pass. Added route tests for a failed older-message check (disclosed as missing history), the skip when the summary is current, and a capped short read that still checks; each fails with its fix reverted.
- Fix round 3: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 232 files, 2,884 tests pass. `npm run build`: pass. Added route tests for a failed history read on a send, a retry and an edit (refused, nothing reserved, sent or removed, lease released) and for another student's row in the same chat (kept out of the history). Each fails with its fix reverted.
- Fix round 4: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 232 files, 2,888 tests pass. `npm run build`: pass. Removed `components/orbit-away-refusal.test.tsx` with the code it tested. Added `components/orbit-edit-restore.test.tsx` (8: the reopened edit box and its wiring, used once and cleared on Cancel, send and Create image, closed after clearing, both `history_unavailable` texts, and chat rows, New chat, Search chats and the course tree disabled while busy) and a route test for a Run Python round with a failed history read (503, no new reservation or AI call, lease released, saved rows unchanged; fails with the guard removed).
- Fix round 5: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 232 files, 2,898 tests pass. `npm run build`: pass. Added 8 route tests in `app/api/orbit/retry-route.test.ts` (Regenerate on a Continue and on a Python follow-up that reused a search: no new Tavily call, and an Edit of the follow-up too; a question whose own search couldn't run searches on Regenerate; a course-only follow-up's Regenerate isn't refused; a voice reply's Regenerate with a thinking level; a 1,200-message chat with a 1,000-row cap, retry a Python reply then run its round; a failed round read refused with nothing charged or changed; a refused tool turn keeps the chat's study mode). Seven fail with the fixes reverted. This PR's own thinking-level test now uses GPT-6 Astra for the refused case. 2 checks in `components/orbit-edit-restore.test.tsx` (the edit box's scroll, the dimmed course and section names). The phone edit box was checked with a scratch Playwright script (not committed) at 375×812 light and dark and 1280×800, after a 409 and a 402: the box moved from under the top bar (top at y=45 and y=-47) to fully visible (y=149 to 241), with the alert visible below it.
- Student-tester round 1 (375×812 and 1280×800, light and dark): 7 bugs (1 major: the Edit box faded out; 6 minor), all fixed in fix round 1. Signed-out use, another student's chat, offline, stale tabs and long chats passed.
- Student-tester round 2: every round 1 fix passed; 3 minor bugs (old question shown while an Edit waited, the no-tools note staying, no Open Usage for an in-stream allowance refusal), all fixed in fix round 2.
- Student-tester round 3: every round 2 fix passed; 1 minor bug reported (R3-1: a refusal that arrived after switching chats was never shown), handled in fix round 3.
- Student-tester round 4: R3-1 is **not reachable; rows are disabled while busy** (the round 3 script clicked a disabled row). 3 minor bugs: a late reply event taking over the open chat (only with a forced switch; gone with the removed handling), a refused Edit losing the typed words in the same chat, and disabled rows looking enabled (older than 8c). All three addressed in fix round 4. The history-read refusal was checked in the browser at 1280 light and dark and 375 dark: 503, the right text, saved rows unchanged.
- Student-tester round 5: the refused-Edit fixes passed at 375×812 and 1280×800, light and dark (402, 409, 503, stream error, offline, Stop), and the restored words are used once. 2 minor bugs: the reopened edit box sat partly under the top bar on a phone (B5-1), and the course and section names didn't dim while busy (B5-2). Both fixed in fix round 5.
- Fix round 6: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 232 files, 2,901 tests pass. `npm run build`: pass. Added 3 route tests in `app/api/orbit/retry-route.test.ts`: Regenerate and Edit of a follow-up after a small text file (the file reaches the AI, same grounding as the original), after a scanned PDF (its pages are sent again), and a retried question with its own file (that file is read). The first two fail without the fix.
- Student-tester round 6: **no bugs found.** B5-1 (the reopened edit box is fully visible below the top bar, with the alert, in 48 runs at 375×812 and 1280×800, light and dark) and B5-2 (course and section names dimmed and unusable while busy) are fixed. Regenerate after a reused search, a voice reply's Regenerate and a course-only follow-up's Regenerate passed.
- Second-model re-check: one defect, reproduced with mocked providers (a file follow-up's Regenerate, Try again or Edit dropped the file; in the PR since round 1). Fixed in fix round 6.
- Second-model re-check of fix round 6: PASS, with one low-severity finding, reproduced with mocked providers (a course-only Try again or Edit at the end of a follow-up chain picked the AI from one question too few). Fixed in fix round 7.
- Fix round 7: `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 232 files, 2,904 tests pass. `npm run build`: pass. Added 3 route tests in `app/api/orbit/course-only-route.test.ts`: Regenerate, Try again and Edit of the third follow-up after naming a scanned course file go to the same AI with the same page as the original send. Try again and Edit fail without the fix.
- Second-model review (with mocked providers and Tavily): 3 defects and 1 low item (an unasked search on Regenerate or Edit, a voice reply's Regenerate refused with the default level, a long chat's tool round hiding its waiting reply, and the study mode saved before a refusal). All fixed in fix round 5.

## Reviewer verdict

Round 1: CHANGES_REQUESTED, HUMAN REVIEW REQUIRED (9 problems, all fixed in fix round 1). Round 2: tester re-check outstanding, 4 suggestions (3 done in fix round 2; render tests not added, as the repository has no DOM test setup). Round 3: tester re-check outstanding, 2 suggestions (both done in fix round 3: the history-read refusal and the owner-filter test). Round 4: CHANGES_REQUESTED (2 problems: the history-read text on a later tool round, and a restored edit box reopening after use or Cancel; both fixed in fix round 4) and tester round 4 outstanding (done). Round 5: code clean, tester round 5 outstanding (done; B5-1 and B5-2 fixed in fix round 5). Second-model review: 4 items, all fixed in fix round 5. Round 6: CHANGES_REQUESTED only for a tester round to confirm B5-1 and B5-2 (done: tester round 6 found no bugs); the code was clean. Second-model re-check: 1 defect (files on a follow-up's retry), fixed in fix round 6. Round 7 (at `f51f5d0`): PASS, HUMAN REVIEW REQUIRED. Second-model re-check of fix round 6: PASS, with one low-severity finding (a course-only retry or edit looked back one question less), fixed in fix round 7. Round 8 (at `c337143`, fix round 7): PASS, HUMAN REVIEW REQUIRED, no problems or suggestions; its own mutation check showed the Try again and Edit tests fail without the fix. Second-model result: the full review found 4 items (fixed in fix round 5), the re-check found 1 defect (fixed in fix round 6), and the re-check of fix round 6 passed with 1 low-severity finding (fixed in fix round 7). Review file: `docs/reviews/feature-146-orbit-only-8c.md`.

## HUMAN REVIEW REQUIRED

- Paid-call, delete and context paths: the reserve-before-delete swap on both Orbit paths, the lookup's reservation, edits' searches, and the long-chat summary checkpoint (items 28, 36, 58, 60–63). Quiz me's private-chat check, before and under the lease. The new history-read refusal (503 `history_unavailable`) on Orbit tool turns and tool rounds. When a retry asks for a new search (fix round 5), which files a retry or edit reads and which earlier questions pick its AI (fix rounds 6 and 7), and the voice-reply exception to the thinking-level rule. Second-model review (item 68) done. Needs Noah or Jake.
- Files: `lib/chat/turn.ts`, `app/api/orbit/route.ts`, `lib/orbit/retry-target.ts`, `lib/orbit/call.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts`, `config/orbit.ts`.
- The PR carries the `needs-human` label; auto-merge is off.

## Not verified yet

- Staging and signed-in checks; real costs; "Memory updated" and the lookup with live models (live tests are not allowed on #146). Not deployed.
- Fix rounds 6 and 7 (files on a follow-up's retry; a course-only retry's earlier questions) are route-tested only, not checked in a browser. Fix round 5's server fixes are route-tested and spot-checked by tester round 6 in demo mode. Fix round 4 in a browser at 375×812 and 1280×800 (the reopened edit box after each kind of refusal; the box staying closed after Cancel then Regenerate or a new message; the later-round history text; dimmed rows); staging; signed-in checks; real costs; "Memory updated" and the lookup with live models.

## Follow-ups (not in this PR)

- Reviewer round 4 suggestion 1: a plain send with files refused after a chat switch would lose its file chips. Only reachable if chat rows are ever enabled while a request is pending.
- Reviewer round 4 suggestion 2: a turn that was accepted and then fails after a chat switch shows its alert on the other chat. Older than 8c, same reachability.
- Reviewer round 4 suggestion 3: a refused plain send (`history_unavailable`, like `reserve_failed`) leaves its saved question without a reply; sending again makes a second copy. Older than 8c.
- The four chats' history read still ignores a read error.
- PR 8b (#173) is open and touches `app/api/orbit/route.ts` and `lib/chat/turn.ts` too. Whichever merges second will need a merge from `main` with conflicts in those two files, then the four checks again.
- Second-model review, speculative (not reproduced): a Python reply's retry on a browser without Python support; Stop pressed before the old answer is replaced; a duplicate question after a refused send; a Quiz me race with a folder turn.

## Rollback

Revert the PR. No migration; saved modes stay in `conversations.mode`, which the four chats already read.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
