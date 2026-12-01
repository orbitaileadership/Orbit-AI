Settings → Usage now explains when rolling capacity frees up beneath each Daily, Weekly and Monthly bar: gradually over the next 24 hours, 7 days and 30 days. Students keep the precise next-release time when available, along with existing held-work, account and trial warnings.

## Changes

- Add short copy to the existing large `UsageMeter`, using its current typography and colors.
- Cover recovery periods, supplied/absent release times, unavailable states and entitlement warnings with rendering tests.
- Add synthetic usage-access regressions and an isolated browser harness importing the actual Settings components/CSS. No production route, dependency or server/accounting behavior changes.

## Validation

- Reviewer **PASS** for `9653624`: [review checklist and evidence](https://github.com/orbitaileadership/Orbit-AI/blob/feature/usage-recovery-timing/docs/reviews/feature-usage-recovery-timing.md). Independent focused checks: 15 tests passed.
- Student tester: **No bugs found**. Nine synthetic scenarios passed at 375×812 and 1280×800, including failed fetch → retry, keyboard disclosure, scrolling and no horizontal overflow. [Student tester report](https://github.com/orbitaileadership/Orbit-AI/blob/feature/usage-recovery-timing/docs/reviews/feature-usage-recovery-timing-student-tester.md).
- Final post-PASS `npm run lint`: PASS.
- Final post-PASS `npm run typecheck`: PASS.
- Final post-PASS `npm test`: PASS, 113 files / 993 tests.
- Final post-PASS `npm run build`: PASS, 43/43 static pages generated.

Checks use a clean source export with lockfile-installed dependencies because the original workspace contains unrelated ignored nested worktrees. Existing sandbox-only helper permission/network errors and extraction/export timeouts passed when the exact suite ran with escalation. Root dependencies were restored; package files did not change. Build warnings concerned an existing font fallback and nested-lockfile root inference.

## Review and release

No HUMAN REVIEW REQUIRED paths are touched. No shared database changes, paid calls or billing activation. Real signed-in staging and live two-account/RLS browser behavior remain unverified; access regression evidence is mocked/synthetic. This task ends with an open PR; merging and deployment are separate later actions.

Rollback: revert the feature commits; no schema or data rollback is needed.

🤖 Generated with Codex
