# Review: claude/happy-thompson-f89dc0 (flaky Orbit retry-budget test)

Branch note: standalone test-only fix on `claude/happy-thompson-f89dc0`, restarted from `origin/main` e432692 (its earlier PR, #175, merged). Not part of feature #146.

## Goal
Make `app/api/orbit/route.test.ts` "preserves a retry budget rejection even if Google's deadline expires concurrently" deterministic. It raced a real 5 ms `ORBIT.helperTimeoutMs` against a mock that slept 20 ms. Under load the deadline fired during the first Google call or the 0 ms retry delay (`app/api/orbit/route.ts:346`), so the route took the designed `voting_without_google` fallback (`:336`) and the budget refusal it is meant to cover (`:356`) never ran.

## In scope
- The body of that one test only.
- This checklist, the handoff `docs/handoffs/2026-12-22-orbit-flaky-test.md`, and the PR description `docs/reviews/orbit-flaky-test-pr.md`.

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

### Round 1 — 2026-12-22 — commit 14f3bc0 — PASS

Scope: `git diff --name-status origin/main...HEAD` lists `app/api/orbit/route.test.ts` (M, only the body of the named test, lines 514-536) and three new docs (this file, `orbit-flaky-test-pr.md`, the handoff). No app code, config, dependencies or throwaway files. #175's files (`docs/reviews/claude-happy-thompson-f89dc0*.md`) show no net change against origin/main. No closing keywords in docs or commit messages.

Checklist:
1. Met. Only the named test's body and this PR's docs change.
2. Met. The three assertions are unchanged; `expect(expired).toBe(true)` is added. Nothing skipped, no eslint-disable.
3. Met. The spy replaces only `AbortSignal.timeout(ORBIT.helperTimeoutMs)`; other durations fall through to the real timer. The route's real `helperSignal()` (`AbortSignal.any`), the retry `delay` (`route.ts:346`) and the catch at `route.ts:350-356` still run. The mock checks the signal is live on the retry, expires the deadline, and waits for the combined signal to abort with `TimeoutError` before throwing `budget`. The spy is created before `try` (only non-throwing statements precede it) and restored in `finally`; `vi.spyOn` on `AbortSignal` has no other users in this file.
4. Met. Reviewer rerun with 6 busy loops on 4 CPUs: unmodified test (origin/main copy) failed 2/15; fixed test passed 35/35; whole file 69/69 three times under load.
5. Met. Scratch copy, `route.ts:355` mutated to `const deadlineExpired=signal.aborted && signal.reason?.name==="TimeoutError";` (budget under an expired deadline treated as a Google failure): the test failed 3/3 on the `voting_without_google` assertion. Not committed.
6. Met. Run by the reviewer with `LIVE_MODELS=off` and provider keys unset: `npm run lint` pass, `npm run typecheck` pass, `npm test` 250 files / 3119 tests pass, `npm run build` pass.
7. Met. No scratch files committed.

Safeguards: not affected (no app code, no paid calls, no logging, no auth/billing/migration changes). Phone/desktop and student-tester checks: not applicable, test-only change.

Problems: none blocking. Suggestion: none.

Human review: not required. The diff touches no auth, billing, migration or live paid-call code.
