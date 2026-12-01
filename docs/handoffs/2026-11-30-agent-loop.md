# Task handoff — agent loop with auto-merge

- Date / owner: November 30, 2026 / Noah
- Status: awaiting review
- Task and acceptance criteria: document the updater → student_tester → reviewer loop; safe changes auto-merge, risky ones get `needs-human` and wait for Noah or Jake.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/agent-loop-docs`
- Working tree: clean
- What changed and why (brief): added `docs/code_review.md` (reviewer checklist); added the Agent loop section to `AGENTS.md` and narrowed the no-merge safeguard to allow loop merges only; `updater.toml` turns on auto-merge for safe PRs and labels risky ones `needs-human`; `reviewer.toml` reviews against the checklist.
- Important decisions and their approval source: automatic release of safe changes, approved by Noah and Jake on November 30, 2026 (`docs/DECISIONS.md`).
- Relevant source files / documents / service records: `AGENTS.md`, `docs/code_review.md`, `.codex/agents/`
- Checks actually run and results; distinguish synthetic/local from live: all three agent TOML files parse. Documentation and agent config only; no app code changed.
- Database state: none
- Release state: not deployed
- Known risks or unverified behavior: auto-merge needs GitHub settings that are not yet in place (allow auto-merge, `needs-human` label, ruleset approvals). Slack posting for `needs-human` PRs is not set up yet. The loop has not run end to end.
- Rollback/recovery: revert this PR; agents fall back to stopping at a PR once `updater.toml` no longer allows auto-merge.
- Next action and owner: Noah merges this PR, then changes GitHub settings and subscribes Slack to `needs-human` PRs.
- Authorization still needed: merge of this PR.
