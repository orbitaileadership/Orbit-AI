No bugs found

Feature #114 PR 1 student testing, December 1, 2026. Synthetic module/route tests only; no provider calls, real accounts, shared database writes, or activation.

No open defects after retest. Two initial defects below were fixed by the updater; the reviewer also identified the skipped-task variant, covered in the final regression set.

## Round 1 findings — resolved

1. **Major — completed metadata accepts an unrecovered failed work task.** Where: `lib/orbit/adaptive-contracts.ts`, `parseAdaptiveRun` completion validation. Reproduce: construct a `tasks` run with a work activity having `taskId: "task:1"` and status `failed` (also `partial` or `cancelled`), followed by a complete answer activity; set run status to `complete`; parse it. Expected: reject the unsupported completeness claim unless successful recovery for that same task is represented. Actual: parser accepts the run without any recovery activity. Tests: `lib/orbit/adaptive-student.test.ts`. A successful matching escalation may retain the original failure history; unrelated escalation must not count as recovery.
2. **Major — direct-path metadata can contain paid work/synthesis stages.** Where: `lib/orbit/adaptive-contracts.ts`, `parseAdaptiveRun` path validation. Reproduce: construct a complete `direct` run containing a complete task activity plus the answer, or a complete synthesis activity; parse it. Expected: reject an activity history incompatible with the declared direct path. Actual: both cases are accepted. Tests: `lib/orbit/adaptive-student.test.ts`.

Initial command: `npx vitest run lib/orbit/adaptive-student.test.ts lib/orbit/adaptive-plan.test.ts lib/orbit/adaptive-policy.test.ts lib/orbit/adaptive-contracts.test.ts app/api/orbit/route.test.ts lib/orbit/attachments.test.ts` — **135 passed, 5 failed across 6 files**. The five failures reproduce the two findings; the existing three adaptive suites, Orbit route suite and attachment suite passed. Further matching/unrelated escalation tests were added after this run.

## Coverage and limits

- Read issue #114 and the round-0 checklist. Synthetic coverage exercises direct plans, out-of-order DAGs, malformed/empty/oversized input, cycles, injected model/budget fields, foreign context/evidence references, unsupported capability and reasoning requests, availability failure, frozen parsed collections, and legacy compatibility.
- Existing mocked route/attachment coverage exercises access denial, foreign/ordinary conversations, owned-only file chips, unavailable attachments, leases, provider failures, cancellation, partial persistence and complete-only quiz/attachment behavior. These are mocked regressions, not live RLS or signed-in browser evidence.
- Phone 375×812, desktop 1280×800, keyboard/focus/labels, and browser network-failure screens: **not checked / not applicable to the PR's pure modules**. No new adaptive route or UI is wired. No browser session, local dev server, screenshots or temporary harness was created.
- Live model quality, actual provider availability, billing and database isolation are unverified and outside this PR. No paid test authorization exists in the issue.
- Tests added: `lib/orbit/adaptive-student.test.ts`. No application/configuration code edited by tester.

## Retest

- The updater rejects unrecovered failed/partial/cancelled work, skipped required tasks, inconsistent direct-path work, and invalid task attribution. Successful matching escalation preserves honest failure history; escalation of another task does not recover the failed task.
- Final six-file command above after fixes: **142 passed across 6 files**, exit 0. This includes eight tester regressions in `lib/orbit/adaptive-student.test.ts`, plus adaptive parser/policy/contracts and existing route/attachment suites.
- Focused `npx vitest run lib/orbit/adaptive-student.test.ts`: **8 passed**, exit 0, including the skipped-task/completed-synthesis case.
- Import search confirms the new adaptive modules/config are referenced only by each other and tests; no active route/UI wiring was introduced. The legacy configuration object remains unchanged.
- Full lint/typecheck/test/build are owned and recorded separately by updater/reviewer; tester did not run them concurrently with updater's build/type generation.
