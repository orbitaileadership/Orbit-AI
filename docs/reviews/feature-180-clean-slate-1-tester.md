# Tester report: feature/180-clean-slate-1 (af858f1)

**1 bug found** (minor).

## 1. Orbit's tab icon nearly disappears on dark tabs, and may on an iPhone home screen (minor)

- **Where:** `/` and the 404 page, phone and desktop. `app/layout.tsx` line 10 (`icons`).
- **Steps:**
  1. Run the app and open `/` in a browser with a dark tab bar.
  2. Look at the tab icon. On an iPhone, also use "Add to Home Screen".
- **Expected:** the Orbit icon is easy to see, as it was in the old app.
- **Actual:** the icon file loads (200, 512x512), but `orbit-mark.png` is a near-black mark on a transparent background. Drawn at 16px and 60px on dark tab colours (`#202124`, `#35363a`) and on black, it almost vanishes. The old `app/icon.png` and `app/apple-icon.png` were a white mark on solid black and stay clear on every background. The page itself inverts the mark in dark mode; an icon can't use that CSS.
- **How it was checked:** by drawing the old and new icons side by side on those colours, not in a real browser tab bar or on an iPhone.
- **Test added:** none.

## What passed

- **Fresh clone, no `.env.local`:** `npm ci` and `npm run dev -- -p 3080` work; `/` returns 200 with no terminal errors. Lint, typecheck, build and 91 tests in 4 files pass.
- **Page (dev and production; 375x812 and 1280x800; light and dark; screenshots viewed):** the wordmark is visible, the line is exactly "A new Orbit is on the way.", and nothing scrolls sideways. No console errors or hydration warnings. The title is "Orbit AI" and the description is the same line as the page.
- **Zoom:** 200% on phone, 200% and 400% on desktop, and doubled text size on phone all fit.
- **Refresh, offline, back:** double refresh and Back work. An offline refresh shows the browser's own offline error, and the page returns once online. Tab has nothing to focus and doesn't get trapped.
- **Old addresses (production build):** every old page, API route and public file from `87eae5e`, except the kept logo, returned 404 with no redirect for GET, POST, PUT, PATCH and DELETE.
- **404 page:** readable in light and dark on phone and desktop.
- **Signed-out and other students' data:** the build has only `/` and the not-found page. Twelve old addresses gave the same 404 page with no cookie and with two made-up session cookies. The app sets no cookies and has no Supabase, `fetch` or `process.env` code in `app` or `components`.

## Notes, not bugs

- `/login/` (extra slash) redirects to `/login`, which is 404. This is Next.js's default.
- The 404 page is Next.js's default: no Orbit logo and no link home.
- `npm ci` reports 12 vulnerabilities (8 moderate, 1 high, 3 critical). Not looked into, or compared with the old app.

## Not checked

- Real phones, Safari and Firefox (only Chromium was used).
- Two real accounts: login no longer exists.
- CI, the Vercel deployment and live models (not allowed).

Test files added or changed: none. Scripts and screenshots are in `/tmp/claude-0/s/277234515069/scratchpad`, outside the repo.
