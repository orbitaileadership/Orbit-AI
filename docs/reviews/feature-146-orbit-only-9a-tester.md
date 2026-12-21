# Student-tester report: feature/146-orbit-only-9a (#146 PR 9a, Create image in Orbit)

Round 1 · 2026-12-21 · tested at `6d72097` · Part of #146

**5 bugs found** (0 blocker, 0 major, 5 minor). Three of the five are new in this PR (1–3). Two are older gaps that also show in Orbit now (4–5).

How it was tested: dev server from `/home/user/Orbit-AI-9` on port 3047 (3046, the #146 port, was in use by the 7a worktree), local throwaway Supabase on 127.0.0.1:54321, `LIVE_MODELS` off (demo replies), no paid or live calls. Accounts: synthetic `student9a1@example.test` (A) and `student9a2@example.test` (B), made with the local auth admin API with confirmation on. Browser: Playwright 1.63 driving the installed Google Chrome, at 375×812 (touch, mobile) and 1280×800, light and dark, plus 375×600 and 375×667. Failures were made with Playwright route stubs. A real image row was added straight into local Supabase (a synthetic PNG uploaded to the `generated` bucket) so the image and reload path could be seen without a live call. Scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr9a/` (not committed).

## Bugs

### 1. A failed image says "Try again" twice (minor)
- **Where:** failed image reply in the Orbit transcript, at both sizes. `components/orbit-image.tsx`: `IMAGE_TEXT.failed` ("The image couldn't be created. Try again.") is followed by the "Try again" button inside the same `role="alert"` paragraph.
- **Steps:** 1. Sign in, Orbit, Tools → Create image. 2. Stub `POST /api/images` to answer 502 `{conversationId, error: "provider_error"}` (an accepted request where the provider failed). 3. Type "a lighthouse at dusk" and send.
- **Expected:** "The image couldn't be created." and one "Try again" button.
- **Actual:** "The image couldn't be created. Try again. Try again". A screen reader reads both, because the whole line is the alert.
- **Test:** `components/orbit-image.tester.test.tsx` (fails now, kept).

### 2. The "couldn't be saved" message says the image may be in the chat when it can't be (minor)
- **Where:** `imageErrorText("save_failed")` → `IMAGE_TEXT.saveFailed`, from `lib/orbit/image.ts`.
- **Steps (from the code; demo mode can't produce these):** a) a new chat's save fails: the route releases the reservation and returns 500 `save_failed` with no `conversationId`. No image was made. b) live: the image is generated and charged, then the upload to `generated` fails, or the reply row insert fails. Either way nothing is saved that would show.
- **Expected:** wording that matches what happened. In (a), nothing was made and nothing was charged. In (b), the image was made but wasn't saved.
- **Actual:** in every case: "The image couldn't be saved, so it may not show in this chat. Reopen the chat to check, or try again." Reopening never shows an image in any of these cases, so it sends the student looking for something that isn't there. In (a) it also suggests an image was made when it wasn't.

### 3. Deleting your description to reword it quietly turns Create image off (minor, by the checklist's rule)
- **Where:** Orbit composer, both sizes (`imageModeAfterEdit` in `components/orbit-chat.tsx` onChange).
- **Steps:** 1. Tools → Create image. 2. Type "a", backspace it out, then type "a cow". 3. Press Enter.
- **Expected (student view):** the message is still the image description they were writing.
- **Actual:** the chip disappears as soon as the box is empty. "a cow" goes to `/api/orbit` as a normal Orbit question (a paid answer when live), not to `/api/images`. Item A1 asks for exactly this rule ("emptying the box clears it"), so this is a design issue rather than a code fault. The only signs are that the chip disappears and the placeholder changes, which are easy to miss on a phone with the keyboard up. Options: clear the mode only on send, New chat, opening a chat, a course or a starter, or keep it while the box is empty. Select-all-and-type keeps the mode, which is fine.

### 4. Add files is greyed out in image mode with no reason given (minor)
- **Where:** Tools menu while image mode is on (`components/orbit-tools.tsx`; `canAddFiles` is false in image mode).
- **Steps:** Tools → Create image, then open Tools again.
- **Expected:** a reason, the way Create image says "Remove the attached files first" when files are attached.
- **Actual:** Add files is disabled, and its hint still reads "Up to 3 text documents, like PDF or Word".

### 5. Very long descriptions are cut to 4,000 characters without a notice (minor, older behaviour)
- **Where:** `POST /api/images` Orbit path (`lib/orbit/image.ts`: `.slice(0, 4000)`). The box allows 24,000 characters.
- **Steps:** as B, `POST /api/images {orbit:true, prompt: "é" × 30,000}`.
- **Expected:** a limit the student is told about, or a refusal.
- **Actual:** 200. Only the first 4,000 characters are saved and sent. The bubble shows the full text until a reload. The four chats behave the same way.

Older gaps seen but not counted as bugs (outside this PR):
- The Send/"Create image" button and the Tools button are 36px tall on phones. These are PR 3's controls; checklist item 25 asks for 44px.
- After a provider failure, Try again saves the description a second time. Live, a failed image leaves a description row with no reply, so a reload would show the description twice. This is the known "failed image leaves the prompt row" gap (out of scope in the checklist). It was worked out from the code, not seen, because demo mode always succeeds.

## What passed

- **Tools → Create image, touch and keyboard:** opens from Tools by tap and by click. By keyboard: Tab to Tools, Enter, Arrow down to Create image, Enter. Focus returns to the message box, and the focused menu item has a visible outline. Chip "Create image" with × at 44×44, named "Don't create an image". × returns focus to the box. Placeholder "Describe an image". Send is named "Create image". "Your description goes to OpenAI." shows under the box. The Orbit disclosure line stays. The menu item is a `menuitemcheckbox`, `aria-checked` true when on, hint "On: your next message makes an image".
- **Search hidden in image mode:** no Search chip and no "Search the web for this?" suggestion, even for text like "search the news today…".
- **New chat, existing chat, reload:** a new chat is created (sidebar entry, POST has no `conversationId`). In an existing chat the POST carries its `conversationId`. A demo reply shows "GPT Image 2.5 · demo" and the demo note, and is still there after a reload and reopen. With a course chosen, the POST carries `projectId` and the course line shows. Emoji and accents (café ☕ 🐱) are kept.
- **Real image row:** shows at chat width (384px desktop, 343px phone), alt = description, signed URL loads (naturalWidth 1600), still shows after a reload. No Listen button on it. A row whose path is under another student's folder gets no URL and shows "Image unavailable.".
- **One message only:** after an image, the next message ("What is photosynthesis?") goes to `/api/orbit`. Image mode is cleared by New chat, opening a chat, choosing a course, a starter and emptying the box. A double click sent one request.
- **Failures (stubbed):** offline (route abort, and the browser's real offline mode): "Couldn't reach Orbit, so the image may not have been made…", the description stays in the box and the chip stays on, and sending again after coming back online works. Signed out (stub 401, and cookies really cleared): "Please sign in again.", text and mode kept. 402: "You've used your AI allowance for now." with "Open Usage". 409 `orbit_busy`: "Another Orbit turn is running on your account. Wait for it to finish." 409 `image_quiz_chat`: the quiz message. 429 and 503 `not_configured`: their messages. In all of these the text and mode were kept. 502 after acceptance: error reply with a 44px Try again, and the mode cleared. Try again sent one new request and showed the demo reply.
- **Refresh during a create:** the response was held after the server saved, and the page reloaded. Reopening the chat showed the saved demo reply. Browser back mid-way stayed on the app.
- **"draw me a cat" with image mode off:** sent to `/api/orbit` and got a normal Orbit answer. No `/api/images` call.
- **Busy:** Tools (and so Create image) is disabled while an Orbit answer runs. While an image is being created, Tools and Send are disabled, "Creating image…" is in a `role="status"` region at 16px, and the sidebar chats are disabled, so you can't switch chats mid-create. Create image is disabled when a file is attached ("Remove the attached files first"), and Add files is disabled in image mode.
- **Server (real routes, local Supabase):** signed out, POST `/api/images` → 401 and GET `/api/orbit?conversationId=` → 401. B with A's Orbit chat id → 404 `not_found` (with and without `orbit`). B GET of A's chat → 404. `provider: "gemini"` → 400 and `"xai"` → 400. Empty description → 400 `empty_message`. Bad UUID → 400. `orbit: "true"` (a string) → 400. Another student's or a missing course → 404 `course_unavailable`. A's message count didn't change on any of these. The Orbit path on A's four-AI chat → 404 with no new row. A quiz Orbit chat → 409 `image_quiz_chat` with no row. With a real Orbit lease held (`claim_orbit_turn`) → 409 `orbit_busy` with no row. The `ledger` had no rows for A or B. In demo mode nothing is reserved anyway, so "no reservation on refusals" can't be told apart here (the unit tests cover it with mocks).
- **Old chats:** the existing Orbit chat with a plain answer opens. The four-AI (ChatGPT) image chat opens with its demo note. A new four-AI Create image (body `{"provider":"openai",…}`, no `orbit`) still works in demo.
- **Screens:** no sideways scroll at 375 (also 375×600 and 375×667, where the chip and Send stay on screen) or 1280. Contrast measured from computed colours: privacy line 9.29:1 light and 9.98:1 dark, chip label 17.4 and 16.3, "GPT Image 2.5" label 9.29 and 9.98, Try again 6.05 and 7.54, menu hint 9.29 and 9.98. All new text renders at 16px, including ImagePending's "Creating image…", so the 14px concern didn't show up here.
- **Tests:** `components/orbit-image.test.tsx`, `app/api/images/orbit-route.test.ts` and `app/api/orbit/image-history.test.ts` pass (50 tests). The new tester test fails as described in bug 1.

## Not checked

- A real OpenAI image and real reserve → settle amounts: needs live models, which #146 doesn't allow. The provider-error, timeout and upload-failure paths were checked only by reading the code and the existing mocked route tests.
- The low-allowance line in image mode ("Not enough allowance left for an image."): it needs `usage.live`, which is false in demo.
- The rate limit with real ledger rows: demo mode writes no ledger rows, so `overRateLimit` can't trip. The 429 screen was checked with a stub only.
- Real screen readers (VoiceOver, TalkBack). Names and roles were checked in the DOM only.
- Full `npm test`, lint, typecheck and build weren't run (the updater runs them). Lint passed on the new test file.

## Test files added

- `components/orbit-image.tester.test.tsx` (fails: bug 1)

---

## Round 2

2026-12-21 · tested at `9867ddb` · Part of #146

**No bugs found.** All five round 1 bugs are fixed, and nothing in the main flow went backwards.

How it was tested: the same setup as round 1. The dev server ran from `/home/user/Orbit-AI-9` on port 3047 (stopped afterwards), with local Supabase, `LIVE_MODELS` off and no paid or live calls. Accounts were the same synthetic `student9a1@example.test` (A) and `student9a2@example.test` (B). Browser: Playwright with Google Chrome at 375×812 (touch, mobile) and 1280×800, each in light and dark. Failures were faked with Playwright route stubs. The 4,000/4,001 checks used the real route. Scripts and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr9a-r2/` (not committed).

### Round 1 bugs, checked again (all four size/theme combinations)

1. **Save wording (round 1 bug 2): fixed.**
   - Stub 500 `{error: "save_failed"}` (no chat id, so the server never accepted it): the composer alert says "Your description couldn't be saved, so no image was made. Try again." The description stays in the box and Create image stays on.
   - Stub 500 `{conversationId, error: "image_not_saved"}`: the reply says "The image was made but couldn't be saved to this chat." with one Try again button. Create image is cleared, because the request was accepted.
   - Neither message mentions reopening the chat.
2. **Long descriptions (round 1 bug 5): fixed.**
   - In the UI, 4,001 "é" characters → real 400 `too_long`. The box keeps all 4,001 characters, Create image stays on, and the alert says "Keep the description under 4,000 characters."
   - Exactly 4,000 characters → 200 with the demo reply.
   - Through the API as B: 4,001 → 400 `too_long`, with no new message or chat row. 4,000, and 4,000 with spaces around it, → 200.
3. **Emptying the box (round 1 bug 3): fixed.**
   - Type "a", Backspace, then type "a cow in a field" and press Enter: the chip stays the whole time, the placeholder stays "Describe an image", Send stays "Create image", and the request goes to `POST /api/images`. Select-all and delete also keeps the mode.
   - These still clear it: ×, an accepted send, New chat, opening another chat, choosing a course, and a starter. The course-launch clear was read in the code (`components/orbit-chat.tsx:454`), not clicked.
4. **"Try again" twice (round 1 bug 1): fixed.**
   - Stub 502 `{conversationId, error: "provider_error"}`: the reply reads "The image couldn't be created." followed by the one Try again button. The alert's text has exactly one "Try again".
   - Tapping it sent one new `POST /api/images` and showed the demo reply.
   - Stub 504 `{conversationId, error: "timeout"}`: "This took too long and stopped." with one Try again.
5. **Add files hint (round 1 bug 4): fixed.** In image mode, Tools shows Add files as disabled with the hint "Turn off Create image to add files". Pressing Escape closes the menu and leaves image mode on.

**Contrast:** the "Turn off Create image to add files" hint measured 8.15:1 in light and 8.59:1 in dark. The other new texts ("The image couldn't be created.", "This took too long and stopped.", "The image was made but couldn't be saved to this chat.", the save_failed and too_long alerts) measured 17.9–19.8:1. All of them are 16px.

**Sideways scroll:** `scrollWidth` equalled the viewport (375 or 1280) after every step.

### Main flow re-run (no regressions)

- **Create in a new chat:** demo reply "GPT Image 2.5 · demo". A double click or double tap sent one request.
- **One message only:** after an image, "What is photosynthesis?" went to `POST /api/orbit`. With image mode off, "draw me a cat" also went to `/api/orbit`.
- **Offline (phone, browser offline mode):** the offline message showed, and the text and mode were kept. Once back online, sending again made the image.
- **Signed out:** `POST /api/images` → 401 `not_signed_in` (also with a 4,001-character description, so the length check doesn't run before sign-in). `GET /api/orbit?conversationId=` → 401. `/chat` redirects to `/login`.
- **Another student's chat:** B with A's chat id → 404 `not_found`. A 4,001-character description on A's chat gets 400 `too_long` first, which reveals nothing. B's GET of A's chat → 404. A's message count didn't change, and there were no `ledger` rows for A or B.
- **Unit tests:** `components/orbit-image.test.tsx`, `app/api/images/*` and `app/api/orbit/image-history.test.ts` all pass (5 files, 63 tests).

### Note (not counted as a bug)

The 4,000 limit counts UTF-16 units, so 2,001 emoji (4,002 units) gets "Keep the description under 4,000 characters." That is very unlikely for a real description.

### Not checked in round 2

- A real image, real reserve/settle and the real `image_not_saved` path: these need live models, which #146 doesn't allow. The `image_not_saved` and `save_failed` screens were checked with stubs only.
- Real screen readers. Lint, typecheck, the full `npm test` and the build were left to the updater.

### Test files added or changed in round 2

None. The round 1 tester test was removed by the updater. The behaviour it checked is now covered in `components/orbit-image.test.tsx` ("says 'Try again' once").
