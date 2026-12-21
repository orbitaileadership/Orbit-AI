Part of #146

## What students can now do

A student who opens Orbit's home page without signing in now sees what Orbit is and what it costs: one AI, Orbit, that works with four leading AIs, for one CAD $30 student plan. The page says plainly that paid plans aren't open yet, how much AI usage a plan includes, which email they need to sign up, and that Orbit isn't affiliated with the AI companies or the schools. Old claims the product doesn't back up ("Choose your AI", "Built by students, for students", AIs voting on every question) are gone.

## What changed

**Home page (`components/landing-page.tsx`)**
- Headline "Four leading AIs. One $30 plan." with the price from `config/economics.ts`, and a sub-line saying it's the student plan, in Canadian dollars, and not open yet.
- The existing Orbit graphic (`OrbitHero`) in the hero, and a drawn preview of an Orbit chat ("Ask Orbit…") in place of the old AI switcher.
- Three benefits limited to what Orbit does today: one chat with four AIs, courses with syllabus deadlines, quizzes and flashcards with up to the configured number of text documents.
- The school strip's email line matches the sign-up rules in both modes (any email under "Other school" by default; a school email with `SCHOOL_EMAILS_ONLY=on`). It reads the setting from `lib/auth/eligibility.ts` without changing it.
- A line saying Orbit isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI.
- Home logo and footer links are at least 44px tall on phones.

**Pricing (`components/pricing.tsx`)**, wording only
- Free trial, Student and Regular plans, monthly and yearly, all from config. Each paid plan still says it isn't available yet.
- Says prices are in Canadian dollars and AI usage is measured in US dollars; the trial reads "US$3 of AI usage in total"; the monthly usage is explained in plain words. No repeated "For students" badge.

**Shared CSS (`app/globals.css`)**
- One rule: Settings → Motion "Reduced" now also clears animation delays, so nothing starts hidden.

**Docs and tests**
- `docs/PUBLIC_LANDING.md`: dated note on what the home page now says.
- `components/landing-page.test.tsx`: headline and prices against config, removed claims, both email modes, link list (no payment link), touch targets, the reduced-motion rule, toggles.
- Handoff `docs/handoffs/2026-12-19-orbit-only.md` updated.

## How it was tested

Run locally on December 21, 2026, after merging the latest main, with live models off (no paid calls):
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 161 test files passed; 1,620 tests passed, 8 expected failures
- `npm run build`: passed
- Student-tester, phone (375×812) and desktop (1280×800), light and dark, both sign-up email modes, reduced motion (system setting and Settings → Motion), JavaScript off, keyboard-only, and a sweep for text under 16px: see `docs/reviews/feature-146-orbit-only-5-tester.md`.
  - Round 1 found two minor bugs: the home logo and footer links were under 44px tall on phones, and with Settings → Motion "Reduced" the hero started hidden. Both are fixed in this PR (44px touch targets; the shared reduced-motion rule now also clears animation delays).
  - Round 2 found no bugs.

## Reviewer verdict

PASS in round 2 (round 1 asked for 7 changes, all made: touch targets, reduced motion, a truthful sign-up email line in both modes, no repeated "For students" badge, clearer currency and usage wording, handoff updates). Review file: `docs/reviews/feature-146-orbit-only-5.md`.

## HUMAN REVIEW REQUIRED

None: no auth, sign-up, billing, migration or paid-call file changes. The landing page only imports `schoolEmailsOnly()` from `lib/auth/eligibility.ts`. The public wording and prices framing are a product sign-off for Noah and Jake (issue comment of December 20).

## Not verified yet

- Real phones (checks used browser viewports), a screen reader, and the page on production after the Vercel deploy.
- Orbit answering in the app wasn't shown locally (Orbit mode off in the test setup); the page's claims were checked against the code.
- Open product question for Jake: who qualifies for the Student plan versus Regular. The page doesn't say.
- `components/auth-ui.tsx` and the waitlist page still carry the old pitch, and with school-only sign-up on, the sign-up page's "Other school" option doesn't say a school email is needed until the student is refused. Both are left for PR 11 (login and sign-up, needs a human).

## Rollback

Revert this PR. No database or config change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
