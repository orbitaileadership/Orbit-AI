Part of #180

This clears out the old Orbit app and leaves one simple page, so Orbit can be rebuilt one small, understood file at a time.

## Before you approve

- **This replaces the running app.** Merging deploys it to the live site. Jake should know before it is approved.
- **Noah: check that no Supabase GitHub integration watches the `supabase/` folder.** This PR deletes that folder from the repository, and we couldn't check the integration from here.
- **Nothing in the database changes.** Its tables, accounts and stored files stay as they are.
- **The privacy and terms pages are gone.** They must be back before Orbit takes sign-ups or uploads.
- **The old code is safe** under the git tag `old-orbit`.

## What students will see

One page with the Orbit logo and the line "A new Orbit is on the way.", on phone and desktop, in light or dark to match their device. Nobody can log in, chat or upload until those are rebuilt. Old addresses such as `/login` show "not found".

## What was kept

- **Orbit's look:** the logo, tab and home screen icons, wordmark, and the colour, light/dark and text settings.
- **How we build:** the updater, student-tester and reviewer agents, the `/feature` command, and the rules they follow.
- **Slack:** the daily summary, feature channels and approvals, unchanged, with their tests.
- **The required check,** `Offline verification`.
- **Project setup:** the settings needed to run, test and build the app. `.env.example` now lists only the names a rebuild will need, with no values.

## What was removed

- Every old screen and feature, including login, sign-up, chat, courses, plugins, voice, admin, billing and choosing the AI model.
- The database migration files, old docs, old tests, benchmarks and helper programs.
- 21 packages and 7 commands that nothing uses any more. No package was added or upgraded.

## What changed in the rules

- **No safeguard was loosened.** Links to deleted files are gone. The "Needs a human" list now describes what code does, wherever it lives, instead of naming old files.
- **New rule:** until login exists, uploading and asking an AI work only on a developer's own computer, and the server must enforce it.
- **New rule:** build one small step at a time, short enough for Noah to read each file.
- **The required check's workflow** (`feedback-checks.yml`) lost one step, which tested deleted scripts, and its unused `codex/...` branch triggers.

## Decision for Jake and Noah (not blocking)

Two rules already disagreed before this PR, and it leaves both as they were. `docs/ENGINEERING_PROTOCOL.md` says only exact `uwo.ca` emails can join; `AGENTS.md` says any verified email by default. Please settle this before login is rebuilt.

## How it was tested

All on a local machine, with made-up data and no paid AI calls:

- Lint, typecheck, all 91 tests (90 for the Slack scripts, 1 for the page) and both builds pass.
- A fresh copy installs and runs with no `.env.local`.
- The page was checked in Chromium at phone (375×812) and desktop (1280×800) size, in light and dark: nothing scrolls sideways, there are no errors, and the text is easy to read.
- Old pages, API routes and public files all return "not found".
- The student tester found one minor bug: the new tab icon was nearly invisible on dark tabs. The original icons are back, and the reviewer confirmed the fix.

## Review

**PASS** from the reviewer on `77af495`; only documents changed after that. Details: `docs/reviews/feature-180-clean-slate-1.md`.

**HUMAN REVIEW REQUIRED**, so this waits for Noah or Jake:

- **Login and sign-up:** the code is removed.
- **Billing and budgets:** the code is removed.
- **Database migrations:** the files are removed. Nothing was run.
- **Agent rules and the required check:** edited as described above.

## Not verified yet

- GitHub's `Offline verification`, which runs on this PR and must pass before it can merge.
- The deployed site. After merging, open it on a phone and a computer.
- Safari, Firefox and real phones.

`npm audit` also lists 12 known security issues in the packages that stay (3 critical). Their versions are the same as before this PR; updating them needs its own task.

## Rollback

Revert the merge commit, or take single files from the `old-orbit` tag. That brings back the code, but the old app still wouldn't work: its database tables were removed on December 23, 2026.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNEznFCYWb1s9bTzS46
