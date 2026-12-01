PASS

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

### Round 1 — December 1, 2026 — `5b30c7dc2e9c3af385e873e3bcf9de13d202ce79` — PASS

No blocking findings or open student_tester bugs. Implementation is unchanged from `67eab29`: two class-list edits in the existing sidebar control. No human-sensitive source path is touched.

| Item | Evidence |
|---|---|
| 1: exact tokens and both icons | Met. Button gains `text-brand hover:text-brand-strong`; accent span loses its conflicting foreground/fill. Tester measured text/SVG stroke against scoped tokens in all 16 provider/scheme/viewport combinations. |
| 2: geometry, focus and behavior | Met. Diff preserves dimensions, spacing, theme row shape, hover background/rotation and click handler. Tester compared original colour classes on the same DOM, exercised keyboard Tab/Enter and confirmed the existing 2px brand outline, fresh-draft action, repeated clicks and offline behavior. |
| 3: phone/desktop and light/dark | Met for practical legibility and layout. Tester reports all 16 combinations passed without clipping, overflow or browser errors. Reviewer independently viewed Claude light normal/hover and dark hover captures: text and plus are discernible and not hidden. Contrast limitation below is explicitly disclosed. |
| 4: safeguards and error/access scope | Met by the two-line diff and unchanged handlers/server/data paths. Synthetic repeated-click/offline cases create no API writes or paid calls. No claim of live authentication/RLS/provider validation is made. |
| 5: focused scope | Met. Reviewed commit log, full source diff and `git diff --stat main...HEAD`; only the two-line app change and permitted checklist/tester report are present. `git diff --check main...HEAD` passed. No tests mirroring static classes, dependencies, harnesses or temporary artifacts added. |
| 6: checks and loop | Met for review. Actual updater output records all four checks passing; reviewer independently reran lint successfully. Tester report says "No bugs found". Updater follows this PASS with final checks, handoff, PR and safe squash auto-merge; new failures return to the loop. |

Checks: updater `npm run lint` and `npm run typecheck` exit 0; `npm test` **112 files / 986 tests passed** (96.99 seconds); exact `npm run build` exit 0, compiled in 44 seconds, TypeScript completed in 29.7 seconds and **43/43 static pages** generated. The first build's external-node_modules-junction environment failure was resolved by copying the same existing installed dependencies locally; no dependency/config changes. Existing Google Sans fallback warning remains. Reviewer independently ran `npm run lint`: exit 0, no warnings. Browser runner: exit 0, 16 combinations; see [student tester report](feature-new-chat-brand-colour-student-tester.md).

Known palette limitation: existing scoped Claude small-text contrast is light **3.54:1 normal / 4.25:1 hover**, dark **5.33:1 normal / 3.26:1 hover**. Screenshots remain practically legible, but this does not establish universal 4.5:1 or WCAG AA text contrast. The user explicitly requested these existing tokens; changing the palette would exceed this task. Keep this caveat in the handoff/PR.

Safeguards preserved by unchanged server/auth/billing/model/config paths; no HUMAN REVIEW REQUIRED change. Live signed-in staging, real two-account/RLS tests, provider quality and deployment were not tested or claimed. Temporary fixture/scripts/screenshots/logs/results remain outside the repository. This is a safe style change under the updated Agent loop.
