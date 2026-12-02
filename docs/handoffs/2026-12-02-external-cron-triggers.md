# Task handoff — Slack approvals and daily summary started by an external timer

- Date / owner: 2026-12-02 / Noah
- Status: awaiting review (needs-human)
- Task and acceptance criteria: `approve` replies merge within about 5 minutes without anyone starting the check by hand, and the daily summary posts once each morning.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `chore/external-cron-triggers`
- Working tree: clean
- What changed and why (brief): GitHub's `schedule` triggers barely ran for this repo (the 5-minute approvals check ran on schedule once on 2026-12-02; the daily summary did not run). Noah set up two cron-job.org jobs that call each workflow's `workflow_dispatch` API: `slack-approve.yml` every 5 minutes and `daily-summary.yml` daily at 9:00 America/Toronto. This PR removes the `schedule` triggers so a late GitHub run can't post the daily summary twice.
- Important decisions and their approval source: Noah in chat on 2026-12-02 (set up cron-job.org; "Yes, remove them").
- Relevant source files / documents / service records: .github/workflows/slack-approve.yml, .github/workflows/daily-summary.yml, AGENTS.md. cron-job.org account (Noah's) holds a fine-grained GitHub token limited to Orbit-AI with Actions read/write; the token's expiry date is when it must be regenerated.
- Checks actually run and results; distinguish synthetic/local from live: live: the cron-job.org approvals job started `Slack approvals` at 23:40 UTC on 2026-12-02 (workflow_dispatch, success). Daily summary job not yet observed; first run 2026-12-03 9:00 Toronto.
- Database state: no change
- Release state: workflows run from main once merged; cron-job.org jobs are already live.
- Known risks or unverified behavior: if the token expires or is revoked, cron-job.org shows 401 and approvals wait until someone runs `gh workflow run slack-approve.yml`. cron-job.org is a third-party free service.
- Rollback/recovery: revert this PR to restore GitHub's schedule triggers; disable the cron-job.org jobs if needed.
- Next action and owner: Noah — approve in Slack; check the first daily summary on 2026-12-03.
- Authorization still needed: Noah or Jake approval (needs-human, workflow change).
