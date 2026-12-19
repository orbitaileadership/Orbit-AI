Part of #145

Nothing changes for students in this PR. It records what works and what's broken across the student app, so the next PRs can fix it. The full results are in `docs/STUDENT_FEATURE_AUDIT.md`.

## What we found

**53 unique bugs: 3 P0, 25 P1, 25 P2.** P0 blocks a journey or exposes another student's data, P1 is wrong or confusing, and P2 is minor.

| Area | P0 | P1 | P2 | Total |
|---|---|---|---|---|
| Chat and account | 1 | 7 | 3 | 11 |
| Files | 0 | 4 | 6 | 10 |
| Course | 0 | 4 | 5 | 9 |
| Plugins and web search | 2 | 2 | 7 | 11 |
| Memory and other tools | 0 | 8 | 4 | 12 |
| **Total** | **3** | **25** | **25** | **53** |

Bugs reported in more than one area are counted once, under chat.

The three P0s:
1. **The first message in a blank chat does nothing** until the student presses New chat. This affects every new student.
2. **A new account on a shared browser inherits the previous student's plugins and personal skills.**
3. **Connected apps stay signed in after sign-out on a shared browser**, so the next student could use them.

The server never returned or changed another student's data in the checks we ran. P0s 2 and 3 are in browser storage. We confirmed them by reading the code, not by switching accounts in a browser.

## What changed

- **Audit:** `docs/STUDENT_FEATURE_AUDIT.md` has phone and desktop results for every journey named in #145, the access checks between students, steps to reproduce each bug, and what wasn't checked.
- **Tests:** 10 new test files with 28 passing tests, plus 9 tests for known bugs. Those 9 are marked as expected failures until each bug is fixed.
- **Project records:** the review checklist, the feature handoff and this description.
- No app code, settings, database or dependency changes.

## How to test

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. All four passed for the reviewer on the reviewed commit:

| Check | Result |
|---|---|
| lint, typecheck, build | passed |
| test | 1558 passed, 9 expected failures, none skipped |

**One test failed on the reviewer's first full run:** the Excel test in `lib/files/extract.test.ts`. It then passed alone, and a second full run was clean. The error text wasn't kept. It was probably a timeout on a busy machine. This PR doesn't touch that test or its code, but it could happen again in CI.

The audit used phone (375×812) and desktop (1280×800) sizes, a local database, made-up student accounts and demo replies. No live AI calls were made.

**Reviewer verdict:** PASS in round 2 (`docs/reviews/feature-145-student-audit-1.md`). Round 1 asked for documentation changes, which are done. No human review is needed for this PR.

## Risks

- **Low risk to the app:** only docs and tests change.
- **The bugs are still there.** This PR reports them and fixes none.
- **Limits of the audit:** many clicks were scripted, layout was mostly measured, and lost connections were simulated.
- **Not verified:** live AI answers, quiz questions, finishing a sign-in to a connected app, study modes, "Only use my course material" and the connected computer folder. The audit has the full list.
- **PLUGINS-3 needs another look:** we saw plugin windows refuse to reopen after Escape, but the suspected cause doesn't match the code.
- **Rollback:** revert this PR.

## Next

| Where | Bugs |
|---|---|
| Hotfix: first message in a blank chat | 1 |
| PR 3: plugins, next because #146 waits for its privacy fix | 5 |
| PR 2: files | 10 |
| PR 4: course | 6 |
| PR 5: chat, web search, memory and other tools | 20 |
| Separate PR for login and sign-up, which needs Noah's or Jake's approval | 2 |
| Left for #146, which replaces those screens | 8 |
| Jake to decide: should students be able to edit memories? | 1 |

Noah also needs to decide how serious FILES-5 is: removed attachments stay stored, and students can't see or delete them.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
