# Task handoff — Orbit-only app (#146)

- Date / owner: updated December 21, 2026 / Noah (feature session builds it)
- Status: PR 1 (written plan) merged as #149. PR 2 (new look) merged as #150. PR 3 in progress in another worktree. PR 4a (courses, quizzes, calendar) on `feature/146-orbit-only-4a`: round 1 changes requested, fixes built, waiting for the tester and reviewer; not pushed. PR description draft: [PR 4a](../reviews/feature-146-orbit-only-4a-pr.md). PRs 4b–11 not started
- Task and acceptance criteria: issue #146. Checklists: [PR 1](../reviews/feature-146-orbit-only-1.md), [PR 2](../reviews/feature-146-orbit-only-2.md)
- Repository / branch / exact commit or PR: PR 2 is `feature/146-orbit-only-2`; reviewed code at `d85c629`, up to date with main at `138d784`. Find it with `gh pr list --head feature/146-orbit-only-2 --state all`
- Working tree: clean after this commit
- What changed and why (brief):
  - PR 1: [docs/ORBIT_TOOLS_PLAN.md](../ORBIT_TOOLS_PLAN.md), the plan for moving every tool into Orbit before the four AIs are removed
  - PR 2: no student text under 16px, black and white colours with a blue accent, and a fixed Orbit graphic that matches the logo
  - PR 4a: one New course button, course tabs Overview / Assignments / Quiz / Details that fit on a phone, a phone month view with dots and a count per day and a day list with full titles, course colours only on calendar events, calendar connect/export in a closed section, and fixes for #145 COURSE-2, COURSE-4 and COURSE-8. Checklist: [PR 4a](../reviews/feature-146-orbit-only-4a.md)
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

PR 4a (feature session; Noah or Jake can overrule):

- The one New course button stays in the course sidebar, so `components/settings-dialog.tsx` ('Create one with "New course" in the sidebar') stays true. On phone it shows above the hub pages (Dashboard, Calendar, All courses) with the drawer closed; on a course page it is in the drawer.
- Tab ids changed with their labels (`Overview`, `Assignments`, `Quiz`, `Details`). They live only in `components/course-workspace.tsx` and `components/course-hub.tsx`; `app/chat/chat-app.tsx` is untouched.
- The Assignments tab's heading and buttons say "Assignments" ("Manage assignments", "Search assignments") instead of "Graded sections".
- Calendar connect (Google, Outlook / Teams) and `.ics` export moved into a closed "Connect or export" section. Saved quiz "Open" became a secondary button so Start is the one main action on Quiz.
- The "Coming up" dashboard panel's top line uses `--line-strong` instead of a chart colour, to keep the page black, white and blue.
- Confirm checks the draft in the browser first (`lib/courses/draft-check.ts`, same rules as the server for name, item titles and dates). The server check is unchanged.
- No new design tokens. Three raw hex colours in `components/course-workspace-revamp.css` were swapped for existing tokens.
- #145 COURSE-3 ("Failed to fetch") is partly fixed in 4a, though the first checklist listed it as out of scope. The tester hit it on 4a's own save paths and the audit already said "Fix: PR 4", so it is a small scope change the feature needs (AGENTS.md, Features step 7; reviewer agreed in round 1; noted on the issue). Course and calendar requests now share one message in `lib/courses/network.ts`, which archive and delete also use. Uploads and quizzes still show the raw error; they are listed in the audit.
- The disabled Connect Google and Connect Outlook buttons stay at 3.67:1 (light). WCAG 1.4.3 exempts text in inactive controls, they look disabled and carry a "not configured" title, and they were like this before 4a. The reviewer agreed.
- The revised-syllabus dialog offers "Edit course details instead" (opens Edit course for that course) in place of "Enter course manually instead", so updating a course can't start a second one.

## Left for later

| Item | Where |
|---|---|
| Layout clean-up, "Failed to fetch" message, send error off screen on short phones | PR 3 |
| "Failed to fetch" on uploads and quizzes (#145 COURSE-3, rest of it) | Later course PR |
| Course "…" menu has `role="menu"` without arrow keys | PR 4b or later |
| Phone month view shows two letters per event, green course colours | Fixed in PR 4a |
| Settings wording that points to "New course" | Check in PR 4b (still true after 4a) |
| Weak grey text in the old AI themes (about 3.1 to 3.6 in light) | PR 10 |
| Two small sizes in `app/signup/registration-form.tsx`, one in `components/auth-ui.tsx` (10–11px) | PR 11, needs human review |
| Chat "…" menu cut off in the sidebar | #145, CHAT-3 |

## Checks

PR 4a round 1 fixes, run locally on December 21, 2026, live models off (`safe-env.sh`):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 162 files, 1,615 tests passed. 9 more are expected failures from #145's bug audit
- Browser retest of the five tester bugs: not yet (student-tester)

PR 4a, run locally on December 21, 2026 before the tester and reviewer, live models off (shell variables removed with the scratch `safe-env.sh` wrapper):

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 161 files, 1,605 tests passed. 9 more are expected failures from #145's bug audit
- Browser checks at 375×812 and 1280×800: not yet (student-tester)

PR 2, run locally on December 20, 2026 at `d85c629`, live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 158 files, 1,575 tests passed. 9 more are expected failures from #145's bug audit
- Tester: 12 bugs in round 1. The 9 assigned to this PR are fixed and retested; 3 are in the table above. No new bugs in round 2 ([report](../reviews/feature-146-orbit-only-2-tester.md))
- Reviewer: changes requested in round 1 (2 small fixes), PASS in round 2

PR 1, run locally on December 19, 2026:

- Lint, typecheck and build passed. `npm test`: 156 files, 1,558 tests passed, 9 expected failures
- Tester's fact check: 15 problems found and fixed ([report](../reviews/feature-146-orbit-only-1-tester.md))
- Reviewer: changes requested in round 1 (8 problems, all fixed), PASS in round 2
