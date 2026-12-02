# Feature #113 — course quiz auto-submit review

Verdict: PASS (Round 2; safe client-only change, subject to the updater's required final release checks).

## Goal

P1: Starting a newly created course quiz immediately generates it in the selected AI, removing the second Send action while preserving saved-session navigation and existing safeguards.

## Scope

In scope: one-time client submit intent from quiz creation; readiness checks for the intended conversation, AI and quiz settings; existing provider/Orbit send functions; duplicate and stale-navigation prevention; focused synthetic tests; phone/desktop validation; course-workspace behavior note and required review/handoff/PR records.

Out of scope: automatic generation on saved-session opening, refresh, remount or return; automatic retries; ordinary course drafts; quiz content/model selection changes; server routes, billing, context assembly, schema, dependencies, paid provider tests and shared database changes.

## Done checklist

1. A single **Start in selected AI** action creates the named saved section quiz, opens the intended conversation and submits once without Enter/Send. Prove all three formats (multiple choice, short answer, flashcards) across OpenAI, Anthropic, Google, xAI and Orbit with focused mocked tests and representative actual-component browser journeys.
2. Submission waits until the correct conversation, selected AI, quiz settings and message loading state are ready; empty/default state cannot send. Prove delayed-load and mismatched conversation/model/settings tests, plus browser loading-state checks.
3. Repeated renders, React effect replay, rapid Start clicks and a manual Send racing auto-submit cannot duplicate initial generation. Prove focused race/effect tests and browser network request counts.
4. Leaving Courses or changing chat/AI while creation or message loading is pending cancels stale intent; it cannot submit into a different chat or replay when returning. Prove stale async completion/navigation tests and browser navigation checks.
5. Opening an unstarted saved quiz prefills only; opening a started/completed saved quiz, refresh, remount and returning to a chat never auto-submit. Ordinary course-chat drafts remain unchanged. Prove focused navigation/replay tests and saved-session browser checks.
6. Busy/loading, network failure, signed-out response, budget rejection, provider failure and uncertain/incomplete outcomes show existing truthful progress/error/retry states without automatic replay. Explicit student recovery remains possible under existing retry rules. Prove synthetic failure tests and representative phone/desktop error journeys.
7. Section/course IDs, format, question count, server-owned starting prompt and selected provider stay intact through the existing send flow; no client replacement of server instructions. Existing atomic quiz claims, ownership/RLS and reserve → call → reconcile remain unchanged. Prove request-payload assertions, relevant existing route/claim/accounting tests and diff inspection.
8. Signed-out students and attempts to open another student's quiz remain denied by existing server access checks, without a generation request or leaked data. Prove synthetic auth/ownership-denial browser/API tests and applicable existing endpoint tests; use fake data only.
9. At 375×812 and 1280×800, normal launch, saved-session reopening and failures are usable without overflow or obscured controls. Existing labels, keyboard activation and focus handling remain usable. Prove student_tester's observed browser report at both sizes, including keyboard/focus checks.
10. The diff stays within approved scope, retains design tokens and config conventions, and commits no temporary harnesses/screenshots/logs/configs. Prove `git diff --stat main...HEAD`, full diff inspection and `git diff --check`.
11. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass with actual recorded results. Reviewer re-runs checks when available and reports any environment limitations honestly.
12. Course-workspace behavior note, tester report, this review, feature handoff and PR description reflect verified behavior and limits. Safe reviewed changes follow auto-merge after required checks; risky changes receive `needs-human` and await authorized human approval.

## Safeguards

- Secrets and provider API calls remain server-side; no student content, keys or tokens in logs or committed artifacts.
- Verified-email eligibility, school-specific signup rules, early-access/waitlist guards, ownership checks and RLS remain enforced on the server.
- Every billable call retains atomic reserve → call → reconcile, including retry/tool rounds, with existing limits and uncertainty handling.
- No silent model substitution, hidden context loss, invented citations or incomplete output marked complete.
- Payments stay disabled. IDs, pricing, allowances, limits and flags remain in existing `config/` files.
- Reuse existing components/infrastructure and Orbit branding/design tokens. Preserve course source evidence and concurrent edits, and Orbit's routing/disclosure contract.
- Only synthetic data and mocked/demo generation; no paid calls, shared migrations, production settings changes or agent Slack posts.

## Human review needed

No planned auth/signup, billing/budget/reservation, migration or live paid-test changes. Any such scope discovered during implementation is **HUMAN REVIEW REQUIRED** and must be explicitly named in the review; the initial safe classification is conditional on preserving those boundaries.

## Rounds

Round 0 — checklist established on branch `feature/113-quiz-auto-submit-1` before app changes. Review verdict pending implementation and evidence.

### Round 1 — December 1, 2026

- Reviewed implementation: `6ff71074a980002dc5c130e4837dd2d1b6306bb9`.
- Verdict: **CHANGES_REQUESTED**.
- `components/orbit-chat.tsx:187` — after a new quiz's conversation load fails, the old active conversation remains alongside the new quiz prompt. The tester reproduced a manual Send posting that prompt to the old conversation with `startQuiz:false`. Canceling automatic intent alone does not protect explicit failure recovery. Prevent a failed new-launch prefill from being submitted to the prior conversation, and make explicit saved-session reopening recoverable; use a targeted client guard without changing generic streaming or server behavior. Prove failed new Orbit open → Send makes no generation request, then saved reopen → explicit Send uses the intended quiz ID, on phone and desktop.
- An earlier inventory-loading regression found during inspection was corrected before this commit by separating `courseInventory` from navigation cancellation. Delayed generic history loading can no longer be discarded merely by New chat.
- Scope: `git diff --stat main...HEAD` and `git log main..HEAD` were inspected. Local `main` is stale (`355a80f`), so those include already-merged workflow/contrast changes. The actual feature base is fetched `origin/main` at `64e17f9`; `git diff origin/main...HEAD` contains nine scoped implementation/test/review/behavior-note files, with no server/auth/billing/schema/config/dependency changes or committed temporary fixtures.
- Reviewer independently ran: `npm run lint` (pass, no warnings); `npm run typecheck` (pass); `npm test -- --maxWorkers=2` (116 files / 1,046 tests passed, 99.86 seconds); `npm run build` (pass, 43 pages; existing Google Sans fallback warning); focused intent/course/provider/Orbit tests (four files / 161 passed); `git diff --check origin/main...HEAD` (pass). Full tests/build needed authorized execution outside Windows sandbox for existing loopback/package/font access; no paid calls were made.
- Tester evidence so far: 30 normal AI × format × viewport cases, six loading/manual races, four busy-at-launch checks and four keyboard checks passed. Final failure/navigation report remains pending, with the wrong-chat recovery defect above open.
- Baseline limitations independently reproduced by tester: phone composer overflow and generic provider clean EOF without terminal-event labeling. Generic provider EOF retains `streaming`/`aria-busy` rather than marking complete, but lacks a terminal incomplete label. These unchanged generic behaviors are outside the approved initiation-only scope and must be disclosed rather than claimed correct. The wrong-chat handoff failure is directly within this feature's recovery contract and is blocking.
- Human review: no HUMAN REVIEW REQUIRED paths touched; client initiation continues through the unchanged server claim/accounting/access mechanisms.

### Round 2 — December 1, 2026

- Reviewed final application commit: `1e5c67bfcf1ce5f262bc054b9860b0865836e223`, following implementation `6ff71074a980002dc5c130e4837dd2d1b6306bb9`.
- Verdict: **PASS**. No remaining scoped bugs or blocking scope/safeguard findings.
- Round 1 fix: the catch branch clears only a matching new quiz's prepared request, consumes its ticket and directs explicit recovery through Saved quizzes. The existing view token prevents a stale failure from clearing another view. Generic saved-navigation and streaming behavior remain unchanged.
- Final tester report: [student report](feature-113-quiz-auto-submit-1-student-tester.md), 96 executed checks: 94 passed and two unchanged provider EOF-label failures explicitly retained. The two viewport recovery checks proved failed quiz B loading after quiz A cannot submit B's request to A; reopening B makes no automatic request, and explicit Send uses B with `startQuiz:true`. Representative normal Orbit launches also passed at both sizes after the fix. The unchanged generic EOF and phone-layout limitations are disclosed below; they are not remaining feature regressions.

#### Checklist disposition

| Item | Status and evidence |
| --- | --- |
| 1 | Met: 30 actual-component mocked browser combinations cover five AIs, three formats and both viewports; one intended generation POST per Start. |
| 2 | Met: delayed-load/readiness checks and payload assertions; consumers require the intended conversation and loaded quiz state, provider model and unchanged prompt. Empty/default state has no submit ticket. |
| 3 | Met: StrictMode/prop replay, six loading/manual race cases, four rapid-click cases, ticket lifecycle tests and synchronous send guards prevent duplicate first dispatch. |
| 4 | Met: delayed creation/load plus navigation, busy-at-launch and return checks emitted no stale or delayed dispatch; cancellation/view guards inspected. |
| 5 | Met: saved ready-session opening, refresh, revisit and remount intent handling never reconstruct automatic submission; ordinary draft flow inspected. |
| 6 | Met for this scope: error/denial/busy and independent interrupted-stream checks preserve existing states and prevent automatic retry; final failed-Orbit-load recovery passes. Generic provider clean EOF labeling remains an explicit inherited limitation, not a claim of correct terminal UI. |
| 7 | Met: browser request assertions preserve target/provider/section/format/count; four focused test files (161 tests) include server-owned instructions, atomic claims, ownership and existing provider/Orbit accounting/failure behavior. No server assembly or reserve/reconcile code changed. |
| 8 | Met for scoped client behavior: mocked 401/404 signed-out/foreign-quiz denials prevent generation; existing authorization/ownership route tests pass. Live two-account RLS behavior is not verified here and is not changed. |
| 9 | Met for scoped launch/recovery: observed 375×812 and 1280×800 flows plus four Tab/Enter checks; no styles changed. Existing provider phone overflow/input-width problems are baseline limitations, so full phone layout/accessibility quality is not claimed. |
| 10 | Met: full feature diff against fetched origin/main, commit log and diff checks inspected. Only client implementation, focused tests, behavior note and required records are included; temporary fixture/screenshots/scripts stay outside the repository. |
| 11 | Met for review: reviewer independently passed all four checks on implementation 6ff7107; on the targeted catch fix 1e5c67b, independently repeated clean lint/typecheck and 161 focused tests, with final targeted browser checks. The updater must run all four commands sequentially after this PASS and return to the loop on any failure. |
| 12 | Met for review: behavior note, tester report and reviewed handoff/PR drafts describe scope/evidence/limits. Updater must finalize commit/check/release placeholders before opening the PR and enabling safe auto-merge. |

#### Checks and safeguards

| Reviewer command | Actual result |
| --- | --- |
| `npm run lint` | Pass, no warnings, repeated on 1e5c67b. |
| `npm run typecheck` | Pass, repeated on 1e5c67b. |
| `npm test -- --maxWorkers=2` | Pass: 116 files / 1,046 tests on 6ff7107; worker cap avoids unrelated local load-sensitive Office timeouts. |
| `npm run build` | Pass on 6ff7107: Turbopack compile, TypeScript and 43 generated pages; existing Google Sans fallback warning. |
| Focused intent/course/provider/Orbit tests with two workers | Pass: four files / 161 tests, repeated on 1e5c67b. |
| Feature and working-tree diff checks | Pass; only Git's expected review-file LF/CRLF normalization notice. |

Server-only secrets, no student-content logging, eligibility/early-access, ownership/RLS, atomic reserve → call → reconcile, configured prices/limits, payment disablement, selected model/context and citation/completion contracts remain unchanged by the feature. No auth/signup, billing/budget/reservation, migration, dependency/configuration or live paid-test code is touched. **No HUMAN REVIEW REQUIRED paths are touched.** No shared database change, paid call or deployment was performed for this review.

#### Known limits and release gate

The tester reproduced provider clean EOF without a terminal label on origin/main `64e17f98a3c92610e14bf42d25abdc80a296b922`: it remains streaming/aria-busy, without marking complete, and never automatically replays. Phone Send overflow is also unchanged: right edges at 375px are 391.734px Claude, 383.094px Gemini and 381.438px Grok; Gemini's inline input can collapse. These need separate owner-tracked work and are not fixed or certified here. The new failed-launch wrong-chat recovery was fixed because it directly affects this feature's contract.

Browser APIs and accounts were synthetic; no live shared-backend isolation, provider quality, production deployment or broad launch readiness is claimed. Complete the required post-PASS check sequence, finalize records, and follow safe auto-merge only with required GitHub checks passing. Any source change requires its proportional re-review.

#### Updater post-PASS release gate

On final application commit `1e5c67b`, updater ran the required sequence serially: `npm run lint` passed cleanly; `npm run typecheck` passed; `npm test -- --maxWorkers=2` passed 116 files / 1,046 tests in 94.61 seconds; `npm run build` passed TypeScript and all 43 pages, with only the existing Google Sans fallback warning. Commands ran outside Windows sandbox for existing junction/loopback/font access. No live model calls, shared database changes or additional app edits followed this gate. Final records are documentation-only; GitHub checks must also pass before safe auto-merge.
