# Task handoff — deterministic Orbit retry-budget deadline test

- Date / owner: 2026-12-22 / Noah (engineering); updater agent implemented.
- Status: implemented, awaiting review.
- Task and acceptance criteria: make `app/api/orbit/route.test.ts` "preserves a retry budget rejection even if Google's deadline expires concurrently" deterministic without loosening it. Keep its three assertions; 0 failures in 50 runs under load; still fails when the budget rethrow at `app/api/orbit/route.ts:356` is reverted.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `claude/happy-thompson-f89dc0` from `origin/main` e432692; commit in the PR. Standalone, not part of #146.
- Working tree: clean after commit.
- What changed and why (brief): the test raced a real 5 ms helper deadline against a 20 ms mock. Under load the deadline fired before Google's retry was sent (during the first call or the 0 ms retry delay at `route.ts:346`), so the route correctly took the `voting_without_google` fallback (`:336`) and never reached the budget refusal. The test now replaces `AbortSignal.timeout(ORBIT.helperTimeoutMs)` with a deadline it expires from inside Google's second call, waits for the route's combined signal to abort with a `TimeoutError`, then throws `budget`. Existing assertions unchanged; added `expired === true` so the test proves the deadline really fired during the retry.
- Important decisions and their approval source: owner approved this test-only fix. Chose a test-controlled deadline over a larger real timeout (a real timer can still race in theory) and over vitest fake timers (they do not drive `AbortSignal.timeout` or `node:timers/promises`). The route's real `helperSignal()` (`AbortSignal.any`), retry delay and catch classification all still run; only the moment the timer fires is controlled.
- Relevant source files / documents / service records: `app/api/orbit/route.test.ts` (this test), `app/api/orbit/route.ts:292,328-358`, `lib/orbit/call.ts:55-58`, `docs/reviews/claude-happy-thompson-f89dc0.md`.
- Checks actually run and results; distinguish synthetic/local from live: all local and synthetic, `LIVE_MODELS` off, provider keys unset. Before: 14/30 failed under load (6 busy loops on 4 CPUs). After: 50/50 passed under the same load; whole file 69/69. Mutation (budget under an expired deadline treated as a Google failure at `route.ts:356`, scratch only, reverted): test fails on the `voting_without_google` assertion. `npm run lint` pass, `npm run typecheck` pass, `npm test` 250 files / 3119 tests pass, `npm run build` pass.
- Database state: none; no migration.
- Release state: not deployed.
- Known risks or unverified behavior: none for app behaviour (no app code changed). The test now depends on the route creating its helper deadline with `AbortSignal.timeout(ORBIT.helperTimeoutMs)`; if that changes, this test will fail loudly (no deadline expires, `expired` stays false) rather than pass silently.
- Rollback/recovery: revert the commit; only one test body changes.
- Next action and owner: reviewer checks the diff; then safe PR with auto-merge. No change needed to CURRENT_STATE or DECISIONS.
- Authorization still needed: none beyond the normal review loop.
