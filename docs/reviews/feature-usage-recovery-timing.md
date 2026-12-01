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

No implementation review yet.
