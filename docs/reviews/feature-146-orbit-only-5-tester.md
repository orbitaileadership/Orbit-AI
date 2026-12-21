# Tester report: feature/146-orbit-only-5 (#146 PR 5, new home page)

Tested commit `d3a5e05` on 2026-12-21. 2 bugs found (both minor, neither added by this PR). No blocker or major.

Setup: `safe-env.sh npm run dev -- -p 3055` (LIVE_MODELS=off, WAITLIST_MODE=off, local Supabase at 127.0.0.1:54321 from `.env.local`), then `safe-env.sh env WAITLIST_MODE=on npm run dev -- -p 3056` for the waitlist check. Headless Chromium (Playwright) at 375×812 and 1280×800. Synthetic accounts `orbitonly5-a@example.test` and `orbitonly5-b@example.test`. No live model calls. Harness scripts and screenshots stayed in the session scratch folder (`pr5/`), not in the repo. No redirect ever went to port 3000.

## Results by checklist item

| # | Check | Result |
|---|---|---|
| 1 | One `h1`: "Four leading AIs. One $30 plan." | Pass at both sizes and in all four theme modes |
| 2 | Line under it says student plan, Canadian dollars, not open yet | Pass |
| 3 | Pricing: Monthly C$30 / C$40, Yearly C$324 / C$432 (C$27 and C$36 a month), "Save 10%", `aria-pressed` follows the toggle, double clicks and repeat clicks OK | Pass |
| 4 | "Includes CAD $20 of AI usage a month" on both paid plans, no "unlimited" | Pass |
| 5–6 | No "Built by students", "vote", "Choose your AI", "Reply to Claude", web search, voice, image, Python or plugins. Quizzes, flashcards, syllabus deadlines, 3 attachments and saved chats exist in the Orbit code (`app/api/orbit/route.ts`, `components/course-quiz.tsx`, `config/orbit.ts`) | Pass |
| 7 | Provider and school non-affiliation lines present | Pass |
| 8 | Hero small print matches `/signup` (7 days, "Pick your school"). Signed up once as `orbitonly5-a` through "Other school": went to the app at `/` with WAITLIST_MODE off | Pass |
| 10 | Orbit graphic 176×176 (true circle) at both sizes; all 4 logos 43×43, inside the viewport and every clipping ancestor; geometry keeps badges inside even while rotating (0.345 + 0.14 < 0.5) | Pass |
| 11 | System reduced motion: no running animation, ring doesn't move, nothing at opacity 0 at any time | Pass (see bug 2 for the Settings choice) |
| 12 | Computed text sweep: no text node under 16px, including preview, school names, small print, pricing and footer | Pass (0 found, 8 runs) |
| 13 | Contrast sweep of every text node: nothing under 4.5:1 (or 3:1 for large). Gradient "One $30 plan." weakest point 6.05:1 light, 7.54:1 dark | Pass in light, dark, Settings light on dark system, Settings dark on light system |
| 15 | No sideways scroll: `scrollWidth == clientWidth` at 375 and 1280 in all modes; also on `/signup`, `/login`, `/privacy`, `/terms`, `/contact` | Pass |
| 16 | Signed out (both waitlist modes) gets the landing page; signed in, waitlist off, gets the app; new account `orbitonly5-b` with WAITLIST_MODE on lands on `/waitlist`, and `/` sends it back to `/waitlist` | Pass |
| 17 | Get Started (header and hero) and Start free trial go to `/signup`, Log In to `/login`, Pricing to `#pricing`, Privacy, Terms and Contact to their pages. Only these hrefs exist on the page | Pass |
| 18 | No checkout, buy or subscribe link or button | Pass |
| 19 | JS disabled: headline, pricing (monthly), all links render, Get Started still navigates. Slow network (400 ms, 50 KB/s): headline in the HTML at DOMContentLoaded. Signed out the page makes no `/api` or Supabase request (only `document /`). Offline after load: pricing toggle still works | Pass |
| 20 | Tab order: Skip to content, logo, Pricing, Log In, Get Started, Get Started, Monthly, Yearly, Start free trial, Privacy, Terms, Contact. Every stop has a 2px brand focus ring (blue light, light blue dark). Skip link moves focus into `main` | Pass, except tap targets (bug 1) |
| — | `components/landing-page.test.tsx`, `app/design-tokens.test.ts`, `app/page.test.tsx` | 24/24 pass |

## Bugs

### 1. Footer links and home logo are too small to tap on a phone (minor)

- **Where:** signed-out `/`, 375×812 (and desktop). `components/landing-page.tsx` line 119 (footer nav) and line 64 (logo link). Not changed by this PR, but checklist item 20 asks for 44px targets.
- **Steps:** 1. Open `/` at 375×812 signed out. 2. Tab to Privacy, Terms, Contact and the Orbit AI logo, or measure them.
- **Expected:** each link at least 44px tall on a phone.
- **Actual:** Privacy 53×24, Terms 44×24, Contact 58×24, Orbit AI home link 107×37. All other controls are 44–50px tall.

### 2. Settings → Motion "Reduced" still hides the hero for a moment (minor)

- **Where:** signed-out `/` at both sizes, when `orbit.appearance` has `motion: "reduced"` saved on the device (the Settings choice) and the system setting is off. The `:root[data-motion="reduced"]` rule in `app/globals.css` shortens animations but leaves `animation-delay` alone, so `landing-rise` and `landing-preview` still start at opacity 0 (CSS fill `both`). Not changed by this PR.
- **Steps:** 1. Sign in, Settings → General → Motion → Reduced, sign out (or set `localStorage["orbit.appearance"] = '{"motion":"reduced"}'`). 2. Load `/`.
- **Expected:** content shows at once with nothing fading, as with the system reduced-motion setting.
- **Actual:** right after load, the hero graphic, headline, sub-line, button row and preview read opacity 0 (preview up to its 0.25s delay), then appear. Nothing stays hidden: 1.5s later no element is at opacity 0. The system setting has no such flash.

## Notes from reading it as a first-year student (not bugs, for Noah and Jake)

- "Student" vs "Regular": the page never says who can pick Student or who has to pay Regular. "Student · For students" also reads twice.
- The pricing intro says "All prices are in Canadian dollars", then the trial card says "USD $3 total usage" and the paid cards say "tracked in USD". The footnote "depends on the configured CAD/USD exchange rate" is jargon.
- The school strip says "Sign up with your school email at" and then "Any other email works too". Together with "Pick your school to create an account" in the hero, it isn't clear whether a school email is needed (it isn't: sign-up offers "Other school").
- "Access is subject to availability" appears twice. It's true, but it doesn't say there may be a waitlist.
- Out of this PR's scope: the login, sign-up and waitlist desktop side panel (`components/auth-ui.tsx`) still says "Your AIs. Your courses. One place to learn." with ChatGPT, Claude, Gemini and Grok, and the waitlist page says "brings GPT, Claude, Gemini and Grok together". Both now disagree with the home page pitch (planned for PR 11).
- The OrbitBackdrop behind the hero shows large, faded provider logos on desktop (dark mode makes them easiest to see). This was already there before this PR.
- Offline, clicking Get Started opens the browser's own offline error page. That's normal browser behaviour, and dev mode doesn't prefetch.
- The Next.js dev indicator ("N") covers the end of the hero small print at 375. It only appears in dev.

## Not checked

- A real phone and a real screen reader: only emulated in Chromium.
- Orbit answering in the app: `safe-env.sh` unsets `ORBIT_MODE_ENABLED`, so the signed-in app showed the non-Orbit chat view. The home page's "Ask Orbit" claims depend on Orbit being on in production. I checked them against the code only.
- Live models: not allowed, not used.
- No waitlist form entry was submitted. With WAITLIST_MODE on, sign-up put the account on the waitlist directly ("You're on the waitlist").

## Test files added or changed

None.

## Round 2

Tested commit `636daac` (includes the merge of `origin/main` 8ae4ec3) on 2026-12-21. **No bugs found.** Both round 1 bugs are fixed.

Setup: `safe-env.sh npm run dev -- -p 3055` (default mode), then `safe-env.sh env SCHOOL_EMAILS_ONLY=on npm run dev -- -p 3056`. Local Supabase only, LIVE_MODELS off, no live model calls. Headless Chromium (Playwright) at 375×812 and 1280×800, light and dark, each with and without Settings Motion "Reduced" (`localStorage["orbit.appearance"] = '{"motion":"reduced"}'`). 16 page runs in total. Harness scripts and screenshots stayed in the session scratch folder (`pr5r2/`), not in the repo. No redirect went to port 3000.

| Check | Result |
|---|---|
| Round 1 bug 1: tap targets on phone | Fixed. Orbit AI home link 107×44, Privacy 53×44, Terms 44×44, Contact 58×44, at both sizes, both themes, both modes |
| Round 1 bug 2: Settings Motion "Reduced" | Fixed. `data-motion="reduced"` is set before first paint; all `landing-rise` animations run with delay 0 and duration 0.01ms, and no orbit spin runs. A per-frame sampler saw opacity 0 in up to 3 animation frames, but in every run all of them came before `first-paint` (e.g. hidden frames 99–150ms, first paint at 172ms), so nothing is ever painted hidden. System reduced motion: 0 hidden frames, no animations |
| School-email line, default mode | Shows "A listed school needs that school’s email. Not listed? Pick “Other school” to sign up with any email." True: `orbitonly5-c@example.test` via Other school went straight into the app at `/`; `orbitonly5-d@example.test` via Western University was refused with "Use your Western University email (@uwo.ca), or pick a different school." |
| School-email line, SCHOOL_EMAILS_ONLY=on | Shows "Not listed? Pick “Other school” and use a school email from any university or college." True: `orbitonly5-c@example.test` via Other school was refused with "Orbit AI is for students: use your school email address (any university or college)."; `orbitonly5-e@example.edu` via Other school was accepted and went into the app |
| Pricing copy | No "For students" anywhere; intro "Prices are in Canadian dollars. AI usage is measured in US dollars."; trial "7 days · US$3 of AI usage in total"; footnote "Your monthly usage is CAD $20 converted to US dollars at the current exchange rate."; "configured CAD/USD" gone; "Access is subject to availability" exactly once (hero small print) |
| 16px and contrast on changed text | No text under 16px and nothing under 4.5:1 in any run. Changed lines at 16px: school line 6.30:1 light / 7.25:1 dark, pricing intro 9.29 / 9.98, footnote 6.69 / 7.66, footer links 9.29 / 9.98 |
| Sideways scroll | `scrollWidth == clientWidth` (375 and 1280) in every run, both modes |
| Regression | One h1 "Four leading AIs. One $30 plan."; Orbit graphic 176×176 with 4 logo badges (49×49); hrefs only `#main`, `/`, `#pricing`, `/login`, `/signup`, `/privacy`, `/terms`, `/contact`; Monthly CAD $30 / $40, Yearly CAD $324 / $432 (CAD $27 and $36 a month); no page errors |
| Tests | `components/landing-page.test.tsx`, `app/page.test.tsx`, `app/design-tokens.test.ts`, `app/signup/actions.test.ts`: 41/41 pass |

Notes (not bugs, outside this PR):

- In SCHOOL_EMAILS_ONLY=on mode, `/signup` → Other school still says "Sign up with your email address and we’ll email you a code to confirm it." It doesn't say a school email is needed until the student is refused (`app/signup/registration-form.tsx`).
- The strip heading "Sign up with your school email at" reads slightly at odds with "Other school … any email" in default mode, but the line below it now explains it clearly.
- The paid cards still say "tracked in USD" next to the new intro line. That's consistent, just repeated.

Not checked: a real phone, a screen reader, Orbit replies in the app (`safe-env.sh` unsets `ORBIT_MODE_ENABLED`), and live models (not allowed).

Test files added or changed in round 2: none.
