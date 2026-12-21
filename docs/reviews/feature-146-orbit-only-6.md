# Review: feature/146-orbit-only-6 (#146 PR 6)

## Goal

A student who asks Orbit about something recent or checkable ("What's new with the library hours this week?") gets an answer built from real web results, with source cards, numbered `[W#]` chips and Related questions, instead of being told Orbit can't browse. Plain questions stay on today's cheaper Orbit path, and every paid call (AI and search) stays inside the existing $0.15 per-question limit. **Priority: P1** (essential student experience in the Orbit-only direction; it also touches P0 areas: budget reservation, context integrity and error states).

**This PR is risky.** It adds paid calls to Orbit (Tavily search and tool rounds) and changes cost accounting. It ends with the `needs-human` label and Slack approval, never auto-merge.

Part of #146. Baseline: `origin/main` at `d2607f7` (PRs 1, 2, 3, 4a and 5 merged). Design source: `docs/ORBIT_TOOLS_PLAN.md` sections 3, 4, 5, 6, 7, 8, 10, 11 and 12, and Noah's December 20 answers on #146 (all five "yes"). The ones that matter here:

- **(1)** Orbit counts each finished tool round at its real cost. The $0.15 limit per question stays.
- **(5)** One free rule on the server decides when to offer search. Students can also use the Tools button ("Search the web").
- Choices already made: a question that needs a tool goes to one AI with no voting or planner (Grok 4.7 usually). `/api/chat` and `/api/orbit` share one chat engine (`lib/chat/turn.ts`) instead of two tool systems.

State checked on December 21, 2026: #143 is still open and `lib/orbit/direct-context.ts` was last changed by #118, so that file must not be edited in this PR. No pull requests were open (so nothing from #145 or PR 4b/11 overlaps yet). PR 4b (`/home/user/Orbit-AI-4b`, plugins, settings, dialogs) and PR 11 (`/home/user/Orbit-AI-11`, login/sign-up) are in progress in other worktrees.

## In scope

The three separate commits that `docs/ORBIT_TOOLS_PLAN.md` section 3 asks for, then the Orbit search work:

1. **The move.** `app/api/chat/route.ts`'s turn body moves to `lib/chat/turn.ts` (`runChatTurn({ user, supabase, request, input, policy })`) with no behaviour change. `app/api/chat/route.ts` keeps sign-in, request checks and "a chat uses its own AI".
2. **Two tested behaviour changes in the engine.** (a) The reply ID is generated before the first paid call and carried on every reservation as `parentRequestId`; the reply row is still inserted where it is today. (b) Retry and edit check the allowance and reserve **before** deleting the old reply.
3. **The browser loop move.** The tool-continuation loop from `app/chat/chat-app.tsx` (search step only) moves to `lib/chat/tool-loop.ts`, with no behaviour change for the four chats.
4. Then, for Orbit:
   - `lib/orbit/tool-route.ts` (new): one pure function. Plain turn or search tool turn, and which AI answers (Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol, using IDs already in `config/`).
   - `lib/orbit/tool-budget.ts` (new): this turn's cost so far from the ledger, and whether tools plus the final answer fit in $0.15.
   - `config/orbit.ts`: additive only, e.g. the tool-turn AI order and any new flag, referencing existing model IDs.
   - `app/api/orbit/route.ts`: plain turns unchanged; tool turns go to `runChatTurn` with an Orbit policy (chosen AI, thinking level, 4,000-token answer cap, $0.15 check, one deadline, memory rule, how to save the Orbit reply). GET returns saved sources for the owner.
   - `lib/orbit/details.ts`: a new small Orbit details version for tool turns (AI, tools, any calls it waits for), which older screens ignore.
   - `components/orbit-chat.tsx`, `components/orbit-tools.tsx`: "Search the web" in PR 3's Tools button, source cards, `[W#]` chips with popover, Related questions, search activity/notices, low-allowance warning, privacy line. Reuse the four chats' existing components (extract shared pieces from `app/chat/chat-app.tsx` only where needed to reuse them).
   - Tests: `app/api/chat/route.test.ts` (existing, plus new cases for the two behaviour changes), `lib/orbit/tool-route.test.ts`, `lib/orbit/tool-budget.test.ts`, `lib/chat/tool-loop.test.ts`, `app/api/orbit/tools-route.test.ts` (new), component tests for the new Orbit UI.
   - `docs/ORBIT_MODE.md`: a short dated note on tool turns and search. `docs/ORBIT_TOOLS_PLAN.md` only if the built design differs, with the reason.
   - Review, tester report, handoff (`docs/handoffs/<date>-orbit-only.md`) and PR description (`docs/reviews/feature-146-orbit-only-6-pr.md`).

## Out of scope

- Images, paste/drag, files without text, scanned PDFs, full documents, `[S#]`, course-only (PR 7). Python, plugins, folder, Wolfram, @mention, skills, YouTube, study modes (PR 8). Create image, dictation, voice (PR 9). Removing the four chats (PR 10).
- `lib/orbit/direct-context.ts` (waits for #143). The adaptive planner, voting, specialist and plain-answer code paths in `lib/orbit/` (they must behave exactly as today).
- Any change to prices, allowances, limits, model IDs, fallbacks or existing flags in `config/` (`config/models.ts`, `config/economics.ts`, `config/search.ts`, `config/context.ts`, `config/thinking.ts`, existing keys in `config/orbit.ts`). `config/economics.ts` must not be in the diff.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup` (PR 11). Plugins, settings and dialogs screens (PR 4b). `lib/plugins/*`, `lib/folder/*` (PR 8 / #145).
- `supabase/migrations` (the plan needs no migration: sources, web results and Orbit details already have columns). Any `lib/billing/*` change beyond what the ledger read strictly needs (and if one is needed, it is HUMAN REVIEW REQUIRED).
- `docs/CURRENT_STATE.md`, `docs/DECISIONS.md` (feature PRs don't edit them). The public privacy page (it doesn't name Tavily today for the four chats either; note it under "Next action" in the handoff).
- New dependencies, new outside services (Tavily is already used by the four chats), live model or live search calls.

## Done checklist

"Tool turn" means an Orbit question the server sends to one AI with search offered or forced. "Mocked" means fake provider and fake Tavily replies; no test or tester check may call a live model or live search (`LIVE_MODELS=off`; live tests are **not allowed** for this PR). Browser checks use synthetic accounts and local Supabase.

### Engine move (commits 1–3)

1. **The move changes nothing.** Commit 1 moves the turn body to `lib/chat/turn.ts`; every existing test in `app/api/chat/route.test.ts` passes **unedited** at that commit. *Proof:* reviewer checks out commit 1 and runs `npm test -- app/api/chat` (or reads CI on it); `git diff <commit1>^ <commit1> -- '*.test.ts'` is empty.
2. **Early reply ID.** The server generates the reply ID before the first paid call; every reservation in the turn (search, summary, older-message lookup, answer, each tool round) carries it as `parentRequestId`. A refused turn (budget, paused, provider unavailable) leaves no empty reply row. *Proof:* new route tests assert `parentRequestId` on every mocked `reserve` call and no assistant row after a refused turn.
3. **Retry/edit reserve before delete.** Retry and edit check the allowance and reserve the answer before deleting the old reply. Out of allowance: refused, old reply still there. *Proof:* route test for retry and edit with a budget refusal; old reply row unchanged.
4. **Browser loop move.** Commit 3 moves the search continuation step into `lib/chat/tool-loop.ts`; the four chats' search continuation behaves as before. *Proof:* `lib/chat/tool-loop.test.ts`; existing chat tests pass; tester runs one mocked search in a four-AI chat.
5. **Four chats' web search unchanged.** Old chats keep "Always search first", automatic search, sources, `[W#]` and Related exactly as on `main`, apart from items 2 and 3. Their policy changes nothing (still 8,000 output tokens, existing tools). *Proof:* existing chat tests pass; diff read of the four-chat policy; tester repeats one search answer and reloads an old chat with saved sources.

### When search is offered, and which AI answers

6. **One free rule on the server.** `lib/orbit/tool-route.ts` is a pure function with no AI call. It offers search only on clear intent: an explicit ask to search, look up or check online, or to find sources ("look this up", "search the web for…", "check online", "find sources"); a link; news, "latest", "today's" or "right now" about the world; or a recent date or year together with a factual question. A bare "search", "current" or "this week" does not trigger it. Plain study questions ("Explain photosynthesis", "Explain binary search", "What is electric current?", "Fix my thesis sentence") and Orbit's own "Plan my week" starter stay on today's plain/adaptive path with no search cost. Missing some questions that would have benefited is accepted (Noah, December 20, answer 5); the Tools button's "Search the web" covers them. *(Wording tightened in round 1, from tester bug 1.)* *Proof:* `lib/orbit/tool-route.test.ts` with a table of matching and non-matching questions, and `lib/orbit/tool-route-student.test.ts` passing; route test that a plain question makes no Tavily call and no `runChatTurn` call.
7. **"Search the web" forces it.** The Tools button has a "Search the web" item that, when on, makes every question in that chat search first (like "Always search first"), until turned off. It is shown on, with a visible chip or state, and is sent to the server; the server decides, not the browser. *Proof:* component test for the item and its state; route test that `web: true` forces the search; tester keeps asking in one chat with it on.
8. **One AI, chosen before any paid call.** A tool turn goes to the first available AI in the configured order (Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol), using adaptive Orbit's strict availability check, with no planner, voting or specialist. It works with `ORBIT_ADAPTIVE_ENABLED` on and off, and doesn't need all four AIs available. The saved reply names the AI that actually answered. *Proof:* route tests with adaptive on and off, and with Grok unavailable (goes to Sonnet); no `orbit_plan`/`orbit_vote` reservation on a tool turn.
9. **No silent substitution.** If no listed AI is available: nothing is sent or charged, the student sees "That tool isn't available right now." If the chosen AI fails after the call starts, the turn fails and no other AI is called. *Proof:* route tests (all unavailable; chosen AI fails mid-stream) assert no second provider call and no charge for the refused case.
10. **Thinking level honoured** on tool turns; answers capped at Orbit's 4,000 tokens (not the engine's 8,000). *Proof:* route test inspects the mocked provider request for effort and max output tokens.

### Paid calls and the $0.15 limit (HUMAN REVIEW REQUIRED)

11. **Reserve → call → reconcile for every paid call.** Each AI round, the Tavily search, any summary and any older-message lookup reserves first, calls, then settles: real cost on success, released on a provider refusal before start (401/403/404/429), uncertain (full reservation) on timeout, cut-off or unknown. Retries and tool rounds included. Search keeps operation `search` and $0.008 from `config/search.ts`. *Proof:* route tests assert reserve-before-call and one settle per reserve for success, failure and Stop; reviewer reads every new provider/Tavily call site.
12. **No double purchase.** One search per question: its ledger ID comes from the question (as `chat:278-279` does), so a resend, retry of the same round or race can't buy it again. Each round's ledger ID comes from the reply ID and round number, so a replayed round is refused by the ledger. *Proof:* route test sends the same continuation twice: one Tavily call, one search reservation.
13. **The limit across rounds (Noah's decision 1).** Before each paid call, `tool-budget.ts` adds up this student's ledger rows for the chat and reply ID: a **finished** (settled) round counts at its real cost; a pending or uncertain call counts at its reservation. If the ledger can't be read, the call is refused. All rounds share one $0.15 (`ADAPTIVE_ORBIT.reservationBudgetMicros`) and one 8-call limit (`maxCalls`). *Proof:* `lib/orbit/tool-budget.test.ts`: settled at real cost, pending/uncertain at reservation, unreadable ledger refused, ninth call refused, over $0.15 refused.
14. **Final answer always fits.** Before round 1 and every later round, the server checks: cost so far + this call at its real size + a possible search ($0.008) + a final answer on the same AI at this call's size plus the most results can still add. If over $0.15 it, in order, sends fewer older messages (tells the student and the AI), skips a due summary (tells both), then withholds search ("There wasn't room to use tools on this question."). If even one answer doesn't fit, the question is refused before any charge. *Proof:* tool-budget and route tests for each step, including a large first request on Sonnet (tools withheld, answer finishes).
15. **Search results sent once**, not twice as in `chat:312-317`/`chat:341` today, and within the 10,000-token tool-result limit in `config/context.ts`; when shortened, the existing code does it and the AI and student are told. *Proof:* route test inspects the mocked answer request.
16. **One deadline per server request** (240 s, `config/orbit.ts`) shared by search, summary, lookup and answer, leaving time to save, settle and give back the lease. *Proof:* route test with a slow mocked search: the turn stops, cost is still settled, lease released.
17. **Lease.** A tool turn takes the student's Orbit lease and gives it back each round, including on error and Stop; a concurrent turn gets the existing busy response. *Proof:* route tests.
18. **No config value changes.** No price, allowance, limit, model ID, fallback or existing flag in `config/` changes. Anything new (tool-turn AI order, a flag) is added in `config/orbit.ts` and uses existing IDs. *Proof:* reviewer reads `git diff main...HEAD -- config/`; it is additive only; `config/models.test.ts` and `config/orbit.test.ts` pass.
19. **Expected cost per question stated.** The PR description states the expected effect, from `docs/ORBIT_TOOLS_PLAN.md` section 7 and labelled as estimates: plain questions unchanged (about $0.0107); search chosen about $0.0272 (2.6×); AI-decided search about $0.0346 (3.2×); a tool turn skips the planner (about $0.0005); worst case stays under $0.15; hidden thinking tokens not included; no live measurement. *Proof:* reviewer reads `docs/reviews/feature-146-orbit-only-6-pr.md`.
20. **Low-allowance warning.** When the remaining allowance is low for a tool turn, Orbit shows the same kind of warning the four chats show, before sending. *Proof:* component test; tester with a synthetic low balance.

### Rounds and continuations

21. **A search the AI asked for completes.** When the AI requests `web_search`, the browser passes the request on, the server runs the search (never accepting browser-supplied results) and the answer finishes. *Proof:* `lib/chat/tool-loop.test.ts` and route test with a mocked tool-call round.
22. **Continuations are checked.** The chat must belong to the student; the reply must be the newest, from the same AI, and still waiting; the results must match the calls the AI asked for. Refused: a replayed round, a finished or stopped reply, a call the AI never asked for, a second search. Round number and cost come from the ledger, never from the browser. *Proof:* route tests for each refusal.
23. **Saved as partial between rounds.** After each round the reply is saved "partial" with Orbit details marked waiting. A closed tab leaves it partial and it shows "This answer didn't finish." Continue sends a new turn with a new reply ID and its own $0.15. *Proof:* route test; tester closes the tab mid-turn and reopens.

### Truthful citations and saved sources

24. **Only real sources.** Source cards and `[W#]` numbers come only from results Tavily actually returned for this turn (or the saved search the turn reuses). A `[W#]` with no matching source is removed or not rendered as a link; no source is invented from model text. *Proof:* route/unit test where the mocked answer cites `[W9]` with 3 results: no `[W9]` chip, no card.
25. **Sources saved and reloaded.** The question's `web_results` and the reply's sources are saved; Orbit GET returns them only to the owner; after a reload the cards, chips and Related questions are the same. Old Orbit chats with no sources render exactly as before. *Proof:* route test of GET; tester reloads.
26. **Related questions.** Shown only on answers with web results, parsed from the existing `[[related: …]]` marker (`lib/chat/related.ts`), at most 3, plain text, hidden from copy/export/read-aloud and model history. Tapping one sends it as a new question. No extra AI call to make them. *Proof:* component test; route test that history sent to the model has no marker.
27. **Orbit details.** Tool turns save a new details version (AI, tools, waiting calls). `readOrbitDetails` returns it for new screens and older versions still parse; malformed records return null. *Proof:* unit test in `lib/orbit/`.

### Failure and empty states (tests for success, failure and running out of allowance)

28. **Search fails** (Tavily error, timeout, unreachable): settled per the existing rule, the failure remembered so a later round can't buy another search, and the answer says plainly it couldn't search and marks what it says as not from a search. The UI shows "That tool didn't work. Orbit answered without it." *Proof:* route test with a mocked Tavily 500 and a timeout.
29. **Search finds nothing:** the answer says so; no cards, no chips. *Proof:* route test with an empty result list.
30. **Search not set up** (no `TAVILY_API_KEY`) or demo mode: no Tavily call, no search charge, and the reply says search isn't available. *Proof:* route test.
31. **AI provider fails** (before start and mid-stream): the reply is saved partial or failed, never complete; the loading state ends; the student sees "Orbit couldn't finish. Try again." *Proof:* route tests; tester with a mocked failure.
32. **Out of allowance:** before search, refused with no Tavily call; before the answer, refused with no model call; the student sees "You've used your AI allowance for now." with a link to Usage, and the typed message is kept. *Proof:* route tests for both points; component test for the message.
33. **Stop** partway: the call is drained and settled at real cost if reported, otherwise uncertain; the reply is not marked complete. *Proof:* route test; tester presses Stop.
34. **Cut-off answer** (hit 4,000 tokens) shows as incomplete, with Continue. *Proof:* route test with a mocked `length` finish.

### Access, isolation and privacy

35. **Signed out: 401.** `/api/orbit` POST and GET (and `/api/chat`) return 401 with no provider, Tavily or ledger call. In the UI the student sees "Please sign in again." and the typed message is kept. *Proof:* route tests; tester signs out mid-chat.
36. **Eligibility and early access** still enforced on the server for tool turns (waitlisted or ineligible account refused before any paid call). *Proof:* existing `app/api/orbit/student-access.test.ts` passes; one new case for a tool turn.
37. **Another student's data.** Another student's conversation ID, reply ID (continuation), or saved sources are refused (404/403) with no paid call and no data returned. *Proof:* route tests with two synthetic users.
38. **Disclosure.** When search is on, or the rule may offer it, the composer area says that the search words go to the search provider and the question and results go to the one AI that answers, naming the server-chosen AI, e.g. "Search words go to Tavily. The results and your question go to Grok (xAI)." The existing "Orbit can make mistakes…" line stays. *Proof:* component test; tester screenshot.
39. **Search query is public-only.** The search query is the student's question (or the AI's requested query), never saved memories, profile, file passages or account IDs; web page text is treated as untrusted data in the prompt. *Proof:* route test inspects the mocked Tavily body; reviewer reads the prompt.
40. **No student content in logs.** No message text, search query, result text, URLs from results or reply text in `console.*` or ledger metadata; errors log codes only. *Proof:* reviewer greps the diff for `console.` and metadata fields; route test spies on `console` during a failed search.
41. **Keys server-side.** `TAVILY_API_KEY` and provider keys are read only in server code; nothing new in client bundles. *Proof:* reviewer greps client components; `npm run build` output.

### New UI (phone 375×812 and desktop 1280×800, light and dark)

42. **16px minimum** for all new text (Tools item, chips, popover, cards, Related, notices); no new sub-1rem sizes; `app/design-tokens.test.ts` passes. *Proof:* guard test; tester computed-style sweep.
43. **Contrast at least 4.5:1** for all new text in light and dark, colours from `app/globals.css` tokens and `components/brand.tsx` only. *Proof:* tester measurement; reviewer greps the diff for raw hex, `rgb(` and Tailwind palette colours.
44. **375px layout.** No sideways scroll (`scrollWidth <= clientWidth`), cards wrap or scroll inside their own row, the popover stays on screen, touch targets at least 44px. Desktop lays out cleanly. *Proof:* tester screenshots at both sizes and modes.
45. **Keyboard and labels.** "Search the web" toggles by keyboard and announces its state; `[W#]` chips open their popover by keyboard, Escape closes it and focus returns; Related questions are buttons with readable names; search progress and failures are announced (live region). *Proof:* component tests; tester keyboard-only pass.

### Scope and checks

46. **Scope.** Every file in `git diff --stat main...HEAD` is listed under In scope or is a test for it. `lib/orbit/direct-context.ts`, `config/economics.ts`, `supabase/migrations`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, plugin/folder code and PR 4b's screens are untouched. No harnesses, screenshots, logs, temporary configs or new dependencies (`package.json`/`package-lock.json` unchanged). *Proof:* reviewer reads the diff stat and every file.
47. **Checks pass:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. *Proof:* reviewer re-runs them (using the safe-env wrapper) and pastes results.
48. **Tester report** at `docs/reviews/feature-146-orbit-only-6-tester.md` shows a mocked search answer, the failure, no-result, out-of-allowance, signed-out, Stop and reload cases on phone and desktop, with no open bugs. *Proof:* the report.

## Safeguards that apply (AGENTS.md)

- **Server-side secrets:** Tavily and provider keys stay on the server (items 30, 41).
- **No student message content in logs** (item 40).
- **Ownership and RLS:** chat, reply, continuation and sources checked against the signed-in student (items 22, 25, 37). Eligibility and early access on the server (item 36).
- **Reserve → call → reconcile** for every model and search call, including retries and tool rounds, inside the $0.15 and 8-call limits (items 11–17).
- **No silent model substitution or dropped history:** one AI chosen before any call, no swap after; older messages dropped only with a notice (items 8, 9, 14).
- **Truthful citations and explicit incomplete states** (items 24–34).
- **Payments disabled:** `config/economics.ts` and `paymentsEnabled` untouched (item 46).
- **Config values in `config/`:** no existing value changes; new ones live in `config/orbit.ts` (item 18).
- **Design tokens and branding** (items 42–44).
- **Orbit Mode rules** in `docs/ORBIT_MODE.md`: plain path, admission, lease, partial states and demo labelling unchanged.
- **No live paid calls:** live model and live search tests are not allowed for this PR.

## Human review needed

- **HUMAN REVIEW REQUIRED:** new paid calls in Orbit: Tavily search and AI tool rounds through `runChatTurn` (`lib/chat/turn.ts`, `app/api/orbit/route.ts`).
- **HUMAN REVIEW REQUIRED:** budget and cost accounting: `lib/orbit/tool-budget.ts` (ledger sums, finished rounds at real cost, the $0.15 and 8-call checks, final-answer headroom), and any `lib/billing/*` change.
- **HUMAN REVIEW REQUIRED:** the engine's reservation changes that also affect the four live chats: early reply ID on every reservation, and retry/edit reserving before delete (`lib/chat/turn.ts`, `app/api/chat/route.ts`).
- **HUMAN REVIEW REQUIRED:** the PR's stated cost-per-question effect (item 19).
- **Second-model review required** before merge (AGENTS.md: cost accounting and context transfer; `docs/ORBIT_TOOLS_PLAN.md` section 12). Each of the three engine commits should be reviewable on its own.
- No migration and no auth/sign-up change are expected. If either appears, it is HUMAN REVIEW REQUIRED and, for a migration, it must be applied to production before merge.
- This PR ends with the `needs-human` label and the Slack approval; it does not turn on auto-merge. Commits pushed after the Slack post need a person to merge on GitHub.

## Rounds

| Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|
| 2026-12-21 | Round 0 (baseline `d2607f7`) | Checklist written | None yet | None (no code) |
| 2026-12-21 | Round 1 (`262543c`) | CHANGES_REQUESTED (and HUMAN REVIEW REQUIRED at the end) | 6 blocking, 2 suggestions (below) | lint pass, typecheck pass, test 1 file / 5 tests failing (tester's), build pass; commit 1 `app/api/chat` tests pass at `524e43c` |
| 2026-12-21 | Round 2 (`03ac2de`) | CHANGES_REQUESTED (and HUMAN REVIEW REQUIRED at the end) | 4 required, 1 suggestion (below) | lint pass, typecheck pass, test 1 file / 7 tests failing (tester's round 2 block), build pass |
| 2026-12-21 | Round 3 (`5805579`) | CHANGES_REQUESTED (and HUMAN REVIEW REQUIRED at the end) | 1 required, 1 suggestion (below) | lint pass, typecheck pass, test 1 file / 11 tests failing (tester's round 3 block), build pass |
| 2026-12-21 | Round 4 (`7a8d9f7`) | CHANGES_REQUESTED (and HUMAN REVIEW REQUIRED at the end) | 4 required, 1 suggestion (below) | lint pass, typecheck pass, test 1 file / 6 tests failing (tester's round 7 R7-2 block), build pass |

### Round 1 — 2026-12-21, HEAD `262543c`

**Verdict: CHANGES_REQUESTED.** Whatever the next verdict, this PR is **HUMAN REVIEW REQUIRED** (new paid Tavily and AI tool-round calls in Orbit; cost accounting in `lib/orbit/tool-budget.ts` and `lib/chat/turn.ts`; the reserve-before-delete change for the four live chats in `lib/chat/turn.ts`). It also needs the second-model review before merge, then `needs-human` and Slack approval, never auto-merge.

Compared against the merge base `d2607f7` (`origin/main` has moved on). Commits: `524e43c` (move), `cd31c21` (reply ID and retry/edit order), `c483a7f` (browser loop move), `085ced5` (Orbit search), `a4921a6` (docs), `262543c` (tester report and failing test).

#### Checks I ran (safe-env wrapper: live models, provider keys, Tavily key and remote Supabase removed)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: **failed**, 1 of 179 files: 1,795 passed, 5 expected failures, 5 failing, all in `lib/orbit/tool-route-student.test.ts` (tester bug 1). Every other file passed.
- `npm run build`: passed (exit 0).
- Commit 1 on its own: in a temporary worktree at `524e43c`, `npx vitest run app/api/chat` passed 85 of 85. `git diff 524e43c^ 524e43c -- '*.test.ts' '*.test.tsx'` is empty.

#### Scope (`git diff --stat d2607f7...HEAD`, 29 files)

Every file is the change, its tests, or the review, tester, handoff and PR description files. No harnesses, screenshots, logs or temporary configs. `package.json`/`package-lock.json`, `supabase/migrations`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `config/economics.ts`, `lib/orbit/direct-context.ts`, `lib/plugins/*` and `lib/folder/*` are untouched. `config/` changes only by adding `ORBIT_TOOLS` to `config/orbit.ts` with existing model IDs. `lib/chat/retrieval.ts` and `lib/chat/summary.ts` only gain an optional `parentRequestId` on their reservation metadata.

#### Problems (most serious first)

Blocking:

1. `lib/orbit/tool-route.ts:12-14` — the free rule sends ordinary study questions to the paid tool path: `ASK` matches a bare `search`, `RECENT` matches `current`, `this week` and any four-digit year. "Explain binary search", "What is electric current?" and Orbit's own "Plan my week" starter become search tool turns (tester bug 1, confirmed by `lib/orbit/tool-route-student.test.ts` failing 5 of 5). Live, that is the 2.6–3.2× cost, a possible Tavily search and no voting for plain questions. **I agree with the feature session's decision.** Done looks like: the rule triggers only on clear intent, as item 6 now says (explicit ask to search, look up or check online, or find sources; a URL; news, latest, today's or right now about the world; a recent date or year with a factual question), and bare "search", "current" and "this week" don't trigger it. `lib/orbit/tool-route-student.test.ts` passes unchanged; `lib/orbit/tool-route.test.ts`'s matching and non-matching tables are updated to the new rule (keeping a link, "look this up", "search the web for…", "find sources", "latest news on…", "what's happening today", "right now", and a recent year with a factual question); a route test shows "Explain binary search" takes the plain path with no Tavily call and no tool turn.
2. `lib/chat/turn.ts:363-367` and `lib/chat/turn.ts:391` — on an AI-requested search (a continuation), the results go to the AI **twice**: as the tool result (`result.output = webBlock`) and again in the system prompt (`promptBase.web = webBlock` → `<web_results>` in `lib/chat/context.ts:154`). Item 15 is not met. It is also a cost-accounting gap: round 1's headroom (`toolHeadroom` in `lib/orbit/tool-budget.ts:62`, `turn.ts:545`) counts the results once, so round 2's real request can be bigger than the room round 1 kept, and round 2 can be refused with `orbit_turn_budget` after the search was already bought (item 14, "final answer always fits"). Done looks like: on Orbit tool turns the results are sent once (keep the citation instructions; send the numbered results either in the tool result or in the system prompt, not both), and the round-1 headroom matches what round 2 really sends. The four chats stay exactly as they are (their duplicate is out of scope here; note it in the handoff under "Next action"). Route test in `app/api/orbit/tools-route.test.ts`: after an AI-requested search, the mocked answer request (system plus history) contains the `[W1]` result block exactly once.
3. `components/orbit-chat.tsx:399` (tool-path `meta` handler) — a streamed tool-turn reply gets no `orbit_details`, so the "Demo reply from …"/"Answered by …" chip is missing and a stopped reply shows "[Incomplete answer]" until a reload shows "This answer didn't finish." (tester bug 2). **Agree.** Done looks like: the streamed reply carries tool details (from the server's `meta`, or built from `meta`'s model, demo flag and notices, then updated from `done`/`error`), so the chip and the incomplete-answer text are the same live and after a reload, including after Stop. Component test for the chip and for the partial text on a streamed reply.
4. `lib/chat/turn.ts:354` — when the rule (not "Search the web") chose the tool path and no search ran (demo mode, no `TAVILY_API_KEY`, or the AI chose not to search), the answer and the screen say nothing, although the privacy line before sending said search words go to Tavily (tester bug 3; item 30 says the reply says search isn't available in demo mode). **Agree.** Done looks like: a truthful note in each case: demo or no key → the same "isn't available" state and note as with "Search the web" on; live and the AI didn't search → a plain line such as "Orbit answered without searching the web." No source cards or `[W#]` chips in any of these. Route tests for the demo and no-key cases on a rule-routed question, and for the AI-didn't-search case.
5. `components/orbit-chat.tsx:481` and `components/orbit-chat.tsx:472` — the chip's "Turn off Search the web" × is 36×36 and "Open Usage" is 24px tall; after turning search off with the keyboard, focus drops to `<body>` (tester bug 4; item 44 asks for 44px targets, item 45 for keyboard use). **Agree.** Done looks like: both controls are at least 44×44 at 375px (e.g. `h-11 w-11`, `min-h-11` with padding, design tokens only), and turning search off moves focus to the message box (or the Tools button). The new "Continue" text button at `components/orbit-chat.tsx:592` should get the same 44px target. Component test that focus lands on the message box after the × is pressed.
6. Missing tests for checklist items that touch money or safety (`app/api/orbit/tools-route.test.ts`). The code paths look right on reading, but the checklist asks for route tests and none exist:
   - item 33, **Stop** on a tool turn: the request is aborted mid-stream; the answer round is settled at real cost when usage arrives (uncertain otherwise), the reply is not complete, and the lease is released;
   - item 16, **deadline**: a slow mocked search past the deadline; the search is settled (uncertain), no answer is reserved after the deadline, and the lease is released;
   - items 9 and 31, **the chosen AI fails** before start and mid-stream: no second provider is called, the reply is saved partial or failed, and an `error` event is sent;
   - item 24, a mocked answer citing `[W9]` with one result: no `[W9]` source is saved or returned;
   - item 36, a waitlisted account's tool turn is refused (403) before any reservation or Tavily call;
   - `tools-route.test.ts:236` ("never logs…") doesn't run a search: the question isn't sent with `web: true` and the mocked AI never asks, so the Tavily 500 is never reached. Send it with `web: true` so the failed-search path is the one checked.

Suggestions (not blocking):

7. `components/orbit-chat.tsx:592` — "Continue" on a cut-off tool answer sends "Continue your previous reply…", which the rule (especially once tightened) routes to the plain voting path, so a different AI may continue another AI's answer. Consider sending it with the tool path kept (for example the same `web` flag, or a server-side rule that a "Continue" after a tool-turn reply stays on that AI). If kept as is, say so in the handoff.
8. `docs/reviews/feature-146-orbit-only-6-pr.md` — fill in the check results and reviewer sections at the end, and add the double-results note from problem 2 if the four chats keep it.

#### Checklist status

- Item 1 (pure move): **met**. Sorted line comparison of the removed `app/api/chat/route.ts` body against `lib/chat/turn.ts` at `524e43c` shows only the new wrapper, types and imports; no test file changed; `app/api/chat` tests pass at that commit.
- Item 2 (reply ID on every reservation, no empty reply row): **met**. `cd31c21`: `parentRequestId: replyId` on search (`turn.ts:330`), summary (`summary.ts:127`), lookup (`retrieval.ts:33`) and answer (`callMetadata`); the reply row is inserted under that ID only after the answer is reserved. Tests in `app/api/chat/route.test.ts` (new block at the end).
- Item 3 (retry/edit reserve before delete): **met**. Delete and question rewrite moved after the answer reservation; history leaves the replaced reply out and uses the edited text; a failed rewrite releases the reservation. Tests for refused retry, refused edit and a reserved retry.
- Item 4 (browser loop move): **met** for what was moved (reader and search step; `c483a7f` is behaviour-preserving on reading). The four chats keep their outer loop; the difference is recorded in `docs/ORBIT_TOOLS_PLAN.md`. `lib/chat/tool-loop.test.ts` passes.
- Item 5 (four chats unchanged): **met** on reading: `CHAT_POLICY` paths keep 8,000 tokens, code, folder and plugin tools, retrieval and automatic search; tester repeated search, retry and edit in the four chats.
- Item 6 (free rule): **not met** (problem 1).
- Items 7, 8, 10: **met** (route and component tests; Grok → Sonnet fallback; thinking level and 4,000-token cap asserted).
- Item 9: refusal case **met**; mid-stream failure **not verifiable** without the test in problem 6 (on reading, the model is fixed for the request and a continuation that can't use the saved AI is refused).
- Item 11 (reserve → call → reconcile): **met on reading** for every call site: Tavily (`turn.ts:330-347`: reserve, call, settle settled/uncertain), summary (`summary.ts`), lookup (off on tool turns), answer rounds (`turn.ts:551-565`, settle at `turn.ts:687-689`). I confirmed `reserve_budget_v2` (migration 0025) stores `metadata` and `settle_budget_v2` (0009) merges it, so `parentRequestId` survives settlement and `tool-budget.ts`'s `metadata->>parentRequestId` filter sees settled rows. Stop and deadline need the tests in problem 6.
- Item 12 (no double purchase): **met**. Search ID from the question (`web-search:<user>:<question>`); round IDs from reply ID and round number (`roundRequestId`), and `answerRounds` counts released rounds too, so an ID is never reused; route test shows one Tavily call across a continuation and a replay.
- Item 13 (limit across rounds): **met**. `turnSpend`: settled → actual, reserved/uncertain → reservation, released → 0; malformed or unreadable → refused; 8 calls and $0.15 from `ADAPTIVE_ORBIT`. Unit tests cover each. The lease (`claim_orbit_turn` per request) stops two requests of one student from reading the ledger at the same time.
- Item 14 (final answer fits): **partly met**: pre-search check, tools withheld, history trimmed, summary skipped and refusal before charge are in place and tested, but problem 2 lets round 2 be bigger than round 1 kept room for.
- Item 15 (results once): **not met** (problem 2).
- Items 16, 17: lease **met** (tests for release and busy); deadline **not verifiable** without the test in problem 6 (`deadline` signal is passed to Tavily and the provider; `maxDuration` 300 s leaves 60 s after the 240 s deadline).
- Item 18 (config additive): **met**.
- Item 19 (cost stated): **met** in the PR draft, labelled as estimates.
- Item 20 (low-allowance warning): **met** for the UI (component logic; tester stubbed `/api/usage`).
- Items 21, 22: **met** (route test: AI-requested search, forged browser output ignored, wrong call and replay refused; `waitingMatches` checks status, IDs, names and argument hashes).
- Item 23: **met** on the server (`waiting`/`partial` details saved); the live screen text is problem 3.
- Item 24: **met on reading** (`citedSources` keeps only sent sources; existing `lib/chat/material.test.ts`), Orbit route test missing (problem 6).
- Items 25–27: **met** (GET returns `sources` for the owner only, tested; Related only with web results; strict `orbit-tools-v1` parser with tests; older versions still parse).
- Items 28–30: **met** for forced search (Tavily 500, timeout, empty, no key, demo tested); rule-routed demo/no-key note **not met** (problem 4).
- Items 31, 33: **not verifiable** here (problem 6). Item 32: **met** (402 with `budget`, Usage link, typed message kept; tested by tester with stubs).
- Item 34: **met** (length → partial, tested; Continue shown).
- Item 35: **met** (401 tests and tester). Item 36: **met on reading** (`requireAppUser` refuses waitlisted accounts before `toolTurn`); the new test is missing (problem 6). Item 37: **met** (two-user route tests; tester saw 404s).
- Item 38: **met** (privacy line names Tavily and the server-chosen AI; existing line kept), but see problem 4 for the case where search then doesn't run.
- Item 39: **met on reading** (query is the AI's query or `searchQuery(question, previous question)`; no memories or profile; results inside `<web_results>` as untrusted data).
- Item 40: **met** on reading: no `console.*` added in the diff; ledger metadata holds IDs, counts and operation names, no query or result text. The logging test needs the fix in problem 6.
- Item 41: **met** (keys read only in server code; client imports `lib/orbit/tool-route.ts` and `lib/billing/estimate.ts`, which hold no secrets; build passes).
- Items 42–43: **met** (`text-xs`/`text-sm` are 1rem in `app/globals.css`; tokens only, no raw colours in the diff; tester measured contrast). Item 44: **not met** (problem 5). Item 45: **partly met** (problem 5, focus).
- Item 46: **met**. Item 47: **not met** (`npm test` fails on problem 1). Item 48: **not met** (tester has 4 open bugs; problems 1, 3, 4, 5).

#### Safeguards

- Server-side secrets: met. No student content in logs: met on reading (problem 6 fixes the test). Ownership/RLS: met (conversation, reply and course ownership before any paid call; RLS reads in the engine). Eligibility/early access: met on reading (`requireAppUser`). Reserve → call → reconcile: met on reading at every call site; problem 2 is a budget-headroom gap, not a bypass. No silent substitution: met (one AI per reply, refusal when it's gone). Truthful citations: met, with problem 4 for the "search didn't run" note. Payments disabled: met (`config/economics.ts` untouched). Config in `config/`: met.

**HUMAN REVIEW REQUIRED:** `lib/chat/turn.ts` (new paid Tavily and AI tool rounds for Orbit; reserve-before-delete for the four live chats), `lib/orbit/tool-budget.ts` (ledger reads and the $0.15/8-call checks), `app/api/orbit/route.ts` (tool-turn routing, model choice and lease), `lib/chat/summary.ts` and `lib/chat/retrieval.ts` (reservation metadata). A later PASS doesn't replace that review or the second-model review.

### Round 2 — 2026-12-21, HEAD `03ac2de`

**Verdict: CHANGES_REQUESTED.** As in round 1, this PR is **HUMAN REVIEW REQUIRED** whatever the next verdict (new paid Tavily and AI tool rounds in Orbit; cost accounting; reserve-before-delete for the four live chats). It also needs the second-model review, then `needs-human` and Slack approval, never auto-merge.

New commits since round 1: `c8ae2a2` (merge `origin/main` `b14eb5a`), `48214f4` (rule), `896835b` (server), `c567a65` (screen), `3bd5f0b` (route tests), `8bc3e19` (docs), `03ac2de` (tester round 2). I read `git diff c8ae2a2 03ac2de` for every non-doc file (the rest of `bacfb63..03ac2de` is #145 PR 4's course files from the merge).

#### Checks I ran (safe-env wrapper: live models, provider keys, Tavily key and remote Supabase removed)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: **failed**, 1 of 180 files: 1,874 passed, 3 expected failures, 7 failing, all in the round 2 block of `lib/orbit/tool-route-student.test.ts` (tester R2-1). Every other file passed, including the 17 new route tests in `app/api/orbit/tools-route.test.ts`.
- `npm run build`: passed (exit 0).

#### Scope

Still only the change, its tests and the review, tester, handoff and PR description files. No harnesses, screenshots, logs, temporary configs or dependency changes. `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `config/economics.ts`, `supabase/migrations`, `lib/orbit/direct-context.ts`, plugin and folder code untouched. `config/` unchanged since round 1.

#### Round 1 problems

1. Free rule: **partly fixed.** Bare "search", "current", "this week" and years no longer trigger it; round 1's student test passes. New over-matches found by the tester (problem 1 below).
2. Results sent once: **fixed.** `webOnceInTool` (`lib/chat/turn.ts:379`) keeps the numbered results only in the `web_search` tool result on Orbit continuations; `systemPrompt` keeps the citation and Related instructions (`lib/chat/context.ts:148-158`). Headroom: on Orbit the tool-result room is capped at `SEARCH_RESULT_TOKENS` (`turn.ts:445`), the same figure `toolHeadroom` keeps in round 1, so round 2's request is at most round 1's input plus that, plus round 1's own short text and the tool call, which are covered by the unused part of round 1's output reservation (a tool-call round settles far below its 4,000-token reservation). Tests: "exactly once" and "round 2 … never bigger than round 1 kept room for". The four chats still pass `web` and no cap (only `orbit` paths change).
3. Streamed tool details: **fixed.** `meta`, `done`, `error` and `tool_calls` carry the same details that are saved (`turn.ts:629`, `687-717`); the screen reads them through the strict parser (`streamedToolDetails`). Test added.
4. Truthful "no search" notes: **fixed.** Rule-routed demo and no-key turns get `unavailable` and a note; the AI not searching gets `not_used` ("Orbit answered without searching the web."). No cards or chips. Tests for all three.
5. 44px targets and focus: **fixed** (`h-11 w-11`, `min-h-11`; `turnOffSearch` focuses the message box; Continue `min-h-11 min-w-11`). Tester confirmed.
6. Missing tests: **fixed.** Stop with and without usage, deadline, AI refusal before start and mid-stream (no second AI), `[W9]`, waitlisted 403 before any reservation, and the logging test now sends `web: true` and reaches the failed search.
7. (Suggestion) Continue: **done** as the feature session decided: `continueReply: true` keeps the tool path and the same AI.
8. (Suggestion) PR description sections: filled in.

#### Cost and access checks on the new code

- **Continue** (`app/api/orbit/route.ts:365-418`): accepted only with a boolean `continueReply`, an owned Orbit chat (`conversations … user_id = user.id`, checked first), no `run` and no attachments; only when the chat's newest message is a `partial` reply with valid `orbit-tools-v1` details whose `modelId` matches the row. The model is the saved AI only if it is still in `ORBIT_TOOLS.searchModels`, enabled, keyed and not paused; otherwise 503 with nothing sent. `web` is forced off and `offerSearch` is false, so no new search can be bought (a saved search from the last questions is reused for free, as for any follow-up). It is a new question with a new reply ID, so it goes through the same reserve → call → reconcile, allowance, rate limit, lease, $0.15 and 8-call checks as any tool turn; it can't add rounds to the cut-off reply or reuse its ledger IDs. It never goes to voting. Tests: Continue on the same AI with no Tavily call; refused when the AI is gone and when the last reply finished. **Met.**
- **No double charges:** search ID still from the question; round IDs from reply ID and round count; unchanged since round 1. **Met.**
- **Four chats:** every new branch in `lib/chat/turn.ts` and `lib/chat/context.ts` is behind `orbit` (results-once, tool-result cap, unavailable/not_used notes, streamed details); `app/chat/chat-app.tsx` changes in this range come only from the `main` merge. **Met.**
- **What goes to Tavily:** still the student's question (or the AI's query), never memories, profile or file passages. But with problem 1, questions about the student's own notes or slides ("Can you search my notes for…") would be sent to Tavily as the query; that is why problem 1 is major.

#### Problems (most serious first)

Required:

1. `lib/orbit/tool-route.ts:19-33` — the rule still sends questions about the student's own material and everyday wording to the paid search path, and their words to Tavily (tester R2-1, 7 failing cases): `ASK` matches "can/could you search …" and a leading "look up …" even when the target is "my notes", "my uploaded slides" or "in my notes"; `WORLD` matches any "news" ("news article for my journalism assignment", "news value criteria"), "latest" not preceded by a possessive ("Explain the latest lecture slides") and a bare "right now" ("I'm so stressed right now…"). **Agree with the feature session: this must be fixed.** Done looks like: (a) a search/look-up ask whose target is the student's own material (my/our/the uploaded notes, slides, lecture, readings, files, documents, course material, syllabus, textbook, assignment, class) stays plain unless the same message also says the web, online or the internet; "find sources for my essay…" still searches, because finding sources is a web ask; (b) "news" and "headlines" only with a world subject ("the news", "in the news", "news about/on …", "today's/latest news", "news today"), never "news article", "news value" or "news story for my assignment"; (c) "latest" only about the world ("latest news/updates/research/version/results on …"), never followed by the student's own material (lecture, slides, notes, assignment, quiz, class, chapter); (d) "right now" only inside a world question ("what's happening right now", "who is … right now", prices/weather/scores right now), never on its own. `lib/orbit/tool-route-student.test.ts` passes **unedited** (both round 2 tables, including the seven "still searches" cases); `lib/orbit/tool-route.test.ts` gains each of the seven plain cases. No other file needs to change for this.
2. Merge `origin/main` (now `f34e9dc`: #160 and #161) before the next round. #161 adds a project ownership check to `app/api/chat/route.ts:106-112` (new chat with another student's or a missing `projectId` → 404 before anything is written or reserved), but on this branch the conversation is created in `lib/chat/turn.ts:131-135`, so a plain merge keeps the check in the route only if the route still runs before `runChatTurn` — or drops it if the conflict is resolved toward the moved code. Done looks like: after the merge, the four chats' new-chat path refuses another student's `projectId` with 404 before any insert or reservation (keep the check in `app/api/chat/route.ts` before `runChatTurn`, or move it into `lib/chat/turn.ts` for the `chat` policy only; Orbit already checks the course in `app/api/orbit/route.ts`); #161's `app/api/chat/route.ownership.test.ts` and #160's changed tests pass unedited; `app/chat/chat-app.tsx` keeps both #160/#161's changes and this PR's `lib/chat/tool-loop.ts` move. Re-run all four checks after the merge.
3. `lib/orbit/details.ts:14-27`, `app/api/orbit/route.ts:48-55`, `components/orbit-chat.tsx:611` — a cut-off tool answer loses "This answer reached its length limit." and Continue after a reload, because the finish reason is only streamed (tester R2-2; checklist items 25 and 34 ask for the same screen live and after a reload). **Fix it here; it is small.** Done looks like: the saved `orbit-tools-v1` details carry an optional finish marker (for example `finishReason: "length"`, accepted by `parseToolDetails` only from a fixed list, with older records still parsing), `turn.ts` saves it with the partial reply, GET returns it inside `orbit_details` (no new column, no migration), and the screen uses `m.finishReason ?? m.orbit_details.finishReason`. Tests: `lib/orbit/tool-details.test.ts` (new field parsed, unknown value rejected, old record still valid), a GET route test after a mocked `length` finish, and a component test that the reloaded reply shows the length note and Continue.
4. `components/orbit-chat.tsx:151` and `:611` — Continue shows the instruction "Continue your previous reply from where it stopped, without repeating the completed parts." as the student's own bubble, and saves it as the student's message (not counted by the tester; quality: text a student sees is clear and short). **Decision: show a short "Continue" bubble, and add the instruction on the server.** Done looks like: the screen sends `content: "Continue"` with `continueReply: true` and shows "Continue" as the student's bubble; the server saves "Continue" as the user message and, only when `continueReply` passed its checks, gives the AI the full instruction (for example as a system note through the existing `notes`, not in the saved row); reload shows "Continue" too. Tests: `orbitRequestBody` sends "Continue"; a route test that the saved user row is "Continue" and the mocked model request contains the instruction. (I chose a visible short bubble over none so the transcript stays truthful about what the student pressed and the chat still has a user turn between the two replies.)

Suggestion (not blocking):

5. `app/api/orbit/route.ts:366` — the request-check line is now very long; splitting the Continue checks into their own `if` would make the next review easier. Style only.

#### Checklist status (changes since round 1)

- Item 6 (free rule): **not met** (problem 1).
- Items 9, 31 (AI fails, no second AI): **met** (new route tests).
- Item 14 (final answer fits): **met** (round 2 capped to round 1's headroom; test).
- Item 15 (results once): **met** (test).
- Item 16 (deadline): **met** (test: search uncertain, no answer reserved, lease released).
- Item 23 (partial between rounds, Continue): **met** on the server; Continue's bubble is problem 4.
- Item 24 (`[W9]`): **met** (test).
- Item 25 (reload the same): **partly met** (sources, chips, Related and the chip line match; the length note and Continue don't: problem 3).
- Items 28–30 (no-search notes): **met** (tests for forced and rule-routed demo/no-key, and `not_used`).
- Item 33 (Stop): **met** (tests with and without usage).
- Item 34 (cut-off with Continue): **met live**, not after reload (problem 3).
- Item 36 (waitlisted tool turn): **met** (test).
- Item 38 (disclosure): **met**, but problem 1 means the line also appears for own-notes questions it shouldn't.
- Item 39 (what goes to Tavily): **met on reading** for what is sent; problem 1 decides which questions are sent.
- Item 40 (logs): **met** (test now reaches the failed search; no `console.*` added).
- Items 44, 45 (targets, focus): **met**.
- Item 46 (scope): **met**. Item 47 (checks): **not met** (`npm test` fails on problem 1). Item 48 (tester): **not met** (R2-1, R2-2 open).
- All other items: unchanged from round 1 (**met**).

#### Safeguards

- Server-side secrets: met. No student content in logs: met (test). Ownership/RLS: met on this branch (Continue checks chat ownership and the newest reply first); problem 2 is needed to keep #161's ownership fix after the merge. Eligibility/early access: met (test). Reserve → call → reconcile: met at every call site, including Continue and the capped round 2. No silent substitution: met (Continue and continuations stay on the saved AI or are refused). Truthful citations and incomplete states: met live; problem 3 for after reload. Payments disabled: met. Config in `config/`: met. Privacy of what goes to Tavily: problem 1.

**HUMAN REVIEW REQUIRED:** `lib/chat/turn.ts` (paid Tavily and AI tool rounds for Orbit, round-2 tool-result cap, reserve-before-delete for the four live chats), `lib/orbit/tool-budget.ts` (ledger reads, $0.15/8-call checks, headroom), `app/api/orbit/route.ts` (tool-turn routing, Continue, model choice and lease), `lib/chat/summary.ts` and `lib/chat/retrieval.ts` (reservation metadata). A later PASS doesn't replace that review or the second-model review.

### Round 3 — 2026-12-21, HEAD `5805579`

**Verdict: CHANGES_REQUESTED.** As in rounds 1 and 2, this PR is **HUMAN REVIEW REQUIRED** whatever the next verdict (new paid Tavily and AI tool rounds in Orbit; cost accounting; reserve-before-delete for the four live chats). It also needs the second-model review, then `needs-human` and Slack approval, never auto-merge.

New commits since round 2: `0fa0540` (merge `origin/main` `f34e9dc`: #160, #161), `ae6930b` (rule), `f39214e` (saved finish reason), `382f17a` (Continue bubble, split checks), `c3a0b79` (docs), `5805579` (tester round 3). I read `git diff 0fa0540 c3a0b79` for every non-doc file and the merge's resolution in `lib/chat/turn.ts`.

#### Checks I ran (safe-env wrapper: live models, provider keys, Tavily key and remote Supabase removed; no live calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: **failed**, 1 of 185 files: 1,960 passed, 1 expected failure, 11 failing, all in the round 3 block of `lib/orbit/tool-route-student.test.ts` (tester R3-1). Every other file passed, including #161's `app/api/chat/route.ownership.test.ts` and the new tests in `app/api/orbit/tools-route.test.ts`, `components/orbit-search.test.tsx` and `lib/orbit/tool-details.test.ts`. (The updater's 1,952 was counted before the tester's round 3 block was added.)
- `npm run build`: passed (exit 0).

#### Scope

Still only the change, its tests and the review, tester, handoff and PR description files. No harnesses, screenshots, logs, temporary configs or dependency changes; the tester's scripts and screenshots stay in the scratchpad. `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `config/economics.ts` and `supabase/migrations` untouched by this branch's own commits; `config/` unchanged since round 1.

#### Round 2 problems

1. Free rule: **partly fixed.** All seven round 2 cases now stay plain and the round 2 search cases still search, but the same kind of misfire remains with other words for the student's own work (problem 1 below).
2. Merge `origin/main` and keep #161's folder check: **fixed.** `lib/chat/turn.ts:131-139`: on the new-chat path, when `!orbit`, the folder is looked up with `.eq("user_id", user.id)` and a missing or foreign one returns 404 `not_found` before the conversation insert (`:140`) and before any reservation (first `reserve` is far below, after context building). Orbit checks its course in `app/api/orbit/route.ts:111` (voting) and `:395-397` (tool turn) before `runChatTurn`, returning 404 `course_unavailable`. `app/api/chat/route.ts` does nothing paid before `runChatTurn`. #161's ownership test passes unedited; tester saw 404s and no new row in all four chats and Orbit.
3. Saved finish reason: **fixed.** `TOOL_FINISH_REASONS = ["length", "unknown"]` (`lib/orbit/details.ts:15`); `parseToolDetails` rejects any other value or a non-string and older records without the field still parse (tests). `turn.ts:699` saves it only for a partial reply that wasn't a failure or a Stop. GET returns it inside `orbit_details` (no new column, no migration; route test). The screen reads `m.finishReason ?? orbit_details.finishReason` (`toolFinishReason`, component test). Tester confirmed after reload at both sizes.
4. Continue bubble: **fixed.** The screen sends and shows "Continue"; the route accepts `continueReply: true` only with exactly that text (`app/api/orbit/route.ts:367-368`, refused 400 before any call or reservation, tested), saves "Continue" as the user row and passes `CONTINUE_INSTRUCTION` as `policy.systemNote`, which is never saved (route test checks the DB and the model request).
5. (Suggestion) split the Continue checks: **done.**

#### Cost and access checks on the round 2 code

- **systemNote is counted:** it is in `fixedTokens` (`turn.ts:448`, used for history fitting) and in `system` (`turn.ts:532`), whose `estimateTokens(system)` is part of `inputTokens` before the answer is reserved. So the Continue instruction is inside the reservation and the input ceiling. **Met.**
- **Continue cost path:** unchanged from round 2 (owned Orbit chat, newest reply partial with valid details on a still-available saved AI, `web` off, `offerSearch: false`, new reply ID → normal reserve → call → reconcile with allowance, rate limit, lease, $0.15 and 8-call checks). A wrong text is refused before `reserve` (test). **Met.**
- **finishReason parsing:** fixed list, strict parser, no client-supplied value reaches the DB (set only from the provider's finish in `turn.ts`). **Met.**
- **#161 placement:** before any insert or reservation (above). **Met.**

#### Feature-session decision recorded (2026-12-21)

To stop adding regex cases round by round, the free rule becomes conservative: a **study-context guard** wins over every search signal except an explicit web word. If the message mentions the student's own or course material — a broad list of study nouns, with or without my/our/the — it stays plain unless it also says web / online / internet / google / "find sources". Dates, years, "latest" and "right now" never override the guard. Missing some real web asks is acceptable: the student can turn on "Search the web" by hand. The guard list lives in code next to the rule (not `config/`), with a short comment saying why. My reading of "find sources", needed for cases already in the tests: the existing find-sources family (`WEB_ASK`: find (me) (some) sources / articles / references / citations, cite sources, online sources, search the web/online/the internet/google, check/look online) counts as explicit web; otherwise "Find me some articles on climate change for my essay" (round 3 search case) would turn plain.

#### Problems (most serious first)

Required:

1. `lib/orbit/tool-route.ts:33-38`, `:63-67` — questions about the student's own material still take the paid search path and send their words to Tavily (tester R3-1, 11 failing cases, plus "Who's in my study group right now?" and "What's the latest on my assignment grades?"): `OWN_MATERIAL` needs my/our or uploaded/attached and lacks essay, PDF, outline, study guide, lab, midterm; it only guards `SEARCH_ASK`, so `RECENT_DATE`+`FACTUAL_QUESTION` ("my 2025 midterm", "the March 3, 2026 lecture") and `WORLD`'s `latest … version` and `who … right now` branches ignore it. **Implement the decision above.** Done looks like:
   - (a) one `STUDY_CONTEXT` guard next to the rule, with a short comment (why: a missed web ask costs the student one tap on "Search the web"; a false match sends their own-work words to Tavily and costs a tool turn). Its nouns, singular and plural, with or without my/our/the/this/these: notes, slides, lecture, essay, paper, PDF, document/doc, file, upload, syllabus, course outline, study guide, lab (lab manual/report), textbook, reading, chapter, assignment, homework, problem set, quiz, midterm, exam, final(s), grade(s)/mark(s), class, course (but not "of course"), tutorial, study group, prof/professor/TA/instructor, transcript. Not bare "study"/"studies" (so "the latest studies on caffeine" still searches), not "deadline", "library", "article" or "news";
   - (b) the decision order is: forced `web: true` → search; else explicit web (`SAYS_WEB` or the find-sources family in `WEB_ASK`) → search; else `STUDY_CONTEXT` → plain; else the existing signals (link, `SEARCH_ASK`, `WORLD`, recent date + factual question) → search; else plain. `OWN_MATERIAL` is then redundant: remove it rather than keep two lists. The screen's privacy line keeps using the same function, so it follows automatically;
   - (c) `lib/orbit/tool-route-student.test.ts` passes **unedited**: the round 3 block (11 plain, 8 search) and the earlier round 1 and round 2 blocks;
   - (d) `lib/orbit/tool-route.test.ts` keeps every existing case (all of them already agree with the guard) and gains plain cases for "Who's in my study group right now?", "What's the latest on my assignment grades?", "Is the exam on March 3, 2026?" and "Of course, what's the latest news on the synthetic transit strike?" as a search case (so "of course" doesn't trip the guard), plus one case per explicit-web word with a study noun ("Search my notes online for more chain rule examples", "google my professor's research paper" → search);
   - (e) all four checks pass; tester re-runs R3-1 at both sizes (privacy line absent, `path:"legacy"` when sent).
   No other file needs to change for this.

Suggestion (not blocking):

2. `lib/orbit/tool-route.ts` — a pasted link with a study noun ("Summarize https://… for my class") would turn plain under the decision as written, and the plain path can't open the link. Consider counting a link as explicit web too; the feature session decides, and records it on the issue if it does.

#### Checklist status (changes since round 2)

- Item 6 (free rule): **not met** (problem 1).
- Item 25 (reload the same): **met** (saved finish reason; tests and tester).
- Item 34 (cut-off with Continue): **met** live and after reload.
- Item 37 (another student's data): **met**, now including #161's folder check in the moved code (test and tester).
- Items 38, 39 (disclosure, what goes to Tavily): **met** for what is sent; problem 1 decides which questions are sent.
- Item 46 (scope): **met**. Item 47 (checks): **not met** (`npm test` fails on problem 1). Item 48 (tester): **not met** (R3-1 open).
- All other items: unchanged from round 2 (**met**).

#### Safeguards

- Server-side secrets: met. No student content in logs: met (no `console.*` added; ledger metadata IDs only). Ownership/RLS: met, including #161's folder check before insert/reserve. Eligibility/early access: met. Reserve → call → reconcile: met at every call site, including Continue with its system note counted. No silent substitution: met. Truthful citations and incomplete states: met live and after reload. Payments disabled: met. Config in `config/`: met (the guard noun list is routing text, not a model ID, price, limit or flag; the feature session put it in code on purpose). Privacy of what goes to Tavily: problem 1.

**HUMAN REVIEW REQUIRED:** `lib/chat/turn.ts` (paid Tavily and AI tool rounds for Orbit, round-2 tool-result cap, Continue system note, #161 folder check, reserve-before-delete for the four live chats), `lib/orbit/tool-budget.ts` (ledger reads, $0.15/8-call checks, headroom), `app/api/orbit/route.ts` (tool-turn routing, Continue, model choice and lease), `lib/chat/summary.ts` and `lib/chat/retrieval.ts` (reservation metadata). A later PASS doesn't replace that review or the second-model review.

### Round 4 — 2026-12-21, HEAD `7a8d9f7`

**Verdict: CHANGES_REQUESTED.** As in rounds 1–3, this PR is **HUMAN REVIEW REQUIRED** whatever the next verdict (paid Tavily search and AI answers in Orbit; cost accounting; reserve-before-delete for the four live chats). It also needs the second-model review, then `needs-human` and Slack approval, never auto-merge.

New commits since round 3: `a5ef46b`, `7207f79` (round 3 rule), `08cdb77` (round 4 rule), `8b9b26d` (decision round 5 order), `3cf92d5` (merge `origin/main` `cd25850`, #145 PR 5b), `96abdd0` + `f21286c` (decision round 6: the rule only suggests search), `7a8d9f7` (tester round 7). I read every non-doc change in `git diff 5805579 HEAD`, the merge resolution, the issue's last two decision comments, the PR draft items 7–10, the handoff PR 6 section and tester rounds 4–7.

#### Checks I ran (safe-env wrapper: live models, provider keys, Tavily key and remote Supabase removed; no live calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: **failed**, 1 of 188 files: 2,163 passed, 6 failing, all in the round 7 R7-2 block of `lib/orbit/tool-route-student.test.ts` ("search the web for the best free note taking app", "search online for exam tips", "search the web for how to compress files", "search online for free online courses on python", "look online for a used chemistry textbook", "google the final score of the Raptors game"). Every other file passed, including all `app/api/chat` tests, #161's ownership test and #145 PR 5b's tests.
- `npm run build`: passed (exit 0).

#### Scope

Still only the change, its tests and the review, tester, handoff and PR description files; the files the merge brought in are main's (#145 PR 5b) and unchanged from `cd25850` apart from `app/chat/chat-app.tsx`, which keeps main's `webSkipped`/`streamStarted`/retry plan and this PR's `readTurn`. No harnesses, screenshots, logs, temporary configs or dependency changes. `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `config/economics.ts` and `supabase/migrations` untouched by this branch; `config/` unchanged since round 1 (main's `config/context.ts` line came with the merge). Against `origin/main`, every existing test file is unedited except the additions in `app/api/chat/route.test.ts` and the earlier, documented 4-line rename in `app/api/orbit/route.test.ts`.

#### Round 3 problems

1. Free rule: **superseded** by decision rounds 5 and 6. The round 3 guard went in (`a5ef46b`), then the feature session changed the order twice; see below.
2. (Suggestion) link counts as explicit web: **adopted** (step 2 of the order).

#### Decision round 5 (`8b9b26d`): test flips checked

Each flipped case moved into a labelled "Decision round 5: own material and writing prompts stay plain" block (`lib/orbit/tool-route.test.ts:88-100`, `lib/orbit/tool-route-student.test.ts` end of the round 5 section) with a comment naming the deciding step. I checked each against the decision order: the six in `tool-route.test.ts` and the seven own-material cases in the student file all contain my/prof/professor/course material and are plain at step 3; the three R5-3 cases are the accepted longer-gap asks (one at step 3, two at step 7). The duplicate "Find me some articles on climate change for my essay" (rounds 3 and 4) is now one case, as the PR says. No other case was removed or changed in that commit (diff read line by line). **Met.** One stale comment remains: `lib/orbit/tool-route.test.ts` still heads "What are the latest synthetic transit updates?" with "Review round 2: own material still searches when the message also says the web…" (suggestion 5).

#### Decision round 6 (`96abdd0`): server, engine and tests checked

- **Routing:** `app/api/orbit/route.ts:72` enters `toolTurn` only for `web === true` (a boolean; `"true"` stays legacy) or `continueReply === true`, outside quiz starts. A rule-matching message without `web: true` goes to the legacy/adaptive path with no Tavily call, no search reservation and no tool turn (route test "fix round 6: a question the rule matches…", tester round 7 item 2 and 4). **Met.**
- **No AI-offered search on Orbit:** `lib/chat/turn.ts:412` sets `automaticSearch` false whenever `orbit` is set, so `tools` is undefined on every Orbit turn and the AI is offered nothing (test "the same question with Search the web on searches once, and the AI is offered no tools"). **Met.**
- **Forced path, reserve → call → reconcile:** search: `turn.ts:316-324` checks search + a final answer against $0.15 (unreadable ledger → 503, too big → skipped with notice), then `:340` reserves with the question-derived ID, `:344`/`:353` settle (settled or uncertain), the deadline is checked before reserving and passed to Tavily. Answer: `:414-426` caps input to what fits, `:555-563` refuses with `orbit_turn_budget`/`orbit_call_limit` before reserving, `:566` reserves, `:708-710` settles at real cost, released or uncertain. Tests still covering the forced path: one search per question and cited sources, thinking level and 4,000 cap, `parentRequestId` on every reservation, fallback and no-AI refusal, skip-when-it-won't-fit, `orbit_turn_budget`, unreadable ledger, length finish, lease and busy, Stop with and without usage, slow search past the deadline, chosen AI refusing and failing mid-stream with no second AI, `[W9]`, Continue and its refusals, waitlisted, 401, another student's chat. The 8-call and $0.15 sums stay covered by `lib/orbit/tool-budget.test.ts`. **Met.**
- **Each changed test in PR item 10:** I read the whole `tools-route.test.ts`, `orbit-search.test.tsx` and `tool-details.test.ts` diffs. The 17 tests that now send `web: true` changed only that field (plus one `tavily.mockClear()` in the Continue-on-same-AI test, needed because its first question now searches); their assertions are unchanged. The replaced tests (rule match offers search; AI-requested search; results once; round-2 cap; rule-routed demo/no-key notes; `not_used`; another student's reply) each tested behaviour the decision removes, and each has a replacement that tests the new behaviour, except the round-2 cap test, which has nothing left to test on Orbit (see problem 3). **Justified.**
- **Continue:** sends no `web`; `web: body.web === true && !continuing` keeps it off even if sent, and `automaticSearch` is false, so Continue never buys a search. **Met.**
- **`run` bodies:** refused 400 inside `toolTurn` (`route.ts:360`) before ownership or any charge. But a `run` body sent with `content` and without `web`/`continueReply` never reaches that line and is answered as a plain legacy turn with `run` ignored (tester round 7 note). No paid tool turn results, so no money or privacy risk, but PR item 10 says "any `run` body → 400", which is not what the code does (problem 4).

#### Four chats

Since round 3 the only `lib/chat/turn.ts` changes are main's `webSkipped` (`:293`, `:329`, `:632`), identical to `cd25850`'s lines in `app/api/chat/route.ts`, and `96abdd0`'s Orbit-only branches (`!orbit` in `automaticSearch`; the removed `orbit?.offerSearch` note and `not_used` line were both guarded by `orbit`). `app/chat/chat-app.tsx` differs from main only by reading the stream through `readTurn` (same parsing, `tool_calls` captured the same way) and the shared `SEARCH_STEP_DETAIL`/`searchStepResult` strings (same text). All `app/api/chat` tests pass with only additions since `origin/main`. So the four chats behave as on main apart from early reply IDs, reserve-before-delete, #161's folder check and main's `webSkipped`. **Met.**

#### Decision on the dead code

**Both: show the label, and remove the Orbit-only round logic.** The server now searches before the answer on every `web: true` turn, and a Tavily call can take up to 20 seconds, so "Searching the web…" is the truthful status for that wait; it was the screen's only cue and it is now never set. The Orbit-only branches of the engine's multi-round loop (continuation checks, round-2 result cap, tool headroom, tools-offered budget path) can no longer run, but they sit in the cost code the human reviewers must read, and the PR description already describes one of them wrongly (problem 3). The four chats' round logic stays exactly as it is. Reversing decision round 6 later would bring the Orbit branches back from git history. Details in problem 3.

#### Problems (most serious first)

Required:

1. `components/orbit-chat.tsx:165` (`acceptSearchSuggestion`) and `:435` (`const web=searchOn&&…`) — accepting "Search the web for this?" calls `setSearchOn(true)`, so Search the web stays on and every later message in the chat (a follow-up, "thanks", a pasted paragraph of the student's essay) goes to Tavily and costs a tool turn until the student finds the chip's × (tester R7-1, major, cost and privacy). Feature-session decision: accepting applies to that one message only. Done looks like:
   - (a) a separate one-message state (for example `searchOnce`), set by accepting; `searchOn` (Tools → Search the web, the student's standing choice) is not changed by accepting;
   - (b) the send carries `web: true` when `searchOn || searchOnce` (still never for a quiz start or Continue); once the server has accepted the turn (`accepted` is true, the same point where the typed text is no longer restored), `searchOnce` is cleared, so the next message has no `web` and the box returns to suggestion-off. If the send fails before the server accepts it (offline, 401, refused), the text comes back and `searchOnce` stays on, so pressing Send again searches as the student chose;
   - (c) while `searchOnce` is on, the composer shows that this message will search: a chip such as "Search the web: this message" with a 44px × that cancels it and keeps focus in the message box, the Tavily privacy line and the low-allowance search warning (both now keyed on `searchOn || searchOnce`); the suggestion button is hidden;
   - (d) opening another chat, New chat and choosing a folder clear `searchOnce`, as they already clear `searchOn` (`:357`, `:391`);
   - (e) tests: a pure helper (for example `searchForSend({ searchOn, searchOnce, quizStart, continueReply })` and the reducer that clears `searchOnce` after an accepted send) with cases for accept → send carries `web: true` → next send carries no `web`; a failed send keeps it; Tools → Search the web on stays on after a send; Continue and quiz start never carry `web`. The existing "accepting turns Search the web on" test changes to "accepting turns search on for this message only" (that is the justified change). Tester re-runs R7-1 at 375×812 and 1280×800: the follow-up "Explain that more simply" is sent without `web` and answered on `path:"legacy"`.
2. `lib/orbit/tool-route.ts:96-104` (`orbitToolRoute`, study guard before web phrases) — an explicit web-search request whose topic has a study word gets no suggestion (tester R7-2, 6 failing tests). Feature-session decision: a suggestion now costs nothing, so a message that **starts** with an explicit web imperative shows it even with a study word, unless it names the student's own material. Done looks like:
   - (a) a new step between the link check and the study guard: the message starts (after optional "please"/"can you"/"could you") with "search the web for", "search online for", "search the internet for", "search google for", "google the", "google a", "look online for", "can you search the web/online for" and the like → search, **unless** the message has my/our, or "I/we" + pasted/saved/uploaded/bookmarked/attached/wrote (the same shape as the existing "articles I saved" guard). Put the reason in the comment (a wrong suggestion costs a tap; nothing is sent unless accepted);
   - (b) `lib/orbit/tool-route-student.test.ts` passes **unedited**, including the round 7 block and its controls ("search online for the cheapest calculator for my stats class" stays plain), the R5-1 and R6-1 blocks and the decision round 5 block; no other rule test changes;
   - (c) `lib/orbit/tool-route.test.ts` gains one plain case per exclusion ("search online for my prof's office hours" is already there; add "search the web for the articles I saved on sleep" and "google our group project topic") and one search case per new imperative shape not already in the round 7 block (for example "can you search online for exam tips" and "please google a good study timetable app");
   - (d) the composer suggestion follows automatically (same function); tester re-checks the R7-2 phrases at both sizes.
3. `lib/chat/turn.ts:86-96`, `:192-199`, `:378-381`, `:414-426`, `:444-447`, `:560`; `lib/chat/tool-loop.ts:44-69`; `components/orbit-chat.tsx:39` and `:428` — dead code after decision round 6 (see the decision above). Done looks like:
   - (a) **show "Searching the web…":** when a send carries `web: true` and the session is live (`usage?.live`), the screen sets the `tool_searching` phase instead of `preparing` until the first `meta` event (which arrives after the server's search), then `tool_answering` as now. In demo mode it stays "Preparing this turn…", since no search runs. The existing live region (`role="status"`) announces it. A pure helper for the starting phase with a test (web live → `tool_searching`; web demo, plain, Continue → `preparing`);
   - (b) **remove Orbit-only round logic that can no longer run**, keeping every line the four chats reach: in `chatTurn`, refuse `orbit && run` with 400 at the top, before any read, write or reservation (defence in depth behind the route), then delete `waitingMatches` and the `if (orbit)` block inside `if (run)`; `webOnceInTool` (always false on Orbit); the `automaticSearch`/`withTools`/`priorToolTokens`/`needed` branch in the Orbit budget block (keep `orbitInputCap = largestInput(spend, model, orbitMaxOutput, null, ceiling)` and the `orbit_turn_budget` refusal); the Orbit `SEARCH_RESULT_TOKENS` term in `toolBudget`; and the `tools ? toolHeadroom(…) : 0` term in the Orbit `checkCall` (always 0). Keep `roundRequestId` (the answer's ledger ID). Remove `toolHeadroom` and the `tools` argument of `largestInput` from `lib/orbit/tool-budget.ts`, with their tests, if nothing else uses them; keep `checkCall`, `readTurnSpend`, `turnSpend`, `SEARCH_MICROS`, `SEARCH_RESULT_TOKENS` where still used;
   - (c) remove `runToolLoop` from `lib/chat/tool-loop.ts` and its tests (no caller left: Orbit reads one response with `readTurn`, and the four chats keep their own outer loop); fix the file's header comment, which says both screens use the loop;
   - (d) every `app/api/chat` test passes **unedited**, and the forced-search, Stop, deadline, AI-failure, budget and Continue tests in `app/api/orbit/tools-route.test.ts` pass unedited apart from removing assertions on the deleted round logic; add one test that an Orbit policy with a `run` is refused 400 with no reservation (calling `runChatTurn` directly or through the route);
   - (e) the PR description's HUMAN REVIEW REQUIRED bullet "Round 1 money changes … no longer reachable from Orbit after decision round 6, still used by the four chats" is wrong (the round-2 cap was Orbit-only: `...(orbit ? [SEARCH_RESULT_TOKENS] : [])`); after (b) say it was removed. If removing any piece forces a change to a four-chat test, keep that piece, leave a one-line comment saying it is unreachable from Orbit, and list it in the PR description instead.
4. `app/api/orbit/route.ts:72` and `:360`; `docs/reviews/feature-146-orbit-only-6-pr.md` item 10 — "any `run` body → 400" is not true: `{ content, run }` without `web` is a plain legacy turn with `run` ignored. Done looks like: move the `body.run !== undefined → 400 bad_request` check to the top of `POST`, before the tool-path branch, so every `run` body is refused before any read or charge; extend the existing "continuation run is refused" test with a `{ content, run }` body without `web`; the PR text then stays true. (Reviewer's choice: the one-line move rather than rewording, so the tester's expectation and the docs agree.)

Also needed with these (not separate defects): update the PR description (items 10 and a new item 11 for this round, "How it was tested" counts, the cost section's "Search chosen" line to say "Search the web, or an accepted suggestion, for one message"), and mark superseded lines in the handoff's PR 6 section ("Decisions: the free rule *offers* search to the AI"; round 1's "Results are sent once on Orbit, as the `web_search` tool result", now in the prompt). Post the round 7 decisions (one-message acceptance; explicit imperatives with a study word) as an issue comment, as AGENTS.md "Features" step 7 asks.

Suggestion (not blocking):

5. `lib/orbit/tool-route.test.ts` — the "Review round 2: own material still searches when the message also says the web, online or internet." comment now heads two world-news cases; reword it.

#### Checklist status (changes since round 3)

- Item 6 (free rule): **not met** (problem 2). Its meaning changed with decision round 6: the rule decides only the suggestion; a non-match costs nothing.
- Item 7 ("Search the web" forces it): **met** for the Tools toggle; the suggestion's acceptance is **not met** (problem 1).
- Items 11–17 (reserve → call → reconcile, no double purchase, $0.15 and 8 calls, final answer fits, results once, deadline, lease): **met** on the forced path (tests above). Items 12–13's multi-round parts no longer apply to Orbit; problem 3 removes their dead branches.
- Item 19 (cost stated): **met**, with the wording update above.
- Items 21–23 (AI-requested search, continuations, partial between rounds): **no longer apply to Orbit** after decision round 6 (no tool rounds); still met for the four chats. Continue (a new turn) still met.
- Item 38 (disclosure): **met** while Search the web is on; problem 1 (c) keeps it for one-message acceptance.
- Item 39 (what goes to Tavily): **not met** until problem 1 lands (later messages go to Tavily without the student meaning to).
- Item 45 (keyboard): suggestion reachable and accepted by Enter/Space with focus kept (tester round 7). Problem 1's × needs the same.
- Item 46 (scope): **met**. Item 47 (checks): **not met** (`npm test` fails on problem 2). Item 48 (tester): **not met** (R7-1, R7-2 open).
- All other items: unchanged from round 3 (**met**).

#### Safeguards

- Server-side secrets: met. No student content in logs: met (no `console.*` added since round 3). Ownership/RLS: met (#161 check before insert/reserve; `run` refused before ownership reads; another student's chat 404, tester round 7). Eligibility/early access: met. Reserve → call → reconcile: met at every call site on the forced and Continue paths. No silent substitution: met. Truthful citations and incomplete states: met; the "Searching the web…" status in problem 3 (a) is shown only when a search can run. Payments disabled: met. Config in `config/`: met. Privacy of what goes to Tavily: problem 1.

**HUMAN REVIEW REQUIRED:** `lib/chat/turn.ts` (paid Tavily search and AI answers for Orbit, the Orbit budget checks, Continue system note, #161 folder check, reserve-before-delete for the four live chats, and the removal in problem 3), `lib/orbit/tool-budget.ts` (ledger reads, $0.15/8-call checks), `app/api/orbit/route.ts` (only `web: true` or Continue reaches the paid tool path; model choice and lease), `lib/chat/summary.ts` and `lib/chat/retrieval.ts` (reservation metadata). A later PASS doesn't replace that review or the second-model review.

### Round 5 — 2026-12-21, HEAD `7c41e1f`

**Verdict: PASS.** **HUMAN REVIEW REQUIRED** stands regardless (paid Tavily search and AI answers in Orbit, cost accounting, reserve-before-delete for the four live chats). It still needs the second-model review, then `needs-human` and Slack approval, never auto-merge.

New commits since round 4 (`101481b`): fix round 7 (`f6de3aa`, `f320d61`, `fcd00a5`, `956ded8`, `3dd4d34`), tester round 8 (`5d3b15d`), fix round 8 (`a04821d`), tester round 9 (`cf3a7a0`), fix round 9 (`177446b`), tester round 10 (`7c41e1f`, no bugs at 375×812 and 1280×800, light and dark). `origin/main` is still `cd25850` (the merge base), so no new merge. I read every code and test change in `git diff 7a8d9f7 HEAD`, the PR draft, the handoff's PR 6 section and tester rounds 8–10.

#### Checks I ran (safe-env wrapper: live models, provider keys, Tavily key and remote Supabase removed; no live calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: passed, 188 files, 2,184 tests, 0 failing.
- `npm run build`: passed (exit 0).
- Closing-keyword grep (`fix/fixes/fixed/close/closes/closed/resolve/resolves/resolved #<n>`) over every commit message in `origin/main..HEAD` (45 commits), the PR draft, the handoff, this file and the tester report: no matches.

#### Round 4 problems

1. One-message search (R7-1): **met.** `components/orbit-chat.tsx`: (a) accepting sets `searchOnce` (the trimmed accepted text), never `searchOn`; (b) `searchForSend` sends `web: true` for `searchOn || searchOnce`, never for a quiz start or Continue; `acceptTurn` clears `searchOnce` only when the server's `meta` arrives (`searchOnceAfterSend`), so a failed send keeps it; (c) "Search the web: this message" chip with a 44px × (`SearchChip`, tokens only, focus back to the box), Tavily line and low-allowance warning keyed on `searching`, suggestion hidden while on; (d) `openChat`, `newChat`, `openFolder` and a course launch clear it; tester R8-1/R9-1 follow-ups also clear it when the box is emptied, replaced, typed over or cut short (`searchOnceAfterEdit`); (e) helper tests in `components/orbit-search.test.tsx`, and tester rounds 8–10 confirmed in the browser that the next message is sent without `web` on `path:"legacy"`.
2. Explicit web imperative with a study word (R7-2): **met.** `lib/orbit/tool-route.ts` `WEB_IMPERATIVE` (start of message, optional please / can-could-would-will you) checked after the link and before the study guard, excluded by `OWN_WORDS` (my/our, I/we + pasted/saved/…); why-comment present. `lib/orbit/tool-route-student.test.ts` is unedited since round 4 and passes; `lib/orbit/tool-route.test.ts` only gains the two exclusion and two imperative cases asked for, plus the reworded stale comment (suggestion 5, done).
3. Dead code and "Searching the web…": **met.** (a) `startingPhase` gives `tool_searching` only for a live send carrying `web` (tested; `PHASES.tool_searching` = "Searching the web…", shown in the existing `role="status"` line). (b) `chatTurn` refuses `orbit && run` with 400 as its first statement; `waitingMatches`, the Orbit waiting check, `webOnceInTool`/`webInToolResult` (`lib/chat/context.ts` back to main), the tools-offered budget branch, the Orbit `SEARCH_RESULT_TOKENS` cap in `toolBudget` and the `toolHeadroom` term are gone; `toolHeadroom` and the tools argument are removed from `lib/orbit/tool-budget.ts` with their tests; `roundRequestId`, `callHash` (still used for the four chats' saved details), `checkCall`, `SEARCH_MICROS`, `SEARCH_RESULT_TOKENS` (search pre-check) and `summaryBoundMicros` stay where used. (c) `runToolLoop` and its tests removed; header comment fixed. (d) No `app/api/chat` test edited (diff against `origin/main` is additions only, unchanged since round 4); the new engine test calls `runChatTurn` with an Orbit policy and a `run`: 400, no `from`, no reservation, no Tavily, lease still released. (e) The PR's "Round 1 money changes" bullet now says the Orbit-only pieces were removed.
4. `run` at the top of `POST`: **met.** `app/api/orbit/route.ts:71` refuses any `run` after sign-in and before the tool-path branch, any read or charge; the test covers `{ content, run }` without `web` and `run: {}`.

#### Whole diff against `origin/main` (docs/code_review.md)

- Scope: 29 files, all the change, its tests, or the review/tester/handoff/PR files. No harnesses, screenshots, logs, temporary configs or dependency changes (tester scripts and shots stayed in the scratchpad). `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `config/economics.ts`, `supabase/migrations`, `lib/orbit/direct-context.ts` untouched; `config/` change is the additive `ORBIT_TOOLS` in `config/orbit.ts`.
- Secrets server-side and no student content in logs: no `console.*`, `process.env` or raw colours added since round 4 (grep); earlier rounds' findings stand.
- Reserve → call → reconcile: search (`checkCall` with a final-answer bound, question-derived ledger ID, settled or uncertain) and answer (`largestInput` cap, `checkCall` against $0.15 and 8 calls, reserve, settle/release/uncertain) on every `web: true` turn and Continue; summary and older-message lookup carry `parentRequestId`. No path to Tavily or a tool turn without `web: true` or an accepted Continue: `automaticSearch` is false for Orbit, `run` refused in the route and engine, rule match without `web` is legacy (test).
- Four chats: only early reply IDs, reserve-before-delete, #161's folder check and main's `webSkipped` differ; the round 7 removals were all behind `orbit`. `lib/chat/context.ts` equals main.
- Design tokens and ≥44px targets: new chip uses existing tokens, `min-h-11` and `h-11 w-11`; tester measured 44×44 and no sideways scroll.

#### Checklist and safeguards

All 48 items **met** (items 21–23's multi-round parts no longer apply to Orbit after decision round 6 and remain met for the four chats; Continue met). Item 47: checks above. Item 48: tester round 10, no open bugs. Safeguards: server-side secrets, no content in logs, ownership/RLS (#161 check, `run` refused before ownership reads, other student's chat 404), eligibility/early access, reserve → call → reconcile, no silent substitution, truthful citations and incomplete states, payments disabled, config in `config/`, design tokens: all **met**. Not verifiable here: a real Tavily search, real answer quality and real cost (live tests not allowed), staging, real phones and a screen reader.

#### PR draft and handoff

`docs/reviews/feature-146-orbit-only-6-pr.md` starts with "Part of #146", ends with the Claude Code line and session URL, states the cost estimates, the second-model review, the privacy-page question for Jake and what wasn't verified (live search, real cost). Required before the PR opens (step 6, docs only, no new review round):

1. `docs/reviews/feature-146-orbit-only-6-pr.md` "HUMAN REVIEW REQUIRED" — `lib/chat/summary.ts` and `lib/chat/retrieval.ts` (reservation metadata, `parentRequestId`) are not named — add them to the paid-calls bullet.
2. Same file, "Reviewer" — "The verdict on fix rounds 7–9 is pending" — say round 5 at `7c41e1f`: PASS, HUMAN REVIEW REQUIRED.
3. Same file, "Not verified yet" — the fix round 9 browser line and "Next step: tester round 10 … reviewer" are done — keep only live search, real cost, "Searching the web…" in a live session, Prepare retry/course launch (unit tests only), staging, real phones, screen reader; next step is the second-model review, then `needs-human`.
4. `docs/handoffs/2026-12-19-orbit-only.md` PR 6 — status line, "Not yet verified" and "Next action" still say tester round 10 and the reviewer are pending — update the same way.

Suggestion (not blocking): `components/orbit-chat.tsx` `send(asked)` — tapping a Related question while a one-message search is accepted for typed text sends the Related question with `web: true` (the chip says "this message"). Low risk (the chip is visible and a Related question follows a web answer), but `searchForSend` could ignore `searchOnce` when `asked` is set.

**HUMAN REVIEW REQUIRED:** `lib/chat/turn.ts` (paid Tavily search and AI answers for Orbit, Orbit budget checks, Continue system note, `orbit && run` refusal and the dead-code removal, #161 folder check, reserve-before-delete for the four live chats), `lib/orbit/tool-budget.ts` (ledger reads, $0.15/8-call checks), `app/api/orbit/route.ts` (only `web: true` or Continue reaches the paid tool path; `run` refused; model choice and lease), `lib/chat/summary.ts` and `lib/chat/retrieval.ts` (reservation metadata), `components/orbit-chat.tsx` (what sends `web: true`). This PASS doesn't replace that review or the second-model review.

## Second-model review (AGENTS.md: cost accounting), 2026-12-21, HEAD `07ae2bc`, base `origin/main` = `cd25850`

**Verdict: PASS.** No blocking defect found. I read the code independently (turn.ts against main's route.ts line by line, the Orbit route, tool-budget, summary and retrieval, the ledger migrations, the client send path) and did not rely on earlier rounds. **HUMAN REVIEW REQUIRED stands** (paid Tavily and model calls, budgets and ledger reads): `lib/chat/turn.ts`, `lib/orbit/tool-budget.ts`, `lib/chat/summary.ts`, `lib/chat/retrieval.ts`, `app/api/orbit/route.ts`, `app/api/chat/route.ts`, `config/orbit.ts`. This PASS does not replace it.

### Checks I ran (safe-env wrapper, no live calls)

- `vitest run app/api lib/chat lib/orbit components/orbit-search.test.tsx`: 72 files, 1,121 tests, 0 failing.
- `npm run typecheck`: passed. `eslint` on lib/chat, lib/orbit, app/api/orbit, app/api/chat, components/orbit-chat.tsx: no output (clean).
- Not run by me: full `npm test`, `npm run build` (round 5 recorded both passing), any live search or model call, any real-ledger read.

### Findings by area (observed in code unless marked)

1. **Billable calls: met.** Search: `checkCall` (turn.ts:303-311) → `reserve` with a per-question ID (327) → `webSearch` (one fetch, no retry; web.ts:24) → `settle` settled (331) or uncertain (340); abort and deadline are checked before the reserve (321, 326) and fed into the fetch signal (330). Summary: `checkCall` with `summaryBoundMicros` (448), then `reserve`/`settle` inside `foldIn` (summary.ts:127-153), `summaryMaxPasses` is 1. Answer: fresh ledger read (534), `checkCall` (536), deadline (538), round ID from the reply ID (539), `reserve` (542), `settle` settled / released / uncertain (683-687). Retrieval is skipped for Orbit (471). The provider stream is reached only under `live`, which is also the only way a reservation is made. A duplicate or refused reserve returns before any call. Stop: `clientGone` keeps draining so real usage settles; the lease is released only after settle (590). Continue buys no search (`web: body.web && !continuing`, route.ts:410) and is a new reply with a new ledger ID, so nothing is charged twice. A double submit is stopped by the lease (route.ts:402-404).
2. **$0.15 and 8 calls: met.** Limits come from `ADAPTIVE_ORBIT` (config/orbit.ts:29,32; tool-budget.ts:14-15). Every read is wrapped so any error or malformed row is `orbit_budget_unreadable` and every call site returns 503 (turn.ts:307, 402, 449, 535). Settled rows count actual, reserved and uncertain count the full reservation, released count nothing (tool-budget.ts:28-39). The `metadata` merge on settle keeps `parentRequestId` (0009 line 118), and `operation` and `conversation_id` are set at reserve (0025 lines 43-45). At most 3 paid calls per request, so the call limit is not reachable in practice.
3. **Gate to Tavily and the tool path: met.** `run` of any kind is refused at route.ts:71 (after sign-in, before any read) and again at turn.ts:108. `toolTurn` is entered only for `web === true` or `continueReply === true` and not `startQuiz` (76). Continue needs a uuid chat the student owns, content equal to "Continue", no attachments, and the newest message a partial tool reply by the same AI (367-388); a quiz chat falls back to the plain path (381). Another student's chat or course gives 404 before the lease. The plain path never calls the engine. Tavily is called from one place, behind `wantsWeb && !web`.
4. **Four chats: no regression found.** I diffed main's route body against turn.ts: the only differences for `CHAT_POLICY` are the early `replyId` (insert now carries `id: replyId`, same fallback as before), reserve-before-delete for retry and edit (history is filtered by `retryAfterSeq`, the delete runs after the reserve; edit failure releases the reservation), #161's folder check (already in main), and `webSkipped`. The quiz claim and continuation checks run before the old delete on main too, so moving the delete later changes nothing for them. `app/chat/chat-app.tsx` reads the stream through `readTurn` with the same handler and the same `tool_calls` handling. Nothing else imports the moved exports.
5. **Ownership: met.** Conversation reads are RLS-scoped as on main plus explicit `user_id` and `orbit_mode` checks in the route; the Orbit engine returns 404 for a non-Orbit chat; course ownership is checked in the route (115, 391).
6. **Privacy and safety: met.** The only added log is `[chat] provider stream failed` with IDs and codes, no content (turn.ts:637). Saved details hold no content. No server import reaches client files. The AI chosen is fixed before any paid call and Continue never swaps it (route.ts:397-399); the first-available fallback order is config and the chosen model is in `meta`. An unfinished, cut-off or failed reply is saved partial or error and streamed with the same details.
7. **Client: met.** `searchForSend` sends `web: true` only for the standing toggle or an accepted `searchOnce`, never for a quiz start or Continue, and `searchOnce` is ignored for a tapped Related question. `orbitRequestBody` omits `web` on Continue. Every `setInput` path clears or revalidates `searchOnce` (orbit-chat.tsx:404, 433, 509, 544, 572, 652, 666).

### Suggestions (non-blocking; none is an observed defect)

1. `lib/orbit/tool-budget.ts:44-47` — an empty ledger result is accepted as "no spend", and the unit tests mock the client, so the real `metadata->>parentRequestId` filter is not exercised. If that filter ever matched nothing, every check would read zero and the limits would stop working without an error. Done looks like: one staging check against the real ledger that a turn's search and answer rows come back, and optionally a guard in turn.ts that treats a read after this request's own search reservation with `calls === 0` as unreadable. **Not verifiable here.**
2. `lib/chat/turn.ts:349`, `:541` — there is no `request.signal.aborted` check between the search and the answer reservation, so a student who presses Stop during the summary still buys the answer. It settles correctly and main behaves the same. Done looks like: for Orbit, return 499 before the answer reserve when the request is already aborted.
3. `lib/chat/turn.ts:226-229` — earlier partial replies go to the model as plain assistant text, while the plain Orbit path labels them incomplete (route.ts:152-154). Fine for Continue; for a later question the AI may treat a cut-off reply as finished. Done looks like: the same label for Orbit turns.
4. `app/api/orbit/route.ts:38-40`, `:351` — the GET that names the AI for the privacy line ignores the student's thinking level, while POST filters by it. Harmless today because all three `searchModels` are in `THINKING_MODELS` (config/thinking.ts:8); a test asserting that would keep it true.
5. `lib/chat/turn.ts:200-206` — a Continue (or any message) refused after its user row is inserted (budget, paused, reserve failed) leaves a stray "Continue" row, and the partial reply stops being the newest message, so Continue is no longer offered for it (route.ts:384-387). Same ordering as main for the four chats.
6. `lib/chat/turn.ts:306` — the search headroom counts question + results + 2,000 tokens, not the system prompt, course material or summary, so in theory a search can be paid and the answer then refused with `orbit_turn_budget` (405, 537). With current config (Sonnet 5.5 at $2/$10 per million, 4,000 output, $0.15) about 44,000 input tokens remain, far above the fixed parts, so I could not construct it.
7. `lib/chat/turn.ts:167-171` — on the tool path files are attached to the chat before the answer completes, and `attachmentContext`'s readiness and size checks used by the plain path are not applied. After a failed turn the screen restores the files, but the server no longer sees them as unattached. Not verified beyond reading; low impact.
8. `lib/chat/turn.ts:442-454` — when older messages are left out and the summary is not brought up to date for a reason other than the budget skip (reserve refused, provider failure), the student sees the generic "older history may be left out" line but the AI is not told. Same as the four chats on main.

Commit: see `git log -1` (docs only; no app code touched).
