Part of #143

## What this gives us

Nothing changes for students in this PR. It sets up the measuring stick for Orbit Mode quality, and records the first real measurement of how well Orbit answers hard first-year questions and how fast it uses a student's allowance.

Headline baseline (25 live questions, 2026-12-15 UTC):
- **Quality:** average 4.63 / 5 across all 25 questions (10 round-1 questions: 4.70; 15 held-out questions: 4.59). No critical failures: no invented citations, no confidently wrong core facts, no accepted false premises.
- **Weakest area:** questions that need recent information, such as a 2026 Nobel Prize or the 2026 World Cup final. Orbit honestly declines but gives no answer.
- **Cost:** about $0.011 per Orbit question on average, $0.028 at worst. The Grok 4.7 answer stage is 98% of that, and the Haiku planner adds about 2%.
- **Allowance:** a student can ask about 43 Orbit questions a day, about 1,340 a month, or about 276 on the $3 trial. That is 17, 521 and 107 if every answer cost as much as the worst one. The allowance is not running out fast.

## What changed

Fixtures and rubric, committed before any live call or grading:
- `benchmarks/fixtures/orbit-quality-round-1.json`: 10 synthetic round-1 questions (`9e78b69`).
- `benchmarks/fixtures/orbit-quality-heldout.json`: 15 synthetic held-out questions, used only to accept or reject later changes (`9e78b69`).
- `docs/ORBIT_QUALITY_RUBRIC.md`: the fixed 1–5 grading rubric for six criteria, with N/A rules, a critical-failure definition, web-verified grading and how allowance counts are computed (`1852cca`).

Results:
- `docs/ORBIT_EVALUATION.md`: new section "Orbit quality rounds (#143) — Round 1 baseline, 2026-12-15 (UTC)". It contains:
  - environment;
  - per-question scores, cost, tokens and latency for all 25 questions;
  - aggregates;
  - cost by stage;
  - allowance limits and questions that fit;
  - the single-model cost estimate;
  - the worst 3 round-1 answers with sources;
  - the live-use ledger.

  One existing sentence was clarified: it now says no live comparison exists *under the orbit-evaluation-v1 protocol*, so it doesn't contradict the new section.

Process files:
- The review, the tester report and the feature handoff (`docs/handoffs/2026-12-14-orbit-quality.md`).

There are no app code, config, prompt, routing, limit, pricing or model changes.

## How it was tested

- **Live run (allowed by the issue, local only):**
  - 25 Orbit messages from a fresh synthetic trial account, on the local dev server against the existing Supabase, with adaptive on and Medium effort.
  - All 25 turns completed, and all 50 ledger rows settled. Actual cost was $0.27 against $0.70 reserved.
  - `LIVE_MODELS` was on only during the run and is off again. Vercel, CI and production were not touched.
- **Grading:** a Claude reviewer subagent (not an Orbit model) graded blind to model and cost, and checked facts with web sources. Source URLs are recorded.
- **Checks:**
  - `npm run lint`, `npm run typecheck` and `npm run build`: all exit 0.
  - `npm test`: 1530/1530 passed with `TAVILY_API_KEY` unset. With the agent shell's inherited environment, 4 tests in `app/api/chat/route.test.ts` fail. The exported `TAVILY_API_KEY` adds a web-search tool, so this is an environment issue, not caused by this diff.
- **Phone and desktop:** not applicable. There is no UI change, and the live run saw no error or failed-turn states.
- **Tester findings:** one minor doc bug. The report and rubric used different "questions that fit" formulas. It was fixed by explaining the headroom formula and showing both results.
- **Reviewer findings:** that formula point, plus a rounding fix (all-25 average reservation is 28,165). Both are fixed.

## Reviewer verdict

PASS at `81f8907`, recorded in `docs/reviews/feature-143-orbit-quality-1.md`.

## HUMAN REVIEW REQUIRED

None for this diff. It is docs and fixtures only and touches no auth, billing, economics config or migrations. The live paid run was already authorized in issue #143 and stayed within its caps: 25 / 100 messages and $0.27 / $3, leaving 75 messages and $2.73.

## Not verified yet / next step

- This is one run of 25 questions, so small score differences are noise. The single-model comparison is a pricing estimate, not a measured run.
- Next: PR 2 will try one prompting change for recent-information questions, chosen from round-1 failures only. It will be kept only if held-out quality doesn't drop and cost per question rises no more than 10%.
- Separate follow-ups for Noah are listed in the handoff:
  - one answer settled 139 µ$ (millionths of a dollar) over its reservation;
  - the agent shell's exported env vars override `.env.local`.

## Rollback

Revert this PR. It is docs and fixtures only, with no runtime effect.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
