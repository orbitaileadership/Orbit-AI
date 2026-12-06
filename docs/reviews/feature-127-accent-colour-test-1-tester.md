# Student-tester report: feature/127-accent-colour-test-1 (commit da9c0eb)

2 bugs found (both minor, no blockers).

Scope tested: the sidebar "New chat" button class swap in `app/chat/chat-app.tsx:1445`
(`text-brand-strong ... hover:text-brand`). Live models were not used (issue #127: "Not allowed");
the dev server ran on port 3127 with `LIVE_MODELS` and `TAVILY_API_KEY` unset. No chat messages were sent.

## How it was tested

- Could not sign in: auth goes to the hosted Supabase project, and no local dev-auth or seed account exists,
  so the real signed-in `/chat` sidebar was not opened. Instead, on the running dev server, the exact
  "New chat" button markup (same classes, inside `data-theme="<provider>"` + `bg-surface-100` aside) was
  injected into the page and checked with real mouse hover in the built-in browser. The compiled Tailwind CSS
  contains `.text-brand-strong`, `.hover\:text-brand:hover` and `.hover\:bg-surface-200:hover`.
- Contrast computed from the `app/globals.css` token values (script in the scratchpad, not committed).

## Results

Measured icon (`path` stroke via `currentColor`) colours, all match the tokens:

| Theme | Mode | Icon at rest (= --brand-strong) | Icon on hover (= --brand) | Label rest / hover (unchanged tokens) |
|---|---|---|---|---|
| base Orbit | light | #0f47bd | #1557e0 | #1557e0 / #0f47bd |
| base Orbit | dark | #2f7bff | #4da3ff | #4da3ff / #2f7bff |
| ChatGPT | light / dark | #000 / #fff | #0d0d0d / #ececec | brand / brand-strong |
| Claude (newChatAccent, plus icon) | light / dark | #b05730 / #c6613f | #c96442 / #d97757 | #a9512d / #a9512d (light), #d97757 / #df805e (dark) |
| Gemini | light / dark | #0842a0 / #d3e3fd | #0b57d0 / #a8c7fa | brand / brand-strong |
| Grok | light / dark | #000 / #fff | #0f0f0f / #fcfcfc | brand / brand-strong |

- Label `<span>` classes are byte-identical to main (`git diff main` touches only the button class string,
  the test assertion and the reviewer checklist); measured label colours are the `--sidebar-new-chat*` values.
- Hover background still `--surface-200`. Keyboard focus reaches the button and shows the 2px brand outline.
- At 375 wide the injected 288px sidebar row is 43px tall, no horizontal scroll (scrollWidth 375 = clientWidth).
- Signed out: `GET /chat` returns 307 to `/login` (curl and browser); `GET /api/conversations` returns 401.
- `npx vitest run app/chat/sidebar-contrast.test.ts`: 17 passed.
- `newChat()` (`chat-app.tsx:555`) is client-state only and makes no request, so a network failure cannot
  affect it; the handler and `onClick` are unchanged by this diff.

## Bugs

### 1. Claude theme icon falls below the 4.5:1 contrast the brief asked for (minor)

- Where: `/chat` sidebar, Claude (anthropic) theme, any size, `app/chat/chat-app.tsx:1445`.
- Steps: 1. Sign in. 2. Pick Claude in the rail. 3. Look at the "+" next to "New chat" in dark mode, then hover it in light mode.
- Expected: icon contrast at least 4.5:1 against the sidebar in both states.
- Actual (icon vs sidebar background):
  - dark rest #c6613f on #1f1e1d = 4.11:1 (was 5.33:1 on main)
  - light rest #b05730 on #f5f4ed = 4.48:1 (was 3.54:1)
  - dark hover #d97757 on #30302e = 4.24:1 (was 3.26:1)
  - light hover #c96442 on #f0eee6 = 3.36:1 (was 4.25:1)
  All still pass the WCAG 3:1 non-text minimum, so this is a trade-off, not a regression in WCAG terms, but
  Claude dark at rest and Claude light on hover got worse. Every other theme stays at or above 4.98:1
  (base Orbit dark rest is 4.98:1).
- Test added: none (judgement call for the reviewer whether 4.5:1 or 3:1 applies to the icon).

### 2. The "visibly changes on hover" outcome is not visible in ChatGPT and Grok themes (minor)

- Where: `/chat` sidebar, ChatGPT and Grok themes, light and dark.
- Steps: 1. Sign in. 2. Pick ChatGPT (or Grok). 3. Hover "New chat".
- Expected (issue #127 "Done when"): icon "visibly changes to `--brand` on hover".
- Actual: the icon goes #000 to #0d0d0d (light) or #fff to #ececec / #fcfcfc (dark), about 1.1:1 apart,
  which a student cannot see. Also, every chat screen sets `data-theme` to a provider, so the base Orbit
  blue/deeper blue described in the issue summary never appears in the chat sidebar; students see the
  provider brand colours. Not caused by a code error; it is a mismatch between the issue's wording and the
  token values.
- Side note (not a bug): in the non-Claude themes the icon and label now swap shades on hover (icon darker
  than the label at rest, lighter on hover), because the label still uses brand at rest and brand-strong on hover.

## Not checked

- The real signed-in `/chat` sidebar at 375x812 (drawer) and 1280x800: no synthetic account can sign in
  (hosted Supabase, no local auth path). Colours were measured on the same markup and compiled CSS instead.
- Clicking or pressing Enter on the real New chat button, and an offline click: needs sign-in (and the handler makes no network call).
- Two-account data isolation: not relevant to a class-name change.
- Live model checks: not allowed by the issue.

Scratch files (contrast script, dev log) are in
`C:\Users\noaht\AppData\Local\Temp\claude\s\898631091232\scratchpad`, not in the repo.
Test files added or changed: none.

## Round 3 (commit 1db15f0, updated issue scope: icon and label)

No new bugs found. Round-1 bug 1 is resolved under the new rules (label at least 4.5:1, icon at least 3:1).
Round-1 bug 2 is still there: the ChatGPT and Grok hover change can't be seen, but it comes from the token values and the issue accepts it.

Method: same as round 1. The dev server ran on port 3127 with `LIVE_MODELS` and `TAVILY_API_KEY` unset, and no chat
messages were sent. The exact button and label markup was placed in `data-theme` + `bg-surface-100` wrappers on
the running dev server. It was hovered with the browser pointer (element refs) and the computed colours were read
after the 150ms transition finished. I still couldn't sign in, because auth goes to the hosted Supabase project.

Diff check: `chat-app.tsx` button class swap only, and the label span is identical to main. `globals.css` changes
only lines 124-125 (fallbacks now `--brand-strong` / `--brand`) and the dark Claude block, which gains
`--sidebar-new-chat: #d97757`. `@theme inline` is used, so the fallbacks resolve per provider theme, as the measurements below confirm.
`app/chat/sidebar-contrast.test.ts`: 18 passed.

Measured colours (rest -> hover). Icon = button `currentColor`, label = span:

| Theme | Mode | Icon | Label | Label contrast rest / hover | Icon contrast rest / hover |
|---|---|---|---|---|---|
| base Orbit | light | #0f47bd -> #1557e0 | #0f47bd -> #1557e0 | 7.91 / 5.29 | 7.91 / 5.29 |
| base Orbit | dark | #2f7bff -> #4da3ff | #2f7bff -> #4da3ff | 4.98 / 6.92 | 4.98 / 6.92 |
| ChatGPT | light | #000000 -> #0d0d0d | #000000 -> #0d0d0d | 19.95 / 17.67 | same |
| ChatGPT | dark | #ffffff -> #ececec | #ffffff -> #ececec | 17.76 / 11.17 | same |
| Claude | light | #b05730 -> #c96442 | #a9512d -> #a9512d (as main) | 4.88 / 4.63 | 4.48 / 3.36 |
| Claude | dark | #c6613f -> #d97757 | #d97757 -> #df805e (as main) | 5.33 / 4.65 | 4.11 / 4.24 |
| Gemini | light | #0842a0 -> #0b57d0 | #0842a0 -> #0b57d0 | 9.14 / 5.63 | same |
| Gemini | dark | #d3e3fd -> #a8c7fa | #d3e3fd -> #a8c7fa | 12.72 / 8.38 | same |
| Grok | light | #000000 -> #0f0f0f | #000000 -> #0f0f0f | 19.26 / 16.82 | same |
| Grok | dark | #ffffff -> #fcfcfc | #ffffff -> #fcfcfc | 19.17 / 16.07 | same |

Contrast is measured against `--surface-100` at rest and `--surface-200` on hover (the hover background was confirmed as `--surface-200`).
Every label is at least 4.5:1 and every icon is at least 3:1. The Claude label matches main in both modes.

Other checks:
- Signed out: `GET /chat` returns 307 to `/login` (curl, and the browser landed on `/login`). `GET /api/conversations` returns 401.
- Keyboard: Tab reaches each New chat button, and it shows `:focus-visible` with a 2px solid outline.
- 375x812 and 1280x800, light and dark: no horizontal scroll (scrollWidth equals the viewport width), and the row is 43px tall.
- Cleanup: dev server stopped, `.next/dev` removed, viewport reset to desktop.

Still not checked: the real signed-in sidebar drawer, a real click or Enter on New chat, and an offline click.
These need a synthetic account that can sign in locally. `newChat()` makes no network request and is unchanged.
Test files added or changed: none.
