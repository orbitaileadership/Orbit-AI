Standalone fix (not part of a feature): chat history past 1,000 messages.

## What students can now do

- In a long chat (more than 1,000 saved messages) in ChatGPT, Claude, Gemini or Grok, the reply answers the question
  they just asked. Before, the chat sent only the oldest 1,000 messages, so the answer could be to an old question.
- Try again, Edit and Continue act on the newest question and reply, not on message 1,000.
- A follow-up reuses the newest saved web search, not one from early in the chat.
- Reopening a long chat shows every message, and Orbit's whole-chat export (Markdown, text, Word) includes the first
  and the last message. Reopening a long section quiz shows every message too.
- If the chat's messages can't be read, the student sees a clear message and nothing is charged. Before, the
  four chats went ahead with whatever came back.

## What changed

The database returns at most 1,000 rows per request (`supabase/config.toml` `max_rows = 1000`), and these reads asked
for "all rows, oldest first" with no paging.

- **Shared read:** `lib/chat/history-pages.ts` (new) reads a chat's messages page by page (by `seq`, at most
  `HISTORY_PAGE_ROWS` = 1,000 per page, from `config/context.ts`). It stops only on an empty page, because a short page
  doesn't prove the end. A failed page fails the whole read: never a partial chat.
- **Four chats, `lib/chat/turn.ts`:**
  - the history sent to the AI reads every saved row, so the summary, the older-message lookup and the "older messages
    left out" notice work exactly as they did in shorter chats;
  - Continue, Try again / Edit and saved web results read just the newest rows they need (newest first, small limit);
  - a failed read is refused with `history_unavailable` (503) before any budget is reserved or any AI is called;
  - the chat itself is now looked up with the student's id too (backs up the database's own access rules).
  - Orbit's reads are unchanged: #174 already made them newest-first and bounded.
- **Reopen and export:** `app/api/conversations/[id]/route.ts` GET and `app/api/courses/[id]/quiz/route.ts` GET read
  every message through the shared helper, limited to the student's own rows. A failed page is `load_failed`.
- **Screen text:** `app/chat/chat-app.tsx` has one new message for `history_unavailable` in the four chats.
- **Tests:** `test/fake-supabase.ts` has an opt-in `honorLimit` option (default unchanged). New test files:
  `lib/chat/history-pages.test.ts`, `app/api/chat/history-1000.test.ts`,
  `app/api/conversations/[id]/history-1000.test.ts`, `app/api/courses/[id]/quiz/history-1000.test.ts`,
  `app/api/orbit/history-1000.test.ts`. No test from main was edited.

## How it was tested

All local, synthetic data, `LIVE_MODELS` off, no provider keys, no paid calls.

- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 237 files, 2,940 tests pass (36 new)
- `npm run build`: pass
- New tests use a fake database that returns at most 1,000 rows per request. They cover a 2,200-message chat in two
  providers (Claude and Gemini) and in Orbit (tool turn and plain path), the summary and lookup receiving every unsent
  row in order, retry, edit, continue, saved web results, full reopen and all three export formats, quiz reopen, a cap
  below the page size, a failure on a later page (no reservation, no AI call, no reply row), another student's chat
  (404, no foreign rows), and chats under 1,000 messages (same history as before). 13 of the 14 four-chat tests fail on
  the old code.
- Phone and desktop checks: not yet run (student-tester, `docs/reviews/claude-happy-thompson-f89dc0-tester.md`).

## Reviewer verdict

Pending round 1. Review file: `docs/reviews/claude-happy-thompson-f89dc0.md`.

## HUMAN REVIEW REQUIRED

- `lib/chat/turn.ts` is on the paid-call path for all four chats and Orbit tool turns (context transfer and cost
  accounting). It needs a second-model review and approval from Noah or Jake. The reserve → call → reconcile order is
  unchanged; the new reads all run before the first reservation.
- Decision to check: the four chats' main history read doesn't add a `user_id` filter (the database's access rules and
  the owner-checked chat still apply, as before). With it, an unedited test on main fails because it seeds rows without
  `user_id`. Every other changed read is owner-filtered.

## Not verified yet

- Phone (375×812) and desktop (1280×800) checks with a synthetic chat over 1,000 messages.
- Behaviour and read count against the real database (staging). A long chat now takes one read per 1,000 messages,
  plus one empty read.
- Next step: tester, reviewer round 1, second-model review, then approval on the needs-human PR.

## Rollback

Revert this PR's commit. No migration and no data change.

Follow-up (separate task): `lib/chat/material.ts` reads file chunks with no bound (`:151`, `:167`, `:195`), so a file with
more than 1,000 chunks is cut off the same way.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
