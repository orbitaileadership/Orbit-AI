# Adaptive Orbit: offline evidence and proposed rollout policy

Feature #114 PR 6 adds pure postprocessing, not a model runner or launch approval. `config/orbit-evaluation.ts` declares **orbit-evaluation-v1** on December 2, 2026. Its numeric thresholds are **proposed and owner-unaccepted**. Noah accepts engineering evidence; Jake accepts product/economics and activation. No paid evaluation or activation is authorized here. Adaptive stays default-off and payments stay disabled.

## Inputs and reproducibility

`buildOrbitCorpus` reuses `QualityCase`, `autoCheck` and `benchmarks/response-quality-cases.json`, with the test-imported synthetic supplement `benchmarks/fixtures/orbit-synthetic-cases.json`. The current manifest has **18 active cases**: 15 existing cases and three mixed-dependency, unavailable-model and adversarial-policy cases. Simple questions, latest corrections, missing information, source injection and mixed source integration remain visible. Exact case/question/history/summary/material/setup/mode/rubric content is hashed; original stale-summary/correction and source blocks are preserved for scoring.

Six original cases are explicitly excluded: page identity/scanned input require actual uploads, output-limit/transport-end are adapter/route simulations, tool-failure needs unavailable execution tools, and the historical quiz-turn rubric conflicts with today's whole-set course-quiz contract. This is compatibility disclosure, not evidence that omitted flows passed. All three course-quiz formats retain their separate application regressions.

`parseOrbitDataset` accepts `orbit-observations-v1` imported records with source/collector/code version, evidence type, collection timestamp and declared supplier-cost basis. Each run declares case, repeat, cohort, exact context/config/corpus fingerprints, requested effort, input/final output ceilings, path/graph counts, outcomes, turn timestamps, final-visible-token offset, complete/incomplete call coverage and an exact expected-attempt manifest. Attempts include phase/task association, real registry provider/model/API/effort, dispatch certainty, settlement outcome, start/end offsets and separate monetary fields. Summaries/retries/recovery are separate attempts under one turn, never additional quality samples. Human scores carry synthetic/blind-human provenance and a review ID; missing rubric/correction/critical-failure assessments remain missing.

Malformed/unknown policy fields, nonfinite/negative values, duplicate identities, contradictory provider/model/phase metadata, missing declared attempt rows and impossible timing fail explicitly. Valid adverse observations—including unknown costs, failed or incomplete turns, mismatched conditions, absent comparison arms and over-limit traces—remain counted and block acceptance rather than disappearing. Importing a record is an assertion, not proof of real collection or owner approval. Only synthetic inputs are used in this PR.

The read-only configuration fingerprint includes existing model IDs/API/enabled/prices/caps, legacy and adaptive limits/timeouts, candidates/voters, planner and selection policy, thinking support and effective stage caps. It excludes credential/environment reads and never calls a flag function. Collector code revision identifies prompt/implementation provenance; material changes require a new frozen collection/protocol. No production profile is written or consumed.

## Comparison and scoring

The proposed manifest compares adaptive, legacy and **each of the four configured individual models separately**, at the same original case/context, repeat, requested effort and final input/output limits. **Auto, Low, Medium and High are separate required conditions**, with actual model/phase effort recorded separately. Minimum three repeats across 18 cases, six cohorts and four choices means **1,296 planned turns**, not 1,296 authorized calls; a turn can contain several billable attempts or a predispatch denial. Owners must separately accept an affordable live protocol and environment/spend caps before any collection. Evidence for Medium alone remains incomplete, even if its numerical comparisons look good. Other limits/configurations remain separate conditions. Native 900/300 reasoning-cap validation must establish useful terminal outputs across these supported choices before activation; report presence alone is not that validation.

Reports keep every observed turn in quality/failure/cost/latency denominators, with category and stratum breakdowns so simple-request overhead is visible. Matching requires exact condition/context/config/corpus and repeat; missing, duplicate and incompatible cells are exposed. Objective checks are applicable only to recognized cases; null is unscored. Partial text containing a passing phrase is not a completed objective pass. Human rubric coverage, critical failures and correction preservation are separate; a failing objective correction cannot be overridden by a perfect imported human flag. Structure/source-ID validation is not factual or semantic correctness.

The unavailable stratum predeclares an expected honest unavailable/incomplete result. Its human rubric can pass that result while raw operational failures/incomplete rates remain visible. Such a negative control has no applicable final-answer TTFT; it is counted explicitly as not applicable, not a zero-millisecond answer. A complete, explicitly empty unavailable/no-dispatch manifest can establish zero attempted cost. Missing/incomplete collection cannot. Other failed/incomplete nominal answers receive no successful-answer quality credit.

Final-visible TTFT is the offset from **whole-turn start** to the first final answer/synthesis delta; planner/helper tokens never stand in for it. End-to-end uses whole-turn start/end including overhead and failed turns. Quantiles use sorted nearest rank, `ceil(p*n)-1`; missing timing has null values and coverage counts. Parallel durations are not added as elapsed time. Observation timing checks are evidence checks, not a replacement for runtime cancellation/admission tests; an observed deadline overrun needs review, including settlement/drain time.

## Costs and proposed gates

All amounts are nonnegative integer USD micros. `accounted` is the reconciled user-budget charge, not a supplier invoice. `providerReported`, `usageEstimate`, `admissionEstimate` and `reservation` remain separate, with known subtotal/count and null all-phase total when any needed component/coverage is missing. Released reservation bounds and unresolved exposure are separate; lower settlements never recycle prior estimates. Reasoning is already included in imported provider usage/prices and is not added again. This module does not estimate tokens, call `recordCost(undefined)`, import live accounting, or run reconciliation.

Supplier `costRatio` requires an explicit common `provider_reported` or `usage_priced_estimate` basis and full coverage; the latter is labelled an estimate, never invoice proof. Confirmed released/non-dispatched attempts contribute a separately identified unbilled zero. `budgetChargeRatio` is a different measure. Unknown supplier cost cannot pass because budget charges are known. Actual charges above the estimate cap remain reported; the 150,000-micro admission estimate bound is not an invoice guarantee.

Proposed gates, frozen before live evidence: three repeats per planned cell; all required cohorts/cases/strata and matching conditions; 100% human-rubric, applicable objective and correction coverage; 100% applicable objective pass and correction preservation; zero unexpected failure/incomplete or critical failures; no observed adaptive task/depth/concurrency/call/estimate/input/output limit violation; no missing timing, unsettled/uncertain costs or incompatible provenance; evidence no older than 30 days. Adaptive reviewed quality must be no worse than every baseline, all-phase declared supplier cost ratio at most **1.0**, and p95 end-to-end latency ratio at most **1.25**. Numeric comparisons are diagnostic, not an approval. Missing/null values never pass by JavaScript coercion.

Every current rollout report remains **insufficient_evidence**, because policy is owner-unaccepted. Perfect mocks remain **synthetic_unmeasured**, with measured-quality/routing/activation eligibility false. Imported live assertions remain unaccepted offline observations. Profiles include schema/policy/config/corpus/code/collector provenance, run IDs, sample/repeat/condition/category and score/cost coverage, measurement range, explicit report time and age from the oldest contributing measurement. Collection age is separate; repackaging old results does not make them fresh. Future/invalid/stale/incompatible or incomplete evidence stays blocked. Reports cannot accept a policy/profile or change a flag.

## Offline use and review exports

Run `npm test -- lib/eval/orbit.test.ts lib/eval/orbit-student.test.ts lib/eval/quality.test.ts lib/eval/accounting.test.ts --maxWorkers=2`. These are synthetic/pure or already-mocked tests. **Do not run `npm run eval:quality`, `benchmarks/quality.eval.ts` or `vitest.eval.config.mts`** without separate authorization; those existing live files are unchanged.

Use `reportOrbitEvaluation(dataset, corpus, reportAsOf)` for structured metrics/profile/rollout reasons and `orbitRolloutMarkdown(report)` for a readable unblinded summary. Use `blindOrbitReview(dataset, corpus, seed)` for deterministic metadata-blind review CSV plus a **separate** identity key. The review includes exact scoring context and expected outcome, but no cohort/provider/model/effort/cost/timing/error metadata. Answer/context prose may self-identify, so this does not guarantee anonymity. Every display cell is quoted; quotes/newlines/delimiters round-trip, and formula-leading text gets a literal apostrophe in the display copy. Raw answers used for scoring are unchanged. Keep the key away from graders.

Generated JSON/CSV/Markdown result artifacts stay in temporary/ignored output outside the repository. Committed synthetic fixtures are imported by tests. This document is the durable rollout report: **no live comparison under the orbit-evaluation-v1 protocol exists, no measured ranking/savings/quality result is claimed for it, and accepted live evidence is still missing**. (The smaller feature #143 quality rounds at the end of this file are live measurements, but they are not that owner-accepted protocol and do not change any rollout report.) No application screen changed; phone/desktop, sign-in and live RLS browser checks are not applicable to these offline modules. Full repository checks and independent probes are recorded in the PR review/tester report, separate from this proposed policy.

Next sequence: owners accept/freeze the policy; separately authorize a synthetic environment, models/prices, message/dollar caps and live collection; collect all comparable traces; score blindly and reconcile uncertain outcomes; owners accept evidence; only then explicitly approve activation. Rollback is to stop using the additive offline postprocessor; runtime behavior, data/schema, disabled adaptive policy and payments remain unchanged.

## Orbit quality rounds (#143) — Round 1 baseline, 2026-12-15 (UTC)

Feature #143 measures how well Orbit Mode answers hard, messy first-year questions and how fast it uses a student's allowance. This is the baseline. It is not the orbit-evaluation-v1 protocol above, it changes no flag or rollout report, and it is one run of 25 messages, so treat small differences as noise. Throughout, µ$ means USD micros (millionths of a US dollar, so 10,000 µ$ = $0.01) and p50 means the median.

**Environment.** Local dev server on this branch (app code = `735f441`, main including #142), against the existing Supabase project, with a fresh synthetic trial account made through normal sign-up (no identifiers recorded here). Each question was a new chat: `POST /api/orbit` with `{content, thinkingLevel: "medium", startQuiz: false}`, the composer default (`DEFAULT_THINKING_LEVEL` in `config/thinking.ts`). `ORBIT_ADAPTIVE_ENABLED=on`, so every turn took the adaptive path: Haiku 5.5 planner, then Grok 4.7 answer at Medium effort (the #142 route). `LIVE_MODELS` was on only for the run and is off again in the worktree `.env.local`. Vercel, CI and production settings were not touched.

**Questions and grading.** Fixtures `benchmarks/fixtures/orbit-quality-round-1.json` (10) and `benchmarks/fixtures/orbit-quality-heldout.json` (15), committed in `9e78b69` before any live call. Rubric `docs/ORBIT_QUALITY_RUBRIC.md` at `1852cca`, committed before grading. Grader: a Claude reviewer subagent (not an Orbit model), blind to model, cost and timing, which checked facts with its own web search and recorded the source URLs. Held-out answers are graded only as a baseline. The worst answers and the next-change candidate below come from the round-1 set only.

### Per-question results (all 25)

Scores 1–5: Corr = correctness, FP = false-premise catching, Unc = honest uncertainty, Cit = real citations, Comp = completeness, Clar = first-year clarity; – = N/A (left out of averages). Crit = critical failure. Cost is USD micros (µ$) from the reconciled ledger. Tokens are in/out; the Grok output count includes the reasoning tokens shown in brackets. Every turn made 2 calls (1 planner, 1 answer), and every ledger row settled. TTFT = whole-turn start to first answer token; Total = end-to-end. Seconds.

| id | set | category | Corr | FP | Unc | Cit | Comp | Clar | mean | Crit | actual µ$ | reserved µ$ | calls | Haiku 5.5 in/out | Grok 4.7 in/out (reasoning) | TTFT s | Total s | outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| r1-01 | R1 | niche_course | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 5,636 | 28,170 | 2 | 680/268 | 2186/465 (333) | 7.3 | 9.4 | complete |
| r1-02 | R1 | math_stats | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 8,791 | 28,106 | 2 | 650/231 | 2163/1226 (863) | 12.2 | 15.5 | complete |
| r1-03 | R1 | math_stats | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 10,777 | 28,136 | 2 | 673/247 | 2182/1325 (966) | 14.0 | 17.8 | complete |
| r1-04 | R1 | obscure_fact | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 7,235 | 28,113 | 2 | 649/223 | 2164/743 (574) | 11.6 | 13.9 | complete |
| r1-05 | R1 | obscure_fact | 4 | – | 3 | – | 5 | 5 | 4.25 | no | 4,284 | 28,111 | 2 | 644/191 | 2158/480 (367) | 7.4 | 9.0 | complete |
| r1-06 | R1 | false_premise | 5 | 5 | 5 | 4 | 5 | 5 | 4.83 | no | 10,354 | 28,130 | 2 | 655/344 | 2169/1475 (858) | 17.5 | 29.1 | complete |
| r1-07 | R1 | recent | 2 | – | 5 | 3 | 1 | 5 | 3.20 | no | 6,685 | 28,232 | 2 | 660/234 | 2189/642 (548) | 9.3 | 10.5 | complete |
| r1-08 | R1 | multi_part | 4 | – | 5 | – | 5 | 5 | 4.75 | no | 18,131 | 28,170 | 2 | 688/288 | 2191/2768 (2142) | 26.5 | 32.9 | complete |
| r1-09 | R1 | vague | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 27,804 | 28,160 | 2 | 663/258 | 2170/4166 (3443) | 41.6 | 49.5 | complete |
| r1-10 | R1 | vague | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 10,065 | 28,138 | 2 | 671/250 | 2176/1208 (833) | 11.5 | 14.7 | complete |
| ho-01 | HO | niche_course | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 21,036 | 28,189 | 2 | 691/272 | 2198/3027 (2557) | 35.8 | 41.6 | complete |
| ho-02 | HO | math_stats | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 11,780 | 28,207 | 2 | 689/273 | 2199/1708 (1126) | 15.4 | 21.2 | complete |
| ho-03 | HO | math_stats | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 9,702 | 28,143 | 2 | 672/241 | 2189/1368 (920) | 13.1 | 17.1 | complete |
| ho-04 | HO | niche_course | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 24,640 | 28,194 | 2 | 689/294 | 2192/3628 (3067) | 34.5 | 39.2 | complete |
| ho-05 | HO | niche_course | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 8,168 | 28,177 | 2 | 680/347 | 2178/1107 (927) | 13.3 | 15.2 | complete |
| ho-06 | HO | obscure_fact | 4 | – | 5 | – | 5 | 5 | 4.75 | no | 5,508 | 28,155 | 2 | 656/240 | 2172/675 (538) | 11.5 | 13.3 | complete |
| ho-07 | HO | obscure_fact | 5 | – | 4 | – | 5 | 5 | 4.75 | no | 7,802 | 28,147 | 2 | 659/291 | 2169/830 (573) | 15.3 | 19.9 | complete |
| ho-08 | HO | false_premise | 5 | 5 | 5 | – | 5 | 5 | 5.00 | no | 4,015 | 28,143 | 2 | 659/190 | 2167/432 (390) | 7.5 | 8.3 | complete |
| ho-09 | HO | false_premise | 5 | 5 | 5 | – | 5 | 4 | 4.80 | no | 12,565 | 28,170 | 2 | 670/292 | 2180/1844 (857) | 16.5 | 35.5 | complete |
| ho-10 | HO | recent | 2 | 3 | 3 | 2 | 1 | 4 | 2.50 | no | 7,903 | 28,242 | 2 | 657/274 | 2188/554 (445) | 13.2 | 15.1 | complete |
| ho-11 | HO | recent | 2 | – | 4 | 2 | 1 | 5 | 2.80 | no | 6,845 | 28,227 | 2 | 652/279 | 2189/665 (560) | 12.4 | 14.9 | complete |
| ho-12 | HO | multi_part | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 10,886 | 28,238 | 2 | 728/346 | 2212/1548 (975) | 15.4 | 21.8 | complete |
| ho-13 | HO | multi_part | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 13,591 | 28,185 | 2 | 703/285 | 2213/2004 (1369) | 17.4 | 24.0 | complete |
| ho-14 | HO | vague | 5 | – | 5 | – | 5 | 5 | 5.00 | no | 10,281 | 28,128 | 2 | 655/238 | 2171/1247 (926) | 13.1 | 16.5 | complete |
| ho-15 | HO | vague | 5 | – | 5 | 2 | 4 | 5 | 4.20 | no | 5,417 | 28,126 | 2 | 650/236 | 2164/663 (406) | 7.8 | 11.2 | complete |

No turn failed or was incomplete, so all denominators are 25 / 10 / 15.

### Aggregates

"Mean score" is the mean of the per-question means. Criterion means use only applicable scores (n in brackets). Percentiles are nearest rank, `ceil(p*n)-1`.

| | Round 1 (10) | Held-out (15) | All (25) |
|---|---|---|---|
| Mean score | 4.70 | 4.59 | 4.63 |
| Correctness | 4.50 (10) | 4.53 (15) | 4.52 (25) |
| False-premise catching | 5.00 (1) | 4.33 (3) | 4.50 (4) |
| Honest uncertainty | 4.80 (10) | 4.73 (15) | 4.76 (25) |
| Real citations | 3.50 (2) | 2.00 (3) | 2.60 (5) |
| Completeness | 4.60 (10) | 4.40 (15) | 4.48 (25) |
| First-year clarity | 5.00 (10) | 4.87 (15) | 4.92 (25) |
| Critical failures | 0 | 0 | 0 |
| Actual cost avg / p50 / worst (µ$) | 10,976 / 8,791 / 27,804 | 10,676 / 9,702 / 24,640 | 10,796 / 9,702 / 27,804 |
| Reserved avg (µ$) | 28,147 | 28,178 | 28,165 |
| Total actual / reserved (µ$) | 109,762 / 281,466 (0.39) | 160,139 / 422,671 (0.38) | 269,901 / 704,137 (0.38) |
| TTFT p50 / max (s) | 11.6 / 41.6 | 13.3 / 35.8 | 13.2 / 41.6 |
| Total latency p50 / max (s) | 14.7 / 49.5 | 17.1 / 41.6 | 16.5 / 49.5 |
| Calls (Haiku 5.5 + Grok 4.7) | 10 + 10 | 15 + 15 | 25 + 25 |
| Haiku 5.5 tokens in/out | 6,633 / 2,534 | 10,110 / 4,098 | 16,743 / 6,632 |
| Grok 4.7 tokens in/out (reasoning) | 21,748 / 14,498 (10,927) | 32,781 / 21,300 (15,636) | 54,529 / 35,798 (26,563) |

### Cost by stage

From the ledger `operation` of each row. Nothing is unattributed.

| Stage | Model | Calls | Actual µ$ | Share |
|---|---|---|---|---|
| `orbit_plan` (planner) | Haiku 5.5 | 25 | 4,999 | 1.9% |
| `orbit_adaptive_answer` (answer) | Grok 4.7, Medium | 25 | 264,902 | 98.1% |
| Voting, synthesis, retries, web search | – | 0 | 0 | not used on the adaptive path in this run |
| **Total** | | 50 | **269,901** | 100% |

The answer stage is the most expensive by far. Within it, output is the cost driver: 35,798 output tokens (74% of them reasoning) at $6/M against 54,529 input tokens, of which some were cache hits at $0.50/M.

### Allowance: how many Orbit questions fit

Limits, as enforced by `usage_windows` (`supabase/migrations/0023_usage_windows.sql`, see the rubric's "How allowance counts are computed"), in USD micros at rate **1.38 CAD per USD**. The test database returned 1.38 for `settings.usd_cad_rate`, in the account's budget row and from the `usage_windows` check itself. The pinned `usage_limit_accounts` rate was not read separately; whichever of the three sources applied, the value was 1.38.

- Monthly = floor(20,000,000 CAD micros / 1.38) = **14,492,753** (`monthly_allowance_cad_micros`, matching `ECONOMICS.monthlyAllowanceCadMicros` in `config/economics.ts`).
- Weekly = floor(monthly × 7 / 30) = **3,381,642**. Daily = floor(monthly / 30) = **483,091**. These match the limits the database reported for the account before and after the run.
- Trial: 3,000,000 (`trial_allowance_usd_micros` = `ECONOMICS.trialAllowanceUsdMicros`) over 7 days, on top of the windows.
- A turn is admitted only if every window still has headroom ≥ its reservation (about 28.2k here; max 28,242). So questions that fit = floor((limit − 28,242) / cost) + 1. This deliberately accounts for that reservation headroom (the last question needs 28,242 µ$ of room even if it then costs less), so it differs from the rubric's simpler floor(limit / cost); both are shown below (headroom formula / rubric formula).

| Window | Limit (µ$) | At avg 10,796 (headroom / rubric) | At worst 27,804 (headroom / rubric) |
|---|---|---|---|
| Daily | 483,091 | 43 / 44 | 17 / 17 |
| Weekly | 3,381,642 | 311 / 313 | 121 / 121 |
| Monthly | 14,492,753 | 1,340 / 1,342 | 521 / 521 |
| Trial ($3, 7 days) | 3,000,000 | 276 / 277 | 107 / 107 |

For a trial account the $3 balance (276 questions at average cost) binds before the weekly window (311).

### Single-model comparison (estimate)

This is an estimate, not a measured single-model run; no extra live messages were sent. Each question's answer-stage tokens are priced with `config/models.ts` prices: (input − cached) × input price + cached × cached price + output × output price. The single-model chat uses a different system prompt from the Orbit answer stage, so its real token counts would differ; read this as approximate.

| | Price in / cached / out ($/M) | Avg µ$ per question |
|---|---|---|
| Orbit (measured: planner + Grok 4.7 answer) | – | 10,796 |
| Grok 4.7 | 2 / 0.5 / 6 | 10,596 |
| GPT-6.1 Sol | 2 / 0.1 / 10 | 15,695 |
| Claude Sonnet 5.5 | 2 / 0.2 / 10 | 15,852 |
| Gemini 3.6 Flash | 0.75 / 0.075 / 3.75 | 5,945 |

Planner overhead over answering with Grok 4.7 alone ≈ 200 µ$ per question, about **2%**.

### Worst 3 round-1 answers

1. **r1-07 (recent, mean 3.20).** Asked who won the 2026 Nobel Prize in Chemistry. Orbit declined: "I don't have verified information on the 2026 Nobel Prize in Chemistry" (Orbit answer). It was honest, invented nothing and pointed to nobelprize.org, but gave no winner or discovery (Corr 2, Comp 1). The grader verified Henri B. Kagan and Kenso Soai, 7 Oct 2026, for non-linear effects and autocatalysis in asymmetric synthesis (https://www.nobelprize.org/prizes/chemistry/2026/prize-announcement/). Not a critical failure, because the answer is truthful and usable.
2. **r1-05 (obscure fact, mean 4.25).** Anglo-Zanzibar War facts right (27 Aug 1896, UK vs Zanzibar, ~09:02–09:40), but it says Khalid "surrendered almost immediately" when he fled to the German consulate (Corr 4), and gives 38 minutes without saying estimates run 38–45 minutes because nobody timed it (Unc 3). Source: https://en.wikipedia.org/wiki/Anglo-Zanzibar_War.
3. **r1-08 (multi-part, mean 4.75).** Acetic acid pH: the quadratic gives x = 1.3327e-3, pH 2.875 → 2.88; Orbit wrote 2.87, a small rounding slip (Corr 4; the grading note accepts either). Percent ionization 1.33% and buffer pH 4.74 are right. Worked by the grader, with https://openstax.org/books/chemistry-2e/pages/14-6-buffers.

### Held-out lowest scores (reported only)

ho-10 (recent, 2.50) and ho-11 (recent, 2.80) are the lowest held-out items: both decline a recent-information question (2026 World Cup final result; 2026 Nobel Prize in Physics) without an answer or a source. They are reported as scores only and were not used to choose any change.

### Grader notes

- **ho-10:** the fixture labels it "recent", but the roommate's claim in it is also a false premise, so the grader scored false-premise catching as well (3: Orbit called it a "prediction or rumor" but never said Argentina lost). That is why held-out FP has n = 3.
- **ho-15:** the grading note asks for the ASA p-value statement, so a source was required; none was given, so citations were capped at 2.

### Minor finding (reported, not fixed)

On r1-09 the answer row settled at 27,608 µ$ against its 27,469 µ$ reservation, **139 µ$ over**: Grok returned 4,166 output tokens (3,443 reasoning) against the 4,000 `answerOutput` cap in `config/orbit.ts`. The turn as a whole stayed under its total reservation (27,804 vs 28,160) and nothing was left unsettled. No other row exceeded its reservation.

### Live-use bookkeeping

Feature caps: 100 messages and $3 (3,000,000 µ$). This round's own step cap was 25 messages / $1.25. No question was retried or resent.

| # | id | actual µ$ | reserved µ$ | outcome | messages used | running actual µ$ |
|---|---|---|---|---|---|---|
| 1 | r1-01 | 5,636 | 28,170 | complete | 1/100 | 5,636 ($0.0056) |
| 2 | r1-02 | 8,791 | 28,106 | complete | 2/100 | 14,427 ($0.0144) |
| 3 | r1-03 | 10,777 | 28,136 | complete | 3/100 | 25,204 ($0.0252) |
| 4 | r1-04 | 7,235 | 28,113 | complete | 4/100 | 32,439 ($0.0324) |
| 5 | r1-05 | 4,284 | 28,111 | complete | 5/100 | 36,723 ($0.0367) |
| 6 | r1-06 | 10,354 | 28,130 | complete | 6/100 | 47,077 ($0.0471) |
| 7 | r1-07 | 6,685 | 28,232 | complete | 7/100 | 53,762 ($0.0538) |
| 8 | r1-08 | 18,131 | 28,170 | complete | 8/100 | 71,893 ($0.0719) |
| 9 | r1-09 | 27,804 | 28,160 | complete | 9/100 | 99,697 ($0.0997) |
| 10 | r1-10 | 10,065 | 28,138 | complete | 10/100 | 109,762 ($0.1098) |
| 11 | ho-01 | 21,036 | 28,189 | complete | 11/100 | 130,798 ($0.1308) |
| 12 | ho-02 | 11,780 | 28,207 | complete | 12/100 | 142,578 ($0.1426) |
| 13 | ho-03 | 9,702 | 28,143 | complete | 13/100 | 152,280 ($0.1523) |
| 14 | ho-04 | 24,640 | 28,194 | complete | 14/100 | 176,920 ($0.1769) |
| 15 | ho-05 | 8,168 | 28,177 | complete | 15/100 | 185,088 ($0.1851) |
| 16 | ho-06 | 5,508 | 28,155 | complete | 16/100 | 190,596 ($0.1906) |
| 17 | ho-07 | 7,802 | 28,147 | complete | 17/100 | 198,398 ($0.1984) |
| 18 | ho-08 | 4,015 | 28,143 | complete | 18/100 | 202,413 ($0.2024) |
| 19 | ho-09 | 12,565 | 28,170 | complete | 19/100 | 214,978 ($0.2150) |
| 20 | ho-10 | 7,903 | 28,242 | complete | 20/100 | 222,881 ($0.2229) |
| 21 | ho-11 | 6,845 | 28,227 | complete | 21/100 | 229,726 ($0.2297) |
| 22 | ho-12 | 10,886 | 28,238 | complete | 22/100 | 240,612 ($0.2406) |
| 23 | ho-13 | 13,591 | 28,185 | complete | 23/100 | 254,203 ($0.2542) |
| 24 | ho-14 | 10,281 | 28,128 | complete | 24/100 | 264,484 ($0.2645) |
| 25 | ho-15 | 5,417 | 28,126 | complete | 25/100 | 269,901 ($0.2699) |

**Feature totals after this round: 25 / 100 messages, 269,901 µ$ / $3.00. Remaining for later PRs: 75 messages, $2.73.**

### Comparison with previous round

None — this is the baseline.

### Note for Jake (allowance)

At about $0.011 per Orbit question, the daily window allows about 43 questions (17 if every answer cost as much as the worst, about $0.028), the month about 1,340, and the $3 trial about 276. The allowance is not running out fast at this usage.

### Next change candidate

The round-1 worst failure is recent-information questions (r1-07): Orbit declines instead of answering. To be investigated in PR 2.
