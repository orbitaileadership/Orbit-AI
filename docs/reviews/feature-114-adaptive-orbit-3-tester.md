No bugs found

No open scoped defect after testing. The reviewer identified inaccurate finish-phase reservation copy during implementation; the updater fixed it and both viewport browser checks below verify truthful saved-turn/allowance/recovery wording. No additional application defect was found by this tester.

## Evidence

December 2, 2026. Branch `feature/114-adaptive-orbit-3`, implementation working tree based on `cb897739f92f3c70958ccd848bdbb3ef12d9093e`; updater/reviewer record the final implementation commit separately.

Actual `ChatApp`, `OrbitChat`, `CourseQuiz`, adaptive/legacy metadata readers and application CSS ran in a temporary Next webpack fixture on **127.0.0.1:3014**, with React StrictMode. Existing installed Playwright launched Chrome at **375×812** and **1280×800**. All API accounts/data/responses were synthetic, and external hosts were blocked. No real accounts, shared database operations, provider calls, paid tests, repository dependencies or environment/activation changes occurred.

| Browser scenario group | Unique checks | Result |
| --- | ---: | --- |
| Adaptive direct answer and explicitly simulated demo | 4 | Passed |
| Saved adaptive, historical ballots, demo and malformed/unknown metadata; refresh | 8 | Passed; zero generation POSTs on open/refresh |
| Mocked signed-out/foreign load denial and POST rejection | 8 | Passed; no foreign content and no automatic retry |
| Offline, invalid plan, task plan unavailable, final reservation failure, partial and truncated stream | 12 | Passed; explicit error/incomplete state and no automatic replay |
| Orbit quiz auto-submit: three formats × two sizes | 6 | Passed; one generation POST with correct conversation and `startQuiz: true`, consumed intent/reopen generated no second POST |
| Keyboard Stop during planning and answering, then saved final reopen | 4 | Passed; one POST, no automatic replay; fake dispatched final result can be reopened without another run |
| Keyboard High thinking → Tab to Send → Enter | 2 | Passed; POST preserves `thinkingLevel: "high"`, rendered actual model/effort matches synthetic metadata |

**44 unique browser scenarios passed.** The first main matrix recorded 36/38 because its generic alert selector also matched Next's route announcer in the two reservation-failure cases. The temporary selector was narrowed to the application alert, and those two cases passed on rerun. The retained raw JSON preserves both the original selector failures and corrected results. Early connectivity and hydration fixture setup attempts are not counted as application failures or completed checks.

Normal adaptive responses show the actual configured answer label and effort, direct-path attribution, and no ballot count. Saved historical ballots still expand with their actual vote/effort disclosure. Demo attribution explicitly says no provider calls. Partial/truncated responses show `[Incomplete answer]`; accepted-turn reservation failures no longer claim the message was never sent. Stop remains keyboard reachable and announces that a dispatched answer may finish/use allowance. Mocked server completion after final dispatch is distinguished from actual server behavior by the route tests below.

Document width stayed **375/375** and **1280/1280** in the matrix; no document horizontal overflow or browser runtime errors occurred. Inspected phone/desktop answer screenshots and phone saved-after-Stop screenshot show readable wrapping attribution, the composer and visible Send/Stop controls. Reasoning and Send are keyboard reachable. The larger quiz fixture includes temporary test navigation controls; these controls are not product changes. The dedicated Stop fixture has no such toolbar.

## Independent server/regression checks

`npx vitest run app/api/orbit/adaptive-route.test.ts app/api/orbit/route.test.ts lib/orbit/direct-context.test.ts components/orbit-adaptive.test.ts components/orbit-lead-chip.test.ts lib/orbit/adaptive-call.test.ts lib/chat/summary-scope.test.ts` — **153 passed across seven files**, exit 0.

These synthetic tests use the actual route/accounted-call/context code with mocked provider and database boundaries. Coverage includes one planner/one answer/no votes, unrelated unavailable provider, flag snapshot, malformed/injected plans and foreign evidence, explicit task-plan rejection, verbatim original corrections/summary/preferences despite hostile planner rewrites, preflight limits, scoped summary accounting, cancellation before final dispatch versus final drain/save, demo zero-call accounting, access/ownership/lease denial, all study formats and complete-only effects, plus metadata rendering and legacy compatibility. They do not demonstrate live RLS, deployed behavior, provider quality or supplier billing.

## Limits and artifacts

- Mocked 401/404 checks prove client denial handling and no replay; they are not live signed-in two-account auth/RLS verification.
- Browser quiz checks verify launch/send/reopen initiation; they do not claim the fake plain response is a server-validated interactive study set. Actual route/widget behavior is covered by the synthetic server suites.
- Stop browser tests use delayed fake NDJSON and simulated persistence; actual reserve/reconcile/lease and disconnect semantics are established separately by route/call mocks.
- No live model quality, external capability, staging/production activation or invoice guarantee is claimed. Full required lint/typecheck/test/build and independent second-model review are recorded by updater/reviewer separately.
- Temporary fixture/scripts/screenshots/JSON remain outside the repository at `C:/Users/noaht/AppData/Local/Temp/orbit-114-pr3-student-ui/`. Main commands: `node check.mjs`, `node stop.mjs`, and focused `SMOKE=reserve-failed` / `SMOKE=keyboard` reruns. Results: `artifacts/results.json`, `reserve-results.json`, `stop-results.json`, `keyboard-results.json`. The temporary dev server was stopped after testing.
- Tester repository edits: this report only. No tests, app code, fixtures, screenshots, logs, temporary configuration or tooling were added to the repository by tester.
