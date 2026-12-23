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

Pending reviewer.
