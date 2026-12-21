# Task handoff — Post feature questions for Noah and Jake to the feature Slack channel

- Date / owner: 2026-12-21 / Noah (engineering), Jake (product); built by the Claude Code updater subagent.
- Status: awaiting review (HUMAN REVIEW REQUIRED, `needs-human`), then awaiting validation after merge.
- Task and acceptance criteria: The owner asked that any questions a feature session has for them appear in Slack.
  A comment on an open `feature` issue whose first non-blank line is `<!-- orbit-owner-question -->`, written by a
  trusted human (OWNER, MEMBER or COLLABORATOR, `user.type == "User"`), is posted to that feature's saved Slack
  channel with Noah and Jake mentioned, an escaped and capped excerpt (20 lines / 1,500 characters) and a link back
  to the comment. Comments without the marker, from untrusted authors or bots, on PRs, on closed or non-feature
  issues, or edits post nothing. Full checklist: `docs/reviews/feature-slack-owner-questions.md`.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, branch `claude/keen-clarke-2ynlvr` (standalone,
  no feature issue). Implementation 8785c0c, review aaac404; PR number in the PR itself.
- Working tree: clean after the docs commit.
- What changed and why (brief):
  - `.github/workflows/feature-channels.yml`: adds `issue_comment: [created]`; job-level `if:` only starts the job
    for marker comments on `feature` issues by trusted humans; per-comment concurrency group.
  - `scripts/feature-channels.mjs`: `OWNER_QUESTION`, `isOwnerQuestion`, `trustedAuthor`, `questionExcerpt`,
    `ownerQuestionMessage`, `onOwnerQuestion` (re-fetches the issue and re-checks label, state and PR status).
  - `scripts/feature-channels.test.mjs`: tests for the above.
  - `AGENTS.md` "Features" step 7: questions go in one marker comment on the feature issue.
- Important decisions and their approval source: Scope agreed with the reviewer in round 0 (no UI, so no student
  tester). Agents still never post to Slack themselves; the workflow does. Owner request relayed by the session.
- Relevant source files / documents / service records: files above; `docs/reviews/feature-slack-owner-questions.md`;
  `docs/reviews/feature-slack-owner-questions-pr.md`.
- Checks actually run and results; distinguish synthetic/local from live (local only, provider, Supabase and Slack
  variables unset, `LIVE_MODELS=off`, `ORBIT_ADAPTIVE_ENABLED=off`, no Slack or model call):
  - `npm run lint`: exit 0.
  - `npm run typecheck`: exit 0.
  - `npm test`: 215 files, 2568 tests passed.
  - `npm run build`: exit 0.
  - Reviewer also ran `scripts/feature-channels.test.mjs` alone (44 passed) and parsed the YAML.
- Database state: none; no migration.
- Release state: not deployed. Not merged. Workflow change takes effect only once on `main`.
- Known risks or unverified behavior:
  - No real Slack post has been made; cannot be tested live before merge because `issue_comment` runs the
    default-branch workflow.
  - Every comment on any issue or PR now creates a run in the Actions tab; non-qualifying ones are skipped at the
    job level and get no secrets.
  - Excerpt cut at 1,500 characters can split an emoji (surrogate pair); cosmetic only.
- Rollback/recovery: revert the PR's squash commit on `main`; no data or settings to undo. In an emergency, disable
  the `Feature channels` workflow in the Actions tab.
- Next action and owner:
  - (a) After merge, with Noah's or Jake's go-ahead, post one real marker comment on an open feature issue and
    check that it arrives in that feature's Slack channel with both mentioned and a working link. Also post a
    comment without the marker and check that nothing is posted. Owner: Noah, or the next feature session with his
    go-ahead. Until then this is **awaiting validation**.
  - (b) Gap: sessions with no feature issue (standalone PRs like this one) still have no Slack route for questions.
    Owner: Noah/Jake to decide whether to add one (for example `#orbit-releases`).
  - (c) Reviewer's non-blocking suggestions: use `Array.from(text).slice(...)` so an emoji isn't split at the
    1,500-character cut (`scripts/feature-channels.mjs`), and decide whether the skipped Actions run per comment is
    acceptable. Owner: Noah, optional.
  - Shared docs: if accepted, `docs/CURRENT_STATE.md` could note that feature-session questions reach the feature
    Slack channel. Not edited here.
- Authorization still needed: Noah or Jake must approve the PR (Slack `approve` or GitHub merge); go-ahead for the
  live check in (a).
