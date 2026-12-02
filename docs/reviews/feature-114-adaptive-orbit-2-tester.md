No bugs found

Feature #114 PR 2 student testing, December 1, 2026, on `feature/114-adaptive-orbit-2`. Synthetic mocked providers/accounting only. No paid calls, real accounts, shared database writes or activation.

No open defects after retest. Two observed application defects below were fixed by the updater. A later test-fixture isolation failure was also fixed without changing the aggregate expectation.

## Findings — resolved

**Major — a cancelled/timed-out helper can still report successful completion.** Where: `lib/orbit/call.ts`, `adaptiveCall` after the stream and settlement. Reproduce with a mocked helper adapter: (1) emit synthetic text; (2) abort the caller signal; (3) emit usage and terminal `stop`; (4) await `orbitCall`. Expected: settle known usage once, release the active admission slot, then reject `orbit_cancelled`. Actual: resolves `{ text: "Synthetic partial answer", finish: "stop" }`. The same false success occurs when cancellation arrives during settlement, or a `TimeoutError` signal is raised during the stream. This does not require discarding actual usage or changing legacy final-answer disconnect draining; later adaptive orchestration can supply its intended final-answer lifetime signal explicitly.

Reproducers: `lib/orbit/adaptive-student-accounting.test.ts`, first three tests. Initial six-test file: three failures, three passes. Combined initial command `npx vitest run lib/orbit/adaptive-student-accounting.test.ts lib/orbit/admission.test.ts lib/orbit/adaptive-call.test.ts lib/orbit/call.test.ts lib/chat/summary.test.ts app/api/orbit/route.test.ts lib/orbit/attachments.test.ts`: **165 passed, 3 failed across 7 files**. All failures reproduce this single cancellation/completion defect.

**Major — mutation during reservation can bypass the validated/priced input and output ceilings.** Where: `lib/orbit/call.ts`, `adaptiveCall` validation versus adapter arguments after awaits. Reproduce: call a helper with `maxOutput: 100`, a short system and one short history turn; inside the deferred reserve callback change the caller's output limit to 50,000, replace system text with 80,000 synthetic characters, and append an 80,000-character history turn; complete reserve. Expected: adapter receives the validated snapshot, or mutation is rejected/repriced before dispatch. Actual: adapter receives output 50,000 and both enlarged inputs under the original small reservation. Last test in `lib/orbit/adaptive-student-accounting.test.ts` reproduces it. This is an internal caller/shared-context race; there is no exposed adaptive route in this PR.

## Other tested behavior

- Two ready helpers competing for the exact last estimated allowance admit only one, preserving final headroom. Lower actual cost does not recycle admitted estimate.
- Unpriceable usage prevents already-admitted undispatched work and later final dispatch.
- A failed final reservation keeps its admitted attempt and does not permit a whole-run retry.
- Observed output followed by a contradictory `started: false` provider error remains uncertain, including an error thrown by a delta callback; a genuine typed prestream rejection can still release its reservation. These regression tests passed the first time run against the updater's strengthened stream-evidence handling.
- Existing admission/call tests cover concurrency, one-use permits, protected final call/time, one verifier/escalation, global/provider/key/model changes across reserve, identity/operation binding, supported effort and input/output limits, no hidden retry options, incomplete and uncertain output, callback/settlement failures and cancellation before dispatch.
- Existing mocked Orbit route/attachment regressions passed, including access denial, foreign conversation/file rejection, lease, quiz-start claims, partial state and complete-only side effects. No new adaptive route or UI import is present in this PR.

## Limits and test ownership

- Phone 375×812, desktop 1280×800, keyboard/focus/label and browser network-failure screens: **not checked / not applicable to this internal infrastructure PR**. No new adaptive user-facing screen or route is enabled.
- No browser, dev server, temporary harness, screenshot or log artifact was created. No real sign-in or live RLS claim is made.
- Live provider quality/availability, actual invoice bounds, production behavior and shared database isolation remain unverified.
- Tester added only `lib/orbit/adaptive-student-accounting.test.ts` and this report. Application fixes and full required checks are owned by updater; review is separate.

## Retest

- Cancellation fix retest: all six original tester cases passed after updater added permit checks following drain/settlement.
- Added mutation test: six passed, one failed before the snapshot fix. After the fix, the caller can change system/output/history arrays and nested history content without changing the validated dispatch snapshot.
- Separate scoped-summary/gate/budget command: `npx vitest run lib/chat/summary-scope.test.ts lib/billing/adaptive-gate.test.ts lib/billing/budget.test.ts` — **23 passed across 3 files**, exit 0.
- Broader 19-file run: 369 passed, one failure in `test/financial-database.test.ts` because the new compatibility fixture left 70 micros in later admin aggregates. Updater isolated the fixture by removing its synthetic ledger/budget/auth rows and restoring settings; existing aggregate expectations were preserved.
- Final command: `npx vitest run lib/orbit/adaptive-student-accounting.test.ts lib/orbit/admission.test.ts lib/orbit/adaptive-call.test.ts lib/orbit/call.test.ts lib/chat/summary.test.ts lib/chat/summary-scope.test.ts lib/billing/budget.test.ts lib/billing/adaptive-gate.test.ts app/api/orbit/route.test.ts lib/orbit/attachments.test.ts test/financial-database.test.ts lib/providers` — **286 passed across 14 files**, exit 0. Includes all ten tester regressions and the isolated local PGlite financial/schema/RLS compatibility tests. It does not claim shared or production database verification.
- Full lint/typecheck/test/build evidence is recorded separately by updater/reviewer; tester did not run type generation or build concurrently with them.
