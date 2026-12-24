# Orbit AI

Orbit AI is a study assistant for students. It is being rebuilt from scratch, one small feature at a time.
Today it is a single page: nobody can log in, chat or upload yet.

## Run it

You need Node.js 22. In the main Orbit folder (not in `backbone`):

```bash
npm ci
npm run dev
```

Open http://localhost:3000. No keys or settings are needed yet.

Check it before sharing a change:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

There are no tests right now, so `npm test` passes without running any. New features add their own.

## What every file is for

**The page: `app/`** (Next.js only looks for pages here)

- `app/page.tsx`: the one page students see.
- `app/layout.tsx`: wraps every page; sets the browser tab title and the font.
- `app/globals.css`: Orbit's colours, light and dark mode, and text settings.

**Behind the scenes: `backbone/`**

- `backbone/README.md`: this file.
- `backbone/rules/ENGINEERING_PROTOCOL.md`: how we decide what to build and when it is done.
- `backbone/rules/code_review.md`: the checklist every change must pass.
- `backbone/slack/daily-summary.mjs`: posts each morning's list of merged changes to Slack.
- `backbone/slack/feature-channels.mjs`: makes a Slack channel for each feature and posts approval requests.
- `backbone/slack/slack-approve.mjs`: merges a risky change after Noah or Jake replies `approve` in Slack.

**Automatic jobs: `.github/workflows/`** (GitHub only looks here, and outside timers use these file names)

- `daily-summary.yml`: runs the daily summary script.
- `feature-channels.yml`: runs the feature channels script.
- `slack-approve.yml`: runs the approval script.
- `feedback-checks.yml`: runs the checks above on every pull request (shown as "Offline verification").

**Claude Code's instructions** (Claude Code only looks for them here)

- `AGENTS.md`: the rules for AI helpers and how features get built.
- `CLAUDE.md`: tells Claude Code to load `AGENTS.md` and the engineering protocol.
- `.claude/agents/updater.md`: the helper that writes the code.
- `.claude/agents/student-tester.md`: the helper that tries it like a student.
- `.claude/agents/reviewer.md`: the helper that checks it against the rules.
- `.claude/skills/feature/SKILL.md`: what happens when you type `/feature`.

**Setup files** (each tool only looks for its file in the main folder)

- `package.json`: npm's list of the packages and commands Orbit uses.
- `package-lock.json`: the exact version of every package. npm writes it; never edit it by hand.
- `next.config.ts`: settings for Next.js, which runs the site. Empty for now.
- `postcss.config.mjs`: turns on Tailwind, which we use for styling.
- `tsconfig.json`: settings for TypeScript, which catches code mistakes.
- `eslint.config.mjs`: settings for `npm run lint`.
- `.gitignore`: tells Git what to leave out, such as secret keys, installed packages and build output.

`npm ci` and `npm run dev` also make `node_modules/`, `.next/` and `next-env.d.ts` on your computer. They aren't in Git.

## Before you edit a Slack script

These scripts can merge code into Orbit, so never edit one without its tests. They were removed to keep this folder
small. Bring them back from Git and run them, from the main Orbit folder:

```bash
git restore --source=bc6b5e1 -- "scripts/*.test.mjs"
mv scripts/*.test.mjs backbone/slack/
npm test
```

All 90 tests should pass, before your edit and after it. Then delete the empty `scripts` folder, and include the tests
in your change.

## The old app

The previous Orbit is kept in Git under the tag `old-orbit`. To see one of its files:
`git show old-orbit:README.md`.
