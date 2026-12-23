HUMAN REVIEW REQUIRED: touches `.github/workflows/slack-approve.yml` and `scripts/slack-approve.mjs`, the workflow that holds the Slack token and merges `needs-human` PRs.

Standalone change, not part of a feature.

## Why

The owner wants every merged feature branch deleted automatically. The repo has "Automatically delete head branches" on, and auto-merged PRs are cleaned up, but PRs merged by the `Slack approvals` workflow (as `github-actions[bot]`, with `GITHUB_TOKEN`) kept their branches: #135, #159, #164, #175, #177 and more were all left on GitHub.

## What changed

- `scripts/slack-approve.mjs`: after the merge `PUT` succeeds, `merge()` deletes the PR's head branch with `DELETE /repos/{repo}/git/refs/heads/{ref}`, each path segment URL-encoded.
  - `branchToDelete(pr, repo)` (exported, pure) returns nothing for a fork's branch, `main`, the repo's default branch or a missing ref.
  - A failed merge throws before the delete, so nothing is deleted.
  - 404 or 422 counts as already deleted. Any other failure logs only the PR number, branch and HTTP status; it never throws or changes the merge result.
- `.github/workflows/slack-approve.yml`: one comment line explaining why. Permissions unchanged (`contents: write` was already there).

## Tests and checks

- 8 new tests in `scripts/slack-approve.test.mjs` (29 → 37), all with Slack and GitHub faked: the ref rules, exactly one encoded DELETE after a merge, none for a fork, `main` or a failed merge, quiet 404/422, and a logged 500 that doesn't stop the run. Existing tests unmodified.
- `npm run lint`, `npm run typecheck`, `npm test` (256 files, 3211 tests) and `npm run build` pass.
- Reviewer: PASS with HUMAN REVIEW REQUIRED.

## Not verified

No real run against GitHub yet. After the next Slack-approved merge (this PR's own merge is the first), the workflow log should show `PR #N: deleted branch <ref>.` and the branch should be gone.

Rollback: revert this PR.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGe7auxqmeSUXN8mMh
