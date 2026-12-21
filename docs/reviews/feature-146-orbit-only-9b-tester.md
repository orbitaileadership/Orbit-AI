# Student test round 1: feature/146-orbit-only-9b (#146 PR 9b, Voice in Orbit)

Part of #146. Tester: student-tester subagent, 2026-12-21, HEAD `fccb26d`.

**5 bugs found** (1 major, 4 minor), plus 3 notes. Nothing serious on the server: ownership, signed-out access and bad bodies were all refused, and nothing was saved.

## Setup

- Dev server from `/home/user/Orbit-AI-9b` on port 3047, through the session's safe-env wrapper (`LIVE_MODELS=off`, provider keys unset). Local Supabase only. No live or paid call, no real transcription or speech.
- Synthetic accounts `student9b1@example.test` (A) and `student9b2@example.test` (B). Rows I added to local Supabase for A: a course "CHEM 1301 Synthetic" and a quiz-mode Orbit chat "Quiz synthetic cells" in it.
- Browser: headless Google Chrome driven by Playwright, with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`. For voice conversation I also used `--use-file-for-fake-audio-capture` with a looping WAV (1.2 s tone, then 4 s silence), so voice detection hears one "utterance" every few seconds. Sizes: 375×812 touch, 375×667, 375×600 and 1280×800, in light and dark. Reduced motion was checked with `reducedMotion: "reduce"`.
- **Stubbed with Playwright routes:** `POST /api/transcribe` (`{text}`, 401 `not_signed_in`, 402 `budget`, 429 `rate_limited`, 503 `paused`, 413 `too_long`, 502 `transcribe_failed`, offline abort). `GET/POST /api/speak` (OpenAI cloud setup, WAV audio, 402 and 502). `POST /api/orbit` refusals (409 `orbit_busy`, 409 `voice_quiz_chat`, 503 `orbit_tool_unavailable`, 402 `orbit_turn_budget`, 402 `budget`, 401 `not_signed_in`, 429 `rate_limited`, offline abort), plus a "partial" stream and an error-event stream. Delayed `/api/orbit` responses were used for Stop and interrupt. **Real (demo):** `GET /api/orbit?tools=voice`, voice `POST /api/orbit` demo replies, the server checks below, and `GET /api/speak` (browser).
- Scratch (harness scripts, WAV files, logs, 34 screenshots): `/tmp/claude-0/s/782726663303/scratchpad/pr9b-r1/`. Not committed.

## Bugs

### 1. Double-tapping "Dictate a message" leaves the microphone recording, then 5 minutes later it transcribes again and adds words to the box. Major.

- **Where:** Orbit composer, every size. The cause is in `components/voice-button.tsx` `start()` (about lines 69–106): there's no guard while `getUserMedia` is pending, so two taps start two `MediaRecorder`s. Only the second one is kept in `rec.current`. The first keeps its stream, and its own 5-minute `setTimeout` still runs. This code was already on main, so the four chats' "Ask by voice" has the same bug (I reproduced it there too). PR 9b makes it a 44px button beside Send in Orbit.
- **Steps:**
  1. Sign in and open Orbit.
  2. Double-click (or quickly double-tap) "Dictate a message".
  3. Tap "Stop recording and transcribe". The transcript arrives normally.
  4. Type your own question and leave the page open.
- **Expected:** One recording. The microphone is released when you stop.
- **Actual:** `getUserMedia` was called twice. After Stop, one stream was still `live`. When the orphan's 5-minute cap fires (I shortened only that timer to 6 s to observe it), it makes a **second `/api/transcribe` call** (paid in production, up to 5 minutes of audio, about $0.015) and appends text to the box: "my own question orphan words 2". If you press Cancel instead of Stop, the stream still stays live for 5 minutes, but nothing is transcribed (the shared `cancelled` ref happens to stop it).
- **Why it matters:** It's a privacy problem (the browser's mic indicator stays on after the student stopped), an unexpected paid call, and words that appear in the box without the student doing anything.
- **Test:** none. Vitest runs in `node` with no DOM, so the component can't be clicked. Harness: `pr9b-r1/dbl.mjs` and `dbl2.mjs`.

### 2. On phones, Send pokes out of the message box while dictation is recording. Minor.

- **Where:** Orbit composer at 375×812, 375×667 and 375×600 (light and dark), recording state. In `components/orbit-chat.tsx`, the row beside Send holds the recording controls (44px cancel, the timer and 44px stop), Talk with Orbit and Send.
- **Steps:**
  1. At 375 wide, open any Orbit chat.
  2. Tap "Dictate a message".
- **Expected:** All controls stay inside the rounded box.
- **Actual:** Send moves from x 312–348 to **332–368**, but the box's right edge is at 359. Send overlaps the border by 9px, into the page margin (screenshots `p-dark-dict-recording.png` and `short-600-recording.png`). There's no page-level sideways scroll (`scrollWidth` is 375) and Send can still be tapped.

### 3. "Talk with Orbit" stays enabled while dictation is recording. Opening it records twice at once. Minor.

- **Where:** Orbit composer. `voiceButtonState` gets `busy`, `loading` and `quiz`, but not the dictation state.
- **Steps:**
  1. Tap "Dictate a message".
  2. While it's recording, tap "Talk with Orbit".
  3. Press Escape to end the voice screen.
- **Expected:** Talk is disabled while dictating (or opening it stops the dictation).
- **Actual:** The voice screen opens with a second microphone stream while dictation keeps recording behind the modal. After closing it, dictation is still recording ("Stop recording and transcribe" is still shown). It auto-transcribes at 5 minutes if forgotten.

### 4. A dictation error stays on screen after the next dictation works. Minor.

- **Where:** Orbit composer alert line, both sizes.
- **Steps:**
  1. Go offline (or get any transcription error) and dictate. You see "You're offline or the connection dropped. Check your connection and try again."
  2. Come back online and dictate again. The words are added to the box.
- **Expected:** The old error disappears once a retry succeeds.
- **Actual:** The offline message stays above the box. The same happens with "Voice works once live answers are turned on.", "That's too long for one message…" after a dictation that does fit, and the other codes. Typing doesn't clear it either, so this matches how the composer already handles errors. But a student reads it as "dictation is still broken".

### 5. Voice-screen refusals use text-chat wording. Minor (copy).

- **Where:** The voice screen (`toolErrorText` reused).
- **Actual:**
  - 503 `orbit_tool_unavailable` shows "That tool isn't available right now." The student didn't pick a tool, and the line above says "One AI answers: Claude Haiku 5.5 (Anthropic).". Something like "Voice answers aren't available right now." would be clearer.
  - 402 `orbit_turn_budget` shows "There wasn't room to use tools on this question. Try a shorter question, or turn off Search the web." That appears even when Search the web is off, and "tools" means nothing in a spoken exchange.
  - 402 `budget` shows "You've used your AI allowance for now." with no "Open Usage" link on the voice screen. The link is only in the composer alert behind the modal.

## Notes (not counted as bugs)

- **Dictation lands in whichever chat is open when transcription finishes.** I dictated in one saved chat, switched to another while it showed "Transcribing…", and the words went into the second chat's box. It's never sent, so it's low risk.
- **Keyboard focus after starting dictation with Enter drops to `<body>`.** The Dictate button is replaced by Cancel and Stop, so a keyboard user has to Tab back to find Stop. This is existing `VoiceButton` behaviour, the same as in the four chats. After Stop, focus correctly returns to the box.
- **Read aloud stays 32×32 on phones.** It's an existing control, not added by this PR. When cloud speech is refused (402 or 502, mocked), the button quietly goes back to "Read aloud" with no message. That's also existing `SpeakButton` behaviour.

## What passed

**Dictation**
- The transcript is appended to typed text with one space (with emoji and accents: "Explain photosynthesis in café plants 🌱"), and fills an empty box. Nothing was ever sent: zero `POST /api/orbit` or `/api/images` across all dictation runs.
- Focus returns to the box with the caret at the end.
- Image mode stays on (chip and "Describe an image" placeholder). The one-message search chip stays. A `.txt` file chip stays.
- Near the limit: 14,990 + 16 characters is refused with "That's too long for one message (about 15,000 characters). Send it in parts." and the typed text is kept exactly. 14,980 + 8 fits.
- Each error shows its own text: 401 "Please sign in again.", 402, 429, 503 paused "Voice is paused by the Orbit team right now…", 413, 502 and offline. Retry after offline works.
- Microphone denied: "Microphone access was blocked…" and the typed text is kept.
- "Transcribing…" plus the privacy line are in a polite `role="status"`. "Your voice is sent to OpenAI to turn into text." appears while recording. Contrast 9.29 light and 9.98 dark, 16px.
- Mic, cancel and stop are 44×44 on phone and desktop. Reduced motion turns off the recording dot and spinner animations (`animation-name: none`).

**Talk with Orbit**
- The mic opens only on press: `getUserMedia` calls were 0 before the press. There were 2 after, which is React StrictMode's dev double-mount; one stream is released.
- Focus starts on the orb. The Tab cycle stays inside (Pause > End > orb). Escape and End close it and focus returns to "Talk with Orbit".
- "One AI answers: Claude Haiku 5.5 (Anthropic)." changes to "Answered by Claude Haiku 5.5 (Anthropic)." after a reply. The privacy line, the short-answers line, and with Search the web on "Search words go to Tavily. The results and your question go to Claude Haiku 5.5 (Anthropic)." are all shown. The request body then has `"web":true`.
- Two exchanges in a new chat, then a reload and reopening the chat: both replies are saved as normal turns with Read aloud.
- Every refusal (409 busy, 409 quiz, 503 unavailable, 402 turn budget, 402 budget, 401, 429, offline, unfinished "partial", stream error) shows its message **on the voice screen** in a live region and goes to "Paused". There's no re-listen: 0 more transcriptions over the next 6 s, even with the looping audio. The typed draft "my typed draft" was untouched every time.
- Interrupt while "Thinking…" aborts the request (`net::ERR_ABORTED`) and listens again. End while thinking aborts and shows "Stopped locally…" in the composer.
- Disabled while a typed reply streams (Talk and Dictate). In the real quiz chat, Talk is disabled with the title and `aria-describedby` "Voice isn't available in quiz chats."; Dictate still works there. The server answers A's own quiz chat with 409 `voice_quiz_chat`.
- 375×600: the orb shrinks to 132px, End's bottom edge is at 404 of 600 and the screen scrolls. 375×667 is fine too. No sideways scroll at any size. The orb has no animation with reduced motion.
- Contrast: error text 6.90 (light) and 7.84 (dark), "You:" line 6.69 and 7.66, footer 6.69 and 7.66, all 16px.
- Mocked cloud speech: the footer says "Voice by OpenAI.", the voice picker is 44px tall, and the fillers make 14 `/api/speak` POSTs. That's existing behaviour, as the handoff says.

**Read aloud**
- Present on finished text answers. Absent on image replies. Never seen while streaming (0 samples).
- With mocked cloud speech it shows "Stop reading" and POSTs the answer text.
- Browser voices: headless Chrome has no system voices, so I couldn't hear playback.

**Server (real routes, from the browser)**
- Signed out: `POST /api/orbit` with voice, `GET ?tools=voice` and `GET ?tools=voice&conversationId=…` all return 401.
- B using A's chat, A's course and A's quiz chat returns 404 (`not_found` and `course_unavailable`). B's previews of A's chats return 404. Message counts in A's chats were unchanged (4 and 0) and no chat was made in A's course.
- Voice with `attachmentIds` (even `[]`), with `continueReply` (even `false`), with `voice:"yes"` or with `startQuiz` returns 400. Empty or whitespace content returns 400. 15,001 characters returns 413. A bogus `thinkingLevel` returns 400.

**Other**
- Unsupported browser: with `MediaRecorder` removed, or with no `navigator.mediaDevices`, both buttons are hidden and Send stays.
- Four chats (Claude): "Ask by voice" is 36px with a 32px cancel, as before. Dictation appends ("Please Define entropy") without sending. A voice conversation sent `/api/chat` turns and Escape returned focus to "Voice conversation".
- Existing and new tests: `components/orbit-voice.test.tsx`, `app/api/orbit/voice-route.test.ts`, `lib/orbit/tool-route-voice.test.ts`, `app/api/transcribe`, `app/api/speak` and `lib/voice` all pass: 6 files, 78 tests.

## Not checked, and why

- Live transcription, a live voice answer, live search and real cloud speech: they need live models, and live tests aren't allowed on #146. The paid paths were stubbed as listed above.
- Audible browser-voice playback: headless Chrome has no system voices.
- A real phone or touch keyboard: I used Playwright touch emulation only. No sign-in link or redirect went to port 3000.
- Real OS-level microphone denial: I relied on headless Chrome refusing an unfaked prompt.

## Test files added or changed

None. The bugs above need a DOM (component clicks, layout or timers) and the repo's Vitest runs in `node`, so they're shown by the scratch harness instead.

## Round 2

Tester: student-tester subagent, 2026-12-21, HEAD `673c4a3` (fix round 1).

**1 bug found** (major), plus 2 notes. Every round 1 bug is fixed: one microphone per double tap, Send inside the box, Talk hidden while dictating, old dictation errors cleared, and voice wording on the voice screen.

### Setup

Same as round 1: dev server from `/home/user/Orbit-AI-9b` on port 3047 through the safe-env wrapper (`LIVE_MODELS=off`, provider keys unset), local Supabase, synthetic accounts `student9b1@example.test` and `student9b2@example.test`. I used headless Chrome with Playwright and a fake microphone. Sizes were 375×812 touch, 375×600 touch and 1280×800, in light and dark. `/api/transcribe`, `/api/speak` and the `/api/orbit` refusals were stubbed as in round 1. The voice demo replies and the server checks used the real routes. No live or paid call was made. In the harness I shortened only the 5-minute recording cap, to 6–8 s. Scratch files (scripts, logs and 65 screenshots) are in `/tmp/claude-0/s/782726663303/scratchpad/pr9b-r2/` and are not committed. I stopped only my own server, by PID.

### Bug

#### 1. Switching from Orbit to a four-AI chat while dictating leaves Orbit's microphone recording, with no Stop button on screen. Major.

- **Where:** Orbit composer, then any four-AI chat, at every size. `OrbitChat` stays mounted with `visible={false}` when another chat is opened (`app/chat/chat-app.tsx` about line 1606). So the Orbit `VoiceButton` (`components/orbit-chat.tsx` about line 972) never unmounts and is never told to stop. Its recording keeps running out of sight.
- **Steps:**
  1. Sign in and open Orbit.
  2. Tap "Dictate a message". The timer starts.
  3. Tap Claude (rail on desktop, top bar on phone) without stopping.
- **Expected:** The dictation is cancelled (or stopped) and the microphone is released when Orbit is hidden. If not, the recording should at least stay visible somewhere.
- **Actual:** The stream stays `live`. The Claude chat shows no recording controls, and the browser's mic indicator stays on. When the 5-minute cap fires (6–8 s in the harness), Orbit calls `/api/transcribe` (a paid call in production, up to 5 minutes of audio) and puts the words in Orbit's box ("words 1" was there when I went back). Nothing is sent. If the student then taps "Ask by voice" in Claude, two microphone streams are live at once (`streams=[live,live]`). Cancelling Claude's recording leaves Orbit's running.
- **Scope:** Orbit's mic button is new in this PR. The reverse direction (start "Ask by voice" in a four-AI chat, then open Orbit) also keeps that chat's microphone live. That happens because the four chats stay mounted too, so it's existing behaviour on main. Switching between two four-AI chats releases the microphone correctly.
- **Harness:** `pr9b-r2/leave.mjs`, `leave2.mjs` (desktop) and `leave3.mjs` (phone). No Vitest test: this is component mounting, and the repo's Vitest runs in `node` with no DOM.

### Notes (not counted as bugs)

- **Keyboard Cancel drops focus to `<body>`.** If you start dictation with Enter, focus goes to Stop. Shift+Tab then Enter on "Cancel recording" leaves focus on `<body>`. The next Tab does reach "Dictate a message" again, so it can be recovered. After Stop, focus returns to the box as it should. In the four chats, starting "Ask by voice" with Enter still drops focus to `<body>`. That's expected, because the fix only applies to the 44px size.
- **Text-chat wording behind the voice screen.** After you close voice, the composer still shows the typed-chat text for the same refusal. For example, `orbit_turn_budget` shows "…or turn off Search the web." even when Search was off. Codes without composer text show raw codes: "Orbit could not start this turn (not_configured)…", "(timeout)" and "(weird_code)". The fix note says the composer keeps its text on purpose, and the raw-code fallback already exists. Low impact, because the voice screen now shows the right words.

### Round 1 items retested (all passed)

- **Double tap, one microphone.** In Orbit and in a Claude chat, `dblclick` on desktop opened `getUserMedia` once (`gum=1`). After Stop or Cancel the stream was `ended`. I waited past the shortened cap with no later transcription, and the box kept only "words N my own question" (Stop) or " my own question" (Cancel). With a 1.2 s slow microphone, 4 clicks still opened it once. On phone, a quick second tap at 40 ms lands on Stop, which gives "That was too short…" with one stream ended. At 300 ms it lands on the box. Cancel then released the stream.
- **Talk hidden while dictating.** "Talk with Orbit" isn't in the DOM while recording or while "Transcribing…" shows. It comes back afterwards. This held at all 6 size and theme combinations.
- **Send inside the box.** At 375×812 and 375×600 (light and dark), Send stays at x 312–348 inside a box at 16–359 while idle, recording and transcribing. Cancel is at 162–206 and Stop at 262–306, both 44×44. On desktop, Send is at 1159–1195 inside 438–1206. `scrollWidth` matches the viewport (375 and 1280).
- **Old dictation errors clear.** The offline error clears as soon as the next dictation starts, and stays clear after it succeeds ("draft one back online"). An empty-file error ("This file is empty…") stays through a dictation start and success. It also replaces an earlier offline dictation error and then stays. A new 502 error still shows.
- **Switching chats during "Transcribing…".** Saved to saved, saved to New chat and saved to course chat each leave the new box empty. Each shows "You switched chats while Orbit was transcribing, so those words weren't added. Dictate again here." Contrast is 18.64 in light and 17.95 in dark. The message clears on the next dictation. Staying in the same chat still adds the words. Checked on desktop light and phone dark.
- **Focus to Stop.** Enter or Space on "Dictate a message" moves focus to "Stop recording and transcribe", with a visible outline. Stop then returns focus to the box with the words added.
- **Voice-screen wording.** These were checked at 1280×800 light and dark, 375×812 dark and 375×600 light, in a live region, with no re-listen:
  - 503 `orbit_tool_unavailable` and `not_configured`: "Voice answers aren't available right now. Try again later."
  - 402 `orbit_turn_budget`, 402 `orbit_call_limit`, 413 `context_too_large` and a streamed `orbit_turn_budget` error with Search off: "That question is too big for a voice answer. Try a shorter question."
  - The same codes with Search the web on (request body `"web":true`) add ", or turn off Search the web."
  - 504 `timeout`: "That took too long and stopped. Tap the circle to try again."
  - 502 `orbit_call_failed` and an unknown code: "Orbit couldn't answer that. Tap the circle to try again."
  - 402 `budget`: "You've used your AI allowance for now. Close voice to open Usage." After closing, the composer shows "Open Usage", which opens Settings > Usage.
  - Busy, quiz, 401, 429 and offline keep their own lines.
  - Error contrast is 6.90 in light and 7.84 in dark. The typed draft was kept every time.

### Regression pass (all passed)

- **Dictation never sends.** No `/api/orbit`, `/api/images` or `/api/chat` POST came from any dictation run. Emoji and accents were appended. Every transcribe error had its own text. The 15,000-character limit kept the typed text exactly.
- **Composer state kept.** Image mode (chip and "Describe an image"), the one-message search chip and a `.txt` file chip all stayed after dictation.
- **Talk with Orbit.** The microphone opens only on the press. "One AI answers…" changes to "Answered by Claude Haiku 5.5 (Anthropic)." Two exchanges were saved and are still there after a reload, each with Read aloud. End returns focus to Talk. The Tab cycle stays inside. Interrupt while "Thinking…" aborts the request (`net::ERR_ABORTED`) and listens again, on phone and desktop. In the quiz chat, Talk is disabled with "Voice isn't available in quiz chats." and Dictate still works. Talk and Dictate are disabled while a reply streams.
- **Read aloud.** With cloud speech mocked, it shows "Stop reading" and POSTs the answer. It's absent on image replies and never shown while streaming.
- **Server.** Signed out: the voice POST and both preview GETs return 401. Student B using A's chat, course or quiz chat returns 404, and the previews return 404. Bad bodies return 400, 15,001 characters returns 413, and A's own quiz chat returns 409 `voice_quiz_chat`.
- **Four chats.** "Ask by voice" is unchanged (36px, 32px cancel). Dictation appends without sending, and voice conversation sends `/api/chat` turns.
- **Contrast and layout.** Privacy line 9.29 (light) and 9.98 (dark). "One AI answers" 6.69 and 7.66. No sideways scroll at any size. Reduced motion turns off the dot and orb animations.
- **Unit tests.** `npx vitest run` on `components/orbit-voice.test.tsx`, `lib/voice`, `app/api/orbit/voice-route.test.ts`, `lib/orbit/tool-route-voice.test.ts`, `app/api/transcribe` and `app/api/speak`: 7 files, 89 tests passed.

### Not checked, and why

- Live transcription, live voice answers, live search and real cloud speech. They need live models, and live tests aren't allowed on #146.
- Audible browser voices: headless Chrome has none.
- A real phone and OS-level microphone prompts: I used Playwright touch emulation and a fake device. No sign-in link or redirect went to port 3000.

### Test files added or changed

None. The bug is about component mounting and timers, which the repo's node-only Vitest can't render. The scratch harness above shows it.
