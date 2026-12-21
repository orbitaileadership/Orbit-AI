# Task handoff — Orbit route tests no longer depend on the shell's adaptive flag

- Date / owner: 2026-12-21 / Claude Code session (engineering owner: Noah)
- Status: awaiting review (committed and pushed; no PR opened yet)
- Task and acceptance criteria: make `app/api/orbit/route.test.ts` pass (46/68 were failing on `main`), and keep the full `npm test` free of failures except the expected `it.fails`.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `claude/ecstatic-einstein-61mr3j`, based on 8f471f2.
- Working tree: clean after the commit.
- What changed and why (brief): the cause was the environment, not a commit. The shell had `ORBIT_ADAPTIVE_ENABLED=on`. `config/orbit.ts` then sends Orbit turns down the adaptive path, as docs/ORBIT_MODE.md describes, but `route.test.ts` checks the older ballot path and never set the flag itself. The route behaves correctly, so the test was fixed: its `beforeEach` now pins `ORBIT_ADAPTIVE_ENABLED=off`, the same way `student-access.test.ts` does. The adaptive path keeps its own coverage in `adaptive-route.test.ts`.
- Important decisions and their approval source: fix the test, not the route (reviewer PASS, docs/reviews/claude-ecstatic-einstein-61mr3j.md). A bisect was not useful: the file fails with the flag on and passes with it unset at 4ff0992, b4e4688 and 8f471f2 alike.
- Relevant source files / documents / service records: app/api/orbit/route.test.ts, config/orbit.ts, docs/ORBIT_MODE.md.
- Checks actually run and results (all local and synthetic, with `LIVE_MODELS=off` and provider/Supabase keys unset): route.test.ts passed 68/68 with the flag on, off and unset. `npm test`: 158 files, 1582 passed, 9 expected fail. Lint, typecheck and build passed.
- Database state: none.
- Release state: not deployed.
- Known risks or unverified behavior: none for the app, since only a test changed. Other test files may still inherit Orbit flags from the shell; only this file failed with them set.
- Rollback/recovery: revert the one-line test change.
- Next action and owner: open a PR (a safe, test-only change) with auto-merge. Separately, consider a CI workflow that runs `npm test`; none exists, which is why this went unnoticed.
- Authorization still needed: PR creation and merge.
