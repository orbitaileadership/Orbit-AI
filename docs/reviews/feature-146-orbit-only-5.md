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

### Round 1 — 2026-12-21 — commit 72f2c19 — CHANGES_REQUESTED

Scope: local `main` is stale (at `0ed761e`), so `git diff main...HEAD` wrongly pulls in #145's hotfix files. Against `origin/main` (`8f471f2`) the diff is 7 files: `components/landing-page.tsx`, `components/pricing.tsx`, `components/landing-page.test.tsx`, `docs/PUBLIC_LANDING.md`, the handoff, this review and the tester report. All in scope; no harness, screenshot, script, log or dependency. `config/economics.ts`, `app/page.tsx`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `supabase/migrations` and `components/auth-ui.tsx` are not in the diff.

Checks run by the reviewer (via `safe-env.sh`, live models off): `npm run lint` passed; `npm run typecheck` passed; `npm test` 159 files passed, 1,590 tests passed, 9 expected failures (#145); `npm run build` passed.

Checklist:
1. Met: one `h1` "Four leading AIs. One $30 plan.", price from `ECONOMICS.subscriptionCadMicros` (test compares with config). Diff grep: no hard-coded 30/40/20/324/432.
2. Met: sub-line says student plan, Canadian dollars, "Paid plans are not open yet" (test; tester).
3. Met: trial, Student, Regular, monthly/yearly and 10% from `ECONOMICS` (test; tester toggled).
4. Met: "Includes CAD $20 of AI usage a month" from `monthlyAllowanceCadMicros` (test).
5. Met: removed phrases absent (test, case-insensitive for "unlimited" and vote forms).
6. Met: named features (one Orbit chat, courses/syllabus deadlines, quizzes and flashcards, `ORBIT.maxAttachments` text documents) exist on main per tester's code check; preview shows "Ask Orbit…", no AI rail or model picker (test).
7. Met: provider non-affiliation line and school line (test); logos only through `OrbitHero`.
8. Met in part: hero small print uses `ECONOMICS.trialDays`, "Pick your school" matches `/signup`, "Access is subject to availability" avoids an instant-access promise. But the school strip's "Any other email works too" is false with `SCHOOL_EMAILS_ONLY=on` (problem 3).
9. Not met: pricing copy is not plain (problems 4–6).
10. Met: tester measured 176×176, all logos inside viewport and clipping ancestors, both sizes and modes.
11. Met for the system setting (tester; CSS). Settings Motion "Reduced" still fades the hero in (problem 2).
12. Met: tester sweep, 0 text nodes under 16px; `app/design-tokens.test.ts` passes; no new `text-[<16px]` or inline `fontSize`.
13. Met: tester contrast sweep, gradient weakest 6.05:1 light / 7.54:1 dark.
14. Met: diff grep finds no raw hex, `rgb()` or palette colours; `orbit-send` is an existing token class.
15. Met: tester, no sideways scroll at 375 and 1280, all modes.
16. Met: `app/page.tsx` untouched, `app/page.test.tsx` passes, tester checked signed-in and waitlist routing.
17. Met: hrefs asserted in test; tester clicked each.
18. Met: no payment link (test), `paymentsEnabled` false, `config/economics.ts` not in diff.
19. Met: tester, JS disabled and slow network; no `/api` or Supabase request signed out.
20. Not met: footer links and home logo under 44px tall on phone (problem 1).
21. Met (see scope note above).
22. Met: all four checks pass (above).

Safeguards: server-side secrets met (no env read in the page; `Pricing` is the only client part and reads only `ECONOMICS`); no logging added; no data route, model call or billing change; payments off; config values from `config/`. Truthful-copy safeguard not met for the email line (problem 3).

Problems (most serious first). Recorded feature-session decisions are items 1–3 and 4–6 (wording); 7–8 are the reviewer's.

1. `components/landing-page.tsx:119` and `:64` — footer Privacy/Terms/Contact links are 24px tall and the home logo link is 37px on a 375px phone (tester bug 1; checklist 20) — each is at least 44px tall on phone (for example `inline-flex min-h-11 items-center` as in `components/quiz-widget.tsx`), with a test asserting the class on those links.
2. `app/globals.css:574-576` — the `:root[data-motion="reduced"]` rule shortens animations but keeps `animation-delay`, so `landing-rise`/`landing-preview` (fill `both`) start at opacity 0 and the hero pops in when Settings → Motion is "Reduced" (tester bug 2; checklist 11) — add `animation-delay: 0s !important` (or equivalent) to that one rule so nothing starts hidden; a test that reads `app/globals.css` (as `app/design-tokens.test.ts` does) asserts it. Decision recorded: this is a shared rule outside the landing-only CSS, accepted as a one-rule fix that matches what the system setting already does.
3. `components/landing-page.tsx:87` and `:96` — "Sign up with your school email at … Any other email works too" is false when `SCHOOL_EMAILS_ONLY=on` (`lib/auth/eligibility.ts`: then only school addresses are accepted), and with the hero's "Pick your school" it leaves students unsure whether a school email is needed — the copy is true in both modes: read `schoolEmailsOnly()` from `lib/auth/eligibility.ts` in this server component (import only; `lib/auth` must not appear in the diff) and say, in default mode, that a listed school needs that school's email and "Other school" takes any email; in school-only mode, that "Other school" needs a school email from any university or college. Tests render both modes (env stubbed).
4. `components/pricing.tsx:30` — the Student card reads "Student · For students" (doubled) — drop the "For students" badge or replace it with something that isn't a repeat; no new claim about who qualifies.
5. `components/pricing.tsx:16` and `:25` — intro says "All prices are in Canadian dollars" and the trial card then says "USD $3 total usage" with no explanation — the intro says prices are in Canadian dollars and AI usage is measured in US dollars (or equivalent), and the trial line reads as usage, not a price (for example "US$3 of AI usage in total"), still from `ECONOMICS.trialAllowanceUsdMicros`. Update the test.
6. `components/pricing.tsx:37` — "The USD allowance depends on the configured CAD/USD exchange rate" is jargon, and "Access is subject to availability" also appears in the hero (`landing-page.tsx:81`) — plain wording such as "Your monthly usage is CAD $20 converted to US dollars at the current exchange rate" (amount from config), and "Access is subject to availability" appears once on the page; a test counts it.
7. `docs/handoffs/2026-12-19-orbit-only.md` PR 5 section — status still says "awaiting tester and reviewer" and the decisions above are missing — update the status, record decisions 2–6, note that `components/auth-ui.tsx` and the waitlist page still carry the old pitch (left for PR 11, risky: login/sign-up), and put "who qualifies for the Student plan vs Regular" under Next action as a product question for Jake (the page must not invent an answer).
8. Suggestion, not blocking: the PR description file `docs/reviews/feature-146-orbit-only-5-pr.md` doesn't exist yet; it's written at step 6.

Not blocking, noted for Noah and Jake: the faded provider logos in `OrbitBackdrop` behind the hero predate this PR; Orbit answering in the app couldn't be shown locally because `safe-env.sh` unsets `ORBIT_MODE_ENABLED`, so the "Ask Orbit" claims were checked against code only.

Human review: none required by this round's diff (no auth, sign-up, billing, migration or paid-call file). If the fix for problem 3 edits `lib/auth` rather than importing from it, that is HUMAN REVIEW REQUIRED.

### Round 2 — 2026-12-21 — commit 4b5e52d — PASS

Reviewed `git diff origin/main...HEAD` (origin/main and local main both at `8ae4ec3`), and the fix commit `636daac` on its own (`git diff 559b2a4..636daac`). 9 files: `app/globals.css` (one rule), `components/landing-page.tsx`, `components/landing-page.test.tsx`, `components/pricing.tsx`, `docs/PUBLIC_LANDING.md`, the handoff, this review, the tester report and the PR description. All in scope; no harness, screenshot, script, log or dependency. Nothing under `lib/auth`, `config/`, `app/login`, `app/signup`, `components/auth-ui.tsx`, `proxy.ts`, `lib/billing` or `supabase/migrations` is in the diff (`git diff --stat` grep empty). `landing-page.tsx` only imports `schoolEmailsOnly` from `lib/auth/eligibility.ts`; it is a server component (no `"use client"`) and the client `Pricing` part doesn't import it, so the env read and the school-domain list stay server-side.

Checks run by the reviewer (via `safe-env.sh`, live models off): `npm run lint` passed; `npm run typecheck` passed; `npm test` 159 files passed, 1,594 tests passed, 9 expected failures (#145); `npm run build` passed. Diff grep: no raw hex, `rgb()` or palette colours added; no hard-coded prices.

Round 1 problems:
1. Fixed: home logo and Privacy/Terms/Contact links use `inline-flex min-h-11 items-center` (`landing-page.tsx:70`, `:125`); test asserts the class; tester measured 44px tall at both sizes.
2. Fixed: `app/globals.css:575` adds `animation-delay: 0s !important` to the `data-motion="reduced"` rule; test reads the CSS; tester saw no hidden frame painted.
3. Fixed: the email line follows `schoolEmailsOnly()` and is true in both modes (checked against `isAllowedEmail` in `lib/auth/eligibility.ts`, and the tester signed up in both modes with synthetic `example.test`/`example.edu` addresses); tests render both modes with the env stubbed.
4. Fixed: "For students" badge removed; test asserts it's absent.
5. Fixed: intro says prices in CAD and usage in USD; trial line "US$3 of AI usage in total" from `ECONOMICS.trialAllowanceUsdMicros`; tested.
6. Fixed: exchange-rate line in plain words with the amount from config; "Access is subject to availability" appears once (test counts it).
7. Fixed: handoff records the decisions, the PR 11 leftovers and the product question for Jake.
8. PR description now exists (`docs/reviews/feature-146-orbit-only-5-pr.md`).

Checklist: items 1–22 met. Items 8, 9, 11 and 20, open in round 1, are now met (evidence above and tester round 2). Tester round 2 at `636daac` found no bugs. Safeguards: met as in round 1, including the truthful-copy one for the email line.

Suggestions, not blocking (for the updater at step 6):
- `docs/handoffs/2026-12-19-orbit-only.md` PR 5 section: the status ("awaiting tester retest and reviewer round 2") and "Not yet verified: phone and desktop browser checks…" are now out of date; update them with tester round 2 and this PASS.
- `docs/reviews/feature-146-orbit-only-5-pr.md`: fill in the check results and the reviewer verdict placeholders.
- Tester note for PR 11 (not this PR): with `SCHOOL_EMAILS_ONLY=on`, `/signup` → Other school doesn't say a school email is needed until the student is refused (`app/signup/registration-form.tsx`).

Human review: none required. No auth, sign-up, eligibility, billing, migration or paid-call file is changed; the import from `lib/auth/eligibility.ts` is read-only. Safe change: auto-merge after required checks. The public wording and price framing remain a product sign-off for Noah and Jake, not a code-review gate.
