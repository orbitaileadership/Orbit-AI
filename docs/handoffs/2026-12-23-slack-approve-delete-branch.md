# Slack approvals deletes the merged branch

- Date: 2026-12-23
- Status: PR open with `needs-human`, waiting for Noah or Jake's Slack approval. Not yet run against real GitHub.
- Goal: every merged PR's branch is deleted on GitHub. The repo's "Automatically delete head branches" setting is on, but
  it doesn't fire for merges the `Slack approvals` workflow makes with `GITHUB_TOKEN`, so every Slack-approved PR left
  its branch behind (#135, #159, #164, #175, #177 and others).
- Change: `scripts/slack-approve.mjs` deletes the merged PR's head branch right after a successful merge
  (`branchToDelete`, `deleteBranch`). Never `main`, the default branch or a fork's branch; never after a failed merge.
  404/422 count as already gone; other failures log PR, branch and status only and never affect the merge.
  `.github/workflows/slack-approve.yml`: one comment line, permissions unchanged.
- Checks: `scripts/slack-approve.test.mjs` 37/37; lint, typecheck, `npm test` (256 files, 3211 tests) and build pass.
  Reviewer: PASS with HUMAN REVIEW REQUIRED (`docs/reviews/feature-slack-approve-delete-branch.md`).
- Rollback: revert the squash commit.
- Next action and owner:
  - After the next Slack-approved merge, check the workflow log shows `PR #N: deleted branch <ref>.` and the branch is
    gone. Owner: dispatcher session or Noah.
  - Branches already left behind were deleted by hand by the owner on 2026-12-23.
  - Reviewer suggestions, not blocking: the delete isn't pinned to the merged commit (same as GitHub's own
    auto-delete); unverified whether GitHub retargets open PRs stacked on a branch deleted through the API.
- Authorization still needed: Noah or Jake's Slack approval.
