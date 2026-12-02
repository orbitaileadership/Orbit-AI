# Task handoff — parallel feature loops (PR 1 of 3: dispatcher and rules)

- Date / owner: 2026-12-01 / Noah
- Status: awaiting review
- Task and acceptance criteria: Noah describes a feature in one or two sentences to a dispatcher chat; it becomes a `feature` GitHub issue listing small PRs, and a separate Worktree chat builds them one by one until all are merged or waiting for approval. Several features can run at once.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/dispatcher-loop`
- Working tree: clean apart from an unrelated untracked `test/usage-settings-browser/`
- What changed and why (brief): new `.codex/agents/dispatcher.toml`; "Features (several at once)" section in `AGENTS.md`; `updater.toml` builds PR by PR from the issue, links PRs with `Part of #N`, keeps one handoff per feature and doesn't edit CURRENT_STATE/DECISIONS in feature chats; `student_tester.toml` uses a per-feature dev-server port. GitHub label `feature` created.
- Important decisions and their approval source: Noah approved the parallel-features plan in chat on 2026-12-01.
- Relevant source files / documents / service records: AGENTS.md, .codex/agents/*.toml
- Checks actually run and results; distinguish synthetic/local from live: all four agent TOML files parse; diff reviewed. No app code changed, so lint/typecheck/test/build were not needed.
- Database state: no change
- Release state: not deployed (agent instructions only)
- Known risks or unverified behavior: the `codex://threads/new?prompt=` deep link is untested on Windows (the dispatcher always also shows the prompt to paste). Parallel PRs can each pass checks but break main together. Sign-in redirects may assume port 3000.
- Rollback/recovery: revert this PR.
- Next action and owner: Noah — PR 2 (Slack channel per feature, #orbit-codex feed), then PR 3 (bot-posted approvals, needs-human with a second-model review). Then a dry run with a small feature.
- Authorization still needed: none for this PR.