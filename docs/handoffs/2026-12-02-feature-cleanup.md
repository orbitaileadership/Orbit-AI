# Task handoff — feature chats clean up their branches

- Date / owner: 2026-12-02 / Noah
- Status: awaiting review
- Task and acceptance criteria: when a feature finishes, its chat detaches its worktree, deletes the feature's local branches and tells the user the chat can be archived; remote branches are deleted by GitHub on merge.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/auto-cleanup`
- Working tree: clean
- What changed and why (brief): AGENTS.md "Features" Finish step and updater.toml feature rules. Feature #109 left its local branch behind.
- Important decisions and their approval source: Noah in chat on 2026-12-02.
- Relevant source files / documents / service records: AGENTS.md, .codex/agents/updater.toml
- Checks actually run and results; distinguish synthetic/local from live: TOML parses; diff reviewed. No app code changed.
- Database state: no change
- Release state: not deployed (agent instructions only)
- Known risks or unverified behavior: Codex chats can't archive themselves; the user archives the finished chat. GitHub "Automatically delete head branches" is on.
- Rollback/recovery: revert this PR.
- Next action and owner: Noah — merge.
- Authorization still needed: none.
