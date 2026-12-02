Part of #113

Starting a course quiz opens the selected AI and immediately begins generating the set. Students no longer need to press Send after **Start in selected AI**. Opening an unstarted saved quiz still prefills its request for an explicit Send.

### What changed

- Quiz creation carries a temporary one-time submit ticket; saved-session opening never creates one. A stale course save cannot launch after leaving the workspace.
- Provider and Orbit chat wait for the intended conversation, AI and quiz state, then use the existing send functions. Ticket consumption and synchronous send guards prevent effect replay, rapid clicks and manual-send races from duplicating generation. Navigation, changed drafts/models, busy state and loading failures cancel automatic submission.
- A failed new Orbit handoff clears its prepared prompt and tells the student to reopen Saved quizzes; manual recovery cannot send the new quiz request into the previously active chat. Final application commit: `1e5c67bfcf1ce5f262bc054b9860b0865836e223`.
- Server prompts, section context, atomic quiz claims, ownership checks, budgets and accounting are unchanged. No schema, dependencies, auth/billing code or production settings changed. The course workspace note explains the new behavior.

### Validation

- Final sequential post-PASS gate on `1e5c67b`: `npm run lint`, `npm run typecheck`, `npm test -- --maxWorkers=2` and `npm run build` passed. Production build generated 43 pages; reviewer independently passed all four commands on the first implementation and repeated lint/typecheck/focused checks for the targeted final guard.
- `npm test -- --maxWorkers=2`: 1,046 tests passed across 116 files. Worker cap avoids unrelated Office import timeouts under concurrent local build load; Windows junction/loopback tests needed elevated execution. No test/configuration changes hide failures.
- [Student tester report](https://github.com/orbitaileadership/Orbit-AI/blob/9d8bc615e168e59633c4bd7c8ed613f836cdd126/docs/reviews/feature-113-quiz-auto-submit-1-student-tester.md): 96 executed checks, 94 passed and two known baseline provider EOF-label failures. All 30 format × AI × size successes passed at 375×812 and 1280×800, plus loading/manual races, busy, keyboard, rapid clicks, navigation and denial checks. The failed-new-Orbit-open recovery fix and normal Orbit success passed at both sizes on the final application commit.
- Reviewer verdict: **PASS**, Round 2 for `1e5c67b`; checklist, fixed wrong-chat recovery finding and independent evidence in `docs/reviews/feature-113-quiz-auto-submit-1.md`. No HUMAN REVIEW REQUIRED paths are touched.

### Limits and next step

Synthetic local data and mocked model responses only; no paid calls, shared migrations, signed-in shared-backend test or live provider quality claim. Existing Google Sans fallback warning remains. Existing Claude/Gemini/Grok phone overflow reproduces identically on origin/main. A provider stream ending cleanly without a terminal event also retains origin/main's streaming/aria-busy UI without a final incomplete label; auto replay is prevented, but that generic streaming limitation is outside this PR. Orbit handles this uncertain stream state through its existing error flow.

Reviewer PASS and final local release checks are complete. This safe PR follows auto-merge after GitHub checks pass. Deployment is not yet verified.

### Rollback

Revert the merge commit to restore prefill-only new quiz launches. No database rollback is needed. Failed/uncertain attempts continue through explicit existing recovery and saved-result checks.

🤖 Generated with Codex
