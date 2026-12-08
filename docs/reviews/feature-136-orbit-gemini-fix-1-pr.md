Part of #136

## What students can now do

Orbit Mode should answer again. When Gemini is picked to write the answer, Orbit now uses Gemini 3.6 Flash instead of Gemini 3.8 Flash, which has been failing or taking well over a minute on our key. New Gemini chats also start on Gemini 3.6 Flash. Gemini 3.8 Flash is still available under "More models", and old chats that used it keep it. If a turn still fails, students see a clear "not fully answered" message rather than an answer marked complete.

## Why

Our usage ledger (model, state, error code and timing only, no message content) shows Gemini 3.8 Flash went 8 ok / 20 failed between Nov 1 and Dec 7. The failures were 15 `unavailable`, 4 `orbit_call_failed` and 1 `timeout`, and successful calls took a median of 82 s. Regular Gemini chat on it failed 13 out of 13 on Dec 3. Adaptive Orbit picks the cheapest advanced model, so it sent every advanced turn to 3.8 Flash. Other Gemini models on the same key were healthy. No code changed around the failures, so this looks like a Google-side problem with that model for our key. Full diagnosis: the latest comment on #136.

## What changed

**Config (only place behaviour changes)**
- `config/orbit.ts`: Orbit's Google answer/specialist candidate and the Google entry of the adaptive model policy are now `google-3-6-flash` (same floor and priors).
- `config/models.ts`: Gemini 3.6 Flash is now the first Google model (the Gemini default), first in the Gemini menu, the Gemini summary model, and carries the "Fast all-round help" description. Gemini 3.8 Flash stays enabled under "More models", with a comment explaining why it is no longer the default. Prices and the app-wide default are unchanged.
- `config/thinking.ts`: Gemini 3.6 Flash supports low/medium/high effort (Google's thinking table, checked Dec 7).

**Tests**
- Regression test: Orbit's Google lead, the adaptive policy's Google model, the Gemini default, first menu item and summary model are all Gemini 3.6 Flash and support thinking (`config/orbit.test.ts`, `config/models.test.ts`, `lib/orbit/adaptive-policy.test.ts`). It fails on main's config.
- Config integrity test: every model `config/orbit.ts` refers to exists, is enabled and belongs to the right provider.
- Orbit route (mocked providers): Gemini lead uses 3.6 Flash and is saved complete; a failed or timed-out Gemini lead is saved partial with no other model called; an adaptive advanced turn is answered and saved by 3.6 Flash; a failed adaptive answer is saved partial with no substitute. `lib/orbit/call.test.ts` checks the budget reservation uses 3.6 Flash's price before the call.
- `app/api/orbit/student-access.test.ts` (from the tester): signed-out 401, another student's conversation 404 with no spend, demo turn saved with 3.6 Flash.
- Three fixtures updated from `google-default` to `google-3-6-flash`.

**Docs**
- `docs/ORBIT_MODE.md`: dated December 7, 2026 note.
- Handoff: `docs/handoffs/2026-12-07-orbit-gemini-fix.md`; review and tester report in `docs/reviews/`.

## How it was tested

- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `npm test` (run as `env -u TAVILY_API_KEY npm test`): 141 files, 1432 tests passed. The search key is unset because it is set in the developer's shell and makes 4 existing chat-route tests fail; the same 4 fail on main, so it is unrelated.
- `npm run build`: pass.
- Regression check: with main's three config files, the new Gemini tests fail (for example `expected 'google-default' to be 'google-3-6-flash'`). Checked by both the builder and the reviewer.
- Student-tester, phone (375×812) and desktop (1280×800), synthetic accounts, demo replies, no live model calls: Orbit happy path shows "Gemini 3.6 Flash" and survives reload; lead failure, timeout, cut-off stream and offline all end without a stuck spinner and nothing is shown complete; new Gemini chats default to 3.6 Flash with 3.8 Flash under More models; an old chat saved with 3.8 Flash still shows 3.8 Flash; menu works by keyboard; signed-out requests get 401.
- Tester found no bugs in this change. Two pre-existing issues are listed under follow-ups.

## Reviewer verdict

PASS, safe. Review: `docs/reviews/feature-136-orbit-gemini-fix-1.md`.

## HUMAN REVIEW REQUIRED

None. Config, tests and docs only; no auth, billing, economics, migration or paid-call changes.

## Not verified yet

- Whether Gemini 3.6 Flash answers reliably on the production key. Noah needs to send one real Orbit turn and start one Gemini chat in production after deploy.
- Production `ORBIT_ADAPTIVE_ENABLED` state is unknown. If adaptive is on, every advanced turn still goes to a single Google model with no fallback.
- Moving Google billing off the free tier is a separate human decision.

Follow-ups (pre-existing, separate issues): Gemini menu overflows the left edge at 375 px (`components/model-menu.tsx`); offline Orbit shows raw "Failed to fetch"; chat route test should stub `TAVILY_API_KEY`; `student-access.test.ts` demo loop could use a fixed seed; adaptive's price tiebreak. `docs/CURRENT_STATE.md` should note the new Gemini default.

## Rollback

Revert this PR. It changes config only; no data or schema changes. Chats saved with Gemini 3.6 Flash keep working because the model stays enabled.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
