# Feature #114 PR 2 — independent accounting review

## Verdict

**HUMAN REVIEW REQUIRED.** Independent technical review found no remaining blocking defect in the reviewed PR 2 source. This is not merge approval: the change touches billing and paid-call paths, so Noah/Jake approval and the required checks remain mandatory. No auto-merge is authorized.

## Reviewer provenance and scope

- Independent second-model reviewer: **gpt-6.1-sol**, explicitly configured by the supervising agent for this review, separate from implementation and the primary reviewer.
- Reviewed December 1, 2026, branch `feature/114-adaptive-orbit-2`, against base `09b37aa` plus the new admission and test files visible in the workspace. Supervising agent subsequently identified the unchanged reviewed source as commit `964acc7db233544712c1abbf6584722f293987e0`; this evidence update is documentation only.
- Read issue [#114](https://github.com/orbitaileadership/Orbit-AI/issues/114), applicable workspace/protocol/review instructions, Orbit documentation, current accounting and provider adapters, and the complete PR 2 implementation/test changes.
- Reviewed only accounted stage operations, supported effort, turn admission, cancellation and scoped summaries. Planner/executor/route/UI integration and activation belong to later PRs.
- Edited only this review document. No application changes, commits, paid calls, shared database writes or production activation were performed by this reviewer.

## Accounting and failure findings

No unresolved blocking findings in the current source.

1. Admission mutates counters synchronously before asynchronous gates/reservation. It protects a priced final model allowance, the eighth call and finalization time before helper work. Concurrency is two; verification and escalation are globally limited to one each. Lower settlement, failed reservation and released attempts do not recycle committed estimates or attempt counts. Active permits finish once, and final admission rejects overlap or reuse. The object is explicitly limited to one leased in-process turn, with no persistence/replay claim.
2. Every adaptive stage, including scoped summary, receives its own ledger request and reserve → dispatch → reconcile sequence. Registry models/prices and immutable request/history snapshots are captured before awaits; later caller mutation cannot enlarge dispatched input/output or change attribution. Unsupported non-text/tool payloads and unsupported explicit effort are rejected before reservation. Supported provider effort is forwarded unchanged.
3. Current global/provider switches, key and enabled model are checked before reserve and again afterward. Failed/malformed gate reads fail closed. Certain cancellation or gate rejection after successful reserve releases a known undispatched reservation; ambiguous reservation transport outcomes remain conservative.
4. Reported usage is observed during streaming, and excess actual cost blocks subsequent admissions and already-admitted undispatched work. Actual reported cost is reconciled even above the estimate. No-usage ambiguous dispatch remains uncertain. Observed stream output prevents a contradictory prestart error from releasing the call, including callback errors. Genuine typed rejection before any stream observation retains the existing release classification.
5. Completion requires nonempty text and terminal `stop`. After draining and reconciliation, permit cancellation/deadline checks prevent cancelled or expired work from becoming a successful helper. Settlement/callback failures release the active slot without retrying provider work; failed settlement retains conservative ledger exposure.
6. Adaptive requests omit `fast` and `cacheKey`, preventing OpenAI optional-setting and Google fast-setting fallback requests from becoming invisible attempts. Legacy options/behavior remain on their existing path. No autonomous retry or silent substitution was introduced.
7. Scoped summary uses an explicit model and the same admission/accounting boundary for each batch. It snapshots scope and dropped messages, rejects incomplete/cancelled work before checkpoint advancement, and preserves owned optimistic checkpoint writes/conflict reads. Ordinary callers retain the existing branch. No planner/context execution is enabled here.
8. Existing ledger `operation` is unconstrained text and metadata is JSONB. Reserve/settle functions retain arbitrary operation/correlation fields; aggregate model-spend reporting groups operation strings. Existing chat-only token/typical-answer reports intentionally remain chat-only. No schema migration or pricing/allowance change is required by this diff.

The initial construction review identified misplaced usage observation in the legacy loop; it was corrected before this final review. Student/primary review also identified cancellation false success, mutation during reservation and contradictory prestart classification; the current source and regression tests include the fixes.

## Independent validation

- `npm test -- lib/orbit/admission.test.ts lib/orbit/adaptive-call.test.ts lib/orbit/adaptive-student-accounting.test.ts lib/chat/summary-scope.test.ts lib/chat/summary.test.ts lib/orbit/call.test.ts lib/billing/adaptive-gate.test.ts lib/billing/budget.test.ts lib/billing/outcome.test.ts lib/providers/providers.test.ts lib/providers/completion.test.ts` — **179 tests passed across 11 files; exit 0**.
- `git diff --check` — passed.
- Source inspection included the new local PGlite operation/metadata compatibility fixture. This reviewer did not independently execute that database suite; it is included in updater's complete test results below.

## Required checks and limitations

Final updater evidence supplied by the supervising agent after this source review, with no intervening application source changes; these checks were not independently rerun by this reviewer:

- `npm run lint` — exit 0.
- `npm run typecheck` — exit 0.
- Elevated `npm test` — **1,192 tests passed across 125 files**, 105.47 seconds.
- Elevated `npm run build -- --webpack` — passed, 43 pages.
- Default elevated `npm run build` — failed in the unchanged `course-hub.css` Turbopack CSS worker with “Node exited before connection” (worker exit 0). No workaround was introduced. The passing webpack build does not establish that default Turbopack passed.
- Final diff check passed; no adaptive imports were added under application routes or components.

Technical accounting review remains clear of unresolved blockers. **HUMAN REVIEW REQUIRED** remains the release verdict: apply `needs-human`, do not enable auto-merge, and leave merge approval to Noah/Jake. The default-build limitation must remain visible in the main review and PR description.

No screen or adaptive route is enabled in PR 2, so phone/desktop browser testing does not establish additional behavior for this infrastructure boundary. Auth, ownership, lease, quiz and disconnect integration still require their later staged regression checks. No live provider correctness, actual invoice ceiling, production database deployment or launch-readiness claim follows from these mocked tests. The adaptive flag remains off; estimated token accounting is not a guaranteed supplier invoice bound.
