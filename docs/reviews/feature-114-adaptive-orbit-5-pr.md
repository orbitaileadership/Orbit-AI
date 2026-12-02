Part of #114

Students can expand live and saved adaptive Orbit activity to see recorded progress, actual models and effort, failures and recovery without exposing private reasoning. The composer adds an explained Auto choice while keeping Medium as its initial default. Adaptive remains default-off; this PR changes presentation and serialization of existing request choices only.

## Changes

- `components/orbit-activity.tsx` renders a native keyboard disclosure shared by live/saved answers. Fixed task-role labels, actual registry provider/model, explicit/default/disabled effort, status, reported step duration and safe reason text come from the existing versioned record. Failed attempts remain visible after matching recovery; targeted checks apply only to their task, with no invented recheck or whole-answer correctness claim.
- `components/orbit-chat.tsx` preserves disclosure state/focus through live snapshots and the local-to-saved reply-ID handoff. Activity inspection pauses automatic scrolling; closed/unfocused activity preserves ordinary answer following. Generation status stays separate from saved-message completeness, and completed authorship requires both. Auto omits `thinkingLevel`; explicit values are forwarded unchanged. Policy text explains adaptive proportional/native defaults, legacy lead defaults and fixed bounded helper policy.
- `components/orbit-vote-panel.tsx` avoids promising a direct answer before planning resolves. Historical ballots, ties, unavailable Google, specialist selection and simulations retain existing rendering. Context/demo/no-replay disclosures remain explicit. `docs/ORBIT_MODE.md` records the behavior.
- No server contract, routing/executor, prompts/context, accounting, model configuration, pricing, limit, flag, provider API, dependency, schema or feature #113 changes. Expanding/reopening starts no generation POST. Recorded rows are attempts, not independently proven billed calls; overlapping durations are not total turn time.

## Validation

- `npm run lint`: passed, exit 0.
- `npm run typecheck`: passed, exit 0. An initial tester fixture assigned a readonly field; it was corrected immutably before the final passing run.
- Elevated `npm test -- --maxWorkers=2`: **1,322 tests across 134 files passed**, 163.97 seconds, including existing routes/context/accounting/quiz regressions. No assertions, timeouts or test configuration were weakened.
- Elevated `npm run build -- --webpack`: passed, **43 pages**, matching CI.
- Default elevated `npm run build`: **failed** in unchanged `components/course-hub.css`; Turbopack PostCSS worker creation reported Node exiting before connection with exit code 0. No workaround was introduced; webpack success does not mean default Turbopack passed.
- Tester independently passed **71 rendering/privacy tests across four files**, including eight new privacy/completeness cases, and **98 unique actual-component Chrome scenarios at 375×812 and 1280×800**. Covered live/saved disclosures, independent collapse state, keyboard/focus/Stop, attribution/timing/recovery/privacy, Auto/default/explicit request bodies, legacy/direct/task/demo, network/denial paths and all three quiz formats with no replay. Fake APIs/accounts/persistence were used and external hosts blocked.
- One reproduced bug was fixed: live automatic scrolling moved the focused expanded activity offscreen. Both viewport retests retained the same open/focused visible summary across snapshots and reply-ID handoff; separate controls verified normal following when not inspecting activity. Two fixture initialization/HMR failures passed isolated reruns; trailing-margin/scroll-settle assertions were corrected. The tester report preserves original failures and boundaries.
- Condensed React review and diff/path checks passed. Temporary browser artifacts remain outside the repository; fixture/Chrome were stopped.

Reviewer verdict: **PASS / safe**, no open tester bugs. Reviewed source: `cfa3d5471891c03edad99009e5a5633e61676a2f`; final commits contain documentation only. Evidence: `docs/reviews/feature-114-adaptive-orbit-5.md`, `docs/reviews/feature-114-adaptive-orbit-5-tester.md`, `docs/handoffs/2026-12-01-adaptive-orbit.md`.

## Release, limits and rollback

Use normal reviewed auto-merge after required hosted checks. PRs #116, #117, #118 and #120 are merged; PR 6 follows this merge. No human-only execution/accounting gate is triggered by this client-only diff. GitHub workflows handle notifications; agents do not post to Slack.

Real signed-in staging/RLS, provider billing/quality, deployed behavior and adaptive activation are unverified. Synthetic activity checks establish UI behavior, not semantic correctness or invoice totals. Existing task/verifier reasoning-output caps still need separately authorized evaluation across explicit effort settings. Paid tests and activation require separate approval.

Rollback: revert the activity presentation/Auto choice; stored metadata/server policy remain compatible and need no migration or rewrite. Keep adaptive disabled until separately approved. Saved reopen has no replay; inspect saved results before manually retrying a disconnected turn.

🤖 Generated with Codex
