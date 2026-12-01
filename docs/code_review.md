# Orbit AI — Code review checklist

The reviewer agent uses this checklist for every review. The verdict is PASS only
when nothing under "Blocking" fails and nothing under "Needs a human" is touched
without approval.

## Blocking (any failure = CHANGES_REQUESTED)
- [ ] Scope: the diff does only what the task asked; no unrelated edits, features, settings, dependencies or refactors.
- [ ] No throwaway files committed: test harnesses, demo or mini apps, screenshot scripts, screenshots, logs or temporary configs. Only the change, its tests (`*.test.ts(x)` and fixtures they import) and the review, tester report, handoff and PR description files.
- [ ] Size fits the task: a copy or style change is a few lines plus focused tests. If the diff is much bigger than the change needs, list each file that doesn't belong.
- [ ] Secrets stay server-side; no keys or tokens in client code, logs, screenshots or commits.
- [ ] No student message content in logs.
- [ ] Every paid model call uses reserve → call → reconcile, including retries and tool rounds.
- [ ] Ownership checks and RLS on every route that reads or writes user data.
- [ ] Email eligibility and early-access rules are enforced on the server, not only in the UI.
- [ ] No silent model substitution, dropped history, invented citations, or incomplete answers shown as complete.
- [ ] Payments stay disabled.
- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass (results pasted in the review).
- [ ] student_tester's report shows the change working on phone (375×812) and desktop (1280×800), including error states.

## Needs a human (write HUMAN REVIEW REQUIRED; never PASS on your own)
- Changes to `lib/auth`, `proxy.ts`, login or signup pages, `lib/billing`, `config/economics.ts`,
  `supabase/migrations`, or anything that makes paid live provider calls.

## Quality (request changes when clearly wrong)
- Reuses existing components and infrastructure; no duplicate helpers.
- Colours and styles come from `app/globals.css` tokens and `components/brand.tsx`.
- Model IDs, prices, limits and flags live in `config/`.
- New behaviour has tests; loading, empty and error states are handled.
- Text a student sees is clear and short.

## Output
Write `docs/reviews/<branch name with / replaced by ->.md` containing:
1. Verdict: PASS, CHANGES_REQUESTED, or HUMAN REVIEW REQUIRED.
2. Each problem as `file:line — what is wrong — what to change`.
3. The check results (lint, typecheck, test, build).