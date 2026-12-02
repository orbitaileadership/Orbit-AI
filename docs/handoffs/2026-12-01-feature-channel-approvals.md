# Task handoff — approve risky feature PRs in their Slack channel (PR 3 of 3)

- Date / owner: 2026-12-01 / Noah
- Status: awaiting review (needs-human)
- Task and acceptance criteria: a risky (`needs-human`) PR that is `Part of #N` a feature gets an approval request in that feature's Slack channel, pinned to the PR's head commit; an `approve` reply from Noah or Jake in that thread merges exactly that commit once checks pass; new commits get a new request and the old approval no longer merges; replies from anyone else, or requests not posted by the Orbit Approvals bot, do nothing. The `#orbit-releases` path keeps working as before.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/approvals-in-feature-channels` (stacked on PR 2, `feature/slack-feature-channels`)
- Working tree: clean
- What changed and why (brief): `scripts/feature-channels.mjs` posts approval requests with Slack message metadata `{repo, pr, sha}` (on opened, labeled needs-human and new commits; one per commit). `scripts/slack-approve.mjs` also reads the Orbit Approvals bot's requests in every channel the bot belongs to and merges with the pinned commit. Workflows pass `SLACK_APPROVAL_BOT_USER`; AGENTS.md, updater.toml and DECISIONS.md describe it.
- Important decisions and their approval source: Noah approved the plan in chat on 2026-12-01. Approvers stay Noah and Jake only; the shared Orbit AI account stays excluded.
- Relevant source files / documents / service records: scripts/slack-approve.mjs, scripts/feature-channels.mjs, .github/workflows/slack-approve.yml, .github/workflows/feature-channels.yml
- Checks actually run and results; distinguish synthetic/local from live: `npx vitest run` on the three Slack scripts (57 tests, Slack and GitHub mocked), eslint on the changed scripts. Second-model review (Sonnet): no blocking findings, no approval bypass found; fixed its should-fix items (one failing channel no longer blocks the others, author titles flattened to one capped line, `Part of #N` must start a line, requests older than 6 days are re-posted). Not yet run against real Slack.
- Database state: no change
- Release state: not deployed
- Known risks or unverified behavior: `SLACK_BOT_TOKEN` is a repository secret, so a workflow file pushed on a branch could read it and post fake bot requests (approvals still need Noah's or Jake's own reply); follow-up: move it to a GitHub environment limited to main. Anyone who can open a `feature` issue can create a channel and post its text (agents use Noah's GitHub account, so an allowlist would not help). needs the `channels:read` scope (from PR 2's setup) or the Slack approvals run fails every 5 minutes; Slack metadata on bot posts is only returned with `include_all_metadata`, untested live.
- Rollback/recovery: revert this PR; risky PRs fall back to approval in `#orbit-releases`.
- Next action and owner: Noah — after PR 2 merges and its Slack setup is done, approve this PR in Slack, then test with a dummy risky feature PR (approve, push a commit and confirm the old approval no longer merges, approve the new request).
- Authorization still needed: Noah or Jake approval (needs-human).
