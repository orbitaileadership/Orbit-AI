# Tester report: feature/145-student-audit-5a (CHAT-1 hotfix, part of #145)

1 bug found (minor, not caused by this change). CHAT-1 is fixed: the first message in a blank chat now sends and gets a demo reply in all four apps, on phone and desktop, without pressing New chat. On `origin/main` the same steps make no request at all.

Branch `claude/keen-clarke-2ynlvr` (stands in for `feature/145-student-audit-5a`), commit `ee06627` on `origin/main` `0ed761e`. Date: December 21, 2026.

## Environment

- **No live models.** `LIVE_MODELS` was off in every process. #145 does not allow live model tests. No paid calls, no database writes, no migrations.
- **No Supabase, no accounts.** This cloud container has no `.env.local`, no Supabase project and no synthetic accounts.
- **Real app, signed out, on port 3045** (`npm run dev` equivalent, `next dev -p 3045`, from the repo). I gave it an unreachable Supabase URL (`http://127.0.0.1:9`) on the command line so the proxy could run. I used it only for the signed-out checks.
- **Signed-in screens are stub-backed.** I exported `HEAD` (`ee06627`) and `origin/main` (`0ed761e`) with `git archive` into the scratchpad and served each with `next dev` (ports 3046 and 3047). In each copy I removed `proxy.ts` and added one fixture page, `app/fixture/page.tsx`. It renders the real, unchanged `ChatApp` for `student1@example.test`. It also has a `window.__launch(provider, conversationId)` hook that sets the same `courseLaunch` prop `CourseQuiz` builds for "Start in selected AI" (`startQuiz: true`, `submitQuiz: {}`).
  - Every `/api/*` request and the fake Supabase storage host were handled by Playwright route interception with synthetic data.
  - The `/api/chat` stub returns the same NDJSON events as demo mode (`meta`, `delta`, `done`) and the same "demo reply ... You said ..." text. It records every request body, so "a request was made" below means the stub received a `POST /api/chat`.
  - The stub has modes for a dropped connection (`internetdisconnected`), HTTP 500, a slow reply and slow storage uploads, plus a delayed chat load for quiz launches.
  - Every result below that comes from this fixture is marked **(stub)**.
- **Browser:** headless Chromium through Playwright, at 375×812 (touch, mobile) and 1280×800. There is no built-in browser in this session.
- **Harness location (not committed):** `/tmp/claude-0/s/496547812885/scratchpad/` (`harness/`, `fx-head/`, `fx-main/`, `shots/`).

## Bug

### 1. Minor: focus leaves the message box after the first message in a blank chat (not caused by this PR)

- **Where:** any app's blank chat, 375×812 and 1280×800. `app/chat/chat-app.tsx`: `{composer}` is rendered at line 1620 (empty-chat greeting) and at line 1802 (bottom of a chat with messages). The first message switches from one to the other, so the `<textarea data-composer>` is unmounted and a new one is mounted without focus.
- **Steps:**
  1. Open ChatGPT with no chat open.
  2. Click in the message box, type "Focus test one" and press Enter.
  3. Wait for the reply and start typing again.
- **Expected (checklist item 11):** focus stays in the message box, so the student can keep typing.
- **Actual:** `document.activeElement` is `BODY`, so the student's typing goes nowhere until they click the box again. After the second message, focus does stay in the box (`TEXTAREA[composer]`). **(stub)**
- **Before this PR:** the same on `origin/main` after pressing New chat (desktop: `BODY` after the first message, the box after the second). This PR doesn't cause it. It now affects every first message, because the first message now sends.
- **Test:** none. Vitest runs without a DOM here, so `ChatApp` focus can't be unit tested.

## Checklist items 5–11

| # | Check | 375×812 | 1280×800 |
|---|---|---|---|
| 5 | First message in a blank chat, no New chat: ChatGPT, Claude, Gemini, Grok. Message "Hi! Explain mitosis in 2 lines <app> – café ✏️" | **Pass (stub)** in all four apps. Exactly 1 `POST /api/chat`, with `provider`/`homeProvider` set to the app and `modelId` set to the model shown in the picker (`openai-default`, `anthropic-default`, `google-3-6-flash`, `xai-default`). The reply streams in, the box clears, and accents and emoji are kept. After a reload the chat opens with the message. No horizontal scroll, no console errors. | **Pass (stub)**, the same, and after a reload the chat's title is in the sidebar. |
| 5 | **The same on `origin/main`** | **Fails as reported (CHAT-1).** 0 requests in all four apps. The text stays in the box and nothing is shown. | Same: 0 requests, "No chats yet" after a reload. |
| 6 | ChatGPT send, then switch to Claude, Gemini and Grok and send each app's first blank-chat message, then back to ChatGPT and send a follow-up | **Pass (stub).** 4 first sends, each to its own app and each with a reply. Back in ChatGPT the first chat is shown, and the follow-up goes to that chat's `conversationId`. 5 requests in total. | **Pass (stub)**, the same. |
| 6 | Switch app while the first blank-chat reply is still loading (3 s delay) | **Pass (stub).** The first reply finishes, then Claude's first message sends and gets a reply. | **Pass (stub)**, the same. |
| 7 | Course quiz launch (`startQuiz`, `submitQuiz`), with the quiz chat's load delayed 2.5 s | **Pass (stub)**, identical to `origin/main`: exactly 1 request, to `conv-quiz-1`, with `startQuiz: true`, `mode: "quiz"` and the launch prompt. The same for a Claude launch made from ChatGPT (sent to Claude). | **Pass (stub)**, the same. |
| 7 | Enter 3 times and Send during the quiz chat's loading | **Pass (stub).** 0 requests during loading, then exactly 1 auto-submit. No duplicate, no wrong chat. Same as main. | **Pass (stub)**, the same. |
| 7 | Typing your own question and pressing Enter during loading | **Pass (stub).** Blocked during loading, the typed text is kept, and the auto-submit is cancelled because the box no longer holds the prompt. The next Enter sends the student's text to `conv-quiz-1`, once. Same as main. | **Pass (stub)**, the same. |
| 7 | New chat during loading, then a blank-chat question | Not valid on a phone: New chat is in the closed side menu, so my script didn't reach it, and the result only shows the normal auto-submit. | **Pass (stub).** 1 request to a new chat (`conversationId` absent, `mode: "chat"`), with no quiz auto-submit. Same as main. |
| 8 | Empty and whitespace-only ("   \n  ") messages | **Pass (stub).** 0 requests; Send is disabled. | **Pass (stub)**, the same. |
| 8 | 5,099-character message in a blank chat | **Pass (stub).** 1 request with the full text, no horizontal scroll. | **Pass (stub)**, the same. |
| 8 | Message while a file (synthetic `.txt`, 4 s upload) is uploading | **Pass (stub).** 0 requests during the upload, Send disabled, text kept. After the upload, Enter sends once with 1 `attachmentId`. | **Pass (stub)**, the same. |
| 8 | Dropped connection, and HTTP 500, on the first blank-chat send | **Unchanged, documented as CHAT-2 (stub).** The message stays on screen with "ChatGPT returned an unexpected error. Your chat is saved; try again shortly. Try again". Try again sends `content: ""`, `retry: true` and no `conversationId`, so it can't recover the question. That matches CHAT-2 in `docs/STUDENT_FEATURE_AUDIT.md` ("In a new chat, Try again sends nothing useful"), which stays in PR 5. | Same. `origin/main` after New chat sends the identical retry body, so this PR doesn't make it worse. |
| 9 | Orbit: switch to Orbit and send a first message | **Pass (stub).** 1 `POST /api/orbit`, 0 `/api/chat`, reply shown, no horizontal scroll. `components/orbit-chat.tsx` is not in the diff. | **Pass (stub)**, the same. |
| 10 | Signed out (real app, :3045) | `GET /chat` → 307 to `/login`. `GET /` → 200 (signed-out landing page). `POST /api/chat` → 401 `{"error":"not_signed_in"}`, also with a forged auth cookie and someone else's conversation id. `GET /api/conversations?provider=openai` → 401. `POST /api/orbit` → 401. | Same server responses. |
| 10 | Another student's data | No server, route, auth or database file is in the diff (`git diff --stat 0ed761e HEAD -- app/api lib/auth lib/billing proxy.ts supabase` is empty). The existing `app/api/chat/route.test.ts` and `app/api/conversations` tests pass (98 + 13 tests). **I did not check it with two real accounts** (no database). | |
| 11 | Message box label, keyboard, Enter, focus | Label "Message". Tab reaches the box. Shift+Enter adds a new line; Enter sends "Line one\nLine two" once. Double-clicking Send sends once. **Focus after the first send: see bug 1.** | Same. |

## Unit tests

- `lib/courses/quiz-launch.test.ts` (the updater's) and my `lib/courses/quiz-launch.tester.test.ts` pass, along with all `lib/courses` tests (12 files, 90 tests).
- My file adds 3 cases:
  - New chat pressed during a launch (launch X, no open chat) does not block.
  - An empty launch id counts as no id.
  - The launched chat stays blocked while neither its messages nor its settings have loaded.

## Not checked

- **Signed-in use on the real server, sign-up and two-account isolation:** no Supabase project or synthetic accounts in this container. All signed-in results come from the real `ChatApp` with a stubbed API. They show the client makes the request and renders the reply. They don't show what the real `/api/chat` saves.
- **Refresh during the first send:** I tried it, but my stub saves a chat only after its delayed reply, unlike the real route, so the result says nothing about the app.
- **The real course workspace "Start in selected AI" button:** I sent the launch through the fixture hook with the prop shape `components/course-quiz.tsx` builds, not by clicking through `CourseWorkspace`.
- **Live model replies:** not allowed on #145.
- **Built-in browser:** not available in this session. Screens were checked with headless Chromium screenshots and DOM queries.
- **Port 3000 redirects:** none seen. The signed-out redirect stayed on :3045.

## Test files added or changed

- Added `lib/courses/quiz-launch.tester.test.ts`.
