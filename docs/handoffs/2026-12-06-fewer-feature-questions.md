# Handoff: feature sessions ask fewer questions

- **Date:** 2026-12-06
- **Goal:** Stop the `/feature` dispatcher and feature sessions from asking Noah about choices they can make themselves.
- **Changed:** `.claude/skills/feature/SKILL.md` (no clarifying questions, no "Start it?" unless a PR is risky or overlaps an open feature, no live-test question), `AGENTS.md` ("Features" step 7 is now "Decide, don't ask"), `.claude/agents/updater.md`, `docs/DECISIONS.md`.
- **Why:** The first test feature (#127) stopped twice for design choices (icon vs label colour, Claude-theme contrast) that the rules already answer.
- **Checks:** Documentation only; checked edits and cross-references with `git diff`.
- **Risks:** Sessions may pick an option Noah would not have; each decision is written on the issue so it can be overruled.
- **Next action:** Watch the next `/feature` run. Owner: Noah.
