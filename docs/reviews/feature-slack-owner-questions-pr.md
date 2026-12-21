HUMAN REVIEW REQUIRED: touches `.github/workflows/feature-channels.yml` and `scripts/feature-channels.mjs`, the workflow that holds the Slack token.

## Why

Noah and Jake asked that any questions a feature session has for them show up in Slack, rather than only in a
chat or a GitHub comment they might miss. Students see no change; this is team tooling.

## What it does

When a feature session needs a decision (AGENTS.md "Features" step 7), it writes ONE comment on the feature issue
whose first line is:

```
<!-- orbit-owner-question -->
```

The `Feature channels` workflow then posts that question to the feature's Slack channel, mentions Noah and Jake,
and links back to the comment so they can answer on GitHub. The marker is an HTML comment, so it is invisible on
GitHub. Comments without the marker post nothing.

## What changed

- `.github/workflows/feature-channels.yml`
  - Listens to `issue_comment` (`created` only).
  - The job runs only if the comment contains the marker, is on an issue (not a PR) labelled `feature`, and was
    written by a human (`user.type == "User"`) with write access (`OWNER`, `MEMBER` or `COLLABORATOR`). Every other
    comment gets a skipped job and no secrets.
  - Each question comment gets its own concurrency group, so it can't be held up or displaced by issue or PR runs.
  - `permissions:` unchanged; checkout is still `ref: main` with `persist-credentials: false`.
- `scripts/feature-channels.mjs`
  - New helpers: `OWNER_QUESTION`, `isOwnerQuestion` (marker must be the first non-blank line, exactly),
    `trustedAuthor`, `questionExcerpt`, `ownerQuestionMessage`, and the handler `onOwnerQuestion`.
  - The handler re-checks everything in the script: the marker line, the author, and that the issue is (re-fetched
    now) an open `feature` issue and not a PR. Edits are ignored.
  - It posts to the channel saved by the bot on that issue (the existing lookup that only trusts
    `github-actions` comments), so a forged channel comment can't redirect it. If there is no saved channel or
    Slack refuses, the run fails visibly; no retry loop.
- `scripts/feature-channels.test.mjs`: tests for the new behaviour; existing tests unchanged.
- `AGENTS.md` "Features" step 7: one line telling feature sessions to ask in a single marker comment.

## Who can trigger a post

Only a human with write access to this repo, commenting on an open `feature` issue. Bots (including
`github-actions[bot]` and apps with an OWNER association), outside contributors, and people with no association
are skipped, both in the workflow `if:` and again in the script.

## Injection protections

- Mentions are built by the script from `SLACK_FEATURE_MEMBERS` (Slack user IDs matching `^U[A-Z0-9]+$`), never
  from the comment. The comment text goes through the existing `slackEscape`, so `<!channel>`, `<!here>`, `<@U…>`
  and `<url|text>` written in a comment arrive as plain text.
- The excerpt drops the marker line and is capped at 20 lines and 1,500 characters before escaping, then shown as
  a quote with "Full question on GitHub" when cut.
- The issue title goes through `oneLine`. Messages are sent with link and media unfurls off and no `link_names`.

## Why the token isn't exposed

`issue_comment` always runs the workflow file from the default branch, so a branch can't change what this event
does with `SLACK_BOT_TOKEN`. The comment body is never put into a `run:` step through an expression; it appears
only in the job-level `if:` (evaluated by GitHub, not a shell) and the script reads it from `GITHUB_EVENT_PATH`.
Logs contain only IDs (comment, issue, channel), the action and Slack's error code, never comment text; tests
check this.

## How it was tested

Locally, with provider, Supabase and Slack variables unset, `LIVE_MODELS=off` and `ORBIT_ADAPTIVE_ENABLED=off`
(no Slack or model calls):

- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 215 files, 2568 tests passed (including 44 in `scripts/feature-channels.test.mjs`).
- `npm run build`: exit 0.

The tests cover: marker only on the first non-blank line; exactly one Slack post to the saved channel; exactly two
mentions with invalid IDs dropped; escaping of `<!channel>`, `<!here>`, user mentions and links; the line and
character caps; untrusted authors and bots; PR comments; closed and unlabelled issues (after re-fetch); edits;
no-marker comments; missing channel; Slack `ok: false`; and that no comment text reaches logs or errors.

No phone or desktop checks: there is no UI. The student tester was skipped by agreement with the reviewer.

## Reviewer verdict

PASS, HUMAN REVIEW REQUIRED. Review: `docs/reviews/feature-slack-owner-questions.md` (round 1).
Non-blocking suggestions, left for later: an emoji can be split at the 1,500-character cut (cosmetic), and see the
Actions note below.

## Not verified yet

- **It can't be tested live before merge**: `issue_comment` runs only the workflow on `main`. After merge, with
  Noah's or Jake's go-ahead, post one real marker comment on an open feature issue and check it arrives; also check
  a comment without the marker posts nothing. Until then this is awaiting validation.
- **Every comment now creates a skipped run in the Actions tab.** Any comment on any issue or PR starts a
  `Feature channels` run whose job is skipped (no secrets issued). This is expected and harmless, but the Actions
  list will be noisier.
- Sessions without a feature issue (like this PR) still have no Slack route for questions.

Handoff: `docs/handoffs/2026-12-21-slack-owner-questions.md`.

## Rollback

Revert the squash commit on `main`. No data, settings or migrations to undo. In an emergency, disable the
`Feature channels` workflow in the Actions tab.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGe7auxqmeSUXN8mMh
