Nothing changes for students. This fixes the Orbit route tests, which failed 46 of 68 whenever the shell had `ORBIT_ADAPTIVE_ENABLED=on`.

## Why they failed

`config/orbit.ts` turns on the adaptive path when `ORBIT_ADAPTIVE_ENABLED` is `on`. That is how docs/ORBIT_MODE.md says it should work. `app/api/orbit/route.test.ts` tests the older ballot path, but it never set the flag, so it picked up whatever the shell had. With the flag on, turns took the adaptive path and ended in `orbit_invalid_plan` instead of `done`.

No commit broke this. At 4ff0992, b4e4688 and 8f471f2 alike, the file fails with the flag on and passes with it unset. The repo has no CI workflow that runs the tests, which is likely why nobody noticed.

## What changed

- `route.test.ts` now sets `ORBIT_ADAPTIVE_ENABLED=off` before each test, the same way `student-access.test.ts` does. `afterEach` already undoes it, and the adaptive path is still covered by `adaptive-route.test.ts`.
- Added the review, this description and a handoff (`docs/handoffs/2026-12-21-orbit-route-test-env.md`).

## How it was tested

All checks ran locally with `LIVE_MODELS=off` and provider and Supabase keys unset. No live model calls were made.

- `route.test.ts`: 68/68 with the flag on, off and unset.
- `npm test`: 158 files, 1,582 passed. 9 more are expected failures.
- `npm run lint`, `npm run typecheck` and `npm run build`: passed.
- Phone and desktop checks don't apply, because no screen changed.

**Reviewer verdict:** PASS (`docs/reviews/claude-ecstatic-einstein-61mr3j.md`).

**Human review:** not needed. Only a test file changed.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNEkJr7S1effnW2SDuS
