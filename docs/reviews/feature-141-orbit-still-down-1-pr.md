Part of #141

## What students can now do

In Orbit Mode, a message sent at the default **Medium** thinking level (or any harder question) gets a complete answer again. Since Dec 13 those messages came back empty with an "incomplete answer" error, because every one of them was sent to Gemini 3.6 Flash, which now fails on our Google key. They now go to **Grok 4.7** instead. Simple questions on Auto still go to Haiku 5.5 as before.

## What changed

**Configuration**
- `config/orbit.ts`: in `ADAPTIVE_MODEL_POLICY`, Gemini 3.6 Flash's `qualityPrior` goes from 2 to 1, with a one-line #141 comment. Adaptive Orbit ranks advanced models by this prior and then by price, so Gemini (the cheapest) was winning every Medium/advanced turn. It now ranks after the other advanced models, and the cheapest of those, Grok 4.7 (`xai-default`), answers. Gemini is still chosen when it is the only advanced model available before dispatch.
- Nothing else changes: no runtime fallback, retry or model substitution after dispatch; the voting path still uses Gemini 3.6 Flash as its Google candidate; budgets, limits, flags and prices are unchanged.
- Cost: an answer of ~1.5k input / ~400 output tokens goes from about $0.0026 to about $0.0054, well inside the existing $0.15 per-turn reservation.

**Tests**
- `lib/orbit/adaptive-policy.test.ts`: regression cases (Medium and advanced turns select Grok 4.7 when all models are available; this fails on main's config), and cases that keep Gemini selectable when it is the only advanced model. Simple Auto still selects Haiku 5.5.
- `app/api/orbit/adaptive-route.test.ts`: the old #136 cases are rewritten.
  - Adaptive turns at Medium and at Auto complete on Grok 4.7 and save that model.
  - A turn completes on Gemini 3.6 Flash when it is the only advanced model.
  - An offline reproduction of the production failure: a pre-stream Google 503 on the answer gives ledger `uncertain` / `orbit_call_failed`, activity `provider_failed`, an empty `partial` reply, an error event, no retry or other model, and the Orbit lease released. That matches the Dec 13 and Dec 15 production rows.
- Voting-path tests (`app/api/orbit/route.test.ts`, `student-access.test.ts`) are unchanged and pass.

**Docs**
- `docs/ORBIT_MODE.md`: a "December 14, 2026" note with the ledger evidence (metadata only, no message content), root cause, decision, cost, how to revert and open questions.
- `docs/handoffs/2026-12-14-orbit-still-down.md`: the feature handoff.
- `docs/reviews/feature-141-orbit-still-down-1.md` (checklist and review) and `-tester.md` (tester report).

## How it was tested

All local, with `LIVE_MODELS` off and no live model calls.
- `npm run lint`: pass.
- `npm run typecheck`: pass.
- `env -u TAVILY_API_KEY npm test`: 146 files, 1530 tests pass.
- `npm run build`: pass.
- Regression proof: with main's `config/orbit.ts`, the four new Grok cases fail (expected `xai-default`, received `google-3-6-flash`); with this change they pass. Run by the updater and again by the reviewer.
- One full test run during building reported a single failing test file that couldn't be identified; the reviewer's full run and every later run passed.
- Student-tester, synthetic accounts, at 1280×800 and 375×812 in light and dark (demo replies plus a fixture that replays streams captured from the real route):
  - a normal Medium turn completes and shows the Grok 4.7 label;
  - a failed answer (before any text, or partway through) shows "[Incomplete answer]" and the alert, is not marked complete, leaves no spinner, keeps the composer usable, and a retry completes;
  - signed-out requests get 401; another student's conversation gets 404;
  - error text contrast is 5.2:1 or better in both themes, and the alert is announced (`role="alert"`).
- Tester findings: no bugs from this change. One pre-existing issue: offline, Orbit shows the raw text "Failed to fetch" (`components/orbit-chat.tsx`), already reported in #136 and left for a follow-up.

## Review

Reviewer verdict: **PASS**, risk **safe** (round 1). Review: `docs/reviews/feature-141-orbit-still-down-1.md`. Nothing under "Needs a human" is touched (no auth, billing, economics, migrations or live paid calls).

## Not verified yet

- A real adaptive Orbit turn in production on Grok 4.7. Next step: after deploy, Noah sends one Medium-effort Orbit message and checks it completes (ledger `orbit_adaptive_answer` settled on `grok-4.7`).
- The exact Google error behind the failures. Open questions for Noah: the `code` in Vercel's `[orbit] adaptive call failed` log for Dec 13 04:48 and Dec 15 01:21 UTC, and whether to approve a same-model 503 retry in adaptive Orbit or move Google billing off the free tier.
- A real two-account database (RLS) check; no query or route changed.

## Rollback

Revert this PR, or set `google-3-6-flash` `qualityPrior` back to 2 in `config/orbit.ts`. No database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
