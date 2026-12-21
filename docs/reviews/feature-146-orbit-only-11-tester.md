# Student-tester report — feature/146-orbit-only-11 (#146 PR 11: login and sign-up in the new look)

Tested on December 21, 2026 at `166d6bb`. Base for comparison: `99deaa8` (the branch's merge base), run as a scratch copy
on the same port. Local Supabase `127.0.0.1:54321` and local Mailpit only, `LIVE_MODELS` off, every server started
through the scratch `safe-env.sh` on port 3061, one at a time. Browser: headless Chrome through Playwright, phone
375×812 (touch) and desktop 1280×800, light, dark (system) and dark (Settings theme). Synthetic accounts only:
`orbitonly11-*@example.test`, `orbitonly11-*@uwo.ca`, `orbitonly11-*@example.edu`. No live model calls.

**0 bugs introduced by this PR found.** 3 minor issues noted (1 from this PR's layout choice, 2 that already exist on
`main`). Sign-in behaviour is identical to the base.

## Issues

### 1. Phone: two tiles per row puts "Other school" at the fold and the form a screen lower (minor, this PR)

- Where: `/signup`, 375×812, `app/signup/registration-form.tsx` line 19 (`grid-cols-2 sm:grid-cols-3`).
- Steps: open `/signup` on a phone; look at the first screen; tap "Other school".
- Base: tile grid ends at 589px, "Other school" tile starts at 485px (fully on the first screen); after picking it the
  email field starts at 759px.
- This PR: grid ends at 865px, "Other school" starts at 761px and is cut by the bottom of an 812px screen; the email
  field starts at 982px (+223px). A student whose school isn't listed has to scroll to find their option.
- The names now fit without being cut (the reason for two columns), so this is a trade-off, not a defect. A smaller
  option: keep three columns on phones with the names at 16px wrapping to three lines, or move "Other school" first.
  Your call; I would not block on it.

### 2. Desktop: the fixed Orbit graphic's logo badges sit on top of text and links (minor, already on main)

- Where: every auth page at 1280×800 (`components/brand.tsx` `OrbitBackdrop`, used by `AuthShell`).
- The badges are an absolutely positioned SVG painted above the page text. At 1280×800 the Anthropic badge covers part
  of the "Orbit AI" wordmark, the OpenAI badge covers part of the side panel heading, the Gemini badge sits on the
  school list, and the xAI badge covers "Get started" on `/login` and **"Sign out" on `/waitlist`** (hard to read).
  `pointer-events: none`, so the links still work (checked with `elementFromPoint`: nothing covered for clicks).
- Same placement on the base (screenshot compared), so not caused by this PR, but item 19 "nothing clipped" is only
  true for clipping, not for overlap.

### 3. Network off: submitting any auth form replaces the page with "This page couldn't load" and loses the typed email (minor, already on main)

- Where: `/login`, `/signup`, `/reset`, both sizes.
- Steps: fill the form, go offline, submit.
- Result: Next's default error screen "This page couldn't load. Reload to try again, or go back." with Reload and Back.
  Not stuck in "Signing in…", it recovers on Reload, but the typed email is gone. Identical on the base, so out of
  scope here (action code untouched), as the checklist says.

## Checklist results

| Flow | 375 | 1280 | Result |
|---|---|---|---|
| Login wrong password | light, dark | light, dark | "Email or password is incorrect." in `role=alert`, email kept, password cleared. Same as base. |
| Login malformed email | yes | yes | Browser validation ("Please include an '@'…"), no request. |
| Login unverified → code step | yes | yes | Status "Your email isn't verified yet. We sent a code to …"; code field `name=code`, `one-time-code`, numeric, maxLength 10, required. |
| Wrong code / Send a new code / Back | yes | yes | "That code is wrong or expired…"; "We sent a new code to …"; Back returns to credentials with the email kept. |
| Correct code → signed in | yes | yes | Lands on `/` (code minted with the local admin API, see limits). |
| `?error=link_expired`, `not_uwo`, `missing_code` | all themes | all themes | Each shows its notice in `role=status`. Unknown `?error=bogus<script>` shows nothing. |
| Forgot password → `/reset` | yes | yes | Link goes to `/reset`, now 44px tall. |
| `/signup` default hints | yes | yes | No school: "Choose your school…". Western: "@uwo.ca"; TMU: "@torontomu.ca or @ryerson.ca"; Other: "Sign up with any email address…". |
| Western + gmail | yes | yes | Server wording "Use your Western University email (@uwo.ca), or pick a different school." Email kept. |
| Weak / mismatched password | yes | yes | "Include at least one letter and one number." / "Passwords don't match." |
| Existing account | yes | yes | "An account with this email already exists. Sign in instead." (plain text, as on base). |
| Switch schools keeps typed text | yes | yes | Email and password kept switching Western → Toronto → Other; label and placeholder follow the school. |
| Switching school during sign-up verification | — | — | Not reachable locally (see limits). |
| `SCHOOL_EMAILS_ONLY=on` | light, dark | light, dark | Other school says "Use a school email from any university or college…" before typing; gmail refused with "Orbit AI is for students: use your school email address (any university or college)." on sign-up (Other and Western) and on login; `@example.edu` with Other school signs up. |
| End to end | light, dark | light, dark | Sign-up at Western (`@uwo.ca`) and Other school (`@example.test`), signed-in `/login` and `/signup` redirect to `/`, sign out, sign in, reset (unknown email gives the same neutral message, wrong code, mismatch, empty code "Enter the code from your email.", Send a new code, Change email keeps the email), old password then refused, new password signs in. |
| `/waitlist` (`WAITLIST_MODE=on`) | light, dark | light, dark | Signed out → `/login`; early-access account → `/`; waitlist account sees only its own email (an 80-character email wraps inside the card), "Joined December 20, 2026" (Toronto date), new pitch. Non-affiliation line shows on phone only (hidden at `lg`, the side panel has its own). Sign out 62×44px, signs out to `/login`, `/waitlist` then → `/login`. |
| Desktop side panel | light, dark | — | "Four leading AIs. One AI for school.", pitch paragraph, four company chips (OpenAI, Anthropic, Google on one row, xAI wraps to a second row at 384px), non-affiliation line, school names at 16px in two columns, nothing clipped; panel 216–600px, fits in 800px height. |
| Sweeps | every page and step | every page and step | No text under 16px, no contrast under 4.5:1 (tiles selected and unselected, `danger` alerts, status messages, links) in light, dark and Settings-dark, `scrollWidth` = viewport everywhere, every button, link, input and tile ≥44px tall (base had "Forgot password?" 21px, "Get started" 21px, "Send a new code"/"Back" 24px; now 44px). |
| Keyboard | yes | yes | Tab order follows the screen on login, sign-up and reset; focus style visible on every stop; tiles select with Space and Enter. Arrow keys don't move between tiles (each tile is its own Tab stop) — same as base. |
| Home `/` | light, dark | light, dark | Unchanged; home still imports the unchanged `primaryButtonClass` from `components/auth-ui.tsx` (`components/landing-page.tsx`, `components/pricing.tsx`). Sweep clean. (Corrected by the updater after review round 1.) |

**Same as base (not bugs from this PR):** after signing in an unverified account, focus doesn't land on the code field even
though it has `autoFocus` (`document.activeElement` is the body on both branches; on `/reset` focus does land on the
code field). Worth a separate look; it isn't in this PR's scope.

**Sign-in behaviour vs base:** the same alerts, the same steps, the same redirects and the same offline result on both
branches. The `login-form.tsx` diff only changes link class names. No behaviour differences found.

Unit tests: `npx vitest run` on the auth, sign-up, reset, waitlist, auth-ui, design-tokens, `lib/auth`, `app/page` and
landing-page tests: 15 files, 128 tests passed.

## Not checked, and why

- **The sign-up code step** (wrong code, Send a new code, Change email, switching schools mid-verification): local
  Supabase has `enable_confirmations = false`, so sign-up signs straight in. I didn't change the shared local config.
  The login code step was checked with unverified accounts made through the local admin API.
- **Real codes from email:** the local email templates contain a link, not a 6-digit code, so Mailpit had no code to
  read. Codes for verify and reset were minted with the local admin `generate_link` (the same OTP Supabase checks).
  Real emails did arrive in Mailpit ("Confirm your email address", "Reset your password").
- Real phones, screen readers, production build (dev server only), the Vercel environment.

## Files

- Added: this report. No test files added or changed.
- Scratch (not committed): `/tmp/claude-0/s/782726663303/scratchpad/pr11/` (Playwright scripts, screenshots in
  `shots/`, server logs, base copy `main-src/`).

## Round 2 — December 21, 2026, at `ad46590` (backdrop fix `9bf384f`, merge `410ad5e` of `origin/main` `b14eb5a`)

**No bugs found.** Same setup as round 1: local Supabase and Mailpit only, `LIVE_MODELS` off, one server at a time on
port 3061 through `safe-env.sh` (default, `SCHOOL_EMAILS_ONLY=on`, `WAITLIST_MODE=on` with a synthetic
`EARLY_ACCESS_EMAILS`), headless Chrome at 375×812 (touch) and 1280×800, light, dark and Settings-dark. Synthetic
`orbitonly11-r2*@example.test` / `@uwo.ca` / `@example.edu` accounts, plus `orbitonly11-wl@example.test` and
`orbitonly11-access@example.test`.

| Check | Result |
|---|---|
| Badges behind auth pages (measured) | 0 badges, 3 rings on every auth page and step: `/login`, `?error=link_expired`, login code step, `/reset` and its code step, `/signup` (no school, Other school, listed school) in default and school-only mode, `/waitlist`. 0 overlaps between a badge and any text line, link, button, input or logo, both sizes, light and dark. |
| By eye | Desktop: the wordmark, side panel heading, school list, "Get started" and "Sign out" are clear (round 1 issue 2 is fixed). Rings and glow are still there and look as before; hairline rings pass behind the side panel text without hurting reading. Phone: only the faint outer ring shows at the edges. |
| Home `/` | 4 badges, 4 logo images, 3 rings at both sizes, light and dark. Looks as before. |
| Sweep (16px, contrast, `scrollWidth`, 44px) | Every page and step above, in all three themes and at both sizes: no text under 16px, nothing under 4.5:1, `scrollWidth` = viewport, every control ≥44px. On home, the only result is the visually hidden "Skip to content" link (1×1 until focused), which is expected. |
| Login | Wrong password, malformed email, long email, unverified → code step, wrong code, Send a new code, Back keeps email, correct code → `/`. Same messages as round 1, both sizes, light and dark. |
| Sign-up (default) | Western + gmail refused with the school message, email kept; switching schools keeps typed text; weak and mismatched passwords; Western `@uwo.ca` and Other school `@example.test` sign up, signed-in `/login` and `/signup` → `/`, sign in again, "An account with this email already exists. Sign in instead." |
| Sign-up (school-only) | Other school hint "Use a school email from any university or college…"; gmail refused on sign-up (Other, Western) and login with "Orbit AI is for students: use your school email address (any university or college)."; `@example.edu` signs up. |
| Reset | Forgot password → `/reset`; unknown email neutral message; Change email keeps email; wrong code, mismatch, empty code, Send a new code; new password works, old one refused. Focus lands on the code field. |
| Waitlist | Signed out → `/login`; waitlist account sees only its own email (80-character email wraps in the card); Sign out 62×44 → `/login`, `/waitlist` then → `/login`; early-access account → `/`. |
| Expired session (#145 PR 4, from the merge) | Signed in, opened Courses, cleared cookies, submitted a manual course: `/api/courses` answered 401 and the app went to `/` (signed-out home, no error text), "Log In" → `/login`, signing in again works, both sizes. The PR's diff against `origin/main` touches only auth pages, `components/brand.tsx` (badges default on) and docs, so this path runs main's code unchanged; nothing differed, so no side-by-side run of main was needed. No behaviour differences found. |
| Unit tests | `npx vitest run` on auth-ui, landing page, home, login, sign-up, reset, waitlist, design tokens, `lib/auth`, `lib/courses`: 28 files, 232 tests passed. |

Note for whoever reruns this: the waitlist mode needs `EARLY_ACCESS_EMAILS=orbitonly11-access@example.test` on the
server command. Without it the "early-access" account correctly lands on `/waitlist` (the env has no early-access list).
That's a test setup detail, not a bug.

The fullPage screenshots at 1280 show the side panel faded because its `landing-rise` animation replays when the
capture resizes. In the viewport its opacity is 1, so that's a capture artifact, not a bug.

**Not checked:** the sign-up code step (local `enable_confirmations = false`, as in round 1); real phones, screen
readers, the production build and Vercel. Round 1 issues 1 (two tiles per row on phone) and 3 (offline submit) are
unchanged, as decided.

**Files:** this section only. No test files added or changed. Scratch (not committed):
`/tmp/claude-0/s/782726663303/scratchpad/pr11r2/` (scripts, `shots/`, server logs).
