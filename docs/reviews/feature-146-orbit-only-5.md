# Review: feature/146-orbit-only-5 (#146 PR 5)

## Goal

A signed-out student landing on Orbit's home page should understand in a few seconds what Orbit is and what it costs: one AI, Orbit, that brings four leading AIs together for one $30 student plan. Today the page sells "Choose your AI", shows an AI switcher and a "Reply to Claude…" box, says four AIs vote on every question, and claims "Built by students, for students" without evidence. **Priority: P1** (part of the Orbit-only direction; no P0 release blocker is touched).

Part of #146. Baseline: `origin/main` at `8f471f2` (after PR 2, #150). Wording source: the issue's "Wording" assumption and Noah's December 20 comment "For Noah and Jake: the home page headline and the two prices (PR 5)".

## In scope

- `components/landing-page.tsx`: headline, sub-line, benefits, the drawn app preview, provider row and small print.
- `components/pricing.tsx`: wording only, so it matches the new pitch. Both Student and Regular plans stay, with prices from `config/economics.ts`.
- Landing-only rules in `app/globals.css` (`.orbit-landing`, `.landing-*`) if the layout needs them, using existing tokens.
- Reusing `components/orbit-hero.tsx` (or `OrbitGlyph`/`Wordmark` from `components/brand.tsx`) for the Orbit graphic, without changing how it renders in chat.
- `docs/PUBLIC_LANDING.md`: a short dated note on what the home page now says.
- A new test file, for example `components/landing-page.test.tsx`, plus updates to existing tests that the new copy makes wrong.

## Out of scope

- `app/login`, `app/signup`, `components/auth-ui.tsx` styling and any sign-up, eligibility or waitlist logic (PR 11, risky). The landing page may keep importing `primaryButtonClass`; it must not edit it.
- `app/page.tsx` routing, `lib/auth`, `proxy.ts`, `config/institutions.ts`.
- `config/economics.ts` and any price, allowance, trial or `paymentsEnabled` change. This file must not appear in the diff.
- The chat, courses and settings screens (PRs 3 and 4), `orbit-chat.tsx`, `orbit-vote-panel.tsx`.
- Contact, privacy, terms, feedback, waitlist and reset pages, except where they share the landing CSS and must not break.
- New dependencies, images, fonts, settings, analytics or tracking.
- `docs/CURRENT_STATE.md`, `docs/DECISIONS.md` (feature PRs don't edit them).

## Done checklist

"Page" means signed-out `/`. Browser checks use `LIVE_MODELS=off`, synthetic accounts and local Supabase. "Both modes" means light and dark, system and chosen where they differ.

### Pitch and wording

1. **Headline.** The page's single `h1` reads "Four leading AIs. One $30 plan." The 30 comes from `ECONOMICS.subscriptionCadMicros`, not a literal. *Proof:* test renders the page and finds the `h1` text; test fails if `subscriptionCadMicros` is changed (for example by comparing against a value computed from `ECONOMICS`); reviewer greps the diff for hard-coded `30`, `40`, `20`, `324`, `432`.
2. **Under the headline** the page says that $30 is the student plan, in Canadian dollars, and that paid plans aren't open yet. *Proof:* test asserts the sentence near the headline mentions the student plan, CAD/Canadian dollars and "not open yet" (or equivalent); tester screenshot.
3. **Pricing still shows Regular.** The pricing section shows the Free trial, Student and Regular plans, monthly and yearly, all from `ECONOMICS` (Regular C$40, yearly prices and the 10% discount from config). Each paid plan still says paid plans aren't available yet. *Proof:* test renders `Pricing` (or the page) and checks Student and Regular amounts against values computed from `ECONOMICS`; tester toggles Monthly/Yearly.
4. **The monthly usage is stated, not "unlimited".** Where the page describes what the plan includes, it says C$20 of AI usage a month, from `ECONOMICS.monthlyAllowanceCadMicros`. *Proof:* test; diff read.
5. **Removed claims.** The page no longer contains "Built by students, for students", any statement that the AIs vote on every question (or "vote" at all), "Choose your AI", "unlimited", "as many subscriptions as you want", or any wording that you get ChatGPT, Claude, Gemini or Grok subscriptions. *Proof:* test asserts these phrases are absent from the rendered page (case-insensitive for "unlimited" and "vote"); reviewer reads the copy.
6. **Only what Orbit does today.** Every feature named on the page exists for Orbit on `main` now: for example one chat where Orbit answers using the four AIs, courses with syllabus and deadlines, up to 3 text documents per message, quizzes, saved chat history, a thinking level. It does not mention web search, image reading or creation, voice, Python, plugins or connected apps, or computer folders. The drawn preview shows an Orbit chat, not an AI rail, an AI picker, "Reply to Claude…" or a model name in the composer. *Proof:* test asserts "web search", "voice", "Python", "image" and "Reply to Claude" are absent; reviewer checks each named feature against the code (`app/api/orbit`, `config/orbit.ts`, course routes).
7. **No implied endorsement.** Provider names may appear as the AIs Orbit uses, but the page says plainly that Orbit isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI. Provider logos are only the existing ones in `public/providers/` via `ProviderLogo`, shown at normal size as part of the Orbit graphic or a plain list, not altered, recoloured, merged into Orbit's own mark or styled to look like a provider's app. The existing school non-affiliation line stays. *Proof:* test finds the provider disclaimer; reviewer reads the diff; tester screenshot.
8. **Copy matches the sign-up flow that exists today.** The hero small print stays true for the current `/signup` (trial length from `ECONOMICS.trialDays`, and whether a school must be picked as the current page actually asks). It makes no promise that sign-up gives instant access, since early access and the waitlist still apply. *Proof:* reviewer compares the copy with `app/signup` on `main`; tester follows Get Started once.
9. **Short and plain.** No paragraph over about three short sentences; one clear main action (Get Started) in the hero; the "AI can make mistakes" note stays somewhere on the page. *Proof:* reviewer reads the copy; tester screenshot.

### Orbit graphic

10. **The Orbit graphic appears** on the page (hero or preview) as the existing `OrbitHero` or brand mark: a true circle, solid centre, one bold ring, all four logos fully visible, never cut off. *Proof:* tester measures width equals height within 1px and that every logo box is inside the viewport and all clipping ancestors at 375×812 and 1280×800, both modes.
11. **Reduced motion.** With the system reduced-motion setting on, the graphic, `landing-rise` and `landing-preview` don't animate and all content is visible (no element left at opacity 0). *Proof:* tester with emulated `prefers-reduced-motion: reduce`; reviewer reads the CSS media queries.

### Look and layout

12. **16px minimum.** No visible text on the page computes below 16px, including the provider list, school names, small print, pricing labels, footer and the drawn preview. No new `text-[<16px]`, sub-1rem size or inline `fontSize`; the existing design-token guard test (`app/design-tokens.test.ts`) still passes. *Proof:* guard test; tester computed-style sweep of every text node at both sizes.
13. **Contrast at least 4.5:1** for all text in both modes, including `orbit-gradient-text` at its weakest stop and text over `OrbitBackdrop`. Large headings at least 3:1. *Proof:* tester measurement; reviewer checks any new token pair.
14. **Design tokens only.** No raw hex, `rgb()`, or Tailwind palette colours (`blue-500` and so on) in the diff; colours from `app/globals.css` tokens and `components/brand.tsx`. *Proof:* reviewer greps the diff.
15. **No sideways scroll** at 375×812: `document.documentElement.scrollWidth <= clientWidth`, and no text cut off or overlapping, in both modes. Desktop 1280×800 lays out cleanly. *Proof:* tester report with screenshots at both sizes and both modes.

### Behaviour that must not change

16. **Signed-in and waitlist routing unchanged.** Signed-in eligible users at `/` still get the app; waitlist accounts still go to `/waitlist`; signed-out visitors and a missing Supabase config still get the landing page. *Proof:* `app/page.test.tsx` passes unchanged; diff does not touch `app/page.tsx`; tester signs in with a synthetic account and sees the app.
17. **Links and flows.** Get Started and Start free trial go to `/signup`, Log In to `/login`, Pricing scrolls to `#pricing`, footer links to `/privacy`, `/terms`, `/contact`. The sign-up and waitlist forms behave exactly as on `main`. *Proof:* test asserts the hrefs; tester clicks each once and submits one synthetic waitlist entry or notes why it couldn't locally.
18. **Payments stay off.** No checkout, buy, subscribe or payment link or button; `ECONOMICS.paymentsEnabled` stays `false` and `config/economics.ts` is not in the diff. *Proof:* diff read; test asserts no link outside the allowed list above.
19. **Error and empty states.** With JavaScript disabled or slow network, the page's text, headline and links still render (server-rendered; only the pricing toggle needs JS). The page makes no network request to Orbit's APIs when signed out. *Proof:* tester loads the page with JS disabled and checks the network panel.

### Accessibility basics

20. **Structure and keyboard.** One `h1`, sections with headings in order, the Skip to content link still works, decorative graphics stay `aria-hidden`, the Monthly/Yearly buttons keep `aria-pressed`. Every link and button is reachable by Tab with a visible focus ring, and touch targets are at least 44px tall on phones. *Proof:* test for one `h1` and `aria-hidden` on the graphic; tester keyboard pass at both sizes.

### Scope and checks

21. **Only in-scope files change:** the files listed under In scope, tests, and this review, the tester report, the handoff (`docs/handoffs/2026-12-19-orbit-only.md`) and the PR description (`docs/reviews/feature-146-orbit-only-5-pr.md`). No screenshots, scripts or harnesses committed. *Proof:* `git diff --stat main...HEAD`.
22. **Checks pass:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. *Proof:* reviewer re-runs them and pastes the result.

## Safeguards that apply

- **Server-side secrets:** the page is public; no env var other than the existing `NEXT_PUBLIC_*` ones may be read in it. Checked by diff read.
- **No student message content in logs:** the page adds no logging. Checked by diff read.
- **Ownership and RLS:** no data route changes; signed-out access to `/chat` and APIs stays as on `main` (item 16).
- **Reserve → call → reconcile:** not applicable; the page makes no model call. Any new model call is CHANGES_REQUESTED.
- **No silent model substitution / truthful claims:** applied as truthful marketing copy (items 5–7): no claim about how Orbit answers that the code doesn't do.
- **Truthful citations:** not applicable.
- **Payments disabled:** item 18.
- **Config values in `config/`:** every price, allowance and trial length comes from `ECONOMICS` (items 1–4, 8).
- **Brand:** design tokens and `components/brand.tsx` only (item 14); provider brand assets not misused (item 7).

## Human review needed

- None expected. This PR must not touch auth or sign-up (`lib/auth`, `proxy.ts`, `app/login`, `app/signup`), billing or budgets (`lib/billing`, `config/economics.ts`), `supabase/migrations`, or live paid model calls. If the diff touches any of them, that part is **HUMAN REVIEW REQUIRED** and, being out of scope, also CHANGES_REQUESTED.
- The public pitch wording ("Four leading AIs. One $30 plan.", the student/Regular price framing, dropping "Built by students") was decided in Noah's December 20 issue comment, which Noah and Jake can overrule. That is a product sign-off, not a code-review gate.

## Rounds

(Reviewer appends one entry per round: date, commit SHA, verdict, problems, checks run.)
