# Review — feature/146-orbit-only-11 (#146 PR 11: login and sign-up in the new look)

Reviewer checklist written in round 0, before any code, on December 21, 2026, from `origin/main` `99deaa8`
(PRs 1, 2, 4a and 5 merged). Standard: [docs/code_review.md](../code_review.md), with the safeguards in
`AGENTS.md` and `docs/ENGINEERING_PROTOCOL.md`.

**This PR is risky.** It changes login and sign-up pages, which `docs/code_review.md` lists under "Needs a human".
It ends at Agent loop step 8: the updater adds the `needs-human` label, does not turn on auto-merge, and stops.
Noah or Jake approves it in Slack. A reviewer PASS does not replace that.

## Goal

Students who sign in, sign up, reset a password or land on the waitlist see the same black, white and blue look,
16px text and honest Orbit pitch as the rest of the app, and nothing about how sign-in or sign-up works changes.
Priority: **P1** (issue #146; sign-in itself is P0, so any change to its behaviour is a defect here).

## In scope

- Visual and copy changes only, in:
  - `components/auth-ui.tsx` (`AuthShell`, `AuthAside`, `AuthCard`, `Field`, `FormAlert`, `TextLink`, the button and
    input class strings)
  - `app/login/page.tsx`, `app/login/login-form.tsx`
  - `app/signup/page.tsx`, `app/signup/registration-form.tsx`, `app/signup/signup-form.tsx`
  - `app/reset/page.tsx`, `app/reset/reset-form.tsx`
  - `app/waitlist/page.tsx`
- Items carried over from earlier PRs (`docs/handoffs/2026-12-19-orbit-only.md`, "Left for later" and PR 5 section):
  - The two sizes under 16px in `app/signup/registration-form.tsx` (`text-[11px]` on school tiles, line 12, and on the
    school disclaimer, line 46) and the one in `components/auth-ui.tsx` (`text-[10px]` school names, line 34) reach 16px.
    The `LATER` allowance in `app/design-tokens.test.ts` (line 58) is removed, so the 16px test covers these files
    like every other.
  - The old pitch in `components/auth-ui.tsx` (side panel: "Your AIs. Your courses. One place to learn." with a
    ChatGPT / Claude / Gemini / Grok list) and `app/waitlist/page.tsx` ("brings GPT, Claude, Gemini and Grok
    together") is replaced with wording that matches PR 5's home page (`components/landing-page.tsx` line 83 and 118):
    Orbit is one AI that works with AIs from OpenAI, Anthropic, Google and xAI.
  - The Other school hint on `/signup` is true in both email modes. Today, with `SCHOOL_EMAILS_ONLY=on`, it says
    "Sign up with your email address…" and the student only learns a school email is needed when refused.
- Tests for the above (`*.test.ts(x)` next to the changed files, or added cases in `app/design-tokens.test.ts`).
- This review file, the tester report, the feature handoff (`docs/handoffs/2026-12-19-orbit-only.md`) and the PR
  description `docs/reviews/feature-146-orbit-only-11-pr.md`.

## Out of scope (any change here is CHANGES_REQUESTED)

- How sign-in, sign-up, verification, password reset, sign-out, eligibility, early access or the waitlist work:
  `app/login/actions.ts`, `app/signup/actions.ts`, `app/reset/actions.ts`, `app/auth/**`, `app/api/waitlist/**`,
  everything under `lib/auth/` (including `eligibility.ts`, `password.ts`, `errors.ts`, `flows.ts`, `session.ts`,
  `access.ts`), `config/institutions.ts`, `proxy.ts`, `lib/supabase/**`. No edits to these files at all.
- Redirects in the pages (`getEligibleUser()` → `/`, `getUserAccess()` → `/login` or `/`), the `NOTICES` keys in
  `app/login/page.tsx` (`link_expired`, `not_uwo`, `missing_code`; the callback route sends these), server action
  wiring, `useActionState` initial states, hidden inputs, `intent` values, `formNoValidate`, `required`, `minLength`,
  `maxLength`, `type`, `inputMode` and `name`/`id` of every field. Pre-existing quirks (for example the reset code field
  has no `required`) stay as they are; report them, don't fix them here.
- Error wording produced by the server (`notAllowedMessage`, `friendlyAuthError`, `passwordProblem`, the
  "Use your … email" refusal). The page may restyle where it shows, not what it says.
- Messages sent by Supabase (emails, codes), SSO, new sign-in methods, new fields, new pages.
- Pricing, plan or who-qualifies claims (product question still open for Jake; see PR 5 handoff).
- The admin pages, the chat, courses and other student screens, except what shared `components/auth-ui.tsx` exports
  change. `components/landing-page.tsx` and `components/pricing.tsx` import `primaryButtonClass`; if it changes, the
  home page must still look and pass its tests as before.
- New dependencies, new design tokens unless unavoidable (and then justified), refactors.

## Done checklist

Each item says how it is proven. "Tester" means the student-tester report at
`docs/reviews/feature-146-orbit-only-11-tester.md`, phone 375×812 and desktop 1280×800, light and dark, local
Supabase only, synthetic accounts, `LIVE_MODELS` off, every `npm` command run through the scratch `safe-env.sh`.

### A. Sign-in behaviour is unchanged (HUMAN REVIEW REQUIRED)

1. **No auth logic file changed.** `git diff --stat main...HEAD` lists none of the out-of-scope files above.
   Proof: reviewer runs `git diff --name-only main...HEAD` and checks every path.
2. **Same actions and form contract.** Each form posts to the same action with the same field names, hidden inputs
   and `intent` values as on `main`: login (`email`, `password`, `intent=signin`; verify step `email` hidden, `code`,
   `intent=verify|resend|back`), sign-up (`institution` hidden, `email`, `password`, `confirm`, `intent=signup`;
   verify step `institution` and `email` hidden, `code`, `intent=verify|resend|back`), reset (`email`, `intent=send`;
   code step `email` hidden, `code`, `password`, `confirm`, `intent=reset|send|back`), waitlist sign-out
   (`SignOutForm action={signOut}`). Proof: a new render test (for example `app/login/login-form.test.tsx`,
   `app/signup/registration-form.test.tsx`, `app/reset/reset-form.test.tsx`) that renders each step with the action
   mocked and asserts the `name`, `type`, `required`, `minLength`, `maxLength`, `autoComplete`, hidden values and
   submit `intent` values. The reviewer compares those values with `main`.
3. **Existing auth tests pass unchanged.** `app/login/actions.test.ts`, `app/signup/actions.test.ts`,
   `app/api/waitlist/route.test.ts`, `lib/auth/*.test.ts`, `app/page.test.tsx` are not edited and pass.
   Proof: `git diff main...HEAD -- '*actions.test.ts' lib/auth app/api/waitlist app/page.test.tsx` is empty; `npm test`.
4. **Redirects unchanged.** Signed-in eligible student opening `/login` or `/signup` goes to `/`; signed-out student
   opening `/waitlist` goes to `/login`; a student with app access opening `/waitlist` goes to `/`.
   Proof: page source diff shows the same calls; tester checks each redirect.
5. **Real sign-in still works end to end on local Supabase.** Tester signs up a synthetic account at a listed school
   and at Other school, verifies by code, signs out, signs in, resets the password and signs in with the new one.
   Proof: tester report.

### B. Sign-up hint is true in both email modes (HUMAN REVIEW REQUIRED)

6. **Default mode** (`SCHOOL_EMAILS_ONLY` unset): picking a listed school says it needs that school's email
   (domains shown, from `config/institutions.ts`); Other school says any email works. Matches what
   `isAllowedEmail` / `emailFitsInstitution` accept.
7. **`SCHOOL_EMAILS_ONLY=on`:** Other school says, before the student types, that a school email from any university
   or college is needed. Wording consistent with the home page (`components/landing-page.tsx` line 62–64) and with
   `notAllowedMessage()`.
8. **Read on the server, not changed.** The mode comes from `schoolEmailsOnly()` in `lib/auth/eligibility.ts`, called
   in the server page (`app/signup/page.tsx`) and passed to the client form as a prop. It must not be called inside
   the `"use client"` form: `SCHOOL_EMAILS_ONLY` is not a public env var, so in the browser it would always read as off
   and the hint would be wrong. `lib/auth/eligibility.ts` is not edited.
   Proof for 6–8: a render test of `RegistrationForm` (or the page) for both prop values, checking the Other school
   and listed school text; a test that `app/signup/page.tsx` passes `schoolEmailsOnly()` (with `vi.stubEnv`); tester
   checks `/signup` in both modes, and that a refused email still shows the server's refusal.

### C. Copy matches the Orbit pitch

9. **Side panel** (`AuthAside`, desktop only) no longer says "Your AIs" or lists ChatGPT / Claude / Gemini / Grok as
   things to choose. It describes Orbit as one AI that works with AIs from OpenAI, Anthropic, Google and xAI (provider
   logos allowed, matching the home page), says nothing Orbit can't do today, no "unlimited", no endorsement, and keeps
   (or adds) the non-affiliation line for providers if their logos or names appear, as on the home page.
10. **Waitlist page** says the same, in one or two short sentences, keeps the student's email and joined date, and
    keeps "we're opening access school by school" only if still true (it is today: early access is per account).
11. **School disclaimer** ("Orbit AI isn't affiliated with or endorsed by these schools") stays on `/signup`, now at
    16px.
12. **Text is short and plain.** Titles, subtitles and buttons stay at least as clear as today; no new claims about
    prices, plans or who qualifies. Proof for 9–12: render test asserting the old strings are gone and the
    non-affiliation lines are present (`components/auth-ui.test.tsx` or the page tests); reviewer reads every changed
    string.

### D. New look and accessibility

13. **16px minimum.** No text under 16px on any auth page, including labels, hints, alerts, link buttons, school tile
    names, "Students sign up from", "Joined …" and the disclaimer. Proof: `app/design-tokens.test.ts` with the
    `LATER` allowance removed passes; tester computed-style sweep on every page and step.
14. **Design tokens only.** Colours, borders and shadows come from `app/globals.css` tokens and
    `components/brand.tsx`; no raw hex, rgb or arbitrary colour classes. Proof: reviewer greps the diff for `#[0-9a-f]`,
    `rgb(`, `bg-[`, `text-[#`, `border-[`; existing token test passes.
15. **Contrast 4.5:1** for all text, in light and dark (system and Settings themes), including error alerts
    (`danger` on `danger-surface`), status messages, placeholder text, link buttons and the school tiles in both the
    selected and unselected state. Proof: token pairs in `app/design-tokens.test.ts`; tester measures any new pair.
16. **Labels.** Every input has a visible `<label htmlFor>`; hints are tied by `aria-describedby`; the school picker
    keeps `role="radiogroup"` with an accessible name, each tile `role="radio"` with `aria-checked`, and the Other
    school tile an accessible name. Errors stay in `role="alert"`, messages in `role="status"`. Proof: render test
    with `getByLabelText` / `getByRole`; tester.
17. **Autocomplete.** `email`, `current-password` (login), `new-password` (sign-up and reset, both fields),
    `one-time-code` (code fields), `inputMode` email/numeric unchanged. Proof: item 2 test.
18. **Keyboard.** Every page can be completed with the keyboard only: Tab order follows the visual order, the school
    tiles are reachable and selectable with Enter/Space, focus is always visible (`shadow-focus` or equivalent), the
    code field still gets focus on the verify step, and no focus trap. Proof: tester keyboard pass on login, sign-up
    (both modes), verify, reset and waitlist.
19. **Phone 375×812:** no sideways scroll on any auth page or step (including long school names, long email on the
    waitlist page and long error text); tap targets at least 44px tall for buttons, links and school tiles; the
    form is readable without zoom. **Desktop 1280×800:** side panel and form side by side, nothing clipped. Proof:
    tester (`document.documentElement.scrollWidth <= 375` on each page and step).
20. **Orbit graphic, if used** on these pages: the shared `components/orbit-hero.tsx` (no new copy), a true circle,
    all four logos fully visible on phone and desktop, respects reduced motion (system and Settings → Motion), decorative
    (`aria-hidden`) and doesn't push the form below the fold on a phone. Proof: tester; reviewer checks reuse.
21. **Home page unaffected.** If `primaryButtonClass` or other shared exports change, `components/landing-page.test.tsx`
    and `app/page.test.tsx` still pass and the tester glances at `/` on phone and desktop.

### E. Error, empty and edge states (tester, at 375 and 1280, light and dark)

22. **Login:** wrong password shows the server error in the alert and keeps the email; malformed email; unverified
    account moves to the code step with its message; wrong or expired code; "Send a new code"; "Back"; each
    `?error=` notice (`link_expired`, `not_uwo`, `missing_code`) shows; an unknown `?error=` shows nothing.
23. **Sign-up:** no school picked (prompt to choose); listed school with another school's or a free-mail email
    (server refusal shown); with `SCHOOL_EMAILS_ONLY=on`, Other school with a free-mail email (refused, and the hint
    already said so); weak password and mismatched confirm; existing account ("Sign in instead"); switching schools
    keeps typed text and any verification in progress (the one-form behaviour, line 34 comment).
24. **Reset:** unknown email, wrong code, mismatched or weak new password, "Send a new code", "Change email".
25. **Network failure:** with the network off, submitting any form shows a clear error or the browser's normal
    failure, never a stuck "Signing in…" state that can't recover. (If behaviour today is the same on `main`, note it;
    don't change action code to fix it here.)
26. **Signed out / another student:** `/waitlist` signed out goes to `/login`; the waitlist page shows only the
    signed-in student's own email; no auth page shows another student's data. (These pages read no user data besides
    the session user; confirm nothing new is read.)

### F. Checks

27. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass, run through `safe-env.sh`, results pasted
    here by the reviewer (known #145 audit failures, currently 8, are listed and unchanged in count).
28. **Scope and size:** only the in-scope files above, their tests and the review/tester/handoff/PR files. A visual and
    copy change is a modest diff; anything larger is explained file by file. No screenshots, harnesses, scripts, logs
    or temporary configs committed.

## Safeguards that apply

| Safeguard (AGENTS.md) | How it applies here |
|---|---|
| Secrets server-side | No env value except the boolean from `schoolEmailsOnly()` reaches the client. No keys, Supabase service role or tokens in client code. |
| No student message content in logs | No new logging. Emails typed in the form are not logged or put in test fixtures beyond synthetic addresses. |
| Verified-email eligibility, early access, ownership and RLS on the server | Unchanged: no edits to `lib/auth`, `config/institutions.ts`, actions, `proxy.ts`, `app/auth`, `app/api/waitlist`. The UI hint is information only; the server still decides. |
| Reserve → call → reconcile | Not applicable; no model calls. Any new model or provider call is CHANGES_REQUESTED. |
| No silent model substitution | Not applicable. |
| Truthful claims and citations | Pitch says only what Orbit does today; no endorsement by OpenAI, Anthropic, Google, xAI or the schools; no "unlimited". |
| Payments disabled | No pricing or payment UI added or enabled. |
| Config in `config/` | School names, domains and logos come from `config/institutions.ts`; any price or allowance quoted comes from `config/economics.ts` (read only). |
| Design tokens and branding | `app/globals.css` tokens and `components/brand.tsx` only; 4.5:1 in every theme. |
| No live model calls | Issue #146 "Live model tests: Not allowed". `LIVE_MODELS` stays off; local Supabase only. |

## Human review needed

- **HUMAN REVIEW REQUIRED:** `app/login/page.tsx`, `app/login/login-form.tsx` (login page).
- **HUMAN REVIEW REQUIRED:** `app/signup/page.tsx`, `app/signup/registration-form.tsx`, `app/signup/signup-form.tsx`
  (sign-up page, and the eligibility hint that reads `schoolEmailsOnly()`).
- **HUMAN REVIEW REQUIRED:** `app/reset/page.tsx`, `app/reset/reset-form.tsx` (password reset).
- **HUMAN REVIEW REQUIRED:** `app/waitlist/page.tsx` (early-access waitlist page).
- **HUMAN REVIEW REQUIRED:** `components/auth-ui.tsx` (shared auth UI; also imported by the home page and pricing).
- **HUMAN REVIEW REQUIRED:** any change at all to `lib/auth/**`, `proxy.ts`, `app/auth/**`, `config/institutions.ts`,
  `app/*/actions.ts` or `app/api/waitlist/**` (out of scope; should not appear).
- Billing, budgets, migrations, live paid model tests: not expected. If any appear, HUMAN REVIEW REQUIRED and
  CHANGES_REQUESTED for scope.

The PR ends with the `needs-human` label and no auto-merge (AGENTS.md, Agent loop step 8).

## Rounds

<!-- Reviewer appends one entry per round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — December 21, 2026, commit `d6d61a0` (build `166d6bb`), compared with merge base `99deaa8`

**Verdict: CHANGES_REQUESTED** (and HUMAN REVIEW REQUIRED at the end, as for every round of this PR)

**Checks run by the reviewer** (all through `safe-env.sh`, live models off, at `d6d61a0`):
- `npm run lint`: passed (exit 0)
- `npm run typecheck`: passed (exit 0)
- `npm test`: 170 files passed; 1,685 tests passed, 8 expected failures (#145 audit, count unchanged)
- `npm run build`: passed (exit 0)
- Form contract against `main`: the three new contract test files were copied into a scratch checkout of `99deaa8`
  (outside the repo, removed afterwards) and run there. Every contract case passed on `main` (login 3/3, reset 2/2,
  sign-up form details and verify steps, listed-school hint, checked tile, signed-in redirect). The only 4 failures on
  `main` are the intended changes: the 16px/`line-clamp` assertion, the two Other school hints and the
  `schoolEmailsOnly` prop. So actions, field names, types, `required`, `minLength`, `maxLength`, `autoComplete`,
  `inputMode`, hidden values, `intent` values and `formNoValidate` are identical to `main`. The diff confirms this:
  `signup-form.tsx`, `reset-form.tsx`, the `Field`/`FormAlert` components and all `page.tsx` redirects are untouched;
  `login-form.tsx` changes only the class of the "Forgot password?" link and its wrapper margin.

**Scope.** `git diff --stat 99deaa8...HEAD`: 15 files, all in scope (5 app/component files, `app/design-tokens.test.ts`,
5 new `*.test.tsx`, the handoff, review, tester report and PR description). No action, `lib/auth`, `config/`,
`proxy.ts`, `app/auth`, `app/api`, `lib/supabase`, `supabase/`, `package*.json` file. No screenshots, scripts, logs,
harnesses or configs. No raw hex, `rgb(`, `bg-[`, `text-[#` or `border-[` added. Size fits the task.

**Checklist**
- 1 met (path list above). 2 met (contract tests, run on both branches). 3 met (no auth test edited; suite passes).
- 4 met: page sources unchanged except `app/signup/page.tsx` passing a prop; `app/waitlist/page.test.tsx` and
  `registration-form.test.tsx` pin the redirects; tester checked each one.
- 5 met for login, sign-out, reset and both sign-up paths; the sign-up code step is not verifiable locally
  (`enable_confirmations = false`), but `signup-form.tsx` is unchanged and its verify markup is pinned by test.
- 6, 7, 8 met: hint tests for both modes, page test with `vi.stubEnv`, `schoolEmailsOnly()` read in the server page,
  `eligibility.ts` not edited; tester saw both modes and the server refusals.
- 9, 10, 11, 12 met: old strings gone (tests), non-affiliation lines present for providers and schools, no price,
  plan or "unlimited" claims. "We're opening access school by school" kept (early access still per account).
- 13 met (`LATER` removed, token test passes; `text-xs`/`text-sm` are 16px in `app/globals.css` line 154–159;
  tester sweep). 14 met (grep). 15 met (tester sweep, every theme; no new token pairs).
- 16, 17 met (tests, tester). 18 met (tester keyboard pass); the unverified-login `autoFocus` quirk is the same on
  `main` (see decisions).
- 19 **not met for overlap**: no sideways scroll and all targets 44px, but at 1280×800 the backdrop's logo badges sit
  on the wordmark, side-panel heading, school list, "Get started" and "Sign out" (tester issue 2). See problem 1.
- 20 not applicable (no orbit graphic added; the existing `OrbitBackdrop` is problem 1). 21 met: `primaryButtonClass`
  unchanged; `components/landing-page.test.tsx` and `app/page.test.tsx` pass.
- 22, 23, 24 met (tester), except the sign-up code step (see 5). 25 met as "same as `main`" (tester issue 3).
- 26 met: waitlist reads only `getUserAccess()`'s own user; no new data read anywhere.
- 27 met (above). 28 met.

**Safeguards.** Secrets: only the `schoolEmailsOnly()` boolean reaches the client — met. Logging: none added — met.
Eligibility, early access, RLS: server code untouched — met. Reserve/reconcile, model substitution: not applicable,
no model calls. Truthful claims: met. Payments: untouched — met. Config: school names and domains still from
`config/institutions.ts` — met. Design tokens: met. Live model calls: none.

**Feature session decisions — reviewer agrees with all three.**
- Tester issue 1 (two tiles per row; "Other school" starts at 761px on an 812px phone): agree to keep two columns,
  since full names without cutting are worth more than one tile fitting on the first screen, and part of the tile is
  still visible. Must be written in the PR description and handoff for Noah (problem 3).
- Tester issue 2 (badges over text on desktop): agree to fix here; it is the auth look and checklist item 19 is not
  fully met without it (problem 1).
- Tester issue 3 (offline submit loses the email) and the unverified-login `autoFocus` quirk: agree to leave for
  #145; both are identical on `main` and fixing them changes submission or action behaviour, which is out of scope.

**Problems (most serious first)**

Defects:
1. `components/auth-ui.tsx:46-56` (`AuthShell`) — at 1280×800 the `OrbitBackdrop` logo badges (`components/brand.tsx`
   line 51–75) are drawn under the wordmark, the side-panel heading, the school list, "Get started" on `/login` and
   "Sign out" on `/waitlist`, which makes them hard to read. Note: `brand.tsx` line 76 already paints the children
   above the SVG, so changing stacking order alone does not help; the badges must move, shrink, fade or be left out
   behind text on auth pages. — Done: at 1280×800 and 375×812, light and dark, no auth-page text or link box
   (`/login` both steps, `/signup` both modes, `/reset` both steps, `/waitlist`) intersects a badge's bounding box,
   measured by the tester; all text still 4.5:1. The home page's `OrbitBackdrop` renders exactly as before: if
   `brand.tsx` gets an option, it is optional with today's output as the default and `components/landing-page.test.tsx`
   passes unchanged. A render test pins the auth-page choice (for example the option passed by `AuthShell`).
2. Branch is behind `origin/main` (`d2607f7`, #146 PR 3 merged). `docs/handoffs/2026-12-19-orbit-only.md` changed on
   both sides. — Done: `origin/main` merged, conflict resolved keeping both sides' entries, lint, typecheck, test and
   build re-run after the merge and their results reported.
3. `docs/handoffs/2026-12-19-orbit-only.md` (PR 11 section, "Tester and reviewer: pending", "Not yet verified: phone
   and desktop in a browser…") and `docs/reviews/feature-146-orbit-only-11-pr.md` ("How it was tested", "Reviewer:
   Pending") are stale. — Done: both record the tester results, the three decisions above (issue 1 written as a
   trade-off for Noah to overrule; issue 3 and the `autoFocus` quirk handed to #145), the backdrop fix, and the PR
   description says the PR gets the `needs-human` label with no auto-merge.

Suggestion (not blocking):
- `docs/reviews/feature-146-orbit-only-11-tester.md` ("Home `/`" row) says the home page no longer imports
  `components/auth-ui.tsx`; it still does (`components/landing-page.tsx:6`, `components/pricing.tsx:6` import the
  unchanged `primaryButtonClass`). Correct it in the next tester report.

**HUMAN REVIEW REQUIRED:** `app/login/login-form.tsx`, `app/signup/page.tsx`, `app/signup/registration-form.tsx`,
`app/waitlist/page.tsx`, `components/auth-ui.tsx` (login, sign-up and waitlist pages; the sign-up hint reads
`schoolEmailsOnly()` from `lib/auth/eligibility.ts`, which is not edited). A reviewer PASS will not replace Noah's or
Jake's approval; the PR ends with `needs-human` and no auto-merge.

### Round 2 — 2026-12-21 — reviewed at `e83b872` (code at `ad46590`) — PASS

**Verdict: PASS** (with HUMAN REVIEW REQUIRED, see below; the PR ends with `needs-human` and no auto-merge).

**What changed since round 1.** `9bf384f`: `OrbitBackdrop` takes `badges?: boolean` (default `true`) and skips the
four logo-badge groups when it is `false`; `AuthShell` passes `badges={false}`; `components/auth-ui.test.tsx` pins
no `<image>` and no `r="3.8"` badge circle behind auth pages, rings and glow still present, and four badges on the
default backdrop. `410ad5e` merges `origin/main` `b14eb5a` (#157, #158); only docs conflicted (handoff, PR
description, tester report), resolved keeping both sides. `ad46590` updates the handoff and PR description.
`e83b872` is the tester's round 2 report.

**Checks run by the reviewer at `e83b872`** (local, `safe-env.sh`, live models off):
- `npm run lint`: passed. `npm run typecheck`: passed.
- `npm test`: 178 files passed; 1,768 tests passed, 3 expected failures (known #145 audit `it.fails` cases).
- `npm run build`: passed (only the existing `Google Sans` font override warning).

**Branch state.** `git merge-base origin/main HEAD` = `origin/main` = `b14eb5a`, so the branch is up to date.
Working tree clean.

**Scope.** `git diff --stat origin/main...HEAD`: 16 files, the round 1 15 plus `components/brand.tsx` (10 lines, the
optional prop). All are the change, its tests, or the handoff, review, tester report and PR description. Nothing under
`lib/`, `config/`, `proxy.ts`, `app/auth`, `app/api`, `supabase/` or `package*.json`; no screenshots, scripts, logs,
harnesses or configs. `OrbitBackdrop` has two callers: `components/auth-ui.tsx` (now `badges={false}`) and
`components/landing-page.tsx` (unchanged, default `true`, so the home page renders as before).

**Auth form contract still identical to `main`.** `git diff origin/main...HEAD` is empty for `app/login/actions.ts`,
`app/signup/actions.ts`, `app/reset/actions.ts`, `app/signup/signup-form.tsx`, `app/reset/reset-form.tsx`, `lib/` and
`proxy.ts`, and `main` did not change any auth file between `99deaa8` (round 1 base, where the contract tests were run
against `main`) and `b14eb5a`. The round 2 code change touches only the decorative SVG. The contract tests
(`login-form`, `registration-form`, `reset-form`, `waitlist/page`) pass in the suite above. Fields, actions, hidden
values, intents, eligibility (`schoolEmailsOnly()` read on the server and only used for the hint) and redirects are
unchanged.

**Round 1 problems**
1. Badges over text on desktop — met. Code: `components/brand.tsx` (`badges && NODES.map`), `components/auth-ui.tsx`
   line 50. Test: `components/auth-ui.test.tsx` "auth backdrop" (both cases). Tester round 2: 0 badges on every auth
   page and step at 375×812 and 1280×800, light and dark; home still 4 badges; 16px, 4.5:1, `scrollWidth` and 44px
   sweep clean. `components/landing-page.test.tsx` passes unchanged.
2. Behind `origin/main` — met (merged `b14eb5a`, checks re-run above; tester checked the #158 expired-session path).
3. Stale handoff and PR description — met: both record the tester results, the badge fix, the three decisions (issue 1
   as a trade-off for Noah to overrule, issue 3 and the `autoFocus` quirk for #145) and `needs-human` with no
   auto-merge.

**Checklist.** Items 1–18 and 20–28 stand as met in round 1 (no form, action or copy change since). Item 19 is now
met (no badge overlap, tester measured). Item 5 and 22–24: the sign-up code step is still not verifiable locally
(`enable_confirmations = false`); `signup-form.tsx` is unchanged and its verify markup is pinned by test. Real phones
and a screen reader: not verified here.

**Safeguards.** Unchanged from round 1: secrets, logging, eligibility, early access, RLS, payments and config all
untouched; no model calls, so reserve/reconcile and substitution do not apply; truthful claims met; design tokens met
(no raw colours added in round 2).

**Problems.** None blocking.

Suggestions (not blocking; the updater refreshes these when it writes the final handoff and PR description):
- `docs/reviews/feature-146-orbit-only-11-pr.md` lines 51 and 68 ("Final verdict: pending", "The tester has not
  re-run the full browser pass") and the PR 11 status line in `docs/handoffs/2026-12-19-orbit-only.md` ("waiting for
  the reviewer's next round") are now out of date: record tester round 2 and this PASS.
- Round 1 suggestion on the tester report's "Home `/`" import note is moot: the round 2 row no longer makes that claim.

**HUMAN REVIEW REQUIRED:** `app/login/login-form.tsx`, `app/signup/page.tsx`, `app/signup/registration-form.tsx`,
`app/waitlist/page.tsx`, `components/auth-ui.tsx` (login, sign-up and waitlist pages are under "Needs a human" in
`docs/code_review.md`; the sign-up hint reads `schoolEmailsOnly()` from `lib/auth/eligibility.ts`, not edited).
This PASS does not replace Noah's or Jake's approval: the PR gets the `needs-human` label, no auto-merge, and a
person approves in Slack. Noah should also decide the two-tiles-per-row trade-off on phones.
