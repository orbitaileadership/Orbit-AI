# Orbit AI — workspace instructions

For Orbit engineering work, follow [docs/ENGINEERING_PROTOCOL.md](docs/ENGINEERING_PROTOCOL.md). Apply its intake, scope, validation, and reporting rules proportionally to the task.

## Start here

- Repository: https://github.com/orbitaileadership/Orbit-AI.
- Read `docs/PROJECT_INDEX.md` and `docs/CURRENT_STATE.md`, then only task-relevant code and documents. Do not preload the whole repository or historical transcript.
- Read `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/TASKS.md` when relevant to the task. Old checklists and feature notes are not evidence of current behavior.
- Historical technical details previously in this file are preserved in `docs/AGENT_FEATURE_REFERENCE.md`; load relevant sections as needed.
- Use `docs/PROJECT_WORKFLOW.md` for chat organization and handoffs. Save decisions and task outcomes in the repository, rather than relying on chat memory.

## Safeguards

- Secrets and provider API calls stay server-side. Never expose keys or log student message content. Use synthetic test accounts and data.
- Enforce verified-email eligibility (lib/auth/eligibility.ts: any email by default, school emails only with SCHOOL_EMAILS_ONLY=on; sign-up for a listed school needs that school's email, config/institutions.ts), early-access/waitlist rules, ownership checks and RLS on the server.
- Every billable model call requires atomic reserve → call → reconcile, including retries and tool rounds. Preserve budget limits and failure handling.
- No silent provider substitution or history dropping. Preserve disclosed context handling, truthful citations and explicit incomplete-response states.
- Keep payments disabled until Jake explicitly approves complete billing rules and activation.
- Model IDs, pricing, allowances, limits and flags belong in the existing `config/` files. Reuse existing components and infrastructure.
- Preserve Orbit design tokens and branding; use `app/globals.css` and `components/brand.tsx` rather than arbitrary colors.
- Follow user-approved scope. Orbit Mode is an explicitly approved preview; read `docs/ORBIT_MODE.md` before changing its routing or collaboration.
- Before course import/context changes, read `docs/COURSE_WORKSPACE.md`; preserve source evidence, student review and concurrent edits.

## Work and verification

- One outcome per chat and focused branch. Preserve unrelated changes; use separate worktrees for concurrent edits.
- Inspect code before changing it; plan multi-file changes. Honor explicit planning/approval boundaries.
- Scale checks to risk using the engineering protocol. For application changes use relevant lint, typecheck, unit/integration and build checks; for user flows verify phone and desktop behavior. Documentation-only changes need link/path and diff checks.
- Get a second-model review before merging auth, context transfer, cost accounting or payment changes.
- Implementation permission does not itself authorize shared database migrations, paid live-provider tests or messages to others. Merging to `main` (which deploys) is allowed only through the Agent loop below: safe changes auto-merge after the reviewer passes and required checks pass; `needs-human` changes wait for Noah or Jake. Use the authorization already given for the current task; do not repeatedly ask.
- Report actual checks, limitations and the next action. Never claim deployment, live quality or launch readiness from local tests alone.
- Before closing, save a short `docs/handoffs/` entry using `TEMPLATE.md`; update current state and approved decisions when they change.

## Agent loop (Codex)

Feature work runs on a `feature/<chat-name>` branch using the three agents in `.codex/agents/`:

1. **updater** implements the change.
2. **student_tester** tries it with synthetic data on phone (375×812) and desktop (1280×800), including mistakes, network failures and signed-out use.
3. **reviewer** checks the diff against [docs/code_review.md](docs/code_review.md) and writes `docs/reviews/<branch>.md` with PASS, CHANGES_REQUESTED or HUMAN REVIEW REQUIRED.
4. On CHANGES_REQUESTED, go back to step 1 with the reviewer's list. Repeat until PASS.
5. On PASS, updater runs `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Any failure goes back to step 1.
6. updater writes the `docs/handoffs/` entry and opens a PR from `feature/<chat-name>` with a detailed description (`docs/reviews/<branch>-pr.md`).
7. **Safe change:** updater turns on auto-merge (`gh pr merge --auto --squash`). GitHub merges once required checks pass, and Vercel deploys `main`.
8. **Risky change** (reviewer wrote HUMAN REVIEW REQUIRED, or the diff touches anything under "Needs a human" in [docs/code_review.md](docs/code_review.md)): updater adds the `needs-human` label, does **not** turn on auto-merge, and stops. GitHub posts the PR to `#orbit-releases` in Slack. Noah or Jake replies `approve` from their own Slack account in that post's thread; the `Slack approvals` workflow (every 5 minutes) squash-merges it once required checks pass. An approval covers only what was posted: if commits are pushed after the Slack post, the PR must be merged by a person on GitHub.

No agent approves its own PR, merges a `needs-human` PR, applies migrations to shared databases or makes paid live calls. A PR that adds a migration is always `needs-human`; the migration is applied to production before that PR merges.

**Every task ends at step 7 or 8.** Opening a PR is never the finish line. Even if a prompt says "open a PR" or "stop at the PR", the updater turns on auto-merge (safe) or adds `needs-human` (risky). The only exception is a prompt that explicitly says "do not merge": then the updater opens the PR without auto-merge and says so.

**Scope.** Commit only what the task needs: the change, tests for it, and the review, tester report, handoff and PR description files. Test harnesses, demo or mini apps, screenshot scripts, screenshots, logs and temporary configs are built in a temporary folder outside the repo and never committed. If the task seems to need something extra (a dependency, new tooling, a refactor or another feature), the updater asks the user before adding it.

## Commands

Use scripts actually present in `package.json`: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Check availability before claiming an end-to-end script exists. Live evaluations/provider checks cost money and require authorization.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
