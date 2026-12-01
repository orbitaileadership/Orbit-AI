# Task handoff — approve risky PRs from Slack

- Date / owner: December 1, 2026 / Noah
- Status: awaiting review
- Task and acceptance criteria: replying `approve` under a needs-human PR's GitHub post in #orbit-releases (Noah, Jake or the Orbit AI account) merges the PR once required checks pass. Other people, other text, non-GitHub posts, and PRs with pushes after the post do nothing.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/slack-approve`
- Working tree: clean
- What changed and why (brief): GitHub's Slack app does not send thread replies to GitHub (tested on PR #97), so `.github/workflows/slack-approve.yml` runs `scripts/slack-approve.mjs` every 5 minutes. It reads the channel, takes the PR number only from the GitHub app's title link, and squash-merges via REST pinned to the head SHA when the PR is `clean`. An approval counts only if the head was pushed before the Slack post and nothing was force-pushed after it. Each PR is handled separately, so one failure doesn't block others.
- Important decisions and their approval source: Noah chose Slack approvals (option A) and allowed Noah, Jake and the Orbit AI Slack account (`docs/DECISIONS.md`, Dec 1).
- Relevant source files / documents / service records: Slack channel C0CN7BXCQ91; GitHub Slack app bot ID B0CN8ADKEVB; `SLACK_BOT_TOKEN` repository secret (Slack app with `channels:history`, invited to the channel).
- Checks actually run and results; distinguish synthetic/local from live: unit tests for parsing and decisions pass locally; eslint passes; second-model review (Sonnet) findings on PR-number parsing, push-time checks, guard dependency and per-PR errors were fixed. Not yet run against live Slack/GitHub.
- Database state: none
- Release state: not deployed
- Known risks or unverified behavior: the shared Orbit AI Slack account is an approver, and the Claude Slack connector is signed in as it, so an agent using that connector could approve; scheduled runs can lag; the GitHub bot ID is read from a Slack message address and must be confirmed on the first run ("Found N GitHub PR post(s)" log line); GITHUB_TOKEN merges do not trigger push workflows on main (Vercel still deploys).
- Rollback/recovery: disable the "Slack approvals" workflow in the Actions tab, or delete `.github/workflows/slack-approve.yml`.
- Next action and owner: Noah creates the Slack app and secret, merges this PR, then tests by replying `approve` on PR #97.
- Authorization still needed: merge of this PR.
