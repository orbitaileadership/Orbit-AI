# Review: claude/happy-thompson-f89dc0

Branch note: this branch does not start with `feature/`. The session was told to use `claude/happy-thompson-f89dc0` for this standalone fix, so it was kept. Base: `origin/main` 6ad0dc6.

## Goal
P0 (context integrity, cost accounting). PostgREST returns at most 1,000 rows (`supabase/config.toml:18`, `max_rows = 1000`; the hosted default is the same), so every `messages` read ordered by `seq` ascending with no bound gets only the oldest 1,000 rows. In a chat with more than 1,000 saved messages the reply answers an old question (the #146 PR 8a tester saw "Synthetic filler question 499" in a 2,200-message chat), retry/continue target the wrong rows, and a reopened or exported chat stops at message 1,000. After this fix the student's newest question is the one answered, the context notice and summary stay truthful, and a reopened or exported chat shows every saved message.

## In scope
- `lib/chat/turn.ts` (the four chats and Orbit tool turns):
  - `:251-255` main history read;
  - `:213` continue (tool run) target read;
  - `:225` retry/edit target read;
  - `:333` saved `web_results` read.
- `app/api/conversations/[id]/route.ts:20` GET (reopen a chat in the four chats; Orbit's whole-chat export, `components/orbit-manage.ts:149`).
- `app/api/courses/[id]/quiz/route.ts:44` (reopen a section quiz chat): same ascending unbounded pattern, same fix.
- One small shared read helper if the updater pages (reuse it at every site; no duplicates).
- Tests with a fake that caps responses at 1,000 rows.
- Handoff and PR description files.

## Out of scope
- Orbit's plain path history (`app/api/orbit/route.ts:168`) and its reopen GET (`:56`): already newest-first and bounded by `ORBIT.contextRows` (100), with `olderMessages` disclosure. Only regression-tested here (item 7).
- Orbit's newest-first bounded tool-turn read with a summary gap check and `ORBIT_TOOLS.historyRows` (open PR #174, #146 PR 8c). Don't copy it here. Whichever PR merges second rebases onto the other.
- Other `messages` reads already safe on main: `turn.ts:173` quiz `prior` (only needs "any complete reply" and "exactly one question"; the oldest 1,000 rows answer both correctly), `turn.ts:222` (by id), `app/api/orbit/route.ts:402,506,552,699,816`, `lib/courses/study-start.ts:37`, `lib/orbit/image.ts`, `app/api/images/route.ts`, `app/api/import/route.ts` (inserts in 500-row batches).
- `file_chunks` reads with no bound in `lib/chat/material.ts:151,167,195`. Files with more than 1,000 chunks are cut off the same way. That is a separate bug for a separate task.
- New UI, settings, migrations (the `(conversation_id, seq)` index already exists, `supabase/migrations/0001_core.sql:47`), dependencies and refactors.

## Done checklist
Each item says how it is proven. "Fake" means a test Supabase double that returns at most 1,000 rows per request (the way PostgREST does), and honors `order`, `limit`, `range`, `gt`/`lt` and `eq`. `test/fake-supabase.ts` ignores `limit()` today, so it can't prove this. Use a fake local to the new test file, or an opt-in option on the fixture that leaves its default behaviour unchanged.

1. **Newest question answered, four chats.** In a 2,200-message chat (synthetic filler, newest user message "Synthetic newest question"), `POST /api/chat` sends history whose last user turn is the newest question, and the demo reply names it. Test: route or turn test with the fake, for at least two providers (including one non-OpenAI), asserting the history passed to the adapter or `mockStream` ends with the newest rows, not row 1,000.
2. **Newest question answered, Orbit tool turn.** The same 2,200-message chat as an Orbit chat with a file or course-only (a turn through `lib/chat/turn.ts`) answers the newest question. Test with the fake through `app/api/orbit/route.ts` (as `tools-route.test.ts` / `python-folder-route.test.ts` do).
3. **Context disclosure and summary preserved.** Above 1,000 rows:
   - `ctx.dropped` is true and the "older messages left out" notice is sent (`meta.dropped`);
   - the summary candidates (`droppedRows`) are the oldest rows not sent and `summary_upto` only advances over rows actually read;
   - `summaryIncomplete` is true when `summary_upto` is behind the last dropped row;
   - nothing implies the whole chat was sent.

   Test: assert `dropped`/`summaryIncomplete` in the stream meta, and that `updateSummary` gets `dropped` rows whose seqs run from the oldest unsummarized row (a live-summary unit with a stubbed adapter, or a spy) without skipping any. With a bounded read, the test must also show a gap between `summary_upto` and the oldest row read is disclosed and the summary isn't advanced past unread rows (as #174 does).
4. **Retry/edit targets the newest question.** In a 2,200-message chat, retry and edit rewrite or re-answer the newest user text row (`retryAfterSeq` = its seq), and only replies after it are deleted. Test with the fake: the delete filter uses the newest question's seq and the edited content lands on the newest question's id.
5. **Continue targets the newest reply.** In a 2,200-message chat, continue with `run.replyId` = the newest assistant row is accepted (not 400 `bad_request`), with the right `priorText` and question. A `replyId` that isn't the newest reply is still refused. Test with the fake.
6. **Saved web results.** The current question's `web_results`, and the latest search from the last two earlier questions, are found in a 2,200-message chat. Test with the fake: a follow-up reuses the newest saved search, not one from row 1,000 or earlier.
7. **Orbit plain path regression.** In a 2,200-message Orbit plain (no tools) chat, the lead still answers the newest question and reopen still returns the newest `ORBIT.contextRows` with `olderMessages: true`. Test (existing behaviour, new assertion in a new test file).
8. **Full reopen.** `GET /api/conversations/:id` on a 2,200-message chat returns all 2,200 messages in `seq` order, with no duplicates or gaps, and attachment chips and image URLs for rows past 1,000. Test with the fake. The four chats (`app/chat/chat-app.tsx:503`) render them. Tester checks scroll to the newest and oldest message.
9. **Full export.** Orbit's whole-chat export (Markdown, text, Word) of a 2,200-message chat contains the first and the last message. Test: route test, plus the existing export path in `components/orbit-manage.ts` fed the full GET output. Tester downloads one export and checks the first and last lines.
10. **Section quiz reopen.** `GET /api/courses/:id/quiz?conversationId=` returns every message of a quiz chat above 1,000 rows. Test with the fake.
11. **Read errors fail closed.**
    - If any page or the bounded read of the main history, retry, continue or GET fails, the turn is refused with an explicit error (for example 503 `history_unavailable` or `load_failed`) **before any reservation or paid call**, and the request is not sent with partial or empty history. Today `turn.ts:251` ignores `error`.
    - A partial page set is never treated as the whole chat. A page shorter than requested does not by itself prove the end (the real cap may be below the page size): page by `seq` keyset until an empty page, or prove the end another way.
    - The `web_results` read keeps its existing error handling but must not use a partial list.

    Test: the fake fails the 2nd page. Assert the status, no ledger/reservation row, no adapter call, and no reply row inserted.
12. **Ownership.** Every changed `messages` read filters `.eq("user_id", user.id)` as well as `conversation_id` (it backs up RLS, as `turn.ts:173` and the orbit route do). The conversation itself stays owner-checked first. Test: another student's conversation id returns 404/no rows through `GET /api/conversations/:id` and `POST /api/chat`. Rows belonging to another user inside the fake are never returned. The existing `app/api/chat/route.ownership.test.ts` still passes.
13. **Signed-out.** `GET /api/conversations/:id`, `POST /api/chat` and the orbit POST return 401 when signed out, unchanged. Covered by existing tests, which must still pass.
14. **Short chats unchanged.** Chats under 1,000 rows behave exactly as before: same history, same summary, same retry/continue. All tests from main pass unmodified.
15. **No test from main edited.** `git diff main...HEAD --stat` shows no existing `*.test.ts(x)` changed. New behaviour lives in new test files. A fixture change must be opt-in with its default unchanged.
16. **Billing path unchanged.** Reserve → call → reconcile order, `parentRequestId`, retry and tool-round reservations are unchanged. The fix adds reads only before the first reservation. Proven by review of the diff and by the existing financial and turn tests passing.
17. **Checks.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass (output pasted in this file).
18. **Phone and desktop tester check.** The student-tester (synthetic account, `LIVE_MODELS` off) seeds a chat with more than 1,000 synthetic messages, at 375×812 and 1280×800:
    - in one of the four chats, sends a new question and sees the demo reply name it; retries it; reopens the chat and scrolls to the first and last message;
    - in an Orbit chat, exports it and confirms the first and last message are present;
    - checks the "older messages" notice, the error state when the network is cut while opening, and signed-out reopen.

    Accessibility: no UI change is expected. If any text changes, labels, keyboard and focus are checked. Tester report: `docs/reviews/claude-happy-thompson-f89dc0-tester.md`.
19. **Handoff** `docs/handoffs/2026-12-22-chat-history-1000-rows.md` (or the dated name the updater picks) from `TEMPLATE.md`, noting the conflict with #174, the `file_chunks` follow-up, and that docs/ORBIT_MODE.md line 81 ("Reopened Orbit chats show the latest 100") stays true for the Orbit screen.
20. **PR description** at `docs/reviews/claude-happy-thompson-f89dc0-pr.md`, with no closing keywords for unrelated issues. It ends with auto-merge or the needs-human label per AGENTS.md (this one is needs-human, below).

## Safeguards (AGENTS.md)
- Secrets server-side: no change expected. Check that no key or client exposure was added.
- No student message content in logs: the new read and error paths log no content, only codes.
- Ownership and RLS: item 12.
- Reserve → call → reconcile: item 16. A wrong-question answer is a paid answer to the wrong message, and this fix removes that cost leak.
- No silent model substitution or history dropping, explicit incomplete states: items 1-11.
- Truthful citations: saved web results stay numbered and stable (item 6). `[S#]` handling is unchanged.
- Payments disabled: untouched.
- Config in `config/`: any page size or row bound is a named constant in `config/context.ts` (or reuses `ORBIT_TOOLS.historyRows` once #174 merges), not a literal scattered in the code. The page size must be ≤ 1,000.

## Design recommendation
- **Page through all rows (keyset by `seq`, owner-filtered, error at any page = error):**
  - `turn.ts:251` main history for the four chats. This keeps today's exact semantics: the summarizer folds every dropped row gradually (`MAX_PASSES`), retrieval sees every dropped row, and `summaryIncomplete` stays truthful. No gap logic is needed.
  - `app/api/conversations/[id]/route.ts:20` and `app/api/courses/[id]/quiz/route.ts:44`: display and export must be complete by definition.
  - Orbit tool turns may page too until #174 lands (#174 then replaces the Orbit branch with its bounded read and gap check).
- **Read newest-first with a small bound** (`order("seq",{ascending:false}).limit(n)`, owner-filtered):
  - `turn.ts:213` continue: the newest row plus the newest user row.
  - `turn.ts:225` retry/edit: the newest `kind = text`, `role = user` row, `limit(1)`.
  - `turn.ts:333` web results: the newest 3 user rows, reversed. This always contains the current question, and #174 does the same for Orbit.

  These only need the tail, and a bound is cheaper and can't hit the cap.
- **Why not a bounded newest-first main history read for the four chats in this PR?** It changes what the summary can cover and needs #174's gap check, which would duplicate #174 and widen the conflict. A later PR can move all paths to #174's bounded design once it's on main.
- Watch out: with a page size equal to the cap, a full page can't be told apart from a capped one. Stop on an empty page (keyset `gt("seq", last)`), not on a short one.

## Human review needed
- `lib/chat/turn.ts`: HUMAN REVIEW REQUIRED. It is on the paid-call path for all four chats and Orbit tool turns (context transfer and cost accounting). A second-model review is required before merge (AGENTS.md). Expect the needs-human label, not auto-merge.
- `app/api/conversations/[id]/route.ts`, `app/api/courses/[id]/quiz/route.ts`: read-only display routes. No paid call. Not human-gated by themselves.
- No auth/sign-up, billing/budget config, migrations or live paid model tests are expected. If the diff touches any of them, they are HUMAN REVIEW REQUIRED too. Live model tests are not allowed for this task.

## Rounds
