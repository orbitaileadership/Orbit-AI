Part of #109

The sidebar New chat label now clears 4.5:1 contrast in every supported theme and enabled state. Only Claude's failing light and dark-hover label colors change; shared brand colors, icons, spacing, shapes and chat behavior retain their existing appearance and behavior.

`app/globals.css` adds label-specific tokens with existing brand fallbacks, and `app/chat/chat-app.tsx` applies them only to the label. `app/chat/sidebar-contrast.test.ts` adds 17 focused regressions covering all resolved themes and rejecting the former failing Claude color pairs.

Validation: lint, typecheck, the full 115-file / 1,042-test suite and production build passed, then were repeated after reviewer PASS. The full suite uses `npm test -- --maxWorkers=2`; escalation resolves existing sandbox symlink/localhost restrictions, and bounded workers avoid initial timing failures. Build retains the existing Google Sans fallback warning.

The student tester found no bugs. An external harness importing the actual components and stylesheet measured 240 rendered cases: five themes, 375×812 and 1280×800, both OS schemes, system/light/dark preferences and default/hover/focus/pressed states. Every case passed; minimum 4.633038386972545. Keyboard activation, phone menu, empty chat, repeat activation and synthetic failure/retry checks passed. Existing isolation tests and anonymous local HTTP checks passed.

Reviewer verdict: **PASS**, with no open defects or HUMAN REVIEW REQUIRED items. Evidence: `docs/reviews/feature-109-sidebar-contrast-1.md` and `docs/reviews/feature-109-sidebar-contrast-1-tester.md`; handoff: `docs/handoffs/2026-12-01-sidebar-contrast.md`.

Limits: rendered UI uses synthetic backend boundaries and fallback fonts. Signed-in staging, production fonts, live shared RLS and live providers were not verified. Disabled Orbit styling/binding is unchanged and source-inspected; an extra runtime busy-state check was incomplete. No migrations, paid calls or privileged code changes. Next step is the prescribed safe auto-merge after required GitHub checks; merge alone does not establish deployment verification.

Rollback: revert this PR's squash commit; no database action needed.

🤖 Generated with Codex
