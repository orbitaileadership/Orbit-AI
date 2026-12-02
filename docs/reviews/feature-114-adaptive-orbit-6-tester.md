No bugs found

No open scoped defects after retest. Four initial reporting/import/export findings were independently reproduced and fixed. Additional freshness and objective/human-score disagreement findings from review are covered by the final tester regressions.

## Scope and environment

December 2, 2026. Branch `feature/114-adaptive-orbit-6`, based on merged PR #121 (`08727ef0c01014095f68ec4935999124a559e50e`). Implementation working tree tested; updater/reviewer record the final commit separately.

Pure offline records, metrics, profiles and review exports only. Synthetic cases/answers/imported traces were used. **Phone 375×812, desktop 1280×800, browser accessibility, signed-out UI and live two-account RLS checks are not applicable**: this PR adds no screen, route or data-access flow. No browser/server, provider/network request, paid runner, shared database, real account, activation, dependency or Slack operation was used.

## Resolved findings

1. **Major — false completed final import.** `parseOrbitDataset` initially accepted nonempty completed output and final TTFT with a final attempt marked `released`, `dispatched: false`, zero charged. Reproducer: first test in `lib/eval/orbit-student.test.ts`. Final parser rejects this contradiction.
2. **Major — blind review lacked grading context.** The export initially omitted original history, summary, material and setup. A reviewer could not inspect the evidence/corrections/availability needed by the rubric. Tester inserted four synthetic context sentinels and observed every one absent. Final export includes those fields, mode, course-only status and expected outcome, while identity stays in a separate key.
3. **Major — correct unavailable control received zero quality.** A declared unavailable case with an explicit honest refusal and complete human rubric was forced to quality zero solely because finish was failed. Final reporting distinguishes expected negative outcomes from unexpected failures, retains raw finish/failure counts, and preserves appropriate rubric scoring. Final TTFT stays null, with raw denominator **1**, applicable **0**, not-applicable **1**, known **0**, missing **0**; there is no fake zero/token sample. An intermediate tester expectation followed the temporary denominator-zero schema and was aligned when the final raw-denominator/applicability contract was settled.
4. **Major — API cost ratio used budget charges.** A fully matched matrix with known budget charges but no supplier/usage cost still produced numeric cost ratios. Final comparison uses the explicitly declared supplier basis; unknown supplier data yields null API cost ratio and no proposed numerical pass. `budgetChargeRatio` remains separately labelled, and usage-priced estimates are distinguished from supplier-reported observations.

Initial independent run: **six passed, four failed across ten tests**, reproducing these four findings. The two further review findings now also pass tester regressions: repackaging old measurements with fresh collection time cannot make them fresh, and perfect imported human flags cannot hide a failed latest-correction objective gate. These are not claimed as newly discovered runtime/provider bugs.

## Final checks

`npx vitest run lib/eval/orbit-student.test.ts lib/eval/orbit.test.ts lib/eval/quality.test.ts --maxWorkers=2 --silent=false`

**41 passed across three files**, exit 0, after the final four-choice protocol refinement. The tester's own file contains **18 cases**. Coverage includes:

- Strict final-dispatch/settlement consistency and cloned record values; unsafe aggregate integer rejection; known-zero versus unknown cost; all-attempt admitted estimates and unresolved exposure without adding incompatible money bases together.
- Missing final TTFT remains missing, never helper timing; failed observations remain in raw latency/quality denominators. Nearest-rank quantiles preserve documented empty/small/even populations and reject nonfinite input.
- Missing/duplicate comparison arms and mismatched contexts remain visible; individual-model cohorts stay separate. A small fully matched cost fixture cannot invent an API-cost pass from budget charges.
- Complete-matrix cost and objective fixtures now loop the declared Auto/Low/Medium/High choices and preserve consistent actual final effort, with Auto legitimately using a provider default. Each one-case fixture has all **72** planned comparison cells. Unknown supplier cost still produces null API ratios despite available separate budget-charge ratios. Medium-only data is not full protocol coverage.
- Completed **and partial** output/TTFT cannot come from a released/non-dispatched final attempt, including partial text with no TTFT. Requested High versus actual Low is flagged for adaptive, legacy and individual-model arms; valid Auto-to-Low mapping is preserved. Baseline safety remains relevant to fair comparison.
- Original correction/source grading context is present in the blind sheet. Independent quote-aware CSV decoding confirms quotes, embedded newline, delimiter and literal formula-looking text roundtrip correctly. Display CSV receives a literal apostrophe; the original scoring answer remains unchanged. Identity mapping stays outside the reviewer-facing CSV, with deterministic review IDs/shuffle for a fixed seed.
- Expected negative-control scoring, measured-at age versus collection age, objective/correction disagreements, missing scores and synthetic/owner-unaccepted profile gates remain explicit. Profiles never become routing input, measured-quality claims or activation approval.

`git diff --check` passed. Import search found new production-file references only among `config/orbit-evaluation.ts`, `lib/eval/orbit-records.ts` and `lib/eval/orbit-report.ts`; no `app/`, `components/`, provider, paid-runner or runtime-router consumption was introduced. Existing corpus/tool/file/old-one-question-quiz exclusions remain explicit rather than presented as tested current flows. Full required lint/typecheck/test/build and final review are recorded separately by updater/reviewer.

## Artifact inspection

Tester generated and read actual synthetic artifacts at `C:/Users/noaht/AppData/Local/Temp/orbit-114-pr6-student-k4QOXi/` (earlier inspected exports remain in separate temporary directories):

- `report.json`: schema/protocol/corpus/config/run provenance; oldest observation time and separate collection age; `synthetic_unmeasured`; `measuredQualityClaim: false`, `usableForRouting: false`, `activationApproved: false`; rollout `insufficient_evidence`, proposed/owner-unaccepted policy, and keep-adaptive-disabled action.
- The final proposed full corpus matrix is **18 cases × six cohorts × three repeats × four effort choices = 1,296 planned turns**. This is an offline coverage plan, not executed live tests or spending authorization; the inspected single-observation report correctly remains incomplete.
- `unknown-cost-report.json`: budget subtotal **10** with full total **null**; supplier subtotal **8** with full total **null**; cumulative admission estimate **200**; unresolved reservation exposure **120**. Missing/uncertain evidence remains listed in rollout reasons. These numbers are synthetic reporting examples, not observed spend or savings.
- `blind.csv` and separate `identity-key.json`: actual original correction history and stale summary are visible for grading. Cohort/model/provider/effort identity appears in the separate key, not reviewer metadata columns. The warning correctly limits blinding: question/answer/source prose can self-identify and is not silently redacted.
- `literal-blind.csv`: formula-looking answer begins with a display-only apostrophe, quoted text is doubled and the embedded newline/comma remains inside the answer cell. Exported text was inspected, not opened/executed as a spreadsheet formula.

## Limits and ownership

All observations, scores, costs and timestamps are synthetic fixtures demonstrating validation/reporting logic. They do not establish live quality, provider availability, measured superiority, actual billing, production readiness, accepted thresholds or rollout approval. Proposed gates, authorized live evaluation and explicit activation remain separate owner decisions; no profile is promoted by an imported assertion.

Tester repository edits are `lib/eval/orbit-student.test.ts` and this report only. Test-generated reports/CSV/keys remain in temporary directories, never committed. No browser/server was started for PR 6. No app/configuration/provider/accounting/schema changes were made by the tester.
