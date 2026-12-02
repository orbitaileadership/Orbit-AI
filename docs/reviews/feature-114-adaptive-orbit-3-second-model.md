# Feature #114 PR 3 — independent context and accounting review

## Verdict

**HUMAN REVIEW REQUIRED.** No unresolved technical blocker found in the reviewed PR 3 source. This is not merge approval. Routing, context transfer and paid-call changes require Noah/Jake approval; use `needs-human` and do not enable auto-merge. Production activation and paid evaluation remain separately gated.

## Provenance and scope

- Independent reviewer model: **gpt-6.1-sol**, explicitly configured by the supervising agent as the distinct second model, separate from implementation and the primary reviewer.
- Reviewed December 2, 2026, branch `feature/114-adaptive-orbit-3`, against merged PR 2 base `cb897739f92f3c70958ccd848bdbb3ef12d9093e`. The supervising agent identified the unchanged reviewed source as commit `923ced0a4d92732f9d3ca45cd923440ef85abb64`, with a clean tree before this documentation update.
- Read the approved issue scope, applicable workspace/protocol/review instructions, course/Orbit documentation, existing context/accounting/provider/persistence paths and all PR 3 implementation/test changes. Rechecked the final source after the finish-phase reservation-copy fix and additional tests/documentation.
- Applied the Supabase skill's ownership/key/RLS checklist to the existing data boundary; consulted its [current changelog](https://supabase.com/changelog) and [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security). No new table, policy, function, client privilege or schema change was introduced.
- This reviewer changed only this document. No application/test edits, Git mutations, paid calls, shared database writes, deployment or activation were performed.

## Findings

No remaining blocking finding in the current diff.

1. **Immutable context and evidence.** Both planner and answer receive the exact current original request once, chronological retained history/corrections, incomplete-answer labels, summary, preferences, server study constraints and owned excerpt blocks. The copied/frozen envelope is independent of planner paraphrases and reference omissions. Planner output cannot replace originals or mint evidence IDs. Source IDs identify the exact supplied bounded blocks, with filenames/pages retained; they do not claim unseen full-file or chunk coverage. Existing excerpt/recall limitations remain explicit.
2. **Exact limits and model policy.** Preflight serializes the same envelope used for dispatch and checks planner plus eligible answer system variants, including the longer missing-information variant, before helper spending. It repeats after a scoped summary changes the payload. Unsupported or decomposed plans fail explicitly; no task executor, fabricated task result or hidden legacy fallback is added. Selection uses the existing allowlist/capability policy, and actual calls retain registry model/effort validation and current availability gates.
3. **One accounted turn.** Summary, planner and direct answer share one immutable identity-bound PR 2 admission object, established with priced final-model headroom before helper work. Reserve → call → reconcile, monotonic estimates, conservative uncertain outcomes and call/time/concurrency limits remain in force. Optional adapter retry settings remain absent. Lifecycle events are fixed-field, bounded and exception-isolated from accounting; private prompts, planner prose and student message text do not enter public activity or logs.
4. **Cancellation and disconnect.** Helpers retain browser cancellation. Final cancellation remains attached through placeholder persistence, asynchronous reservation and post-reserve gates. Only the synchronous accounted dispatch handoff detaches browser cancellation; the final call still retains its bounded admission lifetime and drains/reconciles before persistence and lease release. Pre-dispatch cancellation releases only a certain undispatched reservation. No browser reopen/retry automatically replays work.
5. **Data ownership and complete-only effects.** Authentication, eligibility, rate limit, per-user lease, owned course/section/file selection and atomic quiz-start claims remain shared. Conversation GET/POST now also use explicit user filters. Student data still uses the session-bound client; administrative access remains confined to existing server lease/accounting helpers. The common final-save path retains widget validation, partial failures, consent-protected memories, quiz/card updates, completion-only attachment linking and post-save warnings without erasing a saved answer.
6. **Compatibility and truthfulness.** The adaptive flag is snapshotted before legacy four-provider gating. Flag-off retains legacy voting; adaptive mode needs eligible participating models only. Runtime-discriminated metadata readers handle adaptive records, historical ballots and malformed records on stream/reopen. Attribution distinguishes an actual complete answer, an attempt, incomplete state and zero-call demo; disabled helper thinking remains representable. The finish-phase reservation error no longer claims an already accepted message was never sent. Full activity exploration remains outside PR 3.

## Independent checks

- `npm test -- app/api/orbit/adaptive-route.test.ts app/api/orbit/route.test.ts lib/orbit/direct-context.test.ts lib/orbit/adaptive-call.test.ts lib/orbit/admission.test.ts lib/chat/summary-scope.test.ts lib/chat/summary.test.ts components/orbit-adaptive.test.ts components/orbit-lead-chip.test.ts components/orbit-vote-panel.test.ts lib/orbit/adaptive-contracts.test.ts lib/orbit/adaptive-policy.test.ts` — **199 passed across 12 files, exit 0**. Later changes added coverage and corrected user-facing copy; no reviewed accounting/context source changed afterward.
- `git diff --check` — passed, with a nonblocking line-ending advisory.
- Searched all production `orbit_details` readers; route/API, live event handling, saved message loading, lead chip and vote panel use the discriminated boundary.

## Supplied validation evidence

The following results were supplied by the supervising agent/tester and were not independently rerun by this reviewer:

- `npm run lint`, `npm run typecheck` and final diff check — passed.
- Final `npm test -- --maxWorkers=2` — **1,228 tests passed across 128 files**, 29.20 seconds. An earlier unrestricted run had 1,227 passes and one unrelated five-second Excel timeout during browser contention. The isolated Excel suite passed 14/14 in 1.84 seconds; no test or configuration was changed to obtain the final full pass.
- Tester report: **44 actual Chrome scenarios passed at 375×812 and 1280×800**, using the actual application components/CSS with synthetic API accounts, responses and persistence and external hosts blocked. Separate tester server/context/render/accounting/summary regression: **153 tests passed**. See [tester report](feature-114-adaptive-orbit-3-tester.md) for scenario counts, selector correction and limitations.
- Default elevated `npm run build` failed on unchanged `course-workspace-revamp.css` with the known local Turbopack worker panic, “Node exited before connection” (worker exit 0). No workaround was introduced. Elevated `npm run build -- --webpack` passed, generating **43 pages**; this does not establish that default Turbopack passed.

## Limits and next action

Browser API identities, denial states, streaming and persistence were synthetic; they do not demonstrate live two-account RLS or real provider behavior. Server drain/accounting were checked separately with mocked boundaries. No invoice ceiling, live quality, deployed reliability or launch readiness is established. The adaptive flag stays default-off; DAG execution, full activity UI and evaluation belong to later PRs.

Final source commit and webpack production-build evidence are recorded above. Retain the default-build limitation in the primary review/PR, open with `needs-human` and wait for Noah/Jake. Do not auto-merge or activate adaptive mode.
