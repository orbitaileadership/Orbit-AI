# Feature #146 PR 1 review: written plan for moving every tool into Orbit

Verdict: pending (Round 0 checklist only).

## Goal

P1: students can't use just Orbit today, because most tools exist only in the ChatGPT, Claude, Gemini and Grok chats. This PR writes `docs/ORBIT_TOOLS_PLAN.md`, a plan checked against the code that PRs 6–10 can build from without losing a tool, weakening a safeguard or hiding a cost. Source of truth: issue #146. `docs/DECISIONS.md` (October 19) requires this plan before Orbit gets files, images and tools.

## In scope / out of scope

- **In scope:** `docs/ORBIT_TOOLS_PLAN.md`, plus this review, the tester report, the PR description and the feature handoff (`docs/handoffs/<date>-orbit-only.md`).
- **Out of scope:** any app code, config, test, migration or dependency change; prices, allowances, limits or model IDs; the visual redesign (PRs 2–5, 11); tools the four chats don't have today; edits to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md`.

## Done checklist

Unless an item says otherwise, the proof is the reviewer reading the plan and opening the cited code.

**Tool table**

1. **Every tool is listed.** The table has every row from the issue, with combined rows split where the code paths differ (for example dictation, voice conversation and read aloud). It also has anything found in the code but missing from the issue, marked "added". *Proof:* the reviewer compares it with:
   - the request fields in `app/api/chat/route.ts` (`type Body`) and the routes under `app/api/`;
   - `components/tools-menu.tsx` and the message actions in `app/chat/chat-app.tsx`;
   - every plugin ID in `lib/plugins/catalog.ts` and the skills in `lib/plugins/skills.ts`;
   - the interactive widgets in `lib/widgets/`.

   Easy to miss: YouTube links (Gemini watches the video itself), Wolfram (a paid call), plugin write actions that the student confirms, editing a sent message, stopping a reply, project/course file retrieval, @mentions of plugins, and feedback.
2. **Each row has three facts:** the current path in the four chats (`file:line`), the current Orbit state (`file:line`, marked works / partial / missing), and the PR that moves it. "Missing" cites the code that shows it, such as the `/api/orbit` body validation or prompt. The issue's "Check" rows (course-only, memory, export, import, rename, archive, delete, retry, study modes) get a definite answer.
3. **Citations are right.** The plan names the commit they were checked against (`eec22b8` or later). *Proof:* the tester's fact check (item 15), plus at least 10 citations opened by the reviewer.

**Design for each tool** (tools that share a design may be grouped if every tool is named)

4. **Smallest change.** Names the modules reused and the files changed. No new dependency, duplicate helper or second tool loop where an existing one fits.
5. **Who does what.** Names which model or service runs the tool and which model writes the answer. Only one model uses the tool; the other AIs don't repeat the call.
6. **Adaptive and ballot paths.** Says what happens on each (`ORBIT_ADAPTIVE_ENABLED` on and off), or says plainly that a tool is refused on one and what the student sees. Model choice by capability (images, PDFs, tools, YouTube) happens before dispatch, with no substitution after it.
7. **Browser-run tools.** Python, folders and most plugins run in the student's browser, so a turn spans several requests. The plan says how Orbit's turn lease, `maxCalls`, deadline, saved reply and activity record carry across those rounds, what happens if the tab closes, and how the server checks that returned results belong to that student and turn.
8. **Context limits.** Shows that tool results, images and PDFs fit `ORBIT.inputTokens` (8,000), `attachmentTokens` (2,000) and `maxAttachments` (3), or sends the tool to item 13. Anything shortened is disclosed, never dropped silently.

**Cost**

9. **Expected cost per question** for each tool: the formula, the token or unit assumptions and the result, next to the cost of a plain Orbit question. Every price comes from `config/` (`models.ts`, `search.ts`, `voice.ts`, Wolfram's configured price). Tools with no added model cost say so. Estimates are labelled as estimates. *Proof:* the reviewer recomputes at least 4, including search, one image/PDF and create image.
10. **Reserve → call → reconcile** for every paid call, including each tool round, search, image, speech, transcription, embedding and summary. States the ledger operation, the idempotency rule for retries, and what is settled on failure, timeout, cancellation and an uncertain outcome.
11. **The per-turn cap holds.** Worst-case reservations for a turn with tools are added up against `reservationBudgetMicros` / `helperBudgetMicros` (150,000 micros), `maxCalls` (8) and the deadlines, with room left for the final answer. Calls outside that cap (for example voice or create image) are named, with the limit that does apply. No cap is raised.

**Privacy, failure and tests**

12. **For each tool:**
    - **Privacy:** which companies receive the content on each path, the consent steps kept, and the short disclosure shown when files, images or connected-app content go to more than one AI company. Provider keys stay server-side, and connector tokens are handled as they are today. Covers ownership/RLS, nothing from students in logs, and another student's files, connections or tool run being refused.
    - **Untrusted content:** web pages, files and connected-app text are treated as data, not instructions, and write actions still need the student's confirmation.
    - **Failure states:** the plain message for tool failure, timeout, not set up, signed out, and out of allowance. No stuck spinner and no partial answer marked complete. Citations only point to content that was actually supplied.
    - **Tests:** a named success, failure and out-of-allowance test, with the test file. For free tools, out-of-allowance means the answer call is refused. UI tools also list phone (375×812), desktop (1280×800), keyboard, focus and label checks.

**Decisions and dependencies**

13. **Tools that don't fit Orbit's limits** are in their own section: the limit (`file:line`), why it doesn't fit, and 2 or more options with cost and a recommendation for Noah. Each one is also posted as a comment on #146. The plan says PR 10 waits for the answers. If every tool fits, the plan says so and shows why.
14. **Dependencies and checks for Noah:**
    - **Production checklist:** one line per tool in the table, with what to do, what should happen and which PR it follows. PR 10 can copy it directly. It says these checks use real allowance and that agents tested only simulated replies.
    - **#143 and #145:** names the shared files. `lib/orbit/direct-context.ts` waits for, or builds on, #143's unmerged change. Plugins and connected apps wait for #145's shared-computer fix.
    - **Migrations:** an explicit yes or no for each of PRs 6–10, with the reason (for example, where Orbit stores sources and tool logs). Any "yes" is marked needs-human and applied before its PR merges.
    - **Human review:** PRs 6–10 are marked risky, with the second-model review that `docs/DECISIONS.md` requires.
    - **Order:** tools keep working in the four chats until PR 10.

**Proof and release**

15. **Fact check.** Instead of a browser test, the student-tester checks at least 25 sampled claims against the code: at least one for every tool row, every "missing" claim, and the prices and limits used. The report gives each claim, the code found and right/wrong. No wrong claims remain.
16. **Readable and honest.** Plain, short text with no contradictions between the table, the designs and the PR list. Anything unverified is labelled. It claims no live results, and doesn't promise unlimited use or provider endorsement.
17. **Scope and checks.** `git diff --stat origin/main...HEAD` shows only the files listed in scope. Relative links and cited paths exist, and `git diff --check` is clean. Lint, typecheck, tests and build pass (locally through the clean-environment wrapper, or as required PR checks).
18. **Release path.** The PR says `Part of #146` and ends with auto-merge after PASS and required checks.

Phone, desktop, signed-out and another-student checks don't apply to this documentation PR itself. Item 12 makes the plan specify them for the PRs that build the tools.

## Safeguards that apply

The plan must not propose breaking any of these:

- Provider secrets and calls stay server-side, with no student message content in logs.
- Ownership checks and RLS on every route, with email eligibility and early access enforced on the server.
- Atomic reserve → call → reconcile for every billable call, including retries and tool rounds.
- No silent model substitution or dropped history; citations are truthful and incomplete answers are shown as incomplete.
- Payments stay disabled. Model IDs, prices, limits and flags stay in `config/`.
- No live model calls, production Supabase access or student data while writing or checking the plan.

## Human review needed

None for this PR while it stays documentation only. If the diff touches `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts`, `supabase/migrations` or a paid call path: HUMAN REVIEW REQUIRED.

The work it plans does need it. PRs 6–10 (paid calls, tool removal, any migration) and PR 11 (login and signup) are each HUMAN REVIEW REQUIRED.

## Rounds

(none yet)
