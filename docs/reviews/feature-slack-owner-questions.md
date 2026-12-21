# Review: feature/slack-owner-questions

Logical branch `feature/slack-owner-questions`; the actual branch is `claude/keen-clarke-2ynlvr`, because this cloud
session may only push there. It is a standalone PR, not part of a feature issue. The reviewer accepted the
non-`feature/` branch name for that reason only.

## Goal

Questions that a feature session needs Noah or Jake to answer should reach them in Slack instead of sitting unread
in an issue comment. Today a session asks once in an issue comment (AGENTS.md "Features" step 7), and nobody sees it
unless they ask in chat. The owner asked for "any questions for me should be in the Slack". After this change, a
trusted comment on an open `feature` issue that starts with a fixed marker is posted by the `Feature channels`
workflow to that feature's Slack channel, with Noah and Jake mentioned and a link back to the comment. Agents still
never post to Slack themselves.

Priority: **P1**, operational. It stops feature sessions stalling on unseen questions. It is not student-facing.

## In scope

- `.github/workflows/feature-channels.yml`: an `issue_comment` trigger (`types: [created]`), with an early job-level
  filter so that unrelated comments (Vercel bot, PR comments, comments without the marker) don't start a run that holds
  the Slack token.
- `scripts/feature-channels.mjs`: a handler for that event. It needs a marker constant, a trust check, a
  message builder and a post to the saved feature channel.
- `scripts/feature-channels.test.mjs`: tests for every case below.
- `AGENTS.md` "Features" step 7: one or two sentences saying that questions go in ONE issue comment that starts
  with the marker, and that the workflow posts it to the feature channel.
- This review file. If the loop produces them, also the tester report, the handoff and the PR description
  (`docs/reviews/feature-slack-owner-questions-pr.md`).

## Out of scope

- Questions from sessions with no feature issue, such as standalone PRs like this one. They have no feature
  channel. Note it as a gap under "Next action" in the handoff. Don't build it here.
- Edited or deleted comments (`edited`, `deleted`), and replies flowing back from Slack to GitHub.
- Any change to `scripts/slack-approve.mjs`, `slack-approve.yml`, `daily-summary.*`, the approval flow, the
  `pull_request` trigger, or the existing issue and PR handling in `feature-channels.mjs`, beyond what the new event
  strictly needs.
- New Slack scopes, new secrets, new repository variables or new dependencies. `chat:write` is already granted.
- `docs/CURRENT_STATE.md` and `docs/DECISIONS.md`.

## Done checklist

The test names below are the minimum. A single `it(...)` may cover more than one row. Each row must have a test
that would fail if the behaviour broke.

| # | Observable item | Proof |
|---|---|---|
| 1 | The marker is one exported constant: an HTML comment such as `<!-- orbit-owner-question -->`, not a Markdown heading. It counts only when it is the first non-blank line of the comment. Leading whitespace and CRLF are tolerated. The same text quoted later in a comment does not count. | Unit test on the detection helper: marker first gives true; marker on line 3 gives false; `> <!-- orbit-owner-question -->` gives false; a bold "Questions for Noah" heading without the marker gives false. |
| 2 | Normal flow: a `created` comment from a trusted author, with the marker, on an open issue labelled `feature`, that has a saved `orbit-feature-channel` marker, produces exactly one `chat.postMessage` to that channel ID. | `run()` test with a fake event file and mocked `fetch`. Assert exactly one Slack call, to the saved channel ID, and no other Slack calls. |
| 3 | The message mentions Noah and Jake as `<@U…>`. The IDs come from env that already exists: `SLACK_FEATURE_MEMBERS` in this workflow holds the same IDs as `SLACK_APPROVERS`. The message has the issue title and number, a short escaped excerpt with the marker line removed, and a link to `comment.html_url`. | Message-builder unit test. Assert both `<@U0CF5SC3T08>` and `<@U0CE58JGU3V>` are present, the title and link are present, and the marker text is absent. Mention IDs that don't match `^U[A-Z0-9]+$` are dropped. |
| 4 | The excerpt is capped (the updater picks a limit, for example 1,500 characters or 20 lines, then "…" and "full question on GitHub"). A long comment can't flood the channel or go over Slack's limit. | Unit test: a 5,000-character body gives a capped excerpt plus the link. |
| 5 | **Mention and link injection is blocked.** Comment text goes through the existing `slackEscape` (no new escaper), so `<!channel>`, `<!here>`, `<!everyone>`, `<@U123>`, `<#C123>` and `<https://evil|github.com>` arrive as literal text. `chat.postMessage` is not sent with `link_names: true`, so bare `@channel` and `@here` stay plain text. `unfurl_links` and `unfurl_media` stay false. The only mentions are the ones the script builds itself. | Unit test with every token above in the body: none survives unescaped, and the output has exactly the two script-built `<@…>` mentions. `run()` test: assert that the posted JSON has no `link_names` (or false) and has `unfurl_links: false`. |
| 6 | **Only trusted authors trigger a post.** Trusted means `author_association` is `OWNER`, `MEMBER` or `COLLABORATOR` and `user.type` is `User`. Agents currently comment as `orbitaileadership` (type `User`, `OWNER`), checked through `gh api` on 2026-12-21. `CONTRIBUTOR`, `FIRST_TIMER`, `FIRST_TIME_CONTRIBUTOR`, `MANNEQUIN`, `NONE` and every `Bot` author (including `github-actions[bot]` and `vercel[bot]`) post nothing. If a bot is ever needed, it is named in an explicit allowlist. None is needed today. | `run()` tests: one for `NONE`, one for `CONTRIBUTOR`, one for a `Bot` with the marker. Each makes zero Slack calls and logs "skipped" with IDs only. |
| 7 | Non-feature issues, closed issues, and comments on pull requests post nothing. `issue_comment` also fires for PR conversations, so a non-null `issue.pull_request` means skip. The script decides from the issue as it is now, fetched from GitHub, not from the event alone. This matches how PR events are handled. | `run()` tests: no `feature` label, `state: "closed"`, and `issue.pull_request` set. Each makes zero Slack calls. |
| 8 | Comments without the marker post nothing. Only `action === "created"` is handled. | `run()` tests: no marker gives zero Slack calls; `edited` with the marker gives zero Slack calls. |
| 9 | The channel ID is read only from an `orbit-feature-channel` comment written by `github-actions[bot]`, using the existing `channelFromComments` and `savedChannel`. A human comment containing a forged channel marker is ignored. | Reuse of the existing helper is checked in the diff. `run()` test: a forged marker from a `User`, plus a real one from `github-actions[bot]`, posts to the real one. |
| 10 | **Failure is visible and not retried in a loop.** When Slack returns `ok: false` (for example `not_in_channel`, `channel_not_found` or `is_archived`), the run exits non-zero once, with the error code and the channel ID, and no comment text. A feature issue with no saved channel also fails the run visibly with a clear message, rather than dropping the question silently. Exactly one `chat.postMessage` attempt is made. | `run()` tests: Slack returns `ok: false`, and the test asserts that `run()` rejects and that `chat.postMessage` was called once. A second test does the same for the missing-channel case. |
| 11 | Logs hold IDs and numbers only: issue number, comment ID, channel ID and the Slack error code. They never hold the comment body or the excerpt. | Diff inspection of every new `console.log` and `throw`. A `run()` test spies on `console.log` and `console.error` and asserts that a distinctive body string never appears. |
| 12 | **Token exposure (workflow).** `issue_comment` always runs the workflow file and `GITHUB_SHA` from the default branch, never from a PR branch. GitHub documents that it "will only trigger a workflow run if the workflow file exists on the default branch". So the new trigger does not add the PR-branch exposure that the existing `pull_request` trigger has. That older exposure was approved by Noah on 2026-12-02 and is unchanged here. The checkout stays `ref: main` with `persist-credentials: false`. The comment body never appears in a `${{ }}` expression inside a `run:` step, so there is no script injection. It is read only from `GITHUB_EVENT_PATH`. | Diff inspection of the workflow. The header comment gets one line saying that `issue_comment` runs from the default branch. |
| 13 | **Early filter.** The job's `if:` skips `issue_comment` events unless `!github.event.issue.pull_request`, the comment body contains the marker, and the issue is labelled `feature`. Most comments, such as Vercel previews and PR chatter, never start a job that receives `SLACK_BOT_TOKEN`. The script still re-checks everything, because the `if:` is only an optimisation. | Diff inspection, plus tests for items 6 to 8 at script level. |
| 14 | **Concurrency doesn't drop a question.** GitHub keeps only one *pending* run per concurrency group and cancels older pending runs. Comments share `github.event.issue.number` with `issues` events, so a burst (for example "labeled" plus a question comment) could cancel the pending question run. The `issue_comment` runs use their own group (for example by including `github.event_name`, or the comment ID) or otherwise can't be displaced. | Diff inspection of the `concurrency.group` expression. |
| 15 | `permissions:` is not widened. The new path needs only `issues: read`, which is already covered by `issues: write`. | Diff inspection. |
| 16 | `AGENTS.md` "Features" step 7: the "ask once" bullet says the questions go in ONE issue comment whose first line is the marker, and that the workflow posts it to the feature channel and mentions Noah and Jake. The edit is one or two sentences. Nothing else in AGENTS.md changes. "Agents never post to Slack themselves" stays true and is not contradicted. | `git diff main...HEAD -- AGENTS.md` is a small, single-hunk change. Check the marker string in AGENTS.md against the constant in the script. |
| 17 | Existing behaviour is unchanged: issue opened/labeled/closed, PR progress lines, approval requests, and `#orbit-releases` targeting. | All existing tests in `scripts/feature-channels.test.mjs` pass unmodified, except for additive imports. |
| 18 | Repository checks pass. | `npm run lint`, `npm run typecheck`, `npm test` (vitest includes `scripts/*.test.mjs`) and `npm run build`, run by the reviewer and pasted below. |
| 19 | Scope: only the files listed under "In scope" change. There are no new dependencies, no new env names in `.github/workflows/*.yml` beyond what the trigger needs (ideally none), and no harness scripts, sample event files outside the test file, or logs. | `git diff --stat main...HEAD`. |
| 20 | Live verification after merge: Noah or Jake (or the session, with their go-ahead) posts one marker comment on a real open feature issue, sees the post in the feature channel, and checks that a comment without the marker posts nothing. This sends a real Slack message to people, so it isn't done before merge without authorization. | Recorded in the handoff "Next action" as **awaiting validation**. Not verifiable by the reviewer. |

UI rows from the template (phone at 375px and desktop, keyboard and focus, signed-out access, another student's data)
don't apply: there is no app UI and no student data. They are replaced by items 6 and 7 (untrusted commenter,
wrong issue) and item 11 (no content in logs). A student-tester run isn't meaningful for a workflow-only change. The
loop may skip it, and the reviewer won't block on a missing tester report.

## Safeguards (AGENTS.md)

- **Secrets server-side:** `SLACK_BOT_TOKEN` stays in GitHub secrets and is used only by the script that is checked
  out from `main`. The `issue_comment` trigger uses the default-branch workflow (items 12 and 13).
- **No student message content in logs:** no student data is involved. Comment bodies are also kept out of logs
  (item 11).
- **Ownership and RLS:** not applicable to the app. The equivalent here is the trusted-author check (item 6) and the
  bot-only channel marker (item 9).
- **Reserve → call → reconcile:** not applicable, because no billable model calls are made.
- **No silent model substitution or invented citations:** not applicable.
- **Payments disabled:** not touched.
- **Config in `config/`:** not applicable. Slack IDs live in the workflow `env:`, as they already do. No new IDs
  are hardcoded in the script.
- **Agents never post to Slack:** preserved. Only the GitHub workflow posts (item 16).

## Human review needed

- `.github/workflows/feature-channels.yml` and `scripts/feature-channels.mjs`: **HUMAN REVIEW REQUIRED.** These
  change a workflow that holds the Slack bot token, and they add a new event that lets text from a GitHub comment
  reach Slack and mention Noah and Jake. Earlier Slack workflow changes (#119, #123, #124) were treated as needs-human.
  This PR gets the `needs-human` label and no auto-merge, and Noah or Jake approves it.
- No auth, sign-up, billing, migration or live paid model call is touched.

## Rounds

<!-- Append each round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-21 — commit 8785c0c (base origin/main 824c0d8)

**Verdict: PASS — HUMAN REVIEW REQUIRED** (`.github/workflows/feature-channels.yml`, `scripts/feature-channels.mjs`:
a workflow holding `SLACK_BOT_TOKEN` gains a new event that carries GitHub comment text into Slack and mentions
Noah and Jake). Label `needs-human`, no auto-merge; Noah or Jake approves.

**Scope.** `git diff --stat origin/main...HEAD`: the workflow, `scripts/feature-channels.mjs`, its test file,
`AGENTS.md` (one line) and this review file. No harness, sample event file, log, dependency or new env name. Met.

**Checklist**

1. Met. `OWNER_QUESTION` is one exported HTML-comment constant; `isOwnerQuestion` compares the trimmed first
   non-blank line (CRLF and leading whitespace tolerated). Test "counts the marker only as the first non-blank line"
   covers line 3, `> ` quote, bold heading and null.
2. Met. `run: owner questions` "posts one message to the saved channel…": exactly one Slack call, to `CFEAT`.
3. Met. Mentions are built from `SLACK_FEATURE_MEMBERS`, filtered by `^U[A-Z0-9]+$`; title via `oneLine`, issue
   link, comment link, marker removed. Test asserts exactly two `<@`, invalid IDs dropped.
4. Met. 20 lines / 1,500 characters, then `> …` and "Full question on GitHub". Capping happens before escaping, so
   no entity is cut; worst case after escaping stays far under Slack's limit.
5. Met. Excerpt goes through the existing `slackEscape` (no new escaper); every listed token arrives escaped, no
   `<!` survives, exactly two `<@`. The existing `post()` sends `unfurl_links: false`, `unfurl_media: false` and
   no `link_names`; the run test asserts all three.
6. Met. `trustedAuthor` needs `user.type === "User"` and OWNER/MEMBER/COLLABORATOR. Tests for NONE, CONTRIBUTOR,
   `github-actions[bot]`, and an OWNER-associated `vercel[bot]` make zero Slack calls and log "skipped".
7. Met. Event `issue.pull_request` skips; then the issue is re-fetched and label, state and `pull_request` are
   re-checked. Tests for each make zero Slack calls and assert the fetch happened.
8. Met. No-marker and `edited` tests make zero Slack calls.
9. Met. Reuses `c.savedChannel` / `channelFromComments` (github-actions only); forged-marker test posts to the real
   channel.
10. Met. `ok: false` rejects with `CFEAT failed: not_in_channel`, one `chat.postMessage` call; missing channel
    throws "no saved Slack channel" with zero Slack calls. No retry loop (`cancel-in-progress: false`, no re-run).
11. Met. Every new `console.log`/`throw` uses only comment ID, issue number, channel ID, action and Slack error.
    Tests spy on `console.log`/`console.error` and error messages for a distinctive body string.
12. Met. `issue_comment` runs the default-branch workflow file; checkout stays `ref: main`,
    `persist-credentials: false`; header comment added. The body appears only in the job-level `if:`
    (`contains(github.event.comment.body, …)`), which is evaluated by the runner service, never in a `run:` step;
    the script reads it from `GITHUB_EVENT_PATH`.
13. Met. Parsed the YAML (Python `yaml.safe_load`): the `if:` is a valid expression; `contains` on the body is a
    substring test (case-insensitive, a superset of the script's exact check), `issue.labels.*.name` is an array
    filter so `contains` is an exact element match, and the job also requires `user.type == 'User'` and a trusted
    `author_association` via `fromJSON`. Unrelated comments start a run whose job is skipped, so no secret is
    issued. The `issues` branch is unconditional as before and the `pull_request` branch keeps the same-repo check.
14. Met. Group is `feature-channels-comment-<comment id>` for `issue_comment`, so a question never shares a group
    with issue or PR runs. This also stops the many skipped comment runs on PRs from displacing a pending
    `pull_request` run for the same number. For other events the expression falls through to the old value.
15. Met. `permissions:` unchanged.
16. Met. Single-hunk AGENTS.md edit; marker string matches the constant; "Agents never post to Slack themselves"
    is untouched and still true.
17. Met. The test diff has no removed lines apart from the import line extended additively; all 44 tests in the
    file pass. `run()` dispatch for `issues` and `pull_request` is unchanged.
18. Met. Results below.
19. Met (see Scope).
20. Not verifiable here: needs a real Slack post after merge. Must be recorded in the handoff "Next action" as
    **awaiting validation**.

**Safeguards.** Token stays in secrets and is issued only to qualifying runs (met). No comment text in logs (met).
Trusted-author and bot-only channel marker checks stand in for ownership (met). Billing, models, citations,
payments, `config/`: not touched. Agents still never post to Slack (met).

**Student tester.** Skipped by agreement in round 0 (no UI); not blocking.

**Problems.** None blocking. Suggestions, not required:
- `scripts/feature-channels.mjs:158` — `text.slice(0, 1500)` can split a surrogate pair (emoji) at the cut —
  cosmetic only; `Array.from(text).slice(...)` would avoid it if anyone cares.
- `.github/workflows/feature-channels.yml:20` — every issue or PR comment in the repo now creates a (skipped) run
  in the Actions tab. Expected and harmless; mention it in the PR description so Noah and Jake aren't surprised.
- Handoff must note the gap for standalone sessions without a feature channel (out of scope, per round 0).

**Checks run by the reviewer** (provider, Supabase and Slack variables unset, `LIVE_MODELS=off`, no Slack call):
- `npx vitest run scripts/feature-channels.test.mjs`: 1 file, 44 tests passed.
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 215 files, 2568 tests passed.
- `npm run build`: exit 0.

HUMAN REVIEW REQUIRED: `.github/workflows/feature-channels.yml`, `scripts/feature-channels.mjs`.
