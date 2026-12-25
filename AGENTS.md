# Orbit AI — workspace instructions

For Orbit engineering work, follow [backbone/rules/ENGINEERING_PROTOCOL.md](backbone/rules/ENGINEERING_PROTOCOL.md). Apply its intake, scope, validation, and reporting rules proportionally to the task.

## Start here

- Repository: https://github.com/orbitaileadership/Orbit-AI.
- Orbit is being rebuilt from scratch, starting from one page (#180). Most safeguards below describe features that don't exist yet: they apply to each feature as it is rebuilt.
- Read only task-relevant code, documents and merged PR descriptions (each one holds its handoff). Do not preload the whole repository or historical transcript.
- The old app is kept under the git tag `old-orbit`. It, old checklists and feature notes are not evidence of current behavior.
- Save decisions and task outcomes in the PR description, rather than relying on chat memory.
- Company context (customers, pricing, launch, evidence, risks) lives in the private Google Doc "Orbit AI — Centralized Intelligence", in the Drive folder "Company Systems & Organization". Read it before work that depends on that context, if your session can open Drive. If it can't, say so instead of guessing.
- When a merged change alters company context (product state, a decision and its reason, a cost result, a new risk), update that doc and its Decision and Learning Log. If your session can't edit it, give the user the exact text to add in chat. Skip this for routine changes.
- This repository is public. Never copy the doc's contents, or any non-public company fact, into code, issues or PRs.

## Safeguards

- Secrets and provider API calls stay server-side. Never expose keys or log student message content. Use synthetic test accounts and data.
- Enforce verified-email eligibility (any email by default, school emails only with SCHOOL_EMAILS_ONLY=on; sign-up for a listed school needs that school's email), early-access/waitlist rules, ownership checks and RLS on the server.
- Until login exists, uploading and asking an AI must work only on a developer's own computer or with the team password. The server checks this and refuses those requests everywhere else, including on Vercel previews and production; hiding them in the page is not enough.
- Every billable model call requires atomic reserve → call → reconcile, including retries and tool rounds. Preserve budget limits and failure handling.
- No silent provider substitution or history dropping. Preserve disclosed context handling, truthful citations and explicit incomplete-response states.
- Keep payments disabled until Jake explicitly approves complete billing rules and activation.
- Model IDs, pricing, allowances, limits and flags belong in `config/` files, not scattered through the code. Reuse existing components and infrastructure.
- Preserve Orbit design tokens and branding; use `app/globals.css` rather than arbitrary colors.
- Follow user-approved scope, including for model routing and collaboration between models.
- Course import and context must preserve source evidence, student review and concurrent edits.

## Work and verification

- Build one small step at a time, short enough for Noah to read each file.
- One outcome per chat and focused branch. Preserve unrelated changes; use separate worktrees for concurrent edits.
- Inspect code before changing it; plan multi-file changes. Honor explicit planning/approval boundaries.
- Scale checks to risk using the engineering protocol. For application changes use relevant lint, typecheck, unit/integration and build checks; for user flows verify phone and desktop behavior. Documentation-only changes need link/path and diff checks.
- Get a second-model review before merging auth, context transfer, cost accounting or payment changes.
- Implementation permission does not itself authorize shared database migrations, paid live-provider tests or messages to others. Merging to `main` (which deploys) is allowed only through the Agent loop below: safe changes auto-merge after the reviewer passes and required checks pass; `needs-human` changes wait for Noah or Jake. Use the authorization already given for the current task; do not repeatedly ask.
- Report actual checks, limitations and the next action. Never claim deployment, live quality or launch readiness from local tests alone.
- Before closing, put a short handoff in the PR description, including shared-state and decision changes.

## Agent loop

Feature work runs in a Claude Code session on a `feature/...` branch using the three subagents in `.claude/agents/`. The session runs this loop itself and calls each subagent with the Agent tool; subagents can't call each other, so the session passes each one's output to the next. Round 0: **reviewer** writes the done checklist before any code.

The checklist and verdict (`review.md`), the tester's report (`tester.md`) and the PR description (`pr.md`) are never committed. While working they live in one temporary folder outside the repo, and the feature session gives every subagent its exact path. They end up in the PR description. If the folder is lost, the reviewer rebuilds the checklist before work continues.

1. **updater** implements the change.
2. **student-tester** tries it with synthetic data on phone (375×812) and desktop (1280×800), including mistakes, network failures and signed-out use.
3. **reviewer** checks the diff against [backbone/rules/code_review.md](backbone/rules/code_review.md) and writes `review.md` with PASS, CHANGES_REQUESTED or HUMAN REVIEW REQUIRED.
4. On CHANGES_REQUESTED, go back to step 1 with the reviewer's list. Repeat until PASS.
5. On PASS, updater runs `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Any failure goes back to step 1.
6. updater opens a PR from the `feature/...` branch with a detailed description (`pr.md`) that includes the handoff, the checklist and verdict, and the tester's report.
7. **Safe change:** updater turns on auto-merge (`gh pr merge --auto --squash`). GitHub merges once required checks pass, and Vercel deploys `main`.
8. **Risky change** (reviewer wrote HUMAN REVIEW REQUIRED, or the diff touches anything under "Needs a human" in [backbone/rules/code_review.md](backbone/rules/code_review.md)): updater adds the `needs-human` label, does **not** turn on auto-merge, and stops. GitHub posts the PR to `#orbit-releases` in Slack. Noah or Jake replies `approve` from their own Slack account in that post's thread; the `Slack approvals` workflow (started every 5 minutes by an external cron-job.org timer) squash-merges it once required checks pass. An approval covers only what was posted: if commits are pushed after the Slack post, the PR must be merged by a person on GitHub.

No agent approves its own PR, merges a `needs-human` PR, applies migrations to shared databases or makes paid live calls (except live model tests a feature issue allows; see "Features"). A PR that adds a migration is always `needs-human`; the migration is applied to production before that PR merges.

**Every task ends at step 7 or 8.** Opening a PR is never the finish line. Even if a prompt says "open a PR" or "stop at the PR", the updater turns on auto-merge (safe) or adds `needs-human` (risky). The only exception is a prompt that explicitly says "do not merge": then the updater opens the PR without auto-merge and says so.

**Watch every PR you open, without asking.** Noah has said yes to this for all of them, so don't ask "Should I watch the PR?". Once the PR is open, call `subscribe_pr_activity` if the session has it. Fix failing checks and requested changes that are within the issue's scope. When the PR merges, tick its box and do "Features" step 5 if it was the last one. Watching never lets an agent approve or merge a `needs-human` PR.

**Scope.** Commit only the change the task needs. The review, tester report, test results and handoff go in the PR description, not in files. Tests are still written and run for new behaviour, but tests, their helpers, fixtures and configs, test harnesses, demo or mini apps, screenshot scripts, screenshots, logs and temporary configs are built in a temporary folder outside the repo and never committed. If the task seems to need something extra (a dependency, new tooling, a refactor or another feature), the updater reports it and the session decides as in "Features" step 7.

## Features (several at once)

Larger work runs as a **feature**: one GitHub issue with the `feature` label that lists small PRs. The issue is the source of truth for scope. Several features can run at the same time, each in its own Claude Code session with its own worktree.

Each feature gets its own Slack channel, named from the brief's "Slack channel" field. The `Feature channels` workflow creates it when the issue opens, invites Noah and Jake, announces it in `#orbit-codex`, posts a line when each `Part of #<issue>` PR opens, merges or closes, and archives the channel when the issue closes. For a risky PR it posts an approval request, pinned to the PR's current commit (and a new one after every push), in the feature channel and in `#orbit-releases`; a risky PR outside a feature gets it in `#orbit-releases` only. It decides from the PR's current labels, not the event's. Noah or Jake replies `approve` in that thread and the `Slack approvals` workflow merges exactly that commit once checks pass. Agents never post to Slack themselves.

1. **Start.** In the dispatcher chat (a Claude Code desktop session on this repository), Noah or Jake types `/feature <idea>`. The `feature` skill (`.claude/skills/feature/SKILL.md`) writes the brief, creates the issue and starts the feature session in its own worktree. It asks first only when a PR is risky or the idea overlaps an open feature. That session shows under the dispatcher, which hears when it finishes a turn.
2. **Set up the worktree.** A new worktree has no `node_modules` or `.env.local`. Run `npm ci`, and copy `.env.local` from the main checkout (the first path in `git worktree list`) if it has one. Never commit it.
3. **Build PR by PR.** The feature session runs the Agent loop above once for each PR in the issue's list, in order. Each PR:
   - starts from up-to-date main on its own branch, `feature/<issue>-<slack channel>-<part>` (for example `feature/120-course-drive-1`);
   - says `Part of #<issue>` in its description;
   - ends at step 7 or 8 like any other PR, and then gets its box ticked in the issue.
4. **Waiting.** If the next PR needs an earlier one that hasn't merged yet:
   - a safe PR: wait for it (`gh pr checks <pr> --watch`, then confirm it merged);
   - a PR waiting for approval or with a failing check: build a later PR that doesn't depend on it;
   - nothing left that can be built: comment on the issue with what is waiting, then stop and tell the user to say `continue` once it's approved.
5. **Finish.** When every PR in the list is merged, comment on the issue with a short summary and close it (`gh issue close <issue>`). Then clean up the worktree: `git switch --detach origin/main`, and delete each local branch from `git branch --list "feature/<issue>-*"` with `git branch -D`. GitHub deletes the remote branches when each PR merges. Finally tell the user the feature is done and this session can be archived.
6. **Shared docs.** There are no shared status or decision files, because parallel features would keep conflicting there. Each PR carries its own handoff in its description. If shared state or a decision should change, say so under "Next action" there.
7. **Decide, don't ask.** The feature session makes design and implementation choices itself, including small scope changes the feature needs (another file, a token default). Pick the option that is smaller and reversible and keeps Orbit's rules: design tokens, at least 4.5:1 text contrast in every theme, existing components, no new dependencies. Write each such decision as a comment on the issue and in the PR description, so Noah or Jake can overrule it later.
   - Ask the user only when the choice adds a dependency or outside service, costs money (including live model tests), touches something under "Needs a human" that the issue doesn't already list, or changes what the feature is for. Then ask once, with all open questions in ONE comment on the feature issue whose first line is `<!-- orbit-owner-question -->`; the `Feature channels` workflow posts it to the feature's Slack channel and mentions Noah and Jake. Keep building whatever doesn't depend on the answer.
   - Change the issue's PR list or scope sections only after the user agrees; decisions made under this step go in comments.
8. **Live model tests.** Local testing uses demo replies (`LIVE_MODELS` off), so it costs nothing. Only when the issue's "Live model tests" section says `Allowed` (written because Noah or Jake asked for it) may the student-tester turn `LIVE_MODELS=on` in its local `.env.local`, with a synthetic account, for the checks listed there and within its message and dollar caps. It stops at whichever cap comes first, turns `LIVE_MODELS` off again, and lists every live message and its cost in its report. Live quality evaluations still need their own explicit permission. This never changes Vercel, CI or production settings.

## Commands

Use scripts actually present in `package.json`: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Check availability before claiming an end-to-end script exists. Live evaluations/provider checks cost money and require authorization.

**Running tests.** The repo holds no tests, so `npm test` passes without running any: it proves nothing about a change. Put tests in `<temp>/tests/`, where `<temp>` is the temporary folder outside the repo, with this `<temp>/tests/vitest.config.mjs`:

```js
export default { resolve: { alias: { "@": process.cwd() } }, test: { dir: import.meta.dirname } };
```

Then run them from the main Orbit folder: `npx vitest run --config <temp>/tests/vitest.config.mjs`. Tests can import Orbit's code with `@/`, for example `@/lib/read-file`. Put the results in the PR description.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
