# Feature #114 — PR 1 review

## Goal and scope

P2: establish safe, bounded adaptive-planning contracts so later stages can reduce simple-question overhead and coordinate useful work without changing today's Orbit execution.

Source of scope: [issue #114](https://github.com/orbitaileadership/Orbit-AI/issues/114), PR 1. Noah owns engineering acceptance; Jake owns economics, product acceptance and activation.

In scope: pure plan/task-DAG schemas and validation; server-owned model capability/selection policy drawn from the existing registry; default-off adaptive configuration and approved limits; versioned metadata/activity contracts; synthetic policy and validation tests.

Out of scope: model dispatch, route integration, accounting/reservation changes, summary hooks, actual context transfer, UI changes, live evaluation, provider calls, activation, migrations, new dependencies/frameworks, and feature #113's quiz behavior. These belong to later approved PRs or separate approval.

## Done checklist

1. **Bounded configuration.** `config/` owns the flag, model allowlist/policy and limits: three work tasks, depth three, concurrency two, eight calls including all phases/retries, one verifier and one escalation, 8,000 input tokens and 4,000 final output tokens subject to lower model limits, 240-second deadline, and 150,000 micros cumulative reservation estimates. Flag defaults off; no deployment setting is changed. Prove with focused config tests and diff inspection. These are declarations only in this PR; enforcement during dispatch is later work.
2. **Direct and decomposed plans.** Strict runtime validation accepts a useful unsplit/direct plan and a valid bounded DAG; every task describes its purpose, complexity, domain, ambiguity, information sufficiency and capability needs. Valid dependencies are resolved deterministically without relying on input ordering. Prove using synthetic happy-path tests, including the three-task/depth boundary.
3. **Malformed and adversarial plans.** Reject malformed/empty-invalid plans, invalid or duplicate task IDs, missing/self/duplicate dependencies, cycles, oversized graphs/depth, unsupported capabilities and invalid enum/field values. Planner-controlled content cannot set model IDs, pricing, budgets, policy flags or execution limits. Reject or deliberately exclude unknown policy fields rather than trusting them. Prove with negative tests, including prompt-injected policy/model/budget fields and malformed JSON if text parsing is exposed.
4. **Requirement and evidence contracts.** Contracts preserve the original requirements/corrections and owned evidence identifiers separately from planner/task analysis. Task/dependency references are explicit; worker output cannot masquerade as source evidence. Bound collections and text where runtime parsing is supplied. No actual context extraction/transfer is introduced. Prove with type/runtime contract tests appropriate to the exported boundary and diff inspection.
5. **Server-owned selection.** Filter candidates by explicit allowlist, registry enablement, requested capabilities and required capability floor before ranking by configured policy. Account for server-supplied availability; unsupported or unavailable requirements fail explicitly. No capability downgrade, silent fallback, model override from a plan, or measured-quality claim from configured descriptions. Prove with mocked selection tests, including no eligible candidate, unavailable provider/model, unsupported tools/capabilities and a cheaper but insufficient candidate.
6. **Reasoning compatibility.** Any reasoning policy declarations preserve legacy Low/Medium/High semantics and use existing supported-model information. Explicit choices are either supported or fail/explain their mapping; they are never silently dropped. Auto, if defined, is an explicit adaptive contract. No adapter/request-payload behavior changes here. Prove with policy tests and unchanged legacy tests.
7. **Versioned, bounded activity.** Adaptive metadata/events have a distinct version/discriminant and represent actual task status, provider/model/effort, duration and fixed routing/escalation reason codes. Public activity excludes private reasoning, raw prompts and worker analysis/source text. Existing ballot `Decision` readers/rendering remain compatible; no unsafe cast expands historical metadata into adaptive execution. Prove with contract tests, reader/import inspection and legacy Orbit regression tests. Saved rendering is deferred to PR 5.
8. **No active integration or data-access changes.** New pure modules are not wired into `app/api/orbit/route.ts`, UI, summary, persistence, billing or provider dispatch. Existing flag-off execution and quiz integration remain unchanged. Signed-out denial, foreign conversation/course/attachment rejection, leases and incomplete-response behavior retain existing route-test coverage. Prove by diff/import inspection and existing relevant tests. New policy unit tests do not claim to verify RLS or live isolation.
9. **Proportional student testing.** `student_tester` reports synthetic normal/empty/error/adversarial policy cases and any regressions. Because this PR adds no screen or flow, phone 375×812, desktop 1280×800, keyboard/focus/labels and network-failure screen checks have no new surface to assess; record this explicitly rather than claiming a visual check. If the diff adds UI or active routing, reclassify scope and require actual size/accessibility/network checks before approval.
10. **Required validation and commit scope.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass with actual results recorded. Inspect every changed file and final diff; commit only scoped implementation/tests and review, tester report, handoff and PR-description artifacts. No harnesses/screenshots/logs/temporary configs, unrelated refactors, new dependencies or shared CURRENT_STATE/DECISIONS edits. Student tester has no open defects and reviewer resolves every checklist item before PASS.

## Safeguards

- Secrets/provider calls remain server-side; no secrets or student content in logs, test artifacts or review evidence. Synthetic data only.
- Auth, verified-email eligibility, early access, ownership and RLS remain server-enforced and unchanged.
- All paid work retains reserve → call → reconcile, including uncertain attempts and retries; this PR adds no dispatched work or accounting implementation.
- No silent provider substitution/history loss, invented source evidence/citations, private-reasoning disclosure or incomplete response shown as complete.
- Payments stay disabled. Existing model IDs/prices and allowances remain unchanged; configuration stays in `config/`.
- No adaptive activation, live calls, shared migration or deployment claims. Configured policy is a prior, not measured comparative performance.
- Safe PRs proceed to reviewed auto-merge after required checks. Risky changes receive `needs-human` and await Noah/Jake through the established approval workflow.

## Human review needed

None expected for the approved pure PR 1 scope. Reclassify as **HUMAN REVIEW REQUIRED** if the actual diff changes auth/sign-up/eligibility, billing/budgets/reserve-settle code, migrations, context-transfer execution or paid-call dispatch. Such expansion also needs scope reconciliation before implementation. Later PR 2 explicitly requires human approval and an independent second-model accounting review.

## Rounds

Round 0 checklist prepared December 1, 2026 on `feature/114-adaptive-orbit-1` before updater implementation.

### December 1, 2026 — final implementation review

**Verdict: PASS**

Reviewed implementation commit `ae884b04f62f3ab5f54d3a15cd8a968f56aa2cc7` against issue PR 1 and base `64e17f9`. Local `main` is stale; its historical diff contains unrelated already-landed changes, so the scoped review uses the actual branch base. The committed implementation diff is ten files / 506 added lines: configuration, three pure modules, four test files, this review and the tester report. No production caller imports an adaptive module, and no route/UI/provider/accounting/auth/schema or feature #113 behavior changes.

Checklist evidence:

| Item | Result and evidence |
| --- | --- |
| 1 | Met: `adaptive-policy.test.ts` checks approved limits, exact `on` opt-in and unchanged legacy version. Configuration only; no environment activation. |
| 2 | Met: `adaptive-plan.test.ts` accepts direct requests and a three-task/depth-three out-of-order DAG, freezes output and preserves inputs. |
| 3 | Met: strict exact-key parsers and negative tests reject malformed input, graph/reference errors, unsupported capabilities and policy/model/budget injection. |
| 4 | Met for contract scope: separate readonly `RequirementEnvelope`, owned reference allowlists and task dependency IDs; plan output cannot mint worker evidence. Runtime envelope creation and context transfer remain later work. |
| 5 | Met: allowlist/registry enablement/availability/capability floor precede configured ranking; tests reject unavailable or incapable choices and preserve lower model ceilings. No measured ranking claim. |
| 6 | Met: Auto has explicit reason codes; explicit Low/Medium/High is preserved or rejected using existing supported-model configuration. Adapters and legacy semantics are untouched. |
| 7 | Met: versioned code-only activity records actual provider/model/effort, status and bounded duration; unknown prose/private fields and false attribution are rejected. Tester and reviewer completion/path findings were fixed. Task/call/verifier/escalation metadata bounds are checked; runtime dispatch/admission remains later work. |
| 8 | Met: import/diff inspection confirms no active integration. Existing `orbit_details` API and `LeadChip`/`OrbitVotePanel` still consume the unchanged legacy `Decision`. Existing mocked route regressions pass. |
| 9 | Met proportionally: tester report records no open bugs, eight added regressions and honest screen-check limitations. Phone/desktop/accessibility/network screens have no changed surface and were not visually checked. No live RLS claim. |
| 10 | Met using the existing CI webpack build variant, with the default-build limitation below. Scope/diff checks pass; no throwaway artifacts or unrelated changes. Handoff/PR description remain updater's required release artifacts. |

Resolved findings: the initial parser accepted unrecovered failed/partial/cancelled work and task/synthesis activity labelled direct. Reviewer also identified skipped required work accepted as complete. Final validation rejects these cases and retains honest failed-task history only after successful same-task escalation. Two-task fixtures ensure negative tests do not pass merely on a cardinality mismatch. See [tester report](feature-114-adaptive-orbit-1-tester.md).

Checks and provenance:

- Reviewer independently ran `npx vitest run lib/orbit/adaptive-plan.test.ts lib/orbit/adaptive-policy.test.ts lib/orbit/adaptive-contracts.test.ts lib/orbit/adaptive-student.test.ts lib/orbit/voting.test.ts app/api/orbit/route.test.ts`: **six files, 150 tests passed**.
- Reviewer independently inspected all implementation/test files, production imports, legacy metadata readers and commit scope; `git diff --check 64e17f9...HEAD`: **passed**.
- Updater final results supplied for the reviewed source: `npm run lint`: **passed, exit 0**; `npm run typecheck`: **passed, exit 0**; `npm test` outside sandbox: **119 files, 1,114 tests passed**; `npm run build -- --webpack` outside sandbox: **passed, 43 pages**. Reviewer did not rerun full build/type generation concurrently with updater.
- Default `npm run build` did **not** pass locally: first attempt hit sandbox font-network restrictions; the elevated attempt hit a Turbopack CSS worker panic on unchanged `course-workspace-revamp.css` (Node exited before connection, exit 0). No application workaround was added. The successful webpack variant is the command already used by `.github/workflows/feedback-checks.yml:40`; hosted required checks remain the merge gate. This PASS does not assert default Turbopack succeeded.

Safeguards met by unchanged execution boundaries and synthetic test coverage. No HUMAN REVIEW REQUIRED item is touched by this pure PR 1 implementation; budget declarations do not change reservation/settlement execution. Safe reviewed auto-merge may proceed after required hosted checks. No paid calls, shared migrations, activation, live quality verification or deployment verification were performed. PR 2 still requires independent second-model accounting review and human approval.
