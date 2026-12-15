# Tester report: feature/143-orbit-quality-1

**1 minor doc bug found** (rubric formula vs. report formula for "questions that fit"). No app bugs. No phone/desktop
walkthrough: this PR is docs and fixtures only, with no UI change.

## Baseline live run (issue #143, "Live model tests: Allowed")

- 25 / 25 messages sent, one new chat each, `POST /api/orbit` with `thinkingLevel: "medium"`, synthetic trial account
  made through normal sign-up on the local dev server (port 3043). No identifiers are committed.
- **25 / 25 complete.** HTTP 200 on every turn, no failed, partial or incomplete turns, no error events, no error
  states observed. Every turn had 2 ledger rows (planner `orbit_plan` on Haiku 5.5, `orbit_adaptive_answer` on
  Grok 4.7 Medium) and all 50 rows settled. No retries or resends.
- Cost: 269,901 µ$ ($0.27) actual against a step cap of $1.25 and 25 messages; 704,137 µ$ reserved and all released.
  Usage windows afterwards showed 0 reserved.
- **Env-override gotcha.** The session shell already exported `LIVE_MODELS=on` and provider keys, and Next.js does not
  let `.env.local` override variables that are already in the process environment. So flipping `.env.local` alone
  would not have controlled live mode. The dev server was started with those inherited variables unset in its own
  process, so the worktree `.env.local` was the only source. Separately, the main checkout's `.env.local` already had
  `LIVE_MODELS=on` before this feature started; it was not touched.
- **`LIVE_MODELS=off` afterwards:** confirmed in the worktree `.env.local` while writing this report. The dev server
  is not running. Vercel, CI and production settings were not touched.
- Raw results stayed outside the repo (side-session notes folder, `143-runs/baseline/`).

## Spot-check of `docs/ORBIT_EVALUATION.md` (#143 section) and `docs/ORBIT_QUALITY_RUBRIC.md`

Five figures checked against `results.json` / `summary.md`. All match:

1. r1-04 Haiku tokens 649/223, Grok 2164/743 (574 reasoning): match the ledger rows.
2. r1-09 answer row 27,608 actual vs 27,469 reserved = 139 µ$ over, Grok 4,166 output (3,443 reasoning): match.
3. ho-09 Haiku 670/292, Grok 2180/1844 (857), actual 12,565: match.
4. Grok totals 54,529 in / 35,798 out / 26,563 reasoning (74%), and stage split planner 4,999 / answer 264,902: match.
5. Allowance limits 14,492,753 / 3,381,642 / 483,091 at 1.38, the "fits" counts 43/17, 311/121, 1,340/521 and
   276/107, and TTFT p50 13.2 s: recomputed and match.

No email, user id, password, token or key in committed files: `git diff 735f441..HEAD` grepped for `@` (only diff
hunk headers), uuid patterns, `eyJ`, `sk-`, `password`, `secret`, `api_key`, `example.test`, `uwo.ca`. No hits.

## Bug

**Minor: rubric and report use different formulas for "questions that fit".**
Where: `docs/ORBIT_QUALITY_RUBRIC.md`, "How allowance counts are computed" (last paragraph), vs `docs/ORBIT_EVALUATION.md`,
"Allowance: how many Orbit questions fit".
Steps: 1. Read the rubric: it defines questions that fit as `floor(window limit / cost per question)`. 2. Read the
report: it uses `floor((limit − 28,242) / cost) + 1`.
Expected: one formula, since the rubric is meant to stay fixed across rounds. Actual: the report's numbers are one
lower in some cells than the rubric formula gives (daily at average cost: rubric 44, report 43). The report's
formula is the more accurate one (it accounts for the reservation headroom the rubric itself mentions), but a later
round following the rubric literally would not be comparable. Suggest noting in the report that it deliberately
uses the headroom-adjusted formula, or fixing the rubric in its own versioned commit.

## Confusing for a first-year reader (not bugs)

- "µ$" and "micros" appear before they are explained; one line like "1,000,000 µ$ = $1" near the top would help.
- "TTFT", "p50" and "nearest rank" are jargon. TTFT is defined under the table; p50 is not.
- The report says the pinned `usage_limit_accounts` rate "was not read separately", while the rubric asks to quote
  which of the three sources the rate came from. The report explains why it doesn't matter (all are 1.38), which is
  fine, but it is not strictly what the rubric asks.

## Not checked

- Phone/desktop screens, signed-out and cross-account checks: not applicable (no UI or route change in this PR).
- No model calls were made and no dev server was started for this report.
- Grading quality itself (the scores) was not re-graded.

Test files added or changed: none.
