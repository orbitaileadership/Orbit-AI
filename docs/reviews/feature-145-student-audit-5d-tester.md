# Student-tester report — feature/145-student-audit-5d (commit 33c3aa9)

**2 bugs found** (1 blocker, 1 major; same root cause).

Harness: Vite + Playwright, headed `/usr/bin/google-chrome` under `xvfb-run -a`, outside the repo at
`/tmp/claude-0/s/050387677479/scratchpad/5d-harness` (`login.mjs`, `signup.mjs`, `leak.mjs`, `focus.mjs`, outputs
`login.out`, `signup.out`, screenshots in `shots/`). It mounts the real `LoginForm` and `RegistrationForm`/`SignUpForm`
inside the real `AuthCard`, with `app/globals.css` + Tailwind, React 19.2.8 in StrictMode. `./actions` is stubbed by
importer with copies of the real action logic (real `isAllowedEmail`, `notAllowedMessage`, `emailFitsInstitution`,
`passwordProblem`, real error strings) and a fake Supabase; `next/navigation` gives the real `unstable_rethrow`,
`redirect` and `notFound` from `node_modules/next`. A failure is `throw new TypeError("Failed to fetch")`, offline uses
`context.setOffline(true)`. A baseline build of the `origin/main` versions of the three form files
(`dist-base`) was used to confirm regressions. Synthetic data only (student1@example.test, student1@uwo.ca,
taken@example.test). No dev server, no Supabase, no live models.

## Bug 1 — Blocker: the password shows in plain text in the "Verification code" box

- **Where:** `/signup` code step (every new student) and `/login` code step (unverified account); 375×812 and
  1280×800, light and dark. Cause: `submitWithoutReset` (`components/auth-action.ts:49-56`) stops React's form reset,
  but the details/credentials form and the code-step form are the same `<form>` element in the same position, so React
  reuses the password `<input>` (4th child: `Field` password → `Field` code, no `key`) as the code input and its value
  carries over, with `type` changed from `password` to `text`. `app/signup/signup-form.tsx:27-46`,
  `app/login/login-form.tsx:21-41`.
- **Steps:**
  1. Open `/signup`, pick "Other school".
  2. Type `student1@example.test`, password `Synthetic-pw-9xq` in both boxes, press "Create account".
  3. The server answers with the code step ("We sent a 6-digit code to …").
- **Expected:** "Verification code" box empty (as on `main`).
- **Actual:** the box shows `Synthetic-pw-9xq` in clear text (screenshot `shots/signup-code-prefilled-375.png`).
  If the student types the code, it gets appended ("Synthetic-pw-9xq123456"), and Verify then answers
  "Enter the code from your email." Pressing Verify or "Send a new code" also sends the password again as the
  `code` field. Same on `/login`: sign in to an unverified account → code box shows the password
  (`shots/login-code-prefilled-375.png`). Baseline `main` build: code box `""` in both cases.
- **Test added:** none (no DOM library in the repo's vitest setup; shown by `leak.mjs` in the harness).

## Bug 2 — Major: "Back" / "Change email" puts the code (or old password) in the password box

- **Where:** `/login` code step "Back" and `/signup` code step "Change email"; both sizes. Same cause as Bug 1, the
  other way round (code input reused as the password input).
- **Steps:**
  1. `/signup`, "Other school", create an account as in Bug 1 to reach the code step.
  2. Type `111222` in the code box, press "Change email".
- **Expected:** password and confirm boxes empty (as on `main`), or both holding the typed password.
- **Actual:** password box holds `111222` (six dots), confirm box empty. Submitting as-is gives
  "Passwords don't match."; typing a password after the dots gives a wrong password. On `/login`, "Back" after
  typing a code leaves `654321` in the password box, so the next "Sign in" answers "Email or password is incorrect."
  with no clue why. Baseline `main`: both `""`.

## Checklist items 1–16

| # | Result |
|---|---|
| 1 Sign-in keeps page | Met (harness, both sizes, light/dark): "Orbit couldn’t be reached. Check your connection, then try again." in `role=alert`, email + password kept, button "Sign in" enabled, no boundary/page swap. |
| 2 Sign-up keeps page | Met at Western and Other school: school stays checked, email and both passwords kept, offline shows "You’re offline. Reconnect, then try again.", "Create account" works again. |
| 3 Code steps | Met for Verify, Send a new code, Back (login) and Verify, Send a new code, Change email (sign-up): same step, same email, typed code kept, one call each with the right `intent`. |
| 4 Plain message | Met: exact strings online/offline; no "Failed to fetch"/TypeError/NEXT_ text on the page. |
| 5 Retry | Met: one call per submit after failure; double-click while pending (800 ms delay) sent 1 call on Sign in, Create account and Verify; all buttons disabled while pending. |
| 6 Redirect | Met in harness only: real `redirect("/")` reached the error boundary as `NEXT_REDIRECT;replace;/;307;`, `notFound()` as `NEXT_HTTP_ERROR_FALLBACK;404`, no connection message. Real navigation awaiting staging. |
| 7 No password leak | Met for storage/URL/cookies/attributes/console (none contain the password). **But see Bug 1: the password is shown on screen in clear text and re-sent as `code`.** |
| 8 Sign-up keeps passwords | Met: wrong school, not allowed, mismatch, already exists, too short (noValidate) all keep email + both passwords. |
| 9 Sign-in password rule | Met: cleared after "Email or password is incorrect." and "Enter a valid email address." (email kept); kept after a connection failure. Note: Bug 2 refills it with the code after Back. |
| 10 School change clears error | Met: Western→Other, Western↔Toronto→Waterloo; no empty alert box left; email/passwords kept; error does not return on switching back. A connection error is also hidden on school change. |
| 11 Server still decides | Met: same wrong email at Toronto → server's Toronto error; Other + allowed email → code step; `institution` sent matches pick. |
| 12 Code step on school change | Met: stays on code step, email kept; a code-step error ("That code is wrong or expired…") stays; "We sent a new code…" status stays. |
| 13 Phone/desktop | Met: no sideways scroll at 375 and 1280, light and dark; layout as #159 base. |
| 14 Accessibility | Mostly met: `role=alert`; contrast 6.04 (light) / 7.05 (dark); after a failure focus stays on the pressed button (not body), Enter resubmits with intent `signin`/`signup`; Tab order email → password → Forgot password? → Sign in. Pre-existing (same on main): focus drops to `<body>` while the button is disabled during pending, and the code box's `autoFocus` never fires (input is reused, not mounted). A second identical failure leaves the same alert text, so screen readers may not re-announce it. |
| 15 Signed out | Diff: `app/login/page.tsx`, `app/signup/page.tsx` unchanged; no route/server files. Real redirect awaiting staging. |
| 16 Normal flow | Field names/types/intents unchanged; happy path reaches the code step on both forms — but with Bug 1. |

Unit tests: `npx vitest run components/auth-action.test.ts app/login app/signup` → 3 files, 29 tests passed.

## Not checked

- Real Next server-action round trips, real Supabase sign-in/sign-up/verify, a request that reached the server
  then dropped, real navigation after redirect, pre-hydration submit replay: awaiting staging (no dev server against
  real credentials by instruction).
- Screen-reader output (only role checked).

Test files added or changed: none.

## Round 2 — commit a414868 (each step's `<form>` has its own key)

**No bugs found.** Bug 1 and Bug 2 are fixed. Same harness, rebuilt from a414868 (`r2.mjs`, `leak.mjs`, `login.mjs`,
`signup.mjs`, `backfocus.mjs`; outputs `r2.out`, `login-r2.out`, `signup-r2.out`), 375×812 and 1280×800.

- **Bug 1 retest:** code box is `""` on arrival from sign-up (Other school) and from an unverified sign-in, at both
  sizes. Verify sends only `email`, `code` (the typed `654321` / `123450`), `intent` (+ `institution` on sign-up).
  Screenshot `shots/r2-signup-code-375.png`.
- **Bug 2 retest:** after Back (login) and Change email (sign-up), password and confirm boxes are `""`, email kept.
- **Sweep:** no input with a type other than `password` held the typed password at any step (details, code step,
  after Verify, after Send a new code, after Change email), at either size.
- **autoFocus:** now fires; focus is on the code box on arrival at the code step (it was `<body>` before; the input
  is now newly mounted).
- **Items 1–3 and 7–10:** `login.mjs` and `signup.mjs` re-run at both sizes, light and dark; output is identical to
  round 1 except for the fixed lines (code box empty, password empty after Back/Change email, code-step focus).
  Connection failure keeps step, email, both passwords and typed code for every intent with the plain message; one
  call per submit; no password in storage, URL, cookies, attributes or console; sign-up keeps both passwords after
  each details error; sign-in clears the password after a server error and keeps it after a connection failure;
  school change clears only the details error and it doesn't come back.
- **Note (same on main, not a bug in this PR):** after Back / Change email succeeds, focus is on `<body>` (the
  pressed button is gone with the old form). Baseline `main` build does the same.
- Unit tests: `npx vitest run components/auth-action.test.ts components/auth-forms.test.tsx app/login app/signup`
  → 4 files, 31 tests passed.
- Still awaiting staging: real server-action round trips, real Supabase, real navigation after redirect.

Test files added or changed by the tester: none.

## Round 3 — commit 93a11b0 (includes main 5364505 with #159 and #163)

**No bugs found.** Harness rebuilt against 93a11b0 (real restyled `login-form.tsx`, `registration-form.tsx`,
`auth-ui.tsx`, `app/globals.css`); action stubs still mirror `app/login/actions.ts` / `app/signup/actions.ts`, which
are unchanged. Scripts `login.mjs`, `signup.mjs`, `r2.mjs`, `leak.mjs`, new `r3layout.mjs`; outputs `*-r3.out`,
screenshots `shots/r3-*.png`. 375×812 and 1280×800, light and dark.

- **Items 1–6:** `login.mjs` and `signup.mjs` output is identical to round 2 (port numbers aside). Connection failure
  on Sign in, Verify, Send a new code, Back (login) and Create account, Verify, Send a new code, Change email (sign-up):
  exact message ("Orbit couldn’t be reached. Check your connection, then try again." / offline "You’re offline.
  Reconnect, then try again."), step, school, email, both passwords and typed code kept, buttons re-enabled, no
  "Failed to fetch". Retry sends one call per submit; double-click while pending sends one call; Enter sends the
  right intent; each button sends its intent. `redirect("/")` reaches the boundary as `NEXT_REDIRECT;replace;/;307;`
  (sign-in, code verify, sign-up), `notFound()` as `NEXT_HTTP_ERROR_FALLBACK;404`; no connection message.
- **Bug 1 / Bug 2:** code box empty on arrival (sign-up and unverified sign-in) with focus in it; password and confirm
  empty after Back / Change email; Verify sends only the typed code. Still fixed.
- **Password sweep:** no non-`password` input ever held the typed password; none in storage, URL, cookies,
  attributes or console.
- **Item 9:** password cleared after "Email or password is incorrect." and the not-allowed error (email kept); kept
  after a connection failure.
- **Item 10:** school change hides only the details error (no empty alert box), typed values stay, error doesn't
  return on switching back; the server's error still shows for the new school; code-step error stays.
- **Layout/contrast with #159's styles:** no sideways scroll; alert fully on screen (also with a long synthetic
  email); alert contrast 6.04 light / 7.05 dark; every visible enabled text in the form area ≥ 4.5:1; every form
  control, link and school tile ≥ 44 px tall and on screen. Only flag was the desktop aside's "One AI for school."
  gradient text, which the script can't measure (transparent fill with a background-clip gradient); on screen it
  reads clearly in both themes (`shots/r3-login-fail-1280-dark.png`). Not from this PR.
- Unit tests: `npx vitest run components/auth-action.test.ts components/auth-forms.test.tsx components/auth-ui.test.tsx app/login app/signup` → 7 files, 52 tests passed.
- Still awaiting staging: real server-action round trips, real Supabase, real navigation after redirect.

Test files added or changed by the tester: none.
