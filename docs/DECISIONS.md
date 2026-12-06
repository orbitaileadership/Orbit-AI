# Orbit AI — approved decisions register

## December 6, 2026 — feature sessions decide instead of asking

Noah found the feature loop asked too many questions. `/feature` now creates the issue and starts the session without a confirmation, unless a PR is risky or the idea overlaps an open feature. Feature sessions make design and small scope choices themselves (smaller, reversible, within Orbit's rules), record them on the issue, and ask only about dependencies, outside services, cost, "Needs a human" areas or a change in what the feature is for, all in one message.

## December 6, 2026 — agent loop moves from Codex to Claude Code

Noah's Codex subscription ended and he chose a full move to Claude Code. The dispatcher is the `/feature` skill in a Claude Code desktop session; it creates the feature issue and starts each feature as its own Claude Code session in its own worktree. The updater, student-tester and reviewer are Claude Code subagents in `.claude/agents/`, run by the feature session. `.codex/` is removed; the loop, Slack channels, approvals and merge rules are unchanged.

## December 2, 2026 — live model tests are opt-in per feature

Noah decided that `LIVE_MODELS` stays on for students in production, while agents test locally with demo replies. A feature may allow live model tests only when Noah or Jake says so to the dispatcher, which writes the message and dollar caps into the feature issue; only the student_tester runs them, within those caps, and reports each message and its cost. `npm run eval:quality` still needs its own permission.

## December 1, 2026 — parallel feature loops

Noah approved running several features at once. A feature starts in the dispatcher chat as a `feature` GitHub issue that lists small PRs, and a separate Codex Worktree chat builds them one by one following "Features" in `AGENTS.md`. Each feature gets its own simply named Slack channel; `#orbit-codex` lists features and `#orbit-releases` keeps the daily summary. Feature PRs don't edit CURRENT_STATE or DECISIONS. Risky feature PRs are also approved in the feature's channel: the Orbit Approvals bot posts a request pinned to the PR's exact commit, and only an `approve` from Noah's or Jake's personal account in that thread merges that commit.

## December 1, 2026 — approve risky PRs from Slack

Noah approved merging `needs-human` PRs from Slack: an `approve` reply in the PR's `#orbit-releases` thread from Noah's or Jake's personal Slack account squash-merges the PR once required checks pass (`.github/workflows/slack-approve.yml`, `scripts/slack-approve.mjs`). The `main` ruleset still applies. An approval counts only when nothing was pushed or force-pushed after the Slack post; otherwise a person merges on GitHub. The shared Orbit AI Slack account cannot approve, because AI tools connect to Slack as it and no agent may approve its own PR.

## November 30, 2026 — agent loop auto-merges safe changes

Noah approved automatic release through the Codex agent loop in `AGENTS.md`. When the reviewer passes, lint/typecheck/test/build pass and GitHub's required checks pass, the updater turns on GitHub auto-merge, and Vercel deploys `main`. Changes the reviewer marks HUMAN REVIEW REQUIRED, or that touch the "Needs a human" list in `docs/code_review.md` (auth, proxy, login/signup, billing, economics config, migrations, paid live calls), get the `needs-human` label, are posted to Slack, and wait for Noah or Jake. Migrations are applied to production before the PR that needs them merges. Payments stay disabled. Jake to be informed as product owner of releases. This supersedes the earlier rule that no agent merges or deploys.

## November 8, 2026 — merge reviewed feedback changes into main

Noah explicitly requested merging the reviewed production changes into `main` before loop 8. This authorizes a checked integration PR to `main`; it does not change Vercel's existing production branch or the immutable release grant of the paused loop. Future automatic releases need their target and deployment configuration aligned before resuming. This supersedes the earlier instruction to never merge the feedback work into `main`.

Seeded from the conversation and existing engineering protocol on October 19, 2026. Jake/Noah should review before adopting. Add the exact issue/PR/chat reference as it becomes available. Proposed priorities belong in CURRENT_STATE until approved.

| Decision | Owner/source | Date/status |
|---|---|---|
| Use `orbitaileadership/Orbit-AI` as the primary repository; old repository is history | Jake's repository migration request | Confirmed in this chat |
| Preserve existing access, login, routing, auth and database behavior while simplifying landing/signup | Jake's approved landing requirements; `docs/PUBLIC_LANDING.md` | Confirmed; implementation restored by migration |
| Western uses account creation/verification; other Canadian institutions use waitlists; unlisted institutions can be entered manually | Jake's registration brief | Confirmed; retain server validation |
| Shared Courses and syllabus review are part of the product | Jake's approved scope; `docs/COURSE_WORKSPACE.md` | Confirmed |
| Accept scanned/mixed PDFs; do not silently skip pages or bypass budget/context limits | Jake's syllabus fixes; commits `1e49ef9`, `5dc555a` | Implemented and deployed; real quality validation pending |
| Analyze token growth using actual usage and clearly labeled prompt-size/workload estimates; keep content out of analytics | Jake's analytics request; `docs/TOKEN_USAGE_ANALYTICS.md` | `dcd0b6e` merged/deployed after explicit approval |
| Follow the shared engineering protocol across AI tools | Jake's protocol request; `AGENTS.md`, `CLAUDE.md`, `docs/ENGINEERING_PROTOCOL.md` | Existing shared instruction |
| Keep payment activation and final pricing/lifecycle subject to product approval | Existing engineering protocol and product documentation | No final payment approval recorded here |
| Production release/shared migrations/live paid tests require appropriate explicit authorization; implementation permission alone is insufficient | Existing protocol; production push was blocked until Jake approved | Apply per task; never infer blanket future approval |

New entry format: decision; owner; date; source/link; affected behavior; what it supersedes. Preserve changed decisions as superseded rather than keeping contradictory active instructions.

## November 2, 2026 — Topic-based study generation and private prompts

Noah approved concise shared instructions for MCQ, flashcards and short answer: review substantive learning materials and research identified topics with available permitted tools before generation; use syllabi as scope maps, excluding administrative trivia. Respect course-only restrictions and disclose evidence limits. Full system instructions stay server-side, with only a short launch request exposed to the frontend. Noah explicitly authorized deploying this focused change to Orbit. See handoff.

## October 31, 2026 — Multiple-choice study flow

Noah requested that students click through multiple-choice questions without waiting for a new AI response after each choice. New MCQ quiz sessions should generate the requested set in one model response, then grade and navigate locally with immediate feedback. This supersedes the one-question-per-model-turn MCQ behavior for newly generated quizzes; short-answer practice and already saved single-question widgets retain their existing chat flow. Implemented on `codex/interactive-mcq`; release remains separate.

## October 28, 2026 — Pause paid large-document infrastructure

Noah chose to keep Supabase on its Free plan for now and revisit the paid Storage plan and hosted document worker in one week. This defers the full 512 MiB production release approved earlier; it does not change the approved feature design or activate billing. The live PDF-only preview remains the production path while the full release gates (formerly `PRODUCTION_LARGE_FILE_ROLLOUT.md`, now in Git history) are unmet.

Noah also approved pinning Vercel's Production branch to `codex/pdf-only-production` at `6f6b8e7` after a documentation PR merge auto-deployed schema-dependent main code and surfaced `db_setup` on live file actions. Future main merges should remain Previews until the full rollout gates are met and Production branch tracking is intentionally restored to `main`. This supersedes automatic production deployment from main during the Free-plan pause.

## October 26, 2026 — Large private documents and layout previews

Noah requested uploads up to 512 MB in chats and courses, explicitly chose AI reading of large files, and chose layout-preserving Word/PowerPoint previews. The approved implementation uses direct resumable private Storage uploads, a separate indexing/conversion worker, bounded cited passages for AI context, and an in-app PDF viewer for original PDFs and private Office renditions. It supersedes the general 20 MB upload limit for supported documents, while provider image limits, finite AI context, and the separate syllabus-import extraction path remain explicit. See [LARGE_FILE_PREVIEW_PLAN.md](LARGE_FILE_PREVIEW_PLAN.md). Shared migration, Storage configuration, worker deployment, and production release require their normal authorization and staging validation.

## October 23, 2026 — Rolling usage allowances

Noah requested a C$20 API allowance within the planned C$30 subscription price, converted to USD using the configured account exchange rate, shared across providers and models. He explicitly chose rolling **24 hours / 7 days / 30 days**: daily = monthly / 30; weekly = monthly × 7 / 30. Students see percentage remaining and colored bars in Settings → Usage; only authorized admins see monetary usage details. This supersedes the October 22 single-meter/no-weekly-limit presentation and student-facing allowance dollars. See [USAGE_WINDOWS_PLAN.md](USAGE_WINDOWS_PLAN.md).

Implementation caps existing entitlements and preserves trial expiry and smaller/lifetime allowances; it does not create paid entitlements or renew balances. Payments remain disabled. Shared migration and production rollout require separate authorization.

## October 23, 2026 — Centralized Courses Hub

Noah approved revamping Courses into a centralized academic hub inspired by Google Docs, using the supplied Courses Workspace memo and continuing implementation. The core hub organizes courses, upcoming work, materials, assignment folders, chats and study preparation. It supersedes the previous scattered course navigation while retaining existing course records, reviewed evidence and context limits. Study in this iteration prepares unsent chat prompts; advanced adaptive learning and external integrations remain later work. Approval covers implementation; production release, shared migrations and paid provider checks still require their existing authorization.

## October 19, 2026 — Courses contain folders

Jake requested folders in the main sidebar, with pinned and recent folders. Folders group chats and files; courses can contain multiple folders, including assignment folders, and expose them through the course workspace. Implemented on `folders-course-navigation`; migration 0018 and deployment remain pending. Existing courses and their direct chat/file links are preserved.

## October 19, 2026 — Interface redesign and Orbit reprioritization

Jake requested (via Noah's session) that the four provider tabs match the look, motion and features of ChatGPT, Claude, Gemini and Grok; that Orbit Mode get a matching visual redesign; and that course folders and syllabus import work with every provider and Orbit. Approved approach: style-faithful recreation using Orbit's own assets (no copied logos, fonts or wordmarks); one themed shell refined in order ChatGPT, Claude, Gemini, Grok; analytics button visible only to emails in the server `ANALYTICS_ADMIN_EMAILS` allowlist (nteitleb@uwo.ca, jerlikhm@uwo.ca).

**Reprioritization (supersedes the "text-only first preview" limit in `docs/ORBIT_MODE.md`, pending implementation):** Orbit may be extended to files, images and tools. This is P2 work that touches billing and routing, so it requires a written plan, a second-model review, and preserved reserve → call → reconcile before merge. Phased order: admin button, provider re-skin, Orbit visual redesign and course/folder polish, then Orbit files/tools. Release and any live paid tests still need separate authorization.

## October 19, 2026 — Each app offers only its own models

Noah (engineering owner) decided that ChatGPT, Claude, Gemini and Grok each offer only their own provider's models; the model menu no longer lists other AIs, and the chat endpoint rejects a request whose model belongs to a different app than the chat (`homeProvider !== provider`). Chats saved earlier with another provider's model continue on that app's selected model, shown in the menu. Switching AIs now means switching apps (separate chats); Orbit remains the multi-AI mode.

**Supersedes:** same-chat switching *across providers* described as a P0 promise in `docs/ENGINEERING_PROTOCOL.md` §1/§3 and `docs/PRODUCT_SPEC.md`. Model switching within one provider's models is unchanged. Jake should confirm, and the spec/protocol wording should be updated if he agrees.

## October 20, 2026 — Any-email sign-up comes from main

The interim `OPEN_SIGNUP` switch on this branch was dropped when main was merged: main already accepts any verified email by default (`SCHOOL_EMAILS_ONLY=on` restricts to school addresses). Waitlist/early-access rules still decide app access.

## October 22, 2026 — Orbit Pro shown as "Coming soon" (C$30/month, C$20 of usage)

Noah relayed the plan: students pay C$30/month and get C$20 of AI usage per month (matches `config/economics.ts` and the `subscription_price_cad_micros` / `monthly_allowance_cad_micros` settings). Settings → Billing now describes this plan with a disabled "Coming soon" button and says paid plans aren't available. **Payments stay disabled** (`paymentsEnabled: false`); checkout, renewal, cancellation/refunds and the monthly reset still need Jake's explicit approval before any billing work. The usage meter (sidebar, Orbit, Settings → Usage) shows the real allowance from the budgets table: trial accounts show "Free trial" with the end time; there is no separate session or weekly limit.


## October 22–23, 2026 — Disclosed Google voting unavailability

Jake explicitly approved deployment of a three-provider vote when Google is unavailable, requested Google return automatically and required visible exclusion. PR 22 implemented the typed pre-stream 503 case; October 23's repeated-failure report and availability requirement extend that same disclosure policy to Google's verified voting deadline. Google is attempted on each new turn, never permanently disabled. Timeout adds no retry; an eligible 503 can still receive the one existing bounded retry. User cancellation, access/configuration gates and spending limits remain enforced. This supersedes all-four-or-fail only for those Google availability cases; it does not authorize invented ballots, hidden answer-model substitution or agent-initiated paid tests. See ORBIT_MODE.md and the October 23 timeout handoff.

## October 23, 2026 — Courses Workspace revamp approved

The user requested Dashboard / Sections / Quiz, a visual calendar and graded-event resources, then approved the written revamp plan with “go ahead.” This supersedes the earlier unsent Study setup and Overview/Assignments navigation. Reuse existing folders, evidence retention, eligibility/RLS and reserve → call → reconcile. Supported first integrations use explicit delegated Google/Microsoft refresh and reviewed writes/invitations; Apple uses `.ics` copies, Anki/Quizlet use validated export/import. Continuous background calendar sync, private subscriptions and direct study-app account sync require further design/access; they are not represented as implemented. Implementation permission does not authorize production deployment, shared migration 0022, paid model validation or real invitations.

## October 24, 2026 — Courses workspace simplification

Noah requested course-only navigation, equal-height Overdue/Today/Coming up panels, centered event dialogs, removal of promotional slogans and term filtering, one sidebar calendar entry, and section-scoped chats. The interface now uses **Graded Sections**; chat navigation and its AI picker appear inside a specific section. Name search and A–Z ordering replace term/recent sorting. Existing records remain intact; older chat projects without course metadata no longer appear as courses. This supersedes the course-level Chats/recent-chat presentation. Quiz configuration remains available through its existing dedicated workflow.

## October 24, 2026 — Section resources and parent-course chat grouping

Noah requested independent Resources per graded section, with only the syllabus shared across sections, restrained color cues, and every section chat/quiz grouped in its parent course. The section relationship remains explicit for context and section chat lists. Existing non-syllabus course files stay readable but are not silently inserted into section context. Deleted-section chats remain readable under their course but cannot continue with a different scope. Migration 0024 is required before the matching app code; applying it to the shared database and deploying remain separate release steps.

## October 25, 2026 — Course chat tree and quiz destination

Noah requested that every graded-section chat appear under its parent course and section folder in each AI's sidebar. Quiz creation now opens the selected AI's normal chat and saves the quiz conversation in that section; an existing saved quiz reopens there. Opening or creating the session does not start a billable model call. The first submitted prompt still uses the existing atomic quiz claim. Course Details remains the single place for the shared syllabus. This decision depends on V2's explicit section link and migration 0024; release authorization remains separate.

## October 26, 2026 — approved subscription pricing

Jake approved in the pricing chat: all subscription prices CAD, all provider usage budgets USD; a seven-day trial with USD $3 total; student CAD $30/month and regular CAD $40/month; CAD $20 converted to USD in usage per month for both paid plans. Annual plans cost CAD $324/student or CAD $432/regular upfront (10% off) with identical monthly limits. Lower annual margins are accepted. Student is the primary marketed offer. Payments remain disabled pending lifecycle and release approval.
