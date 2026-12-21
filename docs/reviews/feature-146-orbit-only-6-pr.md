Part of #146

## What students can now do

Ask Orbit to look something up ("Can you search the web for the library's hours?"), ask about the news or what's happening right now, paste a link, or ask a factual question about a recent year, and Orbit can search the web. One AI answers with numbered `[W#]` citations, the sources it used under the answer, and up to three Related questions to tap. In the Tools button, **Search the web** makes every question in that chat search first until it's turned off. Before sending, a short line says that search words go to Tavily and the results and the question go to the AI that answers. Plain study questions ("Explain binary search", "What is electric current?", "Help me plan this week") are unchanged and cost the same, and so are questions about the student's own or course material (notes, slides, lectures, essays, PDFs, the syllabus, a midterm, grades, a study group and similar: "Can you search my notes for the Krebs cycle?", "What was on my 2025 midterm?") unless they also say the web, online, the internet or Google, ask to find sources, or include a link. Some real web asks stay plain on purpose; the student can turn on **Search the web** by hand. If a search answer is cut off at its length limit, a **Continue** button shows under it (also after a reload); pressing it shows "Continue" in the chat and the same AI picks up where it stopped.

When something goes wrong, Orbit says so in plain words: the search failed or found nothing (and the answer isn't from a search), there wasn't room within the question's limit, the allowance is used up (with a link to Usage), the AI isn't available, or the answer didn't finish.

## What changed

The work comes in separate commits so the second reviewer can check each one (`docs/ORBIT_TOOLS_PLAN.md` section 3):

1. **The move** (`524e43c`). The four chats' turn engine moves from `app/api/chat/route.ts` to `lib/chat/turn.ts` with no behaviour change. The route keeps sign-in and request checks. Existing chat tests pass unedited.
2. **Two behaviour changes** (`cd31c21`). The reply ID is made before the first paid call and is attached (`parentRequestId`) to every reservation in the turn: answer, search, summary and older-message lookup. The reply row is still added where it was, so a refused turn leaves no empty reply. Retry and edit now reserve the answer **before** deleting the old reply or changing the question, so a refusal keeps both. New tests in `app/api/chat/route.test.ts`.
3. **The browser loop move** (`c483a7f`). The tool-round reader and search step move to `lib/chat/tool-loop.ts`, no behaviour change. The four chats' screen keeps its own outer loop (see `docs/ORBIT_TOOLS_PLAN.md`, "Where PR 6 differs").
4. **Orbit search** (this PR's main commit).
   - Routing: `lib/orbit/tool-route.ts` is one free rule (no AI call) that offers search only on clear intent: an explicit ask to search, look up, check online or find sources; a link; news, "latest", "today's" or "right now" about the world; or a recent year or date with a factual question. A bare "search", "current" or "this week" doesn't count. "Search the web" forces it. Decided in `app/api/orbit/route.ts` before the adaptive and all-four checks, so it works with adaptive Orbit on or off. Quiz chats stay on the plain path.
   - One AI: the first available of Grok 4.7, Claude Sonnet 5.5, GPT-6.1 Sol that supports the chosen thinking level (`ORBIT_TOOLS` in `config/orbit.ts`, an addition using existing model IDs). None available → refused with no paid call. A continuation stays on the same AI, never swapped.
   - Engine: `lib/chat/turn.ts` gets an Orbit policy: the 4,000-token answer cap, the student's thinking level, one 240-second deadline, the Orbit turn lease, no planner or votes, older-message lookup off (until PR 8). The reply is saved with `orbit_details` version `orbit-tools-v1` (`lib/orbit/details.ts`), its sources and status.
   - Money: `lib/orbit/tool-budget.ts` adds up the turn's ledger rows for this student, chat and reply. A finished call counts at its real cost, a pending or uncertain one at its reservation, a released one at nothing. Each round is checked against the existing $0.15 and 8-call limits, and a round that offers tools must leave room for a search and one more answer. Otherwise tools are withheld, older messages trimmed or a due summary skipped (each with a notice), or the turn is refused with `orbit_turn_budget` before the call. An unreadable ledger refuses the turn.
   - Search: once per question, on the server, through the existing Tavily path and its reserve → call → reconcile (US$0.008 per search, unchanged). The browser only passes the AI's request on; results it sends are ignored. Results are untrusted; invented `[W#]` numbers are stripped.
   - Screen: `components/orbit-chat.tsx`, `components/orbit-tools.tsx`, `components/orbit-vote-panel.tsx`: the Search the web item and chip, the privacy line, source cards and `[W#]` chips (existing components), Related questions (only on answers with web results), notices, a low-allowance warning, "This answer didn't finish" with Continue, copy and read-aloud without `[W#]`.
5. **Review round 1 fixes** (`48214f4`, `896835b`, `c567a65`, `3bd5f0b`, after merging `origin/main` in `c8ae2a2`):
   - The rule above was tightened to clear intent (tester bug 1).
   - An AI-requested search's results now go to the AI **once**, as the tool result; the system prompt keeps only the citation and Related instructions (`lib/chat/turn.ts`, `lib/chat/context.ts`). The search round's results get no more room than round 1 kept for them, so the answer can't be refused for budget after a paid search.
   - When the rule picked the search path but no search ran, the reply says so: demo mode or no search key → "This tool isn't available yet."; the AI chose not to search → "Orbit answered without searching the web." (new state `not_used`).
   - The streamed reply carries the same tool details it saves, so the "Answered by" / "Demo reply from" chip and "This answer didn't finish." show live, not only after a reload.
   - The chip's ×, "Open Usage" and "Continue" are at least 44px; turning Search the web off keeps focus in the message box.
   - "Continue" on a cut-off search answer stays with the same AI on the search path (no voting, no new search); it is refused if that AI is unavailable.
6. **Review round 2 fixes** (after merging `origin/main` `f34e9dc`, #160 and #161, in `0fa0540`):
   - Merge (`0fa0540`): #161 refuses a new chat in another student's (or a missing) course folder with 404. On this branch the four chats' new-chat code lives in `lib/chat/turn.ts`, so the check moved there, on the four chats' path only, before any insert or reservation; Orbit already checks its course in `app/api/orbit/route.ts`. #161's `app/api/chat/route.ownership.test.ts` and #160's tests pass unedited; `app/chat/chat-app.tsx` keeps both merged changes and this PR's `lib/chat/tool-loop.ts` move.
   - Rule (`ae6930b`, tester R2-1): a search or look-up ask aimed at the student's own notes, slides, lecture, readings, files, assignment, quiz, class, chapter or uploaded files stays plain unless the message also says the web, online or the internet. "Find sources for my essay…" still searches. "news" and "headlines" need a world subject (not "news article" or "news value"), "latest" must be about the world (not "the latest lecture slides"), and "right now" counts only inside a world question (not "I'm so stressed right now").
   - Length note after reload (`f39214e`, tester R2-2): the saved `orbit-tools-v1` details carry an optional `finishReason` ("length" or "unknown", a fixed list) on a cut-off reply; older records still parse. GET returns it inside `orbit_details` (no new column, no migration), and the screen falls back to it, so "This answer reached its length limit." and Continue show after a reload too.
   - Continue bubble (`382f17a`): the screen sends and shows just "Continue"; the server saves "Continue" as the student's message and, only after the Continue checks pass, gives the AI the full instruction as an unsaved system note. Other text with `continueReply` is refused. The Continue checks in `app/api/orbit/route.ts` are now their own `if`.
7. **Review round 3 fix** (tester R3-1): `lib/orbit/tool-route.ts` now uses one conservative study-context guard instead of a list of own-material patterns. Order: Search the web on → search; an explicit web word (web, online, internet, Google), the find-sources family, or a link → search; a message that mentions the student's own or course material (notes, slides, lecture, essay, paper, PDF, document, file, upload, syllabus, course outline, study guide, lab, textbook, reading, chapter, assignment, homework, problem set, quiz, midterm, exam, final, grade, mark, class, course but not "of course", tutorial, study group, prof/professor/TA/instructor, transcript) → plain; otherwise the earlier signals (search asks, world news/latest/right now, a recent date with a factual question) → search; else plain. Dates, "latest" and "right now" never override the guard. A link counts as explicit web because the plain path can't open one ("Summarize https://… for my class" searches). A web word (web, online, internet, Google) counts as explicit only together with an ask verb (search, look, find, check, or "google" used as a verb), so "Explain how the internet works" or "Is online learning effective?" stay plain while "Search my notes online…" and "google my professor's research paper" search. The guard list lives next to the rule with a comment saying why; the old own-material list is removed.
8. **Docs**: dated note in `docs/ORBIT_MODE.md`, the differences in `docs/ORBIT_TOOLS_PLAN.md`, the PR 6 section in `docs/handoffs/2026-12-19-orbit-only.md`.

No migration. No new dependency. No change to existing prices, limits, model IDs or fallbacks. The four chats behave as before apart from commit 2. They still send search results twice on an AI-requested search (as the tool result and in the system prompt), as on `main`; that is left for a separate fix and noted in the handoff.

## Cost per question (estimates, not measured)

From `docs/ORBIT_TOOLS_PLAN.md` section 7, using configured prices. No live measurement was made, and hidden thinking tokens are not included.

- Plain question: about $0.0107, unchanged (it doesn't take the tool path).
- Search chosen ("Search the web"): about $0.0272, about 2.6× a plain question.
- Search the AI decides on (two answer rounds): about $0.0346, about 3.2×.
- A tool turn skips the planner (saves about $0.0005).
- Worst case stays under the $0.15 per-question limit, which every round is checked against.

## How it was tested

Run locally on December 21, 2026 after the round 3 fix (`origin/main` still `f34e9dc`, already merged), through a wrapper that removes live keys and remote database settings:

- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: passed, 185 files, 1,982 tests, plus 1 expected failure already on `main` (the `it.fails` audit test in `components/sidebar-section.chat-audit.test.tsx`; #161 retired the other two)
- `npm run build`: passed
- All checks ran with live models off and no live keys. Every model and Tavily call in tests is mocked. No live model or search call was made.
- New tests: `lib/orbit/tool-route.test.ts`, `lib/orbit/tool-budget.test.ts`, `lib/orbit/tool-details.test.ts`, `app/api/orbit/tools-route.test.ts` (forced and offered search, one search per question, Tavily error, timeout, no results, no key, demo, budget skip and refusal, unreadable ledger, partial at length limit, continuation replay and wrong-call refusals, lease release and busy, no logging of questions, signed-out, other student's chat and reply, sources on GET for the owner only; round 1 added: "Explain binary search" stays plain, results sent exactly once, round 2 within round 1's room with long results, streamed details match saved ones, demo and no-key notes on rule-routed questions, the AI choosing not to search, Stop with and without usage, a slow search past the deadline, the chosen AI failing before start and mid-stream with no second AI, `[W9]` with one result, Continue on the same AI and its refusals, a waitlisted account, and the no-logging check on a failed search; round 2 added: GET after a length finish returns the saved reason, a finished reply saves none, Continue saves "Continue" while the model request carries the instruction, and other Continue text is refused), `lib/orbit/tool-route-student.test.ts` (the tester's student questions, all three rounds, passing unedited; round 3 added the study-context, of-course, explicit-web-with-study-noun and link cases to `lib/orbit/tool-route.test.ts`), `components/orbit-search.test.tsx`, `lib/chat/tool-loop.test.ts`, new cases in `app/api/chat/route.test.ts`.
- Phone (375×812) and desktop (1280×800), light and dark, by the student-tester at `a4921a6` (`docs/reviews/feature-146-orbit-only-6-tester.md`), in demo mode with synthetic accounts and local Supabase. Passed: plain questions on the voting path, the privacy line naming Tavily and Grok 4.7, Search the web item, chip and keyboard use, out-of-allowance with Usage link, signed out, another student's chat (404), offline, Stop and reload, the four chats' search, retry and edit, long input, no sideways scroll, 16px text and 4.5:1 contrast. It found 4 bugs, all fixed in round 1: plain questions such as "Explain binary search" and the Plan my week starter took the search path; the live reply had no chip and said "[Incomplete answer]" until a reload; no note when the rule chose search but none ran; the × and "Open Usage" were under 44px and focus was lost after turning search off. Tester round 2 at `8bc3e19` confirmed those four fixed (chip and "didn't finish" live and after reload, the notes, 44px targets and focus, Continue on the same AI) and found 2 more: questions about the student's own notes and everyday "right now" / "latest" / "news" still took the search path (R2-1), and the length note and Continue disappeared after a reload (R2-2). Tester round 3 at `c3a0b79` confirmed both fixed (and #161's folder 404 in all chats) and found one more: other words for the student's own work ("the slides", "my essay", "my PDF", "my 2025 midterm", "the March 3, 2026 lecture", "the latest version of the syllabus") still took the search path (R3-1, 11 cases). Fixed in round 3 by the study-context guard and covered by the tester's unedited tests; not re-checked in the browser yet.

## Reviewer

Round 1 at `262543c`: CHANGES_REQUESTED (6 blocking problems, 2 suggestions), all addressed in round 1. Round 2 at `03ac2de`: CHANGES_REQUESTED (4 required, 1 suggestion: the rule, the `origin/main` merge with #161's check, the saved finish reason, the Continue bubble, and splitting the Continue checks), all addressed in round 2. Round 3 at `5805579`: CHANGES_REQUESTED (1 required: the conservative study-context rule; 1 suggestion: count a link as explicit web, which the feature session adopted), addressed in round 3; round 4 verdict pending. HUMAN REVIEW REQUIRED whatever the later verdict. Review file: `docs/reviews/feature-146-orbit-only-6.md`.

## HUMAN REVIEW REQUIRED

- **Paid calls and cost accounting.** New paid search calls in Orbit, answer rounds across requests, and the $0.15 turn check read from the ledger (`lib/orbit/tool-budget.ts`, `lib/chat/turn.ts`). Please check that every call goes through reserve → call → reconcile and that a turn can't pass $0.15 or 8 calls.
- **Retry and edit order** in the four chats (commit 2): they now reserve before deleting.
- **Round 1 money changes:** the search round's input is capped at the room round 1 kept (`lib/chat/turn.ts`), and "Continue" (`continueReply` in `app/api/orbit/route.ts`) starts a new paid tool turn on the saved AI. Please check both.
- **Folder ownership after the merge:** #161's 404 for another student's folder now runs in `lib/chat/turn.ts` (the four chats' new-chat path) instead of `app/api/chat/route.ts`, because the engine moved. Its tests pass unedited; please confirm the placement.
- **Second-model review** required before merge (cost accounting and context transfer). Each engine commit is meant to be read on its own.
- **Privacy:** search words go to Tavily. The public privacy page doesn't name Tavily (it didn't for the four chats either). Jake should decide on that wording.
- The summary check before a tool turn is an estimate of the most a summary can reserve, not the summary's own reservation. Its real cost still counts afterwards.

## Not verified yet

- A real Tavily search, real answer quality and real costs (no live tests allowed in this PR).
- Staging and production, real phones, a screen reader.
- The round 3 rule in a browser (covered by unit tests only so far; tester to re-run R3-1 at both sizes).
- Next step: tester and reviewer round 4, second-model review, then the PR opens with `needs-human` and Noah or Jake approves in Slack.

## Rollback

Revert the PR. No database change. Saved search replies stay readable (older code ignores unknown `orbit_details`).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
