# Task handoff — risky PR approval requests also in #orbit-releases

- Date / owner: 2026-12-02 / Noah
- Status: awaiting review (needs-human)
- Task and acceptance criteria: every risky (`needs-human`) PR gets an approval request from the Orbit Approvals bot in `#orbit-releases`, and also in its feature channel when it is part of a feature; a risky PR is never announced as "merges on its own".
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/releases-approval-requests`
- Working tree: clean
- What changed and why (brief): #118 got no post in `#orbit-releases` (GitHub's Slack app missed it because the label is attached just after the PR opens) and a wrong "merges on its own" line in `#adaptive-orbit` (the opened event predates the label). `scripts/feature-channels.mjs` now reads the PR's current labels from GitHub and posts approval requests to `#orbit-releases` too (`SLACK_RELEASES_CHANNEL_ID`). Approvals already read every channel the bot is in, so `approve` works in either place.
- Important decisions and their approval source: Noah in chat on 2026-12-02 ("i want in orbit-releases too").
- Relevant source files / documents / service records: scripts/feature-channels.mjs, .github/workflows/feature-channels.yml, AGENTS.md
- Checks actually run and results; distinguish synthetic/local from live: 62 tests across the three Slack scripts (mocked); eslint clean. Not yet live.
- Database state: no change
- Release state: not deployed
- Known risks or unverified behavior: GitHub's scheduled runs are unreliable for this repo (the 5-minute approvals check ran on schedule once in a day; the daily summary did not run on 2026-12-02), so approvals can wait until someone starts the check by hand. Separate fix pending a decision.
- Rollback/recovery: revert this PR.
- Next action and owner: Noah — approve in Slack; decide how to trigger the approvals check reliably.
- Authorization still needed: Noah or Jake approval (needs-human).
