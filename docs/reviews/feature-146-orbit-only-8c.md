# Review: feature/146-orbit-only-8c (#146 PR 8c)

Part of #146. Round 0 written December 22, 2026 by the reviewer, before any code. Baseline: `origin/main` at `6ad0dc6`. PRs 1–6, 7a, 7b, 9a, 9b, 8d (#171, `95dd98f`) and 8a (#172, `6ad0dc6`) are merged. PR 8b (plugins, skills, apps, and removing Wolfram) is being built at the same time in its own worktree (see "Coordination with 8b").

This file is the 8c part of the PR 8 round 0 checklist (`docs/reviews/feature-146-orbit-only-8.md` on `origin/feature/146-orbit-only-8`). The base items are copied unchanged and keep their numbers so the parts can be traced. Where 8a changed what an item means, an **"8c update"** follows the item. Items 58–68 are new for 8c.

Sources:
- issue #146, including the owner decisions in [comment 7929468131](https://github.com/orbitaileadership/Orbit-AI/issues/146#issuecomment-7929468131) and the status comment 7934706811;
- the PR 8 round 0 checklist;
- the PR 8a section of `docs/handoffs/2026-12-19-orbit-only.md`, and `docs/reviews/feature-146-orbit-only-8a.md`;
- `docs/ORBIT_TOOLS_PLAN.md` (section 2 "Study, memory and chat controls", sections 4, 7, 10 "Memory", 11 rows for study modes, older messages and retry, and 13);
- `docs/ORBIT_MODE.md` ("Context and memory", "Cost and failure contract", and the PR 6, 7a, 9b and 8a sections);
- `AGENTS.md`, `docs/ENGINEERING_PROTOCOL.md` and `docs/code_review.md`;
- current `main` code (listed under "Facts checked").

## Goal

A student can study in Orbit the way they do in the four AI chats: pick a study mode (Explain, Hints only, Quiz me), see their quiz progress and practise what they missed, see when Orbit saves a memory, have Orbit find older messages in a long chat, and use Try again, regenerate, edit and continue on an Orbit answer, without losing what was there before. **Priority: P1** (Noah's product direction; it unblocks PR 10).

**This PR is risky.** The older-message lookup is a paid call inside the tool turn's $0.15 and 8 calls. Retry, edit and continue are new paid turns that also delete or rewrite saved messages, on both Orbit paths (plain voting/adaptive and the tool turn). It ends with the `needs-human` label and Slack approval, never auto-merge. `docs/DECISIONS.md` (October 19) also asks for a second-model review before merge.

## Owner and feature-session decisions this checklist assumes

Owner decisions (issue #146, comment 7929468131):
1. PR 8 is split into 8a–8d. This file covers **8c only**: study modes, memory and retry.
2. YouTube is left out of PR 8. 8c adds nothing for YouTube.
3. Wolfram is removed from the app in 8b. 8c adds no Wolfram path and doesn't touch `lib/plugins/public.ts` or `app/api/plugins/public/route.ts`.

Feature-session decisions already recorded for PR 8 (still in force): suggest-only tools; switched-on plugins not offered by default; chats with private content (files, folder, and in 8b plugins and apps) stay on one-AI tool turns; search stays on the server; the four chats keep their own tool loop in `app/chat/chat-app.tsx`.

Decisions this checklist assumes for 8c (the feature session records them on the issue and can overrule any of them):

- **D1. A study mode doesn't choose the path.** Explain, Hints only and Chat ride whatever path the question would take anyway. On the plain path the mode's prompt (`MODE_PROMPTS`, `lib/chat/context.ts:77`) is added to the lead's system prompt and to the adaptive path's `constraints`. On a tool turn the engine already applies it (`systemPrompt({ mode })`). So a study mode costs the same as a plain question (plan section 7: 1×).
- **D2. Quiz me makes the chat a quiz chat.** It sets `conversations.mode = "quiz"` (existing column), so the existing quiz rules apply: the plain path, quiz progress (`quiz_state`), and no Search, Python, folder, course-only or voice (all already refused in quiz chats on `main`). Quiz me is **refused** in a chat that has files, has used the folder, or is course-only (8b adds plugin and app chats). Reason: `toolTurn` sends every quiz chat to the plain path (`app/api/orbit/route.ts:688-689`), so a quiz there would send private content to all four AI companies and would save memories from a folder chat. A course quiz chat (`study_config` set) can't change its mode.
- **D3. Retry, regenerate and edit act only on the newest question and reply,** as in the four chats. The request names the reply (or, for a turn that saved no reply, the question) it replaces. If that is no longer the newest, the request is refused before any lease or charge. A tool reply is retried as a tool turn on the AI that wrote it, and is refused with "That tool isn't available right now." if that AI is gone (no other AI, like PR 6's Continue). A plain reply is retried through the plain path, which votes again and may choose another lead. That is a new turn, named in the reply's AI chip, not a substitution.
- **D4. Older-message lookup runs on tool turns only, at most once per turn, and not in folder chats.** The lookup sends older message text and memories to OpenAI for embeddings (`lib/chat/retrieval.ts:29-35`). In a folder chat that text can hold folder content, and the chat's tool AI may be Grok or Claude, so a second company would read it. That breaks item 25. The plain path keeps no lookup, as `docs/ORBIT_MODE.md` says today ("Semantic retrieval is not added to Orbit in this preview"). See owner questions 2 and 3.
- **D5. Quiz chats don't offer retry or edit in 8c.** A quiz reply's results are already added to `quiz_state` when it is saved (`app/api/orbit/route.ts:356-358`), so a retry would count them twice. The course study set keeps its existing "Prepare retry" path for `study_widget_invalid`. The session may instead allow retry if it proves progress isn't counted twice.
- **D6. "Memory updated" and the quiz panel use shared components.** They reuse the four chats' wording and `missedConcepts` (`lib/chat/quiz.ts:57`). `app/chat/chat-app.tsx` changes only to pass Orbit an `onMemory` opener next to the existing `onUsage` (`app/chat/chat-app.tsx:1615`), unless the session moves the four chats' inline markup into the shared component with byte-identical output and no edited test.

## Facts checked for this round (`main` at `6ad0dc6`)

What 8a shipped, which 8c builds on:
- **Round loop.** `toolRound` (`app/api/orbit/route.ts:799-876`) accepts a `run` only for the student's newest waiting reply. `checkReply` (`:819-839`) checks that it is newest, `partial` and `waiting`, plus the same AI, `steps`, call IDs, names and argument hashes, `textHash` and thinking level. It runs again under the lease (`:857`). The engine refuses any Orbit `run` without `roundChecked` (`lib/chat/turn.ts:132`). Each round's ledger ID is `roundRequestId(replyId, answerRounds + 1)` (`lib/chat/turn.ts:95`, `:668`).
- **Consequence for 8c:** a retry or edit that removes a waiting reply makes any late round for it fail `checkReply` (no longer newest). 8c must prove it (item 58).
- **`toolRound` body checks** refuse `content`, files, voice, Continue, quiz start, project, course-only and `web` (`route.ts:804-806`). They don't refuse `mode`, `retry` or `edit`. The round's engine body carries only `conversationId` and `code` (`:865`), so the engine wouldn't save them, but 8c should refuse them (item 59).
- **`heldTools`** (`lib/chat/turn.ts:475-479`, `:634`): when tools are withheld on a later round, the same definitions go with tool choice "none" and count as input with a 400-token allowance. The lookup must keep this in its room checks (item 28 update).
- **Memory rule for folder chats.** `turn.ts:826` saves no automatic memory when `orbit && (folderName || orbit.folderChat)`, and only when `live` on Orbit. `folderChat` comes from `usedFolder` (`route.ts:399`, a jsonb-containment query on `{"tools":["folder"]}`), set in `toolTurn` (`:690-692`) and `toolRound` (`:845`, `:871`). `GET /api/orbit?conversationId=` returns `usedFolder` (`route.ts:66`, `:75`).
- **The plain path saves memories with no folder check** (`route.ts:360`). Today a folder chat never reaches it, because folder chats are sticky (`route.ts:657`). A folder chat switched to Quiz me would reach it (D2).
- **Retry and edit exist only in the engine, for the four chats.** `toolTurn` and `toolRound` pass `retry: false, edit: false` (`route.ts:768`, `:866`). In the engine:
  - the edited question is rewritten (`turn.ts:688-694`) and the replaced replies deleted (`turn.ts:695`) only after the answer is reserved;
  - the delete's error isn't checked;
  - it deletes every assistant row after the last question.
- **The engine finds "the last question" from an oldest-first read with no limit** (`turn.ts:224-229`, `.order("seq")`). PostgREST returns at most 1,000 rows. So in a chat over 1,000 messages it picks an old question, and the delete at `:695` would remove every reply after it. This is the bug noted in the 8a handoff and the #146 status comment. For Orbit retry it would destroy history, so 8c must not inherit it (item 36 update, item 60).
- **Saved search on retry and edit.** The engine reuses the question's saved `web_results` (`turn.ts:333-341`). That is right for a retry (no second search charge, same `[W#]`) but wrong for an edit: the old results would be cited for new words. A new search for an edit is saved on the question (`turn.ts:382`) before the answer is reserved (item 61).
- **The plain path saves the question before any paid call** (`route.ts:187`) and inserts the reply placeholder only after the votes and before the lead's reservation (`route.ts:328`). The lead reserves inside `orbitCall` (`lib/orbit/call.ts:52`); the adaptive answer reserves inside `adaptiveSession.answer`. So "reserve before delete" on the plain path needs a point after the lead's reservation (item 36 update).
- **Continue** exists only for cut-off tool replies (`route.ts:696-703`, `CONTINUE_MESSAGE` and `CONTINUE_INSTRUCTION` at `lib/orbit/tool-route.ts:123-124`; screen `components/orbit-chat.tsx:545`, `:1555`). A plain partial reply shows "[Incomplete answer]" with nothing to press (`orbit-chat.tsx:670`). A failed or waiting tool reply shows "This answer didn't finish." with no Try again (`ReplyEndNote`, `orbit-chat.tsx:668-671`).
- **The four chats' Try again** uses `retryPlan` and `savedQuestionPlan` (`lib/chat/resend.ts:11`, `:30`) so it never regenerates a question the server didn't save. 8c reuses them.
- **Study modes.** `STUDY_MODES` (`lib/chat/context.ts:74`) and `MODE_PROMPTS` (`:77-87`); labels in `MODE_LABELS` (`components/tools-menu.tsx:7-12`). The engine saves `body.mode` before reserving (`turn.ts:185`). The plain path never adds a mode prompt (`route.ts:201` lead, `:220` adaptive constraints). `GET /api/orbit` returns `quiz` but not `mode` or `quiz_state` (`route.ts:75`). An ordinary chat with `mode = "quiz"` and no `study_config` is a "legacy quiz chat" that the plain path accepts (`lib/courses/study-start.ts:32-35`).
- **Quiz progress in the four chats** is inline in `app/chat/chat-app.tsx:1389-1405`. "Memory updated" is at `:1928-1934`, fed by the stream's `remembered` (`:1012-1014`). The plain Orbit path's `done` sends only `content` (`route.ts:366`). The tool path's `done` already sends `remembered` and `quiz` (`turn.ts:845`).
- **Older-message lookup is off in every Orbit turn** (`turn.ts:581`: `!orbit && live && …`). `retrieveRelevant` returns nothing unless memory is on and `SMART_MEMORY_ENABLED=on` (`lib/chat/retrieval.ts:55`). Its embedding call reserves with a random request ID, carries `parentRequestId` when given (`:31-33`), and has no $0.15 pre-check. A non-released embedding row counts as one of the turn's 8 calls (`lib/orbit/tool-budget.ts:34-35`). Settings already says excerpts go to OpenAI (`components/settings-dialog.tsx:507`). The bound is about `(1 + SEMANTIC_MEMORY.indexBatch) × sourceChars` tokens at `inputPrice` (`config/context.ts:19-22`), roughly $0.0001.
- **Orbit can't open Settings → Memory today.** `OrbitChat` gets `onUsage` only (`app/chat/chat-app.tsx:1615`, `components/orbit-chat.tsx:761`).
- **Demo mode limits what the tester can see.** Memories are saved on Orbit only when live (`route.ts:360`, `turn.ts:826`), and the lookup only runs live. So "Memory updated" and the lookup are proven by route and component tests with mocked providers; in the browser, the tester can see them only through a seeded or mocked stream.

## In scope

Items 27, 28, 34, 35 and 36 of the PR 8 checklist, the Tools item Study mode (38), and the D, G and H items as they apply to 8c:
- Tools → Study mode (Chat, Explain, Hints only, Quiz me) in ordinary Orbit chats, saved on the chat;
- quiz progress and "Practise what I missed" on the Orbit screen;
- "Memory updated" with what was saved and Manage;
- older-message lookup on tool turns;
- Try again, regenerate, edit (newest question) and continue on Orbit replies, on both paths.

Likely files:
- `app/api/orbit/route.ts`: retry, edit and continue, and `mode` on both paths, `quiz_state` and `mode` in `GET`, and `remembered` on the plain `done`;
- `lib/chat/turn.ts` (Orbit-policy branches only): lookup call site, retry/edit target and delete checks;
- `lib/chat/retrieval.ts` (only if it needs a bound or pre-check hook; existing behaviour for the four chats unchanged);
- `lib/orbit/tool-budget.ts` (a lookup bound, additive);
- `lib/orbit/details.ts` (optional fields only, if the lookup is recorded);
- `components/orbit-chat.tsx` and `components/orbit-tools.tsx`;
- new small modules for study mode and retry/edit (see Coordination);
- one prop line in `app/chat/chat-app.tsx` (D6);
- tests, a dated note in `docs/ORBIT_MODE.md`, the handoff's PR 8c section, the PR description (`docs/reviews/feature-146-orbit-only-8c-pr.md`), and the tester report.

## Out of scope

- Plugins, @mention, skills, Add from apps, the Plugins page inside Orbit and removing Wolfram (8b). YouTube (later follow-up). Chat management (8d, merged).
- Older-message lookup on the plain voting or adaptive path (D4; owner question 2).
- Any change to prices, allowances, limits, model IDs or fallbacks: `config/models.ts`, `config/economics.ts`, `config/context.ts` (including `SEMANTIC_MEMORY`), `config/search.ts`, `config/thinking.ts`, and existing keys in `config/orbit.ts`. That includes the $0.15, the 8 calls and the 4,000-token answer cap.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `supabase/migrations`, `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`, `lib/orbit/direct-context.ts`.
- Fixing the engine's oldest-first 1,000-row history read for the four chats (separate task). 8c only makes sure Orbit's retry, edit and continue don't depend on it.
- Restoring saved `tool_log` activity on reload (8a follow-up).
- New dependencies, outside services, or live model, Tavily or embedding calls. Live tests are **not allowed** on #146.

## Done checklist

"Tool turn", "round" and "mocked" mean what they mean in the PR 8 checklist. "Plain path" means the voting path and the adaptive path (`ORBIT_ADAPTIVE_ENABLED`), each tested with the flag on and off where it matters. Every browser check is at **375×812 and 1280×800**, in light and dark, with no sideways scroll, unless it says otherwise.

### D. Privacy, memory and the student's own data

24. **Who gets what is shown before sending.** The line "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. When a folder, plugin, app file or Python on a data file is in use, the composer names the one AI that will read it, from `GET /api/orbit` (no paid call). Proof: component test and tester.
    - **8c update:** 8c adds no new reader. A study mode or a retry doesn't change the line. A retry of a tool reply names the same AI as the reply. The lookup's OpenAI step is covered by the Settings text (`components/settings-dialog.tsx:507`), and by D4 it never runs in a folder chat. Proof: component test (retry of a tool reply keeps the "One AI reads this" line and AI) and a diff check that no privacy line changed.
25. **App and folder content reaches only one AI company per turn.** Item 2 of the decisions applies: a chat that has used a folder, plugin or app stays on tool turns. If a later turn in that chat would use a different AI company than an earlier one (the first AI became unavailable, or a scanned PDF moved it to Claude), the composer says so before sending: "More than one AI has read files or apps in this chat: <AI> (<company>), <AI> (<company>)." Proof: route test (a later plain-looking question in a plugin chat takes the tool path, not voting) and component test for the disclosure line.
    - **8c update:** retry, edit and continue in a folder or file chat stay on the tool path (never voting). Quiz me can't move a folder, file or course-only chat to the plain path (D2). The lookup doesn't run in a folder chat (D4). Proof: route tests: retry and edit in a folder chat (tool path, same AI, no voter call); Quiz me refused in a folder chat, a file chat and a course-only chat, each with nothing saved or charged; a folder chat with memory and `SMART_MEMORY_ENABLED=on` makes no embedding reservation.
26. **The memory rule.** Once a chat has used a folder, a plugin or a connected app (recorded in the saved tool log or Orbit details, with no new column), Orbit doesn't save memories from that chat automatically, on any path, plain or tool. The chat shows "Orbit doesn't save memories from chats that use your folder or apps." Saving a memory by hand in Settings still works. Uploaded files keep today's rule, and the composer says "Orbit may remember facts from this file and use them in other chats." when memory is on. Proof: route tests (plugin chat with memory on and a `[[remember:]]` line → nothing saved; plain chat → saved) and component test for the line.
    - **8c update:** 8a built this for folder chats (`turn.ts:826`; plugins and apps are 8b). 8c must keep it on every new path: retry, edit and continue in a folder chat save no memory, and "Memory updated" never shows there. The plain path's memory save (`route.ts:360`) stays unreachable for folder chats (D2). Proof: route tests (retry in a folder chat with memory on and a `[[remember:]]` line → nothing saved, no `remembered` in `done`).
27. **"Memory updated" shows in Orbit.** When an Orbit answer saves a memory, the reply shows "Memory updated", what was saved, and Manage, which opens Settings → Memory. It reuses the four chats' line. Proof: component test and tester.
    - **8c update:** on both paths. The plain path's `done` gains `remembered` (the saved items from `saveMemories`, not the `[[remember:]]` text the AI wrote). The tool path already sends it. "Memory updated" shows only for items actually saved: none when memory is off, the list is full, all are duplicates, or the reply didn't finish. Manage opens Settings → Memory through the new `onMemory` prop (D6), and Settings shows the new memory without a reload (the four chats bump `memoryVersion`). Copy, sizes and tokens match `app/chat/chat-app.tsx:1928-1934`, with 16px minimum text and a 44px Manage target. Proof: route tests (plain path voting and adaptive, and tool path: memory on → `remembered` with the saved items; off → none; duplicate → none) and component test (line, text, Manage calls `onMemory`, keyboard). Tester: the line and Manage at both sizes from a mocked or seeded stream, since demo saves no memories (see Facts).
28. **Older-message lookup works on tool turns.** PR 6 left it off. It runs only when the student turned memory on **and** the server has `SMART_MEMORY_ENABLED=on`. It carries `parentRequestId`, is pre-checked against the turn's $0.15 and counts in it, and is skipped (not refused) if it doesn't fit. With memory off it makes no call. Proof: `lib/chat/retrieval.test.ts` (existing unedited) and route tests (memory off → no embedding reservation; on → one, with the reply ID).
    - **8c update (reserve → call → reconcile under the $0.15 / 8-call limits):**
      - Before the embedding is reserved, `readTurnSpend` and `checkCall` check the embedding's bound, plus the answer's reservation, plus (when tools are offered) the room for a final answer after them. `heldToolTokens()` counts in that answer reservation. It also checks that one call is still left for the answer under the 8.
      - If it doesn't fit, the lookup is skipped: no reservation, the answer still runs, and nothing tells the AI it has older messages it doesn't have.
      - A ledger that can't be read is `reserve_failed` (503), as for every other Orbit pre-check.
      - The embedding reservation carries `parentRequestId = replyId`. It is settled at real usage, `uncertain` on an unknown outcome, and released only on an explicit rejection, as in `lib/chat/retrieval.ts` today.
      - At most one lookup per turn: round 1 only. Later rounds either reuse round 1's result with no new paid call, or run without it. The session decides, records the choice, and the AI is never told it has results it wasn't given.
      - Never in a folder chat (D4). Never in demo mode, and never on the plain path.
      - The answer's own reservation (`turn.ts:660-668`) still sees the lookup's ledger row, so round numbering (`answerRounds` counts `chat` rows only) and the 8-call count stay right.
      - Proof: route tests:
        - memory off → no embedding reservation;
        - memory on with the flag off → none;
        - both on → one, with the reply ID;
        - a turn near $0.15 → skipped, the answer completes, one answer reservation;
        - seven earlier calls → skipped;
        - a ledger read failing → 503, nothing reserved;
        - a two-round Python turn → one embedding in the whole turn;
        - a folder chat → none.

      `lib/chat/retrieval.test.ts` and `app/api/chat` tests unedited.

### F. Study modes and chat controls

34. **Study modes.** Tools → Study mode offers Explain, Hints only and Quiz me in an ordinary Orbit chat. The mode is saved on the chat (the existing `conversations.mode` column) and shows as on until changed. It works with adaptive Orbit on and off. Course quizzes (`startQuiz`) work as before. The feature session decides plain path or tool turn and records it. Proof: route tests (mode saved and sent to the answering AI; quiz chat unchanged) and tester.
    - **8c update (D1, D2):**
      - **Validating.** `mode` is checked as one of `STUDY_MODES` before any read, write or charge; anything else is a 400.
      - **Saving.** It is saved for the student's own Orbit chat only, at the point the turn is accepted, so a request refused before that (ownership, validation, lease, allowance) leaves the old mode. For a new chat it is saved with the chat.
      - **Prompt.** On the plain path the mode's prompt reaches the lead (voting) and the adaptive answer; on a tool turn the engine's `systemPrompt` carries it. "Chat" turns it off.
      - **Quiz me** (D2) makes a legacy quiz chat (no `study_config`). It is refused, with clear text, in a chat with files, folder use or course-only, and on a course quiz chat (`study_config` set) any mode change is refused.
      - **Combinations.** A round can't change the mode (item 59). Voice and Continue keep the chat's mode. The `GET` load returns the chat's `mode` so the screen shows it after a reload.
      - Proof: route tests for each of these, with adaptive on and off, and with `startQuiz` course quizzes unchanged (existing tests unedited). Tester: choose each mode, reload, switch chats, and switch back to Chat.
35. **Quiz progress and "Practise what I missed"** show on the Orbit screen for quiz chats, reusing the four chats' components, and work by keyboard. Proof: component test and tester at both sizes.
    - **8c update:**
      - **Where the data comes from.** Progress comes from the server only: `quiz_state` in `GET /api/orbit` and in the quiz reply's `done` (plain path, after `applyResults`).
      - **What shows.** "Score N/M" and "To review: …" using `missedConcepts` (D6).
      - **Practise what I missed** sends "Quiz me again on what I missed: …" as a normal Orbit question in the same chat. It is one new turn, with no extra call, and is disabled while busy.
      - **When it shows.** Only in quiz chats with `asked > 0`, course quiz chats included. Course progress across chats (`mergeQuiz`) stays a model-context matter, as on the plain path today.
      - Proof: route test (`GET` returns `quiz_state` for the owner only; another student's chat → 404), component tests (panel, empty "Nothing to review yet", Practise sends the right text, keyboard, 44px). Tester: a seeded quiz chat at both sizes.
36. **Retry, regenerate, edit and continue on Orbit replies.**
    - Each is a new paid turn with its own $0.15, on the same path as the first try: a tool reply stays a tool turn on its AI, and a plain reply goes through plain Orbit.
    - The allowance is checked and the answer reserved **before** the old reply is deleted or the question changed (PR 6 commit 2's rule, now on both Orbit paths). A refused retry keeps the old reply and question.
    - An edit replaces only the right messages, and a failed edit keeps the old text.
    - Proof: route tests (refused retry keeps old reply; edit replaces the right rows; another student's reply → 404) and tester.
    - **8c update:**
      - **Tool path.** The engine's rule applies: rewrite and delete only after the answer reservation (`turn.ts:688-695`), with a new reply ID, so the retry has its own $0.15 (`readTurnSpend` for the new reply starts at zero). In addition:
        - the delete's error is checked: on failure the reservation is released and the turn refused, with the old reply kept;
        - only the replies after the newest question are deleted, never rows before it;
        - the target is found newest-first, bounded (item 60).
      - **Plain path (voting and adaptive).** No new question row for a retry. The old reply stays until the **lead answer's reservation** succeeds; for an edit, the question's text changes only then too. A turn that fails or is refused before that keeps the old reply and question, including:
        - a vote, planner or summary failure;
        - `orbit_helper_limit`;
        - `budget` on the lead;
        - a cancel.

        Calls already made stay charged, and the screen says so with the existing text. The votes, specialist and lead see the edited text, never the old reply. The placeholder and the old reply never both show as the answer.
      - **Saved state stays true:**
        - a waiting tool reply that is retried is removed only after the new answer is reserved;
        - after that, a late round for it is refused (item 58);
        - a reply the new turn leaves partial shows "This answer didn't finish."
      - **Continue** on a cut-off reply:
        - **tool replies:** unchanged (PR 6, same AI, new reply ID).
        - **plain replies:** the session decides and records either Continue on the same lead AI, or Try again only. A Continue never reopens or rewrites the old reply, and never swaps the AI without naming it.
      - **Retry when no reply was saved.** Try again after a send that failed before any reply was saved uses `retryPlan`/`savedQuestionPlan` (`lib/chat/resend.ts`). It never regenerates a question the server didn't save, and never sends the question twice.
      - **Where it isn't offered.** Quiz chats (D5), image replies (9a keeps its own Try again), and the voice screen.
      - **Proof:** route tests on each path (voting, adaptive, tool):
        - a refused retry (allowance, `orbit_turn_budget`, lead `budget`) keeps the old reply and question byte-for-byte;
        - a successful retry has exactly one reply after the question, with a new ID;
        - an edit rewrites only the newest question;
        - a failed edit keeps the old text;
        - another student's chat or reply → 404 with nothing read, reserved or deleted;
        - a stale target → refused;
        - a delete failure → reservation released, old reply kept.

        Tester at both sizes: Try again, regenerate, edit, Cancel edit and Continue, with the network off mid-retry.

### G. What students see, and access

38. **One Tools button.** It holds Add files, Search the web, Create image (9a), Run Python, Folder, Plugins, Study mode, Only my course material (7b) and Thinking level, in that order, with no second menu. Dictation and voice stay beside the message box (PR 9b). Every item has a visible state (on or off, chosen app or folder) and text of at least 16px. At 375px the menu fits without sideways scroll and scrolls inside itself if long. Proof: `components/orbit-tools` test and tester at both sizes.
    - **8c update:**
      - **Placement.** 8c adds only Study mode, after Folder and before Only my course material. Plugins (8b) may land between them; the merge keeps the one order.
      - **States and labels.** It shows the current mode (Chat, Explain, Hints only, Quiz me, with `MODE_LABELS` hints) as a radio group or submenu with a visible checked state. Quiz me is disabled with its reason where D2 refuses it, and the whole item is not offered in a course quiz chat.
      - Proof: `components/orbit-tools.test.tsx` (added cases) and tester (keyboard: open, arrow, choose, Escape, focus back to Tools).
39. **Suggestions are calm and dismissible.** Each suggestion ("Run Python for this?", "Use <app> for this?", "Ask Gemini to watch this video?", and PR 6's search) is one 44px button in the composer, shows one at a time, and keeps focus in the message box when accepted. An accepted suggestion shows a "this message" chip with an ×, and clears like PR 6's search (box emptied or replaced, chat changed). Proof: component tests mirroring PR 6's `searchOnceAfterEdit` cases, and tester.
    - **8c update:** 8c adds no suggestion (no word rule picks a study mode). Editing a sent question puts its text in the edit box, not the composer, so a one-message search or Python suggestion for the composer's draft is unaffected. Proof: component test (edit leaves the composer's one-message chips as they were).
40. **Clear status while tools run.** "Running Python…", "Reading your folder…", "Using <app>…", "Waiting for your OK…" and "Asking Wolfram|Alpha…" are announced (`aria-live`), and the loading state always ends. Stop works in every round; a call already sent may still be charged, and the screen says so as today. Proof: component tests and tester (Stop mid-round, network off mid-round, both sizes).
    - **8c update:** a retry or edit shows the same phases as a new send, and Stop works the same. A stopped retry before the lead's reservation keeps the old reply (item 36); after it, the new reply is partial. Python and folder steps of a retried tool turn decline waiting changes on Stop, as in 8a. Proof: component test (Stop during a retry) and tester.
41. **Error states, each with plain text and never a stuck spinner.** Each matches plan section 10:
    - tool failed: "That tool didn't work. Orbit answered without it.", or "Orbit couldn't finish. Try again.";
    - timeout;
    - not set up ("This tool isn't available yet.");
    - app signed out;
    - signed out of Orbit ("Please sign in again." with the typed message kept);
    - out of allowance, with the Usage link;
    - no room for tools;
    - AI unavailable.

    Proof: component test per code and tester for signed-out, offline and allowance at both sizes.
    - **8c update:** add, for 8c's paths:
      - a refused retry or edit keeps the old reply and question on screen and shows the code's text under it;
      - a stale retry: "This chat changed. Reload it to try again.", or the session's wording;
      - Quiz me refused (D2);
      - a mode change refused on a course quiz;
      - the AI for a tool retry is gone ("That tool isn't available right now.");
      - an edit that is empty or over 15,000 characters is refused, with the edit box kept.

      Proof: component test per code; tester for allowance, offline and signed-out during a retry and an edit.
42. **Accessibility basics.** Every new control has a spoken label. Approval and confirmation cards, the Plugins page inside Orbit and the Tools submenus work by keyboard alone, with focus visible and returned to the opener when closed. Touch targets are at least 44px. Text contrast is at least 4.5:1 in light and dark, using `app/globals.css` tokens and `components/brand.tsx` only. Proof: tester at both sizes and diff check for raw colours.
    - **8c update:** applies to the Study mode submenu, Try again, Regenerate, Edit (with Save and Cancel, Escape cancels, and focus returns to Edit), Continue, Manage and Practise what I missed. Each is labelled, keyboard operable and 44px, and the new reply after a retry is announced like any reply.
43. **Signed-out and other students.** Signed out, `POST /api/orbit` (with or without `run`), `POST /api/plugins/public` and import return 401 and the screen asks to sign in again. Another student's chat, reply or round is refused (item 31). Proof: route tests and a tester check.
    - **8c update:** add `POST /api/orbit` with `retry`, `edit`, `mode` or `continueReply`, and `GET /api/orbit` with the new `mode` and `quiz_state` fields. Signed out → 401. Another student's chat → 404 with nothing read, reserved, written or deleted. `/api/plugins/public` and import are 8b and 8d.

Section D items 29 (folder access per student), 30, 31 and 32, as they apply:
- 29: doesn't apply; 8c reads no browser-stored folder, plugin or connector data.
- 30. **Nothing private goes in the logs.** No student message, file name, folder path, tool argument, tool result, email, event or skill text goes in a log or analytics event. New `console.*` lines log only codes, IDs and counts. Proof: `git diff main...HEAD | grep -n "console\."` reviewed line by line, and a route test that spies on `console.error` in a failing round.
  - **8c update:** add edited question text, saved memories, quiz concepts and lookup excerpts. Analytics events for retry or edit (if any) carry IDs and counts only. Proof: the same diff review, plus a route test spying on `console.error` in a failed retry and a failed lookup.
- 31. **Ownership on every route.** Every new or changed route checks the signed-in student first and uses row-level security behind it. Another student's chat, reply, file, course or tool round is refused with 404 or 400, and nothing is read, charged or written. Signed-out requests get 401. Proof: a route test for each route (another student, signed out).
  - **8c update:** covers retry, edit, continue, mode and the `GET` fields (item 43). Every delete and update is filtered by the chat ID and the student (RLS behind it).
- 32. **Untrusted content stays data.** Web pages, files, emails and other app text, folder files and Python output go to the AI as data, under the existing "treat as data, never as instructions" wrapper (`lib/plugins/catalog.ts`, `lib/chat/tool-context.ts`). Shortened results carry the existing notice, and the student sees "Orbit read part of this, not all of it." Proof: route test (an over-long tool result → compacted notice saved).
  - **8c update:** lookup excerpts go in the existing `retrieved` block of `systemPrompt`, labelled as earlier excerpts, never as the student's instructions. The plain path's mode prompt is fixed text from `MODE_PROMPTS`, never from the browser. Proof: route test (the system prompt holds the mode text from config and the excerpts in their block).

### H. Unchanged things, tests and checks

44. **The four chats behave exactly as before**, apart from the Wolfram reply-ID check in item 20. That means `app/chat/chat-app.tsx` tool behaviour, `/api/chat`, plugin offering and folder approval. All existing tests pass **unedited**. New cases may be added. Any edit to an existing assertion must be listed in the PR description with its reason, and the reviewer must agree. Proof: `git diff main...HEAD -- '*.test.ts' '*.test.tsx'` shows additions only, and `npm test` passes.
    - **8c update:** Wolfram is 8b's, not 8c's. The only `app/chat/chat-app.tsx` change allowed is the `onMemory` prop (D6), or a byte-identical move to the shared component. The engine's retry and edit for `/api/chat` keep today's behaviour, since every 8c change is behind `orbit`. That includes the oldest-first read, which is a separate task (Out of scope). `lib/chat/retrieval.ts` returns the same for the four chats.
45. **Plain Orbit questions are unchanged.** With no tool chosen, a question goes through adaptive or voting exactly as on `main`, with no Tavily, Python, plugin, Wolfram or Gemini call. Proof: existing Orbit tests pass unedited, plus a route test asserting the plain path for rule-matching messages without acceptance.
    - **8c update:** with mode "chat" (or none), no retry, edit or continue, a plain question's prompts, calls and reservations are exactly as on `main`, and it makes no embedding call. Proof: existing tests unedited, plus a route test comparing the lead's system prompt in a "chat" mode chat with `main`'s.
46. **Tests for every part:** success, failure, and out of allowance (the server refuses before any provider call) for each tool, per plan section 11's rows for Python, plugins and skills, Wolfram, folder, study modes, older messages and "Memory updated", retry, edit and continue, and import, rename, move and export. Mocked providers only.
    - **8c update:** 8c's rows are study modes, older messages and "Memory updated", and retry, edit and continue, each on the plain path (voting and adaptive) and the tool path.
47. **Checks pass:** `npm run lint` (no new `eslint-disable`), `npm run typecheck`, `npm test`, `npm run build`. The reviewer re-runs them in this worktree and pastes the results.
48. **No migration.** `git diff main...HEAD --stat -- supabase/` is empty. Saved state uses existing columns (`orbit_details`, `tool_log`, `mode`, `orbit_mode`, `sources`). If a part finds it truly needs a migration, it stops and asks. It doesn't add one.
    - **8c update:** also `quiz_state`, `study_config` and `memories`, as on `main`.
49. **Docs.** `docs/ORBIT_MODE.md` gets a short dated note. `docs/ORBIT_TOOLS_PLAN.md` gets a "Where PR 8 differs" note that:
    - corrects the stale lines about the plugin privacy fix (457, 458 and 534);
    - records suggest-only for Python, plugins and YouTube (sections 5 and 10);
    - records the sticky tool path for folder and plugin chats.

    Also the handoff's PR 8 section (`docs/handoffs/2026-12-19-orbit-only.md`) and the PR description (`docs/reviews/feature-146-orbit-only-8-pr.md`, or one per part). No edits to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md`; suggest them under "Next action".
    - **8c update:** 8a already wrote the plan corrections. 8c adds:
      - a dated "Study modes, memory and retry" note in `docs/ORBIT_MODE.md`, which also updates "Semantic retrieval is not added to Orbit" to say tool turns only;
      - a line in the plan's "Where PR 8 differs" note for D1, D2, D4 and D5;
      - the handoff's PR 8c section;
      - `docs/reviews/feature-146-orbit-only-8c-pr.md`.
50. **Scope.** Every changed file is the change, its tests, or the review, tester, handoff or PR description files. Not allowed: no harnesses, demo pages, screenshot scripts, screenshots, logs, temp configs, new dependencies, or refactors of code PR 8 doesn't need. `git diff --stat main...HEAD` is reviewed file by file.
51. **Cost per question is stated in the PR description**, from plan section 7. These are estimates, with no live call; a plain question is about $0.0107.
    - **8c update:** 8c's rows only:

      | Question | Estimate | Against plain |
      |---|---|---|
      | Study mode (Explain, Hints only, Quiz me) | about the same | 1× |
      | Older-message lookup (tool turn, memory and flag on) | + about $0.0001, one of the 8 calls | — |
      | Try again, regenerate, edit, continue | the same as the first try, as a new question with its own $0.15; calls already made stay charged | 1× of that path |
      | "Memory updated", quiz progress, Practise | no model cost (Practise is a normal question) | — |

### I. New for 8c

58. **A retried waiting reply can't be continued.** After a retry or edit replaces a tool reply that was `waiting`, a `run` for the old reply is refused by `checkReply` (not newest) before any lease or charge. That holds even if it was sent before the retry and stalls at the lease. Proof: route test modelled on 8a's replay test (copy B stalls at the lease, the retry finishes, then B is refused: no extra reservation, provider call or write).
59. **A round can't carry retry, edit or a mode.** `toolRound` refuses `retry`, `edit` and `mode` like the other fields it refuses (`route.ts:804-806`), before any read. Proof: route tests.
60. **Long chats are safe.** In a chat with more than 1,000 messages (or `ORBIT.contextRows` and the fake's row cap, as 8a's `usedFolder` test did):
    - retry, edit and continue find the newest question and reply;
    - only the reply after it is deleted;
    - every earlier reply is still there.

    Proof: route test with 1,000+ older rows on both paths (counts before and after; the newest question is the one answered).
61. **An edit never reuses the old question's search as its own.** An edited question with "Search the web" on runs a new search for the new text. It is reserved inside the new $0.15, and its results replace the old ones only after the answer is reserved, or are otherwise kept consistent with the text saved. With search off, the old results aren't sent as if they were about the new text. A plain retry reuses the saved search with no second Tavily charge and the same `[W#]` numbers. Proof: route tests (edit with search on → one search for the new text; edit refused after the search → question text and saved results still agree; retry → no Tavily reservation).
62. **Retry targets are explicit.** The request names the reply (or the unanswered question) it replaces. A missing, malformed, stale or other student's target is refused before any lease or charge. Two retries at once get `orbit_busy` (409) from the lease. Proof: route tests.
63. **The new reply is the only answer after the question.** After a successful retry or edit, the saved chat has the question and exactly one reply after it, on reload too. That includes the plain path's placeholder, whose content after the retry is the new reply's. After a refused one, it has exactly what it had before. Proof: route tests reading the messages table after each case, and a tester reload check.
64. **Mode and memory together.** Quiz progress results and memories from a retried reply are saved once. A refused retry saves none. Retry is not offered in quiz chats (D5) unless the session proves progress isn't counted twice. Proof: route test (`quiz_state` unchanged after a refused retry; a retry in a quiz chat is refused, or counted once if allowed).
65. **The thinking level on a retry** is the one the student has chosen now. It is checked like a new send, and on a tool retry it must be supported by the same AI. An unsupported level is refused, never dropped silently. Proof: route test.
66. **Old records still read.** Every saved Orbit reply from PR 6, 7a, 7b, 8a, 9a and 9b (search, files, pages read, course-only, image, voice, waiting, failed and partial tool replies, adaptive and voting details) opens and shows the right controls after 8c:
    - Try again where offered;
    - Continue only where allowed;
    - no Retry on an image reply or in a quiz chat.

    Proof: component test over saved fixtures of each kind (existing fixtures unedited) and the 8a `ReplyEndNote` tests unedited.
67. **Student-tester report** shows study modes, quiz progress, Try again, regenerate, edit and Continue working at 375×812 and 1280×800, including errors:
    - allowance;
    - offline mid-retry;
    - signed out;
    - a stale tab;
    - refused Quiz me.

    It also confirms "Memory updated" and the lookup are not verifiable in demo, beyond a seeded or mocked stream.
68. **Second-model review** of the paid-call and delete paths (items 28, 36, 58, 60–63) has passed before merge (`docs/DECISIONS.md`, October 19).

## Safeguards that apply (AGENTS.md)

| Safeguard | What it means here | Items |
|---|---|---|
| Secrets server-side | The OpenAI embedding key and provider keys stay on the server; nothing new reaches the browser | 28, 30 |
| No student content in logs | No question text (old or edited), memory, quiz concept or lookup excerpt in logs or analytics | 30 |
| Ownership and RLS | Retry, edit, continue, mode and the new `GET` fields check the student first; every delete and update is filtered by chat and student | 31, 43, 62 |
| Reserve → call → reconcile | The lookup is pre-checked, reserved with the reply ID, settled, and counted in the $0.15 and 8 calls. Retry, edit and continue are new reserved turns, and the old reply is deleted only after the new answer is reserved, on both paths | 28, 36, 51, 58, 61 |
| No silent model substitution | A tool retry stays on its AI or is refused; Continue stays on its AI; a plain retry is a new vote, named in the chip | 36, 65, D3 |
| Truthful history, citations and incomplete states | Nothing deleted before the new answer is reserved; long chats safe; one answer per question; an edit doesn't cite the old search; partial and waiting replies never shown complete | 36, 58, 60, 61, 63, 66 |
| Consent and memory | Memory only when on and only from non-folder chats; "Memory updated" shows exactly what was saved; the lookup only with memory and the server flag on, and never in folder chats | 26, 27, 28, D4 |
| More than one AI company disclosed | No new reader; Quiz me can't move private chats to voting; no lookup to OpenAI in folder chats | 24, 25, D2, D4 |
| Payments disabled | No billing change | Out of scope |
| Config in `config/` | No new price, limit or model ID; study mode prompts stay in `lib/chat/context.ts` (`MODE_PROMPTS`) as today; any new list in `config/orbit.ts` is additive | 34, 51 |
| Design tokens | `app/globals.css` and `components/brand.tsx` only; 16px minimum; 4.5:1 contrast; 44px targets | 27, 35, 38, 42 |
| Eligibility | Unchanged; every request uses `requireAppUser` | 43 |

## Human review needed

- **HUMAN REVIEW REQUIRED:** paid-call and cost-accounting changes: the older-message lookup inside the tool turn, and retry, edit and continue as new paid turns on both Orbit paths. Expected files:
  - `app/api/orbit/route.ts`;
  - `lib/chat/turn.ts` (Orbit-policy branches);
  - `lib/orbit/tool-budget.ts`;
  - `lib/chat/retrieval.ts`, if touched;
  - `lib/orbit/call.ts` or `lib/orbit/direct.ts`, if a hook after the lead's reservation is added there;
  - `lib/orbit/tool-route.ts` and `lib/orbit/details.ts`, if touched;
  - `config/orbit.ts`, if touched.

  These count as "anything that makes paid live provider calls" under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** deleting and rewriting saved messages (retry and edit), and the memory rule on the new paths. Same files as above.
- **HUMAN REVIEW REQUIRED** if the diff touches `lib/billing`, `config/economics.ts`, `config/context.ts`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup` or `supabase/migrations`. None is expected; any of them means stop and ask.
- **Live paid tests:** not allowed on #146. Noah's production checklist (plan section 13 rows for study modes, memory and retry) uses real allowance after merge.
- **Second-model review** before merge (item 68).
- Every part of 8c is needs-human. 8c ends with the `needs-human` label and Slack approval, never auto-merge.

## Coordination with 8b (built at the same time in `/home/user/Orbit-AI-8b`)

Files both PRs will likely touch, and how 8c keeps apart:

| File | 8b's likely change | 8c's change, kept small |
|---|---|---|
| `components/orbit-chat.tsx` | plugin and @mention state, plugin round steps, Plugins page opener, Wolfram removal | Calls into new modules only: a few state lines for the mode, the retry/edit handlers, and rendering `<MemoryUpdated>`, `<QuizProgress>` and the reply controls. The retry/edit request building and target choice live in a new module (for example `lib/orbit/retry.ts`, pure and unit-tested), not inline in `send`. |
| `components/orbit-tools.tsx` | Plugins item | One Study mode item, in its own small component (for example `components/orbit-study-mode.tsx`), placed after Folder. The merge keeps one order. |
| `app/api/orbit/route.ts` | plugin and app chats in the `toolTurn` gate, `toolRound` for plugin calls, Wolfram removal | The retry/edit target check and mode validation live in a new server module (for example `lib/orbit/study.ts` and `lib/orbit/retry.ts`). `route.ts` gets call sites: in `POST` before `toolTurn`, the plain path's question and placeholder lines, `GET`'s two fields, and `toolRound`'s refused-field list. No change to the `toolTurn` gate order except Quiz me's refusal. |
| `lib/chat/turn.ts` | plugins and skills for Orbit (`pluginIds`, `skillText` behind `orbit`) | Only the retrieval call site (`turn.ts:581`), the retry/edit target query and delete check (`:224-229`, `:695`), and `retry`/`edit` passed from the route. Every change is behind `orbit`. |
| `app/chat/chat-app.tsx` | possibly a Plugins opener prop on `<OrbitChat>` | Only `onMemory` on the same element (`:1615`). An easy merge. |
| `app/api/orbit/*-route.test.ts`, `components/orbit-*.test.tsx` | added cases | New test files for 8c (for example `app/api/orbit/retry-route.test.ts`, `app/api/orbit/study-memory-route.test.ts`, `components/orbit-study-retry.test.tsx`), so neither PR edits the other's cases. |
| `docs/handoffs/2026-12-19-orbit-only.md`, `docs/ORBIT_MODE.md`, `docs/ORBIT_TOOLS_PLAN.md` | own sections | Own dated sections; keep both on merge. |

Whichever merges second merges `main` in, keeps both sides, re-runs the full checks, and the reviewer re-checks items 25, 26, 38 and 44 after the merge. 8b extends the sticky and memory rules to plugin and app chats, so after both merge, D2 (Quiz me refused) and D4 (no lookup) must also cover plugin and app chats. The second PR to merge adds that case and a test.

## Owner questions (for the feature session to relay; none blocks building)

1. **Quiz me on files.** "Quiz me on this PDF" is a common student ask. With D2, Quiz me is refused in a chat that has files, a folder or course-only answers, because quiz chats use the four-AI path. Is that acceptable for 8c, with quizzing on files as a one-AI tool turn in a follow-up? Or should 8c build it now (larger: the quiz rules on the tool path)?
2. **Older-message lookup on plain questions.** D4 adds it to tool turns only. Most Orbit questions take the plain path, which has no per-question ledger total like the tool turn's $0.15. Is tool-turns-only acceptable for now?
3. **Lookup in folder chats.** D4 turns it off there, because it sends older messages (which can include folder content) to OpenAI while the chat's AI may be Grok or Claude. Agree? The alternative is to allow it and name OpenAI in the "More than one AI has read…" line.
4. **Production check, not a decision:** is `SMART_MEMORY_ENABLED` set to `on` in production? If not, the lookup ships switched off and the summary carries long chats, as today.

## Rounds

| Round | Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|---|
| 0 | 2026-12-22 | (this commit) | Checklist written; no code yet | — | None (documentation only); line references checked against `6ad0dc6` |
| 1 | 2026-12-22 | `62838f4` (build `71620cd`, tester `62838f4`) | CHANGES_REQUESTED, HUMAN REVIEW REQUIRED | 9 to fix (1–9 below), 6 suggestions | lint pass; typecheck pass; test 2 failed / 2,844 passed (231 files, the 2 tester tests); build pass |
| 2 | 2026-12-22 | `91f0245` (fix round 1; tester report still round 1) | CHANGES_REQUESTED (tester re-check only), HUMAN REVIEW REQUIRED | 1 open: tester round 2 (item 67); round 1 problems 1–9 met in code; 4 suggestions | lint pass; typecheck pass; test pass (231 files, 2,867 tests); build pass; 4 mutation checks, each new test fails without its fix |

### Round 1 — December 22, 2026, `62838f4`

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED as well (see the end of this round).

Reviewed `git diff origin/main...HEAD` (24 files, +2,317 / −85), the updater's handoff and PR description, and the tester's round 1 report (`docs/reviews/feature-146-orbit-only-8c-tester.md`, 7 bugs).

**Checks I ran** in `/home/user/Orbit-AI-8c` through the safe env wrapper (`LIVE_MODELS=off`, provider keys unset, no paid call):
- `npm run lint`: pass, exit 0.
- `npm run typecheck`: pass, exit 0.
- `npm test`: **fail**, exit 1. 231 files, 2,846 tests. 2 failed, 2,844 passed. Both failures are the tester's tests in `components/orbit-study-tester.test.tsx` ("bug 1", "bug 2"), which fail on purpose.
- `npm run build`: pass, exit 0.

**Scope.** Every file is the change, a test for it, or a review, tester, handoff or PR description file:
- `config/orbit.ts` adds only `historyRows`;
- `app/chat/chat-app.tsx` changes only the `onMemory` prop line;
- there is no migration, no new dependency, no new `console.*` or `eslint-disable`, and no raw colour;
- `lib/auth`, `lib/billing`, `proxy.ts`, `config/economics.ts`, `config/context.ts` and `lib/chat/retrieval.ts` are untouched;
- `git diff --diff-filter=M origin/main...HEAD -- '*.test.ts' '*.test.tsx'` is empty, so no existing test was edited.

**The engine's history read (`lib/chat/turn.ts:264-266`).**
- **Decision:** the four chats are unchanged.
  - Both new reads (history and saved search) are behind `orbit ?`. The four chats' branch is the same query as on `main` (`.order("seq")`, no limit).
  - The four chats' retry and delete (`:235-241`, `:743`) keep `main`'s behaviour.
- **In scope, and deliberate, for Orbit tool turns.** Item 60 needs it. Without it, a tool turn in a chat over 1,000 rows reads the oldest 1,000 and never sees the newest question.
- **It is a context-transfer change.** It needs human review either way, and it has a defect (problem 1).

#### Problems to fix (most serious first)

1. `lib/chat/turn.ts:265` with `:578-601` and `:626-631`. **Major: context integrity.**
   - **What is wrong:** once the read is capped at the newest `ORBIT_TOOLS.historyRows` rows, `updateSummary` folds in only the dropped rows inside that window. If the chat's `summary_upto` is older than the window's first row, the rows between are never summarized, but the checkpoint still moves past them.
     - After that, `summaryIncomplete` reads false, and `summarized: true` tells the student and the AI that older messages are summarized. The rows in the gap are dropped without anyone being told.
     - This is likely for a long chat that was mostly plain questions, because the plain path doesn't summarize when its window is full (`canSummarize`, `route.ts:260`).
     - `docs/ORBIT_MODE.md` says the summarizer "does not pretend a legacy backlog beyond that window is complete".
   - **Done looks like:**
     - When the Orbit read comes back full and the window doesn't reach `summary_upto + 1`, the tool turn doesn't move the summary past the gap (mirror the plain path's `canSummarize`), and it discloses it: `summaryIncomplete` true, and no "summarized" claim for the gap.
     - A route test with a row cap and an old `summary_upto` proves it: the checkpoint doesn't move, the turn is disclosed as incomplete, and the newest question is still answered.
2. `components/orbit-chat.tsx:1594-1595`. **Major: tester bug 1.**
   - **What is wrong:** `<EditQuestion>` sits inside the Copy row, which is `opacity-0 … group-hover:opacity-100`. On a computer, the open edit box (with the student's words, Cancel and Save and send) turns invisible when the pointer leaves, but still takes clicks and Tab.
   - **Done looks like:** the open edit box renders outside the hover-only row, or forces `opacity-100` while editing. `components/orbit-study-tester.test.tsx` "bug 1" passes unedited.
3. `components/orbit-study-mode.tsx:63-71`. **Blocking: tester bug 2, accessibility.**
   - **What is wrong:**
     - The reason Quiz me is unavailable sits inside the disabled button. Through `disabled:opacity-50` it measures 2.42:1 in light and 3.15:1 in dark, below the 4.5:1 rule.
     - The disabled item is also skipped by the arrow keys, so a keyboard or screen-reader user never reaches the reason.
   - **Done looks like:**
     - The reason is readable text outside the disabled control, at 4.5:1 or better in both themes.
     - Quiz me is either reachable and announces itself as unavailable (`aria-disabled` with the reason as its description), or the reason is in the group's description.
     - "bug 2" passes unedited.
4. `lib/orbit/call.ts:147-150`. **Blocking: reserve, then delete, then refused with nothing sent.**
   - **What is wrong:** in `adaptiveCall`, `onReserved` (which deletes the old reply and rewrites an edited question) runs **before** the second `gate()`. If that gate refuses, the old reply is already gone. A gate refusal can be the provider being paused or disabled, the key missing, or the student pressing Stop or the call timing out before dispatch. The reservation is released and nothing is sent, so the student gets an empty partial reply in place of a good answer. The legacy `orbitCall` has no check between the swap and the stream, so it doesn't have this problem.
   - **Done looks like:**
     - `onReserved` runs after the second `gate()`, immediately before `permit.dispatch()`.
     - A live-mode adaptive route test with mocked providers proves it: a gate refusal after the reservation keeps the old reply and question byte-for-byte, with the reservation released.
5. Proofs the checklist requires for the risky paths are missing. **Blocking, because items 25, 26, 28, 30 and 36 name these route tests.** Add them to `app/api/orbit/retry-route.test.ts` and `app/api/orbit/study-memory-route.test.ts` (mocked providers):
   - **Adaptive, live (item 36).** The only adaptive test is demo mode with no reservation, so the new `onReserved` hook in `adaptiveCall` is untested. Add these cases:
     - the swap happens after the adaptive answer's reservation;
     - a lead `budget` refusal keeps the old reply and question byte-for-byte;
     - a delete failure releases the adaptive reservation.
   - **Folder chat (items 25 and 26):**
     - retry and edit stay on the tool path with the same AI and no voter call;
     - a retry with memory on and a `[[remember:]]` line saves nothing and sends no `remembered`.
   - **Lookup (item 28):**
     - a turn near $0.15 skips the lookup and still completes with one answer reservation (today only the 8-call skip is tested);
     - a two-round Python turn makes one embedding in the whole turn;
     - a later turn in a chat that has used the folder, sent **without** `folder`, makes no embedding (`orbit.folderChat`; today's test sends the folder on the message).
   - **Logs (item 30):** a route test that spies on `console.error` during a failed retry and a failed lookup, and finds no question, edit, memory or excerpt text.
6. `components/orbit-study-mode.tsx:84-95`. **Minor: tester bug 3, phone layout.**
   - **What is wrong:** at 375px the "To review" span (`min-w-0 flex-1`, no basis) shrinks to a column about 70px wide, and the panel is about 400px tall.
   - **Done looks like:** the score, the list and the button wrap onto full-width lines on a phone (for example `basis-full` below `sm`), and the tester re-checks at 375×812 in both themes.
7. `components/orbit-chat.tsx:1462` with `components/orbit-tools.tsx`. **Minor: tester bug 5. Item 34 "shows as on until changed" is not met.**
   - **What is wrong:** once the menu is closed, nothing shows which study mode is on. Choosing Quiz me also hides Regenerate and Edit with no visible reason.
   - **Done looks like:** a mode chip or label beside Tools for any mode other than Chat, like Search, Python and the folder chips, with a way to turn it off. The tester re-checks both sizes.
8. `components/orbit-chat.tsx:1118`. **Minor: tester bug 4.**
   - **What is wrong:** a retry swaps the old reply for the streaming placeholder at click time. On a slow vote the student sees no answer for seconds, although the server keeps the old reply until `replaced`.
   - **Done looks like:** the old reply stays on screen (it may be marked "Trying again…") until `replaced`, or the tool path's `meta`, arrives. Only then is it replaced by the placeholder, and the placeholder and the old reply never both read as the answer.
9. `npm test` is red. **Blocking.** Problems 2 and 3 make the two tester tests pass. Then `npm test` must pass with `components/orbit-study-tester.test.tsx` unedited.

#### Suggestions (not blocking; the second-model review should look at 1 and 2)

1. `lib/orbit/retry-target.ts:76-77`. If the delete fails and putting an edited question back also fails, the saved question keeps the new words above the old reply, and the error isn't checked. Check that write and log a code-only line, or refuse with a code that tells the screen to reload.
2. `app/api/orbit/route.ts:107` (`checkStudyMode`). Quiz me's file and folder refusal is checked before the lease. A folder turn from another tab that finishes in between would let a Quiz me turn send folder content to four AIs. This is the same pattern as 8a's sticky gate in `toolTurn`. Consider re-checking `usedFolder` under the lease for `mode: "quiz"`.
3. `lib/orbit/retry-target.ts:719-722`. A `questionId` retry of a turn that saved no reply can't know that Python or the folder was chosen, so it is sent without them and may go to voting. Say so on the screen, or send the student's current Python and folder choice.
4. `lib/chat/turn.ts:614`. The lookup's pre-check prices the answer at `contextTarget + heldToolTokens()`, not at the final `inputTokens`, so a large file turn could still be refused at the answer after paying for the lookup. This matches 8a's summary pre-check, so it is acceptable for now.
5. Tester bug 7 (Search offered in quiz chats, then dropped without a word, `components/orbit-chat.tsx:1139`). It isn't new in 8c, but 8c now drops `web` on the screen. Not offering Search when `quizHere` is a one-line fix, or it can be a follow-up.
6. Tester bug 6 (no Open Usage link on a refused plain retry or send). It isn't new in 8c. Follow-up task.

#### Checklist status at `62838f4`

- **Met, with evidence:**
  - 24 (no privacy line changed);
  - 27 on the plain path (`study-memory-route.test.ts:221-231`) and the component test;
  - 31 and 43: ownership is a 404 before any write. `prepareRetry` and `checkStudyMode` read the owned chat first, every read and write in `retry-target.ts` is filtered by chat and student, and `GET` filters by `user_id`. Proven by `retry-route.test.ts:252` and `study-memory-route.test.ts:136`, `:207`, and by the tester's checks as a second student and signed out;
  - 34 except "shows as on";
  - 35 except the phone layout;
  - 38;
  - 41;
  - 44 (four chats unchanged, existing tests unedited);
  - 45 (`plainModePrompt("chat")` is empty and the adaptive constraints are filtered);
  - 48, 49, 50, 51;
  - 58 (`retry-route.test.ts:315`);
  - 59;
  - 60 on both paths (with a row cap);
  - 61, 62, 63, 64 and 65 (route tests named in the file).
- **Quiz progress counted twice:** it isn't. Retry is refused in quiz chats on the server (`prepareRetry`, 409 `orbit_retry_quiz`) and not offered on the screen. The panel shows only the server's `quiz_state` (`done.quiz` or `GET`), and the plain path applies results once, from the `quiz_state` read under the lease.
- **Memory rule:** the plain path's memory save is still unreachable from folder chats, because Quiz me is refused there and retries stay on the tool path through `retryTool` or the sticky gate. There is no route test for the folder case yet (problem 5).
- **Reserve before delete:**
  - **Tool path:** met. The swap runs after the answer reservation (`turn.ts:727-736`), the delete error is checked, the reservation is released on failure, and only `target.replyIds` are deleted.
  - **Legacy voting:** met. `onReserved` releases the reservation if it throws (`call.ts:59-62`).
  - **Adaptive:** not met (problem 4).
  - **Two retries at once:** the lease, plus `retryStale` under the lease. A retry against a waiting reply's round is covered by item 58.
  - **Lease:** I found no leak. Every early return after the claim releases it.
- **The lookup's paid call:**
  - reserve, call, reconcile and `parentRequestId = replyId` come from `retrieveRelevant`/`embed`, which is one embedding request;
  - the bound (`lookupBoundMicros`) matches `embed()`'s own estimate for 1 + `indexBatch` inputs of `sourceChars`;
  - it runs in round 1 only;
  - it is skipped, not refused, when it doesn't fit, and an unreadable ledger gives 503;
  - tests are missing (problem 5).
- **Not met:** 26 and 28 proofs, 30 proof and 36 proofs (problem 5); 34 "shows as on" (problem 7); 42 (problem 3); 47 (`npm test` red); 67 (open tester bugs).
- **Not verifiable here:**
  - "Memory updated" and the lookup with live models (demo saves none; live tests are not allowed on #146);
  - staging;
  - 68, the second-model review, which is separate.

**HUMAN REVIEW REQUIRED.** These files make or gate paid model calls, delete or rewrite saved messages, or change context transfer:
- `app/api/orbit/route.ts`
- `lib/chat/turn.ts`
- `lib/orbit/call.ts`
- `lib/orbit/direct.ts`
- `lib/orbit/retry-target.ts`
- `lib/orbit/tool-budget.ts`
- `config/orbit.ts`

A PASS in a later round won't replace Noah's or Jake's review, or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 2 — December 22, 2026, `91f0245`

**Verdict: CHANGES_REQUESTED.** The only open item is the student-tester's round 2 re-check (item 67). I found no code defect. HUMAN REVIEW REQUIRED still applies (see the end of this round).

Reviewed `git diff 2dfc738..91f0245` (12 files, +426 / −47) against round 1's problems 1–9 and suggestions 1, 2, 3, 5 and 6.

**Checks I ran** in `/home/user/Orbit-AI-8c` through the safe env wrapper (`LIVE_MODELS=off`, provider keys unset, no paid call). The tester's dev server on port 3049 was left running.
- `npm run lint`: pass, exit 0.
- `npm run typecheck`: pass, exit 0.
- `npm test`: pass, exit 0. 231 files, 2,867 tests. `components/orbit-study-tester.test.tsx` is unedited since `62838f4` (`git diff 2dfc738..91f0245` on it is empty), and its "bug 1" and "bug 2" tests now pass.
- `npm run build`: pass, exit 0.
- **Mutation checks** in a scratch copy of `91f0245` (`git archive`, outside the repo, so the tester's server was not affected). Each fix was undone on its own, and the two route test files were run:
  - history gap forced off (`turn.ts:277`): "rows older than the capped read … the turn says so" fails;
  - `onReserved` moved back before the second `gate()` (`call.ts:147-151`): "a dispatch gate that refuses after the reservation keeps the old reply" fails;
  - Quiz me check under the lease disabled (`route.ts:164`): "a folder turn that finished after the first check is caught under the lease" fails;
  - put-back check removed (`retry-target.ts:81`): "a failed retry or edit logs no question, edit or answer text" fails.
  - With all four fixes in place, both files pass (59 tests).

**Scope.** All 12 files are the change, its tests, the handoff or the PR description. There is no new dependency, migration, `eslint-disable`, `console.*` beyond the one code-only log line (`retry-target.ts:81`), or raw colour. `lib/auth`, `lib/billing`, `proxy.ts` and `config/economics.ts` are untouched.

#### Round 1 problems

1. **History gap (`lib/chat/turn.ts:267-278`, `:588-593`, `:643-644`, `:813`): met.**
   - **Bounded:** `select("id") … .limit(1)` on `(conversation_id, seq)`, which is indexed (`messages_conversation_idx`, `0001_core.sql:47`). It's one extra round trip per Orbit tool turn and never reads content.
   - **Scoped to the owner:** it filters by the chat that `chatTurn` already loaded for this student, with the same user-scoped client and RLS as the history read above it. It doesn't add its own `user_id` filter, and neither does the history read (suggestion 2).
   - **A failed read counts as a gap:** `Boolean(olderError) || …`. This is code-read only; no test fails the read (suggestion 1).
   - **Disclosed truthfully:**
     - `summaryIncomplete` is true, `dropped` is true, `summarized` is false, and `summary_skipped` is saved in `orbit_details` ("Older messages weren't summarized for this answer, so it may not remember them.").
     - The AI is told not to claim to remember the left-out messages.
     - The old summary is sent as it was, and it is still true for the rows it covers.
   - **Never drops rows without saying so:** `updateSummary` isn't called and `summary_upto` doesn't move, so no row is skipped silently. The newest question is still answered.
   - The test proves the checkpoint stays at 10, no summary call is made, and the notice is saved. It fails without the fix.
   - The four chats are unchanged: everything is behind `orbit`.
2. **Edit box hidden on hover (`components/orbit-chat.tsx:1609-1611`, `orbit-study-mode.tsx:146`): met in code.** Only Copy and the closed Edit button use `HOVER_REVEAL`. The open box carries no opacity class. Tester "bug 1" passes unedited. The tester still needs to re-check it on a desktop.
3. **Quiz me reason (`orbit-study-mode.tsx:68-78`): met in code.**
   - Quiz me now uses `aria-disabled` (not `disabled`), so the arrow keys reach it, and the click does nothing.
   - The reason is the button's `aria-describedby`.
   - No opacity is applied, so the text keeps `text-ink-muted`.
   - Tester "bug 2" passes unedited. The tester still needs to re-check contrast in both themes.
4. **Adaptive swap position (`lib/orbit/call.ts:147-151`): met.**
   - The order is now reserve → `gate()` → `onReserved` → `permit.dispatch()`, with nothing that can refuse between the swap and the dispatch.
   - A throw from `onReserved` still lands in the "reserved, not dispatched" release path.
   - The new test refuses the answer's second gate. It shows the old reply and question are kept byte-for-byte, there is no `replaced`, and the reservation is `released`. It fails with the old order.
5. **Missing proofs: met.** `retry-route.test.ts` and `study-memory-route.test.ts` add:
   - **Adaptive, live (item 36):**
     - the swap happens after the reservation, with 2 adaptive reservations seen at answer time;
     - a `budget` refusal keeps everything as it was;
     - a gate refusal keeps everything and releases the reservation;
     - a delete failure releases the reservation, and the answer is never sent.
   - **Folder chats (items 25 and 26):**
     - Regenerate and Edit keep the same AI, with no voter;
     - a retry with memory on and a `[[remember:]]` line saves nothing and sends no `remembered`.
   - **Lookup (item 28):**
     - near-limit skip, with one `chat` reservation and no embedding;
     - a two-round Python turn makes one embedding, with `parentRequestId` set to the reply;
     - a later folder-chat turn without `folder` makes no embedding and no OpenAI request.
   - **Logs (item 30):** a failed retry, edit, put-back and lookup log none of the synthetic question, edit, memory or excerpt words.
6. **Quiz panel on a phone (`orbit-study-mode.tsx:95`): met in code.** The class is `basis-full sm:basis-auto sm:flex-1`. The tester still needs to re-check it at 375×812 in both themes.
7. **Study mode shows as on (`orbit-chat.tsx:1456`): met in code.**
   - A "Study mode: …" chip appears for any mode but Chat. Its × switches back to Chat mode.
   - Choosing Quiz me in a chat with messages adds the reason Regenerate and Edit go away (`:1386`).
   - The tester still needs to re-check this at both sizes.
8. **Old reply kept during a retry (`orbit-chat.tsx:1121-1127`, `:1154`, `:1158`, `:1627`): met in code.**
   - The old reply is marked `retryPending` ("Trying again…") and swapped for the placeholder only on `replaced`, or on the tool path's `meta`.
   - Earlier stream fields are held and then applied.
   - A refusal before acceptance restores `before` (`:1183`, `:1249`).
   - A `questionId` retry, which has no saved reply, swaps at once as before.
   - The component test only matches source text, so the tester has to check it in the browser.
9. **`npm test`: met.** It is green with the tester's test file unedited.

#### Round 1 suggestions

- **1, put-back check (`retry-target.ts:76-82`): met.** The update now ends in `.select("id").maybeSingle()`. An error or a missing row logs only `[orbit] retry edit not restored` with the chat ID, question ID and code. The turn is still refused with `save_failed`.
- **2, Quiz me under the lease (`app/api/orbit/route.ts:162-164`): met.** `checkStudyMode` runs again after the claim and releases the lease when it refuses. The test adds a folder reply during the claim and gets 409 `orbit_quiz_private`, with no provider call, the mode unchanged, and one release.
- **3, no-tools note (`orbit-chat.tsx:1153`, `lib/orbit/retry.ts:93`): met.** A `questionId` retry sends neither `code` nor `folder` (`:1106-1109`, since `retryTools` is empty), so the note is true. It shows only when Python or the folder is on in the composer.
- **5, Search in quiz chats (`orbit-chat.tsx:1380`, `:1450`, `:1473`): met.** No Search toggle, chip or suggestion appears while `quizHere`.
- **6, Usage link (`orbit-chat.tsx:1200`): met.** Every 402 `budget` refusal now shows Open Usage.

#### Problem to fix

1. `docs/reviews/feature-146-orbit-only-8c-tester.md` — **Blocking: item 67.**
   - **What is wrong:** the tester's latest report is round 1, with 7 open bugs. Problems 2, 3, 6, 7 and 8 change what students see, and the tests for them are static-markup or source-text checks, which don't prove it on a screen.
   - **Done looks like:** a tester round 2 at 375×812 and 1280×800, in light and dark, that confirms bugs 1–7 are fixed and finds no new bugs. It should cover:
     - the open edit box with the pointer moved away;
     - Quiz me unavailable, reached by the arrow keys, read aloud with its reason, at 4.5:1 or better;
     - the quiz panel on a phone;
     - the study mode chip and its ×;
     - "Trying again…" on a slow retry, and on a refused one;
     - Open Usage on a refused plain send.

     No code change is requested. If round 2 finds nothing, the next round can PASS.

#### Suggestions (not blocking)

1. `app/api/orbit/retry-route.test.ts` (long tool chats). Add a case where the gap read returns an error, to prove that a failed read is disclosed as a gap. Today this is proven by reading the code.
2. `lib/chat/turn.ts:274`. Add `.eq("user_id", user.id)` to the gap read (and to the history read) as a guard on top of RLS. It isn't needed for correctness, because the chat is already owned.
3. `lib/chat/turn.ts:273`. The gap read could be skipped when the history read came back shorter than `ORBIT_TOOLS.historyRows`. That saves one round trip on almost every tool turn. It is optional: the read is limit 1 and indexed.
4. `components/orbit-study-retry.test.tsx:270-303`. Several new tests match source text in `orbit-chat.tsx`. They break on harmless reformatting and don't prove behaviour. A rendered component test would be stronger when this file is next touched.

#### Checklist status at `91f0245`

- **Newly met:**
  - 25 and 26 (folder retry and memory route tests);
  - 28 (lookup proofs);
  - 30 (log spies);
  - 36 (adaptive live tests, and the swap after the last gate);
  - 47 (all four checks pass);
  - 60 (the capped read no longer moves the summary past unread rows, and discloses it).
- **Met in code, awaiting the tester:**
  - 34 "shows as on";
  - 35 phone layout;
  - 42 (Quiz me reason and keyboard).
- **Still met from round 1:** everything listed as met there. I re-checked 31 and 43 for the new code: the lease re-check and the gap read are both scoped to the owned chat.
- **Not met:** 67 (tester round 2).
- **Not verifiable here:**
  - live "Memory updated" and the live lookup (live tests are not allowed on #146);
  - staging;
  - 68, the second-model review.

**HUMAN REVIEW REQUIRED.** This round's diff again changes paid-call order, message deletes and rewrites, and context transfer:
- `app/api/orbit/route.ts`
- `lib/chat/turn.ts`
- `lib/orbit/call.ts`
- `lib/orbit/retry-target.ts`

Round 1's full list still applies: those four files plus `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts` and `config/orbit.ts`. A later PASS won't replace Noah's or Jake's review, or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 3 — December 22, 2026, `64967da`

**Verdict: CHANGES_REQUESTED.** The code is clean, and every check passes. The only open item is a tester round 3 that re-checks R2-1, R2-2 and R2-3 in the browser (item 67). No code change is requested. If tester round 3 finds no new bugs, the next round can PASS.

#### What changed (`git diff be513ce..64967da`)

Eight files, all allowed: `components/orbit-chat.tsx`, `lib/chat/turn.ts`, three test files (`app/api/orbit/retry-route.test.ts`, `components/orbit-study-retry.test.tsx`, `components/orbit-study-tester.test.tsx`), the handoff, the PR description, and the tester report (round 2, `18f37aa`). There are no harnesses, screenshots, logs or new dependencies.

#### Checks run (by the reviewer, LIVE_MODELS off, no paid calls)

- `npm run lint`: passed (exit 0, no warnings shown).
- `npm run typecheck`: passed (exit 0).
- `npm test`: passed. 231 files and 2,874 tests.
- `npm run build`: passed in a temporary detached worktree at `64967da` ("Compiled successfully", 43/43 static pages). The worktree was removed afterwards.

#### Tester round 2 bugs

- **R2-1, edited words while pending (`orbit-chat.tsx:1128`): met in code.**
  - The pending branch now sets `{...m,content}` on the question and marks the later replies `retryPending`.
  - `before` is captured at `:1118`, before any `setMessages`. Both refusal paths (`:1184`, the stream error before `replaced`; `:1250`, catch/Stop before accepted) still call `setMessages(before)`, so a refusal puts the original back exactly, original words included.
- **R2-2, no-tools note (`:1262`): met in code.**
  - The `finally` clears the note only when it still reads `RETRY_TEXT.noTools`, so a note set during the send by a Tools change stays.
  - Every path that sets the note (`:1154`) reaches this `finally`. The only early return (folder denied) comes before `:1154`.
- **R2-3, Open Usage on a stream budget error (`:1184-1186`): met in code.**
  - `setUsageLink(true)` is called on `budget` in all three stream-error branches. `setUsageLink(false)` at the start of a send (`:1117`) still resets it.
- **Proof that the tests bite:**
  - I put back `be513ce`'s `orbit-chat.tsx` in a scratch worktree. The two tester round 2 tests and the two new `orbit-study-retry` tests failed (4 failed). With `64967da` they pass.
  - These are source-text tests, so on-screen proof still needs tester round 3.

#### `lib/chat/turn.ts`

- **Owner filter (`:266`, `:278`): met.**
  - Only the Orbit branch adds `.eq("user_id", user.id)` to the history read. The four chats' read (`historyQuery.order("seq")`) and the Orbit-only gap read are unchanged for them.
  - This drops no history. `messages.user_id` is `not null`, and the "own messages" policy (`0001_core.sql:113-117`) requires `user_id = auth.uid()` on every write. Every insert (`app/api/orbit/route.ts:225, 373, 428`, `lib/orbit/image.ts:87`, `app/api/import/route.ts:41`) sets `user_id: user.id`. So every row in a chat the student owns already carries their ID.
  - No test fails if the filter is removed (the fake ignores it; scratch mutation, 569/569 still pass). That is acceptable for a guard on top of RLS and the earlier ownership check. See suggestion 1.
- **Skipping the gap read (`:277`): safe.**
  - The gap read asks for rows with `summary_upto < seq < oldestSeq`. `seq` is a whole number (`bigint generated always as identity`). So when `summary_upto >= oldestSeq - 1`, that range is empty, and the read would come back empty.
  - The skip gives exactly what the read would have given, without the round trip. With no summary (`summary_upto` null), the read still runs.
- **Not skipping on a short read: the reasoning is right.**
  - `ORBIT_TOOLS.historyRows` is 1,000 (`config/orbit.ts:97`), and the local PostgREST `max_rows` is also 1,000 (`supabase/config.toml:18`). The hosted project's cap can be set lower, and either value can change later.
  - Below the cap, a read with fewer rows than `historyRows` can still leave older rows unread. Treating it as the whole chat would move the summary past rows it never read. I withdraw round 2's suggestion 3.

#### New tests fail without their fixes (scratch mutations of `lib/chat/turn.ts`, each restored)

- **`retry-route.test.ts:585`, no gap read when the summary reaches the row before:** fails when the skip condition is removed (1 failed).
- **`:599`, short read under a cap:** fails when a short-read skip (`rawRows.length >= ORBIT_TOOLS.historyRows`) is added. `:568` fails with it too (3 failed in all).
- **`:568`, a failed gap read is a gap:** fails when `Boolean(olderError) ||` is removed (1 failed). This covers round 2's suggestion 1.

#### Problem to fix

1. `docs/reviews/feature-146-orbit-only-8c-tester.md` — **Blocking: item 67.**
   - **What is wrong:** round 2 left R2-1, R2-2 and R2-3 open. The fixes are proven only by source-text tests.
   - **Done looks like:** a tester round 3, on a slow (held) response at 375×812 and 1280×800, that confirms:
     - an Edit shows the new words while "Trying again…" is pending, and a refusal (402, 409, a stream error before `replaced`, Stop) still puts the old words and reply back exactly;
     - the no-tools note goes away after a finished retry and after a refused one;
     - a stream `error: budget` before `replaced` shows Open Usage on Regenerate and Edit;

     and that it finds no new bugs.

#### Suggestions (not blocking)

1. `app/api/orbit/retry-route.test.ts`: a case with a row whose `user_id` is another student's, in the same chat, would prove the new owner filter. Today the fake ignores it.
2. `lib/chat/turn.ts:266`: the history read's `error` is still dropped. A failed read sends no history and skips the gap read, so the answer doesn't disclose the gap. This predates 8c and the four chats do the same. Worth a separate task.

#### Checklist status at `64967da`

- Everything met in round 2 is still met.
- **Not met:** 67 (tester round 3).
- **Not verifiable here:**
  - live "Memory updated" and the live lookup (live tests are not allowed on #146);
  - staging;
  - 68, the second-model review.

**HUMAN REVIEW REQUIRED.** This round changes context transfer (the Orbit history read and the summary gap check) in `lib/chat/turn.ts`. The full list from rounds 1 and 2 still applies: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/call.ts`, `lib/orbit/retry-target.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts` and `config/orbit.ts`. A later PASS won't replace Noah's or Jake's review, or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 4 — December 22, 2026, `7a5e695`

**Verdict: CHANGES_REQUESTED.** Every check passes and the server-side history refusal is correct for a first send, a retry and an edit. Two real defects remain: the new error text is false on a later tool round, and a restored edit box keeps reopening after it was used or cancelled. Tester round 4 is also still pending.

#### What changed (`git diff ce25036..7a5e695`)

- Eleven files, all allowed:
  - code: `lib/chat/turn.ts`, `lib/orbit/retry.ts`, `components/orbit-chat.tsx`, `components/orbit-study-mode.tsx`;
  - tests: `app/api/orbit/retry-route.test.ts`, `components/orbit-away-refusal.test.tsx` (new), `components/orbit-study-retry.test.tsx`, `components/orbit-study-tester.test.tsx`;
  - the handoff, the PR description, and the tester report (round 3, `9682d85`).
- All four test files are new in this PR (none exists on `main`), so only this PR's own tests were edited. There are no harnesses, screenshots, logs or new dependencies.

#### Checks run (by the reviewer, LIVE_MODELS off, no paid calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0) in a clean detached worktree at `7a5e695`. In the 8c worktree it failed only on `.next/dev/types/routes.d.ts` and `.next/dev/types/validator.ts`. Those files are generated by the tester's running dev server and are not source. No `error TS` came from a source file.
- `npm test`: passed. 232 files and 2,884 tests (clean worktree).
- `npm run build`: passed in a temporary detached worktree at `7a5e695` ("Compiled successfully", 43/43 static pages). The worktree was removed afterwards.

#### The history read refusal (`lib/chat/turn.ts:266-270`)

- **Order: met.** The read and the 503 come before the search reservation (`:413`), the answer reservation (`:736`) and any provider call. The route test checks that the ledger, the provider arguments and the search calls are unchanged.
- **Lease: met.** The 503 is JSON, so `runChatTurn` (`:126`) calls `afterStream()`. The test counts one `claim_orbit_turn` and one `release_orbit_turn`.
- **Nothing deleted: met.** The retry and edit deletes and rewrites run only after the answer is reserved (`:752` on). The retry and edit tests compare a byte-for-byte snapshot, including the old question's words and `web_results`.
- **Four chats: unchanged.** The check is `orbit && historyError`, and their read is untouched.
- **Plain send: acceptable.**
  - The question row is saved at `:243-249` before the read, so it stays without a reply. `reserve_failed` (`:393`, `:502`, `:747`) does the same.
  - The screen removes the question and puts the words back in the box, as for `reserve_failed`.
  - The text (`components/orbit-chat.tsx:318`) is true for a first round: no answer was started and nothing was charged. See suggestion 3.
- **Later tool round: not met.** See problem 1.

#### The away-refusal mechanism

- **Right chat: met.**
  - `sentChat` and `sentView` are captured when the send starts (`:1108`). `away()` is true after `openChat` (`:960`), `newChat` (`:1003`), `openFolder` (`:1395`) or the reset at `:1001`, because each one moves `view.current`.
  - A refusal is kept only under `sentChat`. `takeAwayRefusal` gives it only to the chat that is `active` and loaded (`:979-986`). A new-chat send (`sentChat` null) and voice never count as away, so they work as before.
- **Other chat's screen: met.**
  - When away, the stream refusal returns before `setMessages(before)` (`:1204`).
  - The catch (`:1256-1257`) skips the draft, chips, message filter and alert.
  - Open Usage is set only when not away (`:1221`), and it is stored in `usage` for later.
- **Accounts: met.**
  - The map is a ref inside `OrbitChat`. `signOut` (`app/login/actions.ts:64-67`) redirects to `/login`, which unmounts the component and drops the map.
  - Keys are the student's own chat IDs, and another account can't open them (RLS, plus the 404s checked by the tester).
- **Shown once: met.** `takeAwayRefusal` deletes the entry. A second effect run (Strict Mode) finds nothing.
- **State update during render in `EditQuestion` (`orbit-study-mode.tsx:141-142`): safe.**
  - This is React's "adjust state when a prop changes" pattern. It runs only when `restore.key !== restored` and sets `restored` to that key in the same pass, so it settles after one extra render.
  - It updates only the component's own state.
- **Restore lifetime: not met.** See problem 2.

#### New tests fail without their fixes (scratch mutations in a separate worktree, each restored)

- Removing the `history_unavailable` return (`turn.ts:270`): the 3 new history-read tests fail.
- Removing `.eq("user_id", user.id)` from the Orbit read (`:266`): the new other-student test fails. This covers round 3's suggestion 1.
- Reverting `components/orbit-chat.tsx` to `ce25036`: 3 tests fail (the away-refusal wiring and the two updated Open Usage source tests).
- Reverting `components/orbit-study-mode.tsx`: "reopens the edit box with the typed words" fails.
- The client tests are source-text and static-render checks (the repository has no DOM test environment). They don't cover the restore's lifetime, which is why problem 2 isn't caught.

#### Problems to fix (most serious first)

1. `components/orbit-chat.tsx:318` and `:539` (with `lib/chat/turn.ts:216-270`) — **Blocking: false text on a later tool round.**
   - **What is wrong:**
     - The history read also runs on a Run Python or folder continuation round (`run`, `:216`). There, a failed read returns `history_unavailable` after round 1 was reserved, charged and streamed.
     - The client throws `orbitErrorText(d.error,"finish")` (`orbit-chat.tsx:1226`), and `orbitErrorText` returns `ERRORS.history_unavailable` for either phase (`:540`). The student is told "no answer was started and nothing was charged" under a partial, charged reply. That is an incomplete answer described untruthfully.
   - **Done looks like:**
     - In the finish phase (`accepted`), `history_unavailable` shows text that says the turn may be saved, completed calls may use allowance, and to reopen the chat. `reserve_failed`'s finish text at `:539` is the model.
     - A unit test covers `orbitErrorText("history_unavailable","finish")`.
     - A route test sends a `run` continuation with `failHistoryRead` and shows 503, no new reservation and the lease given back.
2. `components/orbit-chat.tsx:1636` and `components/orbit-study-mode.tsx:140-142` — **Blocking: a restored edit box reopens with stale words.**
   - **What is wrong:**
     - `restoredEdit` is cleared only by `openChat` (`:960`) and Save (`:1636`). Cancel and every other send leave it set.
     - `EditQuestion` is unmounted whenever `retryTarget` is null, which includes every send while `busy` (`:1417`). On remount, `useState(restore !== undefined)` opens the box again with `restore.text`.
     - So after the student cancels the restored box and presses Regenerate, or sends a new message, the box reopens with the old edit's words. It can open under the newer question, where Enter would send those old words as an edit of a question they were never typed for, which is charged.
   - **Done looks like:**
     - The restored words are used at most once: the restore is cleared on Cancel, and when any send, retry or Create image starts (or `EditQuestion` reports it has applied it).
     - A test proves the box stays closed after the restore was used or cancelled and the component mounts again. This can be a static render with the cleared prop plus a source check of the clearing, since there is no DOM environment.
3. `docs/reviews/feature-146-orbit-only-8c-tester.md` — **Blocking: item 67 (tester round 4).**
   - **What is wrong:** R3-1's fix is proven only by source-text tests.
   - **Done looks like:** a tester round on a held refusal (409, a stream `error: budget` before `replaced`, and a 402 on a plain follow-up), at 375×812 and 1280×800, that confirms all of the following with no new bugs:
     - the other chat shows nothing;
     - on return, the first chat shows the "While you were in another chat…" alert once, Open Usage for budget, and the edit box with the typed words (or the draft in the message box);
     - after Cancel, then Regenerate or a new message, the box does not reopen (problem 2).

#### Suggestions (not blocking)

1. `components/orbit-chat.tsx:1114`, `:1257`: a plain send with attached files, refused while away in an existing chat, keeps the draft but not the chips. Before this round they went to the wrong chat; now they are dropped without a note. Keeping `sentFiles` in the `AwayRefusal` (restored only for that chat) would close it.
2. `components/orbit-chat.tsx:1205-1206`, `:1277`: a turn that was accepted and then fails after the student switched chats still shows its "finish" alert on the other chat. This predates 8c, and R3-1 covered refusals only. Worth a follow-up.
3. `lib/chat/turn.ts:243-270`: a refused plain send (`history_unavailable`, like `reserve_failed`) leaves its saved question without a reply. Resending creates a second copy. This predates 8c and is consistent with `reserve_failed`. Worth a follow-up in the handoff.

#### Checklist status at `7a5e695`

- Everything met in round 3 is still met. Round 3's suggestions 1 and 2 are addressed, apart from problem 1 above.
- **Not met:** item 67 (tester round 4), plus problems 1 and 2 above.
- **Not verifiable here:**
  - live "Memory updated" and the live lookup (live tests are not allowed on #146);
  - staging;
  - item 68, the second-model review.

**HUMAN REVIEW REQUIRED.** This round again changes context transfer, the Orbit history read in `lib/chat/turn.ts`. The full list from rounds 1 to 3 still applies: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/call.ts`, `lib/orbit/retry-target.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts` and `config/orbit.ts`. A later PASS won't replace Noah's or Jake's review, or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 5 — December 22, 2026, `55e3674`

**Verdict: CHANGES_REQUESTED.** The code is clean. Round 4's problems 1 and 2 and the tester's R4-2 and R4-3 are fixed, and every check passes. The only open item is tester round 5 (item 67), which has to re-check this round's client changes in a browser.

#### What changed (`git diff 80849f0..55e3674`)

- Eleven files, all allowed:
  - code: `components/orbit-chat.tsx`, `components/orbit-study-mode.tsx`, `components/course-chat-tree.tsx`, `lib/orbit/retry.ts`;
  - tests: `components/orbit-edit-restore.test.tsx` (new), `components/orbit-study-retry.test.tsx`, `app/api/orbit/python-folder-route.test.ts`, and `components/orbit-away-refusal.test.tsx` (deleted);
  - the handoff, the PR description, and the tester report (round 4, `06f738c`, report only).
- Against `origin/main` (`6ad0dc6`; the local `main` ref is stale), the PR is 27 files. All of them are the change, its tests, or the review, tester, handoff and PR description files. There are no harnesses, screenshots, logs or new dependencies.

#### Checks run (by the reviewer, through `safe-env.sh`, LIVE_MODELS off, no paid calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0) in the 8c worktree.
- `npm test`: passed (exit 0). 232 files and 2,888 tests.
- `npm run build`: passed in a temporary detached worktree at `55e3674`, outside the repo ("Compiled successfully", 43/43 static pages). The worktree was removed afterwards. The tester's processes were not touched.
- Fail-without-fix:
  - With `orbit-chat.tsx`, `orbit-study-mode.tsx`, `course-chat-tree.tsx` and `retry.ts` put back to `80849f0`, 6 of the 8 tests in `orbit-edit-restore.test.tsx` fail. The 2 that still pass are static renders of `EditQuestion`, whose props existed before.
  - With `lib/chat/turn.ts` put back to `9682d85` (before the round 3 history refusal), the new route test fails (`expected 200 to be 503`).

#### Removing the away-refusal handling

- **Met.** `git diff ce25036 55e3674 -- lib/orbit/retry.ts` is empty. No `awayRefusal`, `takeAwayRefusal`, `AwayRefusal`, `RETRY_TEXT.away`, `keepAway`, `away()`, `sentView` or `refusedUsage` is left anywhere in the source.
- The return effect and `awayRefusals` / `awayKept` are gone. The stream-refusal branch (`orbit-chat.tsx:1193`), the `!res.ok` branch (`:1210`) and the catch (`:1245-1264`) are back to round 2's shape, plus `restoreEdit()`.
- **The `meta` branch is untouched.** `git diff ce25036..55e3674 -- components/orbit-chat.tsx` has no `meta` line. Tester R4-1, the late `meta` taking over, needed the removed away path and a forced switch. With rows disabled, it can't be reached.
- `orbit-study-retry.test.tsx:135`, `:139`: the two source checks are put back to the plain branches. This is this PR's own test file.

#### The lock-in test (`orbit-edit-restore.test.tsx`, "chat switching while a request is pending")

- **Met, within the repository's limits.** It pins all of the following in the source:
  - chat rows: `disabled={busy||loading}` plus `disabled:opacity-50` (`orbit-chat.tsx:1564-1565`);
  - New chat: `disabled={busy}` and dimmed;
  - Search chats: `disabled={busy||loading}`;
  - `CourseChatTree`: `disabled={busy||loading}`, and the tree's row button is `disabled={disabled}` and dimmed (`course-chat-tree.tsx:31`).
- These are source-text checks, because there is no DOM test environment. The behaviour itself was shown in the browser by tester round 4 ("Correction to round 3").

#### R4-2 and round 4 problem 2: the restored edit is used once

- **Met.** `restoreEdit` (`orbit-chat.tsx:1103`) sets `{text,key}` only for an Edit (`retrying.edit`). It is called only before acceptance:
  - on a stream error (`:1193`);
  - in the catch for 402, 409, 503, offline and Stop (`:1259`).
- It is cleared:
  - when a send, Regenerate, Try again, Edit or voice turn starts (`:1126`);
  - when Create image starts (`:1284`);
  - when a chat opens (`:961`);
  - on Save (`:1623`);
  - by the box itself, through `onRestoreUsed`, once it has taken the words (`orbit-study-mode.tsx:147`) and on Cancel (`:148`).
- `EditQuestion` is unmounted while `busy` (`retryTarget` is null, `:1404`). So the restore set during the refusal is applied on the first mount after `busy` clears: `useState(restore !== undefined)` opens the box, and the effect then clears the parent's copy. The open box keeps its own `editing` and `draft` state.
- So after Cancel, then Regenerate or a new message, the box mounts closed with the saved question's words. No stale restore can land under a newer question: every send start clears it before the newer question exists.
- The inline `onRestoreUsed` makes the effect run on every render, but it only calls `setRestoredEdit(null)` while a restore is set. That is harmless.

#### Round 4 problem 1: the finish-phase `history_unavailable` text

- **Met.** `orbitErrorText` (`orbit-chat.tsx:541`) gives a finish-phase text: "Your reply may be partly saved, and completed calls may use allowance. Reopen the chat before trying again." The `!res.ok` path passes `accepted?"finish":"start"` (`:1215`). The start text at `:318` ("nothing was charged") is kept for a first send.
- Unit test: `orbit-edit-restore.test.tsx` checks both phases.
- Route test (`python-folder-route.test.ts:776-806`):
  - This file is on `main` (added by PR 8a, `6ad0dc6`). `git diff origin/main...HEAD` on it is one appended `describe` at the end, with no removed lines, so no existing case was edited.
  - The test fails only the engine's Orbit history select, once, on a `run` round. It shows: 503 `history_unavailable`, no new reservation, no AI call, one lease claimed and released, and round 1's saved reply unchanged.

#### R4-3: dimmed disabled rows

- **Met.** `disabled:opacity-50` is added to the Orbit chat row (`orbit-chat.tsx:1565`) and to the course tree's chat row (`course-chat-tree.tsx:31`).
- The tree is shared with the four chats. The class applies only while the button is disabled, and it matches New chat's existing dimming. Their enabled look doesn't change.

#### Problems

1. `docs/reviews/feature-146-orbit-only-8c-tester.md`: **blocking, item 67 (tester round 5).**
   - **What is wrong:** this round's client changes, and the removal of the away path, are proven only by source-text and static-render tests.
   - **Done looks like:** a tester round at 375×812 and 1280×800 that confirms all of the following with no new bugs:
     - A held refused Edit (409, 402 with Open Usage, a stream `error: budget` before `replaced`, offline, Stop) in the open chat reopens the edit box, focused, with the typed words.
     - After Cancel, then Regenerate or a new message, the box stays closed under the newer question.
     - Chat rows (Orbit list and course tree) look dimmed and can't be used while a request is pending.
     - A held refusal still shows in the chat it was sent from, with no "While you were in another chat" text anywhere.

#### Suggestions (not blocking)

- Round 4's suggestions 2 and 3 still stand as follow-ups for the handoff. Suggestion 1 no longer applies, because the away path is gone.

#### Checklist status at `55e3674`

- Everything met in round 4 is still met. Round 4's problems 1 and 2 are met.
- **Not met:** item 67 (tester round 5).
- **Not verifiable here:**
  - live "Memory updated" and the live lookup (live tests are not allowed on #146);
  - staging;
  - item 68, the second-model review.

**HUMAN REVIEW REQUIRED.** This round touches no new risky file, but the PR still changes context transfer and the paid-call paths: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/call.ts`, `lib/orbit/retry-target.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts` and `config/orbit.ts`. A later PASS won't replace Noah's or Jake's review, or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 6 — December 22, 2026, `e086d24`

**Verdict: CHANGES_REQUESTED.** The code is clean. The second-model review's four findings and the tester's B5-1 and B5-2 are fixed, the new tests fail without their fixes, and every check passes. The only open item is a tester round that confirms B5-1 and B5-2 in a browser (item 67): both were found by tester round 5 and are so far checked only by source-text tests and the updater's own scratch script.

#### What changed (`git diff 1124adb..e086d24`)

- `b0c173b`: tester round 5 report (no test files changed).
- `e086d24`: fix round 5. `lib/orbit/retry-target.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `components/orbit-study-mode.tsx`, `components/course-chat-tree.tsx`, tests in `app/api/orbit/retry-route.test.ts` and `components/orbit-edit-restore.test.tsx`, and the handoff and PR description.
- Scope: against `origin/main` (`6ad0dc6`) the PR is still the same 27 files: the change, its tests, and the review, tester, handoff and PR description files. No harness, screenshot, log, dependency or `package.json` change.

#### Checks run (by the reviewer, through `safe-env.sh`, LIVE_MODELS off, no paid calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: the first run had 1 failure, a 5-second timeout in `lib/eval/orbit.test.ts` ("a complete synthetic matrix remains unmeasured…"). That file is not in this PR's diff; it passed alone (18/18, 1.3 s) while the load average was about 13. A second full run passed (exit 0): 232 files, 2,898 tests.
- `npm run build`: passed in a temporary detached worktree at `e086d24`, outside the repo ("Compiled successfully", 43/43 static pages). The worktree was removed afterwards.
- Fail-without-fix, in that worktree, with the five source files put back to `1124adb` and the new tests kept: 9 tests fail (the 7 server tests the updater named, plus B5-1 and B5-2). The eighth server test ("a question whose own search couldn't run asks for it again") passes on the old code, as the handoff says. With only the naive fix (`web = tool ? Boolean(target.oldWeb) : …`) it fails, so it guards the `unavailable`/`skipped` branch.

#### Retry web search (`lib/orbit/retry-target.ts:124-128`)

- **Met.** `web` is now true for a tool reply only when the replaced question saved its own search (`target.oldWeb`), or its `search` state is `unavailable` or `skipped`. Case by case, against `lib/chat/turn.ts:372-454`:
  - **Its own search (ok, empty or failed):** the results, or the failure record, are saved on the question row, so `oldWeb` is set and the retry asks again. A plain Regenerate finds `mine.web_results` and reuses it with no new Tavily call (a failed search is not bought again). An Edit clears `mine` (`:385`) and buys one new search for the new words, keyed by the edit. Same as before this round.
  - **Unavailable (demo mode or no key) or skipped (no room in the $0.15):** nothing was saved on the question, so only the state brings the search back. It is asked again, never silently dropped.
  - **A reused search (a Continue, or a follow-up with Python):** `oldWeb` is null and the state is `ok`/`empty` from the reused set, so no search is asked. The engine still reuses the earlier set from the last questions (`:388`), so the citations stay. Shown by the Continue and Python follow-up tests (Tavily count stays 1, the earlier results still reach the AI).
  - **A plain reply (not a tool reply):** unchanged (`!target.reply && Boolean(target.oldWeb)`).
  - **Course-only:** `wantsWeb` is always false in a course-only chat (`turn.ts:372`), so a course-only reply can't be `unavailable` or `skipped`, and a reused search no longer turns into `web: true`. `course_only` is only ever turned off outside a send (`route.ts:216`), so a chat can't become course-only between the turn and its retry. The `course_only_web` refusal (`route.ts:775`) is no longer reached by a Regenerate. Shown by the course-only test.
  - One edge, not a defect: a Python reply whose AI asked for a search in a later round (`searchCall`) that couldn't run gets `web: true` on retry. That is the same as before this round, and is what the saved reply ran.

#### Voice-retry thinking level (`app/api/orbit/route.ts:804-810`, `:844`)

- **Met.** `retryVoice` is true only when `retryTool.modelId` is in `ORBIT_TOOLS.voiceModels` (Haiku 5.5, Luna). Neither is in `searchModels` or `pageModels`, so in practice only voice replies and Continues of them are written by those AIs. It skips only the "can't take this level" refusal and the level in the policy. A text AI that can't take the level (GPT-6 Astra) is still refused with 400 `orbit_thinking_unavailable`.
- **Documented truthfully.** The PR description (`-pr.md:57`) and the handoff (`:733`) call it an exception to item 65 and give the reason, which is true: voice turns never send a level (`ORBIT_TOOLS` comment, `route.ts:844`), so it never shaped the original reply. I accept it as an amendment to item 65 for voice-AI replies only. The issue has no comment for this decision yet (AGENTS.md "Features" step 7 asks for one); see the suggestions.

#### The run-path read (`lib/chat/turn.ts:223-229`)

- **Met.** For Orbit it is filtered by the chat and `user_id`, ordered `seq` descending, limited to `ORBIT_TOOLS.historyRows` (1,000), then reversed, so `list.at(-1)` is still the newest row. A read error returns 503 `history_unavailable` before any reservation, AI call or write. The client shows it with the finish-phase text on a run round (`orbit-chat.tsx:1215`, `:541`), the same path as the existing history refusal at `turn.ts:281`.
- **Four chats unchanged:** for `!orbit` it is exactly the old query (`.eq("conversation_id")…order("seq")`, error ignored as before).
- Shown by the 1,200-row test (the waiting reply is found and completed) and the failed-read test (503, ledger, messages and AI calls unchanged, lease released).

#### The mode save after reservation (`lib/chat/turn.ts:189-195`, `:781`)

- **Met.** For Orbit, the mode is used in this turn through a copy (`conversation = { ...conversation, mode }`) and saved at `:781`, after the answer's reservation and question save, filtered by chat and `user_id`. Every refusal before that (search 402, answer 402, save failures) leaves the saved mode alone. Shown by the problem 4 test.
- **Four chats unchanged:** `!orbit` still runs `settings.mode = conversation.mode = body.mode` and saves it in the early update. The copy changes nothing else: `conversation` is a `let` read through the variable, nothing holds the old object, and the quiz checks above run before it. `course_only` still saves early, as before (not in this round's scope).
- **Plain Orbit path unchanged:** it saves its mode in `app/api/orbit/route.ts:220`, which this round doesn't touch.

#### The item 65 test edit (`app/api/orbit/retry-route.test.ts:214-218`)

- **Allowed.** `app/api/orbit/retry-route.test.ts` is not on `main` (`git cat-file -e origin/main:…` fails; it was added by this PR in `71620cd`). So this is this PR's own test, not an existing case from `main`. It now uses GPT-6 Astra for the refused case, and the voice case has its own test.

#### B5-1 (`components/orbit-study-mode.tsx:148-156`, `:174`)

- **Met in code; awaiting browser confirmation.** `EditQuestion` is unmounted while busy, so a restored box mounts with `restored` set, and the effect runs once on that mount. `requestAnimationFrame` runs it after the parent's same-commit scrolls (the smooth scroll to the bottom at `orbit-chat.tsx:906` and the alert at `:872`); the instant `scrollIntoView({block:"nearest"})` then moves the box only as far as needed. A fresh Edit tap or a mount with no restore doesn't scroll. The frame is cancelled on unmount.
- The test is a source-text check plus a static render. The real layout was checked only by the updater's scratch script, not by the tester.

#### B5-2 (`components/course-chat-tree.tsx:42`, `:50`)

- **Met in code; awaiting browser confirmation.** Both buttons get `disabled:opacity-50`, like the chat rows. The four chats pass no `disabled` to the tree (`app/chat/chat-app.tsx:1669`), so their look doesn't change. The render test checks both buttons.

#### Problems

1. `docs/reviews/feature-146-orbit-only-8c-tester.md`: **blocking, item 67 (tester round 6).**
   - **What is wrong:** B5-1 and B5-2 were found by the tester and are fixed only in code. The PASS rule needs the tester to find no open bugs.
   - **Done looks like:** a short tester round confirming, with no new bugs:
     - At 375×812 light and dark, after a refused Edit (409, and 402 with Open Usage), the reopened box and its words are fully visible below the top bar, and the alert is still in view. Desktop 1280×800 is unchanged.
     - The course and section names in the Orbit course tree are dimmed and can't be used while a request is pending (375 dark and 1280 light).
     - A quick regression of this round's server changes in the browser: Regenerate after a Continue or a Python follow-up that reused a search shows no new search; Regenerate on a voice reply works with the default thinking level; a refused send with a study mode keeps the chat's mode.

#### Suggestions (not blocking)

- Post the voice-retry thinking-level exception as a decision comment on #146, as AGENTS.md "Features" step 7 asks, so Noah or Jake can overrule it.
- Round 4's suggestions 2 and 3 still stand as follow-ups for the handoff.

#### Checklist status at `e086d24`

- Everything met in round 5 is still met. Item 65 is met with the documented voice-AI exception.
- **Not met:** item 67 (tester round 6, B5-1 and B5-2 confirmation).
- **Not verifiable here:**
  - live "Memory updated" and the live lookup (live tests are not allowed on #146);
  - staging;
  - item 68, the second-model review: its four findings are fixed and tested here, but whether it has re-checked the fixes is not shown.

**HUMAN REVIEW REQUIRED.** This round touches the paid-call and context paths again: `app/api/orbit/route.ts`, `lib/chat/turn.ts` and `lib/orbit/retry-target.ts`. The PR as a whole also changes `lib/orbit/call.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts` and `config/orbit.ts`. A later PASS won't replace Noah's or Jake's review, or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 7 — 2026-12-22 — commit `f51f5d0` (range `1344151..f51f5d0`: tester round 6 report `a7ac820`, fix round 6 `f51f5d0`)

**Verdict: PASS. HUMAN REVIEW REQUIRED.**

#### Scope

- `git diff --stat 1344151..f51f5d0`: `lib/chat/turn.ts` (+8/-2), `app/api/orbit/retry-route.test.ts` (+96, appended; the file is this PR's own, not on `main`), the tester report, the handoff and the PR description. Nothing extra: no harness, screenshot, log, config or dependency. No test from `main` is edited in this range.

#### The rule (`lib/chat/turn.ts:327-329`, `:342-347`)

- **Met.** `orbitLatestFiles` is the newest user row in `rows` with files and `seq <= retryAfterSeq` (or any seq when not a retry). Orbit's `newAttachmentIds` is `linked` for a new send with files, else `orbitLatestFiles`, which is the same rule the original send used (PR 7a). Before, a retry used `rows.at(-1)` (the retried question), so a follow-up with no files read none.
- **Ownership unchanged.** `newAttachmentIds` only picks among the files `gatherMaterial` already loads for this chat (`lib/chat/material.ts:144`, `:166`, `:182`, `:345-354`), so it can't widen what is read.
- **Edge cases:**
  - Own files: the question's own row is the newest with files and is `<= retryAfterSeq`, so it is chosen (test 3).
  - Follow-up with no files: the newest earlier question's files, as on the original send (tests 1 and 2).
  - A later file: `findRetryTarget` only targets the chat's newest question (`lib/orbit/retry-target.ts:34-36`), so no later question can exist today. The `seq` bound keeps the rule true if that changes. This is defensive, not a reachable case.
  - New send: unchanged (`linked`, else the latest files with `retryAfterSeq` null).
  - Continue: `run` set, `retry` false, `linked` empty (`:201`), `retryAfterSeq` null, so it reads the latest files exactly as before.
- **Scanned PDFs and image pages** go through the same `newAttachmentIds` into the visual-page choice (`material.ts:345-354`). Test 2 shows the same AI and one PDF document sent on Regenerate and on Edit.
- **The four chats are unchanged.** `!orbit` keeps `retry ? rows.at(-1)?.attachment_ids ?? [] : linked` exactly.

#### Tests

- The 3 new tests check that the file text or pages reach the AI, that grounding matches the original follow-up, that exactly one reply follows the question, and that an Edit rewrites only the follow-up and keeps the question's own `attachment_ids`.
- **Mutation check (mine):** in a scratch worktree at `f51f5d0` with `lib/chat/turn.ts` from `1344151`, `npx vitest run app/api/orbit/retry-route.test.ts -t "review round 6 re-check"` gives 2 failed and 1 passed. Tests 1 and 2 fail without the fix; test 3 is a guard. This matches the handoff.

#### Item 67

- **Met.** Tester round 6 found no bugs and confirmed B5-1 and B5-2 at 375×812 and 1280×800, light and dark. Fix round 6 is server-only: it changes which saved files a retry reads, with no change to the screen or the events. The route tests cover what it does. I don't require another browser round for it. A short tester check of Regenerate on a file follow-up stays optional, as the handoff says.

#### Checks run (by me, `safe-env.sh`, `LIVE_MODELS` off, no paid call)

- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `npm test`: 232 files, 2,901 tests pass.
- `npm run build`: pass.

#### Problems

- None blocking. No suggestions.

#### Checklist status at `f51f5d0`

- Every item met in rounds 5 and 6 is still met, and item 67 is now met.
- **Not verifiable here:**
  - live "Memory updated" and the live lookup (live tests are not allowed on #146);
  - staging;
  - item 68, the second-model review: its round 6 re-check finding is fixed and tested here, but its re-check of fix round 6 isn't shown.

**HUMAN REVIEW REQUIRED.**
- Files: `lib/chat/turn.ts`, `app/api/orbit/route.ts`, `lib/orbit/retry-target.ts`, `lib/orbit/call.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts`, `config/orbit.ts`.
- These are the paid-call, delete and context-transfer paths (items 28, 36, 58, 60–63).
- This PASS doesn't replace Noah's or Jake's review or the second-model review (item 68). The PR ends with `needs-human`, never auto-merge.

### Round 8 — 2026-12-22 — `c337143` — PASS (HUMAN REVIEW REQUIRED)

Reviewed `git diff 5ae2500..c337143` (fix round 7, for the second-model re-check finding that `earlierQuestions` counted the retried question).

#### Scope

- `git diff --stat 5ae2500..c337143`: `app/api/orbit/route.ts` (+7/-5), `app/api/orbit/course-only-route.test.ts` (+50, appended), the handoff and the PR description. Nothing else. No harness, screenshot, log, config, dependency or refactor.
- No test from main is edited: `git diff origin/main...HEAD` on every `*.test.*` file has 0 removed lines. `course-only-route.test.ts` (on main) only gains the new `describe` at the end.

#### The fix (`app/api/orbit/route.ts:553-566`, call at `:793`)

- **Met.** `earlierQuestions` takes an optional `beforeSeq`; when given it adds `.lt("seq", beforeSeq)` to the same query. The `conversation_id`, `user_id` (owner) and `role = user` filters, the newest-first order and the 20-row bound are kept, and the row filter after the read is unchanged.
- The only caller (`:793`) passes `retry?.target.questionSeq`. `retry` is `toolTurn`'s parameter (`:678`), and `questionSeq` is the retried question's saved `seq` from `lib/orbit/retry-target.ts:57`. That is the same cut the history uses for a retry (`:202`, `lib/chat/turn.ts:243`), so the route and the engine look back over the same questions.
- **New sends are unchanged:** with no retry, `beforeSeq` is `undefined` and the query is the old one.
- **The four chats are unchanged:** this diff touches only the Orbit tool path; no `app/api/chat` or `lib/chat` file changes in it.
- The `load_failed` 500 refusal before any write or reservation is kept.

#### Tests (`app/api/orbit/course-only-route.test.ts`, "fix round 7", +3)

- Synthetic data only. Each builds a scanned course file named in the first question, then three follow-ups, and checks the original "and why?" goes to Claude with 1 page and no notices.
- Test 1 (Regenerate of a saved reply) is a guard: the saved tool reply keeps its AI (item 65).
- Test 2 (Try again by `questionId`) and test 3 (Edit by `questionId` into "and how?", which also checks the question was rewritten) assert the same AI, the same page count and no notices as the original.
- **Mutation check (mine):** in a scratch detached worktree at `c337143` with `app/api/orbit/route.ts` from `5ae2500`, `npx vitest run app/api/orbit/course-only-route.test.ts -t "fix round 7"` gives 2 failed (Try again, Edit) and 1 passed (Regenerate). Tests 2 and 3 fail without the fix, as the handoff says. Worktree removed.

#### Checks run (by me, `safe-env.sh`, `LIVE_MODELS` off, no paid call, in place; no tester running)

- `npm run lint`: pass, no warnings.
- `npm run typecheck`: pass.
- `npm test`: 232 files, 2,904 tests pass.
- `npm run build`: pass.

#### Problems

- None blocking. No suggestions.

#### Checklist status at `c337143`

- Every item met in round 7 is still met. Item 68 (second-model review): its re-check of fix round 6 passed, per the handoff, and its one finding is fixed and tested here.
- **Not verifiable here:** live "Memory updated" and the live lookup (live tests are not allowed on #146); staging; fix rounds 6 and 7 in a browser (route-tested only; they change no screen or event, so I don't require a tester round).

**HUMAN REVIEW REQUIRED.**
- Files: `lib/chat/turn.ts`, `app/api/orbit/route.ts`, `lib/orbit/retry-target.ts`, `lib/orbit/call.ts`, `lib/orbit/direct.ts`, `lib/orbit/tool-budget.ts`, `config/orbit.ts`.
- These are the paid-call, delete and context-transfer paths (items 28, 36, 58, 60–63).
- This PASS doesn't replace Noah's or Jake's review. The PR ends with `needs-human`, never auto-merge.
