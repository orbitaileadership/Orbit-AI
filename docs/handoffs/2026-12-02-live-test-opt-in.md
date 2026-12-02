# Task handoff — live model tests opt-in per feature

- Date / owner: 2026-12-02 / Noah
- Status: awaiting review (needs-human: changes when paid calls are allowed)
- Task and acceptance criteria: agents keep testing with demo replies by default; when Noah or Jake allows it, the dispatcher writes a "Live model tests" section with message and dollar caps into the feature issue, and only the student_tester may turn `LIVE_MODELS=on` locally within those caps and report each message's cost.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/live-test-opt-in`
- Working tree: clean
- What changed and why (brief): dispatcher brief gets a "Live model tests" heading (default "Not allowed") and asks about it for reply-quality features; AGENTS.md "Features" item 8; updater passes the caps on; student_tester's exception; DECISIONS entry.
- Important decisions and their approval source: Noah in chat on 2026-12-02 ("tell the dispatcher").
- Relevant source files / documents / service records: .codex/agents/dispatcher.toml, updater.toml, student_tester.toml, AGENTS.md
- Checks actually run and results; distinguish synthetic/local from live: all four agent TOML files parse; diff reviewed. No app code changed.
- Database state: no change
- Release state: not deployed (agent instructions only). Production `LIVE_MODELS` is a Vercel setting and is unchanged by this PR.
- Known risks or unverified behavior: caps are enforced by agent instructions, not by code; cost is counted by the tester from the app's usage display or token counts.
- Rollback/recovery: revert this PR.
- Next action and owner: Noah — approve in Slack; turn on `LIVE_MODELS` in Vercel separately when ready.
- Authorization still needed: Noah or Jake approval (needs-human).
