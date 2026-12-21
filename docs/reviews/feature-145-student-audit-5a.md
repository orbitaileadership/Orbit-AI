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
