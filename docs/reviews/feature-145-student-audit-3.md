# Feature #145 PR 3 review: plugin and connector privacy and fixes

Verdict: PASS (round 2, 2026-12-21, `ffc9f30`).

## Goal

P0: on a shared or library computer, signing out of Orbit leaves the previous student's installed plugins, personal skills (full text), connector sign-ins (GitHub, Notion, Zotero, Google, Microsoft), connected computer folder and Orbit Helper pairing in browser storage, and the next student to sign in picks them up (an empty new account even copies the plugins and skills into itself). After this PR, an explicit sign-out forgets all of that on the browser, data left by a different or unknown student is never shown to or copied into another account, a failed plugin or skill save says so instead of claiming success, plugin sheets keep opening after Escape, and `/api/plugins/read` answers a malformed file name with a JSON 4xx. Source of truth: issue #145, its comment of 2026-12-19 16:28 (decisions 1–3), and `docs/STUDENT_FEATURE_AUDIT.md` (PLUGINS-1, 2, 3, 4, 6). Engineering acceptance is Noah's; product decisions are Jake's.

## In scope / out of scope

In scope (bugs from `docs/STUDENT_FEATURE_AUDIT.md`):
- **PLUGINS-1 (P0):** `orbit.extensions` (`lib/plugins/state.ts`) survives sign-out, and the "first time on the account" branch copies another student's plugins and personal skills into an empty account.
- **PLUGINS-2 (P0):** browser-stored connector sign-ins with no owner and never cleared: Zotero (`orbit.zotero`), Notion (`orbit.notion`), GitHub (`orbit.github.auth`, the legacy `orbit.github.token` in localStorage and sessionStorage, and the transient `orbit.github.state` / `orbit.github.return`), Google (`orbit.google.tokens` plus the in-memory token map in `lib/connectors/google-drive.ts`), Microsoft/OneDrive/Outlook/Calendar (the MSAL `localStorage` cache in `lib/connectors/onedrive.ts`), the computer folder handle (IndexedDB `orbit-folder`, key `folder`) and its auto-approve setting (`orbit.folder.approval.v1`, `lib/folder/browser-fs.ts`), and the Orbit Helper pairing (`orbit.folder.v1` and the same approval key, `lib/folder/helper-client.ts`).
- **PLUGINS-3 (P1):** after Escape closes a plugin sheet, no sheet opens until reload (`components/plugins-page.tsx` `Sheet`). Cause is not settled; it must be reproduced before it is fixed.
- **PLUGINS-4 (P1):** `put()` in `lib/plugins/state.ts` swallows failed saves, so the change is shown as done and disappears on reload.
- **PLUGINS-6 (P1):** malformed `x-file-name` makes `decodeURIComponent` throw in `app/api/plugins/read/route.ts`, giving an empty 500. The existing `it.fails` in `app/api/plugins/read/route.plugins-audit.test.ts` flips to `it`.
- Unit tests for the above, this review file, the tester report (`docs/reviews/feature-145-student-audit-3-tester.md`), the feature handoff (`docs/handoffs/2026-12-19-student-audit.md`, updated) and the PR description (`docs/reviews/feature-145-student-audit-3-pr.md`).

Out of scope:
- PLUGINS-5, 9, 10, 11 (fixed by #146 PR 4b), PLUGINS-7 (Back button, waits for #146), PLUGINS-8 (PR 5), CHAT-1 (separate hotfix), and every other area's bugs.
- `app/login/actions.ts` (the `signOut` server action), `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `app/auth/callback`. See "Human review needed".
- Server-side storage of plugins and skills (`/api/extensions`, migration 0013): nothing saved to the account is deleted or changed. No migration.
- Other browser keys that are not connector sign-ins or plugin data (appearance, voice choice, sidebar open/closed, quiz/study progress already keyed by user id, upload resume ids). Clearing them is not required; if the updater thinks one is sensitive, it reports it instead of adding it.
- Redesigning the Plugins page or the connector flows, new settings, new dependencies (including `jsdom`, `happy-dom`, Testing Library or Playwright in `package.json`).
- `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` (shared docs; changes go under "Next action" in the handoff).

## Constraints the design must meet

- **No change to "Needs a human" files.** The fix must work without editing `app/login/actions.ts` or anything under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`. Expected shape: one client-side helper clears this browser's plugin and connector data, and every sign-out control calls it before submitting the existing `signOut` action; separately, stored data is tagged with the signed-in user's id and anything with a different or missing owner is dropped (not shown, not copied) when the app loads for a user. **If the updater finds this cannot be done without touching those files, it stops and reports to the feature session instead of editing them.**
- **Every sign-out control is covered:** the account menu (`components/account-menu.tsx`, all three places `chat-app.tsx` renders it), Settings > Account (`components/settings-dialog.tsx`), and the waitlist page's own form (`app/waitlist/page.tsx`, a server component posting straight to `signOut`). If the waitlist form is not changed, the PR must say why owner-tagging alone is enough there (a waitlisted account cannot reach plugins, and the next app user drops mismatched data), and the reviewer will judge it.
- **Decision 1:** only an explicit sign-out clears. A reload, or an expired session followed by the same student signing back in, keeps that student's connections.
- **Decision 2:** existing untagged browser data is dropped once when this ships; plugins and skills already saved to the account come back from `/api/extensions`.
- **In-memory state too.** The server-action redirect is a client-side navigation, so module state survives it. The Google token map, the MSAL client instance and any React state holding a token must not be usable after sign-out (cleared, or a full page load is forced).
- No token, key, skill text or other student content is logged (no `console.*` of stored values).

## Done checklist

Environment note: this cloud container has no `.env.local` and no Supabase, so a real signed-in dev server and a real two-account switch probably can't run here. The vitest environment is `node` and the repo has no DOM test library, and none may be added. Proof is therefore mainly unit tests that stub `localStorage`, `sessionStorage`, `indexedDB` and `fetch` on `globalThis` inside the test file, plus a browser run with mocked routes where it's feasible. Harnesses for that run live in a temporary folder outside the repo and are never committed. Items marked *later* can't be proven here and must be listed as **awaiting validation** in the tester report, handoff and PR description.

1. **Scope.** `git diff --stat main...HEAD` lists only the files needed for the five bugs, their `*.test.ts(x)` files, and the review, tester, handoff and PR-description files. `git diff main...HEAD -- app/login lib/auth proxy.ts app/signup app/auth supabase lib/billing config/economics.ts package.json package-lock.json` is empty. No AGENTS.md `next dev` block churn. *Proof:* reviewer reads the diff stat and every file.
2. **Sign-out clears plugins and skills (PLUGINS-1).** After the clear helper runs, `orbit.extensions` (or its owner-tagged replacement) is gone from localStorage. *Proof:* unit test with a stub storage seeded with plugins and a personal skill.
3. **Sign-out clears every connector and folder key (PLUGINS-2).** After the helper runs, none of these remain: `orbit.zotero`, `orbit.notion`, `orbit.github.auth`, `orbit.github.token` (localStorage and sessionStorage), `orbit.github.state`, `orbit.github.return`, `orbit.google.tokens`, the MSAL cache entries for Orbit's Microsoft client, `orbit.folder.v1`, `orbit.folder.approval.v1`, and the IndexedDB `orbit-folder` `folder` entry. Unrelated keys (for example `orbit.appearance`) remain. *Proof:* unit test seeds all of them plus an unrelated key and asserts exactly which are removed. For MSAL, the test asserts the helper calls the existing clear path (or removes MSAL's keys) using a mocked `@azure/msal-browser`; for IndexedDB, a stubbed `indexedDB` records the delete.
4. **In-memory sign-ins are gone too.** After the helper runs, `googleTokenCached(...)` returns null and `githubAuth()`, `notionSession()`, the Zotero loader and `loadLink()` return null in the same JS session. *Proof:* unit test in the same module instance. If the PR instead forces a full page load on sign-out, the test asserts that and the tester confirms it in the browser run.
5. **Clearing never blocks sign-out.** If storage throws (private mode, quota), IndexedDB fails, or MSAL's import or clear fails or hangs, the existing `signOut` action still runs and the student lands on `/login`. *Proof:* unit test with throwing stubs and a rejecting or never-settling MSAL mock, showing the helper resolves within a bounded time and doesn't throw. Browser check *later*.
6. **Every sign-out control uses it.** The account menu (all `chat-app.tsx` call sites), Settings > Account and the waitlist page clear first, then call the unchanged `signOut` action (or the PR justifies the waitlist case as in "Constraints"). *Proof:* reviewer reads every `signOut` call site from `grep -rn "signOut" app components`. A test of the wrapper's order (clear, then action) if it's a plain function. Browser click-through *later* (needs a signed-in dev server).
7. **Data from another or unknown owner is dropped, not copied (PLUGINS-1, PLUGINS-2, decision 2).** When the app loads for user B and stored plugin, skill or connector data is tagged with user A or has no tag: it isn't shown, isn't sent to `/api/extensions` (the empty-account carry-over doesn't run for it), and is removed. Data tagged with B is kept. *Proof:* unit tests for the load function (or hook logic extracted into a pure function) covering tagged-same, tagged-other and untagged cases, with a `fetch` mock asserting no `PUT /api/extensions` for foreign data. Connector loaders (`githubAuth`, `notionSession`, Zotero, Google tokens, `loadLink`, approval mode, folder handle) get the same three cases.
8. **Reload and same-student sign-in keep connections (decision 1).** Stored data tagged with the current user survives a reload and an expired-session re-login by the same user. *Proof:* covered by the tagged-same cases in item 7. Browser reload check *later*.
9. **Server-saved plugins and skills are untouched.** No code path deletes or overwrites account data in `/api/extensions` because of sign-out or an owner mismatch; after the drop, B's own server list is loaded and shown. *Proof:* reviewer reads the diff; unit test asserts the only `/api/extensions` calls after a mismatch are B's GET.
10. **Failed saves are reported (PLUGINS-4).** When `PUT /api/extensions` rejects (network) or returns non-2xx, the student sees a short error (not "installed"/"saved"), and the shown state matches what the account has (the optimistic change is rolled back, or kept with a clear "not saved" state and a retry). Applies to install, uninstall, enable/disable, create/edit and delete skill. Local-only mode (`ready: false`, migration not run) keeps working without a false error. *Proof:* unit tests with a `fetch` mock returning a network error and a 500 for at least install-plugin and save-skill, asserting the reported failure and the resulting state. Toast/copy and its phone and desktop layout checked in the tester's browser run if feasible, else *later*.
11. **Escape no longer breaks sheets (PLUGINS-3).** The tester first reproduces the bug in a visible browser (headed Chrome is available here; a harness that renders the page's `Sheet` behaviour with mocked routes, outside the repo) and records the actual cause in the tester report. After the fix: open a plugin sheet, press Escape, then open another plugin, a "Soon" plugin and Connections; each opens. Also close with ✕, a backdrop click, then open again. Focus returns to the control that opened the sheet, or at least to the page, not lost. *Proof:* tester report at 375×812 and 1280×800 with the reproduced cause; a unit test only if the cause turns out to be in testable state logic. **If the bug can't be reproduced here,** the fix must not be guessed: the PR leaves PLUGINS-3 open, says so in the handoff and PR description, and the reviewer will accept that rather than an untested change.
12. **`/api/plugins/read` handles a bad name (PLUGINS-6).** `x-file-name: %E0%A4%A` returns a 4xx with a JSON body (for example `400 {"error":"bad_name"}`) or falls back to a safe default name; never a 500. Good names still decode (the accent/emoji test still passes). Signed-out still returns 401 before any parsing. *Proof:* the `it.fails` in `app/api/plugins/read/route.plugins-audit.test.ts` is flipped to `it` and passes; `npm test` shows one fewer expected failure than main.
13. **Empty and error states.** No connections and no plugins after sign-in as a fresh user shows the normal empty Plugins page (no error, no stale "Connected" label for Zotero, GitHub, Notion, Google or Microsoft, and the folder shows as not connected). *Proof:* unit tests from item 7; browser check of the Plugins page with mocked `/api/extensions` if feasible, else *later*.
14. **Another student's data.** A real two-account switch in one browser (A connects and installs, signs out; B signs up or in): B sees none of A's plugins, skills, connector sign-ins, folder or Helper pairing, and B's account receives nothing of A's. Also A signs in again and gets their account plugins and skills back (connectors need reconnecting, per decision 1). *Proof:* item 7 unit tests here. **The real two-account browser run is *later*** (needs Supabase and two synthetic accounts, for example `plugins-a@example.test` / `plugins-b@example.test` on the isolated local stack), and must be listed as awaiting validation.
15. **Signed-out access.** `/api/plugins/read` and `/api/extensions` still return 401 signed out; the clear helper doesn't need a session. *Proof:* existing and new route tests.
16. **Phone (375×812) and desktop (1280×800).** Any new or changed visible text (save-failed message, any sign-out wording) fits at both sizes, uses existing components and tokens, and is short. *Proof:* tester browser run where feasible, else *later*; reviewer reads the diff for tokens and reuse.
17. **Accessibility.** A save-failed message is announced (uses the existing toast/live region). Sheets close with Escape and reopen, are reachable by keyboard and keep visible focus. Sign-out controls stay a single keyboard-reachable button. *Proof:* tester report; reviewer reads the markup.
18. **No secrets or content in logs, tests or docs.** No `console.*` of tokens, keys, skill text or stored values. Tests use obviously fake tokens (for example `test-token`), synthetic emails and ids. *Proof:* reviewer greps the diff for `console.`, `eyJ`, `sk-`, `ghp_`, `secret_`, `service_role` and real-looking emails or UUIDs.
19. **Checks.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass; the count of `it.fails` drops by one (PLUGINS-6) and no new `it.skip` or `it.fails` hides an in-scope bug. *Proof:* reviewer re-runs all four and pastes results.
20. **Release path and records.** PR description says `Part of #145`, lists each bug as fixed, or left open with the reason (PLUGINS-3 if not reproduced), lists every *later* item as awaiting validation, and states that students must reconnect apps and the folder once (decision 2). Handoff updated, with the design choices (tag format, how in-memory state is cleared, waitlist handling) written as decisions. Ends at auto-merge after PASS and required checks, unless the diff touches a "Needs a human" path. *Proof:* reviewer reads the PR description and handoff.

## Safeguards that apply (from AGENTS.md)

- **Server-side secrets:** connector tokens are the student's own third-party tokens kept in their browser by design; this PR only removes them. No provider or Supabase keys move to the client. Tests use fake tokens.
- **No student message content in logs:** no logging of skill text, tokens or stored values (item 18).
- **Ownership and RLS:** the core of this PR on the browser side (items 7, 9, 14). Server routes `/api/extensions` and `/api/plugins/read` keep `requireAppUser` and their user scoping; no server ownership code is loosened.
- **Eligibility and waitlist on the server:** unchanged. The sign-out action and `lib/auth` are not edited.
- **Reserve → call → reconcile:** not touched; no billable calls. `/api/plugins/read` does no model call.
- **No silent model substitution / truthful citations:** not touched. A dropped connector must show as "not connected", not as a silent empty result inside chat tools.
- **Payments disabled:** `config/economics.ts` unchanged.
- **Config in `config/`:** no new limits or flags expected; storage key names stay next to their modules as today.
- **Live model tests:** not allowed by #145. None.

## Human review needed

- Auth and sign-up (`lib/auth`, `proxy.ts`, `app/login` including `app/login/actions.ts`, `app/signup`, `app/auth`): must not change. **HUMAN REVIEW REQUIRED if the diff touches any of them** (and the updater should have stopped and reported first).
- `app/waitlist/page.tsx`: not in the "Needs a human" list, but it is an access page. A small change to route its form through the clear helper is acceptable; anything that changes who sees the waitlist or the redirect logic is **HUMAN REVIEW REQUIRED**.
- Billing and budgets (`lib/billing`, `config/economics.ts`, reserve/settle code): none expected. **HUMAN REVIEW REQUIRED if touched.**
- Database migrations (`supabase/migrations`): none. **HUMAN REVIEW REQUIRED if any appears.**
- Live paid model tests: not allowed. **HUMAN REVIEW REQUIRED if any were made**, and that is also a blocking problem.

**Classification: safe**, as the issue lists PR 3, provided items 1 and 6 hold (no Needs-a-human file changed). The product effect (students reconnect apps after sign-out and once at ship) is already decided on the issue (2026-12-19 16:28).

## Rounds

Round 0 — 2026-12-21: checklist written on `feature/145-student-audit-3` (base `0ed761e`) before any code. Implementation, tester run and checks pending.

Round 1 — 2026-12-21, commit `c2c860e` (base `0ed761e`; origin/main is at `8f471f2` with CHAT-1 #151, merges cleanly per the feature session): **CHANGES_REQUESTED**.

Checks the reviewer ran on `c2c860e`. These are the authoritative results, rerun with provider keys and Supabase variables unset and `LIVE_MODELS=off`:
- `npm run lint`: pass. `npm run typecheck`: pass. `npm run build`: pass.
- `npx vitest run`: 46 failed | 1562 passed | 8 expected fail (1616). All 46 failures are in `app/api/orbit/route.test.ts`. The feature session reran that file the same way: 46 failed / 22 passed.

Disclosure: the reviewer's first runs, listed below, were made before it was warned that this container exports `LIVE_MODELS=on`, real provider keys and production Supabase variables. They include the full vitest suite on this branch and on `0ed761e`. The vitest config doesn't force `LIVE_MODELS` off. Most route tests mock providers, but the reviewer can't prove that no test made a live call during those runs. No dev server was started. Results of those first runs:
- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `npx vitest run`: 46 failed | 1555 passed | 8 expected fail (1609). All 46 failures are in `app/api/orbit/route.test.ts` (`orbit_invalid_plan` instead of `done`). The reviewer ran the same suite on `0ed761e` in a temporary worktree: 46 failed | 1529 passed | 9 expected fail, the same 46 in that file. Pre-existing, not caused by this PR; it must be fixed or explained separately before any PR can claim `npm test` passes.
- `npm run build`: pass (exit 0).
- Protected paths (`app/login lib/auth proxy.ts app/signup app/auth supabase lib/billing config/economics.ts package.json package-lock.json`, and AGENTS.md): no diff.
- Diff grep for `console.`, `eyJ`, `sk-`, `ghp_`, `secret_`, `service_role`, real-looking emails: nothing in code or tests.

Problems (most serious first). Defects:
1. `components/plugins-page.tsx:474-495` — saving became async, but "Create skill"/"Save" stays enabled while the PUT is in flight, so a double click on a slow save creates two personal skills with different ids on the account (tester BUG 1; main made one). New in this branch, and it writes duplicate data to the student's account. Done: while a save is pending the submit button is disabled (and the form ignores a second submit), and a test or the tester shows one PUT and one skill after a double click.
2. `components/plugins-page.tsx:399, 433-435, 497, 512, 518` — Install, Uninstall, Delete and skill Install/Uninstall in the sheets can be sent twice the same way (second disconnect and second toast on plugin Uninstall). Done: each is disabled while its save is pending (one shared `busy` state per sheet is enough).
3. `components/plugins-page.tsx:69` and `:78` — the row "+" for Zotero (and the GitHub/pop-up path when sign-in fails) opens the sheet without awaiting the install save, so a failed save is rolled back silently with no message (tester BUG 2; checklist item 10). Done: the sheet (or a toast) shows `SAVE_FAILED` when that install didn't save.
4. `components/plugins-page.tsx:377` — `onConnected` toasts "X connected" even when the install save failed. The connection is real, so this is minor, but the student isn't told the plugin wasn't installed except by the inline alert. Done: toast only "connected" when the install saved (or wasn't needed); otherwise the inline alert alone, as the other sheet buttons do.
5. `components/plugins-page.tsx:399, 435, 512, 518` — a failed Install/Uninstall in a sheet removes the focused button optimistically and restores it, leaving focus on `<body>` (tester BUG 3; checklist item 17). Done: after a failed save, focus lands on the restored button or on the `SaveFailed` alert (for example `tabIndex={-1}` and focus it), checked by keyboard in the tester run.
6. `docs/reviews/feature-145-student-audit-3-tester.md` — not in the branch. Checklist scope lists it; the tester's report (including the PLUGINS-3 non-reproduction and every *later* item) must be committed with the next round. Handoff and PR description are due at loop step 6.

Suggestions (not blocking):
- Sign-out buttons show no pending state during the up-to-1.5 s clear (`components/account-menu.tsx:67`, `components/settings-dialog.tsx:361`, `components/sign-out-form.tsx`); `useFormStatus` to disable the button would avoid a confused second click.
- A second open tab of the signed-out student keeps its in-memory Google tokens until reload. Not required by the checklist; mention under known limits in the PR description.

Checklist status at `c2c860e`:
1 Scope: met for code (14 files, all in scope; no harnesses, screenshots or new deps; protected paths untouched); tester report missing (problem 6).
2 Plugins/skills cleared: met (`lib/browser-data.test.ts` "removes plugins, skills, every connector sign-in…").
3 Every connector/folder key cleared, unrelated kept: met (same test; MSAL `msal.*` keys and cookie, IndexedDB delete recorded).
4 In-memory sign-ins gone: met ("leaves nothing usable in memory", "drops a Microsoft client already loaded").
5 Clearing never blocks sign-out: met in unit test ("never throws or hangs"); tester confirmed in mocked browser (~1.6 s). Real `/login` redirect: awaiting validation.
6 Every sign-out control: met by reading — the three `chat-app.tsx` AccountMenu call sites go through `components/account-menu.tsx:67` `clearingFirst(signOut)`, Settings `components/settings-dialog.tsx:361`, waitlist `components/sign-out-form.tsx`; `app/login/actions.ts` unchanged; order test "clearingFirst clears, then always runs". The waitlist change only wraps the button and doesn't change who sees the page or the redirect, so no human review is needed for it. Real click-through: awaiting validation.
7 Foreign/untagged data dropped, not copied: met (`lib/plugins/state.test.ts` openExtensions cases with no PUT; `claimBrowserData` cases). `chat-app.tsx` claims before `loadApprovalMode`/`loadFolder`; storage is cleared synchronously so render-time connector reads in `lib/plugins/connect.ts` see the cleared state.
8 Same student keeps data: met ("keeps data saved for the same student").
9 Server-saved data untouched: met (no DELETE/PUT on mismatch; "B's own account list is loaded and shown").
10 Failed saves reported: partly met — `commitChange` rollback and tests for network and 500 are good, tester confirmed most UI paths; not met for the Zotero/pop-up row paths (problem 3).
11 PLUGINS-3: not reproduced by the tester (5 close methods × 4 sheets × both sizes); no guessed fix. Accepted per item 11, provided the tester report, handoff and PR description say it stays open.
12 `/api/plugins/read` bad name: met (400 `bad_name`, `it.fails` flipped, signed-out 401 test; expected fails 9 → 8).
13 Empty states: met in unit tests and tester mocked run.
14 Two-account switch: unit and mocked-browser evidence met; real two-account run awaiting validation.
15 Signed-out access: met (401 test).
16 Phone/desktop: tester mocked run with real Tailwind at 375×812 and 1280×800; copy short; uses `text-danger` token and existing toast.
17 Accessibility: `role="alert"` on the inline message, ~6:1 contrast per tester; not met for focus after a failed save (problem 5).
18 No secrets/content in logs: met.
19 Checks: lint, typecheck, build pass; `npm test` has 46 failures, all pre-existing on main in `app/api/orbit/route.test.ts`; no new `it.skip`/`it.fails`.
20 Records: pending (loop step 6).

Safeguards: server-side secrets met (only removes the student's own browser tokens); no content in logs met; ownership/RLS unchanged on the server and strengthened in the browser; eligibility/waitlist unchanged; reserve → call → reconcile, model substitution, citations, payments, config: not touched; no live model calls.

Human review: the diff touches none of `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `app/auth`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, and makes no paid calls. No HUMAN REVIEW REQUIRED for this round; classification stays **safe**.

Round 2 — 2026-12-21, commit `ffc9f30` (round 2 commit `99aabee`, round 3 commit `ffc9f30`, merge of origin/main `8f471f2` in `e200f6b`; diff checked with `git diff origin/main...HEAD`): **PASS**.

Checks the reviewer ran on `ffc9f30`. Each one was run with every provider key and the Supabase variables unset, and `LIVE_MODELS=off`:
- `npm run lint`: pass. `npm run typecheck`: pass. `npm run build`: pass.
- `npx vitest run`: 46 failed | 1562 passed | 8 expected fail (1616), all 46 in `app/api/orbit/route.test.ts`.
  - Cause: this container also exports `ORBIT_ADAPTIVE_ENABLED=on`. The same run with `ORBIT_ADAPTIVE_ENABLED` also unset gives **160/160 files, 1608 passed | 8 expected fail, 0 failed**.
  - CI (`feedback-checks.yml`, which runs `npm test`) passed on main's last PRs. An open PR, "Pin ORBIT_ADAPTIVE_ENABLED off in Orbit route tests", addresses the container case.
  - Not caused by this branch.
- Expected fails: 9 on main before PR 3, now 8 (PLUGINS-6 flipped). No new `it.skip`/`it.fails`.
- Protected paths (`app/login lib/auth proxy.ts app/signup app/auth supabase lib/billing config/economics.ts package.json package-lock.json AGENTS.md`): no diff against origin/main.
- The diff has no `console.`, tokens or real emails in code or tests.

Round 1 problems:
1. Double Create skill — fixed. `useSheetSave` (`components/plugins-page.tsx`) uses a `running` ref and a `busy` state, and the submit button has `disabled={busy || …}`. Tester round 3: a double Create plus Enter gives 1 PUT and 1 skill.
2. Double sheet actions — fixed. Every sheet button and toggle is `disabled={busy}` and guarded by the ref. Tester: 1 PUT each, and a double-click on Uninstall keeps the sheet open.
3. Zotero "+" and the pop-up failure path — fixed. A `pending` prop hands the row install's result to the sheet, which reports it. The tester ran Zotero (500, abort, offline, slow). The GitHub/pop-up catch path was not run in the harness, which has no sign-in configured. By reading, it uses the same `setPending(saved)`. Awaiting staging.
4. "connected" toast after a failed install — fixed (`onConnected` toasts only when `ok`).
5. Focus after a failed save — fixed. The alert has `tabIndex={-1}` and is focused when `failed` is set. The tester confirmed this after every failure.
6. Tester report — committed in `99aabee`. Round 3 is in the working tree, uncommitted. **The updater must commit it with this file.**

New in rounds 2 and 3, reviewed:
- Sheets ignore Escape and backdrop clicks while saving; ✕ still closes. A save that fails after ✕ toasts `SAVE_FAILED` (`mounted` ref). Three quick Escapes still close the sheet, because Chrome doesn't let a page cancel repeated Escapes. The failure is still toasted, so this is acceptable.
- `SignOutButton` (`components/sign-out-form.tsx`) shows "Signing out…" with `aria-disabled` and `aria-busy`, and ignores clicks while pending. One sign-out call per click, double click or Enter spam. Contrast while pending: 6.05:1 or higher in light and dark. Used by the account menu (new `icon` prop), Settings and the waitlist.
- Checked by reading: the `pending` prop is cleared on every sheet close (`onClose`). `onTry` leaves the Plugins page, which unmounts it, so a stale `pending` can't reach another sheet.

Checklist at `ffc9f30`:
- Items 1–10 and 12–19 are met, with the evidence from round 1 plus the fixes above. Item 19 is met with the `ORBIT_ADAPTIVE_ENABLED` note.
- Item 11 (PLUGINS-3) stays open, not reproduced, with no guessed fix. Accepted.
- Item 20: due at loop step 6. The PR description must say:
  - `Part of #145`;
  - PLUGINS-1, 2, 4 and 6 are fixed, and PLUGINS-3 stays open (not reproduced);
  - students reconnect apps and the folder once (decision 2);
  - a second open tab keeps in-memory Google tokens until it reloads;
  - every item awaiting staging.

Awaiting staging (not verifiable here):
- the real two-account switch;
- the real sign-out redirect through `clearingFirst`;
- the waitlist sign-out with a real session;
- the composer toggle's failure line;
- real third-party sign-ins and the folder handle;
- the GitHub/pop-up failed-sign-in path;
- Android Back for PLUGINS-3;
- a stale second tab.

Safeguards: unchanged from round 1. Every one is met or not touched. No billable or live model calls.

Human review: the diff touches none of `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `app/auth`, `lib/billing`, `config/economics.ts` or `supabase/migrations`, and makes no paid calls. No HUMAN REVIEW REQUIRED. Classification: **safe**, so it goes to auto-merge once required checks pass.
