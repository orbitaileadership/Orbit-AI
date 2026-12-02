# Feature #113 — course quiz auto-submit review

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
