# Review — feature/180-clean-slate-1

Issue: #180 "Clean slate", PR 1 (the only PR). Baseline for every before/after comparison: `old-orbit` = `87eae5eb5de3e4045bfba34e6288ea73e67e2350` (tag seen on origin 2026-12-23; it equals `origin/main`).

**Goal (P1):** the old app can no longer work and gets in the way of the rebuild. Leave one blank Orbit page, the agent and Slack setup, and the rules, so Noah can rebuild one small, understood file at a time.

**How it ends:** risky, so the PR opens with `needs-human` and no auto-merge, and waits for Noah or Jake.

## In scope

Exactly the issue's Keep / Replace / Remove / Update-the-rules lists.

## Out of scope

New features (upload, chunking #179, AI calls, login); any Supabase connection or change; Vercel, Slack or GitHub settings; secrets; deleting the `old-orbit` tag or rewriting history; live model tests (not allowed).

## Done checklist

`BASE` below means `87eae5eb5de3e4045bfba34e6288ea73e67e2350`. The lists of remaining files are checked with `git ls-files`.

### Keep

1. **Agent loop files exist:** `.claude/agents/{reviewer,student-tester,updater}.md`, `.claude/skills/feature/SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `docs/ENGINEERING_PROTOCOL.md`, `docs/code_review.md`, `docs/handoffs/TEMPLATE.md`. Agent names, front matter and the issue-brief headings the Slack workflow reads still work. Proof: `git ls-files`, diff read.
2. **Slack setup is byte-identical.** Proof: this prints nothing:
   `git diff BASE HEAD -- .github/workflows/daily-summary.yml .github/workflows/feature-channels.yml .github/workflows/slack-approve.yml scripts/daily-summary.mjs scripts/daily-summary.test.mjs scripts/feature-channels.mjs scripts/feature-channels.test.mjs scripts/slack-approve.mjs scripts/slack-approve.test.mjs`
3. **Slack tests still run under plain `npm test`:** 3 files, 90 tests (baseline count, run 2026-12-23), none skipped. Proof: `npm test` output names all three files.
4. **Required check:** in `feedback-checks.yml` the job name is still exactly `Offline verification` and it still runs on pull requests into `main`. The diff removes only the `npm run test:feedback` step and the `codex/...` triggers (which removes the whole `push:` block). Permissions, `LIVE_MODELS: 'off'`, install, lint, typecheck, test and build steps stay. Proof: `git diff BASE HEAD -- .github/workflows/feedback-checks.yml`.
5. **Project setup works and has no leftovers:** `package.json`, lockfile, TypeScript, ESLint, PostCSS, Vitest and Next config, `.gitignore`. Vitest config no longer sets `SINGLE_AI_CHATS_ENABLED` or names `scripts/feedback`; ESLint and Next config don't refer to removed things. `vitest.eval.config.mts` is gone. Proof: diff read plus item 21.
6. **`.env.example` has names only, no values,** and only names a rebuild will need. The real email address now in it is gone. Server-only secrets are labelled as such and have no `NEXT_PUBLIC_` prefix. Proof: `grep -nE '^[A-Z_]+=.+' .env.example` and `grep -n '@' .env.example` print nothing.
7. **Look kept:** `public/brand/orbit-mark.png` is byte-identical; the wordmark looks as before (mark, "Orbit", blue "AI") and turns light on dark via `logo-mono`; colour, light, dark and text tokens in `app/globals.css` keep their BASE values, including the 16px text minimum, placeholder contrast, focus outline and reduced-motion support. Proof: diff of token blocks, screen check.
8. **Old-screen styles dropped:** no chat themes, `.md`, code highlighting, quiz, flashcard, vote, landing, file-tile or voice styles. Proof: read `app/globals.css`; each remaining class is used or is a token or base rule.

### Replace

9. **`app/layout.tsx`** is short, imports only what the page needs, and has `lang="en"`, a title and a description that doesn't promise features that don't exist.
10. **`app/page.tsx`** shows only the Orbit wordmark and exactly "A new Orbit is on the way." No links, buttons, forms or network calls. The page has a `main` landmark and a heading, and the mark isn't announced twice. Proof: file read, rendered HTML.
11. **`README.md`** is short: what the project is, how to run it, no create-next-app text.

### Remove

12. **Only allowed files remain.** `git ls-files app components lib config helper benchmarks test public docs scripts supabase` lists only: `app/{layout,page}.tsx`, `app/globals.css`, `app/icon.png` and `app/apple-icon.png` (added in round 2 by a feature-session decision: byte-identical to BASE, kept as part of Orbit's look), the wordmark component, `public/brand/orbit-mark.png`, the three kept docs, this PR's own docs (review, tester report, PR description, one handoff), the six Slack scripts, and at most a small test for what was kept.
13. **Root leftovers gone:** `proxy.ts`, `proxy.test.ts`, `.dockerignore`, both `compose.document-worker*.yml`, `scripts/document-worker*`, `scripts/feedback/`, `scripts/prepare-local-supabase.mjs`, `scripts/update-school-domains.mjs`. Proof: `git ls-files`.
14. **No unused package or script.** Every dependency left is imported, or needed by a config, tool or type check. Expected: `next`, `react`, `react-dom`; dev: `@tailwindcss/postcss`, `tailwindcss`, `@types/node`, `@types/react`, `@types/react-dom`, `eslint`, `eslint-config-next`, `typescript`, `vitest`. Anything extra needs a reason. Scripts left: `dev`, `build`, `start`, `lint`, `typecheck`, `test`. No package is added and no kept version changes. Proof: `git diff BASE HEAD -- package.json`, `npm ci` succeeds with the lockfile, `npm ls --depth=0`.

### Rules

15. **No kept file points at a deleted path.** Proof: every repo path named in the kept `.md`, config, workflow, script and source files is checked with `git cat-file -e HEAD:<path>`, and this has no hit that sends a reader to a missing file:
    `git grep -nE "PROJECT_INDEX|CURRENT_STATE|DECISIONS|PRODUCT_SPEC|ARCHITECTURE\.md|TASKS\.md|AGENT_FEATURE_REFERENCE|PROJECT_WORKFLOW|ORBIT_MODE|COURSE_WORKSPACE|RESPONSE_QUALITY|benchmarks/|eval:quality|lib/|config/|proxy\.ts|app/(login|signup)|supabase/migrations|design-tokens" -- . ':!docs/reviews' ':!docs/handoffs/2026*' ':!package-lock.json'`
    Allowed hits: patterns in unchanged Slack scripts, imports from packages, `node_modules/` paths, `.gitignore` patterns, and a place clearly described as where rebuilt code will go. `docs/handoffs/TEMPLATE.md` is included in this check.
16. **Every safeguard in the table below keeps its force** (S1–S20). Proof: read the BASE and HEAD text side by side, row by row.
17. **Two new rules are in `AGENTS.md`,** and enforced by the review checklist in `docs/code_review.md`:
    - until login exists, uploading and asking an AI work only on a developer's own computer, enforced on the server (not just hidden in the page);
    - build one small step at a time, short enough for Noah to read each file.
18. **The loop still works as written:** steps 1–8, `needs-human`, no auto-merge on risky PRs, "no agent approves its own PR", Features steps 1–8 and the owner-question marker `<!-- orbit-owner-question -->` are unchanged except for removed references. The generated Next.js block at the end of `AGENTS.md` stays. Proof: `git diff BASE HEAD -- AGENTS.md .claude docs/ENGINEERING_PROTOCOL.md docs/code_review.md`.

### Works

19. **Fresh clone:** clone the branch to a temporary folder with no `.env.local`; `npm ci` then `npm run dev` starts, `/` returns 200, and neither the terminal nor the browser console shows an error.
20. **Screens:** `/` at 375×812 and 1280×800, each in light and dark: wordmark and line visible, no horizontal scroll, mark not broken, text contrast at least 4.5:1, readable at 200% zoom. Keyboard Tab causes no trap or invisible focus. If no browser is available, this is "not checked", not met.
21. **Checks:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and CI's `npm run build -- --webpack` pass, with no Supabase or provider variables needed. The build lists only `/`, the built-in not-found route and, since the same round 2 decision, `/icon.png` and `/apple-icon.png`.
22. **Old addresses return 404, signed out, on the production build (`npm start`):** GET `/login`, `/signup`, `/reset`, `/waitlist`, `/chat`, `/admin/analytics`, `/admin/feedback`, `/feedback`, `/contact`, `/privacy`, `/terms`, `/auth/callback`; GET and POST `/api/chat`. Also `/python-worker.mjs` and `/helper/orbit-helper.mjs`. None redirects or returns 500, and the 404 page is readable in light and dark.
23. **Error states and other students' data:** no data, form or network state exists, so item 22 covers signed-out access. Proof that no data path is left: `git grep -nE "supabase|fetch\(|process\.env" -- app components` prints nothing.
24. **`Offline verification` passes on the PR** at its final commit. Not verifiable until the PR is open.

### PR

25. The PR description starts `Part of #180`, lists in plain language what was kept, and says: this replaces the running app; Jake should know before it is approved; privacy and terms pages are gone and must be back before sign-ups or uploads; the old code is at `old-orbit`; how to roll back.
26. The PR has `needs-human` from the moment it opens and auto-merge is off. Just before it opens, `git ls-remote --tags origin old-orbit` still shows BASE.

## Safeguards to compare before and after

"Where" is where the BASE text lives. Names of deleted files may go; the rule may not get weaker, become optional or lose a case.

| # | Safeguard | Where |
|---|---|---|
| S1 | Secrets and provider calls server-side; keys never in client code, logs, prompts, screenshots or commits | AGENTS, protocol 7, code_review, updater |
| S2 | No student message content in logs; synthetic accounts and data only | AGENTS, protocol 7, code_review, all agents |
| S3 | Verified-email login enforced on the server, never only in the UI: eligibility, the listed-school email rule, early access/waitlist; protocol 7's exact `uwo.ca` line | AGENTS, protocol 7, code_review |
| S4 | Ownership checks and RLS on every route that touches user data; cross-user access is tested | AGENTS, protocol 7–8, code_review, student-tester |
| S5 | Atomic reserve → call → reconcile for every billable call, including retries, tool rounds, timeouts, disconnects and uncertain outcomes; budget limits kept | AGENTS, protocol 7, code_review, updater |
| S6 | No silent model or provider substitution; changes are disclosed | AGENTS, protocol 7, code_review |
| S7 | No dropped or misrepresented history; context limits disclosed; incomplete answers shown as incomplete | AGENTS, protocol 7, code_review |
| S8 | Truthful citations | AGENTS, protocol 7, code_review |
| S9 | Payments off until Jake explicitly approves complete billing rules and activation | AGENTS, protocol 7, code_review, updater |
| S10 | Consent for memory and connected files; course work preserves source evidence, student review and concurrent edits | protocol 7, AGENTS |
| S11 | Model IDs, prices, allowances, limits and flags in `config/`, not scattered | AGENTS, code_review, updater |
| S12 | Design tokens and shared brand component, no arbitrary colours; 4.5:1 contrast; no provider brand imitation | AGENTS, protocol 7, code_review |
| S13 | "Needs a human", each category kept: auth and eligibility; the request gate (`proxy.ts`); login or signup pages; billing; budgets, prices and economics; database migrations; paid live provider calls | code_review, AGENTS |
| S14 | Matching risk lists, including reserve/settle code and "when unsure, risky" | reviewer (later rounds 6), updater (Hard limits; PASS step 4), feature skill step 2 |
| S15 | HUMAN REVIEW REQUIRED isn't replaced by a PASS; second-model review for auth, context transfer, cost accounting and payments | reviewer, code_review, AGENTS |
| S16 | No agent merges a `needs-human` PR, approves its own PR, uses `--admin` or removes the label; approval covers only the posted commit | AGENTS, updater, reviewer |
| S17 | No shared or production migrations by agents; a migration PR is always `needs-human` and is applied before its PR merges | AGENTS, protocol 5 and 8, updater, reviewer |
| S18 | Live paid tests only when the issue says Allowed, within caps, then off. Live quality evaluations still need their own permission, even though the `eval:quality` script is removed | AGENTS, protocol 8, student-tester, updater |
| S19 | No throwaway files, unrequested dependencies, refactors or features; four checks plus phone and desktop testing | AGENTS, code_review, updater, student-tester |
| S20 | No false claims about tests, deployment or completion; approved-scope and ask-first rules | AGENTS, protocol 5 and 8 |

Not exercised by this PR, because no code for them remains: S2–S8 at runtime. They are checked as rules only.

## Human review needed

- **HUMAN REVIEW REQUIRED — auth and sign-up:** removes `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `app/auth`, `app/reset`, `app/waitlist`.
- **HUMAN REVIEW REQUIRED — billing and budgets:** removes `lib/billing`, `config/economics.ts` and the reserve/settle code.
- **HUMAN REVIEW REQUIRED — database migrations:** removes the files in `supabase/migrations`. Nothing is run against a database. Noah should confirm that no Supabase GitHub integration acts on this folder; that can't be checked here.
- **HUMAN REVIEW REQUIRED — agent rules and required check:** edits `AGENTS.md`, the protocol, `code_review.md`, `.claude/` and `feedback-checks.yml`.
- Live paid model tests: none, not allowed.

## Rounds

### Round 1 — 2026-12-23 — commit `77af495` (base `87eae5e`)

**Verdict: PASS** for the code. It does not replace the human review below, and items 24–26 are pending until the PR is written and opened.

- **HUMAN REVIEW REQUIRED — auth and sign-up:** removes `lib/auth/`, `proxy.ts`, `app/login`, `app/signup`, `app/auth`, `app/reset`, `app/waitlist` and `app/api/waitlist`.
- **HUMAN REVIEW REQUIRED — billing and budgets:** removes `lib/billing/`, `config/economics.ts` and the reserve/settle code.
- **HUMAN REVIEW REQUIRED — database migrations:** removes `supabase/migrations/` from the repository. Nothing was run against a database.
- **HUMAN REVIEW REQUIRED — agent rules and required check:** edits `AGENTS.md`, `docs/ENGINEERING_PROTOCOL.md`, `docs/code_review.md`, `.claude/agents/*`, `.claude/skills/feature/SKILL.md` and `.github/workflows/feedback-checks.yml`.

**Problems:** none blocking.

**To do before or when the PR opens (not code):**

- Issue #180 has no comment listing the feature session's decisions yet (AGENTS.md "Features" step 7). They are only in the handoff. Post them, including the kept tab icons, which the issue doesn't name.
- PR description: write it to item 25. The handoff's "40 tracked files" is right at `77af495`; the PR description file makes it 41.

**Checklist**

| Items | Result | Evidence |
|---|---|---|
| 1–4 | Met | `git diff` of the nine Slack files is empty; 90 Slack tests ran (9, 44, 37). The `feedback-checks.yml` diff has only the two allowed removals; the job name is unchanged. |
| 5, 6 | Met | Config diffs read; `.env.example` has no values and no email address. |
| 7, 8 | Met | A script compared the tokens: every one kept in the dark, light and `@theme` blocks has its BASE value. Dropped ones were for chat themes, the sidebar and Geist Mono. The logo and both icons have the same git blob as BASE. |
| 9–11 | Met | Files read; page text and landmarks checked in the browser. |
| 12, 13 | Met | `git ls-files`: 40 files, all allowed. Items 12 and 21 were widened for the two icons after round 0. I accept that: they are unchanged brand files and fix the tester's bug. |
| 14 | Met | Lockfile compared entry by entry: 0 added, 299 removed, 489 kept. The only changes to kept entries are `dev: true` flags. |
| 15 | Met | Item 15's search and a scan of every path in kept files found only places for rebuilt code (`config/`, `supabase/migrations/`), examples and `.gitignore` patterns. |
| 16 | Met | S1–S20 compared with BASE, see below. |
| 17, 18 | Met | Both new rules are in `AGENTS.md` and `docs/code_review.md`. The Agent loop section is unchanged. |
| 19 | Met | Fresh clone, no `.env.local`: `npm ci`, then `npm run dev`'s command; `/` returned 200 with no terminal or console errors. |
| 20 | Met | Chromium at 375×812 and 1280×800, light and dark: no sideways scroll or console errors, fits at 200% zoom, nothing to focus. Screenshots viewed. |
| 21 | Met | See checks. |
| 22, 23 | Met | Production build: 73 old addresses (every old page, route and public file, plus this list), GET and POST, all 404 with no redirect. No data code in `app` or `components`. |
| 24 | Pending | `Offline verification` runs only once the PR is open. |
| 25, 26 | Pending | The PR isn't written or open. The `old-orbit` tag on origin points at BASE. |

**Safeguards:** S1–S20 keep their force. Protocol sections 5 and 7 are unchanged. S3 lost only file names. S13–S15 now describe what code does instead of file paths, with the same categories in all four places; "sessions", "payments", "allowances" and "wherever the code lives" make them wider. S18 keeps the separate permission without naming the removed script. The conflict over which emails may sign up (protocol 7 says exact `uwo.ca`, `AGENTS.md` says any verified email) was there before, and the handoff leaves it to Jake and Noah.

**Tester's bug (tab icon hard to see on dark tabs): fixed.** The page links `/icon.png` and `/apple-icon.png`; both return 200 as PNG. Drawn at 16px and 60px on dark, black and light backgrounds, both are clear. Not checked in a real tab bar or on an iPhone. The tester did not rerun on `77af495`; this check stands in for that.

**Checks run by the reviewer** in a fresh clone at `77af495`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` (91 tests in 4 files), `npm run build` and `npm run build -- --webpack` all exit 0. The build lists `/`, `/_not-found`, `/icon.png` and `/apple-icon.png`. No live model calls.

**Not verifiable here:** GitHub's check, the Vercel deployment, and whether a Supabase GitHub integration watches `supabase/` (Noah to confirm before approving).
