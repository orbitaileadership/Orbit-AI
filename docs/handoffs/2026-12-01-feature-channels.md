# Task handoff — Slack channel per feature (PR 2 of 3)

- Date / owner: 2026-12-01 / Noah
- Status: awaiting review
- Task and acceptance criteria: when a `feature` issue opens, a Slack channel named from its "Slack channel" field is created, Noah and Jake are invited, the brief is posted and `#orbit-codex` gets a one-line announcement; each `Part of #N` PR posts a line when opened, marked risky, merged or closed; closing the issue posts the result and archives the channel.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/slack-feature-channels`
- Working tree: clean
- What changed and why (brief): new `scripts/feature-channels.mjs` with tests and `.github/workflows/feature-channels.yml` (issues and pull_request_target, runs from main only); one paragraph in `AGENTS.md` "Features".
- Important decisions and their approval source: Noah approved the parallel-features plan in chat on 2026-12-01. Channel ID is stored in a github-actions marker comment on the issue; only github-actions comments are trusted.
- Relevant source files / documents / service records: scripts/feature-channels.mjs, .github/workflows/feature-channels.yml, Slack app "Orbit Approvals"
- Checks actually run and results; distinguish synthetic/local from live: `npx vitest run scripts/feature-channels.test.mjs` (Slack and GitHub mocked), full `npm test`, `npm run lint`. Not yet run against real Slack.
- Database state: no change
- Release state: not deployed; the workflow is active once merged to main.
- Known risks or unverified behavior: needs Slack scopes `channels:manage` and `channels:read` (Noah adds and reinstalls the app) and the repository variable `SLACK_CODEX_CHANNEL_ID` for `#orbit-codex`. Risky PR approvals still happen in `#orbit-releases` until PR 3.
- Rollback/recovery: revert this PR; existing channels stay and can be archived by hand.
- Next action and owner: Noah — add the Slack scopes, create `#orbit-codex`, invite the bot, set the variable, merge, then test with a dummy feature issue. Then PR 3 (approvals in feature channels, needs-human).
- Authorization still needed: none for this PR.
