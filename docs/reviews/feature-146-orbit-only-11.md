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
