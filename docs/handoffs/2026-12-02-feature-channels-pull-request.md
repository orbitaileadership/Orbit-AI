# Task handoff — Feature channels runs on pull_request again

- Date / owner: 2026-12-02 / Noah
- Status: awaiting review (needs-human)
- Task and acceptance criteria: PR progress lines and risky-PR approval requests post to Slack again; the `Feature channels` run for a PR starts instead of failing at startup.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `chore/feature-channels-pull-request`
- Working tree: clean
- What changed and why (brief): since 23:18 UTC on 2026-12-02 every `pull_request_target` run of `Feature channels` failed at startup ("GitHub restricts `pull_request_target` on public repositories by default"). The workflow now uses `pull_request` for PR events, skips fork PRs, and still checks out the script from main. `scripts/feature-channels.mjs` accepts both event names.
- Important decisions and their approval source: Noah in chat on 2026-12-02 chose switching the trigger over asking a repo admin to allow `pull_request_target`, accepting that anyone who can push a branch here could change what this workflow does with `SLACK_BOT_TOKEN`.
- Relevant source files / documents / service records: .github/workflows/feature-channels.yml, scripts/feature-channels.mjs, scripts/feature-channels.test.mjs
- Checks actually run and results; distinguish synthetic/local from live: see PR; live check is this PR's own `Feature channels` run.
- Database state: no change
- Release state: not deployed
- Known risks or unverified behavior: write-access users can alter the workflow on a branch and use the Slack token. Moving `SLACK_BOT_TOKEN` into a main-only environment would not work with `pull_request`; asking an admin to allow `pull_request_target` and reverting this is the stronger option.
- Rollback/recovery: revert this PR (requires the admin policy change for `pull_request_target`).
- Next action and owner: Noah — approve on GitHub or Slack.
- Authorization still needed: Noah or Jake approval (needs-human, workflow and secrets change).
