# Task handoff — Orbit-only app (#146)

- Date / owner: December 19, 2026 / Noah (feature session builds it)
- Status: PR 1 (written plan) passed review, PR open with auto-merge. PRs 2–11 not started
- Task and acceptance criteria: issue #146. PR 1's checklist is in [docs/reviews/feature-146-orbit-only-1.md](../reviews/feature-146-orbit-only-1.md)
- Repository / branch / exact commit or PR: `feature/146-orbit-only-1`, up to date with main at `0a909c8`. Find the PR with `gh pr list --head feature/146-orbit-only-1 --state all`
- Working tree: clean after this commit
- What changed and why (brief): added [docs/ORBIT_TOOLS_PLAN.md](../ORBIT_TOOLS_PLAN.md), the plan for moving every tool into Orbit before the four AIs are removed. Documentation only
- Important decisions and their approval source: the plan recommends (1) one AI per tool question, (2) sharing the existing chat engine through `lib/chat/turn.ts`, (3) no change to any limit, price or model ID, and (4) no migrations. These are recommendations until the plan PR merges
- Relevant source files / documents / service records: the plan cites them by file and line
- Checks actually run and results; distinguish synthetic/local from live: see "Checks" below. No live model calls
- Database state: no migration, and none needed for PRs 6–10
- Release state: not deployed. No change to the app
- Known risks or unverified behavior: costs are estimates. Answer quality with tools, real costs, the Google key and the Wolfram price are untested. Line numbers match `eec22b8` and will drift
- Rollback/recovery: revert the PR
- Next action and owner:
  - Feature session: post the decisions in section 14 of the plan on #146, then start PR 2
  - Noah: answer section 14 of the plan. Item 5 is needed before PR 6 is approved, the rest before PR 10
  - Later, outside feature PRs: add the approved plan to `docs/CURRENT_STATE.md` and `docs/DECISIONS.md`
- Authorization still needed: Noah or Jake approval for PRs 6–11

## Checks

Run locally on December 19, 2026, with live models off:

- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 156 files, 1,558 tests passed. 9 more are expected failures from #145's bug audit
- `npm run build`: passed
- Every file and line the plan cites was opened and exists, except files marked as new
- These four ran on the final plan, after merging main
- Tester's fact check: 15 problems found, all confirmed in the code and fixed ([report](../reviews/feature-146-orbit-only-1-tester.md))
- Reviewer, round 1: changes requested. All 8 problems and 4 suggestions were confirmed in the code and fixed in the plan. Round 2: PASS. Its two small suggestions are in the plan
