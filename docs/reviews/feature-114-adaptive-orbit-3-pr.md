Part of #114

Adds the default-off adaptive direct-answer path. When explicitly enabled later, Orbit can use one cheap planner and one capable answer instead of mandatory routing votes, while preserving the original request and retained corrections independently of planner output. Flag-off requests keep the legacy path. This intermediate stage rejects task plans explicitly until PR 4 adds execution.

## Changes

- Snapshots the server flag before legacy all-four-provider gating; adaptive mode requires eligible selected candidates. No environment setting or activation changes.
- Freezes the current request once, chronological retained history/corrections, preferences, summary, application study constraints and bounded owned course/attachment blocks. Planner reference omissions/paraphrases cannot rewrite originals or create source evidence. Exact phase prompts are checked before avoidable spending; no silent context trimming or fallback to legacy after spending.
- Uses the existing admission/accounting boundary for planner, optional scoped summary and final answer, preserving approved headroom/call/time/estimate caps and actual/uncertain reconciliation. Supported explicit Low/Medium/High stays unchanged. Minimal typed lifecycle events record actual model/effort/status without private reasoning or prompts.
- Shares existing auth, explicit owner/RLS queries, rate/lease/quiz claims, NDJSON, persistence and complete-only memory/quiz/attachment effects. Browser cancellation stops a pending final reservation; only the actual accounted dispatch handoff detaches the final lifetime so usage and saved completion can drain.
- Adds versioned safe live/saved metadata readers and minimum direct-path/actual-model attribution. Historical ballots still render; unknown/malformed records cannot become ballot assumptions. Demos disclose simulation and call no providers. Reopen/refresh starts no model call; feature #113's consumed-once quiz initiation is preserved. Full activity exploration remains PR 5.

## Validation

- `npm run lint` and `npm run typecheck`: passed, exit 0.
- Elevated `npm test -- --maxWorkers=2`: **1,228 tests across 128 files passed**. Initial plain `npm test` had 1,227 passed and one timeout in unchanged Excel extraction/import during concurrent work; the complete existing file passed 14/14 standalone in 1.84 seconds. No tests, assertions, timeouts or configuration were changed to address it.
- Elevated `npm run build -- --webpack`: passed, 43 pages; matches existing CI.
- Default elevated `npm run build`: **failed** in unchanged `course-workspace-revamp.css` on the existing local Turbopack CSS-worker panic (Node exited before connection, exit 0). No workaround was added; webpack success does not assert default Turbopack passed.
- Tester: **44 unique actual Chrome scenarios** at **375×812** and **1280×800** passed using real components/CSS with synthetic fake APIs and external hosts blocked. Coverage includes send, direct/demo/legacy saved states, malformed metadata, refresh/reopen without replay, failed network/partial/truncated responses, reservation-copy recovery, Stop before/after dispatch, keyboard effort/Send and all three quiz auto-submit formats. No horizontal overflow/runtime errors were found. Fixture-selector setup failures were corrected and rerun; they are distinguished in the report.
- Tester independently passed 153 tests/7 files; the distinct second-model reviewer passed 199/12 and found no blocker. Context/accounting/route tests cover hostile plan fields, foreign evidence, unchanged corrections, exact preflight, scoped totals, predispatch release versus final drain, atomic quiz claims and complete-only effects.
- Diff/path checks and the condensed React best-practices review passed. Temporary browser artifacts remain outside the repository; no dependencies, shared migrations, live model calls or shared-state documentation changes.

Evidence files: `docs/reviews/feature-114-adaptive-orbit-3.md`, `docs/reviews/feature-114-adaptive-orbit-3-tester.md`, `docs/reviews/feature-114-adaptive-orbit-3-second-model.md`, `docs/handoffs/2026-12-01-adaptive-orbit.md`. Reviewed source: `923ced0a4d92732f9d3ca45cd923440ef85abb64`; subsequent commits contain review/handoff/PR documentation only.

## Human review, limits and rollback

**HUMAN REVIEW REQUIRED.** Technical review passes with no unresolved blocker, but this changes routing, context transfer, accounted-call lifecycle and persistence/readers. Open with `needs-human`; leave auto-merge off and wait for Noah/Jake. PRs #116 and #117 are merged; PRs 4–6 depend on this approval/merge.

The adaptive flag defaults off. Fake-API browser checks and mocked/local tests do not establish live provider quality, supplier invoice bounds, deployed auth/RLS, production behavior or activation readiness. Task execution, full activity UI and evaluation remain later stages; paid evaluation and activation require separate approval.

Rollback: disable adaptive for new turns; already-snapshotted turns retain bounded drain/reconciliation. Revert routing integration while retaining version-aware readers if adaptive saved records exist. No schema rollback is needed; conservative reserved/uncertain accounting stays intact.

🤖 Generated with Codex
