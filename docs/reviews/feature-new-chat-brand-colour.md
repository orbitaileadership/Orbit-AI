# New chat brand colour — done checklist

- Branch: `feature/new-chat-brand-colour` (base `25f5930`).
- Round 0: December 1, 2026, before application changes.
- Goal (P2): Make the sidebar New chat label and icon use the existing brand accent, with the stronger brand colour on hover, while preserving the control's layout and behavior.

## Scope

Only the sidebar New chat control in `app/chat/chat-app.tsx`, plus proportional verification and required review/tester/handoff/PR documents. Use existing `app/globals.css` tokens. Do not change tokens, theme configuration, the collapsed-header shortcut, size/spacing/focus styling, routing, dependencies, tooling or unrelated code. Any temporary browser fixtures, scripts, screenshots and logs stay outside the repository and are not committed.

## Done checklist

1. The sidebar button text and both icon variants resolve to `text-brand` normally and `hover:text-brand-strong` on hover. Check the computed text/SVG stroke colours against existing scoped `--brand` / `--brand-strong` values in light and dark modes. The `newChatAccent` span must not retain an opposing `text-on-brand` override or a same-colour fill that hides the icon. Prove with diff inspection and student_tester browser observations for both icon variants.
2. Baseline geometry is preserved: button padding, gap, width, font size, icon dimensions, accent wrapper dimensions, theme row shape and hover transform remain unchanged. Existing hover background, focus-visible outline, accessible name and New chat click action remain usable. Prove with the few-line diff and browser baseline comparison, keyboard focus and activation.
3. Phone (375×812) and desktop (1280×800), light and dark: label/icon are readable, hover resolves to the intended token, no new clipping or horizontal overflow, and the phone sidebar remains usable. Student_tester reports the exact combinations checked and any limitations; browser output remains temporary outside the repository.
4. Scope and safeguards remain intact. Empty/error/offline chat state, signed-out eligibility and another student's data access are unaffected by static colour classes; verify unchanged handlers/server paths in the diff rather than creating unrelated live-account/provider tests. No server/auth/accounting/model/data-flow changes, secrets or student message logs, paid calls, payment activation or new config values.
5. `git diff --stat main...HEAD`, all changed paths and `git diff --check` show only the requested style change, any meaningful focused tests and required documentation; no throwaway harnesses, scripts, screenshot files, logs, temporary configs, dependencies or refactors are committed. Do not add implementation-mirroring tests just for static classes.
6. Updater's `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass with actual results recorded, and the tester has no open feature bugs. Reviewer records the verdict and evidence; after PASS, updater completes final checks, handoff and PR, then enables squash auto-merge for this safe change under updated AGENTS.md. Any new failing check or bug returns to the loop.

## Safeguards and human review

Preserve server-only secrets/provider calls, eligibility/early-access/ownership/RLS, atomic reserve → call → reconcile, budget limits, truthful context/citations/completion states, and disabled payments. Model IDs/prices/allowances/limits/flags remain in existing `config/`; only existing design tokens are reused. Use synthetic data only.

No human-sensitive source change is expected. Auth/sign-up/eligibility, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations` or live paid-provider changes are **HUMAN REVIEW REQUIRED** and outside this task.

## Rounds

No implementation review yet.
