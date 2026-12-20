# Task handoff — Student feature audit and fixes (#145)

One handoff for the whole feature, updated with each PR.

- Date / owner: 2026-12-19. Feature session (Claude Code) for Noah (engineering) and Jake (product).
- Status: PR 1 (audit): the reviewer passed `5333408` in round 2. The PR is set to auto-merge once required checks pass. The fix PRs are not done.
- Task and acceptance criteria: issue #145. PR 1 records every student journey on phone and desktop in `docs/STUDENT_FEATURE_AUDIT.md` and adds cheap tests. Checklist: `docs/reviews/feature-145-student-audit-1.md`.
- Repository / branch / exact commit or PR: `orbitaileadership/Orbit-AI`, branch `feature/145-student-audit-1` from `eec22b8`, which is also the app commit audited.
- Working tree: `.agents/` and `.codex/` are untracked, not part of this work, and were left alone.
- What changed and why (brief): the audit doc, ten test files, the review checklist and this handoff. No app code changed. The audit found 53 unique bugs: 3 P0, 25 P1 and 25 P2.
- Important decisions and their approval source (feature session, AGENTS.md "Features" step 7; the first two are also comments on #145):
  - CHAT-1 (a blank chat ignores the first message) ships first as a hotfix on `feature/145-student-audit-5a`.
  - PR 3 (plugins) goes before PRs 2, 4 and 5, because #146 waits for its privacy fix. Cosmetic P2 bugs on screens #146 replaces are listed, not fixed. PLUGINS-5 is functional but also waits, because #146 replaces that menu. PLUGINS-7 and COURSE-7 (Back leaves Orbit) wait too, because screens have no URLs today and adding them is part of that redesign. PLUGINS-8 is functional and goes to PR 5.
  - CHAT-1, FILES-1, COURSE-1 and TOOLS-1 count as one bug, and so do CHAT-2 and FILES-2.
  - TOOLS-6 is P1, because no data is exposed or changed.
  - CHAT-7 needs its own `needs-human` PR, because it touches login and sign-up.
- Relevant source files / documents / service records: `docs/STUDENT_FEATURE_AUDIT.md` and `docs/reviews/feature-145-student-audit-1.md`. The raw tester reports stay outside the repo because they contain local test passwords.
- Checks actually run and results; distinguish synthetic/local from live (all local, with production and provider variables removed from the shell):
  - `npm run lint`: exit 0.
  - `npm run typecheck`: exit 0.
  - `npm test`: 156 files; 1558 passed, 9 expected failures (`it.fails`, one per known bug), none skipped. The reviewer's first round 2 run had one failure, the Excel test in `lib/files/extract.test.ts`. It passed alone and in a second full run. The error text wasn't kept; it was probably a timeout on a busy machine, and could recur in CI.
  - `npm run build`: exit 0, with one warning about a missing font override for `Google Sans`. The dev server in the same worktree kept running.
  - Audit: local dev server with demo replies and synthetic students. No live model calls.
- Database state: no migration. The audit used the isolated local Supabase project `orbit-ai-large-file-local`, with the firewall rule `Orbit AI local Supabase staging ports` enabled. The document worker was not run.
- Synthetic accounts: `{chat,files,course,plugins,tools}-{a,b}@example.test`. They exist only in that local database, so nothing needs removing from production.
- Release state: not deployed.
- Known risks or unverified behavior:
  - Many clicks were scripted, layout was mostly measured, and failed networks were simulated. The audit doc lists everything not checked, including study modes, "Only use my course material" and the connected computer folder, which no tester was assigned.
  - PLUGINS-1 and PLUGINS-2 were confirmed in code, not by switching accounts in a browser.
  - PLUGINS-3 was seen in the browser, but the reported cause doesn't match the code. Reproduce it in a visible browser before fixing.
- Rollback/recovery: revert the PR. It is docs and tests only.
- Next action and owner:
  - Feature session: confirm PR 1 merged, ship the CHAT-1 hotfix, then PR 3, then PRs 2, 4 and 5. CHAT-7 and CHAT-9 go in a `needs-human` PR.
  - PR 3 should also clear the Orbit Helper pairing (`orbit.folder.v1`, `lib/folder/helper-client.ts`), which the reviewer found is kept in browser storage without a user.
  - Noah: decide the severity of FILES-5 (removed attachments stay stored with no way to see or delete them).
  - Jake: decide whether students need to edit memories (TOOLS-4) or whether delete and add again is enough.
  - When the feature finishes, `docs/CURRENT_STATE.md` should link the audit doc.
- Authorization still needed: Noah or Jake for the login and sign-up PR. None for PR 1.
