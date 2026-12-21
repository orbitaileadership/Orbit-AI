Part of #146

## What students can now do

Students who sign in, sign up, reset a password or land on the waitlist now see the same plain look and wording as Orbit's home page. All text on these pages is at least 16px, including school names and the small print. The side panel on computers describes Orbit the same way the home page does: one AI for school that works with AIs from OpenAI, Anthropic, Google and xAI. When "school emails only" is on, picking "Other school" now says up front that a school email is needed, instead of the student finding out when refused. How signing in and signing up work has not changed.

## What changed

**Shared sign-in parts (`components/auth-ui.tsx`)**
- Side panel (computers only): headline "Four leading AIs. One AI for school.", the home page sentence about OpenAI, Anthropic, Google and xAI, their logos with company names, and the line "Orbit AI isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI." The old "Your AIs. Your courses. One place to learn." and the ChatGPT / Claude / Gemini / Grok list are gone.
- School names in the side panel are 16px (were 10px), two per row.
- Link buttons ("Send a new code", "Back", "Change email", "Sign out") and text links are at least 44px tall.

**Sign-up (`app/signup/page.tsx`, `app/signup/registration-form.tsx`)**
- School tile names and the school disclaimer are 16px (were 11px). Tiles are two per row on phones and three on wider screens, so full names fit.
- The Other school hint is true in both modes: "Sign up with any email address…" by default, "Use a school email from any university or college…" when `SCHOOL_EMAILS_ONLY=on`. The page reads the setting on the server with `schoolEmailsOnly()` and passes it to the form. The server still decides which emails are accepted.

**Waitlist (`app/waitlist/page.tsx`)**
- New pitch sentence; long emails wrap on phones; the provider non-affiliation line on phones.

**Login (`app/login/login-form.tsx`)**
- "Forgot password?" is at least 44px tall.

**Tests**
- `app/design-tokens.test.ts`: the temporary allowance for small text in the sign-up files is removed.
- New: `app/login/login-form.test.tsx`, `app/signup/registration-form.test.tsx`, `app/reset/reset-form.test.tsx`, `app/waitlist/page.test.tsx`, `components/auth-ui.test.tsx`. They pin every form's action, field names and attributes, hidden values and submit intents, both hint modes, the server page passing `schoolEmailsOnly()`, the redirects and the new copy.

**Not changed:** `app/*/actions.ts`, `lib/auth/**`, `config/institutions.ts`, `proxy.ts`, `app/auth/**`, `app/api/waitlist/**`, `lib/supabase/**`, server error messages, and the main button style used by the home page.

## How it was tested

<!-- To be finalized after the student-tester and reviewer rounds. -->
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 170 files, 1,685 passed, 8 expected failures (#145 audit, unchanged)
- `npm run build`: passed
- All run locally through `safe-env.sh` with live models off and local Supabase.
- Phone (375×812) and desktop (1280×800) checks: pending (student-tester).

## Reviewer

Pending. Checklist: `docs/reviews/feature-146-orbit-only-11.md`.

## HUMAN REVIEW REQUIRED

This PR changes the login, sign-up, password reset and waitlist pages, which need a human to approve:
- `app/login/login-form.tsx` (login page)
- `app/signup/page.tsx`, `app/signup/registration-form.tsx` (sign-up page; the hint reads `schoolEmailsOnly()` on the server)
- `app/waitlist/page.tsx` (early-access waitlist page)
- `components/auth-ui.tsx` (shared sign-in look; also imported by the home page and pricing for its button style, which is unchanged)

Please check that no sign-in logic changed: no action, `lib/auth`, `proxy.ts` or Supabase file is in the diff, and the new form tests match `main`.

## Not verified yet

- Real phones, a screen reader, staging and production after deploy.
- Next step: Noah or Jake approves in Slack; after merge, check `/login`, `/signup` and `/waitlist` on the Vercel deploy at phone and desktop size.

## Rollback

Revert the PR. No data, settings or database are affected.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
