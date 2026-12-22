# Review: claude/happy-thompson-f89dc0 (flaky Orbit retry-budget test)

Branch note: standalone test-only fix on `claude/happy-thompson-f89dc0`, restarted from `origin/main` e432692 (its earlier PR, #175, merged). Not part of feature #146.

## Goal
Make `app/api/orbit/route.test.ts` "preserves a retry budget rejection even if Google's deadline expires concurrently" deterministic. It raced a real 5 ms `ORBIT.helperTimeoutMs` against a mock that slept 20 ms. Under load the deadline fired during the first Google call or the 0 ms retry delay (`app/api/orbit/route.ts:346`), so the route took the designed `voting_without_google` fallback (`:336`) and the budget refusal it is meant to cover (`:356`) never ran.

## In scope
- The body of that one test only.
- This checklist, the handoff `docs/handoffs/2026-12-22-orbit-flaky-test.md`, and the PR description `docs/reviews/claude-happy-thompson-f89dc0-pr.md`.

## Out of scope
- Any app code (`app/api/orbit/route.ts`, `lib/orbit/call.ts`, config). Other tests.

## Done checklist
1. Only the named test's body changes; `git diff --stat origin/main...HEAD` shows no app code.
2. The existing assertions are kept exactly: `"code":"budget"` present, `"stage":"voting_without_google"` absent, `s.call` called 2 times.
3. The deadline cannot expire before Google's retry is sent, and it does expire while the retry is in flight (the scenario in the test name). The route's real `helperSignal()` (`AbortSignal.any` + `AbortSignal.timeout(ORBIT.helperTimeoutMs)`) and its catch classification still run.
4. Before: failure count of the unmodified test under load (30+ runs). After: 0 failures in 50 runs under the same load. Whole file passes.
5. Mutation: treating a budget refusal under an expired deadline as a Google failure in `route.ts:356` makes the test fail. Not committed.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass with `LIVE_MODELS` off and no provider keys.
7. No scratch scripts, logs or harnesses committed.

## Reviewer notes
(reviewer appends below)
