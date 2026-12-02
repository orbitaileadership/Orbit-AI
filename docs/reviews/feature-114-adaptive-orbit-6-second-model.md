# Feature #114 PR 6 — independent offline financial/evidence review

## Verdict

**PASS — technical review of the additive offline reporting boundary.** No unresolved scoped defect found after the bounded fixes below. Final repository check and source evidence is recorded below. This is not acceptance of an evaluation policy, measured performance, paid collection or adaptive activation.

The reviewed diff remains safe in scope: it adds offline records/reports/proposed evaluation configuration, synthetic test fixtures, tests and owning documentation. It does not alter runtime billing, paid accounting, model selection, auth/context transfer, flags, allowances, schemas or provider execution. Reclassify if that boundary changes. Noah/Jake still own policy/evidence acceptance and any later live evaluation/activation authorization.

## Provenance and scope

- Reviewer model: **gpt-6.1-sol**, explicitly configured by the supervising agent as the independent distinct second model, separate from implementation and primary review.
- Reviewed December 2, 2026, branch `feature/114-adaptive-orbit-6`, against merged PR #121 base `08727ef0c01014095f68ec4935999124a559e50e`. The supervising agent identified final source commit `8366944daefb101c00f37390e0e08d11c7ed2fcc`, with a clean tree before this documentation update; only a display separator and type-only annotation changed after semantic review.
- Read issue #114, applicable workspace/protocol/review instructions, existing `lib/eval/quality.ts`, accounting/live-runner/corpus behavior, proposed policy, new records/report modules, fixtures/tests and owning documentation.
- This reviewer edited only this report. No app/test changes, Git mutations, paid runner/model calls, shared database access, Slack messages or activation occurred.

## Financial and evidence assessment

1. **Pure additive behavior.** New imports stay within offline evaluation/configuration/tests. The configuration fingerprint reads existing model/pricing/enabled/cap/effort/planner/stage/legacy policy data without invoking flag functions, loading credentials or dispatching providers. Existing `recordCost(undefined)`, live evaluation accounting and paid runner remain unchanged and are not used to make all-phase claims.
2. **All-attempt monetary accounting.** Unique run/attempt identities and exact attempt manifests preserve phases, failures, summaries and retries. Reconciled budget charges, supplier reports, usage-priced estimates, committed admission estimates, reservation bounds, released bounds and unresolved exposure are separate measures. Unknown components produce null all-phase totals with known subtotals/coverage, never free calls. Supplier cost ratios require a declared common supplier/estimate basis and full applicable coverage; budget-charge ratios are separately named. Certain released non-dispatch contributes an identified unbilled zero. A complete declared unavailable/no-attempt manifest can establish zero attempts; an incomplete collection cannot. Actual reported cost above an admission estimate remains visible rather than being mislabelled an invoice-cap breach.
3. **Fair cohort conditions.** Comparisons use exact case/context/material/history/correction fingerprints, repeat, requested effort, config/corpus and input/final caps, retaining adaptive, legacy and each individual-model arm separately. Missing/duplicate/unplanned cells and safety contradictions stay visible. Auto/Low/Medium/High are four separately required conditions: the proposed 18-case, six-cohort, three-repeat matrix contains 1,296 comparison turns, which is not authorization to spend on them. Explicit native effort mismatches on adaptive or baseline work block numerical acceptance.
4. **Quality, failures and timing.** Automated-check applicability, full human rubric/provenance, correction preservation and critical failures remain distinct. A complete automated-check failure cannot be hidden by perfect imported human flags. Expected unavailable controls are manifest-owned, preserve raw failure/incomplete denominators and can earn honest refusal rubric credit; they have explicitly not-applicable final TTFT. Final-visible timing requires an actually dispatched nonreleased final, including partial output. Helper tokens do not substitute for final TTFT; unknown values remain null. End-to-end timing includes unsuccessful turns, uses whole-turn elapsed time rather than summed parallel durations, and quantiles use documented nearest rank with sample counts.
5. **Provenance and conservative gates.** Profiles identify code/collector/schema/policy/config/corpus, run IDs, conditions, sample/category/stratum and scoring/cost/timing coverage. Measurement age comes from the oldest contributing observation, separately from collection age; repackaging old runs cannot refresh evidence. Numerical comparisons require planned compatible/fresh evidence and both arms' safety. Synthetic data remains unmeasured; imported live assertions remain unaccepted. Rollout is always `insufficient_evidence`, policy is owner-unaccepted, and measured-quality/routing/activation eligibility stays false. No profile is consumed by runtime routing.
6. **Blind review and privacy.** Reviewer CSV includes original grading context, source material, history/stale summary, setup, expected outcome and rubrics, with cohort/provider/model/effort identity in a separate key. Every display cell is quoted; quotes/newlines/delimiters survive, formula-leading text receives a display-only literal apostrophe, and raw scoring answers remain unchanged. The warning correctly limits blinding: prose may self-identify. Committed inputs are synthetic/test-imported; generated result artifacts stay outside the repository.

## Findings resolved before this verdict

- Old observations could appear fresh when `source.recordedAt` was refreshed. Fixed by deriving measurement age from run observations and checking collection age separately.
- Numerical gates ignored failed objective checks and contradictory human correction flags. Fixed with explicit applicable objective/correction pass requirements and disagreement reporting.
- Partial visible output/TTFT could still be imported with an undispatched released final. Fixed for any observed final timing or visible partial output, with complete/partial/failed regression cases.
- Requested versus native explicit effort could contradict while records remained paired; baseline safety was initially omitted from numerical gates. Fixed with observed effort mismatch reporting and safety checks on both arms, without silently changing effort.
- Primary/tester findings for false complete dispatch, missing CSV grading context, expected unavailable outcomes, supplier-versus-budget cost ratios and incomplete config fingerprints are also fixed in the reviewed source.
- Expanding required conditions briefly left the tester's Medium-only matrix fixture at 18 matched cells versus 72 expected. The fixture now iterates all four conditions while preserving its unknown-supplier-cost assertions; the gate was not weakened.

## Independent validation

The commands overlap and counts must not be added as unique coverage.

- Initial `npm test -- lib/eval/orbit.test.ts lib/eval/quality.test.ts` — **19 passed across 2 files**, exit 0.
- After final consistency fixes: `npm test -- lib/eval/orbit.test.ts lib/eval/quality.test.ts --maxWorkers=2` — **22 passed across 2 files**, exit 0.
- Latest `npm test -- lib/eval/orbit-student.test.ts lib/eval/orbit.test.ts lib/eval/quality.test.ts --maxWorkers=2` — **38 passed across 3 files**, exit 0. An earlier run of this command had 30 passes and the stale effort-fixture failure described above.
- Synthetic in-memory reproduction after freshness/objective fixes returned age 33.083 days and `stale_evidence` for December observations repackaged in January, with objective 0/3 and no numerical pass. No files/provider/database calls were used.
- `git diff --check` passed. Import search found only the new offline modules/configuration consuming each other; no application/component/provider/paid-runner/runtime routing import was added.

## Supplied evidence and pending checks

Tester evidence, not independently repeated artifact inspection: [tester report](feature-114-adaptive-orbit-6-tester.md) records an earlier **31 tests across 3 files**, including 12 independent adversarial probes, and inspection of actual temporary synthetic report/CSV/key artifacts. Unknown totals/subtotals/exposure, supplier basis, scoring context, formula-safe display/raw preservation and unmeasured/unaccepted/non-routing profiles were verified. Later fixture alignment and consistency tests are covered by this reviewer's latest 38-test run above.

Final evidence supplied by the supervising agent/updater, not independently rerun by this reviewer:

- `npm run lint` and `npm run typecheck` — passed.
- Final `npm test -- --maxWorkers=1` — **1,358 tests passed across 136 files**, 99.25 seconds, including the Markdown assertion and no worker errors. The initial two-worker run failed worker startup/termination infrastructure after 134 passed files/1,348 tests, with two unhandled timeouts over 614.96 seconds. The isolated 20-test/3-file rerun and complete one-worker reruns at 93.83 and 99.25 seconds passed; no assertion or configuration was weakened.
- `npm run build -- --webpack` — production build passed, **43 pages**.
- Default `npm run build` — failed in unchanged `components/course-hub.css` with the local Turbopack/PostCSS worker “Node exited before connection” failure (worker exit 0). A passing webpack build does not establish a default Turbopack pass.
- Tester final focused suite — **41 passed across 3 files**, including 18 independent probes. This is supplied later coverage, separate from the reviewer's earlier commands; overlapping counts are not summed.

## Limits and next action

No screen, auth flow or data-access behavior changes, so phone/desktop browser and live two-account RLS checks are not applicable. Synthetic results establish reporting logic, not measured quality, savings, invoice accuracy, provider availability, useful native 900/300-token outputs or deployed readiness. No live comparison exists. Final source/check evidence is recorded above; follow the safe PR reviewer/check/auto-merge workflow only while the diff remains purely offline and retain the default-build limitation in the primary review/PR. Keep adaptive disabled; owner policy acceptance, separately capped authorized live collection, accepted results and explicit activation remain future steps.
