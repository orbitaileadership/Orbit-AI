# Task handoff — clean slate: one Orbit page, the agent and Slack setup, and the rules

- Date / owner: 2026-12-23 / Noah
- Status: awaiting review (reviewer PASS; waiting for Noah or Jake to approve)
- Task and acceptance criteria: #180, PR 1 (its only PR). Checklist: `docs/reviews/feature-180-clean-slate-1.md`.
- Repository / branch / exact commit or PR: local branch `feature/180-clean-slate-1`, from `87eae5e`. Its remote branch is `claude/nifty-johnson-m5i40k`, the only one this cloud session may push to. Reviewed code: `77af495`; later commits change only documents. The PR was not open when this was written.
- Working tree: clean after the commit.
- What changed and why (brief): removed the old app, its tests, docs, migration files, workers and unused npm packages, because its database tables are gone and Noah is rebuilding one small file at a time. Left 41 tracked files: one page, the wordmark, the tab icons, colour and text tokens, the project setup, the three Slack workflows with their scripts and tests, the `Offline verification` check, and the agent rules without links to deleted files.
- Important decisions and their approval source: scope from #180. These were made by the feature session (AGENTS.md "Features" step 7) and can be overruled:
  1. "Needs a human" now describes what the code does, wherever it lives: auth, billing, database migrations, paid live calls. Every category stays, with the same list in `docs/code_review.md`, the reviewer, the updater and the `feature` skill.
  2. `components/brand.tsx` keeps only the wordmark. Model IDs, prices, limits and flags go in `config/` when rebuilt.
  3. Email eligibility is not settled here; both existing rules stay as written (see Next action).
  4. The `eval:quality` command is gone. Live quality evaluations still need their own explicit permission.
  5. `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` are gone. Shared-state and decision changes go in handoffs.
  6. `.gitignore` is unchanged.
  7. `.env.example` has names only: Supabase, `LIVE_MODELS` and the four provider keys.
  8. `app/icon.png` and `app/apple-icon.png` stay, unchanged: they are part of Orbit's look and work on any background. The first build used `public/brand/orbit-mark.png` instead; the student tester found it nearly invisible on dark tabs.
  9. Light or dark follows the device setting. The in-app override and its start-up script are gone; kept token values are unchanged. Reduced motion is now one rule for everything.
  10. Geist is the only font. Geist Mono is gone because nothing uses it.
  11. The token test is gone; a short page test replaces the old page tests.
  12. `feedback-checks.yml` lost only the `test:feedback` step and the `codex/...` triggers.
- Relevant source files / documents / service records: `app/`, `components/brand.tsx`, `AGENTS.md`, `docs/code_review.md`. Old code: git tag `old-orbit`.
- Checks actually run and results; distinguish synthetic/local from live: all local, no `.env.local`, after a clean `npm ci`. Lint, typecheck, tests (91: 90 Slack, 1 page), `npm run build` and `npm run build -- --webpack` pass. The build has only `/`, not-found and the two icons, which the page links and which return 200. On the production build, old addresses return 404. The page was opened in Chromium at 375×812 and 1280×800, light and dark: no sideways scroll, no console errors, text contrast at least 6:1. No live model calls.
- Student tester (`af858f1`): one minor bug, the tab icon nearly invisible on dark tabs. Fixed in `77af495` by restoring the original icons; the reviewer checked the fix, the tester did not rerun. Report: `docs/reviews/feature-180-clean-slate-1-tester.md`.
- Reviewer (`77af495`): PASS, with HUMAN REVIEW REQUIRED for auth, billing, migrations, and the agent rules and required check.
- Database state: nothing run or changed. `supabase/migrations` was deleted from the repository only.
- Release state: not deployed. Merging deploys `main`, which replaces the running app with the one page.
- Known risks or unverified behavior: `Offline verification` has not run on GitHub yet. No check was possible here on whether a Supabase GitHub integration watches the deleted folder. The privacy and terms pages are gone. `npm audit` lists 12 issues in packages that stay (3 critical), at the same versions as before.
- Rollback/recovery: revert the merge commit, or take files from the `old-orbit` tag. The old app's database tables are already gone, so the old app would not work again.
- Next action and owner:
  - Feature session: post the decisions above as a comment on #180, push, and open the PR with `needs-human` and no auto-merge.
  - Noah: before approving, confirm no Supabase GitHub integration acts on `supabase/`.
  - Jake and Noah: settle a conflict that was there before this PR. `docs/ENGINEERING_PROTOCOL.md` section 7 says only exact `uwo.ca` emails; `AGENTS.md` says any verified email by default. Decide before login is rebuilt.
  - Noah or Jake: after merging, open the live site on a phone and a computer.
  - Noah: decide on a separate task for the `npm audit` issues.
  - Noah and Jake, before sign-ups or uploads: bring back the privacy and terms pages.
- Authorization still needed: Noah or Jake approves the PR; Jake should know first that it replaces the running app.
