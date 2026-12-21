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

_To be finalized after the reviewer's final round._
- `npm run lint`: 
- `npm run typecheck`: 
- `npm test`: 
- `npm run build`: 
- Phone (375×812) and desktop (1280×800), light and dark, reduced motion, JavaScript off: see `docs/reviews/feature-146-orbit-only-5-tester.md`. Round 1 found two bugs (small footer and logo touch targets; hero hidden at first with Settings → Motion "Reduced"); both are fixed in this PR.

## Reviewer verdict

_To be finalized._ Review file: `docs/reviews/feature-146-orbit-only-5.md`.

## HUMAN REVIEW REQUIRED

None expected: no auth, sign-up, billing, migration or paid-call file changes. The landing page only imports `schoolEmailsOnly()` from `lib/auth/eligibility.ts`. The public wording and prices framing are a product sign-off for Noah and Jake (issue comment of December 20).

## Not verified yet

- Staging and signed-in checks on Vercel after merge.
- Orbit answering in the app wasn't shown locally (Orbit mode off in the test setup); the page's claims were checked against the code.
- Open product question for Jake: who qualifies for the Student plan versus Regular. The page doesn't say.
- `components/auth-ui.tsx` and the waitlist page still carry the old pitch; they're left for PR 11 (login and sign-up, needs a human).

## Rollback

Revert this PR. No database or config change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
