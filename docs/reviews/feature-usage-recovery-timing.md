PASS

# Usage recovery timing — review checklist

- Branch: `feature/usage-recovery-timing`
- Goal (P1): Help students understand when their Settings → Usage allowance frees up by adding a short explanation below each rolling usage bar.
- Acceptance owners: user-approved scope; updater implements, student_tester exercises the flow, reviewer verifies this checklist.
- Round 0: December 1, 2026, written before application changes.

## Scope

In scope: presentation copy in the existing Settings usage meter, focused regression tests, synthetic phone/desktop checks, review and handoff/PR evidence.

Out of scope: changing limits, prices, account entitlements, accounting/reservation logic, API contracts, authentication, database schema, providers, or dependencies. The user requested an opened PR as the endpoint; no merge or deployment is part of this task.

## Done checklist

1. Settings → Usage shows a short, readable freeing-up explanation beneath every displayed Daily, Weekly and Monthly bar. The periods match the existing rolling windows: 24 hours, 7 days and 30 days respectively. Prove with component rendering assertions and actual Settings browser checks at 375×812 and 1280×800.
2. The copy describes gradual rolling recovery rather than a simultaneous reset, preserves the existing precise next-release date/time when supplied, and does not invent a timestamp when it is absent. Prove with focused component cases with and without `nextReleaseAt` and diff inspection against the existing window semantics.
3. Existing remaining percentages, meter labels/values, colors, admin-only monetary visibility, held-work explanation, exhausted account warning and expired-trial warning remain intact. Recovery text must not promise that rolling recovery refills lifetime allowance, extends a trial, or releases work still held. Prove with synthetic exhausted/expired/held/unused cases and existing regression tests.
4. Loading, demo, missing-window/empty data and failed network states remain truthful; unavailable data does not acquire fabricated bars or release dates, and the existing Settings retry works. Prove with component cases and student_tester's failed-load → retry browser journey.
5. At phone and desktop sizes all three explanations fit or wrap naturally without horizontal overflow, overlap, clipped controls or hidden content; scrolling reaches the whole Usage panel. Existing keyboard navigation, focus visibility and meter accessible labels remain usable. Prove with student_tester's browser report and markup inspection; no new interactive controls are needed for static copy.
6. Signed-out requests still deny private usage, and the API continues to derive usage solely from the authenticated user rather than a supplied account ID. Prove with existing/focused synthetic usage-route tests and unchanged server-path inspection. Student_tester records any actual two-account browser checks separately; mocks are not evidence of live RLS validation. No shared database or real student data is needed for this copy-only change.
7. The diff is limited to this outcome, reuses Orbit tokens/components, and does not touch a human-review-sensitive path. Prove with `git diff main...HEAD`, `git diff --check` and the changed-file list.
8. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass with actual output recorded; student_tester reports no open feature bugs and the reviewer verifies all items. Any environment failures or unverified live/staging behavior must be stated rather than reported as passed.
9. After PASS, updater records the short handoff and detailed PR description, pushes the feature branch and opens the PR. Release state remains explicitly unmerged/not deployed for this task.

## Safeguards

- Secrets and provider calls stay server-side; no keys or student message contents in logs, screenshots or committed artifacts. Use synthetic data only.
- Preserve server eligibility, early-access, authenticated ownership and RLS behavior; no access-control changes.
- Preserve atomic reserve → call → reconcile, limits, retries and failure handling; no paid calls or live evaluations.
- No silent model substitution, history dropping, invented citations or false completion states.
- Payments remain disabled. Model IDs, prices, allowances, limits and flags remain in existing `config/` sources.
- Retain existing Orbit design tokens and infrastructure; no unrelated refactors.

## Human review needed

None expected for this presentation-only scope. Any changes to `lib/auth`, `proxy.ts`, login/signup/eligibility, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations`, or paid live-provider calls are **HUMAN REVIEW REQUIRED** and must be identified before any merge. Reading these existing paths to verify semantics does not change them.

## Rounds

### Round 1 — December 1, 2026 — `9653624` — PASS

No blocking findings or open student_tester bugs. Application behavior is the two-line presentation change from `37320f2`; `9653624` adds the completed synthetic test harness, access tests and tester report. No human-review-sensitive source path changed.

| Checklist | Result and evidence |
|---|---|
| 1: three short recovery lines | Met. Existing large Settings meter adds 24 hours / 7 days / 30 days beneath the corresponding bars. Focused component assertions pass; student_tester exercised actual Settings components at both exact sizes. |
| 2: rolling semantics and exact dates | Met. Copy explicitly says gradually; existing conditional `nextReleaseAt` date/time remains unchanged. Null and supplied date cases pass. Existing configuration/migration windows match 1/7/30 days; neither source was changed. |
| 3: existing usage and safeguards | Met. Existing meter values/ARIA labels, token colors, cost visibility and held-work/account/trial disclosures remain unchanged. Render/route tests cover these; browser cases cover held work, admin, unused, expired and exhausted states. |
| 4: loading/empty/demo/network | Met. Render cases show no fabricated bars/recovery lines. Tester completed synthetic failed fetch → visible error → Try again → all three bars, plus loading/empty/demo checks at both sizes. |
| 5: phone/desktop/accessibility | Met for this change. Tester reports no horizontal overflow or browser errors at 375×812 and 1280×800, all recovery text fits, scrolling reaches Monthly, keyboard Tab/Enter opens the budget disclosure, and clearing an accented/emoji no-match search restores Usage. Reviewer independently viewed both screenshots: recovery text is readable and does not overlap. Static copy adds no focusable controls and existing meter accessible names/values remain intact. |
| 6: signed-out and account isolation | Met at the required synthetic route level. Guard 401/403 denials precede private reads; authenticated student A/B IDs consistently scope all three reads. Reviewer inspected unchanged GET route and independently ran these tests. Live authentication/RLS/two-account browser validation is explicitly outside this copy-only evidence. |
| 7: scope/tokens/sensitive paths | Met. Reviewed `git diff main...HEAD`, changed paths and commit log. No auth, billing, config, migration, API contract, dependency, provider or payment change. Existing Orbit typography/color tokens reused. `git diff --check main...HEAD` passed. |
| 8: checks and tester report | Met. Four checks passed as recorded below; tester report begins "No bugs found". Reviewer independently ran 15 relevant tests and inspected runner/harness plus screenshots and completed results. |
| 9: handoff/PR follow-through | Ready for updater after this PASS. Required final four checks, handoff and PR description/opening are release follow-through; this review does not assert that a PR already exists or authorize merging/deploying. |

Checks and provenance:

- Updater validation used a clean tracked-source export under ignored `.feedback-runs/usage-recovery-validation`, with its own lockfile-based `npm ci`, no copied environment files, and matching application/render/access-test source hashes. This avoids unrelated ignored nested worktrees and incomplete original dependencies affecting discovery.
- `npm run lint`: PASS, exit 0, zero warnings after the test-harness config export correction (updater output).
- `npm run typecheck`: PASS, exit 0, Next types generated successfully (updater output).
- `npm test`: PASS, exit 0, 113 files / 993 tests, 100.42 seconds (updater output). Sandbox-only helper EPERM/EACCES errors and extraction/export timeouts were resolved by rerunning the exact suite with escalation; the successful result is the final result, not a claim those initial attempts passed.
- `npm run build`: PASS, exit 0, compiled successfully, TypeScript finished, 43/43 static pages generated (updater output). Existing font-fallback and nested-lockfile warnings are disclosed; no production deployment was performed.
- Reviewer independently ran `npm exec vitest run components/usage-meter-render.test.tsx test/usage-access.test.ts app/api/usage/route.test.ts` in that clean export: PASS, exit 0, 3 files / 15 tests.
- Tester browser runner: PASS, exit 0, all nine scenarios on each of 375×812 and 1280×800, keyboard disclosure reachable, no horizontal overflow and no page errors. See [student tester report](feature-usage-recovery-timing-student-tester.md). Browser uses actual Settings components/CSS with synthetic fetch responses and loopback-only requests; it is not a real signed-in staging session.

Safeguards: all applicable safeguards met by unchanged server/provider/accounting paths and focused diff inspection. No secrets, real student content, shared data changes, paid calls, billing activation, model/history behavior changes, or arbitrary design tokens introduced. No HUMAN REVIEW REQUIRED item is touched.

Limitations: live staging login, live two-account/RLS isolation, paid-provider quality, shared database state and deployment were not tested or claimed. These limitations do not block the requested local presentation change and PR endpoint. Updater must run the final four checks after PASS as requested, return any new failure to the loop, then record handoff/PR evidence. No merge or auto-merge is included in this task.
