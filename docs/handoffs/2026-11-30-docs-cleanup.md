# Task handoff — docs folder cleanup

- Date / owner: November 30, 2026 / Noah
- Status: awaiting review
- Task and acceptance criteria: keep only the documents agents and people still need; no broken links in what remains.
- Repository / branch / exact commit or PR: orbitaileadership/Orbit-AI, `feature/docs-cleanup`
- Working tree: clean
- What changed and why (brief): removed 61 old handoffs (Oct 19 – Nov 14) and 11 finished or replaced documents (four old course plans, two feedback-automation docs replaced by the `.codex/agents` loop, two repository-migration notes, the large-file rollout plan, the unapproved Orbit files/tools plan, the old logo URL list). Links to them were removed or now point to Git history.
- Important decisions and their approval source: Noah asked to keep only what is truly necessary and chose to delete old handoffs, keeping `TEMPLATE.md`.
- Relevant source files / documents / service records: `docs/CURRENT_STATE.md`, `docs/PROJECT_INDEX.md`, `docs/DECISIONS.md`, `docs/COURSE_WORKSPACE.md`
- Checks actually run and results; distinguish synthetic/local from live: searched the repository for references to every removed file; checked that every Markdown link in `docs/` and `AGENTS.md` points to an existing file. Documentation only; no code changed.
- Database state: none
- Release state: not deployed
- Known risks or unverified behavior: `scripts/feedback/` and its `npm run feedback*` scripts still exist without their docs.
- Rollback/recovery: `git revert` this commit, or `git log --all -- docs/<file>` to recover a single file.
- Next action and owner: Noah reviews and merges the PR.
- Authorization still needed: merge.
