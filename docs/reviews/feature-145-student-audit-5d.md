# Review — feature/145-student-audit-5d (CHAT-7 and CHAT-9, part of #145)

Branch `feature/145-student-audit-5d`, from `origin/main` at `154b000`. Worktree `/home/user/orbit-145-5d`.
Sources: `docs/STUDENT_FEATURE_AUDIT.md` (CHAT-7, CHAT-9 and the "Account and access" table), `docs/handoffs/2026-12-19-student-audit.md`, issue #145, open PR #159 (#146 PR 11).

**Classification: RISKY. HUMAN REVIEW REQUIRED** (login and sign-up pages are under "Needs a human" in `docs/code_review.md`). The PR gets `needs-human`, no auto-merge.

## Goal

A student who loses the connection while signing in or signing up sees a plain message and keeps what they typed, instead of Next's "This page couldn't load" screen and an empty form after reload (CHAT-7); and on sign-up, an error about the wrong school's email clears as soon as they pick a different school, and they don't have to retype both passwords after every error (CHAT-9). Priority **P1**: sign-in and sign-up still work on a good connection, but these break the first journey on a flaky phone connection and show stale, wrong advice.

## What the code does today (read on `154b000`)

- `app/login/login-form.tsx:9` and `app/signup/signup-form.tsx:10` pass the server actions straight to `useActionState`. When the action's request fails (offline, dropped), Next rejects the action promise (`node_modules/next/dist/client/components/router-reducer/reducers/server-action-reducer.js:84-97`), React throws it to the nearest error boundary, and there is no `app/error.tsx`, so Next's default "This page couldn't load" screen replaces the page.
- The same reducer (lines 241-263) **rejects the action promise with a redirect error when the action calls `redirect()`**. A successful sign-in, a verified code and a sign-up with confirmation off all end in `redirect("/")` (`app/login/actions.ts:28,61`, `app/signup/actions.ts:35,59`). Any try/catch around the action must let that error through (`unstable_rethrow` from `next/navigation`, which Next 16 exports on the client), or successful sign-in silently stops working.
- React 19 resets a form whose `action` is a function after each action finishes. That is why both password boxes empty after every error; the email survives only because `defaultValue={state.email}` and `key={state.email}` put it back.
- `app/signup/registration-form.tsx` keeps one `SignUpForm` for every school on purpose (comment at line 34), so typed values survive a school change. The action state, including `error`, also survives, so "Use your Western University email (@uwo.ca), or pick a different school." stays after picking Other school.
- `lib/courses/network.ts` already has `unreachableMessage()` ("Orbit couldn't be reached. Check your connection, then try again." / "You're offline. Reconnect, then try again."). Reuse it (called with no `result`, because the outcome is uncertain, see item 4).

## Decision: the password boxes

**Sign-up keeps both password boxes after any error on the details step. Sign-in keeps the password after a connection failure, but still clears it after the server rejects the sign-in (as today).** The passwords only ever stay in the open page's inputs.

Why this is the safer choice:
- The real password risks are a password leaving the page in a new way: echoed back from the server, put in the action state or the rendered HTML, written to `sessionStorage`/`localStorage`, put in a URL, or logged. Keeping the value in a `type="password"` input on the page the student is already looking at adds none of those; the value was already there before they pressed submit. These remain forbidden (item 7).
- Sign-up: the common pattern keeps what was typed after a validation error. Clearing both boxes after an unrelated email or school error makes the student invent and retype a password twice, which pushes them towards shorter or reused passwords.
- Sign-in: after "Email or password is incorrect." the password is known to be wrong. Clearing it is the standard sign-in pattern, makes each retry a deliberate new attempt, and is today's behaviour, so it needs no change. After a connection failure nothing was checked, so clearing it is pure friction; it stays.
- Not done: no saving anything to survive a reload. The fix removes the need to reload.

If Noah or Jake prefer clearing passwords everywhere, that is a smaller change (drop the keep-passwords part) and can be overruled in review.

## In scope

- `app/login/login-form.tsx`, `app/signup/signup-form.tsx`: catch a failed action request on every intent (sign in, sign up, verify, resend, back), show the connection message in the existing `FormAlert`, keep the current step and the typed values, and rethrow Next's redirect and other navigation errors.
- `app/signup/registration-form.tsx` (and/or `signup-form.tsx`): clear the shown error when the school changes.
- Keeping the password boxes as decided above.
- If a shared helper is needed (for example "run this action, turn a failed request into a state with an error, rethrow navigation errors"), one small function in an existing client-safe file (`components/auth-ui.tsx` or `lib/courses/network.ts` next to `unreachableMessage`) or one new small file under `components/`. Not under `lib/auth/`.
- Tests (`*.test.ts(x)`), this review file, the tester report (`docs/reviews/feature-145-student-audit-5d-tester.md`), the feature handoff (`docs/handoffs/2026-12-19-student-audit.md`), the PR description (`docs/reviews/feature-145-student-audit-5d-pr.md`), and marking CHAT-7 and CHAT-9 fixed in `docs/STUDENT_FEATURE_AUDIT.md` (bug entries and the "Account and access" table).

## Out of scope

- `app/*/actions.ts`, `lib/auth/**`, `config/institutions.ts`, `proxy.ts`, `app/auth/**`, `lib/supabase/**`, eligibility, school-email and waitlist rules, server error wording. **CHAT-7 does not need an `actions.ts` change**: the failure is a rejected client-side promise, which only the client can catch. If the updater finds otherwise, stop and report it; do not edit an action without the feature session agreeing and saying so in the PR.
- Any client-side copy of eligibility rules (no checking the email against the school in the browser). The server stays the source of truth.
- `app/reset/reset-form.tsx` has the same failure pattern but is not in the audit; note it in the handoff "Next action" instead of fixing it here.
- A timeout for a request that never answers (the button stays on "Signing in…" until the browser gives up). Not in the audit.
- An `app/error.tsx` or any other app-wide error page.
- #159's restyle (layout, copy, 16px, tap targets, backdrop). Don't redo or undo any of it.
- `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`. No new dependencies.

## Sequencing with #159

- #159 changes the same three files and adds `app/login/login-form.test.tsx`, `app/signup/registration-form.test.tsx` and `components/auth-ui.test.tsx`, which mock `useActionState`. 5d keeps its changes small and in different lines where it can.
- The PR is opened only after #159 has merged. Before opening it, the updater merges the then-current `origin/main` into this branch, re-runs all four checks, and the student-tester re-runs items 1-6 on the merged code. The reviewer reviews the merged diff (`git diff main...HEAD`) in a final round.
- #159's tests must still pass. If one has to change because 5d changes behaviour it pins (for example how `useActionState` is called), the change is the minimum needed and is listed in the PR description.

## Done checklist

Proof sources: **unit** = vitest in node (pure helpers or `renderToStaticMarkup`), no DOM library; **harness** = the student-tester's Vite + Playwright harness outside the repo, mounting the real `LoginForm`, `RegistrationForm`/`SignUpForm` and `components/auth-ui.tsx` with real Tailwind and `app/globals.css`, React 19.2.8, and stubbed server actions, at 375×812 and 1280×800, light and dark; **diff** = `git diff main...HEAD`. Anything needing a real Next server action round trip or real Supabase auth is **awaiting staging**, not met.

### CHAT-7: connection lost on submit

1. **Sign-in keeps the page.** With email and password typed, a sign-in whose request fails shows the connection message in the form's alert; the page is not replaced; the email and the password are still in their boxes; the button is enabled again and reads "Sign in".
   Proof: unit test of the catch path (a stubbed action that rejects with a `TypeError("Failed to fetch")` returns a state with the current step, the typed email and the `unreachableMessage()` error); harness at both sizes with the stub rejecting.
2. **Sign-up keeps the page.** Same for sign-up at a listed school and at Other school: the message shows, the picked school, email and both passwords stay, the button reads "Create account" and works again.
   Proof: unit test; harness at both sizes.
3. **Code steps too.** A failed request on Verify, Send a new code, Back and Change email (login and sign-up code steps) shows the message, stays on the same step with the same email and keeps a typed code.
   Proof: unit test per intent or one test over all intents; harness for at least Verify on each form.
4. **Message is plain and honest.** It is `unreachableMessage()` from `lib/courses/network.ts` with no `result` (offline: "You're offline. Reconnect, then try again."; otherwise "Orbit couldn't be reached. Check your connection, then try again."). It must not say nothing was sent or saved: the request may have reached the server (for sign-up, an account and a code email may exist). No browser text ("Failed to fetch") and no stack text reaches the page.
   Proof: unit test asserting the exact strings for `navigator.onLine` false and true; harness screenshot text; review of the diff for any new wording.
5. **Retry works.** After the failure, restoring the stub and submitting again calls the action once with the same fields and shows its result (an error from the server, or the code step). No duplicate call per click; buttons stay disabled while pending.
   Proof: harness (count stub calls); unit test that the wrapper calls the action once per submit.
6. **Successful sign-in and sign-up still navigate.** A redirect thrown by the action (a real `redirect("/")` error from `next/navigation`, and `notFound()`'s error) is rethrown, not turned into the connection message. Server-returned error states pass through unchanged.
   Proof: unit test calling the wrapper with an action that throws a genuine `redirect("/")` error and asserting it rejects with that error (`isRedirectError`/digest check); unit test that a returned `{ error }` state passes through. Real navigation after a real sign-in: **awaiting staging** (no Next server or Supabase here); the tester also checks it in the harness only if the harness can emulate a redirect, otherwise marks it not verifiable.

### CHAT-9 and password boxes

7. **Passwords never leave the page in a new way.** No password (or confirm) value appears in action state, `SignUpState`/`SignInState`, rendered HTML from the server, `sessionStorage`, `localStorage`, cookies, the URL, or any `console` call. The diff adds no logging of form values (email, password or code).
   Proof: diff (no `actions.ts` change, no storage or console calls added); unit test that the failure state has only `step`, `email`, `error`/`message`; harness checks both storages and the URL are empty of the typed password after each error.
8. **Sign-up keeps both password boxes after an error.** After each server-returned details-step error (wrong school email, email not allowed, too-short password, passwords don't match, account already exists) and after a connection failure, both password boxes still hold what was typed, and the email still holds what was typed.
   Proof: harness at both sizes, stub returning each error string the real action returns.
9. **Sign-in password rule.** After a server-returned sign-in error ("Email or password is incorrect.", "Enter your password.", not-allowed email) the password box is empty and the email is kept, as on `main`. After a connection failure the password is kept (item 1).
   Proof: harness at both sizes.
10. **School change clears the old error.** Pick Western, submit a non-`@uwo.ca` email (stub returns the server's "Use your Western University email…" error), then pick Other school: no error is shown. The same from Other school to a listed school, and between two listed schools. The typed email and both passwords stay. The error does not come back if the student picks the first school again; the next submit shows whatever the server returns then.
    Proof: harness at both sizes; unit test of any pure helper used to decide whether to show the error.
11. **Server still decides.** After switching school, submitting the same wrong email to another listed school still shows the server's error for that school; Other school with an allowed email reaches the code step. No eligibility or domain check was added in the browser.
    Proof: harness (stub mirrors the real action's rules for these inputs); diff shows no use of `isAllowedEmail`, `emailFitsInstitution` or domain matching in client files; `app/signup/actions.test.ts` and `app/login/actions.test.ts` pass unchanged.
12. **Code step unaffected by school change.** On the sign-up code step, picking another school doesn't reset to the details step or lose the email; a "We sent a code" status message stays. Whether a code-step error clears on a school change is the updater's choice; the tester records what happens.
    Proof: harness.

### Every PR

13. **Phone and desktop.** Items 1, 2, 8, 9 and 10 at 375×812 and 1280×800, light and dark: the alert is fully visible without sideways scroll (`scrollWidth` equals viewport width), and no layout from #159 changes.
    Proof: harness, tester report.
14. **Accessibility.** The connection message is in the existing `FormAlert` (`role="alert"`), so it is announced; every field keeps its label; after a failure the form works by keyboard (Tab to the button, Enter resubmits) and focus is not lost to `<body>`; the cleared school error leaves no empty alert box. Text contrast at least 4.5:1 in light and dark (existing danger tokens; no new colours).
    Proof: harness (accessible name and role query, keyboard run, `document.activeElement` after failure, computed contrast); diff shows no arbitrary colours.
15. **Signed-out and another student's data.** Both pages are only reached signed out; nothing here reads or writes user data. `/login` and `/signup` still redirect an eligible signed-in student to `/`.
    Proof: diff shows `app/login/page.tsx`, `app/signup/page.tsx` unchanged (beyond what #159 merged) and no route, RLS or server file; existing page tests pass. Real redirect with a real session: awaiting staging.
16. **Normal flow unchanged.** Field names, types, `required`, `minLength`, `autoComplete`, hidden `institution`/`email` inputs and `intent` values are the same as `main` (after #159).
    Proof: #159's form-contract tests (`app/login/login-form.test.tsx`, `app/signup/registration-form.test.tsx`) pass after the merge; harness happy path reaches the code step on both forms.
17. **Scope and size.** Only the files listed under In scope. No new dependencies; no harness, screenshots, scripts, logs or configs committed; no `actions.ts`, `lib/auth`, `config/`, `proxy.ts`, `app/auth` or migration file.
    Proof: `git diff --stat main...HEAD`; `git diff main...HEAD -- package.json package-lock.json` empty.
18. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, run by the reviewer with the env scrubbed (see the session's command prefix, `LIVE_MODELS=off`) and results pasted here, both before and after the merge with main containing #159.
19. **Docs.** CHAT-7 and CHAT-9 marked fixed in `docs/STUDENT_FEATURE_AUDIT.md` (entries and "Account and access" table), with "real server action failure and real Supabase awaiting staging". The handoff records the password decision, the reset-form follow-up and what's awaiting staging.
    Proof: diff.

## Safeguards

- **Secrets server-side:** no client file gains env access; the actions stay server-only.
- **No student content in logs:** no `console` call with form values or the caught error's request body (item 7).
- **Eligibility, early access, ownership, RLS on the server:** unchanged; no action, `lib/auth`, `proxy.ts` or `config/institutions.ts` edit (items 11, 15, 17).
- **Reserve → call → reconcile:** not touched; no model calls on these pages.
- **No silent substitution, truthful states:** the connection message must not claim the request did nothing (item 4); a redirect must not be shown as a failure, and a failure must not be shown as success (item 6).
- **Payments disabled:** untouched.
- **Config in `config/`:** no new limits or flags; the message comes from the existing helper.
- **Design tokens, 4.5:1 contrast:** reuse `FormAlert`; no new colours (item 14).
- **Live model tests:** not allowed on #145. No live calls, no dev server against the container's credentials, no real accounts.

## Human review needed

**HUMAN REVIEW REQUIRED** for every changed file under `app/login/` and `app/signup/` (login and sign-up pages), and `components/auth-ui.tsx` if it changes. A **second-model review is needed before merge** (AGENTS.md: auth changes). What the human should check:
- The redirect after a successful sign-in, code verify and confirmation-off sign-up still happens (item 6). This is the one way this change could lock students out, and it can only be proven on staging.
- The password decision above.
- No server, eligibility or waitlist logic changed.
- Awaiting staging: a real server action request failing (offline, dropped mid-request, including a request that reached the server), and real Supabase sign-in, sign-up and code steps after the change.

No billing, migrations or live paid model calls are involved.

## Rounds

<!-- Append each round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-21 — commit `33c3aa9` — **CHANGES_REQUESTED**

**Verdict: CHANGES_REQUESTED.** **HUMAN REVIEW REQUIRED** in every case for `app/login/login-form.tsx` and `app/signup/signup-form.tsx` (login and sign-up pages), plus a second-model review before merge. `components/auth-action.ts` is new and used only by those two forms, so it falls under the same review.

**Checks run by the reviewer at `33c3aa9`** (env scrubbed, `LIVE_MODELS=off`), against `origin/main` `154b000`, before #159:
- `npm run lint`: exit 0. `npm run typecheck`: exit 0.
- `npx vitest run components/auth-action.test.ts app/login app/signup`: 3 files, 29 passed.
- `npm test`: 176 files, 1779 passed, 3 expected fail.
- `npm run build`: exit 0.

**Scope:** `git diff --stat origin/main...HEAD` lists `app/login/login-form.tsx`, `app/signup/signup-form.tsx`, `components/auth-action.ts` (new), `components/auth-action.test.ts` (new) and this review file. The tester report is untracked. Nothing changed in `actions.ts`, `lib/auth`, `config/`, `proxy.ts`, `app/auth`, `package*.json` or migrations. No harness files are in the repo. The scope is fine.

**Required changes (most serious first):**

1. `app/signup/signup-form.tsx:27` and `:49`, `app/login/login-form.tsx:23` and `:44` — the password shows in plain text in the "Verification code" box, and is sent again as `code` (tester Bug 1, blocker). The cause: `submitWithoutReset` stops React's form reset. Both steps render an unkeyed `<form>` at the same position, so React reuses the password `<input>` as the code input and keeps its value. Done looks like this: each step mounts fresh inputs, for example a distinct `key` on each step's `<form>` (`key="verify"` / `key="details"`, and `key="credentials"` on login). On reaching the code step from sign-up, and from an unverified sign-in, the code box is empty and of type text. Verify sends only what the student typed as `code`.
2. Same lines — "Back" (login) and "Change email" (sign-up) put the typed code into the password box (tester Bug 2, major). The cause is the same. Done looks like this: after Back or Change email, the password and confirm boxes are empty, as on `main`. The fix for problem 1 should fix this too.
3. **A regression test for both bugs is required.**
   - Unit (node, no DOM): call `LoginForm` and `SignUpForm` as functions, or with `renderToStaticMarkup` and the same `useActionState`/`useState` mocking as #159's form tests. Assert that the root element of each step has a non-null key that differs from the other step's key. If the fix keys the `Field`s instead, assert those keys. The test must fail at `33c3aa9` and pass after the fix. State this in the PR description.
   - Harness: the tester re-runs Bug 1 and Bug 2 on both forms at 375×812 and 1280×800. Check the code box is empty on arrival, the password boxes are empty after Back/Change email, and the `code` sent on Verify equals only the typed code. Add one sweep: no input other than `type="password"` ever holds the typed password, at any step. Re-run items 1–3 and 7–10, because keying changes what is kept on step changes.

**Not blocking (suggestions):**
- `app/login/login-form.tsx:11-14` — `clearPassword` writes to the DOM from inside the action, before React commits. It works, and the tester confirmed item 9. A remount (for example a `key` on the password `Field` that changes with each answered state) would avoid touching the DOM directly. This is optional.
- `components/auth-action.test.ts:3` imports Next's internal `next/dist/client/components/redirect-error`. That is acceptable in a test. If it breaks on a Next upgrade, the `digest` assertion alone is enough.
- Tester item 14: when the same failure happens twice, the alert text is identical and may not be read out again. This is pre-existing in style and does not block. With the step forms keyed, the code box's `autoFocus` should start working. The tester records whether it does.

**Checklist status at `33c3aa9`:**
- 1–6: met in the harness (6 is harness only; real navigation is awaiting staging).
- 7: not met, because the password shows on screen in a code box and is re-sent as `code` (problem 1). Storage, URL, cookies, server state and console are clean.
- 8: met.
- 9: met, but Bug 2 refills the password box after Back.
- 10–13: met.
- 14: mostly met. Focus loss while pending and the code-box `autoFocus` are pre-existing.
- 15: met (diff).
- 16: not met, because the happy path reaches the code step with Bug 1.
- 17: met.
- 18: met before #159. It must be re-run after merging `origin/main` with #159.
- 19: not done yet, as planned.

**Safeguards:** no client env access added. No logging was added: there are no `console` calls in the diff. Eligibility stays on the server, and no domain check was added on the client. No billing or model calls. Payments are untouched. The message reuses `unreachableMessage()` without claiming that nothing was sent. `unstable_rethrow` keeps redirects working (unit test plus harness). The open problem is the clear-text password in the code box (problem 1).

### Round 2 — 2026-12-21 — commit `a414868` — **PASS pending items 18 and 19 (post-#159 merge and docs)**

**Verdict: PASS for items 1–17 and the safeguards. The PR is not ready to open yet:** item 18 (merge `origin/main` once #159 is in, then re-run the checks and tester items 1–6) and item 19 (audit doc and handoff) are still pending by design. A final reviewer round on the merged diff is required. **HUMAN REVIEW REQUIRED** for `app/login/login-form.tsx`, `app/signup/signup-form.tsx` and `components/auth-action.ts` (used only by those forms). A second-model review is needed before merge. The label is `needs-human`, with no auto-merge.

**Round 1 problems:**
1. Password in the code box (blocker): **fixed.** Each step's `<form>` now has its own key: `credentials`/`verify` on login (`app/login/login-form.tsx:23,44`) and `details`/`verify` on sign-up (`app/signup/signup-form.tsx:27,49`). The tester found the code box empty on arrival from both forms at both sizes, and Verify sends only the typed code.
2. Code in the password box after Back or Change email (major): **fixed.** The tester found the password and confirm boxes empty and the email kept.
3. Regression test: **met.** `components/auth-forms.test.tsx` checks that each step's root `<form>` has a non-null key that differs from the other step's, on both forms. I copied it onto a temporary checkout of `33c3aa9` in the scratchpad, outside the repo: **2 failed** ("expected null not to be null"). At `a414868`: passes. The tester's harness sweep found the typed password only ever in a `type="password"` input, at every step and both sizes.

The suggestions from round 1 were not taken (`clearPassword`, the internal Next import in the test). Not blocking. The new test calls components as functions with mocked hooks, which is fine for checking keys.

**Checks run by the reviewer at `a414868`** (env scrubbed, `LIVE_MODELS=off`, against `origin/main` `154b000`, before #159):
- `npm run lint`: exit 0. `npm run typecheck`: exit 0.
- `npm test`: 177 files, **1781 passed, 3 expected fail**.
- `npm run build`: exit 0.
- `npx vitest run components/auth-forms.test.tsx` at `33c3aa9` with the new test copied in: 2 failed (as expected).

**Scope:** `git diff --stat origin/main...HEAD` lists the two forms, `components/auth-action.ts`, `components/auth-action.test.ts`, `components/auth-forms.test.tsx`, this review file and the tester report. All are allowed. No dependency, harness, screenshot, script, config, `actions.ts`, `lib/auth`, `config/`, `proxy.ts`, `app/auth` or migration file. The tester's round-2 section is not committed yet; the updater commits it with the docs.

**Checklist at `a414868`:**
- 1–5: met (harness plus unit).
- 6: met in unit tests and the harness. Real navigation is awaiting staging.
- 7: **met now.** No password in a non-password input, storage, URL, cookies, server state or console.
- 8–13: met.
- 14: met. The code box's `autoFocus` now fires. Focus drops to `<body>` after Back or Change email and while pending, the same as on `main`, so it is not a regression. The handoff should note it as a follow-up.
- 15: met (diff).
- 16: **met now.** The happy path reaches the code step with an empty code box.
- 17: met.
- 18: pending (re-run after merging `origin/main` with #159; the numbers above are from before #159).
- 19: pending.

**Safeguards:** met as in round 1. The one open item from round 1, the clear-text password, is resolved.

**Still awaiting staging** (PR and handoff must say so): a real server-action request that fails, including one that reached the server and then dropped; real Supabase sign-in, sign-up and code steps; real navigation after `redirect("/")`; a submit made before the page hydrates being replayed.

**Next:**
1. Wait for #159 to merge.
2. Merge `origin/main`, keeping #159's restyle and its tests unchanged unless an edit is the minimum needed, and listing any such edit in the PR description.
3. Re-run all four checks and tester items 1–6.
4. Write item 19 (CHAT-7 and CHAT-9 fixed in `docs/STUDENT_FEATURE_AUDIT.md`; handoff with the password decision, the reset-form follow-up, the focus-after-Back follow-up and the awaiting-staging list).
5. Then a final reviewer round on `git diff origin/main...HEAD`.

### Round 3 (final, item 18) — 2026-12-21 — commit `93a11b0` against `origin/main` `5364505` (#159 merged) — **PASS, HUMAN REVIEW REQUIRED**

**Verdict: PASS.** Every checklist item is met. The checks pass, and the student-tester found no open bugs (round 3).

**HUMAN REVIEW REQUIRED** for `app/login/login-form.tsx`, `app/signup/signup-form.tsx` and `components/auth-action.ts` (used only by those forms). The PR also edits #159's tests `app/login/login-form.test.tsx` and `app/signup/registration-form.test.tsx`. A **second-model review is required before merge** (AGENTS.md: auth changes). Open the PR with `needs-human` and no auto-merge. This PASS doesn't replace that human review.

**Checks run by the reviewer at `93a11b0`** (env scrubbed, `LIVE_MODELS=off`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 195 files, **2222 passed**.
- `npm run build`: exit 0.
- `npx vitest run app/login app/signup app/reset components/auth-action.test.ts components/auth-forms.test.tsx components/auth-ui.test.tsx`: 8 files, 54 passed.
- `origin/main` is an ancestor of `HEAD`.

**Scope:** `git diff --stat origin/main...HEAD` lists 11 files:
- the two forms;
- `components/auth-action.ts` and its test;
- `components/auth-forms.test.tsx`;
- the two edited #159 tests;
- `docs/STUDENT_FEATURE_AUDIT.md`, the handoff, this review and the tester report.

Nothing in `actions.ts`, `lib/auth`, `config/`, `proxy.ts`, `app/auth`, `components/auth-ui.tsx`, `package*.json` or `supabase/`. No `console`, `localStorage` or `sessionStorage` added. No dependencies, harness files, screenshots or configs. #159's restyle is kept as merged.

**The edits to #159's tests are minimal and still test the form contract.** In each file, one test changes `expect(h.action).toBe(<serverAction>)` to call the wrapped action and check two things: it returns the server action's state, and it forwarded the same `(prev, FormData)`. That is the only way to check the action now that 5d wraps it. It is arguably stronger, because it proves the form's action reaches the real server action. Every field, attribute, hidden-value and intent assertion is unchanged, and both files still pass. The login test stubs `HTMLInputElement` because `clearPassword` uses `instanceof`, which isn't defined in node. Suggestion, not blocking: move `vi.unstubAllGlobals()` into `afterEach` or `finally`, so a failed assertion doesn't leave the stub in place for later tests in that file.

**Checklist (final):**
- 1–5: met (unit tests and tester round 3 at both sizes, light and dark, with #159's styles).
- 6: met in unit tests and the harness. Real navigation is awaiting staging.
- 7: met. The password sweep is clean.
- 8–13: met.
- 14: met. Alert contrast is 6.04 (light) and 7.05 (dark), and the code box gets focus. Focus drops to `<body>` after Back or Change email and while pending, the same as on `main`; the handoff lists it as a follow-up.
- 15–17: met.
- 18: met (above).
- 19: met. CHAT-7 and CHAT-9 are marked fixed in the audit's bug entries and table. The handoff records the password decision, the code-kept decision, the keyed forms, the edits to #159's tests, the follow-ups (reset form, focus, no `app/error.tsx`) and the awaiting-staging list.

**Doc nits (fix when writing the PR description; no new round needed):**
- `docs/STUDENT_FEATURE_AUDIT.md`, CHAT-7 "Fixed in PR 5d" line: "including the code steps,," has a double comma.
- Add "Real server-action failures and real Supabase are awaiting staging." to that entry. The handoff already says it.

**Safeguards:** all met.
- No client env access.
- No logging of form values.
- Eligibility, early access and waitlist rules stay on the server.
- No billing or model calls.
- Payments untouched.
- The connection message doesn't claim that nothing was sent.
- Redirects are rethrown.
- Passwords are never in state, storage, the URL or logs.

**Awaiting staging** (the PR description must list these):
- a real server-action request that fails, including one that reached the server and then dropped;
- real Supabase sign-in, sign-up and code verify;
- real navigation after `redirect("/")`;
- a submit made before the page hydrates being replayed.

**Next:**
1. The updater commits the tester's round-3 section and this round, and writes `docs/reviews/feature-145-student-audit-5d-pr.md` with `Part of #145`, a HUMAN REVIEW REQUIRED section naming the files above, the second-model review requirement, the password decision for Noah or Jake to confirm, and the awaiting-staging list.
2. Open the PR with `needs-human` and no auto-merge.
3. Don't push after the Slack approval post. Any later push needs a person to merge on GitHub.
