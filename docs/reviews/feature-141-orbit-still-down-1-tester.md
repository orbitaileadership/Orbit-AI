No bugs found in this PR's change. One pre-existing minor issue is still there (it was already reported in #136 and this diff does not cause it).

# Student-tester report: #141 PR 1 (Orbit Mode routing fix)

Branch `feature/141-orbit-still-down-1`, commit `70d9b05`, compared with `origin/main`. Date: December 14, 2026. Checklist: `docs/reviews/feature-141-orbit-still-down-1.md`, items 10, 11 and 12, plus the student-visible parts of 2, 4, 5 and 9.

## How I tested

- **Demo replies only, no live calls.** The worktree `.env.local` already has `LIVE_MODELS=off`. I also started the real app with `LIVE_MODELS=off npx next dev -p 3141`. Live model tests are not allowed for this feature, and I made no paid call.
- **No accounts in a real database.** `.env.local` points at the shared production Supabase project, so I created no accounts or rows there. The app has no local seed or sign-up flow that avoids that database. The real server on :3141 only got signed-out requests.
- **Server event streams come from the real route.** I wrote a capture script outside the repo. It runs the real `app/api/orbit/route.ts` from `70d9b05` with the repo's `test/fake-supabase`, mocked providers and mocked billing, and records the exact NDJSON the route sends. I captured four Medium-effort adaptive turns:
  1. a demo turn (provider calls off);
  2. a live-shaped turn that completes;
  3. a turn where the answer fails with a pre-stream 503 (`ProviderError("unavailable", 503)`);
  4. a turn where the answer fails partway through the stream.

  For each turn the script also saved the GET reopen payload, a GET and a POST by a second synthetic user using the first user's conversation id, and a signed-out POST.
- **Signed-in screens come from a fixture.** It is the real `StudentApp`, `ChatApp` and `OrbitChat` from `70d9b05`, exported with `git archive` and served on :3142. An in-page `fetch` stub replays the captured streams. It saves rows to localStorage and has extra modes for "offline" (`fetch` throws `TypeError`) and HTTP 500. The synthetic users are `student-a@example.test` and `student-b@example.test`.
- **Browser:** the built-in browser at 1280×800 and 375×812 (mobile preset), in light and dark. I used real clicks, typing, Enter and Shift+Tab. When I finished I reset the viewport and stopped both servers (:3141 and :3142).
- Results that rely on the fixture are marked "(fixture)". The server behaviour behind them is from the captured real-route output and the route tests.

## Results

| Check | 1280×800 | 375×812 |
|---|---|---|
| **Normal Orbit message at Medium** (fixture) | **Pass.** I sent "Explique la cinétique enzymatique (Michaelis–Menten) 🧪" with the default **Medium thinking**. The POST body had `thinkingLevel: "medium"`. I saw "Adaptive Orbit demo · no provider calls", then the demo answer. The footer read **Grok 4.7**. The spinner and Stop button went away and the chat appeared in the sidebar. Saved rows: `assistant complete xai-default`. A reload and reopen from the sidebar showed the same answer. | **Pass.** "Phone test: what is a p-value? éèç 📊" completed with the Grok 4.7 label and was saved `complete`, `xai-default`. `scrollWidth` was 375 (no horizontal scroll). Accents and emoji displayed correctly in the bubble and the sidebar title. |
| **Answer fails before any text** (`orbit_call_failed`, fixture replaying the real route) | **Pass.** The reply shows the summary "Adaptive Orbit · direct path · Answer attempt: Grok 4.7 · effort medium · incomplete", then "[Incomplete answer]". It also shows a `role="alert"` box: "A provider call failed. Any partial answer is saved. You can send a follow-up to try again." The saved row is `partial`, with empty content and model `xai-default`, so it is not complete. No spinner (`.animate-spin`/`.animate-pulse` count 0), no Stop button, and the composer is enabled. | **Pass.** Same result. The transcript scrolls so the alert box sits fully above the composer (alert bottom 587 px, scroller bottom 627 px). The box fits the width (16–359 px). |
| **Answer fails partway through** (fixture) | **Pass.** The partial text "Synthetic partial" stays, followed by "[Incomplete answer]" and the same alert. The saved row is `partial`. | **Pass.** Same result. Expanding the activity panel shows "Generation status: partial…" and "Message state: incomplete or unconfirmed". No horizontal scroll. |
| **Retry after a failure** (fixture) | **Pass.** The follow-up "Try again please" completed and was saved `complete`. | **Pass.** After the failures, "Retry on phone" completed. |
| **Network failure (offline)** (fixture) | The typed message is put back in the box, no bubbles are left behind, and sending again online worked. The error text is the raw "Failed to fetch" (**pre-existing**, see below). | Same. |
| **HTTP 500 before the stream** (fixture) | **Pass.** "Orbit could not start this turn (orbit_failed). Your message was not sent; try again." The message stays in the box. | Not repeated; same component. |
| **Reopen a chat that has failed replies** (fixture) | **Pass.** After a full reload, reopening shows both failed replies as "[Incomplete answer]" with an "…· incomplete" activity summary. The mid-stream one keeps its partial text. Neither looks complete. The alert box only appears live during the turn, not after reopening. That is existing behaviour, and the "incomplete" labels still make the state clear. | **Pass.** Same in dark mode after a reload. |
| **Double tap Send** (fixture) | n/a | **Pass.** Two quick taps sent one POST. |
| **Contrast, light** | Alert text `#0a1020` on `#ffffff`: **18.96:1**. "[Incomplete answer]" `#5f6884` on `#f5f8ff`: **5.20:1**. Activity summary `#4a5470` on white: **7.52:1**. | Same tokens. |
| **Contrast, dark** | Alert text `#f3f6ff` on `#0b0d16`: **17.94:1**. "[Incomplete answer]" `#8a93ad` on `#05060b`: **6.61:1**. | Alert **17.94:1**, "[Incomplete answer]" **6.61:1**. |
| **Keyboard and screen reader** | The error box is `role="alert"`, so it is announced. It is not focusable, as before. | Shift+Tab from the composer reaches the activity `<summary>` (2px solid focus outline), then Copy and Read aloud, each with a 2px outline. |

### Server checks

| Check | Result |
|---|---|
| Signed-out `POST /api/orbit` (real server :3141) | `401 {"error":"not_signed_in"}` |
| Signed-out `GET /api/orbit?conversationId=<another student's id>` (:3141) | `401 {"error":"not_signed_in"}` |
| The same two requests with a junk `sb-…-auth-token` cookie | 401 and 401 |
| Signed-out `GET /api/conversations/<id>` | 401 |
| Signed-out `GET /chat` | 307 to `http://localhost:3141/login`. The redirect uses the right port, not 3000. |
| Another student's data (real route, fake Supabase, capture script) | Student B's `GET /api/orbit?conversationId=<A's id>` returned **404** in all four captured turns. Student B's `POST /api/orbit` with A's conversation id also returned **404**. Existing tests cover the same cases (`app/api/orbit/student-access.test.ts`, `adaptive-route.test.ts`), and they pass unchanged. A real two-account RLS check was not possible (see below). |
| Demo adaptive turn on the real route | It streams `reply.modelId: "xai-default"` and saves `complete` with `model_id: "xai-default"`, with no provider call. This confirms the new ranking reaches what students see even in demo mode. |
| Pre-stream 503 on the real route (Grok chosen) | Event order: `meta`, `stage planning`, `adaptive_run`…, `reply {modelId: xai-default}`, `stage adaptive_answering`, `adaptive_run {status: partial}`, `{t:"error", code:"orbit_call_failed"}`. No `done` event. The row is saved `partial` with empty content and `xai-default`, and the GET reopen returns it `partial`. |

## Pre-existing issue (not caused by this PR)

1. **Minor: going offline in Orbit shows the raw browser text "Failed to fetch".** This was already reported in the #136 tester report. It is still present, and this diff touches no UI code.
   - Where: `components/orbit-chat.tsx`, the `send()` catch, which shows `(e as Error).message`. Both screen sizes.
   - Steps:
     1. Open Orbit and type a message.
     2. Turn the network off, or make `fetch` throw.
     3. Press Enter.
   - Expected: plain wording such as "Couldn't reach Orbit. Check your connection and try again."
   - Actual: an alert box that says only "Failed to fetch". The message is put back in the box and retrying online works, so nothing is lost.

Not filed as a bug: after you reopen a chat, an empty failed reply shows only "[Incomplete answer]" and the "· incomplete" activity summary. It has no sentence telling the student to send a follow-up. That is existing behaviour, but a first-year student might wonder what to do next. It could be a small future improvement.

## Checks run

- `env -u TAVILY_API_KEY npx vitest run app/api/orbit lib/orbit`: **18 files, 332 tests passed**.
- `env -u TAVILY_API_KEY npm test`, run twice: **146 files, 1530 tests passed** both times. No flaky file.
- `git status` was clean after the dev servers stopped. `next dev` did not re-add the AGENTS.md block.

## Not checked, and why

- **A real Grok 4.7 or Gemini answer, and the production Google failure itself:** both need live models, which are not allowed for this feature. Confirming a real Orbit turn after deploy is Noah's check.
- **Signed-in flows on the real server, and two-account RLS in a real database:** `.env.local` points at the shared production Supabase project, and there is no local database or seed flow. The signed-in screens come from the fixture replaying real-route output. Ownership comes from the real route with fake Supabase, plus the existing route tests.
- Refreshing during a save, and switching apps while Orbit streams: not repeated, because this diff changes no client or route code.

## Files

- Added: this report.
- No test files added or changed. The existing route and policy tests already cover the new ranking and the failure path, and I found no new bug to pin down.
- Not committed (all under `C:\Users\noaht\AppData\Local\Temp\claude\s\511093799490\scratchpad\tester\`): `cap\capture.test.ts` and `cap\vitest.config.ts` (the capture script), `capture.json`, the `fx\` fixture with `fx\app\fixture\page.tsx`, and the logs `dev3141.log` and `fx3142.log`.
