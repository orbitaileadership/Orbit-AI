Part of #146

## What students can now do

Students who sign in, sign up, reset a password or land on the waitlist now see the same plain look and wording as Orbit's home page. All text on these pages is at least 16px, including school names and the small print. The side panel on computers describes Orbit the same way the home page does: one AI for school that works with AIs from OpenAI, Anthropic, Google and xAI. When "school emails only" is on, picking "Other school" now says up front that a school email is needed, instead of the student finding out when refused. How signing in and signing up work has not changed.

## What changed

**Shared sign-in parts (`components/auth-ui.tsx`)**
- Side panel (computers only): headline "Four leading AIs. One AI for school.", the home page sentence about OpenAI, Anthropic, Google and xAI, their logos with company names, and the line "Orbit AI isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI." The old "Your AIs. Your courses. One place to learn." and the ChatGPT / Claude / Gemini / Grok list are gone.
- School names in the side panel are 16px (were 10px), two per row.
- Link buttons ("Send a new code", "Back", "Change email", "Sign out") and text links are at least 44px tall.
- The orbit graphic behind these pages keeps its rings and glow but no longer draws the four logo badges, which sat on top of the Orbit AI name, the side panel and the "Get started" and "Sign out" links on computers. The side panel already shows the four logos.

**Orbit graphic (`components/brand.tsx`)**
- `OrbitBackdrop` takes an optional `badges` setting, on by default, so the home page looks exactly as before. Sign-in pages turn it off.

**Sign-up (`app/signup/page.tsx`, `app/signup/registration-form.tsx`)**
- School tile names and the school disclaimer are 16px (were 11px). Tiles are two per row on phones and three on wider screens, so full names fit.
- The Other school hint is true in both modes: "Sign up with any email address…" by default, "Use a school email from any university or college…" when `SCHOOL_EMAILS_ONLY=on`. The page reads the setting on the server with `schoolEmailsOnly()` and passes it to the form. The server still decides which emails are accepted.

**Waitlist (`app/waitlist/page.tsx`)**
- New pitch sentence; long emails wrap on phones; the provider non-affiliation line on phones.

**Login (`app/login/login-form.tsx`)**
- "Forgot password?" is at least 44px tall.

**Tests**
- `app/design-tokens.test.ts`: the temporary allowance for small text in the sign-up files is removed.
- New: `app/login/login-form.test.tsx`, `app/signup/registration-form.test.tsx`, `app/reset/reset-form.test.tsx`, `app/waitlist/page.test.tsx`, `components/auth-ui.test.tsx`. They pin every form's action, field names and attributes, hidden values and submit intents, both hint modes, the server page passing `schoolEmailsOnly()`, the redirects and the new copy. `components/auth-ui.test.tsx` also pins that sign-in pages draw no logo badges and that the default graphic still draws four.

**Not changed:** `app/*/actions.ts`, `lib/auth/**`, `config/institutions.ts`, `proxy.ts`, `app/auth/**`, `app/api/waitlist/**`, `lib/supabase/**`, server error messages, and the main button style (`primaryButtonClass`), which the home page and pricing still import from `components/auth-ui.tsx`.

## How it was tested

All checks ran locally through `safe-env.sh` with live models off, local Supabase and synthetic accounts only, after merging the latest `main`:
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 178 files, 1,768 passed, 3 expected failures (known #145 audit cases)
- `npm run build`: passed

**Student-tester** (report: `docs/reviews/feature-146-orbit-only-11-tester.md`), phone 375×812 and desktop 1280×800, light, dark and Settings-dark: no bugs from this PR. Sign-up at a listed school and at Other school, sign out, sign in and password reset work end to end. Both email modes show the right hint, and refused emails still show the server's message. Redirects are the same as on `main`. No text under 16px, no contrast under 4.5:1, no sideways scroll, every button, link and tile at least 44px tall, keyboard works on every page. Three small issues:
1. On a phone, two school tiles per row puts "Other school" at the bottom edge of the first screen and the form further down. **Kept on purpose, for Noah to overrule:** two per row is what lets full school names fit at 16px. Alternatives if overruled: three per row with names wrapping, or "Other school" first.
2. On a computer, the orbit graphic's logo badges sat on top of text and links. **Fixed in this PR** (see above). Measured afterwards in a browser: no badge touches any text, link, button, input or image on `/login` (including the code step and an error notice), `/reset` (both steps), `/signup` (no school, Other school, a listed school, in both email modes) and `/waitlist`, at both sizes, light and dark. The home page still shows all four badges.
3. Submitting a form with the network off shows Next's "This page couldn't load" screen and the typed email is lost. Same on `main`; **left for #145**, because fixing it changes how the forms submit. Also left for #145: after signing in to an unverified account, the cursor doesn't land in the code box (same on `main`).

Not checked locally: the sign-up code step (local Supabase signs new accounts straight in). The login code step was checked.

**Student-tester round 2** (same report, after the badge fix and the merge with the latest `main`): **no bugs**. 0 logo badges on every sign-in, sign-up, reset and waitlist page and step at phone and desktop size, light and dark; the home page still shows all four. The 16px, contrast, sideways-scroll and 44px sweep is clean on every page. Login, sign-up in both email modes, reset, waitlist and the expired-session path from `main` all behave as in round 1.

## Reviewer

Round 1: CHANGES_REQUESTED with three items (the badge overlap, merging `main`, and updating this description and the handoff); all three are done. Round 2: **PASS, with HUMAN REVIEW REQUIRED**. The reviewer confirmed the sign-in, sign-up and reset forms, actions, eligibility and redirects are identical to `main`. Review file: `docs/reviews/feature-146-orbit-only-11.md`. The reviewer agreed with the three decisions above.

**This PR gets the `needs-human` label and no auto-merge.** It waits for Noah or Jake to approve in Slack.

## HUMAN REVIEW REQUIRED

This PR changes the login, sign-up, password reset and waitlist pages, which need a human to approve:
- `app/login/login-form.tsx` (login page)
- `app/signup/page.tsx`, `app/signup/registration-form.tsx` (sign-up page; the hint reads `schoolEmailsOnly()` on the server)
- `app/waitlist/page.tsx` (early-access waitlist page)
- `components/auth-ui.tsx` (shared sign-in look; also imported by the home page and pricing for its button style, which is unchanged)
- `components/brand.tsx` (the orbit graphic gets an optional setting to hide its logo badges; on by default, so the home page is unchanged)

Please check that no sign-in logic changed: no action, `lib/auth`, `proxy.ts` or Supabase file is in the diff, and the new form tests match `main`.

**Noah, please decide:** school tiles are two per row on phones so full names fit at 16px. The cost is that "Other school" starts at the bottom of the first screen and the form is further down. Keep it, or switch to three per row with names wrapping, or put "Other school" first.

## Not verified yet

- The sign-up code step (local Supabase signs new accounts straight in; the login and reset code steps were checked).
- Real phones and a screen reader (checked only in headless Chrome at phone and desktop size).
- Staging and production after deploy.
- Next step: Noah or Jake approves in Slack; after merge, check `/login`, `/signup` and `/waitlist` on the Vercel deploy at phone and desktop size.

## Rollback

Revert the PR. No data, settings or database are affected.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
