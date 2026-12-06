# Task handoff — agent loop moves from Codex to Claude Code

- Date / owner: 2026-12-06 / Noah
- Status: awaiting review
- Task and acceptance criteria: a Claude Code desktop session works as the dispatcher (`/feature <idea>` writes the brief, creates the `feature` issue after "Start it?", and starts a feature session in its own worktree); feature sessions run the updater, student-tester and reviewer loop with Claude Code subagents; no Codex files or instructions remain.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `chore/migrate-agents-to-claude`
- Working tree: clean
- What changed and why (brief): Noah's Codex subscription ended. Ported `.codex/agents/*.toml` to `.claude/skills/feature/SKILL.md` (dispatcher) and `.claude/agents/{updater,student-tester,reviewer}.md`, with the same rules. Differences: the feature session coordinates the loop (subagents can't call each other); the dispatcher starts feature sessions through the desktop app's session tool instead of a codex:// link; PR descriptions end with the Claude Code line. AGENTS.md, ENGINEERING_PROTOCOL, PROJECT_WORKFLOW, CURRENT_STATE and DECISIONS updated; `.codex/` deleted.
- Important decisions and their approval source: Noah in chat on 2026-12-06 ("full migration over to claude", "get rid of codex fully").
- Relevant source files / documents / service records: `.claude/skills/feature/SKILL.md`, `.claude/agents/`, AGENTS.md ("Agent loop", "Features").
- Checks actually run and results; distinguish synthetic/local from live: documentation and agent-instruction change only; path and diff checks. The `/feature` flow has not been run end to end yet.
- Database state: no change
- Release state: not deployed (instructions only; nothing in the app changes)
- Known risks or unverified behavior: starting feature sessions needs the Claude Code desktop app (the skill falls back to a prompt to paste). Parallel feature sessions share Noah's Claude plan usage. The Slack channel `#orbit-codex` keeps its name (`SLACK_CODEX_CHANNEL_ID`); renaming it is optional and Slack-side only.
- Rollback/recovery: revert this PR.
- Next action and owner: Noah — open a Claude Code session on the main checkout, pin it as the dispatcher, and try `/feature` with a small idea.
- Authorization still needed: none beyond merging this PR.
