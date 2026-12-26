# Orbit AI

Orbit AI is a study assistant for students. It is being rebuilt from scratch, one small feature at a time.
Today it has two pages. On the first, a student can choose a PDF or text file and see its text cut into small pieces,
and the team can save those pieces to a course. On the second, the team can ask a question, and an AI answers it from the
saved pieces of a course that match it best. Saving and asking work on a developer's own computer, or online with the
team password. Nobody can log in or chat yet.

## Run it

You need Node.js 22. In the main Orbit folder (not in `backbone`):

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Reading files needs no keys or settings. Saving to a course and asking it a question need these
four in a file called `.env.local` in the main Orbit folder. Never put that file in Git:

- `NEXT_PUBLIC_SUPABASE_URL`: the address of Orbit's database.
- `SUPABASE_SECRET_KEY`: lets Orbit's server use the database.
- `OPENAI_API_KEY`: lets Orbit's server use OpenAI.
- `LIVE_MODELS=on`: allows calls that cost money. Orbit doesn't limit how much they cost.

Saving and asking online need the same four settings in Vercel, plus one more:

- `SAVE_PASSWORD`: the team password. It can be any length. Orbit doesn't limit wrong guesses, so a short one is easier
  to guess. If it is missing, Orbit refuses every online save and question.

Add it in Vercel for Production only, so preview sites refuse to save or answer. A changed setting works only after the
site is deployed again. You don't need the password with `npm run dev` on your own computer.

Check it before sharing a change:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Tests are kept out of this repo so its folders stay easy to follow. That means `npm test` passes without running any.
Each feature's tests are written and run in a temporary folder, and their results go in the pull request description.
`AGENTS.md`, under "Commands", shows how to run them.

## What every file is for

**The pages: `app/`** (Next.js only looks for pages here)

- `app/page.tsx`: the home page, with the button to choose a file and a link to ask a course.
- `app/save-box.tsx`: the team password box (online only), the course box and the button that saves a file's pieces.
- `app/search/page.tsx`: the search page; ask a question and see the answer, with the 5 saved pieces it was written from.
- `app/layout.tsx`: wraps every page; sets the browser tab title and the font.
- `app/globals.css`: Orbit's colours, light and dark mode, and text settings.
- `app/api/save/route.ts`: runs on the server; checks who is saving and what the page sent, then saves it to the course.
- `app/api/search/route.ts`: runs on the server; checks who is asking, finds the closest pieces, then sends back the
  answer as it is written.

**Code the app uses: `lib/`**

- `lib/read-file.ts`: gets the text out of a PDF or text file, in the student's browser.
- `lib/chunk.ts`: cuts that text into small overlapping pieces.
- `lib/embed.ts`: runs on the server; pays OpenAI to turn pieces and questions into numbers.
- `lib/answer.ts`: runs on the server; pays OpenAI to write an answer from the pieces.
- `lib/read-answer.ts`: reads the AI's answer line by line as it arrives, on the server and in the browser.
- `lib/password.ts`: runs on the server; checks if a save or question is allowed, including the team password.
- `lib/supabase.ts`: runs on the server; connects to the database.

**Settings: `config/`**

- `config/ai.ts`: the AI model, how many numbers it gives for each piece, the most pieces per file, how many
  pieces a search finds, the longest question, and which AI writes answers.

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
- `code-checks.yml`: runs the checks above on every pull request (shown as "Offline verification").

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
- `next.config.ts`: settings for Next.js, which runs the site. It stops Next.js adding its own upgrade instructions to `AGENTS.md`.
- `vercel.json`: settings for Vercel, which hosts the site. It lets an answer stop when the person leaves.
- `postcss.config.mjs`: turns on Tailwind, which we use for styling.
- `tsconfig.json`: settings for TypeScript, which catches code mistakes.
- `eslint.config.mjs`: settings for `npm run lint`.
- `.gitignore`: tells Git what to leave out, such as secret keys, installed packages and build output.

`npm ci` and `npm run dev` also make `node_modules/`, `.next/` and `next-env.d.ts` on your computer. They aren't in Git.

## Before you edit a Slack script

These scripts can merge code into Orbit, so never edit one without its tests. The tests are kept out of this repo,
but Git still has them. Run them on a copy of the scripts in a temporary folder, from the main Orbit folder:

```bash
T=$(mktemp -d)
git archive bc6b5e1 "scripts/*.test.mjs" | tar x -C "$T"
cp backbone/slack/*.mjs "$T/scripts/"
npx vitest run --dir "$T"
```

All 90 tests should pass, before your edit and after it. Run all four lines again after your edit, so they test the new
version. Put the results in the pull request description; don't add the tests to the repo.

## The old app

The previous Orbit is kept in Git under the tag `old-orbit`. To see one of its files:
`git show old-orbit:README.md`.
