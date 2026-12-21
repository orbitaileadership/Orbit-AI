# Task handoff — Orbit-only app (#146)

- Date / owner: updated December 21, 2026 / Noah (feature session builds it)
- Status: PR 1 (plan) merged as #149, PR 2 (new look) merged as #150. PR 3 (Orbit by default, simpler chat screen) on `feature/146-orbit-only-3`: reviewer round 1 asked for 6 fixes, all made and merged with main (#151); waiting for the tester's retest and reviewer round 2. PRs 4a–11 not started
- Task and acceptance criteria: issue #146. Checklists: [PR 1](../reviews/feature-146-orbit-only-1.md), [PR 2](../reviews/feature-146-orbit-only-2.md), [PR 3](../reviews/feature-146-orbit-only-3.md)
- Repository / branch / exact commit or PR: PR 3 is `feature/146-orbit-only-3`, not pushed yet. PR 2 was `feature/146-orbit-only-2` (reviewed at `d85c629`). Find either with `gh pr list --head <branch> --state all`
- Working tree: clean after this commit
- What changed and why (brief):
  - PR 1: [docs/ORBIT_TOOLS_PLAN.md](../ORBIT_TOOLS_PLAN.md), the plan for moving every tool into Orbit before the four AIs are removed
  - PR 2: no student text under 16px, black and white colours with a blue accent, and a fixed Orbit graphic that matches the logo
  - PR 3: Orbit opens by default; its screen has one message box, one Tools button (Add files, the chosen course, Thinking level) and short plain sentences; errors show above the message box
- Important decisions and their approval source: see "Decisions" below
- Relevant source files / documents / service records: `app/globals.css`, `app/design-tokens.test.ts`, `components/orbit-hero.tsx`, and the files cited in the plan
- Checks actually run and results; distinguish synthetic/local from live: see "Checks" below. No live model calls
- Database state: no migration. None needed for PRs 2–10
- Release state: PR 3 not deployed and not pushed. Merging to main deploys it
- Known risks or unverified behavior:
  - PR 3: checked only locally with demo replies (`LIVE_MODELS` off) and synthetic accounts; not on staging or real phones
  - PR 2: not tried on real phones, with live-model flashcards or with connected accounts. The dangerous folder action button was checked with a test button, not the real card
  - Plan: costs are estimates. Answer quality with tools, real costs, the Google key and the Wolfram price are untested
- Rollback/recovery: revert the PR. No data is affected
- Next action and owner:
  - Feature session: tester retests PR 3's six fixes, then reviewer round 2, then open the PR
  - #145 (student audit): signed in, `/chat` is a 404, because the app lives at `/` and `/chat` only redirects when signed out. Pre-existing, not PR 3; found by PR 3's tester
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

PR 3 review round 1 fixes (feature session, following the reviewer's decisions; Noah or Jake can overrule):

1. A file chip's hidden screen-reader status no longer makes the page taller than the screen: the chip is now `relative` (`components/file-chip.tsx`). This is the one change shared with the four chats; it only contains that hidden text.
2. The Tools menu measures itself and the space below the chat header (and inside the empty screen's scroll area), then opens upward if it fits, else downward if it fits, else toward the bigger side and scrolls inside. It never sits under the header (`placeMenu` in `components/orbit-tools.tsx`).
3. With Orbit switched off, the message says where the other AIs are: the icons at the top on a phone and the bar on the left on a computer.
4. A second tap or click within 400 ms of opening Tools is ignored, so a double tap leaves it open. Keyboard Enter/Space and a later single tap still toggle.
5. File messages use plain words: "Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok." and "A file is still being read. Send once it shows Ready." The chip itself still says "Indexing…" in every chat; that shared label is left for PR 10.
6. Choosing a course in Orbit's sidebar keeps the attached files (Orbit uploads aren't tied to a course). New chat and opening a saved chat still clear them, and choosing a course still clears typed text, as before.
- Also: the course row and thinking text in the Tools menu are marked as static text for screen readers, Remove is labelled with the course name, and the thinking label uses a unique id.

## Left for later

| Item | Where |
|---|---|
| Layout clean-up, "Failed to fetch" message, send error off screen on short phones | PR 3 (fixed, round 1 changes made; waiting for retest and review) |
| File chip says "Indexing…" while a file is read (shared by all chats) | PR 10 |
| Signed-in `/chat` is a 404 (app lives at `/`) | #145 |
| Phone month view shows two letters per event, green course colours | PR 4 |
| Weak grey text in the old AI themes (about 3.1 to 3.6 in light) | PR 10 |
| Two small sizes in `app/signup/registration-form.tsx`, one in `components/auth-ui.tsx` (10–11px) | PR 11, needs human review |
| Chat "…" menu cut off in the sidebar | #145, CHAT-3 |

## Checks

PR 3, round 1 fixes, run locally on December 21, 2026 after merging main (#151), live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 162 files, 1,606 tests passed. 9 more are expected failures from #145's bug audit (PR 3's own `it.fails` is now a passing test)
- Tester: 4 bugs in round 1 plus one pre-existing (files cleared on choosing a course), all fixed; retest pending ([report](../reviews/feature-146-orbit-only-3-tester.md))
- Reviewer: changes requested in round 1 (6 items, all fixed); round 2 pending

PR 2, run locally on December 20, 2026 at `d85c629`, live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 158 files, 1,575 tests passed. 9 more are expected failures from #145's bug audit
- Tester: 12 bugs in round 1. The 9 assigned to this PR are fixed and retested; 3 are in the table above. No new bugs in round 2 ([report](../reviews/feature-146-orbit-only-2-tester.md))
- Reviewer: changes requested in round 1 (2 small fixes), PASS in round 2

PR 1, run locally on December 19, 2026:

- Lint, typecheck and build passed. `npm test`: 156 files, 1,558 tests passed, 9 expected failures
- Tester's fact check: 15 problems found and fixed ([report](../reviews/feature-146-orbit-only-1-tester.md))
- Reviewer: changes requested in round 1 (8 problems, all fixed), PASS in round 2
