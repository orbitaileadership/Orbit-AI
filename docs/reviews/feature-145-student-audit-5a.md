# Review — feature/145-student-audit-5a (CHAT-1 hotfix, part of #145)

Logical branch: `feature/145-student-audit-5a`. This cloud session may only push to `claude/keen-clarke-2ynlvr`, which stands in for it. Base: `origin/main` at `0ed761e`.

## Goal

A new student's first message in a blank chat (no chat open, no course quiz launch) sends and gets a reply in ChatGPT, Claude, Gemini and Grok, with no need to press New chat first. Priority **P0**: it breaks the core chat journey for every new student (CHAT-1, also filed as FILES-1, COURSE-1 and TOOLS-1 in `docs/STUDENT_FEATURE_AUDIT.md`).

## Cause (confirmed by reading the code on `0ed761e`)

`app/chat/chat-app.tsx:790`, inside `send()`:

```ts
if (quizLaunch?.conversationId === active?.id && (!messages[msgKey] || !settings[msgKey])) return;
```

- In a blank chat `quizLaunch` is `null` and `active` is `null`, so both sides are `undefined` and the comparison is `true`.
- `msgKey` is then `` `${DRAFT}:${provider}` `` (line 255). On first load nothing has written `messages` or `settings` for that key, so the second half is `true` too, and `send()` returns silently: no request, no error.
- `newChat()` (lines 565–573) writes both `messages[draftKey] = []` and `settings[draftKey]`, which is why pressing New chat makes it work. Switching provider moves to a new draft key, so the bug comes back per app.
- Added in #115 (`03a0883`, 2026-12-01, "Auto-submit new course quizzes once"). The intended job: while a quiz launch is opening its saved conversation, don't let a send go out before that conversation's messages and settings have loaded.
- `quizLaunch.conversationId` is optional in `CourseLaunch` (`lib/courses/types.ts:7`), so the fix must also not treat a launch without a conversation id as matching a blank chat.
- `patchMessages` (line 505) already handles a missing key (`prev[key] ?? []`), so letting the send through in a blank chat needs no other change.
- Orbit mode has its own `send()` in `components/orbit-chat.tsx` (line 269) without this guard, and is not affected.

## In scope

- The guard on `app/chat/chat-app.tsx:790` only blocks when a quiz launch with a conversation id is in progress for the open chat and that chat hasn't loaded yet.
- A regression test that fails on `main` and passes with the fix. `vitest` runs in the `node` environment with no DOM library, so `ChatApp` can't be driven in a test. The acceptable route is to move the condition into a small pure function next to the existing quiz-launch helpers in `lib/courses/quiz-launch.ts`, call it from line 790, and unit test it in `lib/courses/quiz-launch.test.ts`. That one-function move counts as part of the fix, not as an unrequested refactor. A source-text test alone (reading `chat-app.tsx` as a string) is not enough.
- This review file, the student-tester report (`docs/reviews/feature-145-student-audit-5a-tester.md`), the feature handoff update (`docs/handoffs/2026-12-19-student-audit.md`) and the PR description (`docs/reviews/feature-145-student-audit-5a-pr.md`).

## Out of scope

- Every other audit bug, including CHAT-2 (failed network on send), which stays in PR 5.
- `components/orbit-chat.tsx` and anything else in Orbit mode.
- Quiz auto-submit logic (`chat-app.tsx` lines 758–770), course launch loading (lines 392–420), `newChat()`.
- Any change to `/api/chat`, billing, auth, config or migrations.
- `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` (feature PRs don't edit them).

## Done checklist

1. **Blank-chat first message sends (the bug).** With no quiz launch, no open chat and no `messages`/`settings` entry for the draft key, the guard does not block the send.
   Proof: new unit test in `lib/courses/quiz-launch.test.ts` (no launch, no active chat, nothing loaded → not blocked) that **fails with main's behaviour and passes after the fix**. Because the helper doesn't exist on main, the updater commits in two steps: first the helper holding main's expression verbatim, wired into line 790, plus the tests (this commit's test run fails on the blank-chat case); then the one-line fix (tests pass). The reviewer runs the test file at both commits and pastes both results here. Squash-merge keeps main's history to one commit.
2. **Quiz-launch protection still holds.** While a quiz launch for conversation X is open and X's messages or settings haven't loaded, a send is still blocked; once both have loaded it is allowed.
   Proof: unit tests for (launch X, active X, messages missing → blocked), (launch X, active X, settings missing → blocked), (launch X, active X, both loaded → not blocked).
3. **No false matches.** A launch for conversation X doesn't block a send in a different open chat Y, and a launch with no `conversationId` doesn't block a blank chat.
   Proof: unit tests for (launch X, active Y, Y not loaded → not blocked) and (launch with no conversation id, active null → not blocked).
4. **Existing quiz behaviour unchanged.** The existing `lib/courses/quiz-launch.test.ts` cases and any course quiz tests still pass, and the auto-submit effect (lines 758–770) is unchanged in the diff.
   Proof: `npm test` output; `git diff main...HEAD -- app/chat/chat-app.tsx` shows only the line-790 guard (plus an import if the helper is used).
5. **All four apps, phone and desktop.** Signed in as a fresh synthetic student, demo replies (`LIVE_MODELS` off), the very first message typed into a blank chat gets a demo reply in ChatGPT, Claude, Gemini and Grok, without pressing New chat. After a reload the new chat appears in the sidebar with that message.
   Proof: student-tester report at 375×812 and 1280×800 for each app.
6. **Switching app keeps working.** After sending in one app's blank chat, switching to another app and sending its first blank-chat message also works.
   Proof: student-tester report.
7. **Course quiz launch still works.** Starting a quiz from a course opens its chat and auto-submits exactly once; typing during the launch doesn't send a duplicate or send into the wrong chat.
   Proof: student-tester report (phone and desktop) plus item 2's unit tests.
8. **Empty and error states unchanged.** An empty or whitespace-only message is still not sent; a failed network on the first blank-chat send shows the existing behaviour (CHAT-2 stays as documented, not made worse); a message while files upload is still held.
   Proof: student-tester report; the early-return conditions on line 789 are unchanged in the diff.
9. **Orbit mode unaffected.** Orbit's screen loads and a first Orbit message gets a demo reply as before.
   Proof: `components/orbit-chat.tsx` absent from `git diff --stat main...HEAD`; student-tester smoke check on desktop and phone.
10. **Signed-out and another student's data unchanged.** Signed out, `/api/chat` still answers 401; the new chat is not visible to a second synthetic student.
    Proof: student-tester report (API checks); no server file in the diff.
11. **Accessibility basics unchanged.** The composer keeps its label; Enter sends and focus stays in the composer after sending in a blank chat on keyboard.
    Proof: student-tester report; no markup change in the diff.
12. **Scope and size.** The diff is only `app/chat/chat-app.tsx` (one guard line, maybe an import), `lib/courses/quiz-launch.ts` (one small exported function, if used), `lib/courses/quiz-launch.test.ts`, and the review, tester, handoff and PR-description files. No new dependencies, scripts, screenshots or configs.
    Proof: `git diff --stat main...HEAD`.
13. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, run by the reviewer with results pasted here.

## Safeguards

- **Secrets server-side:** no change expected; confirm no client file gains env access.
- **No student message content in logs:** the fix must not add logging of the draft or message text.
- **Ownership and RLS:** no route changes; item 10 confirms.
- **Reserve → call → reconcile:** the fix lets an existing send path run; `/api/chat` and `lib/billing` must be untouched, so billing stays on the established path.
- **No silent model substitution or dropped history:** the blank-chat send must use the model shown in the picker; tester confirms the reply label matches.
- **Truthful citations / incomplete states:** unchanged code paths.
- **Payments disabled:** untouched.
- **Config values in `config/`:** no new constants expected.
- **Live model tests:** not allowed on #145. Tester uses demo replies only.

## Human review needed

None expected. Nothing in this fix may touch `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, or make live paid calls. If the diff touches any of those, it becomes HUMAN REVIEW REQUIRED and `needs-human`.

Classification: **safe**. On PASS the updater turns on auto-merge, per AGENTS.md step 7.

## Rounds

<!-- Append each round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-21 — commits `0960b3f`, `ee06627`, `92e5388` (HEAD) — **PASS**

**Verdict: PASS.** Safe change, no HUMAN REVIEW REQUIRED: `git diff --stat origin/main...HEAD` touches only `app/chat/chat-app.tsx`, `lib/courses/quiz-launch.ts`, two `lib/courses/*.test.ts` files and two `docs/reviews/` files. Nothing under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/`, `supabase/migrations` or `app/api`, and no live paid calls.

**Checks run by the reviewer (at `92e5388`):**
- `npx vitest run lib/courses/quiz-launch.test.ts` at `0960b3f` (helper holding main's expression `launchConversationId === activeId && (...)`): **2 failed | 8 passed**. Failing: "lets the first message in a blank chat send" and "does not treat a launch without a chat id as the blank chat" (expected false, received true).
- Same file plus `lib/courses/quiz-launch.tester.test.ts` at HEAD: **13 passed**.
- `npm run lint`: exit 0. `npm run typecheck`: exit 0. `npm test`: 159 files, **1584 passed | 9 expected fail**. `npm run build`: exit 0.

**Checklist:**
1. Met. Fail at `0960b3f`, pass at `ee06627`/HEAD (above). The `0960b3f` call site passes `Boolean(messages[msgKey])`/`Boolean(settings[msgKey])`, equivalent to main's `!messages[msgKey] || !settings[msgKey]`.
2. Met. Unit tests: messages missing, settings missing (and tester's both missing) → blocked; both loaded → allowed.
3. Met. Tests for launch X / active Y, and no id / no active chat. Tester adds launch X / no active chat (New chat during a launch) and empty-string id.
4. Met. Existing quiz-launch tests and all `lib/courses` tests pass. The `chat-app.tsx` diff is the import line and line 790 only; auto-submit effect and line 789 untouched.
5. Met (stub). Tester: 1 `POST /api/chat` per app with the picker's model, reply shown, chat present after reload, at 375×812 and 1280×800; 0 requests on `origin/main`. Not verifiable here against a real Supabase-backed server (no project or accounts in this container).
6. Met (stub), including switching while a reply is still loading.
7. Met (stub). Exactly one auto-submit to the quiz chat; Enter/Send during loading sends nothing; own question cancels auto-submit and sends once. Launched through the fixture hook with `CourseQuiz`'s prop shape, not by clicking through `CourseWorkspace`. Phone "New chat during loading" case not reached; covered on desktop and by unit test.
8. Met. Empty/whitespace, uploads held, long message fine. Network failure shows existing CHAT-2 behaviour, identical retry body to main after New chat, not made worse.
9. Met. `components/orbit-chat.tsx` not in the diff; tester Orbit smoke passes on both sizes.
10. Met for signed-out (real server: `/chat` 307 to `/login`, `/api/chat`, `/api/conversations`, `/api/orbit` 401). Another student's data: no server/route/RLS file in the diff; two-account check not verifiable here (no database).
11. Label, Tab, Enter and Shift+Enter: met. **Focus after the first blank-chat send: not met, but not a regression** (see Bug 1 decision). No markup change in the diff.
12. Met. One small exported function, one guard line, one import, tests, review and tester files. No dependencies, scripts, screenshots or configs committed; tester harness stayed in the scratchpad. Handoff and PR description come at step 6.
13. Met (above).

**Safeguards:** no client env access added; no logging added; no route, ownership or RLS change; `/api/chat` and `lib/billing` untouched, so reserve → call → reconcile is unchanged; tester confirmed the request's `modelId` matches the picker (no substitution); citations, incomplete states, payments and `config/` untouched; no live model calls (`LIVE_MODELS` off).

**Decision on tester Bug 1 (focus leaves the composer after the first message):** does **not** block this hotfix; it goes to #145 PR 5 (chat bugs). Reasons: it is pre-existing (main does the same after New chat); before this fix the first message didn't send at all, so this is strictly better; `{composer}` is rendered in two branches (`app/chat/chat-app.tsx:1620` and `:1802`), so a fix means either restructuring the layout so the textarea isn't remounted, or refocusing after the empty-to-chat transition. Neither is a one-line, obviously safe change, and it can't be unit tested without a DOM. Item 11 is read as "unchanged from main" for this PR. **Required before the PR opens:** the updater records Bug 1 in the handoff `docs/handoffs/2026-12-19-student-audit.md` under "Next action" as a PR 5 item, and in the PR description under known issues.

**Decision on `lib/courses/quiz-launch.tester.test.ts`:** allowed by the scope rule (a `*.test.ts` for the change), so not blocking. It partly duplicates `quiz-launch.test.ts`: its third case (both missing) adds little beyond the two single-missing cases, while its first two cases (launch X with no open chat, empty-string id) are distinct and worth keeping. Suggestion, not required: move those two cases into `lib/courses/quiz-launch.test.ts`, delete the tester file, and drop the last case in `quiz-launch.test.ts`, whose inputs `(undefined, undefined, false, false)` are identical to the first case's. If the updater does this, re-run `npx vitest run lib/courses` and `npm test`; no new review round is needed for a test-only move.

**Problems (blocking):** none.
**Suggestions:** `lib/courses/quiz-launch.tester.test.ts` and `lib/courses/quiz-launch.test.ts:54-57` as above.
**Next step:** AGENTS.md step 5–7: updater re-runs checks, writes the handoff and `docs/reviews/feature-145-student-audit-5a-pr.md`, opens the PR (`Part of #145`) and turns on auto-merge.
