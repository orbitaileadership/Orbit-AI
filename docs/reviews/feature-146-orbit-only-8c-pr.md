Part of #146

## What students can now do

- Pick a **study mode** in Orbit's Tools menu: Chat, Explain (step by step, then a check question), Hints only (nudges, never the full answer) or Quiz me. The chat remembers it until they change it, also after a reload.
- In a quiz chat, see their **score and what to review**, and tap **Practise what I missed** for another round on the missed topics.
- See **"Memory updated"** under an Orbit answer that saved something about them, with **Manage** to open Settings → Memory.
- **Try again** an answer that didn't finish, **Regenerate** a finished one, or **Edit** their last question and send it again. Only the newest turn, never in quiz chats or on images. If Orbit can't take the new try (for example, out of allowance), the old question and answer stay exactly as they were.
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

**Docs**: `docs/ORBIT_MODE.md` dated note; `docs/ORBIT_TOOLS_PLAN.md` "Where PR 8 differs" line; handoff PR 8c section.

## Cost per question (estimates from plan section 7, no live call)

- A retry, regenerate or edit is a new turn with its own $0.15 limit: about the same as the first try (plain question about $0.0107; search about $0.0272, with no second search on a plain retry; an edit with search on pays one new search, $0.008).
- The older-message lookup is at most about $0.0001 (nine 600-token embedding inputs at $0.02 per million).
- Study modes, quiz progress and Memory updated add no call.

## How it was tested

- `npm run lint`: pass. `npm run typecheck`: pass. `npm test`: 230 files, 2,844 tests pass. `npm run build`: pass. Local, synthetic data, `LIVE_MODELS` off, mocked providers, Tavily and embeddings.
- New tests: `app/api/orbit/retry-route.test.ts` (tool, voting and adaptive paths: reserve before delete, one reply after the question, refused retries byte-for-byte, delete failure releases, edit search, thinking level, other student 404, stale, busy, quiz chats, waiting-reply round, long chats with a row cap), `app/api/orbit/study-memory-route.test.ts` (modes, Quiz me refusals, locked mode, GET fields, Memory updated, lookup), `lib/orbit/retry.test.ts`, `components/orbit-study-retry.test.tsx`. No existing test edited.
- Phone and desktop: not yet (student-tester next).

## Reviewer verdict

Pending. Review file: `docs/reviews/feature-146-orbit-only-8c.md`.

## HUMAN REVIEW REQUIRED

- Paid-call and delete paths: the reserve-before-delete swap on both Orbit paths, the lookup's reservation, and edits' searches (items 28, 36, 58, 60–63). Needs the second-model review (item 68) and Noah or Jake.

## Not verified yet

- Phone (375×812) and desktop (1280×800) by the student-tester; staging; signed-in checks; real costs; "Memory updated" and the lookup with live models.

## Rollback

Revert the PR. No migration; saved modes stay in `conversations.mode`, which the four chats already read.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
