No bugs found (in this PR's change). 2 pre-existing minor issues noted below; neither is caused by this diff.

# Student-tester report: #136 PR 1 (Orbit Gemini fix)

Branch `feature/136-orbit-gemini-fix-1`, commit `9144646`. Date: December 7, 2026. Checklist: `docs/reviews/feature-136-orbit-gemini-fix-1.md` items 16–19, plus items 3, 4 and 15 (the student-visible parts).

## How I tested

- **Demo replies only. No live calls.** The worktree `.env.local` has `LIVE_MODELS=on`. I left the file alone and started the real app with `LIVE_MODELS=off npx next dev -p 3136`. I checked first that the shell value wins: `@next/env` loaded `LIVE_MODELS=off` with the file present. The real server only got signed-out requests, which return 401 before any provider code runs. No paid call was made.
- **No accounts in the real database.** `.env.local` points at the production Supabase project, so I created no accounts or rows there.
- **Signed-in screens came from a fixture.** It is the real `StudentApp` / `ChatApp` / `OrbitChat` / `ModelMenu` from `9144646`, exported with `git archive` to `C:\Users\noaht\AppData\Local\Temp\claude\s\726348447888\scratchpad\tester\fx\`. It runs on port 3137 with an in-page `fetch` stub. Its `.env.local` has a dummy Supabase URL, `LIVE_MODELS=off` and no provider keys. Nothing from the fixture is committed.
  - The stub copies the Orbit route's demo path and event shapes: `meta` → `stage voting` → `decision` (lead Google, `leadModelId = ORBIT.candidates.google`, read from the real config) → `reply` → `delta` → `done`. It saves to localStorage. It also has failure modes: lead call fails (`orbit_call_failed`), lead times out (`orbit_call_timeout`), the stream ends early, offline (`TypeError: Failed to fetch`), HTTP 500, and slow (to test Stop).
  - Seeded data:
    - `student-a@example.test` has an existing Gemini chat saved with `model_id = google-default`.
    - `student-b@example.test` has a private Orbit chat.
- **Browser:** the built-in browser at 1280×800 and 375×812 (mobile preset). I used real clicks and key presses for the menu, Enter, Escape and Tab. I reset the viewport and stopped both servers at the end.
- Any result that depends on the stub is marked "(stub)". The server behaviour behind it is covered by the route tests listed below.

## Results

| Check | 1280×800 | 375×812 |
|---|---|---|
| **16. Orbit happy path** (stub) | **Pass.** I sent "How do enzymes lower activation energy?". The vote chip showed "Simulated lead **Gemini** · 3 of 4 simulated votes" with the spinner. The answer streamed. The footer chip read **Gemini 3.6 Flash**. The opened vote panel said "Selected lead model: Gemini 3.6 Flash". After a full page reload, the chat was in the sidebar and reopened with the same answer, chip and "Gemini 3.6 Flash" label. The saved assistant row was `complete`, `google-3-6-flash`. | **Pass.** Same flow with "Résume la mitose en 3 points 🧬" (accents and emoji). The chip and label were correct, the vote panel opened, and after a reload the chat reopened from the sidebar. No horizontal scroll (`scrollWidth` 375). |
| **17. Orbit failure state** (stub) | **Pass.** Lead call fails partway through the stream: the partial text shows "[Incomplete answer]" and "A provider call failed. Any partial answer is saved. You can send a follow-up to try again." The saved row is `partial`, not complete. No spinner is left, Stop is gone and the input is enabled. Lead timeout shows "[Incomplete answer]". If the stream ends without a terminal event: "The connection ended before Orbit finished. Refresh to check the saved answer before continuing." and the answer is marked incomplete. Offline: the message is put back in the box and the bubbles are removed, and retrying online worked (see the pre-existing note on the error text). | **Pass.** The lead-fail and offline cases looked the same on the phone, and the error box fits the width. |
| **18. Gemini chat** (stub) | **Pass.** A new Gemini chat shows **3.6 Flash**. The menu lists 3.6 Flash (checked, 1), 3.1 Pro (2), 3.5 Flash-Lite (3), then More models (3.8 Flash, 3.1 Flash-Lite, 3 Flash). Sending in a new chat posted `modelId: "google-3-6-flash"`, `provider: "google"`. Keyboard: Enter on the model button opens the menu, and Tab moves to `menuitemradio` "3.6 Flash" (`aria-checked=true`, `:focus-visible` 2px outline). Tab ×3 then Enter opens More models, Tab focuses "3.8 Flash", and Enter selects it (the button then reads 3.8 Flash). Escape closes the menu. | **Pass for this PR**: the new chat defaults to 3.6 Flash, and 3.8 Flash is under More models with the "3.8 Flash" note when it is selected. **Pre-existing layout issue:** the menu opens partly off-screen (note 1). |
| **4 / 15. Existing chat saved with `google-default`** (stub seed) | **Pass.** The old chat opens with **3.8 Flash** on the button. The menu's "More models" row shows "3.8 Flash", and the submenu has 3.8 Flash checked. | **Pass.** Same. |
| **19. Signed out** (real server :3136) | **Pass.** `POST /api/orbit` → `401 {"error":"not_signed_in"}`. `POST /api/chat` → 401. `GET /api/orbit?conversationId=<uuid>` → 401. `GET /api/conversations/<uuid>` → 401. A junk `sb-…-auth-token` cookie on `POST /api/orbit` → 401. `GET /chat` → 307 to `http://localhost:3136/login` (correct port, not 3000). | n/a (API) |
| **19. Another student** | **Pass (route test).** New `app/api/orbit/student-access.test.ts`: as student A, B's Orbit conversation id returns 404 on GET (no B text in the body). POST with that id returns 404, makes no model call, saves no message and releases the turn claim. A two-account check against a real database was not done (production env, no local DB). | n/a |
| **Common mistakes** (stub) | **Pass.** Spaces only: Send stays disabled and Enter sends nothing (0 requests). Pressing Enter twice quickly sent one POST. Stop during the vote showed "[Incomplete answer]" and "Stopped locally. A dispatched answer may still finish and use allowance. Reopen the chat to check the saved result." No spinner was left and the input was usable. Accents and emoji in Orbit and Gemini messages and titles displayed correctly. | **Pass.** Same at phone size. |

Demo-mode server check: the new test also runs the real Orbit route with `LIVE_MODELS` off (legacy path). A Google-led demo turn streams `leadModelId` and `reply.modelId` as `google-3-6-flash`, never `google-default`. It saves the assistant message `complete` with that model id and makes **zero** model calls.

## Pre-existing issues (not caused by this PR; no app code in this diff touches them)

1. **Minor: the Gemini model menu opens partly off the left edge at 375 px.**
   - Where: Gemini app composer, phone (375×812). Seen in both a new chat and an existing chat. `components/model-menu.tsx` (`w-72`, anchored `right-0` to the model button). The Gemini composer is one row, so the button sits mid-composer.
   - Steps:
     1. Open the app at 375×812.
     2. Tap the Gemini icon.
     3. Tap "3.6 Flash" in the composer.
   - Expected: the whole menu is on screen.
   - Actual: the menu's left edge is at x = −72 px (−68 px when the button reads 3.8 Flash). Model names are cut to "h ✓", "h-Lite" and "odels". The number hints and check mark stay visible and the rows can still be tapped. The "More models" submenu is cut off the same way.
   - Not a regression: this PR changes only config. The button text "3.6 Flash" is the same width as main's "3.8 Flash", so main lays out the same. It matters a little more now, because students with old chats need "More models" to see 3.8 Flash.
2. **Minor: going offline in Orbit shows the raw browser text "Failed to fetch".**
   - Where: `components/orbit-chat.tsx`, the `send()` catch, which shows `(e as Error).message`. Both sizes.
   - Steps:
     1. Open Orbit.
     2. Turn the network off (or make `fetch` throw).
     3. Send a message.
   - Expected: a plain message such as "Couldn't reach Orbit. Check your connection and try again."
   - Actual: "Failed to fetch". The typed message is put back and retry works, so nothing is lost.

Small pre-existing notes, not filed as bugs:

- After choosing a model with the keyboard, focus goes to `<body>` rather than back to the model button.
- The phone Orbit header wraps "Archive chat" onto two lines.
- The menu doesn't show model descriptions (by design, see the comment in `model-menu.tsx`), so students never see "Fast all-round help". That text only reaches voters, in the ballot candidate line.

## Checks run

- `env -u TAVILY_API_KEY npx vitest run config app/api/orbit lib/orbit components/orbit-activity-student.test.ts app/api/chat`: 21 files, 436 tests passed.
- New `app/api/orbit/student-access.test.ts`: 3 tests passed.
- `npx eslint` on the new file: clean. `npm run typecheck`: passes.
- `env -u TAVILY_API_KEY npm test`: **141 files, 1432 tests passed**.

## Not checked, and why

- **A real Gemini 3.6 Flash answer:** needs live models, which are not allowed for this feature. That is Noah's check after merge.
- **The adaptive Orbit path in the browser:** `.env.local` has `ORBIT_ADAPTIVE_ENABLED=on`, but signed-in browser use needs the production database. My stub copies only the legacy vote path. Adaptive routing to `google-3-6-flash` (complete and failed) is covered by `app/api/orbit/adaptive-route.test.ts` and `lib/orbit/adaptive-policy.test.ts`.
- **Signed-in real-server flows and two-account RLS in a real database:** the env points at production and there is no local database. The browser results above come from the stub. Server behaviour is from route tests. Both are awaiting staging.
- Refresh during a save, and switching apps while Orbit streams: not repeated here. This diff doesn't touch that code.

## Files

- Added: `app/api/orbit/student-access.test.ts` (signed-out 401, other student's conversation 404 with no calls or writes, demo Google lead = `google-3-6-flash`).
- Added: this report.
- Not committed: the fixture and logs in `C:\Users\noaht\AppData\Local\Temp\claude\s\726348447888\scratchpad\tester\` (`fx\`, `dev3136.log`, `fx3137.log`).
