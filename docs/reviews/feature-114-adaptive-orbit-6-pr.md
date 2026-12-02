Part of #114

Adds an offline way to compare imported adaptive Orbit, legacy Orbit and individual-model results without treating missing costs as free or synthetic answers as measured quality. Versioned reports expose incomplete evidence and proposed acceptance gates; they cannot approve routing or activate adaptive mode.

## Changes

- `config/orbit-evaluation.ts` declares proposed, owner-unaccepted safety/quality/correction/cost/latency/sample gates and fingerprints existing runtime registry/policy/caps without changing them. Auto, Low, Medium and High are separate required conditions: 18 cases × six cohorts × three repeats × four choices is a proposed 1,296-turn matrix, not authorization to make calls.
- `lib/eval/orbit-records.ts` validates bounded imported identities, provider/model/API/effort, phases/tasks, attempt manifests, timestamps, monetary provenance and human scoring. Contradictory non-dispatched final output and malformed inputs reject explicitly. Valid failed/partial/unknown/over-limit observations remain in denominators. The test-imported synthetic supplement reuses existing `QualityCase`, corpus and objective checks, with file/tool/historical-quiz exclusions disclosed.
- `lib/eval/orbit-report.ts` keeps distinct model/condition arms, exact matched cells and category/stratum metrics. Reports separate budget charges, supplier reports, usage/admission estimates, released bounds and uncertain exposure; unknown all-phase totals remain null with known subtotals. Final-visible TTFT starts at turn start; nearest-rank p50/p95 use whole-turn elapsed time. Expected unavailable controls retain raw failure counts while receiving applicable rubric scoring and no fake TTFT.
- Metadata-blind, formula-safe CSV contains exact grading context; identity stays in a separate key. Raw answers remain unchanged and prose self-identification is disclosed. Offline profiles record versions/provenance/sample coverage/measurement age separately from collection age. Perfect mocks remain unmeasured/non-routing/non-activation; policy and live evidence remain unaccepted. `docs/ORBIT_EVALUATION.md` records rollout sequence and limitations.
- Paid runner/config, evaluation accounting, production routing/context/selection/admission/provider execution, runtime prices/limits/flags, dependencies, schema and shared state docs are unchanged. Generated result artifacts stay temporary/outside the repo. No live model or database operation was performed.

## Validation

- Final `npm run lint` and `npm run typecheck`: passed, exit 0. An initial parser generic inference error was corrected before the final typecheck.
- Elevated `npm test -- --maxWorkers=1`: **1,358 tests/136 files passed**, 99.25 seconds, including existing provider/accounting/context/quiz regressions and the final Markdown export assertion.
- Initial `--maxWorkers=2` full run failed Vitest worker startup/termination infrastructure after 1,348 passing tests/134 files with two unhandled errors (614.96 seconds). Affected files passed isolated **20 tests/3 files**; subsequent full one-worker runs passed in 93.83 seconds and final 99.25 seconds without worker errors. No assertions, timeouts or test configuration were weakened.
- Elevated `npm run build -- --webpack`: passed, **43 pages**, matching CI. Default elevated `npm run build`: **failed** in unchanged `components/course-hub.css`, Turbopack PostCSS Node worker exited before connection with exit code 0. No workaround; neither default Turbopack nor the initial two-worker run is claimed to pass.
- Tester independently passed **41 tests/3 files**, including **18 probes**, and inspected actual temporary synthetic report/CSV/key artifacts. Resolved findings covered false completed/partial final dispatch, missing blind context, expected unavailable scoring, supplier-vs-budget cost, freshness, objective/human disagreement, explicit effort and literal-safe CSV. Primary final focused check passed **41/3**; distinct-model review recorded **38/3** and no technical blocker.
- Phone/desktop/browser/auth/RLS checks are **N/A** to this pure offline change. These tests establish reporting logic, not live provider quality, invoice accuracy or deployed readiness. Diff/import/path checks passed; no production consumer imports the new modules.

Reviewer verdict: **PASS / safe**, no open tester defects; distinct-model technical review also passes. Source: `8366944daefb101c00f37390e0e08d11c7ed2fcc`; final commits contain documentation only. Evidence: `docs/reviews/feature-114-adaptive-orbit-6.md`, `docs/reviews/feature-114-adaptive-orbit-6-second-model.md`, `docs/reviews/feature-114-adaptive-orbit-6-tester.md`, `docs/handoffs/2026-12-01-adaptive-orbit.md`.

## Completion, remaining approvals and rollback

Normal reviewed auto-merge follows required hosted checks. This completes the sixth implementation stage after merged #116/#117/#118/#120/#121; #114 records the final publication/merge SHA and feature closure. Technical PASS does not accept the proposed evaluation policy or live evidence. Owners must freeze/accept policy, separately authorize capped synthetic live collection, accept results and explicitly approve activation. Native 900/300 reasoning-output usefulness remains unverified; adaptive stays default-off. No agent posts to Slack or grants activation through a report.

Rollback: stop using/revert the additive offline modules and proposed evaluation config. Runtime/saved records/schema need no PR 6 rollback; retain disabled adaptive policy and existing conservative accounting.

🤖 Generated with Codex
