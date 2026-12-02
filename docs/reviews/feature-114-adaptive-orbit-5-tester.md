No bugs found

No open scoped defects after retest. One new live-activity inspection bug was reproduced and fixed during this round; details and before/after measurements are below.

## Environment and scope

December 2, 2026. Branch `feature/114-adaptive-orbit-5`, implementation working tree based on `df897c726e51ddd9c9dad7b4661ca37f343e4b64`. Updater/reviewer record the final implementation commit separately.

Actual `ChatApp`, `OrbitChat`, `CourseQuiz`, native activity disclosures, historical readers and application CSS ran in a fresh external Next webpack fixture, React StrictMode, at **127.0.0.1:3014**. Existing Playwright launched Chrome at **375×812** and **1280×800**. APIs/accounts/course/chat data/NDJSON/persistence were fake and external hosts were blocked. No real account, shared database, provider call, paid evaluation, dependency installation, production setting, activation or Slack post occurred.

## Resolved bug — major: live activity inspection was scrolled out of view

- Where: `components/orbit-chat.tsx`, the messages/phase auto-follow effect.
- Steps: send a synthetic live task turn; focus its Activity summary and expand with Enter; emit more task/check/recovery snapshots and the server reply-ID handoff while the summary remains focused.
- Expected: the expanded disclosure and visible keyboard focus remain at the student's reading position.
- Before fix: React preserved the same summary node, open state and focus, but `bottom.scrollIntoView()` pulled it completely offscreen. The focused summary measured **y=-587, height=60** on phone and **y=-225, height=40** on desktop. Both explicit visible-focus assertions failed.
- Fix: transcript auto-follow pauses while an activity is expanded or focus remains inside an activity. Ordinary following remains available when activity is collapsed and unfocused.
- Retest: both viewports passed every live snapshot/reply handoff with the same DOM node, open state, focus and visible summary. Final summary positions were **y=217** phone and **y=197** desktop. Enter/Space expand/collapse remained usable. Separate long-answer controls at both sizes confirmed that collapsed/unfocused activity still follows the final answer/footer after normal smooth scrolling settles.

## Actual-component browser results

| Group | Unique checks | Result |
| --- | ---: | --- |
| Expanded live activity, stable rows/focus/reply handoff; mixed model/provider/effort/timing; recovery with no recheck/later targeted pass/unrelated check | 10 | Passed after scroll fix |
| Generated-complete/message-partial, no-model failure, cancellation/skipped sibling, empty/demo/running timing, multiple independent disclosures | 14 | Passed |
| Unknown/private metadata and raw prose sentinels | 6 | Passed; no private field dump or broken answer |
| Default Medium, explicit Low/Medium/High and Auto request mapping/reload policy | 10 | Passed; actual fetch bodies observed |
| Existing task/direct/legacy/saved/error/access/quiz matrix | 48 | Passed after isolated fixture rerun |
| Task/check/escalation/synthesis progress, keyboard Stop, saved final reopening | 8 | Passed |
| Collapsed/unfocused long-answer following control | 2 | Passed |

The first three activity rows total **30** saved/live cases, plus **10** reasoning cases: **40 activity/reasoning cases**. Together with the 48 regression cases, eight Stop cases and two following controls, **98 unique browser scenarios passed after fixes/reruns**. The visible-focus checks are retests of the two live cases, not extra unique checks.

The original activity matrix recorded **39/40** because a phone Low-reasoning reload hit the temporary fixture's initialization wait timeout; its payload assertions had already run. The original regression matrix recorded **47/48** because one phone signed-out case emitted Next dev's “Router action dispatched before initialization” during concurrent fixture/HMR work. Both cases passed in isolated reruns; raw original failures are retained. Early following-control assertions were also corrected to allow trailing transcript margins and await normal smooth-scroll completion before checking the actual final footer. These fixture/setup/timing failures were not reproduced application defects and are not hidden as clean initial runs.

Observed behavior:

- Native details start collapsed, expand/collapse with Enter and Space, and retain independent state across multiple saved messages. Expanding, collapsing, saved reopening and refresh make no generation POST. Live snapshots replace existing rows rather than duplicating them.
- Actual recorded registry provider names, models, explicit/default/disabled effort, bounded stage roles, durations and fixed reasons render. Zero duration stays `0 ms`; running steps do not claim a completed duration. Parallel durations are explicitly not total turn time.
- Original failed task/check attempts remain visible after matching recovery. A deficient-task replacement without a later check says no completed recheck is recorded. A later matching targeted pass is scoped to that task; an unrelated task check does not verify the replacement. No whole-answer correctness claim is made from structural validation.
- Generated-complete metadata on a partial message shows “Answer attempt”, generation complete, and message incomplete/unconfirmed; it never says “Answered by” or “The answer is complete.” Null model/effort and skipped/cancelled rows remain explicit. Recorded models are not presented as independently proven billed calls; demos say no provider calls.
- Actual request bodies preserve initial/default `medium` and explicit `low`/`medium`/`high`. Auto omits `thinkingLevel` entirely and never sends literal `auto`. Reload returns the initial Medium default. Saved requested/actual settings remain independent of a later composer change. Controls are disabled while busy.
- All three quiz formats still submit once with the intended conversation and `startQuiz: true`; consumed-intent render replay and saved reopening add no generation. Offline, truncation, mock denial and incomplete-turn states remain explicit with no automatic retry.
- No document horizontal overflow or browser runtime error remained in final scenarios. Widths stayed **375/375** and **1280/1280**. Inspected phone mixed/saved-partial and desktop live activity screenshots show wrapping labels, visible focus and readable rows. Existing polite progress status remains in use; opening the long history does not add a whole-history live announcement.

## Independent source tests

Added only `components/orbit-activity-student.test.ts` (**8 cases**): raw opaque task IDs and answer-content sentinels do not enter activity; actual registry provider/default/disabled/explicit effort remain distinct; generated-complete metadata cannot confer saved authorship on partial/error/streaming/empty messages; unknown prompt/private-thought/worker-analysis fields are rejected through the actual message reader.

`npx vitest run components/orbit-activity-student.test.ts components/orbit-activity.test.ts components/orbit-adaptive.test.ts components/orbit-lead-chip.test.ts --maxWorkers=2` — **71 passed across four files**, exit 0. `git diff --check` passed. The first version of the new test fixture assigned a readonly property; tester corrected it with an immutable object before final typecheck. Updater independently confirmed final typecheck/full-suite success. Full lint/typecheck/test/build and final risk classification are recorded by updater/reviewer, not claimed as tester-run checks.

## Limits and artifacts

- Fake 401/404 responses prove client denial handling, not live signed-in two-account authorization/RLS. Browser streams/persistence do not establish actual provider billing, server drain, lease or database behavior. Existing execution remains unchanged and its regression evidence is separate.
- Browser quiz checks cover initiation/replay; the fake plain answer does not claim server-validated interactive study quality. No live quality, production activation or invoice guarantee is claimed.
- All fixture/scripts/screenshots/JSON remain outside the repository at `C:/Users/noaht/AppData/Local/Temp/orbit-114-pr5-student-ui/`. Scripts: `activity.mjs`, `check.mjs`, `stop.mjs`. Evidence includes `activity-results.json`, `results.json`, `visible-focus-results.json` (before), `visible-focus-fixed-results.json`, `collapsed-follow-final-results.json`, `reasoning-low-rerun.json`, `signedout-rerun.json`, and `stop-results.json` under `artifacts/`.
- Temporary fixture server and Chrome processes were stopped after testing. Tester repository edits are this report and the eight-case test file only; no app code, harness, screenshot, logs, configuration or dependencies were added to the repository.
