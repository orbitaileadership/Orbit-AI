# New chat accent colour (agent loop test) — done checklist

- Branch: `feature/127-accent-colour-test-1` (base `be2d2a5`). Part of #127, PR 1 of 1.
- Round 0: December 6, 2026, before application changes.
- Goal (P2): Students see the sidebar "New chat" icon in the deeper Orbit blue (`--brand-strong`) at rest and the regular Orbit blue (`--brand`) on hover, on phone and desktop in light and dark mode; the real value is a low-risk end-to-end run of the Claude Code agent loop.

## Scope

**In scope (issue #127 is the source of truth):**

- `app/chat/chat-app.tsx` ~line 1445, the sidebar New chat `<button>` class list: `text-brand` becomes `text-brand-strong`, and `hover:text-brand-strong` becomes `hover:text-brand`. Both utilities already exist (`--color-brand`, `--color-brand-strong` in `app/globals.css`).
- Agent-loop documents: this review file, the student-tester report, `docs/handoffs/2026-12-06-accent-colour-test.md` (or the feature's dated handoff), and `docs/reviews/feature-127-accent-colour-test-1-pr.md`.

**Out of scope:**

- Any edit to `app/globals.css` (token values, new tokens, `--sidebar-new-chat*` values), `components/brand.tsx`, theme configuration, or any other component, button or file.
- The "New chat" label `<span>` (`text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover`) and every `--sidebar-new-chat` / `--sidebar-new-chat-hover` value in `app/globals.css`: unchanged (decision above).
- Spacing, size, focus outline, icon shape, hover background, hover rotation, click handler, routing, the collapsed-header new-chat shortcut.
- New tokens, refactors, settings, dependencies, tooling, tests that only mirror static class names.
- Edits to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md` (feature PRs must not touch them; suggest changes under "Next action" in the handoff instead).

## Scope decision (recorded December 6, 2026)

Inspection of `app/chat/chat-app.tsx:1445-1455` on `main` showed the visible "New chat" label is a `<span>` with its own `text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover` classes (resolving to `var(--sidebar-new-chat, var(--brand))` / `var(--sidebar-new-chat-hover, var(--brand-strong))`, `app/globals.css:124-125`), so the button class swap recolours only the icon (SVG `currentColor`).

**Decision: option (a), icon only.** Noah chose it, and issue #127 was updated to match. Only the `<button>` class list changes. The icon is `--brand-strong` at rest and `--brand` on hover. The label span keeps its current classes and colours, and the `--sidebar-new-chat*` theme values stay unchanged.

## Done checklist

1. **Exact class swap.** On the New chat `<button>` (`app/chat/chat-app.tsx` ~1445), `text-brand` is replaced by `text-brand-strong` and `hover:text-brand-strong` by `hover:text-brand`; every other class on that line (`group/new`, layout, `text-[15px]`, `transition`, `hover:bg-surface-200`, `${theme.itemClass}`) is byte-identical. The label span line is unchanged. *Proof:* reviewer reads `git diff main...HEAD -- app/chat/chat-app.tsx`; the app diff is exactly 1 line.
2. **Rest colour.** At rest the New chat icon (both `newChatAccent` and default SVG variants, via `currentColor`) resolves to `--brand-strong` for the scoped theme: Orbit default light `#0f47bd`, dark `#2f7bff`. The label keeps its pre-change colour (`--sidebar-new-chat`, falling back to `--brand`). *Proof:* student-tester reads computed `color` of the button, SVG and label span in the browser, compares with the computed `--brand-strong` on `:root`, and reports values.
3. **Hover colour.** On hover the icon resolves to `--brand` (Orbit default light `#1557e0`, dark `#4da3ff`), the label still resolves to its pre-change hover colour (`--sidebar-new-chat-hover`, falling back to `--brand-strong`), and the existing hover background (`surface-200`) and accent-icon rotation still occur. *Proof:* tester hovers and reports computed colours; screenshots viewed, kept outside the repo.
4. **Phone 375×812, light and dark.** Open the sidebar via the menu button; New chat is visible, readable, not clipped, no horizontal overflow; tap starts a new chat and closes the drawer as before. *Proof:* tester report, both schemes (OS `prefers-color-scheme` and/or `data-color` attribute).
5. **Desktop 1280×800, light and dark.** Same visual checks with mouse hover; collapsing and expanding the sidebar still works. *Proof:* tester report, both schemes.
6. **Readable contrast.** Icon (and unchanged label) against `surface-100` (rest) and `surface-200` (hover) is at least 4.5:1 in both schemes for the Orbit default theme. Reviewer pre-computation against `surface-100`: light `#0f47bd` on `#ffffff` about 7.9:1, `#1557e0` about 6.0:1; dark `#2f7bff` on `#0b0d16` about 5.0:1, `#4da3ff` about 7.4:1. *Proof:* tester measures actual computed foreground/background pairs including the hover background and reports ratios; any pair under 4.5:1 is disclosed (not silently passed). Provider themes (Claude, Gemini, ChatGPT, Grok styles) are spot-checked for "still discernible" and any regression is reported, not fixed by token edits.
7. **New chat still works.** Click/tap and keyboard (Tab to the button, Enter and Space) start a fresh draft; repeated clicks do not error; accessible name stays "New chat"; the focus-visible outline is still shown. *Proof:* tester report; reviewer confirms the `onClick={newChat}` handler is unchanged in the diff.
8. **Empty, error and offline states unchanged.** With no chats, and with the network offline, New chat still opens an empty draft and no new console errors appear. *Proof:* tester report (synthetic data, `LIVE_MODELS` off).
9. **Signed-out redirect unchanged.** Visiting `/chat` signed out still redirects to sign-in as before. *Proof:* tester report; reviewer confirms no change under `proxy.ts`, `lib/auth`, `app/login`, `app/signup`.
10. **Another student's data unaffected.** No server route, query, ownership check or RLS policy changes. *Proof:* `git diff --stat main...HEAD` shows no server/data files; no live two-account test is needed for a static class change.
11. **Out-of-scope guard.** `git diff --stat main...HEAD` lists only `app/chat/chat-app.tsx` plus the agent-loop docs named above. No `app/globals.css` (including `--sidebar-new-chat*` values), no change to the label `<span>`, no `components/brand.tsx`, other component, `config/`, `package.json`/lockfile, `docs/CURRENT_STATE.md` or `docs/DECISIONS.md` change. No test harnesses, screenshot scripts, screenshots, logs, temporary configs or demo apps committed. `git diff --check main...HEAD` is clean. *Proof:* reviewer runs both commands.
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
