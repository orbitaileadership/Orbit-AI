# Orbit AI — Code review checklist

The reviewer agent uses this checklist for every review. The verdict is PASS only
when nothing under "Blocking" fails and nothing under "Needs a human" is touched
without approval.

## Blocking (any failure = CHANGES_REQUESTED)
- [ ] Scope: the diff does only what the task asked; no unrelated edits, features, settings, dependencies or refactors.
- [ ] No throwaway files committed: tests, their helpers, fixtures or configs, test harnesses, demo or mini apps, screenshot scripts, screenshots, logs or temporary configs. Only the change itself. The review, tester report, test results and handoff go in the PR description, not in files.
- [ ] Size fits the task: a copy or style change is a few lines. If the diff is much bigger than the change needs, list each file that doesn't belong.
- [ ] One small step: every new or changed file is short enough for Noah to read.
- [ ] Secrets stay server-side; no keys or tokens in client code, logs, screenshots or commits.
- [ ] No student message content in logs.
- [ ] Every paid model call uses reserve → call → reconcile, including retries and tool rounds.
- [ ] Ownership checks and RLS on every route that reads or writes user data.
- [ ] Email eligibility and early-access rules are enforced on the server, not only in the UI.
- [ ] Until login exists, uploading and asking an AI work only on a developer's own computer or with the team password: the server checks this and refuses them everywhere else, including on Vercel previews and production, and a test shows it (run from the temporary folder, result in the PR description).
- [ ] No silent model substitution, dropped history, invented citations, or incomplete answers shown as complete.
- [ ] Payments stay disabled.
- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass (results pasted in the review).
- [ ] student-tester's report shows the change working on phone (375×812) and desktop (1280×800), including error states.

## Needs a human (write HUMAN REVIEW REQUIRED; never PASS on your own)
Any change, however small and wherever the code lives, to:
- **Auth:** login, sign-up, sessions, email eligibility, early access or the waitlist, including their pages and the
  proxy that checks each request's session.
- **Billing:** billing, payments, budgets, allowances, prices, or the reserve → call → reconcile code.
- **Database migrations.**
- **Paid live provider calls:** anything that makes them.

## Quality (request changes when clearly wrong)
- Reuses existing components and infrastructure; no duplicate helpers.
- Colours and styles come from `app/globals.css` tokens.
- Model IDs, prices, limits and flags live in `config/`.
- New behaviour has tests, run from the temporary folder (AGENTS.md "Commands") with their results in the PR description; loading, empty and error states are handled.
- Text a student sees is clear and short.

## Output
Write `review.md` in the temporary folder the feature session gives you (outside the repo, never committed), containing:
1. Verdict: PASS, CHANGES_REQUESTED, or HUMAN REVIEW REQUIRED.
2. Each problem as `file:line — what is wrong — what to change`.
3. The check results (lint, typecheck, test, build) and the temporary tests' results.