Part of #114

Adds the accounting boundary that later adaptive Orbit routing will use: every stage must claim turn capacity, reserve the actual selected model's estimated cost, and reconcile its dispatched attempt. Earlier spending cannot be recycled into extra work, and helpers must leave room for a final answer. Students see the existing experience until later routing/UI PRs; no adaptive route or activation is introduced here.

## Changes

- Turn admission enforces 8 total admitted attempts, concurrency 2, one verifier, one escalation, 240 seconds and 150,000 micros cumulative reservation estimates across all phases. Server-priced final-model headroom protects a final call, its slot and time; final admission is single-use and waits for earlier work to settle.
- Adaptive `orbitCall` operations bind user/conversation/message/turn/task IDs, snapshot the priced text request and canonical model, enforce configured/lower model limits, and forward supported explicit effort. Global/provider/key/model/cancellation gates run before reservation and again before dispatch. Optional adapter caching/fast settings are omitted to avoid hidden retries.
- Existing atomic reserve/settle records carry actual stage/model/effort and predispatch/dispatch metadata. Known usage settles actual cost even after failure or overrun; uncertain outcomes retain exposure. Certain non-dispatched cancellation releases its reservation while committed admission remains consumed. Observed stream data overrides contradictory “not started” error hints.
- Optional typed summary scope uses that same accounting runner and explicit model. Incomplete/cancelled/denied summaries cannot advance the owner/checkpoint update. Omitted scope retains ordinary summary behavior.
- Operation typing and a fail-closed switch reader reuse existing text/JSONB storage. No schema change, migration, dependency, provider adapter refactor, route/UI change or paid test.

## Validation

- `npm run lint`: passed, exit 0.
- `npm run typecheck`: passed, exit 0.
- Elevated `npm test`: **1,192 tests across 125 files passed**. Existing helper tests need localhost/junction access; model calls were mocked and database tests used disposable local PGlite.
- Elevated `npm run build -- --webpack`: passed, 43 pages; matches the hosted CI build command.
- Default elevated `npm run build`: **failed** in unchanged `course-hub.css` on a Turbopack CSS worker panic (Node exited before connection, exit 0). No application workaround was introduced; passing webpack does not establish that default Turbopack passed.
- Tester final: 286 tests/14 files passed, including 10 adversarial accounting cases; no open defects. Independent second-model review: 179 tests/11 files passed, no technical blockers.
- Regression fixes cover cancellation after streamed output/while settling, mutation of options/history during reservation, contradictory prestart error hints after observed output, and isolation of new ledger fixtures from existing aggregate assertions.
- Phone 375×812, desktop 1280×800 and keyboard/network screen checks are not applicable to this infrastructure boundary: no new screen or active adaptive flow exists. Existing mocked route/ownership/quiz/cancellation regressions pass; live RLS, signed-in browser behavior and supplier quality are unverified.
- Diff/path/import checks passed; no adaptive route/component import was added, and feature #113's quiz behavior is preserved.

## Human approval and next step

**HUMAN REVIEW REQUIRED.** The reviewer and independent second model found no unresolved technical blockers, but this PR changes paid-call accounting in `lib/billing/budget.ts`, `lib/orbit/call.ts`, `lib/orbit/admission.ts` and scoped summary handling in `lib/chat/summary.ts`. Open with `needs-human`; do not enable auto-merge. Noah/Jake approval remains required.

[Reviewer evidence](feature-114-adaptive-orbit-2.md), [tester report](feature-114-adaptive-orbit-2-tester.md), [independent second-model review](feature-114-adaptive-orbit-2-second-model.md), [feature handoff](../handoffs/2026-12-01-adaptive-orbit.md).

PR 1 merged as #116. Parts 3–6 depend on this PR and wait for its approval/merge. Adaptive remains default-off; paid evaluation and eventual activation need separate approval. The estimated cap is not a guaranteed supplier invoice ceiling.

Rollback: revert this PR to remove the unused adaptive accounting/summary hooks, retaining PR 1. No schema rollback is needed. Keep adaptive activation off; no production ledger or database change was made by this work.

🤖 Generated with Codex
