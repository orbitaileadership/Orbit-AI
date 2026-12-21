Part of #146

## Voice in Orbit: dictation, voice conversation and read aloud (PR 9b)

### What students can now do

- **Dictate a message.** A microphone button beside Orbit's message box turns speech into text and puts it in the box. Nothing is sent until the student checks it and presses Send. It works in Create image mode too (it fills the description).
- **Talk with Orbit.** A second button opens the voice screen: the student speaks, Orbit answers out loud with a short answer, and both stay in the chat as text. One AI answers (Claude Haiku 5.5, or GPT-6 Luna if Haiku is unavailable), and the screen says which one. It searches the web only if the student turned on "Search the web".
- **Hear an answer read aloud.** Listen under a finished answer works as before.
- If something goes wrong (out of allowance, another answer running, signed out, offline, a quiz chat), the voice screen says so in voice words and pauses, instead of quietly listening again. On an allowance refusal it says to close voice to open Usage.
- **Voice in a course chat with "Only my course material" on** stays course-only: Orbit answers out loud only from the student's course files (or says it couldn't find it there), and never searches the web. In a chat that already has files, voice answers read those files too.
- **Leaving Orbit while dictating** (opening a Claude, GPT, Gemini or Grok chat) cancels the dictation: the microphone turns off and nothing is transcribed. Opening Orbit while dictating in one of the four chats does the same there.
- After closing the voice screen, the line under the message box uses the same plain words as the voice screen, never a code. If another Orbit answer is running on the student's account, both say so ("Another Orbit turn is running on your account."), not "this chat".
- **Also fixed for the four chats:** double-tapping the microphone button no longer leaves the microphone on after Stop (which could later transcribe again, at a cost, and add words nobody asked for).

Voice only starts when the student presses one of these buttons. The browser asks for the microphone first.

### What changed

**Server**
- `config/orbit.ts`: `ORBIT_TOOLS.voiceModels` = Claude Haiku 5.5, then GPT-6 Luna (existing model IDs; no price, limit or model change).
- `lib/orbit/tool-route.ts`: the voice order goes through the existing `toolOrder` / `chooseToolModel`, comes first, and ignores the thinking level.
- `app/api/orbit/route.ts`: `voice: true` is a tool turn (one AI, no voting, planner or specialist, whether adaptive Orbit is on or off), capped at 1,200 output tokens, with no thinking level. Refused before anything is saved, leased or charged: `voice` not a boolean, voice with Continue, with new files or with a quiz start (400), voice in a quiz chat (409 `voice_quiz_chat`), no voice AI available (503). Continue on a cut-off voice reply stays on the same AI as a normal text turn at 4,000 tokens, never swapped. New `GET /api/orbit?tools=voice` names the AI before the student speaks (same choice function as the question) and, for the student's own saved chat, whether it is a quiz chat.
- `lib/chat/turn.ts` (Orbit policy only): a voice Orbit turn's cap is `VOICE_MAX_OUTPUT` (1,200), which sizes the reservation, the search and summary checks and the AI's answer; no thinking level is sent. The four chats' path is unchanged.

**Voice components** (only new optional props; the four chats don't pass them and behave as before)
- `components/voice-button.tsx`: `size="large"` (44px buttons, reduced-motion dot and spinner, focus moves to Stop when recording starts), `label`, `describedBy`, `onState`.
- **Shared fix, four chats included** (`components/voice-button.tsx`, new `lib/voice/recorder.ts`): one recording at a time. A double tap opens the microphone once; a microphone that arrives after Stop, Cancel or leaving the page is released at once; each recording's 5-minute limit belongs to it and is cleared when it stops. Before, a double tap kept the microphone on after Stop, and 5 minutes later made a second paid transcription and added words to the box. This bug was already on `main` in the four chats' "Ask by voice".
- `components/voice-mode.tsx`: `onSend` may return `{ error }` (shown on the screen, then Paused), `notes` (extra lines), `size="large"` (44px voice picker, smaller circle on short phones, the screen scrolls so End stays reachable).
- `lib/voice/client.ts`: clear text for paused, signed out and offline (they used to show "Couldn't turn that into text."). This text also shows in the four chats.

**Orbit screen** (`components/orbit-chat.tsx`)
- "Dictate a message" and "Talk with Orbit" beside Send, 44px. "Your voice is sent to OpenAI to turn into text." while recording. A transcript that would pass 15,000 characters is refused with the existing "too long" text, never cut, and the typed text stays.
- The voice screen names the AI ("One AI answers: Claude Haiku 5.5 (Anthropic)." then "Answered by …"), says "Orbit sends what it hears as your question.", "Voice gives short, quick answers. Turn on Search the web if you need recent facts.", and Tavily's line when Search the web is on. With "Only my course material" on, the short-answers line is "Voice gives short, quick answers, only from your course material." instead (fix round 3).
- A voice turn never changes the typed draft, file chips, image mode or a one-message search. Listen isn't shown on failed replies.
- Talk with Orbit is hidden while dictation records or transcribes (one microphone at a time; Send stays inside the box on phones). A dictation's old error clears when the next one starts or works; other errors stay. Words dictated in one chat are dropped, with a short message, if the student switched chats while they were being transcribed.
- The voice screen has its own refusal wording: "Voice answers aren't available right now. Try again later.", "That question is too big for a voice answer. Try a shorter question." (naming Search the web only when it was on), and "You've used your AI allowance for now. Close voice to open Usage." Typed turns keep their text.

**Fix round 2** (after merging `main` with PR 7a #166 and PR 7b #167, and tester round 2)
- **Merge:** a merge commit from `origin/main` `a6c0004`, no rebase. Both PRs' behaviour is kept: `POST /api/orbit` checks `voice` and `courseOnly` (each a boolean; neither with a quiz start); a voice turn is always a tool turn; a quiz chat refuses voice with 409 `voice_quiz_chat` and course-only with 400 `course_only_quiz`; the engine body carries both `courseOnly` and `voice`. The Orbit screen keeps the voice preview and PR 7a/7b's files and course-only preview, and a voice send carries `courseOnly` exactly like a typed send. Talk with Orbit is also hidden in a chat the screen knows is a quiz chat from PR 7b's saved mode.
- **Decision, voice in a course-only chat:** allowed, and it stays course-only (the smaller safe option; nothing new is refused). The engine already combines both: the same course files and the strict course prompt (answer only from `[S#]` passages or say "I couldn't find this in your course files"), plus the spoken-reply rules, the 1,200-token cap, no tools, and the voice order (Haiku, then Luna, never swapped). It never searches: the screen never sends Search the web with course-only, and the server refuses `web` with course-only (400 `course_only_web`), as for a typed question. PR 7b's refusals (no course, removed section, another student's course) apply to voice too, before anything is saved or charged. Voice with `courseOnly: false` turns it off, as a typed send does.
- **Voice with files in the chat:** unchanged from PR 9b: a voice turn sends no new files (400), and a chat's existing files are read on the voice AI (both read PDF pages; if one ever can't, refused before any charge).
- **Leaving a screen cancels its dictation** (tester round 2, major): `VoiceButton` takes an optional `active` prop (default true). When it turns false, the recording is cancelled through the shared recorder: the microphone is released, a start still waiting for the browser's prompt is aborted, and nothing is transcribed (`cancelIfInactive`). Orbit passes `active={visible}` and closes its voice screen when hidden; the four chats pass `active={!orbitMode}` and close their voice screen when Orbit opens (`app/chat/chat-app.tsx`, two small additions). A transcription that already started still arrives in its own box.
- **Composer wording after voice** (tester round 2 note): a voice refusal now shows voice words under the message box too (`voiceComposerText`): Search the web only when it was on, never a raw code such as "(not_configured)" or "(timeout)", and without the voice screen's own directions ("Tap the circle", "Close voice"); the allowance line is followed by Open Usage.

**Fix round 3** (review round 2 minor defect 1, tester round 3 bugs 1–2; wording only, `components/orbit-chat.tsx`)
- **Busy wording:** a voice turn refused because another Orbit turn is running (409 `orbit_busy`, which is account-wide) now says "Another Orbit turn is running on your account. Wait a moment, then tap the circle." on the voice screen, and "Another Orbit turn is running on your account. Wait a moment and try again." under the message box after the voice screen closes (`VOICE_COMPOSER_TEXT.wait`). Before, both said "Orbit is still busy with this chat", and the message box told the student to tap a circle that was gone.
- **Voice in a course-only chat:** `voiceNotes` takes `courseOnly`. With Only my course material on, the voice screen says "Voice gives short, quick answers, only from your course material." and no longer says "Turn on Search the web", which that chat refuses; there is no Tavily line.
- Tests: the tester's `components/orbit-voice-r3.test.tsx` (no voice-screen directions in the composer for any code, any letter case) passes unchanged; `components/orbit-voice.test.tsx` checks `/tap the circle/i` across all codes, the account-wide busy wording on both screens, and the course-only voice notes.

**Docs**: `docs/ORBIT_MODE.md` (dated note), `docs/handoffs/2026-12-19-orbit-only.md` (PR 9b section).

### Cost

Prices from `config/voice.ts` and `config/models.ts`, unchanged. A plain Orbit question is about $0.0107.

| Use | Estimate | Against plain | Inside the $0.15 turn? |
|---|---|---|---|
| Dictation, 15 s | $0.00075 (reserved $0.0015); up to $0.015 for 5 min | added | No (own request) |
| Voice answer (Haiku 5.5) | about $0.0004; reserved about $0.0008 | well under 1× | **Yes** |
| Spoken reply, 500 characters | $0.010 (OpenAI) or $0.025 (ElevenLabs); browser voices free | added | No |
| **One voice exchange** | **$0.0111 to $0.0261** | 1.0× to 2.5× | answer only |
| Search on | about +$0.0085 | +0.8× | Yes |
| Longest spoken answer (1,200 tokens ≈ 4,800 characters) | about $0.096 or $0.24 | up to 22× | No; bounded only by the allowance |
| Filler clips ("Hmm…"), once per cloud voice per browser (14 requests, 185 characters) | about $0.0037 or $0.0093 | one time | No |
| Read aloud, 3,000-character answer | $0.06 or $0.15 | 5.6× to 14× | No |

The answer and its search count against the turn's $0.15 / 8 calls. Transcription and speech are their own requests, bounded by their per-request caps and the student's allowance. No price, allowance or limit changed.

### How it was tested

All local, synthetic accounts, `LIVE_MODELS` off, fake provider replies. No live model, transcription, search or speech call.

- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 215 files, 2,549 tests pass (fix round 3; 214 files, 2,541 tests in fix round 2 after the merge; 213 files, 2,526 tests on the merge commit alone)
- `npm run build`: pass (one existing font warning)
- Final run before opening this PR (at the review-passed code, `LIVE_MODELS` off): lint pass, typecheck pass, `npm test` 215 files / 2,549 tests pass, build pass (same font warning).
- New tests: `app/api/orbit/voice-route.test.ts` (Haiku, Luna on pause, none → 503 with nothing reserved, 1,200 cap with no tools and `fast`, reservation sized at 1,200, `parentRequestId`, $0.15 refusal, search only with Search the web, partial, Continue on Haiku at 4,000, failure with no second AI, Stop, lease and busy, new chat in a course, quiz chat 409, bad bodies 400, 401/403/flag off, `?tools=voice`), `lib/orbit/tool-route-voice.test.ts`, `components/orbit-voice.test.tsx` (now also the Talk-while-dictating, error-clearing, chat-switch and voice-wording checks), `lib/voice/recorder.test.ts` (fake microphone: opened once on a double tap; after Stop or Cancel no live track and nothing more transcribed; a late microphone released; separate 5-minute limits). No test that predates this PR was edited. Fix round 2 adds `app/api/orbit/voice-course-only-route.test.ts` (voice in a course-only draft and chat with adaptive on and off: Haiku, strict prompt and passages, VOICE_PROMPT, 1,200 cap and reservation, no tools; Luna when Haiku is paused; none → 503 with nothing done; `web` → 400 `course_only_web` with no search; no course, removed section, quiz chat and another student's course refused before anything is saved; turning it off by voice; voice in a chat with files), recorder tests for a hidden screen (recording or still asking for the microphone: tracks released, nothing transcribed, even after the 5-minute limit), and checks of the request body with `courseOnly`, the `active` wiring and the composer wording. No test from `main` was edited.
- Phone and desktop checks, tester round 1 (`docs/reviews/feature-146-orbit-only-9b-tester.md`, headless Chrome with a fake microphone, 375×812, 375×667, 375×600 and 1280×800, light and dark, mocked transcription and speech): dictation, the voice screen, every refusal, read aloud, signed-out and other-student checks passed. 5 bugs found, all fixed in fix round 1: (1, major) double tap left the microphone on and transcribed again later; (2) Send poked past the box at 375px while recording; (3) Talk with Orbit stayed enabled while dictating; (4) a dictation error stayed after a retry worked; (5) the voice screen used text-chat wording. Tester round 2 (retest of fix round 1, HEAD `673c4a3`): all 5 round 1 bugs fixed. 1 new bug (major): switching from Orbit to a four-AI chat while dictating left Orbit's microphone recording with no Stop on screen, and at the 5-minute limit it made a paid transcription and filled Orbit's box (the reverse direction was already on `main`). Fixed in fix round 2 (both directions). Notes: the composer showed typed-chat wording or raw codes for voice refusals after closing voice (fixed in fix round 2); keyboard Cancel leaves focus on the page body (not changed; recoverable with Tab). Retest of fix round 2 (tester round 3, HEAD `a572225`, 1280×800, 375×812 and 375×600, light and dark): leaving Orbit while dictating (recording, or still waiting for the microphone prompt) released the microphone at once and made 0 transcriptions, even past the recording limit; the reverse (dictating in Claude, then opening Orbit) did the same, and an open voice screen on either side closed with 0 transcriptions and 0 answers sent. A transcription already under way landed only in its own box. Voice in a course-only chat sent `courseOnly: true` and no `web`, answered on Haiku with no tools and no search, and was saved as course-only; the real route refused no course, a quiz chat, another student's course, `web` with course-only, bad values and signed-out use before anything was saved or charged. 2 minor wording bugs found, both fixed in fix round 3: (1) after closing voice for "busy", the message box said "tap the circle" and "this chat" (busy is account-wide); (2) voice in a course-only chat said "Turn on Search the web". Notes, not changed in this PR: a four-AI transcription in flight is lost when the student opens Orbit and then taps that AI again (same on `main`); leaving Orbit while a voice answer is thinking finishes it as saved text instead of stopping it; keyboard Cancel leaves focus on the page body. Found in passing, outside this PR: Ctrl+K in Orbit opens the four chats' hidden search dialog and blocks clicks until Escape (separate follow-up). Retest of fix round 3 (tester round 4, HEAD `e89e7ed`, 1280×800 and 375×812, light and dark): no bugs. The busy wording on the voice screen and under the message box is correct (contrast 6.90:1 / 7.84:1 and 18.64:1 / 17.95:1); voice in a course-only chat shows the course-only notes with no Tavily line; leaving Orbit while dictating still releases the microphone with nothing transcribed; voice, typed, offline and image regressions pass.

### Reviewer verdict

PASS in reviewer round 3 (at `c48c4fb`), **HUMAN REVIEW REQUIRED**: `docs/reviews/feature-146-orbit-only-9b.md`.

Second-model review: an independent second model reviewed `92b7b11`: PASS, no blocking defects. It verified reserve → call → reconcile with the 1,200-token cap; refusals before anything is saved, leased or reserved; Haiku then Luna, with 503 and no swap; ownership checks; no logging of message content; and the microphone release. Two notes for the human reviewer:
1. Hiding the voice screen doesn't cancel a transcription that was already uploaded: it is reserved and settled as usual, which matches what the student agreed to by speaking.
2. Voice with Search the web on (not course-only) runs one reserved search sized to the 1,200-token cap. Please confirm this is the intended product behaviour.

### HUMAN REVIEW REQUIRED

- Adds paid calls from Orbit (transcription, a voice answer, an optional search, speech) and changes the shared engine's Orbit policy: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `config/orbit.ts`, `components/orbit-chat.tsx`, `components/voice-mode.tsx`, `components/voice-button.tsx`, `lib/voice/recorder.ts` (new, fix round 1), `lib/voice/client.ts`, `app/chat/chat-app.tsx` (fix round 2: the four chats' dictation is cancelled and their voice screen closed when Orbit opens). Voice in a course-only chat combines two paid paths (fix round 2 decision above).
- Not touched: `lib/billing`, `config/economics.ts`, `config/voice.ts`, `app/api/transcribe/route.ts`, `app/api/speak/route.ts`, `supabase/migrations`, `lib/auth`.

### Not verified yet

- No live voice turn, transcription or speech (live tests aren't allowed on #146). Noah's production check after merge: "Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud: each works."
- Follow-ups: Read aloud is 32px on phones and a refused cloud read returns to "Read aloud" with no message (existing); `/api/speak` has no rate limit or provider-pause check and trims to 600 characters silently; `/api/transcribe` has no provider-pause check; the four chats' voice screen still returns to listening after a refused send; a four-AI transcription in flight is lost when the student opens Orbit and then taps that AI again (also on `main`); leaving Orbit while a voice answer is thinking finishes it as saved text rather than stopping it; keyboard Cancel on a recording leaves focus on the page body; Ctrl+K in Orbit blocks the page until Escape (already on `main`, separate follow-up outside this PR). The privacy page should name OpenAI, ElevenLabs and Tavily.

### Rollback

Revert this PR. Voice turns already saved stay as normal text messages in their chats. No data or settings change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
