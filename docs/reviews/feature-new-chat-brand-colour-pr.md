The sidebar New chat label and icon now use the existing brand colour, strengthening on hover. Both icon variants retain their dimensions, spacing, focus outline and existing action.

## Change

Two class-list edits in `app/chat/chat-app.tsx`: add `text-brand hover:text-brand-strong` to the button and remove the accent icon wrapper's opposing fill/foreground. No tokens, CSS, config, handlers, dependencies or data paths changed. Only the app change and required review/tester/handoff/PR documents are included.

## Validation

- Reviewer PASS for `5b30c7d`: [review](https://github.com/orbitaileadership/Orbit-AI/blob/feature/new-chat-brand-colour/docs/reviews/feature-new-chat-brand-colour.md).
- Student tester: no bugs across all 16 provider/light-dark/phone-desktop combinations, including exact computed colours, baseline geometry, keyboard/Enter, repeated and offline clicks, and no overflow, API writes or browser errors. [Report](https://github.com/orbitaileadership/Orbit-AI/blob/feature/new-chat-brand-colour/docs/reviews/feature-new-chat-brand-colour-student-tester.md).
- Final post-PASS `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` PASS: 112 files / 986 tests and 43 static pages.

Temporary browser artifacts stay outside the repository. Existing dependencies were copied locally to resolve the external-worktree Turbopack junction restriction; no packages were added. Existing Google Sans fallback warning remains.

## Limits and release

Existing Claude text contrast is light 3.54:1 normal / 4.25:1 hover and dark 5.33:1 normal / 3.26:1 hover. Captures remain practically legible; this does not claim universal 4.5:1/WCAG AA compliance. Palette changes exceed the requested existing-token scope. Live staging, real auth/RLS and provider output were not tested.

No HUMAN REVIEW REQUIRED paths touched. Safe squash auto-merge will be enabled under AGENTS.md after final checks. No shared database changes or paid calls. Production deployment is not verified.

Rollback: revert the squash commit; no data rollback required.

🤖 Generated with Codex
