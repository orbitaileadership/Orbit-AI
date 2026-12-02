Part of #114

Adds the disabled foundations for adaptive Orbit so later PRs can choose proportional work while preserving today's four-vote experience. Students see no change from this PR; no adaptive model call or route is enabled.

## Changes

- `config/orbit.ts` declares the default-off adaptive flag, approved graph/call/time/token/estimated-reservation limits and server-owned candidate priors using existing registry IDs and prices.
- Pure plan validation accepts unsplit requests and bounded dependency graphs, checks owned context/evidence references, freezes parsed proposals and rejects malformed graphs or injected model/budget/policy fields.
- Pure selection filters configured capabilities, eligibility/availability and explicit reasoning support before ranking. Auto effort is disclosed; explicit Low/Medium/High is preserved or rejected. Configured priors are not measured quality evidence.
- Distinct versioned public activity contracts retain actual model/effort/status/duration and fixed reason codes, reject private/free-text fields and unsupported completeness claims, and preserve successful same-task recovery history. Existing ballot metadata/readers remain unchanged.

## Validation

- `npm run lint` and `npm run typecheck`: passed.
- `npm test`: 1,114 tests across 119 files passed outside the sandbox; existing helper tests require localhost and junction access. No live providers were called.
- `npm run build -- --webpack`: passed, 43 pages; this is the existing hosted CI build command.
- Default `npm run build`: did not pass locally. Sandbox execution could not fetch existing Google Fonts; the elevated retry hit a Turbopack CSS worker panic on unchanged `course-workspace-revamp.css` (Node exited before connection, exit 0). No application/configuration workaround was added.
- Student tester: 142 focused tests passed; initial completeness/direct-path defects and a skipped-task variant were fixed with regressions. No open bugs. Reviewer independently passed 150 focused tests.
- Phone 375×812, desktop 1280×800 and keyboard/network screen checks: not applicable to this pure-module PR; no adaptive UI or route is wired. Existing mocked access, ownership, cancellation, partial-answer and attachment regressions pass. These checks do not establish live RLS or signed-in browser behavior.
- `git diff --check` and scoped import/diff inspection passed. No dependencies, migrations, temporary harnesses or shared-state documentation changes.

Reviewer verdict: **PASS**, [review](feature-114-adaptive-orbit-1.md). [Student report](feature-114-adaptive-orbit-1-tester.md). No HUMAN REVIEW REQUIRED execution path is changed in PR 1. Safe auto-merge follows required hosted checks.

## Remaining evidence and rollback

Adaptive dispatch, accounting admission/settlement, context transfer, UI and evaluation belong to later PRs. Live quality, provider availability and production behavior remain unverified. The next accounting PR requires independent second-model review and human approval. Activation and paid evaluation need separate authorization; adaptive remains default-off.

Revert this PR to remove the unused foundations; no database rollback is required.

🤖 Generated with Codex
