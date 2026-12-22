Standalone test fix (not part of a feature).

## What this fixes
One Orbit test, "preserves a retry budget rejection even if Google's deadline expires concurrently" in `app/api/orbit/route.test.ts`, failed at random. Nothing changes for students: no app code changed.

## Root cause
The test raced real timers: a 5 ms `ORBIT.helperTimeoutMs` deadline against a mock that waited 20 ms and then refused with `budget`. Under load the 5 ms deadline fired before Google's retry was even sent (during the first call or the 0 ms retry delay at `app/api/orbit/route.ts:346`). The route then correctly took its designed fallback (`excludeGoogle`, `:336`, which emits `voting_without_google`), so the budget refusal the test covers (`:356`) never ran. The route is correct: once the retry is sent, a `budget` refusal from reserve (`lib/orbit/call.ts:55-58`) is always rethrown.

## What changed
- `app/api/orbit/route.test.ts`, that test's body only:
  - `AbortSignal.timeout(ORBIT.helperTimeoutMs)` is replaced, for this test, by a deadline the test controls. Any other timeout falls through to the real one, and the spy is restored afterwards.
  - Google's second call checks its signal is still live, expires the deadline, waits until the route's combined signal (`AbortSignal.any`) aborts with a `TimeoutError`, then throws `budget`. So the retry was definitely sent and the deadline definitely expired while it was in flight.
  - The three existing assertions are unchanged (`"code":"budget"` present, `voting_without_google` absent, 2 calls). One assertion added: the deadline really fired during the retry.
- Why not a bigger real timeout or fake timers: a real timer can still race in theory, and vitest fake timers don't drive `AbortSignal.timeout` or `node:timers/promises`. The route's real deadline signal, retry delay and error handling all still run. Only the moment the timer fires is controlled.
- Docs: `docs/handoffs/2026-12-22-orbit-flaky-test.md`, `docs/reviews/orbit-flaky-test.md` (review checklist), this description.

## How it was tested
All local, synthetic data, `LIVE_MODELS` off, no provider keys, no paid calls.
- Before the change, the single test 30 times under load (6 busy loops on 4 CPUs): **14 failed, 16 passed**.
- After the change, 50 times under the same load: **50 passed, 0 failed**. Whole file: 69/69.
- Mutation check (scratch only, reverted): treating a budget refusal under an expired deadline as a Google failure at `route.ts:356` makes the test fail on the `voting_without_google` assertion. So it still catches the bug it was written for.
- `npm run lint` pass, `npm run typecheck` pass, `npm test` 250 files / 3119 tests pass, `npm run build` pass.
- No phone or desktop checks: test-only change.

## Review
Reviewer verdict: PASS (round 1; no human review needed for a test-only change). Review file: `docs/reviews/orbit-flaky-test.md`.

## Human review
None required: no auth, billing, migrations or paid calls. No app code changed.

## Not verified yet
CI on the PR.

## Rollback
Revert the commit. Only one test body changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
