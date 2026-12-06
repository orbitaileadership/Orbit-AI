# New chat accent colour (agent loop test) — done checklist

- Branch: `feature/127-accent-colour-test-1` (base `be2d2a5`). Part of #127, PR 1 of 1.
- Round 0: December 6, 2026, before application changes.
- Goal (P2): Students see the sidebar "New chat" icon and label in the deeper Orbit blue (`--brand-strong`) at rest and the regular Orbit blue (`--brand`) on hover, on phone and desktop in light and dark mode (in provider themes, that theme's `--brand-strong` / `--brand`, except where a theme sets its own `--sidebar-new-chat*` label colours for contrast); the label keeps at least 4.5:1 contrast in every theme. The real value is a low-risk end-to-end run of the Claude Code agent loop.

## Scope

**In scope (issue #127 is the source of truth):**

- `app/chat/chat-app.tsx` ~line 1445, the sidebar New chat `<button>` class list: `text-brand` becomes `text-brand-strong`, and `hover:text-brand-strong` becomes `hover:text-brand`. This colours the icon (SVG `currentColor`). This is the only change in `chat-app.tsx`.
- `app/globals.css` lines 124-125, fallbacks only: `--color-sidebar-new-chat: var(--sidebar-new-chat, var(--brand-strong));` and `--color-sidebar-new-chat-hover: var(--sidebar-new-chat-hover, var(--brand));`. The label `<span>` keeps `text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover` (identical to `main`), so it picks up the swap through these fallbacks.
- `app/globals.css` dark Claude block (`[data-theme="anthropic"]`, ~line 207): add exactly one declaration, `--sidebar-new-chat: #d97757;`. This is the only allowed per-theme token edit (approved by Noah for label contrast). Existing values, including `--sidebar-new-chat-hover: #df805e`, are unchanged.
- `app/chat/sidebar-contrast.test.ts`: existing assertions that pin the old button classes and the old fallback strings may be updated to the new values (a focused test for this change); new assertions for the swapped fallbacks are welcome; no other test edits.
- Agent-loop documents: this review file, the student-tester report, `docs/handoffs/2026-12-06-accent-colour-test.md` (or the feature's dated handoff), and `docs/reviews/feature-127-accent-colour-test-1-pr.md`.

**Out of scope:**

- Any other edit to `app/globals.css`: token values, new tokens, any other per-theme `--sidebar-new-chat` / `--sidebar-new-chat-hover` value (existing ones at ~207, 246, 279 stay as on `main`; the only addition is the dark Claude `--sidebar-new-chat` above), other `--color-*` mappings. Also `components/brand.tsx`, theme configuration, or any other component, button or file.
- Spacing, size, focus outline, icon shape, hover background, hover rotation, click handler, routing, the collapsed-header new-chat shortcut.
- New tokens, refactors, settings, dependencies, tooling, tests that only mirror static class names.
- Edits to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md` (feature PRs must not touch them; suggest changes under "Next action" in the handoff instead).

## Scope decision (recorded December 6, 2026)

Inspection of `app/chat/chat-app.tsx:1445-1455` on `main` showed the visible "New chat" label is a `<span>` with its own `text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover` classes (resolving to `var(--sidebar-new-chat, var(--brand))` / `var(--sidebar-new-chat-hover, var(--brand-strong))`, `app/globals.css:124-125`), so the button class swap recolours only the icon (SVG `currentColor`).

~~Decision: option (a), icon only.~~ Superseded. Noah first chose (a), and Round 1 work was built on it (commit `da9c0eb`). He then told the coordinator directly to switch to option (b). No Round 1 verdict was recorded for (a).

~~Decision: option (b), icon and label via span classes.~~ Superseded. Built as `0af755c`, it dropped the Claude theme's label below 4.5:1 (dark 4.11:1 at rest, light 3.36:1 on hover), because the span stopped using the Claude themes' `--sidebar-new-chat*` colours.

**Decision (current, Round 3): "Swap defaults in CSS".** Noah chose this to keep the label colour swap without shipping a contrast drop, and issue #127 "In scope" was updated to match (reviewer confirmed with `gh issue view 127`). The button keeps its class swap (icon). The label span goes back to its `main` classes. Only the two fallbacks in `app/globals.css:124-125` swap (`--brand-strong` at rest, `--brand` on hover), so themes without their own `--sidebar-new-chat*` values get the swapped label, and themes that set them keep them. Per-theme values are not edited. Expected app diff at that point: 1 line in `app/chat/chat-app.tsx` plus 2 lines in `app/globals.css` (see the addendum below for the current expectation).

**Reviewer pre-check, risk for item 6:** the dark Claude theme (`[data-theme="anthropic"]`, `app/globals.css:206-207`) sets only `--sidebar-new-chat-hover`, not `--sidebar-new-chat`. Its rest label therefore uses the new fallback, `--brand-strong` `#c6613f` on `#1f1e1d`, which is the same 4.11:1 pair this decision was meant to avoid. Light Claude sets both values (lines 246, 279), so it is unaffected. Unless the tester measures otherwise, item 6 fails for dark Claude at rest. Fixing it needs a per-theme value, which the issue currently rules out, so it needs Noah's decision. Do not fix it silently.

**Decision (Round 3 addendum): dark Claude rest token.** Noah approved adding `--sidebar-new-chat: #d97757;` to the dark Claude block (~`app/globals.css:207`), and issue #127 was updated to match. This resolves the risk above: the dark Claude label rest colour stays `#d97757`, as on `main` (where it reached that colour through the old `--brand` fallback). Reviewer pre-computation: `#d97757` on `#1f1e1d` is about 5.3:1. Expected app diff is now 1 line in `app/chat/chat-app.tsx` plus 3 lines in `app/globals.css` (2 fallbacks and 1 added declaration).

## Done checklist

1. **Exact changes.** (i) On the New chat `<button>` (`app/chat/chat-app.tsx` ~1445), `text-brand` becomes `text-brand-strong` and `hover:text-brand-strong` becomes `hover:text-brand`; every other class on that line (`group/new`, layout, `text-[15px]`, `transition`, `hover:bg-surface-200`, `${theme.itemClass}`) is byte-identical. (ii) The label `<span>` (~1455) is byte-identical to `main`: `text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover`. (iii) `app/globals.css:124-125` changes only the fallback token in each line, to exactly `var(--sidebar-new-chat, var(--brand-strong))` and `var(--sidebar-new-chat-hover, var(--brand))`. (iv) The dark Claude block gains exactly `--sidebar-new-chat: #d97757;` and nothing else changes there. *Proof:* reviewer reads `git diff main...HEAD -- app/`; the app diff is exactly 1 changed line in `chat-app.tsx` and 3 in `globals.css` (2 changed, 1 added), plus focused assertion updates in `app/chat/sidebar-contrast.test.ts`.
2. **Rest colour.** At rest the icon (both `newChatAccent` and default SVG variants, via `currentColor`) resolves to the scoped `--brand-strong`. The label resolves to `--brand-strong` in themes without their own `--sidebar-new-chat` (Orbit default light `#0f47bd`, dark `#2f7bff`; ChatGPT, Gemini, Grok), and to the theme's own `--sidebar-new-chat` where set (light Claude `#a9512d`, unchanged from `main`; dark Claude `#d97757` from the new declaration, the same colour as on `main`). *Proof:* student-tester reads computed `color` of the button, SVG and label span per theme and scheme, compares with the scoped tokens, and reports values.
3. **Hover colour.** On hover the icon resolves to `--brand` (Orbit default light `#1557e0`, dark `#4da3ff`; provider themes, their `--brand`). The label resolves to `--brand` where the theme has no `--sidebar-new-chat-hover`, and to the theme's own value where set (dark Claude `#df805e`, light Claude `#a9512d`, both unchanged from `main`). The existing hover background (`surface-200`) and accent-icon rotation still occur. Where a theme's `--brand` and `--brand-strong` are nearly identical (ChatGPT, Grok), the tester reports the hover difference as measured rather than claiming it is visible. *Proof:* tester hovers and reports computed colours; screenshots viewed, kept outside the repo.
4. **Phone 375×812, light and dark.** Open the sidebar via the menu button; New chat is visible, readable, not clipped, no horizontal overflow; tap starts a new chat and closes the drawer as before. *Proof:* tester report, both schemes (OS `prefers-color-scheme` and/or `data-color` attribute).
5. **Desktop 1280×800, light and dark.** Same visual checks with mouse hover; collapsing and expanding the sidebar still works. *Proof:* tester report, both schemes.
6. **Readable contrast.** The label (text) is at least 4.5:1 against `surface-100` (rest) and `surface-200` (hover) in **every** theme (Orbit default, ChatGPT, Claude, Gemini, Grok) in both schemes, per issue #127. The icon (non-text graphic) is at least 3:1. Reviewer pre-computation for Orbit default against `surface-100`: light `#0f47bd` on `#ffffff` about 7.9:1, `#1557e0` about 6.0:1; dark `#2f7bff` on `#0b0d16` about 5.0:1, `#4da3ff` about 7.4:1. Dark Claude label at rest is expected to be about 5.3:1 with the added `#d97757` (it would have been 4.11:1 without it). *Proof:* tester measures actual computed foreground/background pairs, including the hover background, for label and icon in every theme and scheme, compares with `main`, and reports ratios. Any label pair under 4.5:1 fails this item and goes to Noah; it is not fixed by unapproved token edits.
7. **New chat still works.** Click/tap and keyboard (Tab to the button, Enter and Space) start a fresh draft; repeated clicks do not error; accessible name stays "New chat"; the focus-visible outline is still shown. *Proof:* tester report; reviewer confirms the `onClick={newChat}` handler is unchanged in the diff.
8. **Empty, error and offline states unchanged.** With no chats, and with the network offline, New chat still opens an empty draft and no new console errors appear. *Proof:* tester report (synthetic data, `LIVE_MODELS` off).
9. **Signed-out redirect unchanged.** Visiting `/chat` signed out still redirects to sign-in as before. *Proof:* tester report; reviewer confirms no change under `proxy.ts`, `lib/auth`, `app/login`, `app/signup`.
10. **Another student's data unaffected.** No server route, query, ownership check or RLS policy changes. *Proof:* `git diff --stat main...HEAD` shows no server/data files; no live two-account test is needed for a static class change.
11. **Out-of-scope guard.** `git diff --stat main...HEAD` lists only `app/chat/chat-app.tsx` (1 line), `app/globals.css` (3 lines: fallbacks at 124-125 and the one added dark Claude `--sidebar-new-chat: #d97757;`), `app/chat/sidebar-contrast.test.ts` (assertion updates only) and the agent-loop docs named above. The label `<span>` and every pre-existing per-theme `--sidebar-new-chat*` value equal `main`. No other `globals.css` line, `components/brand.tsx`, other component, `config/`, `package.json`/lockfile, `docs/CURRENT_STATE.md` or `docs/DECISIONS.md` change. No test harnesses, screenshot scripts, screenshots, logs, temporary configs or demo apps committed. `git diff --check main...HEAD` is clean. *Proof:* reviewer runs both commands and `git diff main...HEAD -- app/globals.css`.
12. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass, with actual results recorded in the round log (updater output plus whatever the reviewer re-runs). *Proof:* command output.
13. **Tester has no open bugs** for this change. *Proof:* student-tester report.
14. **Loop completion.** After PASS the updater reruns the four checks, writes the handoff and `docs/reviews/feature-127-accent-colour-test-1-pr.md` (says `Part of #127`), opens the PR and turns on squash auto-merge, since this is a safe change. Any new failure returns to the loop.

## Safeguards (AGENTS.md)

| Safeguard | Applies? | Expectation |
|---|---|---|
| Secrets and provider calls server-side | Not touched | No server, env or provider code changes; no keys in docs or screenshots. |
| No student message content in logs | Not touched | Synthetic data only; no logging added. |
| Ownership checks and RLS | Not touched | No route or migration changes (item 10). |
| Eligibility and early access on the server | Not touched | No auth changes (item 9). |
| Reserve → call → reconcile | Not touched | No billable calls; `LIVE_MODELS` stays off; issue says live model tests "Not allowed". |
| No silent model substitution, truthful citations, honest incomplete states | Not touched | No chat pipeline changes. |
| Payments disabled | Not touched | No billing changes. |
| Config values in `config/` | Not touched | No model IDs, prices, limits or flags added. |
| Design tokens and branding | **Applies** | Only existing `brand` / `brand-strong` utilities from `app/globals.css`; no arbitrary colours or hex values in TSX. |

## Human review needed

None expected. Classification: **safe** (auto-merge after PASS and required checks).

If the diff touches any of the following, it becomes risky and each is **HUMAN REVIEW REQUIRED**: auth, sign-up or eligibility (`lib/auth`, `proxy.ts`, `app/login`, `app/signup`); billing or budgets (`lib/billing`, `config/economics.ts`, reserve/settle code); `supabase/migrations`; any live paid model test. None of these is in scope for #127, so touching them is also a scope violation.

## Rounds

### Round 1 — December 6, 2026 — `2b70abe` — no verdict (stopped)

The review was stopped before a verdict when Noah moved from option (a) to option (b). Partial reviewer checks at `2b70abe`: lint passed. Typecheck failed only in the generated `.next/dev/types/routes.d.ts` while a dev server was running. `npm test` with `TAVILY_API_KEY` and `LIVE_MODELS` unset gave 1 failed and 1359 passed, also with the dev server running. Build was not run. The tester's Round 1 findings (Claude icon contrast, ChatGPT/Grok hover) were carried into the later decisions.

### Round 2 — December 6, 2026 — `0af755c` — no verdict (superseded)

Option (b) changed the label span to `text-brand-strong group-hover/new:text-brand`. That dropped the Claude label below 4.5:1 (dark 4.11:1 at rest, light 3.36:1 on hover). Noah replaced it with the CSS-fallback swap plus the dark Claude token (decisions above) before a review verdict was written.

### Round 3 — December 6, 2026 — `fce783d` (change `1db15f0`) — PASS

No blocking problems. No HUMAN REVIEW REQUIRED paths are touched (no `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations` or live paid calls). Classification: **safe**, so squash auto-merge is allowed after the updater's final checks.

**Scope.** `git diff --stat main...HEAD` shows 5 files: `app/chat/chat-app.tsx` (1 line), `app/globals.css` (3 lines), `app/chat/sidebar-contrast.test.ts` (focused assertion updates), this review file and the tester report. All five are allowed. `git diff --check main...HEAD` is clean. There are no harnesses, scripts, screenshots, logs, configs, dependencies, `CURRENT_STATE.md` or `DECISIONS.md` edits.

| Item | Status and evidence |
|---|---|
| 1 Exact changes | **Met.** Button: `text-brand` became `text-brand-strong` and `hover:text-brand-strong` became `hover:text-brand`, other classes byte-identical. Label span identical to `main`. `globals.css:124-125` changes only the fallbacks, to `var(--brand-strong)` and `var(--brand)`. Dark Claude block gains only `--sidebar-new-chat: #d97757;` (on the existing line 207). |
| 2 Rest colour | **Met.** Tester's computed colours: icon is `--brand-strong` in every theme. Label is `--brand-strong` in Orbit, ChatGPT, Gemini and Grok, and keeps light Claude `#a9512d` and dark Claude `#d97757`, the same as `main`. |
| 3 Hover colour | **Met, with a disclosed limit.** Icon and label are `--brand` on hover (Claude labels keep their own hover tokens, as on `main`). The hover background stays `surface-200`. In ChatGPT and Grok the hover shift is about 1.1:1 (`#000`→`#0d0d0d`, `#fff`→`#ececec`/`#fcfcfc`), so it is measured but not visible. That comes from existing token values the issue does not allow changing. Record it in the handoff and PR. |
| 4 Phone 375×812 | **Partly verifiable.** On the exact markup and compiled CSS on the dev server: no horizontal scroll, row 43px tall, both schemes. The real signed-in drawer was not opened because there is no local test account. Disclose this in the PR. |
| 5 Desktop 1280×800 | **Partly verifiable**, same method and limit as item 4. |
| 6 Contrast | **Met.** Every label is at least 4.5:1 in every theme and scheme (lowest: light Claude hover 4.63:1). Every icon is at least 3:1 (lowest: light Claude hover 3.36:1). `sidebar-contrast.test.ts` now asserts the label's real resolved tokens for all 5 themes × 3 modes, at rest and on hover. |
| 7 New chat works | **Met by diff; live click not verifiable here.** `onClick={newChat}` is unchanged, and Tab reaches the button with a 2px `:focus-visible` outline. A real signed-in click or Enter needs a local account. |
| 8 Empty, error and offline states | **Met by diff.** `newChat()` makes no network request and is unchanged. A real offline click was not run, for the same account reason. |
| 9 Signed-out | **Met.** Tester: `GET /chat` returns 307 to `/login`, and `GET /api/conversations` returns 401. No auth files changed. |
| 10 Other students' data | **Met.** No server, route, query or migration changes. |
| 11 Out-of-scope guard | **Met** (see Scope above). |
| 12 Checks | **Met**, as listed below. |
| 13 Tester bugs | **Met.** Round 3 has no open bugs. The ChatGPT/Grok hover limit is accepted under the issue's token rules and recorded under item 3. |
| 14 Loop completion | Pending for the updater: final checks, handoff, PR file (`Part of #127`), PR, squash auto-merge. |

**Safeguards.** All untouched: secrets, logging, RLS, eligibility, reserve → call → reconcile, citations and payments. Design tokens: only existing utilities and one approved per-theme token value, so this is met.

**Checks the reviewer ran at `fce783d`.** No dev server was running.
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm run build`: exit 0.
- `env -u TAVILY_API_KEY -u LIVE_MODELS npm test`: 137 files and 1361 tests passed.

The updater reported the same results.

**Suggestions (non-blocking, outside this PR):**
- `app/api/chat/route.test.ts` fails when the shell exports `TAVILY_API_KEY`. Isolate that test's environment in a separate task.
- Add a local synthetic sign-in path so testers can exercise the real signed-in sidebar.
- The handoff and PR must state the ChatGPT/Grok hover limit and the markup-level (not signed-in) phone and desktop verification. The change is not validated on staging.
