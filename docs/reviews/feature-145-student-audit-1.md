# Feature #145 PR 1 review: student-journey audit

Verdict: PASS (Round 2, 2026-12-19).

## Goal

P0: nobody has re-checked the whole signed-in student experience since course delete/archive, web-answer pages and the Orbit/Gemini model changes landed, so a broken feature could be live without anyone knowing. PR 1 walks every student journey in issue #145's "In scope" list on phone and desktop with demo replies. It records what works and what's broken in `docs/STUDENT_FEATURE_AUDIT.md`, with severity and steps to reproduce, so PRs 2–5 can fix the bugs. It also adds cheap automated tests for journeys that are broken or have no tests. The issue is the source of truth. Engineering acceptance is Noah's; product priority of the bugs found is Jake's.

## In scope / out of scope

In scope:
- The student-tester walks every journey group in #145 "In scope": account and access, chat, files and PDFs, course mode, plugins and connectors, web search, memory and profile, and other tools (voice, images, Python, import/export, folders). Also Orbit Mode screen load and states only. Each journey is checked at phone 375×812 and desktop 1280×800 with `LIVE_MODELS` off. Each journey group also gets its common mistakes, a failed network, signed-out use, and an attempt to reach another synthetic student's data.
- `docs/STUDENT_FEATURE_AUDIT.md`: the results table, failure-case results, the bug list with P0/P1/P2 severity and steps to reproduce, and the test environment disclosure.
- New `*.test.ts(x)` files (unit, route or component), and fixtures they import, for broken or uncovered journeys where they're cheap. A test for a known bug may be `it.fails`/`it.skip` with a link to #145 and the audit bug id, until its fix PR.
- This review file, the tester report (`docs/reviews/feature-145-student-audit-1-tester.md`), the feature handoff (`docs/handoffs/<YYYY-MM-DD>-student-audit.md`) and the PR description (`docs/reviews/feature-145-student-audit-1-pr.md`).

Out of scope:
- **Any app-code fix.** No changes under `app/`, `components/`, `lib/`, `config/`, `proxy.ts`, `supabase/`, `public/` or `scripts/`. Fixes belong to PRs 2–5.
- Orbit Mode quality and routing (#143). New features, redesigns and plugins. Prices, allowances, limits, model IDs and fallbacks. Auth and billing behaviour. Production, Vercel and CI settings. Real third-party accounts or OAuth completion. Live model calls (the issue says "Not allowed").
- `docs/CURRENT_STATE.md` and `docs/DECISIONS.md`. Changes to shared state go under "Next action" in the handoff.
- Committed harnesses, Playwright or screenshot scripts, screenshots, logs, HAR files, synthetic upload files outside test fixtures, local Supabase copies, `.env*`, and the `next dev` AGENTS.md block churn.

## Test environment (decided by the feature session)

An isolated local Supabase stack (`docs/LOCAL_DOCUMENT_WORKER.md`, project `orbit-ai-large-file-local`), with the Windows firewall rule `Orbit AI local Supabase staging ports` verified enabled. The dev server runs with production and provider env vars stripped and `LIVE_MODELS=off`. Synthetic accounts and data never touch the shared production Supabase. This matters for checklist items 13 and 14.

## Done checklist

Most of the proof for an audit PR is in the audit doc. A "not checked" entry is acceptable when it gives a specific reason and says what would be needed to check it. A blank cell, "TODO", or "works" without a phone/desktop split is not acceptable.

1. **Scope.** `git diff --stat main...HEAD` lists only `docs/STUDENT_FEATURE_AUDIT.md`, new or changed `*.test.ts(x)` files and fixtures they import, and the review, tester, handoff and PR-description files. There is no change to app code, config, migrations, `package.json`/lockfile, `.env*`, scripts, screenshots, logs or AGENTS.md. If a test needs a tiny fixture file, it sits next to the test or in `test/fixtures/` and is imported by that test. *Proof:* reviewer reads the diff stat and opens every file. `git diff main...HEAD -- app components lib config proxy.ts supabase public scripts package.json package-lock.json` is empty.
2. **Journey coverage.** The audit table has one row per journey (or a clearly named sub-journey) for every item in #145 "In scope". At minimum it covers:
   - **Account:** sign-up, sign-in, eligibility message, waitlist message, sign-out.
   - **Chat:** OpenAI, Claude, Gemini and Grok in demo mode, the model picker, same-chat model switching, history reload, rename, archive, delete, the usage meter and limit message, feedback.
   - **Files:** upload text PDF, scanned PDF, DOCX, TXT and an image; size limit and page limit; processing and ready states; asking about a file; `[S#]` citations and the passage viewer; document preview; removing a file.
   - **Course:** manual create, syllabus-upload create, graded sections, resources, section chats, quiz, calendar and events, archive, restore, delete, empty state.
   - **Plugins:** the plugins page and catalog, public plugins, connect and disconnect up to the provider hand-off for GitHub, Notion, Zotero and the other listed connectors, plugin sources under answers.
   - **Web search:** the "Always search first" toggle, sources row, citation chips, Related questions.
   - **Memory/profile:** memory consent, view, edit and delete memories, preferences.
   - **Other:** voice speak and transcribe, image generation, the Python tool, import, export, folders/projects, and the Orbit screen loading with its states.

   *Proof:* reviewer maps each In-scope bullet in `gh issue view 145` to rows in the table and lists any that are missing.
3. **Phone and desktop result per journey.** Each row has a separate phone (375×812) and desktop (1280×800) result: works, bug (with id) or not checked (with reason). *Proof:* reviewer reads the table and checks it matches the tester report.
4. **Failure cases per journey group.** Each group has results for (a) common wrong input, such as an empty or too-long message, a wrong file type, an oversize file, a bad course date or an empty course name; (b) failed network, such as offline or blocked requests during send, upload or save, and whether the UI recovers without a stuck spinner, raw error text or a dead button; (c) signed-out use, meaning direct page URLs redirect to login and API routes return 401 without data. *Proof:* reviewer reads these sections against the tester report.
5. **Another student's data.** With two synthetic accounts (A and B), the audit records the result of B trying to read and to change A's resources by id: conversations (`/api/conversations/[id]`, `/api/chat` with A's conversation id), files (`/api/files/[id]`, `/api/files/[id]/preview`), courses (`/api/courses/[id]`, archive, assignments, quiz, `/api/course-calendar`), memories (`/api/memories/[id]`), projects/folders (`/api/projects/[id]`) and plugin/connector state (`/api/extensions`, `/api/notion`, `/api/github/*` where they take ids). Each attempt is logged with method, route, expected status and actual status. Any leak is P0. Routes that can't be tested locally are listed with the reason. *Proof:* reviewer reads the isolation table and spot-checks two routes' ownership code (`.eq('user_id', …)` or RLS) against the reported result.
6. **Bug write-ups.** Each bug has an id, a journey, phone and/or desktop, a severity using the issue's definitions (P0 blocks the journey, P1 is wrong or confusing, P2 is cosmetic), numbered steps to reproduce with synthetic data, expected versus actual behaviour, the likely file or route if known, and which fix PR (2–5) it belongs to. Severity is consistent: a stuck spinner or dead button on a core journey is at least P1, and a cross-student leak or a broken core journey is P0. *Proof:* reviewer reads every bug and challenges severities that look wrong.
7. **Honest "not checked" entries.** Anything not exercised is marked as such, with a specific reason and what would be needed to check it. Examples: real OAuth completion needs real third-party accounts, so it's checked up to the hand-off and with mocked callbacks; demo mode doesn't exercise the real speech or image provider; scanned-PDF OCR needs the local worker. Nothing is marked "works" unless the tester saw it work in this run. Results from earlier handoffs aren't reused as evidence. *Proof:* reviewer cross-checks the audit against the tester report. A "works" in the audit with no matching tester evidence is a blocking problem.
8. **Demo-mode limits stated.** The audit says that results judge whether features work (uploads process, text is extracted and passed, citations resolve, UI states are correct), not answer quality, and it says which journeys behave differently in demo mode. *Proof:* reviewer reads it.
9. **Accessibility basics.** For each journey group the audit records whether controls have labels, can be reached and used with the keyboard (Tab, Enter/Space, Escape closes dialogs), and show visible focus. Problems are filed as bugs. *Proof:* tester report and the audit section.
10. **Added tests.** Each new test is named in the audit next to the journey or bug it covers. Passing tests cover uncovered journeys. Known-bug tests use `it.fails` (preferred, so the fix PR flips it) or `it.skip`, with a comment linking `https://github.com/orbitaileadership/Orbit-AI/issues/145` and the bug id. Tests use synthetic data and the existing helpers (`test/fake-supabase.ts`, existing mocks). They make no network or live-provider calls and don't depend on the local Supabase stack being up, unless they follow the existing `*-database.test.ts` pattern and skip cleanly without it. No test is just a placeholder: each one asserts the behaviour named in its title. *Proof:* reviewer reads every new test and runs `npm test`.
11. **No-test gaps explained.** For broken or uncovered journeys where no test was added, the audit gives a one-line reason, for example "needs a browser; covered by the fix PR" or "not cheap: needs the worker". *Proof:* reviewer reads it.
12. **Checks.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass. `it.fails`/`skip` tests are the only non-passing tests, and the count of each is stated. *Proof:* reviewer re-runs all four and pastes the results.
13. **Environment disclosure.** The audit and handoff state the app commit tested (main `eec22b8` or later), the local Supabase project `orbit-ai-large-file-local`, that the firewall rule was verified, `LIVE_MODELS=off`, and that provider keys were stripped. They also say whether the document worker was running, since that affects scanned PDF and DOCX results. *Proof:* reviewer reads it. The tester report confirms that no request went to a production Supabase host or a provider API.
14. **Synthetic data only, nothing personal committed.** Accounts are clearly synthetic. Committed files contain no emails beyond obviously synthetic placeholders, no user ids or UUIDs from the run, no JWTs, keys, cookies or local Supabase keys, and no student message content beyond short synthetic prompts. The handoff lists the synthetic accounts created (by label, not secrets) and confirms they live only in the local stack, so nothing needs removing from production. *Proof:* reviewer greps the diff for `eyJ`, `sk-`, `service_role`, `@` and UUID patterns and reads any hits.
15. **Release path.** The PR description says `Part of #145`. It lists bug counts by severity and area, so PRs 2–5 can be ticked or skipped. It ends at auto-merge after reviewer PASS and required checks (safe), unless the diff touches a "Needs a human" path. The handoff's "Next action" names which fix PRs are needed and any bug too large for a fix PR, to be written up on the issue for Noah. *Proof:* reviewer reads the PR description and handoff.

## Safeguards that apply (from AGENTS.md)

- **Server-side secrets:** no keys in committed files. Local Supabase CLI output, which includes keys, stays out of the repo, screenshots and logs.
- **No student message content in logs:** synthetic prompts only. Raw dev-server logs stay outside the repo.
- **Ownership and RLS:** this is the audit's main isolation check (item 5). The audit only reports findings. Any missing check is a P0 bug for a fix PR, not a change in PR 1.
- **Eligibility and waitlist on the server:** checked only (signed-out access and the eligibility and waitlist messages). Nothing under `lib/auth`, `proxy.ts`, `app/login` or `app/signup` changes.
- **Reserve → call → reconcile:** no live billable calls, because `LIVE_MODELS` is off. If the usage meter or limit-message checks need ledger state, the tester seeds it locally and doesn't change billing code.
- **No silent model substitution:** the model-switching journey records the model shown versus the model selected, and any mismatch is a bug.
- **Truthful citations:** the `[S#]` and `[W#]` checks confirm each chip opens the right passage or source, and that no chip points at nothing.
- **Payments disabled:** `config/economics.ts` `paymentsEnabled: false` is unchanged.
- **Config in `config/`:** no config edits in PR 1.

## Human review needed

- Auth and sign-up (`lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `app/auth`): checked only, none changed. **HUMAN REVIEW REQUIRED if the diff changes any of them.** That would also be out of scope.
- Billing and budgets (`lib/billing`, `config/economics.ts`, reserve/settle code): none expected. **HUMAN REVIEW REQUIRED if touched.**
- Database migrations (`supabase/migrations`): none. The local stack's renumbered migration copies are ignored (`.local-supabase/`) and must not be committed. **HUMAN REVIEW REQUIRED if any migration appears in the diff.**
- Live paid model tests: not allowed by #145. **HUMAN REVIEW REQUIRED if any were made**, and that would be a blocking problem.

**Classification: safe** (as the issue labels PR 1), provided the diff stays docs and tests only. If PR 1 finds bugs in auth or billing paths, it only records them. Their fixes go in a separate `needs-human` PR, as the issue's "Risky fixes" assumption says.

## Rounds

Round 0 — 2026-12-15: checklist written on `feature/145-student-audit-1` (base `eec22b8`) before any audit, tests or code. Implementation and validation pending.

### Round 1: 2026-12-19, commit `80b1d14`

**Verdict: CHANGES_REQUESTED.** Three documentation edits. No problem was found in the tests, and no app code is in the diff.

Problems:

1. `docs/STUDENT_FEATURE_AUDIT.md:568` and `:595`: several features a signed-in student can reach were never tested and aren't mentioned: the study modes (Explain, Quiz me from chat, Hints only), "Only use my course material", and working in a folder on the student's computer. #145 defines "all student features" as everything a signed-in student can reach, so "Every journey has a row" reads as fuller coverage than there was. Done when:
   - "Not checked" has this row: `| Study modes (Explain, Quiz me from chat, Hints only), "Only use my course material", and working in a folder on the student's computer | Not assigned to a tester, so there is no result at either size | A manual run in PR 5; the computer folder in PR 3 |`
   - The status at line 595 reads: `**Done, with gaps.** Every journey named in #145 has a row; some cells are "not checked". Some other features a student can reach were not tested and are listed under [Not checked](#not-checked).`
2. `docs/STUDENT_FEATURE_AUDIT.md:501`: PLUGINS-8 is functional, so it isn't covered by the "cosmetic P2" decision. Done when the line reads: `- Test: none (the notice doesn't exist yet). Fix: PR 5.`
3. `docs/STUDENT_FEATURE_AUDIT.md:548`: the `moveToProject` lead is missing. The reviewer confirmed it in code. Done when this bullet follows line 548: `- Moving a chat to a folder doesn't handle a lost connection, so nothing is shown. If the server refuses the move, the student sees "Couldn't move the chat. Make sure migration 0002 has been run." (`app/chat/chat-app.tsx:606-608`). Check and fix in PR 5.`

Suggestions (not blocking):

- PLUGINS-2 (`:243-247`) could add the connected computer folder and its auto-approve setting. The PR 3 decision comment on #145 says they have the same leak.
- PLUGINS-5 (`:485`, the Add menu ignores Escape and outside taps) is also functional. Either move it to PR 3 or record why it waits for #146.
- PR 3 should check the connect hand-off with placeholder client ids and mocked callbacks, because #145's "Done when" needs it.

Checklist:

| Item | Result |
|---|---|
| 1 Scope | Met. 13 files: the audit, handoff, review and 10 test files. The app, config, migration and package diff is empty apart from tests. |
| 2 Journey coverage | Every In-scope bullet has a row. Not met for other reachable features (problem 1). |
| 3 Phone and desktop | Met. Each row has both, or a reason. |
| 4 Failure cases | Met. Gaps are marked. |
| 5 Another student's data | Met. Results match the raw reports. Ownership filters confirmed in `files/[id]`, `files/[id]/preview` and `courses/[id]`. Some methods are "not recorded", as in the raw reports. |
| 6 Bug write-ups | Met, except the fix PR for PLUGINS-8 (problem 2). Totals recounted: 57 reported, 53 unique (3 P0, 25 P1, 25 P2). |
| 7 Honest "not checked" | Met for the listed journeys. No "works" was found without matching tester evidence. PLUGINS-1 and PLUGINS-2 are stated as found in code, not reproduced by switching accounts. |
| 8 Demo limits | Met. |
| 9 Accessibility | Met. Gaps are stated. |
| 10 Added tests | Met. With `it.fails` changed to `it` in temporary copies (since removed), all 9 failed for the stated reason. |
| 11 No-test reasons | Met. |
| 12 Checks | Met, see below. |
| 13 Environment | Met in the audit and handoff. That no request reached production or a provider rests on the testers' setup, and was not checked independently. |
| 14 Synthetic data | Met. No passwords, keys or tokens. The only UUIDs are made-up test constants. |
| 15 Release path | Not due yet. The PR description is written after PASS. |

Accepted deviation: no tester report is committed, because the raw reports contain local test passwords. The reviewer read all five.

Safeguards: no app, auth, billing, config or migration change, and no live model call reported. Payments stay disabled. **HUMAN REVIEW REQUIRED: none for this diff.** The later CHAT-7 and CHAT-9 fix touches login and sign-up and will need it.

Checks run by the reviewer, with production variables stripped:

- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 156 files; 1558 passed, 9 expected failures, none skipped.
- `npm run build`: exit 0.

### Round 2: 2026-12-19, commit `5333408`

**Verdict: PASS.** `git diff 80b1d14..HEAD` changes only the audit, the handoff and this file.

- All three Round 1 problems are fixed as asked: the untested features are listed and line 598's coverage claim is qualified, PLUGINS-8 goes to PR 5, and the `moveToProject` lead is added.
- The suggestions are handled. The new computer-folder line under PLUGINS-2 matches `lib/folder/browser-fs.ts` and is marked as from code only. PLUGINS-5 now says why it waits for #146.
- Accepted feature-session decision: PLUGINS-7 and COURSE-7 (Back leaves Orbit) stay with #146, because screens have no URLs today and adding them is part of that redesign.
- Checklist: items 2 and 6 are now met and the rest are unchanged from Round 1. Item 15 is completed when the PR opens: the description needs `Part of #145` and bug counts by severity and area.
- The audit's bugs are open by design. They are what this PR reports, not defects in it.

Note for PR 3 (not blocking): the Orbit Helper pairing (`orbit.folder.v1`, a token and folder name, `lib/folder/helper-client.ts:6,28-41`) is also kept in browser storage without a user. Clear it with the other connections.

Checks run by the reviewer, with production variables stripped:

- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: the first run had 1 failure, "Excel: every sheet, as rows, with formula results and dates" in `lib/files/extract.test.ts` (8.8 s). Its error text was not kept. The file then passed alone (14 of 14), and a second full run passed: 156 files; 1558 passed, 9 expected failures, none skipped. This PR doesn't touch that test or its code. It is probably a timeout on a busy machine and could recur in CI.
- `npm run build`: exit 0.

**HUMAN REVIEW REQUIRED: none.** The diff is docs and tests only, so this is a safe PR.
