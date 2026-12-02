# Feature #114 PR 4 — independent execution/context/accounting review

## Verdict

**HUMAN REVIEW REQUIRED.** No unresolved technical blocker found in the reviewed PR 4 implementation. This is not merge approval. Context transfer, concurrent paid execution and recovery require Noah/Jake approval; apply `needs-human`, leave auto-merge off and keep adaptive activation separately gated.

## Provenance and reviewed scope

- Reviewer model: **gpt-6.1-sol**, explicitly configured by the supervising agent as the independent distinct second model, separate from implementation and primary review.
- Reviewed December 2, 2026, branch `feature/114-adaptive-orbit-4`, against base `c2d3700ed8bda4ff64c75122ed6bb98614f02b09` after merged PR #118. The supervising agent identified the reviewed source as commit `bf3e93fea35b9da62a9d09109cc7b695a5e72984`, with a clean tree before documentation updates and no application changes after browser testing.
- Read current issue #114 scope, applicable workspace/protocol/review instructions, relevant course/Orbit documentation, the existing route/context/admission/provider-call/metadata boundaries and the complete PR 4 source/tests, including final check-report and lease-drain regressions.
- Scope is the bounded task executor, selective context, deterministic/targeted checks, one recovery, useful synthesis and minimal task-path readers. Full activity/control UI, evaluation, paid tests, migrations, dependencies and activation remain outside this PR.
- Edited only this report. No app/test changes, Git mutations, paid provider calls, shared database writes or deployment/activation were performed by this reviewer.

## Findings and safety assessment

No remaining blocking finding in the reviewed source.

1. **Bounded scheduling and failure drain.** Plans are strictly reparsed, bounded to three tasks/depth three, checked for duplicate work and given server-owned task aliases. Each ready wave claims nodes synchronously before awaits and runs at most two calls. Only accepted results unlock dependents. Fatal transport/gate/budget/cancellation failures abort siblings and await `Promise.allSettled` through reservation, stream and settlement cleanup before rejection; the route retains the lease through that drain. No autonomous replan, whole-run retry or provider replacement is introduced for infrastructure failures.
2. **Original context and selective sources.** Every worker/check/recovery retains the original request, all retained original user requirements/corrections, study constraints and limitations independently of planner references. Bounded summary/preferences/relevant memories remain the common requirement core. Additional assistant history and actual source bodies are selective. Descendants receive only declared dependency analyses plus the actual owned blocks those analyses cite. The copied/frozen original context and exact coarse block mappings survive asynchronous work.
3. **Generated analysis is not evidence.** Worker results are strict bounded JSON with a matching task ID, explicit complete/insufficient status and evidence IDs limited to source content actually supplied to that phase. A bare owned-ID inventory cannot authorize citation. Foreign/invented IDs, extra policy/model fields and malformed/oversized results are rejected. Dependency/previous-result prose is separately labelled untrusted analysis; it cannot replace originals or become source evidence. Structural validation is explicitly not semantic correctness or proof of source truth.
4. **Targeted check and one same-task recovery.** A server policy chooses at most one complex/high-ambiguity/math/code target; successful simple work buys no verifier. Deterministic validation precedes the strictly parsed fixed-code model verdict. One escalation claim is synchronous and global; it re-solves only a deficient task with a different eligible advanced model and the same original context/source scope. Missing information, invalid verification and infrastructure failures stop explicitly. Multiple unrecovered deficiencies cannot yield completeness. Original failed task/check activity is retained after successful matching recovery, with actual model/effort attribution; configured alternatives do not establish measured superiority.
5. **Useful synthesis and honest check disclosure.** Workers produce bounded private analyses, never final student deliverables. Multiple accepted analyses therefore receive one useful synthesis with the full original context and target-only feedback; no additional answer call is purchased. Direct requests retain planner → direct answer, plus only the existing necessary scoped summary. Synthesis distinguishes a targeted pass from recovery without recheck and explicitly prohibits whole-run verification claims. Original requirements/source mappings remain independent of generated analysis.
6. **Accounting, caps and lifecycle.** All phases reuse one identity-bound PR 2 admission object and reserve → call → reconcile, including summaries, verifier, recovery and synthesis. Existing eight-call/150,000-micro/240-second/concurrency-two admission and final slot/money/time protection remain unchanged; estimates are not recycled. Every dispatch rechecks model/key/provider/global gates and lower model limits. Exact dependency/check/recovery/final payloads are rechecked, with bounded final-analysis headroom preflight before worker spending; originals are never truncated to fit. Native effort is forwarded without silent downgrade and adapter retry-trigger options remain absent.
7. **Persistence, privacy and compatibility.** Worker/check output remains private; public/ledger task correlation uses server aliases rather than planner prose. Activity distinguishes provider completion from deterministic acceptance, failed/skipped work and same-task recovery. The existing final dispatch bridge preserves browser cancellation through reserve/gates and detaches only for an accounted final synthesis; bounded drain/save and complete-only memory/quiz/card/attachment effects remain shared. Legacy/direct/demo paths and saved metadata readers remain compatible. No new privileged student-data access, ownership policy or schema change is added.

## Independently executed checks

These commands overlap; their test counts must not be added as distinct coverage.

- `npm test -- lib/orbit/executor.test.ts lib/orbit/execution-context.test.ts lib/orbit/execution-results.test.ts lib/orbit/adaptive-call.test.ts lib/orbit/admission.test.ts lib/orbit/adaptive-student-accounting.test.ts lib/orbit/adaptive-contracts.test.ts lib/orbit/direct-context.test.ts lib/chat/summary-scope.test.ts` — **115 passed across 9 files, exit 0**.
- Latest integration recheck: `npm test -- app/api/orbit/adaptive-route.test.ts lib/orbit/executor.test.ts lib/orbit/execution-student.test.ts` — **40 passed across 3 files, exit 0**. Includes the actual accounted route's eight-attempt summary/planner/three-task/recovery/verifier/synthesis trace and saved final author/High effort, plus failure/recovery and source-isolation/drain probes.
- `git diff --check` — passed; only nonblocking LF/CRLF advisories.
- Reviewed the subsequently added route regression asserting no lease release while a cancelled sibling's settlement is pending. Updater's full-suite result below includes the final added regressions.

## Supplied tester and required-check evidence

The following evidence is attributed to the tester/supervising agent and was not independently rerun by this reviewer:

- [Student tester report](feature-114-adaptive-orbit-4-tester.md): **58 actual-component Chrome scenarios passed at 375×812 and 1280×800**. Actual components/CSS used synthetic accounts/APIs/NDJSON/persistence with external hosts blocked. The report preserves the initial two quiz harness timing failures and corrected six-format/viewport rerun; no application defect remained.
- Tester actual-code mocked executor/route/context/result/render/accounting/summary suite: **180 passed across 9 files**, including eight independent correction/source-isolation/recovery/sibling-drain probes. Browser Stop/persistence simulations are distinguished from actual-code mocked server accounting/drain checks.
- Final `npm run lint` and `npm run typecheck` — passed.
- Elevated `npm test -- --maxWorkers=2` — **1,278 tests passed across 132 files**, 134.33 seconds.
- Elevated `npm run build -- --webpack` — passed, **43 pages**.
- Default `npm run build` — failed in unchanged `course-workspace-revamp.css` with the known local Turbopack worker exit-before-connect failure (worker exit 0). No source workaround was introduced; the passing webpack variant does not establish a default Turbopack pass.

## Limits and next action

The native **900-token task/recovery and 300-token verifier caps include provider reasoning where applicable**. Their ability to produce useful complete output across explicit native effort settings is unverified by mocks; later separately authorized live evaluation is required. Invalid/incomplete output fails closed. Neither configured model priors nor a targeted check establish measured quality or whole-run correctness.

Synthetic browser identities/denials and mocked database boundaries are not live two-account RLS, supplier invoice or deployed-reliability evidence. No paid calls, shared migration or activation occurred. Final source/check evidence is recorded above. Preserve these limits and the default-build limitation in the primary review/PR. Open with `needs-human` and wait for Noah/Jake; do not auto-merge or activate adaptive mode.
