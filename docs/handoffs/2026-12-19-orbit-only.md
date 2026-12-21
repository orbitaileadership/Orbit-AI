# Task handoff — Orbit-only app (#146)

- Date / owner: updated December 21, 2026 / Noah (feature session builds it)
- Status: PR 1 (plan) merged as #149, PR 2 (new look) merged as #150. PR 3 (Orbit by default, simpler chat screen) on `feature/146-orbit-only-3`: reviewer round 1 asked for 6 fixes, all made; reviewer round 2 confirmed them and asked for 2 more (message box below the screen on short phones with a long course name, and a long word widening the page), both made and merged with main (#154, PR 5); waiting for the tester's retest and reviewer round 3. PR 5 merged as #154; see #146 for the other PRs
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
  - Feature session: tester retests PR 3's round 2 fixes at 375×600, 375×667, 375×812 and 1280×800, then reviewer round 3, then open the PR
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

PR 3 review round 2 fixes (feature session, following the reviewer's decisions; Noah or Jake can overrule):

1. On screens under 704 px tall (for example 375×600 and 375×667) the empty screen hides the Orbit graphic and tightens its margins, so the message box, Tools, Send and the disclosure line stay on screen with a long course name. Taller screens (375×812, 1280×800) look as before. Opening Tools moves focus to Add files without scrolling the page (`focus({ preventScroll: true })`), so the menu's measured place still fits.
2. The student's message bubble breaks one long word (`wrap-anywhere`, `USER_BUBBLE_CLASS` in `components/orbit-chat.tsx`), so a course item title with no spaces no longer makes the page wider than a phone. This was pre-existing, a #145-type find by the PR 4a tester, and is fixed in PR 3 under checklist 13.

## Left for later

| Item | Where |
|---|---|
| Layout clean-up, "Failed to fetch" message, send error off screen on short phones, message box off screen on short phones, long word widening the page | PR 3 (fixed in rounds 1 and 2; waiting for retest and review round 3) |
| File chip says "Indexing…" while a file is read (shared by all chats) | PR 10 |
| Signed-in `/chat` is a 404 (app lives at `/`) | #145 |
| Phone month view shows two letters per event, green course colours | PR 4 |
| Weak grey text in the old AI themes (about 3.1 to 3.6 in light) | PR 10 |
| Two small sizes in `app/signup/registration-form.tsx`, one in `components/auth-ui.tsx` (10–11px) | PR 11, needs human review |
| Chat "…" menu cut off in the sidebar | #145, CHAT-3 |

## Checks

PR 3, round 2 fixes, run locally on December 21, 2026 after merging main (#154), live models off:

- `npm run lint`, `npm run typecheck`, `npm run build`: passed
- `npm test`: 165 files, 1,645 tests passed, 8 expected failures from #145's bug audit
- Tester: retest of round 2 fixes pending
- Reviewer: changes requested in round 2 (2 items, both fixed); round 3 pending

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

## PR 5: new home page

- Branch `feature/146-orbit-only-5`, from main at `8f471f2`. Checklist: [feature-146-orbit-only-5.md](../reviews/feature-146-orbit-only-5.md). Status: reviewer PASS in round 2 (commit `3c6cc59`); merged with `origin/main` `90f7de4`; PR opened into main with auto-merge on (safe change, no `needs-human`)
- What changed: `components/landing-page.tsx` (headline "Four leading AIs. One $30 plan." from `ECONOMICS`, student-plan/CAD/not-open line, Orbit graphic, Orbit chat preview, three benefits limited to what Orbit does today, provider non-affiliation line), `components/pricing.tsx` (wording only; trial length from config; monthly usage stated), `docs/PUBLIC_LANDING.md` (dated note), new `components/landing-page.test.tsx`
- Decisions (feature session; Noah or Jake can overrule): the provider logo row under the hero is dropped, because the Orbit graphic already shows the four logos; providers are named in the sub-line and the disclaimer. The hero small print adds "Access is subject to availability" so it doesn't promise instant access
- Checks, run locally on December 21, 2026 after merging `origin/main` `90f7de4`, live models off (`safe-env.sh`): lint, typecheck, build passed; `npm test` 161 files, 1,620 passed, 8 expected failures
- Tester ([report](../reviews/feature-146-orbit-only-5-tester.md)): round 1 at `d3a5e05` found 2 minor bugs (phone tap targets under 44px on the logo and footer links; hero hidden at first with Settings → Motion "Reduced"), both fixed in fix round 1; round 2 at `636daac` found no bugs. Phone 375×812 and desktop 1280×800, light and dark, both email modes, reduced motion (system and Settings), JavaScript off, keyboard pass, 16px text sweep
- Reviewer ([review](../reviews/feature-146-orbit-only-5.md)): round 1 CHANGES_REQUESTED (items 1–7, all fixed), round 2 PASS. No human review required: no auth, sign-up, billing, migration or paid-call file changed; the import from `lib/auth/eligibility.ts` is read-only
- Fix round 1 (reviewer round 1 items 1–7, feature-session decisions; Noah or Jake can overrule):
  - Home logo and footer links are at least 44px tall on phones (`inline-flex min-h-11 items-center`)
  - Settings → Motion "Reduced" now also sets `animation-delay: 0s` in the shared `:root[data-motion="reduced"]` rule in `app/globals.css`, so the hero no longer starts hidden. One-rule change outside the landing CSS, matching what the system setting already does
  - The school strip's email line follows `schoolEmailsOnly()` (imported from `lib/auth/eligibility.ts`, which is not edited): by default "a listed school needs that school's email; Other school takes any email"; with `SCHOOL_EMAILS_ONLY=on`, "Other school needs a school email from any university or college". Replaces the false "Any other email works too"
  - The Student card's repeated "For students" badge is dropped (no new claim about who qualifies)
  - Pricing intro says prices are in Canadian dollars and AI usage is measured in US dollars; the trial line reads "US$3 of AI usage in total" (from `ECONOMICS.trialAllowanceUsdMicros`)
  - The exchange-rate jargon is replaced by "Your monthly usage is CAD $20 converted to US dollars at the current exchange rate" (amount from config); "Access is subject to availability" now appears once, in the hero
- Left for PR 11 (risky: login and sign-up): `components/auth-ui.tsx` and the waitlist page still carry the old pitch; with `SCHOOL_EMAILS_ONLY=on`, `/signup` → Other school doesn't say a school email is needed until the student is refused (`app/signup/registration-form.tsx`, tester round 2 note)
- Not yet verified: real phones (checks used browser viewports), a screen reader, staging and production after deploy; Orbit answering in the app (Orbit mode off locally; claims checked against code)
- Database: no migration. Release: not deployed. Rollback: revert the PR
- Next action (feature session): confirm the PR merges once required checks pass, tick PR 5 in #146, check the home page on the Vercel deploy at phone and desktop size, then continue with the next PR. PR 11 owner: pick up the auth-ui/waitlist pitch and the Other-school hint above. Product question for Jake: who qualifies for the Student plan versus Regular; the page doesn't say, and must not invent an answer until Jake decides
