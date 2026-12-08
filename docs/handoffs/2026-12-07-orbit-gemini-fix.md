# Task handoff — Orbit Mode answers again: Gemini 3.6 Flash replaces 3.8 Flash

Part of #136 (Slack: #orbit-gemini-fix).

- Date / owner: December 7, 2026 / Noah (engineering), Jake (product).
- Status: awaiting validation. PR 1 of 1 has reviewer PASS (safe) and will auto-merge once checks pass; production behaviour is not verified.
- Task and acceptance criteria: P0, Orbit Mode stopped answering. Make a working Gemini model hold the Gemini roles, keep failed turns honestly incomplete, no runtime substitution. Checklist: `docs/reviews/feature-136-orbit-gemini-fix-1.md` (23 items, all met).
- Repository / branch / exact commit or PR: `feature/136-orbit-gemini-fix-1`; change `9144646`, tester `b7a209b`, review `76b4d4d`; PR description `docs/reviews/feature-136-orbit-gemini-fix-1-pr.md`.
- Working tree: clean after the handoff commit.
- What changed and why (brief):
  - Root cause (diagnosis comment on #136; Supabase ledger operation/model/state/error code/timings only, no message content, no live calls): Gemini 3.8 Flash (`google-default`) went 8 ok / 20 failed on our key from Nov 1 to Dec 7 (15 `unavailable`, 4 `orbit_call_failed`, 1 `timeout`), median 82 s when it worked; regular Gemini chat on it failed 13/13 on Dec 3. Adaptive Orbit ranks advanced models by quality prior then price, so it sent every advanced turn to 3.8 Flash. Other Gemini models on the key were healthy (3.1 Flash-Lite 19/23 ok, median 0.8 s). No code changed around the failures.
  - Decision: `google-3-6-flash` (Gemini 3.6 Flash, already enabled, same price) is now Orbit's Google lead/specialist candidate, the Google entry of `ADAPTIVE_MODEL_POLICY`, the Gemini app default (first in the menu) and the Gemini summary model. `gemini-3.6-flash` added to `THINKING_MODELS` (Google thinking table checked Dec 7). Gemini 3.8 Flash stays enabled under "More models"; chats saved with it keep it.
  - Files: `config/orbit.ts`, `config/models.ts`, `config/thinking.ts`, tests (`config/orbit.test.ts`, `config/models.test.ts`, `lib/orbit/adaptive-policy.test.ts`, `lib/orbit/call.test.ts`, `app/api/orbit/route.test.ts`, `app/api/orbit/adaptive-route.test.ts`, `app/api/orbit/student-access.test.ts`, three fixture updates), `docs/ORBIT_MODE.md` (Dec 7 note).
- Important decisions and their approval source: model choice made by the feature session under AGENTS.md "Features" step 7 (smaller, reversible, no new dependency), recorded on #136. Adaptive price tiebreak noted, not changed.
- Relevant source files / documents / service records: #136 diagnosis comment; `docs/ORBIT_MODE.md` "December 7, 2026"; review and tester report in `docs/reviews/`.
- Checks actually run and results; distinguish synthetic/local from live:
  - Local, at `76b4d4d`: `npm run lint` exit 0; `npm run typecheck` exit 0; `env -u TAVILY_API_KEY npm test` 141 files / 1432 tests passed; `npm run build` exit 0. `TAVILY_API_KEY` is unset because it is set in this machine's shell and makes 4 pre-existing `app/api/chat/route.test.ts` cases fail (same 4 fail with main's config).
  - Regression: with `config/models.ts`, `config/orbit.ts`, `config/thinking.ts` from `origin/main`, the 4 new/updated Gemini tests fail (e.g. `expected 'google-default' to be 'google-3-6-flash'`); confirmed by updater and reviewer. Integrity test confirmed to fail on a disabled or missing id.
  - Student-tester: 375×812 and 1280×800, synthetic accounts, demo replies / stubbed UI; real local server only for signed-out 401s. No live model calls.
- Database state: no migration; nothing applied.
- Release state: not deployed at time of writing; deploys via Vercel when the PR auto-merges into main.
- Known risks or unverified behavior:
  - Not verified live: whether Gemini 3.6 Flash answers reliably on the production key.
  - Production `ORBIT_ADAPTIVE_ENABLED` state is unknown. If adaptive is on, every advanced turn goes to 3.6 Flash with no fallback; if 3.6 Flash fails there, adaptive Orbit fails the same way (honestly, as partial/error).
  - Google free tier vs paid billing may be the longer-term cause; separate human decision.
- Rollback/recovery: revert the squash-merged PR (config only; no data or schema change). Chats saved with `google-3-6-flash` keep that model id and keep working while it is enabled.
- Next action and owner:
  - Noah: after deploy, send one real Orbit turn and one new Gemini chat in production; confirm they complete with Gemini 3.6 Flash (and check Vercel logs for `/api/chat` and `/api/orbit` on Dec 3 if the HTTP status matters). Check production `ORBIT_ADAPTIVE_ENABLED`.
  - Noah/Jake: decide whether to move Google billing off the free tier.
  - `docs/CURRENT_STATE.md` should note that the Gemini default and Orbit's Google lead are now Gemini 3.6 Flash (3.8 Flash under More models).
  - Follow-up issues (pre-existing, not caused by this PR): Gemini model menu overflows the left edge at 375 px (`components/model-menu.tsx`); offline Orbit shows raw "Failed to fetch" (`components/orbit-chat.tsx`); `app/api/chat/route.test.ts` should stub `TAVILY_API_KEY`; `app/api/orbit/student-access.test.ts` demo retry loop could use a fixed seed; adaptive price tiebreak sends every advanced turn to one Google model with no fallback.
- Authorization still needed: none to merge (safe change). Production check is Noah's; billing tier change needs Noah/Jake.
