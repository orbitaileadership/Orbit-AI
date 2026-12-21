# Task handoff — Orbit-only app (#146)

- Date / owner: updated December 20, 2026 / Noah (feature session builds it)
- Status: PR 1 (plan) merged as #149, PR 2 (new look) merged as #150. PR 3 (Orbit by default, simpler chat screen) built on `feature/146-orbit-only-3`, waiting for tester and reviewer. PRs 4a–11 not started
- Task and acceptance criteria: issue #146. Checklists: [PR 1](../reviews/feature-146-orbit-only-1.md), [PR 2](../reviews/feature-146-orbit-only-2.md)
- Repository / branch / exact commit or PR: PR 2 is `feature/146-orbit-only-2`; reviewed code at `d85c629`, up to date with main at `138d784`. Find it with `gh pr list --head feature/146-orbit-only-2 --state all`
- Working tree: clean after this commit
- What changed and why (brief):
  - PR 1: [docs/ORBIT_TOOLS_PLAN.md](../ORBIT_TOOLS_PLAN.md), the plan for moving every tool into Orbit before the four AIs are removed
  - PR 2: no student text under 16px, black and white colours with a blue accent, and a fixed Orbit graphic that matches the logo
- Important decisions and their approval source: see "Decisions" below
- Relevant source files / documents / service records: `app/globals.css`, `app/design-tokens.test.ts`, `components/orbit-hero.tsx`, and the files cited in the plan
- Checks actually run and results; distinguish synthetic/local from live: see "Checks" below. No live model calls
- Database state: no migration. None needed for PRs 2–10
- Release state: PR 2 not deployed. Merging to main deploys it
- Known risks or unverified behavior:
  - PR 2: not tried on real phones, with live-model flashcards or with connected accounts. The dangerous folder action button was checked with a test button, not the real card
  - Plan: costs are estimates. Answer quality with tools, real costs, the Google key and the Wolfram price are untested
- Rollback/recovery: revert the PR. No data is affected
- Next action and owner:
  - Feature session: start PR 3 once PR 2 merges
  - Noah: answer section 14 of the plan. Item 5 is needed before PR 6 is approved, the rest before PR 10
  - Later, outside feature PRs: add the approved plan and the 16px minimum to `docs/CURRENT_STATE.md` and `docs/DECISIONS.md`
- Authorization still needed: Noah or Jake approval for PRs 6–11

## Why the Orbit graphic looked broken (PR 2)

It was allowed to shrink inside a column layout. Everything in it is absolutely positioned, so nothing held its height open. At 375×600 it measured 168×106, and at 1280×500 only 168×2. The logos then sat outside its box and the scroll area cut them off. It now never shrinks, every logo stays inside its box through a full turn, and short windows scroll to the top.

## Decisions

PR 1 recommends (1) one AI per tool question, (2) sharing the existing chat engine through `lib/chat/turn.ts`, (3) no change to any limit, price or model ID, and (4) no migrations.

PR 2 (feature session; Noah or Jake can overrule):

- `text-xs` and `text-sm` are now 16px, so no class names had to change.
- The Small text setting is gone, because it would go under 16px. A saved "small" loads as Medium.
- Course badges count as text and must be 16px. This overrules the first checklist. File tiles show an icon instead of letters.
- The four AIs keep their own chat colours until PR 10 removes them.
- `app/design-tokens.test.ts` fails if small text or weak default colours come back.

PR 3 (feature session; Noah or Jake can overrule):

- Orbit always opens first, even when the browser last saved one of the four AIs. That AI's chat still loads behind Orbit and is one tap away in the rail or switcher. Course launches that name a separate AI still open it. The rule is `app/chat/start-app.ts`.
- Orbit's Tools button is its own small component (`components/orbit-tools.tsx`) rather than a changed `components/tools-menu.tsx`, so the four separate chats are untouched until PR 10 removes them. It holds Add files, the chosen course (removable only before a chat is saved, as today) and Thinking level (Auto, Low, Medium, High; Medium by default).
- Errors now show just above the message box on both the empty screen and in a chat, so short phones see them. A lost connection never shows the browser's "Failed to fetch".

## Left for later

| Item | Where |
|---|---|
| Layout clean-up, "Failed to fetch" message, send error off screen on short phones | PR 3 (built, being tested) |
| Phone month view shows two letters per event, green course colours | PR 4 |
| Weak grey text in the old AI themes (about 3.1 to 3.6 in light) | PR 10 |
| Two small sizes in `app/signup/registration-form.tsx`, one in `components/auth-ui.tsx` (10–11px) | PR 11, needs human review |
| Chat "…" menu cut off in the sidebar | #145, CHAT-3 |

## Checks

PR 2, run locally on December 20, 2026 at `d85c629`, live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 158 files, 1,575 tests passed. 9 more are expected failures from #145's bug audit
- Tester: 12 bugs in round 1. The 9 assigned to this PR are fixed and retested; 3 are in the table above. No new bugs in round 2 ([report](../reviews/feature-146-orbit-only-2-tester.md))
- Reviewer: changes requested in round 1 (2 small fixes), PASS in round 2

PR 1, run locally on December 19, 2026:

- Lint, typecheck and build passed. `npm test`: 156 files, 1,558 tests passed, 9 expected failures
- Tester's fact check: 15 problems found and fixed ([report](../reviews/feature-146-orbit-only-1-tester.md))
- Reviewer: changes requested in round 1 (8 problems, all fixed), PASS in round 2
