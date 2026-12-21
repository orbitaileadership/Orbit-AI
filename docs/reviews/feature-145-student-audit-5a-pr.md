Part of #145

## What students can now do

A student can open ChatGPT, Claude, Gemini or Grok, type a question in the empty chat and press Enter, and it sends. Before this fix the first message in a blank chat did nothing at all: no request, no reply, and the text stayed in the box until the student pressed New chat (audit bug CHAT-1, which also covered FILES-1, COURSE-1 and TOOLS-1).

## What changed

Chat (`app/chat/chat-app.tsx`, line 790):
- The send guard that waits for a course quiz chat to load now calls a small helper instead of comparing ids inline. Before, "no quiz launch" and "no open chat" were both `undefined`, so they matched and every first message in a blank chat was silently dropped.

Course quiz launch (`lib/courses/quiz-launch.ts`):
- New `quizLaunchBlocksSend(launchId, activeId, messagesLoaded, settingsLoaded)`. It holds a send only when a quiz launch has a chat id, that chat is the open one, and its messages or settings haven't loaded yet. Quiz launches behave exactly as before.

Tests (`lib/courses/quiz-launch.test.ts`):
- Blank chat sends; launched chat is held while its messages or settings are missing and allowed once both load; a different open chat is not held; New chat pressed during a launch is not held; an empty launch id counts as no id.

Docs: review `docs/reviews/feature-145-student-audit-5a.md`, tester report `docs/reviews/feature-145-student-audit-5a-tester.md`, feature handoff `docs/handoffs/2026-12-19-student-audit.md`.

## How it was tested

All local, with demo replies (`LIVE_MODELS` off). No paid model calls, no database writes.

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: 158 files, 1582 passed, 9 expected failures (`it.fails`, one per known audit bug).
- `npm run build`: passed.
- The reviewer ran the new tests against the old guard: the two blank-chat cases failed there and pass with the fix.

Phone (375x812) and desktop (1280x800), by the student-tester:
- First message in a blank chat sends exactly once in all four apps, with the model shown in the picker, and the reply appears. On `main` the same steps send nothing.
- Switching apps (also while a reply is loading), course quiz launches (one auto-submit, nothing sent early), empty and whitespace messages, a 5,000-character message, sending during a file upload, Orbit, Enter/Shift+Enter and double-clicking Send all behave correctly.
- A dropped connection or server error on the first send shows the existing CHAT-2 behaviour, unchanged from `main` (fixed later in PR 5).
- Signed out, on the real server: `/chat` redirects to `/login`; `/api/chat`, `/api/conversations` and `/api/orbit` return 401.

## Reviewer verdict

PASS in round 1, safe change, no human review required. See `docs/reviews/feature-145-student-audit-5a.md`. After the PASS, the tester's two distinct unit cases were moved into `lib/courses/quiz-launch.test.ts`, the tester test file was removed and a duplicate case dropped, as the reviewer suggested; all checks were re-run.

## Known issue (not caused by this PR)

After the first message in a blank chat, focus leaves the message box, so the student has to click it again before typing a follow-up. `{composer}` is rendered twice in `app/chat/chat-app.tsx` (about line 1620 for the empty greeting and about line 1802 below the messages), so the box is replaced when the first message appears. `main` does the same after New chat. It is listed for #145 PR 5 (chat bugs).

## Not verified yet

- Signed-in screens were checked against the real `ChatApp` with a stubbed API, because this container has no Supabase project or test accounts. What the real `/api/chat` saves, and two-account isolation, were not checked here (no server, route or database file is in the diff).
- The real course workspace "Start in selected AI" button was simulated with the same launch data, not clicked.
- Next step: after merge, try a first message in a blank chat on the deployed site with a synthetic account.

## Rollback

Revert the squash commit. The change is one guard line and one helper function; no migration, no config.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGe7auxqmeSUXN8mMh
