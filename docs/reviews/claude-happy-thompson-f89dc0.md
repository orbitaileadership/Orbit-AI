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

### Round 1 — 2026-12-22 — commit 54bdf9d (origin/main f54b7bd merged in as c351ba4)

**Verdict: CHANGES_REQUESTED** (one real defect). HUMAN REVIEW REQUIRED: `lib/chat/turn.ts` (paid-call path for the four chats and Orbit tool turns; context transfer). Second-model review required before merge.

Note: #174 merged into main before this round, so Orbit's tool-turn reads (bounded, newest first, gap check) are main's code. Items 2 and 7 are regression tests of main's behaviour here.

#### Problems (most serious first)
1. `app/chat/chat-app.tsx:131` with `lib/chat/turn.ts:241`. **Defect: the error text isn't true for Continue.** The four chats' Continue read now returns 503 `history_unavailable`. On main a failed read fell through to 400. The client shows the same `errorText` on every round of the tool loop (`chat-app.tsx:987`). So when a later round of a folder-tool reply fails, the student reads "this answer wasn't started and nothing was charged for it". In fact the reply was started, part of it is saved, and the earlier rounds were reserved and charged. Orbit already handles this case separately (`components/orbit-chat.tsx:541`). **Done looks like:** a refused Continue round shows text that is true for it. Either pick the text by round (first request vs a `run` continuation), or use one wording true for both, for example "Couldn't read this chat's earlier messages, so this step didn't run and wasn't charged. Your chat is saved; try again shortly." Cover it with a test, or with a tester check in the report. Fix the matching line in the PR description ("the student sees a clear message and nothing is charged") the same way.

#### Suggestions (not blocking)
- S1 `docs/reviews/claude-happy-thompson-f89dc0-pr.md`: add an explicit last line, "Merge: needs-human label, no auto-merge" (item 20).
- S2 `app/api/conversations/[id]/history-1000.test.ts`: item 8 also lists image URLs past row 1,000. The code maps every row the same way, so it is met by reading the code, but a one-line assertion with an `image_path` on row 1,800 would prove it.
- S3 (pre-existing, follow-up task, not this PR): `lib/chat/retrieval.ts:61` sends every unsent message id in one `.in("source_id", …)` and reads `context_embeddings` unbounded. Above about 1,000 ids that likely fails on URL length or the row cap, and retrieval quietly returns nothing. Main already passed up to 1,000 ids; this PR passes all of them. Same class of bug as the `file_chunks` follow-up.
- S4: a four-chat turn now makes ceil(N/1,000)+1 sequential reads with no upper bound. That is fine at 2,200 rows. Measure it in staging for very long chats (already listed under "Not verified yet").

#### Rulings on the updater's two choices
- **Main four-chat history read without a `user_id` filter (`turn.ts:298`): accepted. Item 12 is met by RLS plus the owner check, recorded as an exception.** I confirmed the updater's claim in a scratch copy: passing `user.id` there fails `app/api/chat/route.test.ts` "names the reply on a summary call too", which seeds rows without `user_id`. The ways to meet both 12 and 15 are worse:
  - changing the fixture's `eq` default breaks "default unchanged" and weakens other tests;
  - a client-side post-filter that accepts rows with no `user_id` is test-shaped code.

  The protection is the same in practice. `requireAppUser` hands back the user-scoped cookie client (`lib/api.ts:12`), not the service role. The `"own messages"` policy is `using (user_id = auth.uid())` (`supabase/migrations/0001_core.sql:113-114`), the same condition the filter would add. The conversation is now owner-filtered first (`turn.ts:147`). Main had no filter on this read either. The `userId: null` option in `readAllMessages` would be unsafe with a service-role client. Its doc comment says so; keep it to this one call site.
- **Owner filter on the conversation load (`turn.ts:147`): accepted.** It backs up RLS, all main tests pass with it, and it makes the cross-student 404 test real (the fake isn't RLS-aware).

#### Pager (`lib/chat/history-pages.ts`)
- **Stops only on an empty page:** keyset on `gt("seq", last)`. A short page doesn't end the read. Proven by the 300-row-cap tests, in `history-pages.test.ts` and the conversations test.
- **An error on any page fails the whole read:** the result is `{data:null,error}`, never a partial list. Tested on page 2 (unit) and on pages 2 and 3 (route).
- **Duplicate rows dropped:** only rows with `seq > last` count, so a reply that repeats rows can't loop or duplicate. Tested.
- **Page size:** `min(pageRows, HISTORY_PAGE_ROWS)`, at least 1. `HISTORY_PAGE_ROWS = 1_000` lives in `config/context.ts`.
- **`seq` handling:** `seq` is bigint, which PostgREST returns as a JSON number, so the numeric comparisons hold.

#### Checklist
1. Met. `app/api/chat/history-1000.test.ts`, Anthropic and Google: the history ends with the follow-up, the newest answer and the newest question, and filler answer 499 (row 1,000) is not sent. The demo retry names the newest question.
2. Met (main's #174 code). `app/api/orbit/history-1000.test.ts`: a Run Python tool turn ends with the newest rows and `dropped: true`.
3. Met.
   - `meta.dropped` and `summaryIncomplete` are true.
   - `updateSummary.dropped` gets 2,201 rows minus those sent, contiguous from seq -10,000, and more than 1,000 of them.
   - Retrieval gets the same rows.
   - An existing `summary_upto` is passed on unchanged.
   - Every row is read, so the summary can't move past unread rows, and no gap logic is needed for the four chats.
4. Met. Retry re-answers the newest question and deletes only the failed reply (1,100 assistants left). Edit rewrites the newest question's row, and row 999 is untouched.
5. Met. Continue accepts the newest reply and refuses a reply past row 1,000 that isn't the newest (400).
6. Met. A follow-up uses the newest saved search, not the one on row 999. The newest 3 user rows give the same result as main's full read.
7. Met. On Orbit's plain path the lead answers after the newest question. Reopen returns `ORBIT.contextRows` with `olderMessages: true`.
8. Met by tests on the server side: all 2,200 rows in order, no duplicates, rows stored out of order, a cap below the page size, an attachment chip on row 1,800. Image URLs: by reading the code (S2). The tester's scroll check is under item 18.
9. Met by tests: md, txt and docx through `exportOrbitChat` fed the real GET contain the first, the middle and the last message. The tester's download is under item 18.
10. Met. Quiz reopen returns all 2,200 messages in order without `seq` and with no foreign row. Another student gets 404.
11. Met. Page 2 or 3 failing gives 503 `history_unavailable`, with no reservation, no adapter call and no reply row. A retry keeps its old reply. The Continue and retry targets refuse a failed read. The GET gives 500 `load_failed`. The web-results read is `limit(3)`, so it can't be partial, and its error handling is unchanged. Problem 1 is about the client text, not the status.
12. Met, with the exception ruled above. Continue, retry and web results, both GETs and the conversation load are owner-filtered. Another student's chat gives 404 through POST and GET, and the foreign row is not returned. `route.ownership.test.ts` passes.
13. Met. The existing signed-out tests pass, and GET returning 401 is newly tested.
14. Met. Every main test passes unmodified, and a 40-row chat sends exactly the same history with no summary call.
15. Met. `git diff --stat origin/main...HEAD` modifies no existing `*.test.ts(x)` file; all 5 test files are new. `test/fake-supabase.ts` is a shared fixture, not a test: `honorLimit` is opt-in, the default still ignores `limit()`, and it only cuts selects. The checklist allowed exactly this.
16. Met by reading the diff. Every new read and 503 is before `materialFor`, the live checks and the first `reserve`. Reserve, call, reconcile, `parentRequestId`, retries and tool rounds are untouched. The financial and turn tests pass.
17. Met. The reviewer ran the four checks (below).
18. **Not verified yet.** It can't be met by tests:
    - rendering and scrolling 2,200 messages in `chat-app.tsx`;
    - a real download;
    - the network-cut and signed-out reopen at 375×812 and 1280×800.

    Local Supabase can't start in this session, and no tester report exists yet (`docs/reviews/claude-happy-thompson-f89dc0-tester.md` is absent). Record it as awaiting validation in the PR. The human approver either runs it in staging or explicitly accepts merging without it. No UI text change apart from the error string, so labels, keyboard and focus are not affected.
19. Met. `docs/handoffs/2026-12-22-history-1000.md` covers the merge overlap (now #173, since #174 merged), the `file_chunks` follow-up and `docs/ORBIT_MODE.md:81`. Add S3 as a follow-up.
20. Mostly met. There are no closing keywords and HUMAN REVIEW REQUIRED is stated. See S1 and Problem 1 for its wording.

#### Safeguards
- **Secrets:** no key or client exposure added. The new text is static.
- **Logs:** no new logging. The error responses carry only codes.
- **Ownership and RLS:** item 12.
- **Reserve, call, reconcile:** item 16.
- **No history dropped:** the whole history is now read. Refusals are explicit. Problem 1 is the one untruthful state.
- **Citations:** saved web results numbering is unchanged.
- **Payments:** untouched.
- **Config:** `HISTORY_PAGE_ROWS` is in `config/context.ts`.

#### Scope
15 files: the change (`lib/chat/history-pages.ts`, `lib/chat/turn.ts`, two GET routes, `config/context.ts`, one string in `app/chat/chat-app.tsx`), 5 new test files, the opt-in fixture option, and the review, handoff and PR files. No harness, screenshots, logs, dependencies or unrelated refactor. The size fits the task.

#### Checks run by the reviewer
All runs used `safe-env.sh` (`LIVE_MODELS=off`, provider keys unset, no paid calls), in `/home/user/Orbit-AI-hist` at 54bdf9d.
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 237 files and 2,940 tests passed, exit 0.
- `npm run build`: exit 0.
- Scratch copy with `user.id` passed at `turn.ts:298`: 1 failure, `app/api/chat/route.test.ts` "names the reply on a summary call too", which confirms the updater's claim.

Student-tester report: not provided this round.
