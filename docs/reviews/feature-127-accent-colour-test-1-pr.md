Part of #127

## What students see

The "New chat" button at the top of the sidebar now shows its icon and label in the deeper brand colour, and the lighter brand colour when you hover. In Orbit's own theme that is deep blue at rest and brighter blue on hover. The label stays easy to read (at least 4.5:1 contrast) in every theme, light and dark. Nothing about how New chat works has changed.

## Scope history (all chosen by Noah)

1. Icon only.
2. Icon and label, by changing the label's classes. This made the label too faint in the Claude theme (as low as 3.36:1), so it was replaced.
3. Final: swap the label's default colours in CSS, and give the dark Claude theme its own label colour so it stays readable.

## What changed

**Sidebar button** (`app/chat/chat-app.tsx`, 1 line)
- The New chat button (which colours the icon) is now `text-brand-strong` at rest and `hover:text-brand` on hover (the reverse of before). The label's markup is unchanged.

**Theme colours** (`app/globals.css`, 2 lines changed)
- The label's default colours swap: `--brand-strong` at rest, `--brand` on hover. Themes that set their own label colours keep them.
- The dark Claude theme gets `--sidebar-new-chat: #d97757`, so its label keeps 5.33:1 at rest (it would otherwise drop to 4.11:1). No other token changed.

**Tests** (`app/chat/sidebar-contrast.test.ts`)
- The contrast test now measures the label's real colours in all 5 themes and 3 colour modes, at rest and on hover, and requires 4.5:1. Orbit is now checked on its brand colours (it used `--ink` before).
- It also checks the new defaults and the button and label classes.

## How it was tested

All local, with demo replies (`LIVE_MODELS` off); no paid model calls.

- `npm run lint`: passed.
- `npm run typecheck`: passed (after deleting a stale `.next/dev` folder left by a dev server).
- `npm test`: passed, 137/137 files and 1361/1361 tests. It needed `TAVILY_API_KEY` unset in the shell; with it set, 4 tests in `app/api/chat/route.test.ts`, which this PR doesn't touch, fail.
- `npm run build`: passed.

Label contrast (rest / hover): Orbit dark 4.98 / 6.92, Orbit light 7.91 / 5.29, Claude dark 5.33 / 4.65, Claude light 4.88 / 4.63, Gemini, ChatGPT and Grok 5.63 or higher.

**Phone (375×812) and desktop (1280×800), light and dark:** the student-tester checked the exact New chat markup with the real compiled CSS on the local dev server: correct colours per theme, no horizontal scroll, row height unchanged. This was **not** a signed-in session, because there is no local test account. Signed-out `/chat` still redirects to the login page.

**Tester findings:**
- Round 1: the Claude icon was faint; this led to the final CSS approach. Fixed.
- Open, accepted: in the ChatGPT and Grok themes the hover change is measurable but not visible (about 1.1:1, black to near-black), because of those themes' existing colour values, which this issue doesn't change.

## Review

Reviewer verdict: **PASS**, classified safe. Review file: `docs/reviews/feature-127-accent-colour-test-1.md`. Tester report: `docs/reviews/feature-127-accent-colour-test-1-tester.md`.

## HUMAN REVIEW REQUIRED

None. No auth, billing, migrations or paid calls are touched.

## Not verified yet

- Not checked on staging, and not in a signed-in session (no real click, keyboard or offline test of New chat). The click handler is unchanged and makes no network request.
- Next step: after merge, look at New chat in the Orbit and Claude themes, light and dark.
- Optional follow-ups: make `app/api/chat/route.test.ts` independent of the shell's `TAVILY_API_KEY`, and add a local synthetic sign-in for testers.

## Rollback

Revert the squash commit. It only changes 3 lines of styling and one test file; there is no data or config to undo.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
