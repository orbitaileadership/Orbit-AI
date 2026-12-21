# Review: claude/ecstatic-einstein-61mr3j

Branch note: this branch does not start with `feature/`. The cloud session was told to work only on `claude/ecstatic-einstein-61mr3j`, so it was kept; rename it before the PR if `feature/...` is required.

## Goal
Make `app/api/orbit/route.test.ts` pass regardless of the shell's `ORBIT_ADAPTIVE_ENABLED` value (P0: a test suite that should guard the Orbit legacy ballot path was red on main, 46/68 failing).

In scope: pinning the flag in that test file. Out of scope: route behaviour, config, the adaptive path, CI workflow.

## Done checklist
1. `route.test.ts` passes with `ORBIT_ADAPTIVE_ENABLED=on`, `=off` and unset (vitest runs below).
2. Full `npm test` has no failures besides expected `it.fails`.
3. Lint, typecheck, build pass.
4. Diff touches only the test file (plus this review/handoff/PR files).

Phone/desktop, signed-out, other-student and accessibility checks: not applicable (test-only change; no UI or route change). Student-tester run not needed.

## Safeguards
Secrets, logging, ownership/RLS, reserve -> call -> reconcile, model substitution, citations, payments, config: untouched. Tests run with `LIVE_MODELS=off` and provider/Supabase keys unset; no live calls.

## Human review needed
None. The diff touches only `app/api/orbit/route.test.ts`; nothing under "Needs a human" in docs/code_review.md.

## Rounds

### Round 1 — 2026-12-21 — base 8f471f2 (uncommitted working-tree change)
**Verdict: PASS**

Findings:
- Root cause confirmed: the shell has `ORBIT_ADAPTIVE_ENABLED=on`; `config/orbit.ts:28` reads `process.env.ORBIT_ADAPTIVE_ENABLED === "on"`, so the route took the adaptive path (docs/ORBIT_MODE.md, "Adaptive direct/task paths — default off") while `route.test.ts` asserts the legacy ballot path. Without the fix and with the flag on: 46 failed / 22 passed.
- The test, not the route, is the right fix: the flag defaults off by design, the adaptive path has its own `adaptive-route.test.ts` (pins `on`), and `student-access.test.ts` already pins `off` the same way. No test in `route.test.ts` references or needs the adaptive path (no `adaptive` match in the file); all 68 pass with it off.
- `afterEach` already calls `vi.unstubAllEnvs()`, so the stub does not leak.
- Bisect not needed: the failure depends on the environment, not on a commit (caller's 4ff0992/b4e4688 result not re-run here).

Suggestion (non-blocking): add a test CI workflow so this is caught; separate task.

Checks run (via safe.sh, LIVE_MODELS=off, keys unset):
- `vitest run app/api/orbit/route.test.ts` with flag on: 68 passed; off: 68 passed; unset: 68 passed; original file with flag on: 46 failed, 22 passed.
- `npm test`: 158 files passed; 1582 passed, 9 expected fail.
- `npm run lint`: clean. `npm run typecheck`: passed.
- `npm run build`: not re-run by reviewer (caller reports pass; test-only change cannot affect the build).
