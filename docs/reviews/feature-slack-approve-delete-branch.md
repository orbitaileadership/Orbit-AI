# Review: feature/slack-approve-delete-branch

Built on `claude/keen-clarke-2ynlvr` (session constraint). Standalone PR, no feature issue.

## Problem

The repository has "Automatically delete head branches" on, but GitHub does not run it for merges made with
`GITHUB_TOKEN`. Every PR merged by the `Slack approvals` workflow (`scripts/slack-approve.mjs`, as
github-actions[bot]) kept its branch on GitHub (#135, #159, #164, #175, #177), while auto-merged PRs were cleaned up.

## Done checklist (round 0)

- [ ] `merge()` deletes the PR's head branch with `DELETE /repos/{repo}/git/refs/heads/{ref}` only after the merge
      PUT returned OK (a failed merge throws before the delete is reached).
- [ ] Each path segment of the ref is URL-encoded (refs contain `/`).
- [ ] The decision is a small exported pure function, `branchToDelete(pr, repo)`: null for a fork PR
      (`pr.head.repo.full_name !== repo`), for `main`, for the repo's default branch and for a missing ref.
- [ ] 404 and 422 from the DELETE are treated as already gone and are quiet.
- [ ] Any other failure (HTTP status or no response) logs only PR number, ref and HTTP status; it never throws and
      never changes the merge result, the failure count or the rest of the run.
- [ ] `.github/workflows/slack-approve.yml`: permissions unchanged (`contents: write` already there); one comment
      line explains why the script deletes the branch.
- [ ] Tests in `scripts/slack-approve.test.mjs` with mocked `fetch` (no real Slack or GitHub): one DELETE to the
      encoded ref after a merge; no DELETE for a fork PR, `main`, or a failed merge; 404/422 quiet; 500 logged and
      the run still completes. Existing tests unmodified (only the import line gains `branchToDelete` and `run`).
- [ ] Docs: AGENTS.md "Features" step 5 already says GitHub deletes remote branches when each PR merges; this change
      makes that true for Slack-approved merges too, so no doc change. `docs/code_review.md` has nothing on it.
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass with provider and Supabase variables
      unset and `LIVE_MODELS=off`.
- [ ] No student data, secrets, model calls, auth, billing or migrations touched.

## Risk

The Slack approvals workflow is the merge path for `needs-human` PRs. This change only adds a step after a
successful merge and cannot block or undo a merge. It is not under "Needs a human" in `docs/code_review.md`
(no lib/auth, proxy.ts, billing, economics, migrations or paid calls). Rollback: revert the commit; branches simply
stop being deleted again.

Not verified: a real run against GitHub. The first Slack-approved merge after this lands should show
`PR #N: deleted branch <ref>.` in the workflow log, and the branch should be gone on GitHub.

## Verdict

PASS with HUMAN REVIEW REQUIRED (round 1). See Rounds.

## Rounds

### Round 1 — 2026-12-23 — commit a538221

**Verdict: PASS. HUMAN REVIEW REQUIRED** for `.github/workflows/slack-approve.yml` and `scripts/slack-approve.mjs`:
this is the workflow that holds the Slack token and merges `needs-human` PRs, and earlier Slack workflow changes were
treated as needing a human. Nothing under "Needs a human" in docs/code_review.md (lib/auth, proxy.ts, billing,
economics, migrations, paid calls) is touched.

Scope: `git diff --stat origin/main...HEAD` lists 4 files: the workflow (1 comment line), the script (+35), its test
(+101, import line changed) and this review file. No harnesses, screenshots, logs, configs or dependencies.

Checklist:
1. Met. `merge()` calls `deleteBranch` only after `github(PUT .../merge)` resolves; `github()` throws on any non-OK
   status, so a failed merge never reaches the delete (scripts/slack-approve.mjs:215-221; test "does not delete when
   the merge fails", which also checks the run still reports the failure).
2. Met. Each `/`-separated segment goes through `encodeURIComponent` (line 201); test checks
   `feature/120-course drive#1` becomes `feature/120-course%20drive%231`. Git ref rules forbid `.`/`..` components,
   so URL dot-segment normalization cannot redirect the path.
3. Met. `branchToDelete` is exported and pure; null for fork (`head.repo.full_name !== repo`, including a deleted
   fork with `repo: null`), `main`, the base repo's default branch and a missing ref (unit tests).
4. Met. 404/422 are silent (parameterized test asserts no "delet" log line).
5. Met. Other statuses log `PR #N`, ref and `HTTP <status>` only; network errors log "(no response)" without the
   error message. The whole fetch is in try/catch, nothing after it can throw, and `failures` is untouched (test: 500
   logged with the exact line, `run` resolves).
6. Met. Permissions block unchanged (`contents: write` already present); one comment line added.
7. Met. Mocked `fetch` only (Slack and GitHub hosts, throws on anything else); existing tests unmodified, only the
   import line gains `afterEach`, `vi`, `branchToDelete`, `run`.
8. Met. No doc change needed; AGENTS.md "Features" step 5 already states the intended behaviour.
9. Met, see Checks.
10. Met. No student data, model calls, auth, billing or migrations.

Safeguards: tokens only in the Authorization header, never logged; no comment text or Slack message text logged
(the log line uses only PR number, branch name and status). Payments, RLS, reserve/reconcile, model routing: not
applicable. Student-tester phone/desktop: not applicable (no UI).

Exact-ref check: the deleted ref comes from the same PR object that was just merged. Both merge paths pin the merge
SHA (`pr.head.sha` after `decide` checked no push since the Slack post, or the request's pinned `post.sha` after
`decidePinned` checked it equals the head). If the branch moves between the PR read and the merge, GitHub rejects the
PUT (409, head modified), `github()` throws and no DELETE is sent. A deleted-and-recreated branch would show up as a
new head SHA on the PR and fail the same way.

Suggestions (not blocking):
- scripts/slack-approve.mjs:200-212 — the DELETE is unconditional, so a commit pushed to the branch in the short gap
  between the merge response and the DELETE (after the comment POST) would leave the branch and be unreachable on
  GitHub. GitHub's own auto-delete has the same behaviour and the pusher keeps the commit locally; acceptable.
- Not verifiable here: whether GitHub retargets open PRs whose base is the deleted branch when the delete comes from
  the refs API (it does for its own auto-delete). Agent PRs start from main, so stacked PRs are rare; a human may
  want to confirm on the first real run.
- Not verified: a real run against GitHub (first Slack-approved merge should log `PR #N: deleted branch <ref>.`).

Checks run (provider and Supabase variables unset, `LIVE_MODELS=off`):
- `npx vitest run scripts/slack-approve.test.mjs`: 1 file, 37 tests passed.
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 256 files, 3211 tests passed.
- `npm run build`: exit 0.
