# Feature #143 PR 1 review — Orbit quality baseline (rubric, fixtures, round 1 results)

Verdict: pending (Round 0 checklist only).

## Goal

P1: we don't know how well Orbit Mode answers hard, messy first-year questions or how fast it uses up a student's allowance. PR 1 commits a fixed grading rubric, a 15-question held-out set and a 10-question round-1 set, then records one measured live baseline (quality and usage) in `docs/ORBIT_EVALUATION.md`, so later rounds have something to compare against. Source of truth: issue #143. Engineering acceptance: Noah; product/economics reading of the allowance figures: Jake.

## In scope / out of scope

In scope:
- Grading rubric (1–5 per criterion: correctness, false-premise catching, honest uncertainty, real citations, completeness, first-year clarity).
- `benchmarks/fixtures/orbit-quality-heldout.json` (15 questions) and `benchmarks/fixtures/orbit-quality-round-1.json` (10 questions). These names are suggestions. Any path under `benchmarks/fixtures/` works: existing tests only read `benchmarks/fixtures/orbit-synthetic-cases.json` by its exact path, and `vitest.eval.config.mts` only includes `benchmarks/quality.eval.ts`, so new JSON files there are not picked up by `npm test` or `eval:quality`. Do not add them to `orbit-synthetic-cases.json` or `response-quality-cases.json`, because that would change the existing corpus hash and tests.
- A dated "Round 1 baseline (2026-12-xx)" section in `docs/ORBIT_EVALUATION.md`.
- This review file, the tester report, the feature handoff (`docs/handoffs/<date>-orbit-quality.md`) and the PR description.

Out of scope: any change to app code, `config/` (economics, models, orbit, orbit-evaluation), `lib/`, `app/`, `supabase/`, prompts, routing, budgets, allowances, pricing, model IDs, limits, fallbacks, Vercel/CI/production settings, new dependencies or eval frameworks. Raw logs, send scripts, screenshots, ledger dumps and grader transcripts stay in a temp folder outside the repo.

## Done checklist

1. **Scope.** `git diff --stat main...HEAD` lists only the two fixture JSON files, `docs/ORBIT_EVALUATION.md`, an optional separate rubric file (`docs/ORBIT_QUALITY_RUBRIC.md`, or a "Grading rubric" section inside `docs/ORBIT_EVALUATION.md`), and the review, tester, handoff and PR-description files. No `.env*`, scripts, logs, screenshots or `next dev` AGENTS.md churn. *Proof:* reviewer inspects the diff stat and every file.
2. **Rubric.** For each of the 6 criteria the rubric gives anchors for 1, 3 and 5. It says how N/A works (for example, false-premise catching on a question with no false premise) and how N/A is left out of averages. It defines a "critical failure" (a confidently wrong core fact, an invented citation, or accepting a false premise) and requires the grader to check facts against web sources, recording the source URL(s) used. It names the grader: a Claude subagent that is not an Orbit model and has its own web search. *Proof:* reviewer reads it.
3. **Order: rubric first.** The rubric and both fixtures are in a commit whose SHA comes before the commit that adds round-1 scores. The results section quotes that rubric commit SHA. *Proof:* `git log --reverse main..HEAD -- <rubric path> <fixture paths> docs/ORBIT_EVALUATION.md`.
4. **Fixture shape.** Both files are valid JSON arrays with unique `id`s and no overlap in ids or question text between the two sets. Each item has at least `id`, `category` (one of: niche course topic, math/stats, obscure fact, false premise, recent info, multi-part, vague phrasing), `question`, a short `expected`/grading note, and, for false-premise items, the premise. Each set covers all 7 categories. Everything is synthetic: no real names, emails, student IDs or real course-roster data. No shape test is required, because the files aren't imported by code. If the updater adds one, it must be a single small `*.test.ts` that only reads these two files. *Proof:* reviewer runs `node -e` to parse both files and check ids, overlap and categories, and reads every question.
5. **Held-out isolation.** The results section says the held-out answers were graded only as a baseline. The "worst 3 answers" and any "suggested next change" are drawn only from the round-1 set. Held-out results are shown as aggregate and per-question scores without being used to justify a change. *Proof:* reviewer reads the section.
6. **Per-question results table (all 25).** Each row has: question id, set (round-1 or held-out), the 6 criterion scores (or N/A), a critical-failure flag, actual cost (USD micros, from the reconciled ledger), reserved amount, input and output tokens per model, number of model calls, end-to-end latency (and first-token latency if available), and outcome (complete, incomplete or failed). Failed or incomplete turns stay in the table and in every denominator. *Proof:* reviewer reads the table and checks the arithmetic.
7. **Aggregates.** For round-1, held-out and all 25 separately: average per criterion, overall average, number of critical failures, average and worst cost per question, total reserved vs total actual (with the ratio), total calls and tokens per model, and latency (median and worst). *Proof:* reviewer recomputes them from the table.
8. **Most expensive stage.** Cost broken down by stage (voting, planning/adaptive, synthesis/answer, retries, web search), taken from the ledger's phase/attempt records. The top stage is named. Any stage that can't be attributed is shown as "unattributed", not spread across the others. *Proof:* the stage costs add up to the total actual cost within rounding.
9. **Allowance figures.** Daily, weekly and monthly Orbit-question counts (using both the average and the worst cost) derived from `config/economics.ts` (`monthlyAllowanceCadMicros`, `usageWindowDays`). For a fresh trial account also give `trialAllowanceUsdMicros`. The section states the formula, the USD→CAD rate used and where that rate came from (`usdToCad` needs one), and how the daily and weekly limits are derived from the config, matching how the app actually enforces them. No invented limits. If the allowance runs out too fast, there is a plain note for Jake with the figures. *Proof:* reviewer recomputes them from the config and the stated rate.
10. **Single-model comparison.** For each question, the same ledger input and output tokens priced at `config/models.ts` prices for each configured single model (or the stated comparison model), with the formula shown. It is labelled an estimate, not a measured single-model run, and no extra live single-model messages are sent. *Proof:* reviewer recomputes 2 rows.
11. **Worst 3 answers (round-1 only).** Each has its id, scores, the specific failure with the web source used to check it, and a short, attributed excerpt of the model answer at most. *Proof:* reviewer reads them.
12. **Live-use bookkeeping.** A line for every live message (expected 25, no more): number, question id, actual cost, reserved amount, outcome, plus a running total of messages and USD. The totals stay within the feature caps (100 messages, $3), and the section states how much is left for later PRs. Retried or resent questions count as extra messages. *Proof:* the table count and sum match. If the caps were exceeded, the run stops and this becomes a blocking issue.
13. **Account and environment disclosure.** The section says: a fresh synthetic account on the normal student plan, the local dev server against the existing Supabase, the app commit SHA tested (main at `735f441` or later, including PR #142), whether adaptive was on and at what effort, and what that means for the Grok 4.7 Medium route. It doesn't include the account's email, user id, any tokens or `.env.local` values. *Proof:* reviewer reads it.
14. **LIVE_MODELS off at the end.** The tester report and handoff confirm `LIVE_MODELS` was on only during the run and is now off (or removed) in the worktree's `.env.local`. Vercel, CI and production settings are untouched. *Proof:* reviewer greps `.env.local` for `LIVE_MODELS` (without printing other values) and confirms `.env.local` is not tracked.
15. **No student content or secrets in committed files.** Committed files contain only the synthetic questions, scores, numbers and at most short answer excerpts for the worst 3. No full raw transcripts, ledger dumps, account identifiers, keys or server log lines. *Proof:* reviewer reads the diff and greps it for `sk-`, `key`, `@`, `eyJ` and uuid patterns.
16. **Checks.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass. The reviewer re-runs them and records the results. *Proof:* command output.
17. **Phone and desktop.** No UI or flow changes in PR 1, so a phone (375×812) and desktop (1280×800) walkthrough isn't required. The tester report must still note any failed-turn or error states seen during the live run, with the question id and outcome. *Proof:* tester report.
18. **Release path.** The PR says `Part of #143`, and the handoff lists the measured baseline, the remaining cap, and the next action (PR 2's candidate change, chosen from round-1 failures only). It ends with auto-merge after reviewer PASS and required checks (see "Human review needed" below).

## Safeguards that apply

- Secrets stay server-side. The send script runs outside the repo and holds no committed keys.
- No student message content in logs. Synthetic questions only. Raw run logs stay outside the repo.
- Ownership/RLS and server-side eligibility are untouched. The fresh synthetic account uses the normal sign-up path with no bypasses.
- Reserve → call → reconcile: every live Orbit turn goes through the existing route. Reserved vs actual and any unsettled or uncertain reservations are reported, never hidden.
- No silent model substitution: models and fallbacks actually used are taken from the ledger and reported, including any fallback.
- Truthful citations: the "real citations" score is checked against web sources. Invented citations count as a critical failure.
- Payments stay disabled (`paymentsEnabled: false` is unchanged).
- Config values stay in `config/`, unchanged. The allowance and pricing math reads them rather than copying edited numbers into code.

## Human review needed

- **Live paid model run (25 Orbit messages, local `.env.local` only): HUMAN REVIEW REQUIRED as an authorization, which is already given.** Issue #143's "Live model tests" section says `Allowed` (at most 100 messages and $3 across the feature). The reviewer checks the run stayed within this in item 12. Going over either cap, or any production/Vercel/CI setting change, needs Noah or Jake again.
- Auth/sign-up (`lib/auth`, `proxy.ts`, `app/login`, `app/signup`), billing/budgets (`lib/billing`, `config/economics.ts`, reserve/settle code) and `supabase/migrations`: none expected. Any change to them is out of scope and blocks with HUMAN REVIEW REQUIRED.

**Classification: safe.** If the diff stays docs and fixtures only, it doesn't touch anything under "Needs a human" in `docs/code_review.md`, and the committed change makes no paid calls. The issue also labels PR 1 safe. PR 1 therefore ends with auto-merge after reviewer PASS and required checks. It becomes `needs-human` if the diff touches any path listed above or the caps were exceeded.

## Rounds

Round 0 — 2026-12-14: checklist written on `feature/143-orbit-quality-1` (base `735f441`) before any fixtures, rubric or live run. Implementation and validation pending.

Round 1 — 2026-12-14, commit `61d9748` (diff `735f441..61d9748`): **CHANGES_REQUESTED**

Problems (most serious first; both are small doc fixes, nothing in app code):

1. `docs/ORBIT_EVALUATION.md:132` — the "questions that fit" counts use `floor((limit − 28,242) / cost) + 1`, but the rubric committed before the run (`docs/ORBIT_QUALITY_RUBRIC.md:116`, `1852cca`) defines it as `floor(window limit / cost per question)`. The report doesn't say it departs from the fixed rubric. This is the student-tester's open bug. The report's formula is the more accurate one. — Done looks like: one sentence in the allowance section saying the table uses the headroom-adjusted formula on purpose, plus the rubric-formula figures next to it so later rounds can compare on either basis (avg/worst: daily 44/17, weekly 313/121, monthly 1,342/521, trial 277/107; reviewer recomputed these). Leave `docs/ORBIT_QUALITY_RUBRIC.md` unchanged, because it is fixed for the feature.
2. `docs/ORBIT_EVALUATION.md:104` — "Reserved avg" for All (25) says 28,166, but 704,137 / 25 = 28,165.48, which rounds to **28,165**. (Round 1 28,147 and held-out 28,178 are right.) — Done looks like: 28,165.

Suggestions (non-blocking):
- `docs/ORBIT_EVALUATION.md:47` — the heading date 2026-12-15 is the UTC date of the run (02:54 UTC), and the commits are dated 2026-12-14 local. Add "(UTC)" or use one convention.
- Define µ$ (1,000,000 µ$ = $1) and p50 once near the top of the section (tester readability note).
- The r1-09 answer row settled 139 µ$ above its reservation, because Grok returned 4,166 output tokens against the 4,000 `answerOutput` cap. It's correctly reported as out of scope here. But an actual cost above the reservation at row level is a reserve → reconcile concern. Put it under "Next action" in the handoff as a candidate separate issue (output cap not enforced for Grok reasoning tokens, or the reservation estimate is too low), not as part of PR 2's quality change.

Checklist status:
1. Scope — met. `git diff --stat 735f441..HEAD`: the two fixture JSONs, `docs/ORBIT_EVALUATION.md`, `docs/ORBIT_QUALITY_RUBRIC.md`, this review and the tester report. No scripts, logs, screenshots, `.env*` or AGENTS.md churn. Raw run files stay outside the repo.
2. Rubric — met. Anchors 1/3/5 for all 6 criteria, N/A rules and how N/A is left out of means, 4 critical-failure types, web-sourced fact checks with URLs recorded, and the grader named (a Claude subagent, not an Orbit model, blind).
3. Order — met. `git log --reverse`: fixtures `9e78b69` (21:50:16) → rubric `1852cca` (21:50:48) → results `20b8908`. The first ledger row is 02:54 UTC = 21:54 local, after both commits. The section quotes `1852cca` and `9e78b69`.
4. Fixture shape — met. Both files parse. Ids are unique (10 and 15). No id or question-text overlap. Each set covers all 7 categories, and every item has id/category/question/expected (+checkSources). The false-premise items (r1-06, ho-08, ho-09) name the premise in `expected` rather than in a separate `premise` field. The rubric's N/A rule says so, and I accept it. All questions are synthetic. The only real names are public figures/laureates relevant to the facts. No test file was added, and no code imports the files (grep).
5. Held-out isolation — met. The worst 3 and the next-change candidate are round-1 only (r1-07, r1-05, r1-08). Held-out lows (ho-10, ho-11) are labelled "reported only".
6. Per-question table — met. All 25 rows match `results.json`/`grades.json` field by field (scores, means, critical flag, actual, reserved, calls, per-model tokens incl. reasoning, TTFT, total, outcome). I checked this with a script outside the repo: 0 mismatches. Ledger rows sum to each row's actual/reserved, and all 50 rows settled.
7. Aggregates — met except problem 2. I recomputed every cell. Means, criterion means with n, cost avg/p50/worst, totals and ratios, latency p50/max and token totals all match.
8. Cost by stage — met. Plan 4,999 + answer 264,902 = 269,901 (R1 1,934/107,828; HO 3,065/157,074). Nothing is unattributed.
9. Allowance — met except problem 1. Limits 14,492,753 / 3,381,642 / 483,091 recomputed from `config/economics.ts` (20,000,000 CAD micros) at 1.38, and they match `windows-before.json`. The rate source is disclosed (settings/budget row/usage_windows all 1.38; pinned rate not read separately, which is acceptable as stated). The trial is 3,000,000 = `trialAllowanceUsdMicros`. There is a note for Jake.
10. Single-model estimate — met. I recomputed from answer-stage ledger tokens (cached 39,296) with `config/models.ts` prices: Grok 4.7 10,596, GPT-6.1 Sol 15,695, Sonnet 5.5 15,852, Gemini 3.6 Flash 5,945. All match. It is labelled an estimate, and no extra live sends were made.
11. Worst 3 — met. Ids, scores, the specific failure, a source URL and short attributed excerpts.
12. Live-use bookkeeping — met. 25 lines, running total 269,901 µ$ matches `run.log`/`summary.md` (25 messages, 50 settled rows). Within the step cap (25 / $1.25) and the feature cap (100 / $3). 75 messages / $2.73 remain.
13. Environment disclosure — met. App `735f441`, adaptive on, medium effort, Haiku 5.5 planner → Grok 4.7 Medium answer (ledger `apiModel` grok-4.7, effort medium). No email, user id or tokens.
14. LIVE_MODELS off — met. The worktree `.env.local` has `LIVE_MODELS=off`, and `.env.local` is git-ignored (`.gitignore:34`). The tester also confirms the inherited-env override was neutralised for the dev server. The main checkout's `.env.local` has `LIVE_MODELS=on` from before this feature (tester note). That is outside this PR, but Noah should know.
15. No secrets/student content — met. I grepped `git diff 735f441..HEAD` for `sk-`, `eyJ`, uuid, `@name`, `api_key` and `secret`. The only hits are the checklist/tester text describing the grep itself.
16. Checks — met (see below).
17. Phone/desktop — not applicable (no UI change). The tester report records no failed or incomplete turns (25/25 complete, HTTP 200).
18. Release path — not verifiable yet. The handoff and PR description come after PASS (Agent loop step 6).

Safeguards: secrets server-side (met; no keys committed), no student content in logs (met; synthetic only), ownership/RLS/eligibility untouched (met), reserve → call → reconcile (met: every turn went through the route, all rows settled, and the one row-level overrun is disclosed), no silent substitution (met: the ledger shows the models used, no fallback), truthful citations (graded against web sources), payments disabled (`paymentsEnabled: false` unchanged), config unchanged (met).

Checks run by the reviewer at `61d9748`:
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test` (inherited shell env): exit 1. 4 failed / 1526 passed (1530), all in `app/api/chat/route.test.ts`, caused by the exported `TAVILY_API_KEY`. That is an environment issue: this diff touches no code.
- `env -u TAVILY_API_KEY npm test`: exit 0. 146 files, 1530/1530 passed.
- `npm run build`: exit 0.

HUMAN REVIEW: none required for the committed diff. It touches no `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts` or `supabase/migrations`, and makes no paid calls. The 25-message live run was already authorized by issue #143 ("Live model tests: Allowed") and stayed within its caps. The classification stays **safe** (auto-merge after PASS).

Round 2 — 2026-12-14, commit `81f8907` (diff `b64d02c..81f8907`, full PR diff `735f441..81f8907`): **PASS**

Both round-1 problems are fixed:
1. Allowance formula (`docs/ORBIT_EVALUATION.md`, allowance section): the report now says on purpose that it uses the headroom-adjusted formula and how that differs from the rubric's `floor(limit / cost)`. Both columns are shown: 43/44, 311/313, 1,340/1,342, 276/277 at average cost, and 17, 121, 521, 107 at worst cost. These match my recompute. This closes the student-tester's open bug. `git diff 1852cca..HEAD -- docs/ORBIT_QUALITY_RUBRIC.md benchmarks/fixtures` is empty, so the rubric and fixtures are unchanged.
2. Reserved avg for All (25) now reads 28,165. Correct.

The suggestions are also taken up: the heading has "(UTC)", and µ$ and p50 are defined. The r1-09 overrun follow-up still belongs under "Next action" in the handoff, which the updater writes at step 6.

Re-check: I re-ran the table verification script (outside the repo) against `results.json` and `grades.json`, with 0 mismatches. The delta adds no secrets or identifiers (grepped for `sk-`, `eyJ` and uuid). Scope is unchanged: the two fixtures, two docs, the review and the tester report. All checklist items 1–17 are met as recorded in Round 1. Item 18 (handoff and PR description saying `Part of #143`, with the remaining cap and next action) is due at Agent loop step 6.

Checks run by the reviewer at `81f8907`:
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `env -u TAVILY_API_KEY npm test`: exit 0, 146 files, 1530/1530 passed. With the inherited shell env, 4 tests in `app/api/chat/route.test.ts` fail because `TAVILY_API_KEY` is exported (seen in Round 1 at `61d9748`; not re-run at `81f8907`). That is an environment issue: the diff touches no code.
- `npm run build`: exit 0.

HUMAN REVIEW: none required for the committed diff (docs and fixtures only; no auth, billing, `config/economics.ts` or migrations; no paid calls). The live run was authorized by issue #143 and stayed within its caps. Classification: **safe**, so this PR auto-merges once required checks pass.
