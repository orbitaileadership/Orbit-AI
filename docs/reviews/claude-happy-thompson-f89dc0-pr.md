Standalone fix (not part of a feature): chat history past 1,000 messages.

## What students can now do

- In a long chat (more than 1,000 saved messages) in ChatGPT, Claude, Gemini or Grok, the reply answers the question
  they just asked. Before, the chat sent only the oldest 1,000 messages, so the answer could be to an old question.
- Try again, Edit and Continue act on the newest question and reply, not on message 1,000.
- A follow-up reuses the newest saved web search, not one from early in the chat.
- Reopening a long chat shows every message, and Orbit's whole-chat export (Markdown, text, Word) includes the first
  and the last message. Reopening a long section quiz shows every message too.
- If the chat's messages can't be read, the request is refused before any budget is reserved or any AI is called, and
  the student sees a message that matches what happened. On a new send, Try again or Edit, nothing was started or
  charged. On a later step of a reply that reads the student's folder (a Continue), part of the reply may already be
  saved and its earlier steps may use allowance; only the next step didn't run. Before, the four chats went ahead with
  whatever came back.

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
  - a failed history, Continue or Try again / Edit read is refused with `history_unavailable` (503) before any budget is reserved or any AI is called;
  - the chat itself is now looked up with the student's id too (backs up the database's own access rules);
  - a history row saved under another student's id is dropped from the history (backs up the database's rules; in
    production every row's owner is the chat's owner, so nothing changes there).
  - Orbit's reads are unchanged: #174 already made them newest-first and bounded.
- **Reopen and export:** `app/api/conversations/[id]/route.ts` GET and `app/api/courses/[id]/quiz/route.ts` GET read
  every message through the shared helper, limited to the student's own rows. A failed page is `load_failed`. The
  reopen GET reads again without the reply activity column (`tool_log`) only when that column is missing (migration
  0004 not run: Postgres `42703` or PostgREST `PGRST204`). Before, any error did that, so one failed page returned the
  chat with every reply's activity silently dropped.
- **Screen text:** `lib/chat/resend.ts` `historyUnavailableText` picks the four chats' `history_unavailable` message by
  round: before the question is saved, "this answer wasn't started and nothing was charged"; on a Continue, "the next
  step of this answer didn't run and wasn't charged. Part of the answer may be saved, and its earlier steps may use
  allowance. Reopen the chat before trying again." ("may": a first step that only asked for a file saves no text.)
  `app/chat/chat-app.tsx` uses it.
- **Tests:** `test/fake-supabase.ts` has an opt-in `honorLimit` option (default unchanged). New test files:
  `lib/chat/history-pages.test.ts`, `app/api/chat/history-1000.test.ts`,
  `app/api/conversations/[id]/history-1000.test.ts`, `app/api/courses/[id]/quiz/history-1000.test.ts`,
  `app/api/orbit/history-1000.test.ts`, `lib/chat/resend-history.test.ts`, and the student-tester's
  `app/api/chat/history-1000-student.test.ts` and `app/api/courses/[id]/quiz/history-1000-student.test.ts`. No test from
  main was edited.

## How it was tested

All local, synthetic data, `LIVE_MODELS` off, no provider keys, no paid calls.

- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 240 files, 2,975 tests, all pass (71 new on this branch). In an earlier round one Orbit timing test
  this change doesn't touch failed once under machine load and passed when run alone; the final run had no failures.
- `npm run build`: pass
- New tests use a fake database that returns at most 1,000 rows per request. They cover a 2,200-message chat in two
  providers (Claude and Gemini) and in Orbit (tool turn and plain path), the summary and lookup receiving every unsent
  row in order, retry, edit, continue, saved web results, full reopen and all three export formats, quiz reopen, a cap
  below the page size, a failure on a later page (no reservation, no AI call, no reply row), another student's chat
  (404, no foreign rows), chats under 1,000 messages (same history as before), and reopen with the `tool_log` column
  missing (migration 0004 not run: still 200 with every message). 13 of the 14 four-chat tests fail on the old code.
- Student-tester round 1 (`docs/reviews/claude-happy-thompson-f89dc0-tester.md`), route-level with a fake database
  capped at 1,000 rows: send, Try again, Edit, Continue, reopen, export, quiz chats, sizes 0 to 20,000 characters,
  another student's chat and signed-out use all passed. It found 3 minor bugs, all fixed in round 2:
  1. the "couldn't read earlier messages" text said "nothing was charged" on a Continue that was already charged
     (now chosen by round);
  2. a one-off page failure on reopen returned the chat with every reply's activity dropped (now `load_failed`);
  3. a row saved under another student's id would reach the history sent to the AI (now dropped; RLS already
     blocked it in production).
- Phone (375×812) and desktop (1280×800) checks: NOT run. Local Supabase couldn't start (Docker Hub data limit).
- Second-model review: PASS, with non-blocking notes (follow-ups in the handoff).

## Reviewer verdict

- Round 0: done checklist (20 items).
- Round 1: CHANGES_REQUESTED (the Continue error text said nothing was charged), fixed in round 2 with the tester's 3
  bugs.
- Round 2: **PASS with HUMAN REVIEW REQUIRED**; item 18 (phone and desktop) not verified yet. Its two suggestions were
  applied in round 3: S6 (the Continue text says "may be saved") and S5 (a test for reopen when `tool_log` is
  missing).
- Second-model review: PASS with non-blocking notes.

Review file: `docs/reviews/claude-happy-thompson-f89dc0.md`.

## HUMAN REVIEW REQUIRED

- `lib/chat/turn.ts` is on the paid-call path for all four chats and Orbit tool turns (context transfer and cost
  accounting). The second-model review passed; it needs approval from Noah or Jake. The reserve → call → reconcile
  order is unchanged; the new reads all run before the first reservation.
- Files to review: `lib/chat/turn.ts` (the paid-call path), with `lib/chat/history-pages.ts` (the read it uses) and
  `config/context.ts` (`HISTORY_PAGE_ROWS`).
- Decision to check: the four chats' main history read doesn't add a `user_id` query filter, because an unedited test on
  main seeds rows without `user_id`. Instead it reads `user_id` and drops any row whose `user_id` is set and isn't the
  student's (on top of the database's access rules and the owner-checked chat). Every other changed read is
  owner-filtered in the query.

## Not verified yet

- Item 18: phone (375×812) and desktop (1280×800) checks with a synthetic chat over 1,000 messages. Not run because
  local Supabase couldn't start in this session: the Docker Hub data limit was hit.
- Behaviour and read count against the real database (staging). A long chat now takes one read per 1,000 messages,
  plus one empty read.
- Next step: Noah or Jake runs the phone and desktop check in staging (or explicitly accepts merging without it), then
  approves the needs-human PR.
- Overlap: open PR #173 also edits `lib/chat/turn.ts` next to this change; whichever merges second merges main in.

## Rollback

Revert this PR's commit. No migration and no data change.

## Follow-ups

- A failed saved-web-results read is still ignored, as on main (`lib/chat/turn.ts:413-415`, `if (!savedErr)`): a follow-up could go out without the earlier search results and without saying so. Separate task.
Separate tasks, listed in `docs/handoffs/2026-12-22-history-1000.md` under "Next action":

- whole-chat `.in(...)` lists that can exceed the URL length or the 1,000-row cap (`lib/chat/retrieval.ts`,
  `lib/chat/turn.ts`, `app/api/conversations/[id]/route.ts`);
- the read cost of very long chats (measure in staging);
- the quiz `prior` read with no bound (`lib/chat/turn.ts`);
- `file_chunks` reads with no bound (`lib/chat/material.ts`).

Merge: needs-human label, no auto-merge

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
