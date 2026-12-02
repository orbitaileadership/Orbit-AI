# Feature #109 review — sidebar New chat contrast

Verdict: PASS.

## Goal and scope

P1: make the sidebar New chat label readable at a measured minimum 4.5:1 contrast in every supported theme while preserving its current appearance. Engineering acceptance: Noah; product acceptance: Jake. Approved scope: [feature #109](https://github.com/orbitaileadership/Orbit-AI/issues/109).

In scope: one minimal button-scoped color correction using the existing CSS token system, focused contrast regression coverage, rendered browser checks, tester report, review, feature handoff and PR description.

Out of scope: other controls or labels, icon/layout/type changes, shared brand recoloring without necessity, chat creation behavior, Orbit routing/collaboration, authentication, data access, accounting, payments, dependencies, tooling, refactors, migrations and paid provider calls. Temporary testing artifacts remain outside the repository.

## Done checklist

1. The production diff changes only the sidebar label colors needed for compliance, reuses `app/globals.css` tokens, and preserves existing passing colors unless a scoped solution requires otherwise. Prove by reviewing the complete diff and focused regression coverage; no unrelated files or temporary harnesses enter the PR.
2. Rendered enabled label/background pairs measure **at least 4.5:1 using unrounded values** for ChatGPT, Claude, Gemini, Grok and Orbit, in default, hover, keyboard-focus and pressed states. Prove with browser computed styles and recorded foreground/background values and measured ratios; static intake calculations alone are insufficient. Allow transitions to settle before recording stable state values and inspect any changed transition behavior.
3. Explicit light and dark preferences override opposite OS preferences; system mode follows both OS light and dark. Prove the theme/preference/OS matrix in a rendered browser, including theme switching. Regression coverage exercises the actual CSS cascade or clearly identifies its static limits.
4. At 375×812 and 1280×800 the actual sidebar label is visible, retains its size, spacing, shape and icon treatment, and causes no horizontal overflow. Phone sidebar open/close and theme switching retain the compliant label. Prove by student tester browser checks at both sizes.
5. The label remains named New chat, is keyboard reachable with visible focus, and keyboard/click activation opens an empty chat. Test the normal flow, starting from an existing synthetic chat as well as an empty chat; record double activation or repeated taps as relevant. Existing disabled behavior is preserved and reported separately from enabled contrast acceptance.
6. A synthetic network failure retains the existing clear failure/recovery behavior; signed-out navigation/API use does not expose data; attempts by synthetic user B to access synthetic user A's chat remain denied. Prove with focused existing route/unit coverage plus local browser checks where feasible. Explicitly distinguish mocked UI evidence from actual session/access-boundary evidence and disclose any unavailable environment checks.
7. Focused regression tests fail for the former Claude light/default, light/hover and dark/hover combinations and pass for the corrected values, while guarding all supported resolved themes and enabled states. Test expected contrast against the 4.5 threshold without rounding failures upward, and record actual ratios.
8. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass. Record actual commands/results and exact limitations. Student tester reports no open bugs; reviewer inspects all changed files, test evidence and safeguards before PASS.
9. The feature handoff and PR description accurately state checks, local versus live limitations, rollback and next owner/action. The PR includes `Part of #109` and follows the safe auto-merge path after reviewer PASS and required checks, unless a real human-review trigger is introduced. After merge, the coordinator updates the issue checklist and closes the completed feature.

## Safeguards and human review

Keep secrets/provider calls server-side and student content out of logs; use synthetic data. Preserve current server eligibility/early-access rules, ownership/RLS, atomic reserve → call → reconcile (including retries), disclosed context/history, explicit incomplete states, truthful citations, and disabled payments. No silent model substitution. Model IDs/prices/limits/flags remain in their existing `config/` sources. These paths are expected to remain untouched; prove by diff inspection and relevant existing tests rather than claiming new live validation.

Human review needed: none expected for the approved CSS-only production change. Any changes to auth/sign-up/eligibility (`lib/auth`, `proxy.ts`, login/signup), billing/budgets/reservation code (`lib/billing`, `config/economics.ts`), `supabase/migrations`, or paid live-provider calls require **HUMAN REVIEW REQUIRED** naming the affected files, and the `needs-human` release path. No shared migrations or paid calls are authorized.

## Rounds

Round 0 — 2026-12-01: checklist written before application changes on `feature/109-sidebar-contrast-1`; implementation and validation pending.

### Round 1 — 2026-12-01

**PASS** — reviewed implementation commit `d7ee556d9249b9dbd82c0b6e137bd63075d582c7` against fresh `origin/main` (`8872c28`). Local `main` belongs to a different, older checkout and was not used as the scope baseline.

- **1 — Met:** independently inspected every production/test change: one label-only span, five CSS token lines, and one focused 64-line regression file. Existing brand colors, icons, handlers, dimensions and Orbit component are untouched. No dependencies, privileged code or temporary harness files enter the implementation commit.
- **2–3 — Met:** inspected the student's report and external `matrix.mjs`, `main.tsx` and `matrix.json`. The harness imports actual ChatApp/OrbitChat components and actual styling; CDP exercises media queries and real pseudo selectors. Independently parsed all 240 recorded rows: zero below 4.5; minimum 4.633038386972545. Report records actual foreground/background pairs, OS override results and transition settling. The static test intentionally does not claim to prove the browser cascade.
- **4 — Met:** tester's actual component browser matrix and inspected screenshots cover 375×812 and 1280×800, five themes, 15px labels, unchanged shape/padding/icon treatment, visible phone menus and no horizontal overflow. Temporary harness and screenshots remain outside the repository.
- **5 — Met:** tester records real Tab/Enter activation with visible solid focus, empty-chat/repeated activation and phone closure checks; synthetic failed-send/retry also clears to an empty transcript after New chat. Existing disabled Orbit appearance/behavior is separately checked by source inspection: unchanged button classes, disabled binding and opacity. A live busy-state check was not completed; it is disclosed, excluded from enabled contrast acceptance and does not block this label-only change.
- **6 — Met with disclosed environment limits:** synthetic failure/retry UI passed; 82 existing route/page tests cover foreign ownership, anonymous denial, missing records and failures. Actual local Next anonymous requests returned the public landing and 401 for conversation/Orbit APIs. No claim of authenticated staging or shared-database RLS validation; those code paths are unchanged.
- **7 — Met:** inspected all 17 focused static tests, including unrounded contrast assertions across the resolved themes, former failing Claude pairs and label scoping/fallback wiring. Actual rendered evidence supplies cascade/state coverage.
- **8 — Met:** updater reports all four required checks passed on this implementation: `npm run lint` (exit 0), `npm run typecheck` (exit 0), `npm test -- --maxWorkers=2` (115 files / 1,042 tests, exit 0, 121.45s), `npm run build` (exit 0; compiled 48s, TypeScript 25.8s, 43 pages). Initial restricted-sandbox EPERM/EACCES and timing failures were resolved by the escalated bounded-worker rerun without code changes; a stalled sandbox build was cancelled before the successful escalated build. Build emitted an existing Google Sans fallback warning. These command results are updater-supplied completion evidence, not reviewer reruns. Independently ran `git diff --check` and `git diff --check origin/main...HEAD`, both clean. Avoided duplicate heavy checks while updater jobs ran. Student tester report says **No bugs found**.
- **9 — Release follow-through:** approved for updater to write the feature handoff/PR description with the stated local-only limits, rerun the required post-PASS checks, and use safe auto-merge. Coordinator must confirm merge, tick the issue and close the feature. This review does not claim those later release actions or a deployment already occurred.

Safeguard review: no auth/eligibility, data ownership/RLS, billing/reservation, context/history, provider, payment or migration code changed. No secrets, student data, provider calls, config changes or shared state docs added. No HUMAN REVIEW REQUIRED trigger; the prescribed safe release path applies.

Evidence: [student tester report](feature-109-sidebar-contrast-1-tester.md). Independent reviewer inspection of external raw matrix confirms the report's 240 cases, minimum ratio and zero runtime exception entries. Full heavy checks were not independently repeated; final post-PASS checks remain updater's required next action.

Open defects: none. Known limits: synthetic local component/API evidence; no signed-in staging, production fonts, live providers or live shared RLS certification. These limits are proportionate to the scoped CSS change and must remain visible in the handoff/PR.
