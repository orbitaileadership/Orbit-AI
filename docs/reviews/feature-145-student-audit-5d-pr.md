Part of #145

## What students can now do

- If the connection drops while signing in or signing up, the page no longer turns into "This page couldn't load". The form stays on the same step with a plain message ("Orbit couldn't be reached. Check your connection, then try again."; offline: "You're offline. Reconnect, then try again."), and what they typed is still there, so they can press the button again. This also works on the code steps (Verify, Send a new code, Back, Change email). (CHAT-7)
- On sign-up, picking another school clears the error shown for the last school. What they typed stays. (CHAT-9)
- Sign-up no longer empties both password boxes after every error.

## What changed

**Sign-in and sign-up forms (HUMAN REVIEW REQUIRED)**
- `components/auth-action.ts` (new, used only by the two forms):
  - `keepFormOnFailure` wraps the server action for `useActionState`. A request that gets no answer returns the same step and email with `unreachableMessage()` from `lib/courses/network.ts`. The message never says nothing was sent, because the request may have reached the server (an account or code email may exist). Next's `redirect()` and `notFound()` are rethrown with `unstable_rethrow`, so a successful sign-in, verify or sign-up still navigates.
  - `submitWithoutReset` runs the action from `onSubmit` without React's automatic form reset, so typed values stay. The form's `action` prop is kept, so a submit made before the page hydrates is still replayed.
- `app/login/login-form.tsx`: uses both helpers. The password is cleared after the server rejects the sign-in (a new attempt) and kept after a lost connection (nothing was checked). Each step's `<form>` has its own `key` (`credentials` / `verify`).
- `app/signup/signup-form.tsx`: uses both helpers. Each step's `<form>` has its own key (`details` / `verify`). Changing school hides the last school's details error.
- Unchanged: server actions (`app/login/actions.ts`, `app/signup/actions.ts`), eligibility, `lib/auth`, `proxy.ts`, Supabase calls, `components/auth-ui.tsx` and #159's restyle.

**Edits to #159's tests (HUMAN REVIEW REQUIRED)**
- `app/login/login-form.test.tsx`, "posts email, password and intent=signin to signInAction": `expect(h.action).toBe(signInAction)` fails because the form now passes the wrapped action. The test now makes the mocked `signInAction` return `{ step: "verify", email }`, calls the wrapped action and checks two things: it returns that state, and `signInAction` got the same `(prev, FormData)`. For that call it stubs `HTMLInputElement`, because the password-clearing code uses `instanceof HTMLInputElement` and node has no such global. The stub is removed in `afterEach`.
- `app/signup/registration-form.test.tsx`, "details step posts institution, email, password, confirm and intent=signup to signUpAction": the same change for `signUpAction`, without the stub.
- Every other field, attribute, hidden-value and intent assertion in both files is unchanged.

**Tests added:** `components/auth-action.test.ts` (failure, redirect and notFound rethrow, no passwords in state), `components/auth-forms.test.tsx` (each step's form has a distinct key on both forms).

**Docs:** `docs/STUDENT_FEATURE_AUDIT.md` marks CHAT-7 and CHAT-9 fixed. The handoff `docs/handoffs/2026-12-19-student-audit.md` has a PR 5d section. The review is in `docs/reviews/feature-145-student-audit-5d.md` and the tester report in `docs/reviews/feature-145-student-audit-5d-tester.md`.

## Decisions for Noah or Jake to confirm

- **Passwords:** sign-up keeps both password boxes after any error. Sign-in keeps the password after a lost connection and clears it after the server rejects it. Passwords and codes are never put in action state, storage, the URL or logs; they stay only in the page's inputs.
- **Sign-in code:** the verification code is now kept after a server error, so a student can fix one digit. On `main`, React's form reset cleared it.
- **Keyed step forms:** without the reset, React would reuse the password box as the code box. Round 1 found the password showing in the code box. Each step now mounts fresh inputs.

## How it was tested

- Checks (local, `LIVE_MODELS=off`, provider and Supabase variables unset) on the merged code with #159:
  - `npm run lint`: exit 0.
  - `npm run typecheck`: exit 0.
  - `npm test`: 195 files, 2222 passed, 0 failed.
  - `npm run build`: exit 0 (the usual `Google Sans` font warning only).
- After the reviewer's `afterEach` suggestion, lint, typecheck and `npm test` were re-run with the same results. Build was not re-run for that test-only change.
- Student-tester: the real forms in a local harness with stubbed server actions, at 375×812 (phone) and 1280×800 (desktop), light and dark, over three rounds.
  - Connection failure on every button of both forms: the exact message shows, the step and typed values are kept, buttons are re-enabled, and "Failed to fetch" never shows.
  - Retry sends one call per submit. A double-click while pending sends one call.
  - `redirect("/")` and `notFound()` still navigate.
  - The password never appears outside a password box, or in storage, the URL, cookies or the console.
  - School change and contrast (alert at 6.04:1 light, 7.05:1 dark).
  - Round 1 found two bugs (the password showing in the code box; the code put in the password box after Back or Change email). Both were fixed by the keyed forms. Rounds 2 and 3 found no bugs.
- Reviewer: CHANGES_REQUESTED in round 1, then PASS in round 2 and in the final round 3 at `93a11b0`, with **HUMAN REVIEW REQUIRED**. Review: `docs/reviews/feature-145-student-audit-5d.md`.

## HUMAN REVIEW REQUIRED

- `app/login/login-form.tsx`, `app/signup/signup-form.tsx` and `components/auth-action.ts`. Login and sign-up are under "Needs a human" in `docs/code_review.md`.
- The edits to #159's tests `app/login/login-form.test.tsx` and `app/signup/registration-form.test.tsx`, described above.
- **A second-model review is required before merge** (AGENTS.md: auth changes).
- Labelled `needs-human`; auto-merge is off.

## Not verified yet

Awaiting staging:
- a real server-action request that fails, including one that reached the server and then dropped;
- real Supabase sign-in, sign-up and code verify after the change;
- real navigation after `redirect("/")`;
- a submit made before the page hydrates being replayed.

Next step: after approval and merge, sign in and sign up on staging with a synthetic account, including going offline mid-submit.

## Follow-ups (not in this PR)

- `app/reset/reset-form.tsx` likely has the same lost-connection failure (the page is replaced).
- Focus drops to the page body after Back or Change email and while a request is pending (same on `main`).
- There is no app-wide `app/error.tsx`, so any uncaught client error shows the bare Next page.

## Rollback

Revert the squash commit. There are no data or schema changes and no migration.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNH49Sh5UECHdpJzqZh
