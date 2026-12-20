# Feature #146 PR 1 review: written plan for moving every tool into Orbit

Verdict: PASS (round 2, `666df2a`).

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

### Round 1: December 19, 2026, commit `e3e171e`

**Verdict: CHANGES_REQUESTED.** The overall design (one AI per tool turn, sharing the chat engine) is sound. The problems are holes in its rules that PRs 6–10 would copy. "Plan" is `docs/ORBIT_TOOLS_PLAN.md`.

**Problems, most serious first**

1. `docs/ORBIT_TOOLS_PLAN.md:300`: **the money kept for the final answer is too small, so students can pay for a turn that can't finish.** The rule keeps $0.0424 (Grok, 8,000 tokens in), but the final answer resends the same files and history plus the tool results. Examples:
   - Claude in a long chat: a 16,000-token first call reserves $0.0860. With $0.0630 kept back, that is $0.1490, so tools are offered. The $0.0640 left then pays for only 8,347 tokens in, so the 16,000-token final answer is refused. Line 314's "one tool round at most" doesn't say this can be none.
   - Grok with 30,000 tokens of files: $0.0930 plus $0.0424 is $0.1354, so tools are offered. What is left pays for 14,347 tokens.

   *Done when:* the kept amount is priced for the chosen AI on this request's real input plus an allowance for tool results. If that doesn't fit, tools aren't offered in the first place. Correct the tables and sections 9 and 14 to match, and add a test for a large first call.
2. `docs/ORBIT_TOOLS_PLAN.md:186`: **the "exactly one more round" check can't be built from what is saved.** `toolLog` saves a flat list of calls, not rounds (`lib/folder/run.ts:51-60`), and one round can have 8. Round 1 saves no log (`chat:574`). Today's check also doesn't look at the reply's status, so a finished or stopped reply can be continued (`chat:155-157`). *Done when:* the plan says where the server saves the round number and the tool calls it is waiting for, and that a continuation must match them on a reply that is still waiting. Add tests for a replayed round, a finished reply, a stopped reply and calls the AI never asked for.
3. `docs/ORBIT_TOOLS_PLAN.md:281`: **Wolfram can get around the $0.15 limit.** The browser calls a separate route that takes no lease (`app/api/plugins/public/route.ts:16-29`). Parallel requests could all pass the check, and leaving out the reply ID skips it. *Done when:* Wolfram takes the same lease, its call must be one the server is waiting for (problem 2), and an Orbit call without a valid reply ID is refused.
4. `docs/ORBIT_TOOLS_PLAN.md:406`: **folder access can pass to the next student on a shared computer.** The plan and its #145 row name only plugins and app sign-ins. The saved folder, the folder helper link and "Don't ask for edits" are also kept in the browser with no student ID (`lib/folder/browser-fs.ts:57-99`, `lib/folder/helper-client.ts:15-39`). The next student's AI could then read or change the first student's files, possibly without asking. *Done when:* PR 8 ties all three to the student or clears them on sign-out, whether or not #145 does, with a two-student test.
5. `docs/ORBIT_TOOLS_PLAN.md:392`: **memory can carry private content to all four companies.** Keeping a chat on tool turns protects only that chat. A tool turn can save a memory (`chat:569-572`), and Orbit adds memories to plain questions in other chats (`orbit:134-135`). *Done when:* the plan picks a rule, such as not saving memories from turns that read files, folders or apps, and adds a test.
6. `docs/ORBIT_TOOLS_PLAN.md:401`: **no rule for a turn that needs two kinds of AI.** The example sends a scanned-PDF chat to Grok for a search. Grok can't see those pages and is only told so in a note (`lib/chat/material.ts:195-198`). *Done when:* the plan gives an order for mixed turns (scanned pages with search, YouTube with files, voice with files). An AI that can't read the content is never chosen without telling the student.
7. `docs/ORBIT_TOOLS_PLAN.md:183`: **the 240-second limit isn't true of the shared engine.** Search (20 s), summary (60 s), lookup (8 s) and the answer (240 s) each have their own timer (`chat:284`, `chat:518`). Together they can pass the route's 300 seconds. The server is then cut off before the cost is settled, and the student's lease can block them until it expires after 5 minutes. *Done when:* the Orbit policy passes one shared deadline to every step, leaving time to save and settle.
8. `docs/ORBIT_TOOLS_PLAN.md:179`: **"create the reply ID first" conflicts with "moved as it is" (line 133).** Adding the reply row before the first paid call would leave empty partial replies after refused turns, and change the four chats. *Done when:* the plan says to generate only the ID early and add the row where it is added today. The same conflict affects retry: the engine deletes the old reply before the allowance check (`chat:166`), but the test at line 445 expects it to be kept. Say where that changes.

**Suggestions (not blocking)**

- `:298`: add up ledger rows by student and chat as well as reply ID, and refuse the call if the ledger can't be read. The ID is stored in the `metadata` column, which has no index, but the chat ID has one.
- `:166`: use the stricter paused-provider check (`adaptiveDispatchGate`), which refuses when the setting can't be read. The chat engine's check doesn't.
- `:258`: the config says Gemini 3.6 Flash doubles in price on January 1, 2027 (`config/models.ts:215`). YouTube would then cost about $0.077. Say so here and in section 9.
- `:279`: if a summary would use up the money kept for the answer, skip the summary and say older messages were left out.

**Tester's 8 major findings**

| # | Finding | Result |
|---|---|---|
| 1 | "Add from apps" stores the file | Fixed, in sections 2, 5 and 10 |
| 2 | Search needs the browser loop in PR 6 | Fixed, and consistent in sections 3, 4, 11 and 12 |
| 3 | Python and plugins are offered less often than today | Fixed, with decision 5 for Noah |
| 4 | 4,000-token answer cap | Fixed, and consistent throughout |
| 5 | Reply ID before the first paid call | Fixed for cost. How to do it is unclear (problem 8) |
| 6 | Count the larger of reserved and real cost | Fixed |
| 7 | Own skills | Fixed, in the table, tests and Noah's checklist |
| 8 | Long chats get one tool round | Fixed for Grok. Wrong for Claude and GPT-6.1 Sol (problem 1) |

I recomputed the reservation, worst-case and main question costs in sections 6–9 from the config prices. The arithmetic is right. Problem 1 is about the rule, not the sums.

**Checklist**

| Items | Result |
|---|---|
| 1–5, 8–10 | Met. Reviewer opened more than 10 citations; the tester checked 65 claims |
| 6 AI choice | Not met: problem 6 |
| 7 Browser-run tools | Not met: problems 2, 7 and 8 |
| 11 Per-turn cap | Not met: problems 1 and 3 |
| 12 Privacy, failure, tests | Not met: problems 4 and 5, and the missing tests above |
| 13 Limits for Noah | Section written; update it for problem 1. Issue comments are pending: the feature session posts them after the verdict |
| 14 Dependencies | Partly met: the #145 row needs the folder data from problem 4. Migrations are answered, but recheck that "no" still holds once problem 2 is designed |
| 15 Fact check | Report done. Changed claims need a recheck after this round |
| 16 Readable and honest | Met, apart from the conflict in problem 8 |
| 17 Scope and checks | Met: 4 documentation files, and `git diff --check` is clean |
| 18 Release path | Pending: no PR yet |

Safeguards: the diff changes no app code, so nothing is broken today. Problems 1 and 3 (cost control), 4 (student isolation) and 5 (privacy) would carry into the tool PRs if built as written.

**Checks run by the reviewer:** `git diff --stat` and `git diff --check` against `origin/main`, plus the cost arithmetic. Lint, typecheck, 1,530 tests and build were reported as passing on `409eb96`. I didn't rerun them; only documents have changed since.

**Human review:** none needed for this documentation PR. PRs 6–11 stay HUMAN REVIEW REQUIRED.

### Round 2: December 19, 2026, commit `666df2a`

**Verdict: PASS.** All 8 problems and 4 suggestions from round 1 are fixed. Nothing left is a defect the tool PRs would copy.

| Round 1 problem | Result |
|---|---|
| 1. Money for the final answer | Fixed. It is priced at the request's real size plus the most its tools can return, before every round. I recomputed the size limits and worst cases, and all stay under $0.15 (see suggestion 1) |
| 2. Round check | Fixed. Rounds come from ledger IDs, which refuse repeats (`supabase/migrations/0025_trial_usd_budget.sql:13-15`). The reply must be waiting for those exact calls |
| 3. Wolfram | Fixed. It needs a reply ID, and in Orbit also the lease, the $0.15 check and a call the server is waiting for |
| 4. Folder on a shared computer | Fixed. Tied to the student, cleared on sign-out, with a two-student test |
| 5. Memory | Fixed for folders and plugins. Uploaded files are disclosed, and memory stays opt-in |
| 6. Mixed turns | Fixed. One ordered table, and nothing is sent if no AI can read everything |
| 7. Time limit | Fixed. One shared 240-second deadline, with 60 seconds left to save and settle |
| 8. Reply ID and retry | Fixed. Only the ID is early. The move and the two behaviour changes are separate commits |

**The author's choices**

- **Pending calls saved on the reply:** sound. Students can edit their own saved replies, but cost and rounds come from the ledger, which they can only read. No migration is needed, because `orbit_details` exists.
- **Both screens send the reply ID for Wolfram:** sound. It closes the way around the limit. The four chats already have the ID at that point.
- **No memory saving after a folder or plugin is used:** sound. It is the safe choice, and the student is told.
- **Cut older messages, then skip the summary, then withhold tools:** follows AGENTS.md, because the student is told at each step. Nothing is dropped silently.

**Suggestions for the tool PRs (not blocking)**

1. `docs/ORBIT_TOOLS_PLAN.md`, section 8: the "any tool" sizes (17,170 and 7,170) leave out the $0.008 search. With search offered too, those turns reserve about $0.158. The written rule counts search, so PR 6 will still be right. Label the column "without search".
2. PR 6: test that cutting older messages or skipping a summary shows the notice, and tell the AI as well, so it doesn't claim to remember them.

**Checklist:** items 1–12 and 14–17 are met. In item 13, section 9 is done and the issue comments are pending with the feature session. Item 18 is pending until the PR is open.

**Checks run by the reviewer:** scope (4 documentation files), `git diff --check` (clean), the cited code for each fix, and the cost arithmetic. I didn't rerun lint, typecheck, tests or build. They were reported as passing on `409eb96`, and only documents have changed since. The required PR checks must still pass before merge.

**Human review:** none needed for this documentation PR. PRs 6–11 stay HUMAN REVIEW REQUIRED.
