# Gemini retired models

- Date / owner: 2026-12-03 / Codex
- Status: awaiting review
- Task and acceptance criteria: Disable the four Gemini API model IDs Google reports unavailable to new keys, and keep unavailable models out of selectable menus.
- Repository / branch / exact commit or PR: Orbit AI / `fix/gemini-retired-models` / pending push and PR
- Working tree: this handoff is the only pending change
- What changed and why (brief): `google-gemini-4-argon`, `google-2-5-pro`, `google-2-5-flash`, and `google-2-5-flash-lite` are disabled in `config/models.ts`; Gemini 4 Argon is removed from its main menu entry list. Historical model definitions remain for saved references.
- Important decisions and their approval source: Preserve model IDs and stored-message compatibility while preventing new selection; branch change supplied by user.
- Relevant source files / documents / service records: `config/models.ts`, `config/models.test.ts`; retired-model availability was checked with Google's free `countTokens` endpoint as recorded in the commit message.
- Checks actually run and results; distinguish synthetic/local from live: `npm test -- config/models.test.ts` passed (2 tests); targeted ESLint for `config/models.ts` and `config/models.test.ts` passed. No live provider calls run in this task.
- Database state: no migration or database change
- Release state: not deployed; PR pending
- Known risks or unverified behavior: No live generation call was made; existing saved chats may still display historical model IDs.
- Rollback/recovery: Revert the config changes to re-enable the four choices if Google restores access for new keys.
- Next action and owner: Push branch and open PR to `main`; repository reviewer to review.
- Authorization still needed: Merge/release approval is separate; do not merge this PR.
