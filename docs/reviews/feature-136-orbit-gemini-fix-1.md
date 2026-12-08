# Feature #136 review — fix Orbit Mode's failing Gemini model (PR 1 of 1)

Branch: `feature/136-orbit-gemini-fix-1` · Issue: [#136](https://github.com/orbitaileadership/Orbit-AI/issues/136) · Base: `b4e4688` (origin/main) · Risk: **safe** (config, tests and docs only), unless the diff ends up touching a "Needs a human" path (see below). Live model tests: **not allowed**.

## Goal

P0: Orbit Mode answers students again. The diagnosis on the issue found that Orbit's Gemini answer model, `google-default` (`gemini-3.8-flash`), mostly fails or stalls on our key (8 ok / 20 failed since Nov 1, median 82 s), and the adaptive selector sends every advanced turn to it. Regular Gemini chat defaults to the same model. The fix makes the already-enabled, same-price `google-3-6-flash` (Gemini 3.6 Flash) the Gemini role holder. Students then get a working Gemini lead, adaptive answer and Gemini chat default, and a clear non-complete error if a turn still fails. Engineering acceptance: Noah. Product acceptance: Jake. Whether 3.6 Flash works on the production key is confirmed only by Noah's own check after merge.

## In scope

- `config/orbit.ts`: `ORBIT.candidates.google` → `google-3-6-flash`; the Google entry in `ADAPTIVE_MODEL_POLICY` → `google-3-6-flash` (same floor/priors unless the handoff justifies a change).
- `config/models.ts`: Gemini 3.6 Flash becomes the first enabled Google model in `MODELS`, so `modelsFor("google")[0]` / `defaultModelFor("google")` is `google-3-6-flash`; `MENU_MAIN.google` leads with `google-3-6-flash`; `SUMMARY_MODEL.google` → `google-3-6-flash`. `google-default` (3.8 Flash) stays `enabled: true` and appears under "More models". Prices unchanged. Student-visible label/description tidy-up for the two entries only if needed for item 5.
- `config/thinking.ts`: add `gemini-3.6-flash` to `THINKING_MODELS` with a dated source comment (Google thinking table, checked Dec 7).
- Tests: update existing tests that pin `google-default` as Orbit's Google candidate (`config/orbit.test.ts`, `app/api/orbit/route.test.ts:235-251`, and any others that break); new regression and config-integrity tests; mocked-provider Orbit route cases (items 7–13).
- Docs: dated note in `docs/ORBIT_MODE.md`; feature handoff `docs/handoffs/2026-12-07-orbit-gemini-fix.md`; tester report `docs/reviews/feature-136-orbit-gemini-fix-1-tester.md`; PR description `docs/reviews/feature-136-orbit-gemini-fix-1-pr.md`; this review.

## Out of scope

- Changing Orbit's voting design, the Google 503/timeout three-provider fallback, ballots, voters (`google-3-1-flash-lite` stays), budgets, pricing, output caps or timeouts.
- Any runtime fallback from a failed Gemini call to another model (that would be a silent substitution).
- Turning `ORBIT_ADAPTIVE_ENABLED` on or off, or any Vercel/production env change.
- Rewriting stored conversations: chats already saved with `model_id = google-default` keep 3.8 Flash.
- Provider code (`lib/providers/*`), route logic (`app/api/orbit/route.ts`, `lib/orbit/*`), UI components, `lib/billing`, `config/economics.ts`, auth, migrations, new dependencies, live model calls.

## Done checklist

"Tester" means the student-tester's report at 375×812 and 1280×800, synthetic account, `LIVE_MODELS` off (demo replies or stubs; say which). "Route test" means a vitest case in `app/api/orbit/*.test.ts` with mocked provider calls and `test/fake-supabase`.

### Config

1. **Orbit's Google lead.** `ORBIT.candidates.google === "google-3-6-flash"`; voters unchanged (`google-3-1-flash-lite` etc.). Proof: `config/orbit.test.ts` asserts it; diff inspection.
2. **Adaptive policy.** `ADAPTIVE_MODEL_POLICY` contains `google-3-6-flash` (advanced floor) and no longer contains `google-default`; `selectAdaptiveModel` for an advanced assessment with all four advanced models available returns `google-3-6-flash` (with a thinking level when reasoning is asked for). Proof: `lib/orbit/adaptive-policy.test.ts` case.
3. **Gemini chat default.** `defaultModelFor("google") === "google-3-6-flash"`, `MENU_MAIN.google[0] === "google-3-6-flash"`, `SUMMARY_MODEL.google === "google-3-6-flash"`; `DEFAULT_MODEL_ID` (`MODELS[0]`) and the other three providers' defaults are unchanged; `google-default` is still enabled and listed by `modelsFor("google")` (so it shows under More models). Proof: unit test in `config/*.test.ts`; tester opens the Gemini model menu at both sizes and sees 3.6 Flash selected by default and 3.8 Flash under More models.
4. **Thinking support.** `supportsThinkingLevel("gemini-3.6-flash") === true`; the comment names the source and date. The Orbit route's thinking check (`app/api/orbit/route.ts:77`) passes for every candidate. Proof: unit test; route test sending `thinkingLevel: "high"` that does not return `orbit_thinking_unavailable`.
5. **What voters and students read.** The ballot candidate line for Google (`route.ts:169`, `label — description`) reads "Gemini 3.6 Flash — <non-empty description>", not a trailing empty description. Model descriptions stay short and truthful (no quality claims). Proof: route test asserting the vote system text contains `google: Gemini 3.6 Flash` and not `Gemini 3.8 Flash`; diff inspection of `config/models.ts`.
6. **Regression test fails on main.** At least one test asserts Orbit's Google candidate, the adaptive policy's Google entry and the Gemini default are not `gemini-3.8-flash` and do support thinking. The handoff states it was run against main's config (or the reverted config lines) and failed. Proof: test file + handoff note; reviewer may check by reverting the config lines locally.
7. **Config integrity test.** A test iterates every model id that `config/orbit.ts` references (`ORBIT.voters`, `ORBIT.candidates`, `ADAPTIVE_MODEL_POLICY[].modelId`, `ADAPTIVE_PLANNERS`) and asserts each exists in `MODELS`, is `enabled`, and belongs to the expected provider; every `ORBIT.candidates` api model and every advanced-floor policy model supports thinking. Proof: test fails if any one is set to a missing id or `enabled: false` (handoff says how this was checked).

### Orbit route, mocked providers (legacy vote path, `ORBIT_ADAPTIVE_ENABLED` off in the test)

8. **All four ballots succeed.** Turn completes: four `orbit_vote` calls, one `orbit_answer`, `done` event, assistant message saved `status: "complete"`. Proof: route test.
9. **Google 503 → three-provider fallback.** Google voter returns a typed pre-stream 503 twice (one bounded retry); the other three vote with a candidate list excluding Google; the turn completes; saved details disclose Google's exclusion; Google is never lead or specialist. Proof: route test (existing test may be reused if it already covers this; name it).
10. **Google timeout → three-provider fallback.** Google voter hits its voting deadline (TimeoutError reason); no retry after timeout; turn completes with the same disclosure. Proof: route test (existing or new; name it).
11. **Gemini chosen as lead.** Ballots nominate Google; the `orbit_answer` call uses `{ id: "google-3-6-flash", apiModel: "gemini-3.6-flash" }` with the requested thinking level; stream event and saved message carry `model_id: "google-3-6-flash"`, `status: "complete"`, `orbit_details.lead: "google"`. Proof: updated `app/api/orbit/route.test.ts` case (currently lines 235–251).
12. **Adaptive turn answered by Gemini 3.6 Flash.** With adaptive enabled in the test, an advanced assessment routes `orbit_adaptive_answer` to `google-3-6-flash`; the turn completes and saves that model id. Proof: `app/api/orbit/adaptive-route.test.ts` case.
13. **Failed lead is not complete.** The lead (Gemini) call fails or times out after voting; no other model is called in its place; the saved assistant message is not `complete` (failed/partial per existing states); the stream ends with an error code the UI maps to existing text (`orbit_call_failed` / `orbit_incomplete_response`). Same for a failed adaptive answer. Proof: route tests in both files.

### Spending and safety

14. **Reserve → call → reconcile unchanged.** Every voter, the Google retry, specialist, lead, adaptive planner/answer and summary call still goes through the existing reserve/settle path; the new model's reservation uses its configured price. Proof: diff shows no change to `lib/orbit/call.ts`, `lib/orbit/admission.ts`, `lib/billing`, `config/economics.ts`; route tests assert `reserve` called with `google-3-6-flash` for the Gemini lead.
15. **No silent substitution or history loss.** The model change is a configuration choice made before voting/dispatch and is disclosed (label shown to voters, actual model id saved, ORBIT_MODE note, PR description). Existing chats saved with `google-default` keep it. No runtime retry to another model is added. Proof: diff inspection; tester reopens an existing Gemini chat (seeded with `google-default`) and sees 3.8 Flash still selected.

### Student-visible behaviour (tester, both sizes)

16. **Orbit happy path.** Send a message in Orbit Mode: the vote shows, a lead answers, the answer is saved and remains after reload; when Gemini is lead the chip/label says Gemini 3.6 Flash. Proof: tester at 375×812 and 1280×800 (demo replies).
17. **Orbit failure state.** A failed Orbit turn (stubbed provider failure or offline network) shows a clear message that the message wasn't fully answered, no stuck spinner, input usable again, nothing shown as complete. If the stub cannot be triggered in the browser with `LIVE_MODELS` off, the tester says so and items 13 route tests stand as proof. Proof: tester at both sizes.
18. **Gemini chat.** New Gemini chat uses 3.6 Flash by default; the model menu is keyboard-operable with visible focus and labelled options (existing menu, no regressions); no layout overflow at 375 px. Proof: tester at both sizes.
19. **Signed out and other students.** Signed-out `POST /api/orbit` and `/api/chat` still return 401; another student's Orbit conversation id still returns 404/not found. Unchanged by this diff. Proof: tester request; existing route tests still pass.

### Docs and checks

20. **`docs/ORBIT_MODE.md`.** Dated note (December 7, 2026) with the diagnosis (ledger evidence by state/error code only), the config change, that 3.8 Flash stays under More models, that availability of 3.6 Flash on the production key is unconfirmed until Noah's check, and the free-tier question as a separate human decision. Proof: diff inspection.
21. **Handoff and PR description.** `docs/handoffs/2026-12-07-orbit-gemini-fix.md` (from `TEMPLATE.md`) and `docs/reviews/feature-136-orbit-gemini-fix-1-pr.md` exist, say `Part of #136`, and list "Next action": Noah's production check, and whether `docs/CURRENT_STATE.md` should change. `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` are not edited. Proof: diff inspection.
22. **Checks.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass. Proof: reviewer re-runs and pastes results.
23. **Scope.** `git diff --stat main...HEAD` shows only the files listed under In scope; no screenshots, scripts, harnesses, logs, `.env*` or AGENTS.md drift. Proof: reviewer.

## Safeguards that apply (AGENTS.md)

- Secrets server-side: no key or env value in tests, docs or the review. Provider keys untouched.
- No student message content in logs or docs: diagnosis cites ledger state/error codes and timings only; tests use synthetic text.
- Ownership and RLS: unchanged; item 19 confirms no regression.
- Reserve → call → reconcile for every billable call, including the Google retry and adaptive stages: item 14.
- No silent model substitution, dropped history, invented citations or incomplete answers shown as complete: items 13, 15, 17.
- Payments disabled: not touched.
- Config values in `config/`: the change lives only in `config/orbit.ts`, `config/models.ts`, `config/thinking.ts`.
- Live model calls: not allowed for this feature; tester and updater keep `LIVE_MODELS` off.

## Human review needed

- None expected. The planned diff touches no `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts`, `supabase/migrations`, and makes no live paid calls.
- If the diff touches any of those paths, it becomes **HUMAN REVIEW REQUIRED** and takes the `needs-human` path.
- Not a code-review gate, but noted: production confirmation that Gemini 3.6 Flash answers on the real key is Noah's own post-merge check. Moving Google billing off the free tier is a separate human decision.

## Rounds

<!-- Append each review round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-07 — commit `b7a209b` — PASS

**Verdict: PASS.** No HUMAN REVIEW REQUIRED: the diff touches no `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts` or `supabase/migrations`, and no live paid model call was made (tester ran with `LIVE_MODELS=off` overriding `.env.local`; all route tests mock providers). Safe path (auto-merge) once items 21 and 22 are redone by the updater at steps 5–6.

**Scope** (`git diff --stat origin/main...HEAD`, 16 files): `config/{orbit,models,thinking}.ts`, their tests, `lib/orbit/*.test.ts` and `components/orbit-activity-student.test.ts` (id swaps only), `app/api/orbit/{route,adaptive-route,student-access}.test.ts`, `docs/ORBIT_MODE.md`, this review and the tester report. No harnesses, screenshots, logs, `.env*`, dependencies or app-code changes outside `config/`. Met.

**Checklist**

1. Met — `config/orbit.ts:9`; `config/orbit.test.ts` candidates assertion; voters unchanged.
2. Met — `config/orbit.ts:45`; `lib/orbit/adaptive-policy.test.ts` "sends an advanced turn to Gemini 3.6 Flash" (high by default, medium when explicit).
3. Met — `config/models.ts` entry moved first among Google, `MENU_MAIN.google`, `SUMMARY_MODEL.google`; `config/models.test.ts` (#136) case also pins other providers' defaults and `DEFAULT_MODEL_ID`; tester saw 3.6 Flash default and 3.8 Flash under More models at both sizes (stub UI).
4. Met — `config/thinking.ts:6-8` with dated source; route test "does not replace a failed Gemini lead" sends `thinkingLevel: "high"` and asserts no `orbit_thinking_unavailable`; integrity test asserts every candidate supports thinking.
5. Met — `app/api/orbit/route.test.ts` asserts `google: Gemini 3.6 Flash — Fast all-round help` and no `Gemini 3.8 Flash`. `google-default` description emptied (no longer a candidate, so not shown to voters; the menu does not show descriptions).
6. Met — reviewer reverted `config/orbit.ts`, `config/models.ts`, `config/thinking.ts` to `origin/main` locally: 4 tests failed (`config/models.test.ts` #136, `config/orbit.test.ts` candidates and "Gemini role holders (#136)", `lib/orbit/adaptive-policy.test.ts` #136); restored afterwards. Handoff note still to be written (item 21).
7. Met — `config/orbit.test.ts` "Orbit model references (config integrity)". Reviewer mutation: setting `ORBIT.voters.google` to a missing id made the integrity case fail; restored.
8. Met — existing "makes exactly four votes and one answer for a solo turn" (route.test.ts:226) passes.
9. Met — existing "continues with three disclosed votes after two Google 503s" (route.test.ts:349) and "retries only Google once" (:336).
10. Met — existing "continues without Google after a timeout on retry=%s" (route.test.ts:447).
11. Met — route.test.ts:235 updated to `google-3-6-flash` / `gemini-3.6-flash`, saved `model_id`, `lead: "google"`, `status: "complete"`.
12. Met — adaptive-route.test.ts "answers an advanced turn with Gemini 3.6 Flash and saves that model (#136)".
13. Met — route.test.ts:253 (`orbit_call_failed` and `orbit_call_timeout` with partial text: one answer call, no other model, saved `partial`, lease released) and adaptive-route.test.ts "does not replace a failed Gemini 3.6 Flash adaptive answer" (`orbit_call_failed`, `partial`, no third call).
14. Met — no change to `lib/orbit/call.ts`, `lib/orbit/admission.ts`, `lib/billing`, `config/economics.ts`; `lib/orbit/call.test.ts` asserts `reserve(..., "google-3-6-flash", ...)` before stream and settle; adaptive-route test asserts the adaptive answer reservation uses `google-3-6-flash`. Price for 3.6 Flash unchanged from main.
15. Met — config-only, disclosed in `docs/ORBIT_MODE.md` and model comments; no runtime fallback added; tester reopened a chat seeded with `google-default` and saw 3.8 Flash selected (stub UI).
16. Met (stub UI, demo shape) — tester at 1280×800 and 375×812; plus `student-access.test.ts` demo case through the real route.
17. Met (stub UI) — tester at both sizes; route tests in item 13 are the server proof.
18. Met for this change — default, keyboard, focus and labels at both sizes. The menu overflowing the left edge at 375 px is pre-existing on main (`components/model-menu.tsx`, same button width), see suggestions.
19. Met — tester's real-server signed-out 401s; new `app/api/orbit/student-access.test.ts` (401 signed out; 404 for another student's conversation with no call, no write, lease released). Real-DB two-account RLS check awaits staging.
20. Met — `docs/ORBIT_MODE.md` dated note: diagnosis by state/error code/timings only, change, 3.8 Flash kept, production availability unconfirmed, free-tier as a separate decision.
21. Not yet — handoff `docs/handoffs/2026-12-07-orbit-gemini-fix.md` and `docs/reviews/feature-136-orbit-gemini-fix-1-pr.md` are written by the updater at loop step 6 (after PASS). They must say `Part of #136`, record the item-6 main-config failure, Noah's production check, and whether `docs/CURRENT_STATE.md` should change. `CURRENT_STATE.md`/`DECISIONS.md` are not edited (met).
22. Met — see checks below.
23. Met — see scope.

**Safeguards:** secrets — none in diff (met). Student content in logs/docs — none; synthetic text only (met). Ownership/RLS — unchanged, item 19 (met). Reserve → call → reconcile — item 14 (met). No silent substitution / incomplete shown complete — items 13, 15 (met). Payments — untouched (met). Config in `config/` — met. Live calls — none (met).

**Problems (blocking):** none.

**Suggestions (non-blocking, separate issues):**
- `components/model-menu.tsx` — the Gemini model menu opens about 72 px off the left edge at 375 px (pre-existing on main). Now slightly more relevant because 3.8 Flash moved under More models. Follow-up issue.
- `components/orbit-chat.tsx` `send()` catch — offline shows raw "Failed to fetch" (pre-existing). Follow-up issue.
- `app/api/orbit/student-access.test.ts:56-60` — the demo case loops up to 40 turns waiting for a Google lead (chance of no Google lead about 1 in 100,000). Acceptable; a deterministic seed would be cleaner.
- `app/api/chat/route.test.ts` — 4 tests fail when `TAVILY_API_KEY` is set in the shell; reviewer confirmed the same 4 fail with main's config, so this is pre-existing test-env leakage, not this PR. Follow-up issue to stub the env in that file.

**Checks run by reviewer (at `b7a209b`, Windows, Git Bash):**
- `npm run lint` — exit 0.
- `npm run typecheck` — exit 0 (`next typegen && tsc --noEmit`).
- `env -u TAVILY_API_KEY npm test` — exit 0, **1432 passed (1432)**. `TAVILY_API_KEY` is unset because it is set in this machine's shell and leaks into `app/api/chat/route.test.ts`.
- With `TAVILY_API_KEY` set: `npx vitest run app/api/chat/route.test.ts` — 4 failed / 76 passed on this branch and the same 4 with `config/` reverted to `origin/main` (pre-existing).
- `npm run build` — exit 0.
- Regression check (item 6) and integrity mutation (item 7) as described above; working tree restored to `b7a209b` both times.
