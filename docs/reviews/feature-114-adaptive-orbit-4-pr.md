Part of #114

Adds bounded execution for useful adaptive task plans. A flagged turn can now run up to three coordinated tasks, check selected work, rework one deficient task and synthesize one coherent answer. Direct requests retain one planner plus one answer, without worker/check/synthesis overhead. Adaptive remains default-off; this PR does not activate it.

## Changes and execution policy

- Validates the DAG again, assigns server-owned task aliases and claims dependency-ready waves synchronously, with at most two calls active. Duplicate identical work is rejected. Every phase uses the same admitted reserve → call → reconcile boundary, existing final headroom, eight-attempt/150,000-micro/240-second limits and lower model caps.
- Each task/check/recovery retains the original request, all retained original user requirements/corrections, application constraints and context limitations. Bounded summary/preferences/relevant memories form a common reference core; optional assistant history and actual source blocks are selective. Dependency-cited actual source bodies accompany their untrusted analyses. Bare source-ID inventory cannot authorize citations or become evidence.
- Strict bounded worker JSON checks matching IDs, nonempty complete/insufficient output and actual supplied evidence references. These checks establish structural validity, not semantic correctness. One stable high-risk complex/high-ambiguity or math/code task may receive one targeted fixed-code model verdict before dependents unlock; simple work buys no verifier.
- A structurally deficient completed output or valid deficient verdict may get one same-task recovery using a different eligible advanced model. Explicit effort remains unchanged; same-floor alternatives are configured priors, not measured superiority. Insufficiency, transport/availability/gate/budget/cancellation errors never buy replacement calls. Original failed work/checks remain in history; recovery after a deficient verifier is explicitly not checked a second time.
- Fatal work aborts its sibling and drains every active reserve/stream/settlement before route error/lease release. Only accepted required outputs unlock descendants or final integration. Exact dependency/check/recovery/final context is checked without truncation; bounded synthesis headroom is checked before parallel spending.
- Worker results are private untrusted analyses, never final student-facing deliverables. Multiple accepted analyses therefore receive one useful synthesis with original context and a target-only check/recovery report, with no additional answer call. Actual synthesis author/effort and honest task states render through minimal existing readers. Full activity exploration stays PR 5.
- Shared auth/ownership/RLS, rate/lease, quiz #113, summaries, final dispatch-only disconnect handoff, save/post-save warnings and complete-only memory/quiz/attachment effects remain intact. No new tools, frameworks, dependencies, migrations, paid calls, provider APIs or activation.

## Validation

- `npm run lint` and `npm run typecheck`: passed, exit 0.
- Elevated `npm test -- --maxWorkers=2`: **1,278 tests across 132 files passed**, 134.33 seconds. No assertions, test timeouts or test configuration were weakened.
- Elevated `npm run build -- --webpack`: passed, **43 pages**, matching hosted CI.
- Default elevated `npm run build`: **failed** in unchanged `course-workspace-revamp.css` with the existing local Turbopack CSS-worker exit-before-connect panic (worker exit 0). No workaround was introduced; webpack success does not assert default Turbopack passed.
- Actual-accounting route coverage includes exactly eight shared-turn attempts: summary, planner, three tasks, one recovery, one check and final synthesis; failed attempt/recovery history, actual final author, explicit effort, all three task-path quiz formats, no replay and lease held through blocked sibling settlement. Direct/legacy regressions pass.
- Tester independently passed **180 tests/9 files**, including eight real-executor/accounted-call mock probes. Chrome passed **58 unique actual-component scenarios at 375×812 and 1280×800**: task progress, recovered and failed states, synthesis attribution, Stop/reopen, offline/truncation, keyboard effort/Send, all quiz formats and direct/legacy compatibility. Fake APIs/accounts/persistence were used and external hosts blocked. Two fixture timing errors were corrected and rerun; no application defect remained.
- Primary focused check passed 39 tests/4 files; distinct-model review passed 115/9 plus a 40/3 integration recheck and found no blocker. Condensed React and diff/path reviews passed. Temporary browser artifacts remain outside the repository and the fixture was stopped.

Evidence: `docs/reviews/feature-114-adaptive-orbit-4.md`, `docs/reviews/feature-114-adaptive-orbit-4-tester.md`, `docs/reviews/feature-114-adaptive-orbit-4-second-model.md`, `docs/handoffs/2026-12-01-adaptive-orbit.md`. Reviewed source: `bf3e93fea35b9da62a9d09109cc7b695a5e72984`; later commits contain final documentation only.

## Human approval, remaining evidence and rollback

**HUMAN REVIEW REQUIRED.** Technical review passes with no unresolved blocker, but this changes context transfer, paid concurrency/check/recovery and final integration. Open with `needs-human`; leave auto-merge off for Noah/Jake approval. PRs #116–#118 are merged; PR 5/6 wait for this approval and merge.

The **900-token task/recovery and 300-token verifier caps include provider reasoning where applicable** and have only mocked validation. Later separately authorized evaluation must establish useful terminal output across explicit effort settings; unsupported/incomplete output fails closed with no silent effort removal or capability downgrade. Configured priors and targeted checks do not establish measured superiority or whole-run correctness. Fake-API browser checks do not verify real accounts/RLS, supplier invoices, deployed behavior or live quality. Paid tests and eventual activation still require separate approval.

Rollback: disable adaptive for new turns; already-snapshotted work retains bounded drain/reconciliation. Revert task dispatch to explicit unsupported-task handling while retaining compatible task/recovery/synthesis readers/contracts for any saved records. No schema rollback; conservative reserved/uncertain accounting remains intact.

🤖 Generated with Codex
