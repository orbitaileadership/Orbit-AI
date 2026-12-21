# Review: feature/146-orbit-only-9b (#146 PR 9b, Voice in Orbit)

## Goal

A student in Orbit can dictate a message into the box (checked, then sent by them), have a spoken back-and-forth with Orbit (voice conversation), and hear any answer read aloud, without switching to ChatGPT, Claude, Gemini or Grok. Voice only starts when the student presses a voice control, and every paid call (transcription, the voice answer, a search if they turned it on, and speech) still goes through reserve → call → reconcile inside the existing limits. **Priority: P1.** It's the essential student experience in the Orbit-only direction: PR 10 can't remove the four chats until voice works in Orbit. It touches P0 areas: paid calls, the shared chat engine, ownership, privacy and incomplete states.

**This PR is risky.** It adds paid calls from Orbit: OpenAI transcription, a voice-answer AI call (Claude Haiku 5.5 or GPT-6 Luna), an optional Tavily search, and ElevenLabs or OpenAI speech. It also changes the shared engine's Orbit policy (`lib/chat/turn.ts`). It ends with the `needs-human` label, Slack approval and a second-model review. Never auto-merge.

Part of #146. Baseline: `origin/main` at `25fa649` (PR 9a #165 and PR 7a #166 merged). Branch `feature/146-orbit-only-9b`, worktree `/home/user/Orbit-AI-9b`. This file starts from sections B, C and D–G of `docs/reviews/feature-146-orbit-only-9a.md` and its split note, updated for what is on main now.

Sources: `docs/ORBIT_TOOLS_PLAN.md` sections 2 (Voice), 4 ("Which AI answers" row 2 and the voice bullet), 5 (Dictation and read aloud, Voice conversation, "The one Tools button": dictation and voice stay beside the message box), 7 (cost rows), 8 (paid-call table), 10 (privacy lines), 11 (Dictation, Read aloud, Voice conversation rows and the "1,200 for voice" row), 12 (row 9) and 13 (production check). The issue comment "PR 9 plan" (2026-12-21 15:25) says dictation is never sent automatically; voice conversation uses Claude Haiku 5.5, then GPT-6 Luna, capped at 1,200 tokens, ignores the thinking level and searches only if "Search the web" is on; about $0.011 to $0.026 an exchange; and `/api/speak`'s missing rate limit and provider-pause check is left for a follow-up.

## What exists on main (checked at `25fa649`)

- **Dictation:** `components/voice-button.tsx` (36px mic button, 32px cancel button, a recording timer, and it returns `null` when the browser has no `getUserMedia`/`MediaRecorder`). It calls `lib/voice/client.ts` `transcribeAudio`, which calls `POST /api/transcribe` (`requireAppUser` → `voice_demo` when not live → `voice_not_configured` → `overRateLimit` 12 a minute → 4 MB / audio-type checks → reserve at `VOICE.reservePerMinute` → OpenAI `gpt-4o-mini-transcribe` → settle at `VOICE.pricePerMinute`, `failureState` on error). There's no provider-pause check (`isProviderDisabled("openai")`), and the client error map has no text for `paused`, `not_signed_in` or offline (all show "Couldn't turn that into text. Try again."). Orbit's composer has no mic button.
- **Voice conversation:** `components/voice-mode.tsx`, mounted only by `app/chat/chat-app.tsx:1997` (`onSend` → `send(text, false, { voice: true })`). The microphone opens when the screen opens. The loop is listen → transcribe → **send automatically** → speak the reply → listen again. Fillers ("Hmm…") are fetched once per cloud voice: 14 `/api/speak` requests in parallel, 185 characters in all. If a send is refused and **no new reply appears**, the screen has nothing to show: it doesn't display an error and goes back to listening. Orbit's replies have no `error` field, and a refusal in Orbit usually creates no assistant row. Engine: `lib/chat/turn.ts:226` reads `body.voice`, which adds `VOICE_PROMPT`, turns off tools, Related and automatic search, and sets `fast`. But `:567` gives an Orbit turn `orbitMaxOutput` (4,000), not `VOICE_MAX_OUTPUT` (1,200, `:48`). `/api/orbit`'s `toolTurn` (`app/api/orbit/route.ts:444-537`) has no `voice` in `ToolBody`, and its engine body leaves voice out on purpose (`:520`).
- **Which AI:** `chooseToolModel` (`lib/orbit/tool-route.ts`) walks `toolOrder(files)`: `ORBIT_TOOLS.pageModels` for scanned or picture PDFs, otherwise `searchModels`. It **skips any model that doesn't support the thinking level when one is sent**. `claude-haiku-5-5` and `gpt-6-luna` are not in `THINKING_MODELS` (`config/thinking.ts:8`), so a voice turn that passed the student's thinking level would find no AI. Orbit's default thinking level is `medium`, so the screen sends one by default. Continue on a cut-off tool reply accepts only a saved model in `ORBIT_TOOLS.searchModels` (`route.ts:509`), so a cut-off Haiku or Luna voice reply couldn't be continued today.
- **Quiz chats:** `toolTurn` returns `null` for a quiz chat (`route.ts:484`), so a `voice: true` body there would silently fall to the plain voting path at 4,000 tokens.
- **Read aloud:** `components/speak-button.tsx` sits under every finished Orbit text answer (`components/orbit-chat.tsx:911`) and reads `spokenAnswer(m.content)`. Image replies render through `OrbitImageReply` and have no Listen. `/api/speak`: `requireAppUser` → `speechService()` (null when not live, so the browser's voices are used) → text trimmed to 600 characters → reserve by characters → stream → settle, or uncertain on a broken stream. It has no `overRateLimit`, and `overRateLimit` leaves out `voice-speak` ledger rows anyway (`lib/billing/budget.ts:97`). It also has no provider-pause check.
- **Orbit chat (after 7a and 9a):** a 15,000-character box (`ORBIT.messageChars`), file chips, Create image mode (one message, chip, `ORBIT_IMAGES`), "Search the web" (standing) and "this message" search (`searchOnce`), and the "One AI reads this: …" file line from `GET /api/orbit?tools=files`. `GET ?tools=search` names the AI a search turn would use. The lease is `claim_orbit_turn`.
- **Privacy page:** `app/privacy/page.tsx` is two lines and names no provider (no OpenAI, ElevenLabs or Tavily).

## In scope

- `components/orbit-chat.tsx`: the existing `VoiceButton` (dictation) and a voice-conversation button beside the message box, not inside Tools. Mounts the existing `VoiceMode` for Orbit with `appName` "Orbit", the server-named AI and the newest Orbit **text** reply (image replies excluded). A voice send posts `voice: true`. Read aloud stays as is.
- `app/api/orbit/route.ts`: `voice` in the tool body (boolean only), which takes the tool path with the voice AI order. `GET /api/orbit?tools=voice` names the voice AI before the student speaks, using the same function as the POST. Voice is refused in quiz chats and with new attachments or Continue (item 13).
- `lib/orbit/tool-route.ts` and `config/orbit.ts`: an additive `ORBIT_TOOLS.voiceModels: ["anthropic-haiku-5-5", "openai-luna"]` (existing IDs), chosen through the existing `toolOrder`/`chooseToolModel`, not a second chooser. Voice ignores the thinking level.
- `lib/chat/turn.ts`: a voice Orbit turn gets `min(ORBIT.answerOutput, VOICE_MAX_OUTPUT)` = 1,200 output tokens, with the existing constant and no new literal. The Orbit body passes `voice: true` to the engine so `VOICE_PROMPT`, no tools, no Related and `fast` apply. No thinking level.
- `components/voice-mode.tsx`, `components/voice-button.tsx`, `components/speak-button.tsx`, `lib/voice/client.ts`: **only additive props or error codes** that Orbit needs, such as a way for `onSend` to report a refusal, a 44px size class, or `paused`/`not_signed_in`/offline text. With no new prop passed, the four chats must behave exactly as on main, and their tests must pass unedited.
- Tests (section F), a short dated note in `docs/ORBIT_MODE.md`, `docs/ORBIT_TOOLS_PLAN.md` only where the build differs (with the reason), the PR 9b section of `docs/handoffs/2026-12-19-orbit-only.md`, the tester report `docs/reviews/feature-146-orbit-only-9b-tester.md`, and the PR description `docs/reviews/feature-146-orbit-only-9b-pr.md`.

## Out of scope

- Anything that starts voice by itself: no auto-listening when Orbit opens, no word rule ("say it out loud…") that opens the microphone or calls `/api/speak`, and no automatic read aloud outside the voice screen.
- Changes to prices, allowances, limits, model IDs, fallbacks or existing flags: `config/voice.ts`, `config/models.ts`, `config/economics.ts`, `config/thinking.ts`, `config/context.ts`, and existing keys in `config/orbit.ts`. `lib/billing/*` and `config/economics.ts` must not be in the diff.
- Route accounting changes to `app/api/transcribe/route.ts` and `app/api/speak/route.ts`. The pre-existing gaps stay a follow-up, recorded in the handoff's "Next action": `/api/speak` has no rate limit (note: a shared 12-a-minute limit would trip on the 14 parallel filler requests and the per-sentence requests, so it needs its own count), neither route checks the provider pause, and `/api/speak` trims silently to 600 characters. If the session decides to fix any of them here, it records that on the issue, adds tests, and the file joins HUMAN REVIEW REQUIRED.
- `supabase/migrations` (none expected: voice turns save as text messages with the existing `orbit_details`). `lib/auth`, `proxy.ts`, `app/login`, `app/signup`.
- Voice in the four chats (unchanged), a new voice or speech provider, realtime/streaming speech APIs, saving audio, a voice-mode thinking level, voice in quiz chats, voice with new attachments.
- "Only use my course material" in Orbit (PR 7b, built at the same time in `/home/user/Orbit-AI-7b`), plugins, Python, folders and study modes (PR 8), and removal (PR 10). `lib/orbit/direct-context.ts` (waits for #143). The adaptive planner, voting, specialist and plain paths must behave exactly as on main.
- `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` (feature PRs don't edit them). New dependencies, new outside services, and live model or provider calls (live tests are **not allowed** on #146).

## Coordination with PR 7b

7b ("Only use my course material") is being built at the same time from the same main. Both may touch `toolTurn`'s body and validation in `app/api/orbit/route.ts`, the engine body in `lib/chat/turn.ts`, `components/orbit-chat.tsx`, `components/orbit-tools.tsx` and the shared handoff. Whichever merges second merges `main` and keeps both. A voice turn in a course-only chat follows the engine's existing rule: no search (`wantsWeb` is false when `course_only`), and course material only. The second PR adds a route test for voice in a course-only chat. Neither PR redoes the other's work.

## Done checklist

"Mocked" means fake provider replies. No test or tester check may call a live model, transcription, search or speech API (`LIVE_MODELS=off`). In demo mode `/api/transcribe` returns `voice_demo` and `/api/speak` uses browser voices, so the tester proves the paid paths with mocked network responses (route interception in a temporary folder outside the repo) and says which checks were mocked. Browser checks use synthetic accounts and local Supabase.

### A. Dictation

1. **The button sits beside the box, and nothing is ever sent automatically.** The existing `VoiceButton` sits beside Orbit's message box, not inside Tools. Tapping it starts recording, and tapping again stops and transcribes. The transcript is **appended to the box** (with a space after any typed text) for the student to check, and is **never sent**. No `POST /api/orbit` follows a transcript without a separate Send. Focus returns to the box with the caret at the end. *Proof:* component test with mocked `transcribeAudio`: the text is appended, no orbit request is made, focus moves to the box. Tester at both sizes with a mocked `/api/transcribe`.
2. **The 15,000-character limit.** Dictated text plus typed text uses 7a's limit (`ORBIT.messageChars`). A transcript that would push the box past it is never cut silently: the box gets the existing `TOO_LONG_TEXT` behaviour (or the transcript is refused with a short message), and what was typed stays. *Proof:* component test with a box near the limit.
3. **Composer state is kept.** Appending dictated text is an edit, not a replacement. It keeps image mode, keeps a `searchOnce` whose accepted text still starts the box (`searchOnceAfterEdit`), and keeps file chips. Dictation is disabled while an answer is streaming or an image is being created in that chat. In image mode, dictation fills the image description (recommended, see open decision 3). The description still goes only to OpenAI and still needs the student's press. *Proof:* component tests: image mode kept, `searchOnce` kept, disabled while busy.
4. **The paid call is unchanged and checked.** `/api/transcribe` is reused as is: reserve by length at `VOICE.reservePerMinute`, settle at `VOICE.pricePerMinute`, `failureState` on error, at most 5 minutes and 4 MB, 12 a minute, allowance refused before the call. It isn't counted in an Orbit turn's $0.15 (plan section 8). The course name goes to OpenAI as the transcription hint only when a course is chosen, as in the four chats. *Proof:* diff read (route untouched), and `app/api/transcribe/route.test.ts` passes unedited.
5. **Errors are short, and typed text is kept.** Microphone blocked ("Microphone access was blocked…"), demo or not configured, too short, nothing heard, too long, out of allowance, rate limited, paused, offline and signed out each show one short message in PR 3's error place above the box. Each ends the recording or "Transcribing…" state and leaves typed text and chips in place. Signed out shows "Please sign in again." and offline shows a connection message, not the generic "Couldn't turn that into text." *Proof:* component tests with mocked failures for each code, plus `res === null`. Tester with the microphone blocked in browser settings, offline, and signed out.
6. **Unsupported browser.** Without `getUserMedia` or `MediaRecorder`, the dictation and voice-conversation buttons don't appear (as `VoiceButton` already does) or are disabled with a reason. There's never a dead button. The composer's layout doesn't jump. *Proof:* component test with the APIs removed. Tester in one browser or emulation without them (state which).

### B. Read aloud

7. **Read aloud still works.** The Listen button under each finished Orbit text answer reads `spokenAnswer` (no hidden markers, no `[W#]`/`[S#]` numbers, no Related line). It uses `/api/speak` (reserve by characters → stream → settle; uncertain on a broken stream), plays one answer at a time, and uses the browser's voices when no speech key is set. It isn't shown on streaming, failed or image replies, or on a voice-screen reply that's still streaming. *Proof:* `app/api/speak/route.test.ts` and `lib/voice/voice.test.ts` pass unedited. Component test that Listen is absent on an image reply and a streaming reply. Tester plays one answer with browser voices (demo) and one with a mocked `/api/speak`.

### C. Voice conversation

8. **The student opens it.** A voice-conversation button beside the message box (separate from dictation, with its own name, e.g. "Talk with Orbit") opens the existing `VoiceMode` screen for Orbit. The microphone opens only after that press, through the browser's own permission prompt. Closing it (End, Escape) stops the microphone, any speech and any answer being written, and returns focus to the button, or to the box if the button is now disabled. The button is disabled while an answer is streaming or an image is being created. *Proof:* component test (open, close, focus return, disabled while busy). Tester by keyboard and touch.
9. **One AI, chosen by the server, from config.** A voice send posts `voice: true` to `/api/orbit` and takes the **tool path** (one AI, no voting, no planner, no specialist), whether adaptive Orbit is on or off. The order is `ORBIT_TOOLS.voiceModels` in `config/orbit.ts`: Claude Haiku 5.5 (`anthropic-haiku-5-5`), then GPT-6 Luna (`openai-luna`), through `toolOrder`/`chooseToolModel` with the same strict check as PR 6 (key present, `adaptiveDispatchGate` "ok"). Voice comes before the page-reader order (plan section 4 row 2). In a chat with files, a voice turn uses the voice order (both read images and PDFs, `PDF_INPUT`). If the chosen AI can't read a file in the turn, the turn is refused before any charge and never swapped. None available → `orbit_tool_unavailable` 503, "That tool isn't available right now.", nothing saved, leased or reserved. If the AI fails after the call starts, the turn fails and no other AI is tried. *Proof:* `lib/orbit/tool-route.test.ts`: voice order, first unavailable → Luna, none → null, voice wins over page readers. `app/api/orbit/tools-route.test.ts`: voice → Haiku (mocked adapter); Haiku paused → Luna; both paused → 503 with zero reservations and zero inserts; failure after start → no second adapter call; adaptive on → still the tool path.
10. **Thinking level is ignored, never used to skip an AI.** A voice body with a `thinkingLevel` (Orbit's default `medium` is sent by the screen) still chooses Haiku. The level isn't passed to the adapter or saved on the reply as used. An invalid `thinkingLevel` is still 400. *Proof:* route test: `voice: true, thinkingLevel: "high"` → Haiku answers, no `thinkingLevel` reaches the adapter.
11. **Short answers, inside the limits.** The Orbit policy gives voice turns 1,200 output tokens (`min(ORBIT.answerOutput, VOICE_MAX_OUTPUT)`, existing constants). That applies to the reservation, the search-fit check, the summary-fit check and the adapter's `maxOutput`. The turn has no tools, no Related line, `VOICE_PROMPT`, and `fast: true` as in the four chats. Every paid call in the turn (answer, a search if on, a due summary) names the reply ID as `parentRequestId` and is checked against the turn's $0.15 and 8 calls by `lib/orbit/tool-budget.ts`, unchanged. A cut-off answer is saved as partial and never shown as complete. *Proof:* route test: the mocked adapter receives `maxOutput` 1,200, no `tools`, `fast: true`, and the reservation is sized at 1,200. A budget test that a voice turn over $0.15 is refused before reserve. A partial test.
12. **Search only when the student turned it on.** With the standing "Search the web" on, a voice turn sends `web: true` and the server runs one search before the answer, sending Tavily only the search words, all under one `parentRequestId`. A `searchOnce` ("this message") and the free rule's suggestion don't apply to voice turns, and a voice send doesn't use up or clear `searchOnce`. The voice screen says "Voice gives short, quick answers. Turn on Search the web if you need recent facts." (plan section 4). The Tavily privacy line shows on the voice screen when search is on. *Proof:* route test (`voice: true, web: true` → one search, then the answer). Component tests for the line and for `searchOnce` being untouched.
13. **Strict request rules.** `voice` must be a boolean, and any other type is 400. `voice: true` with `continueReply` is 400. `voice: true` with `attachmentIds` is 400: a voice turn sends no new files, and composer chips stay in place. `voice: true` in a quiz chat is refused before any write or reservation with a clear message (e.g. 409 `voice_quiz_chat`, "Voice isn't available in quiz chats."). It never falls to the voting path, and the voice button is disabled in quiz chats. Another student's chat, a four-AI chat, or a missing chat or course → 404 with nothing saved or charged (existing checks). *Proof:* route tests for each, asserting zero `messages` inserts, zero `reserve` and zero lease claims.
14. **Each spoken turn is a normal saved turn.** The heard question and the answer save as text in the chat, with `orbit-tools-v1` details naming the AI, so a reload shows them and the "One AI reads this" and "More than one AI has read files in this chat" lines count a voice reply's AI from its saved `model_id`. Each utterance is a new turn with its own $0.15. The lease (`claim_orbit_turn`) is taken and released as for other tool turns, so a second utterance while one runs gets `orbit_busy`, not two answers. The first utterance in a new chat creates the chat (in the chosen course, if any), and later utterances go to that chat. The student's typed draft, file chips, image mode and `searchOnce` are as they were after each voice turn. *Proof:* route tests (lease taken and released, busy → 409 with nothing reserved). Component test that the draft and chips survive a voice send. Tester has two exchanges in a new chat and reloads.
15. **The screen names the AI truthfully.** Before the student speaks, the voice screen names the answering AI from `GET /api/orbit?tools=voice`, using the same choice function as the POST: "One AI answers: Claude Haiku 5.5 (Anthropic)." After a reply, it shows the AI that actually answered (from the reply's `model_id`). If Haiku was paused between the preview and the send, the screen says Luna answered, never Haiku. *Proof:* GET route test (Haiku, and Luna when Haiku is paused, with no paid call). Component test that the label follows the reply's model.
16. **Errors and Stop on the voice screen.** Microphone blocked, transcription failed or out of allowance, answer refused (budget, `orbit_turn_budget`, busy, unavailable, quiz chat), rate limited, network lost and signed out each show a short message **on the voice screen** and move to "Paused", where the student can try again or end. A refusal that creates no reply row must still show its message. The screen never quietly goes back to listening after a refused turn (today's gap, see "What exists"). Stop or interrupting a reply aborts the request. The server settles at real cost or uncertain, and saves it as partial, never complete. *Proof:* component tests with mocked refusals (no new reply row) for each code. Route test for an aborted stream's settle state. Tester with the microphone blocked, offline mid-turn, and signed out.
17. **Speech costs and fillers are bounded.** Spoken replies use `/api/speak` (600 characters a request, reserve → stream → settle) or the browser's voices. The filler clips (14 requests, about 185 characters, once per cloud voice per browser) are the existing behaviour, and the PR description states their cost. No speech is requested for a refused or empty reply. *Proof:* reviewer reads the diff. Component test that no `/api/speak` call follows a refused turn.

### D. Privacy, consent and logs

18. **Say which company gets what, before it happens.** Dictation: "Your voice is sent to OpenAI to turn into text." (plan section 10), shown with the dictation control as its description or visible on first use. Voice screen: the same line, plus the answering AI (item 15), plus the existing "Your conversation is saved in this chat as text." and "Voice by ElevenLabs / OpenAI" or "Voices are your browser's own." line from `GET /api/speak`. It also says that what it hears is sent as a question without a check step (e.g. "Orbit sends what it hears as your question."). With Search the web on, the existing Tavily line shows. The always-visible "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. The browser's microphone prompt is never bypassed, and nothing records before a press. *Proof:* component tests for each line. Tester reads each at both sizes.
19. **No content or audio in logs or storage.** No `console.*` or logger call in the changed code includes transcripts, answer text, audio bytes, the course hint, voice IDs tied to a student, or file names. Audio goes to OpenAI and is discarded: it isn't saved to Supabase, `localStorage`, the Cache API or IndexedDB (the existing filler cache holds only the fixed filler phrases). A dictated transcript is saved only if the student sends it. *Proof:* reviewer greps the diff for `console.`/`logger`/`localStorage`/`caches`. Diff read.
20. **Keys stay on the server.** OpenAI, Anthropic, ElevenLabs and Tavily keys are read only in server code (`apiKeyFor`, `speechService`, `searchKey`). No new `NEXT_PUBLIC_` variable, and nothing key-like in client code. *Proof:* diff read, and `npm run build` output.
21. **Sign-in, access and eligibility on the server.** `/api/transcribe`, `/api/speak` and `/api/orbit` (voice POST and `?tools=voice` GET) all start with `requireAppUser` (401 signed out, 403 waitlisted) before any work, and `ORBIT_MODE_ENABLED` off refuses the voice POST and GET. Signed out on screen: "Please sign in again.", with typed text kept. *Proof:* route tests for 401/403 and flag off on the voice POST and GET (existing tests count for the unchanged routes). Tester signed out at both sizes.

### E. Screens

22. **Phone and desktop.** At 375×812 and 1280×800, in light and dark: the dictation button and its recording state (timer, cancel, done), the voice button, the voice screen (orb, Pause/Resume, End, voice picker, the privacy and AI lines, error text) and Listen all fit with no sideways scroll. Text is at least 16px (the `--text-xs` token) and contrast is at least 4.5:1, using only `app/globals.css` tokens and `components/brand.tsx`. **Tap targets added by this PR are at least 44px on phones.** The reused `VoiceButton` is 36px with a 32px cancel, and the voice picker `select` is about 32px. Make them 44px in Orbit through an additive prop or class, or record a decision (open decision 5). On short phones (375×600, 375×667) the box, Send and the new buttons stay on screen (PR 3's rule). The voice screen fits 375×600 with End reachable. *Proof:* tester report with both sizes and both themes, plus short phones. `app/design-tokens.test.ts` passes.
23. **Keyboard and screen readers.** Every new control has an accessible name ("Dictate a message", "Talk with Orbit" or the chosen wording), distinct from Send and Listen. The recording timer and "Transcribing…" are announced politely. The voice screen is a modal dialog: focus starts on the orb, Tab stays inside, Escape ends it, and focus returns on close (`VoiceMode` already does this, so check it in Orbit). Its status changes (listening, thinking, speaking, paused, errors) are announced politely. Reduced motion is respected for the orb and the recording dot. *Proof:* component tests for names and focus return. Tester by keyboard only and with reduced motion on.
24. **Empty, loading and error states.** Nothing heard → "Didn't catch that…", and it pauses or listens again as in the four chats. A very short recording → the existing "too short" message. Every failure ends the loading state, and nothing spins forever. *Proof:* component tests. Tester.

### F. Tests, checks and unchanged code

25. **Tests to add** (all with fake providers):
    - `lib/orbit/tool-route.test.ts` (or a new `tool-route-voice.test.ts`): voice order, its place before the page readers, thinking level ignored, none available.
    - `app/api/orbit/tools-route.test.ts` (or a new `voice-route.test.ts`): voice → Haiku, Luna on pause, none → 503 with zero reservations, 1,200 cap, no tools, `fast`, `parentRequestId`, $0.15/8-call refusal, voice + web, lease/busy, quiz chat refused, `voice: "yes"` → 400, voice + `continueReply`/`attachmentIds` → 400, failure after start with no second adapter, thinking level ignored, adaptive on → tool path, `?tools=voice` GET (owner, flag, 401).
    - Component tests for Orbit's dictation (append, never send, limit, errors, image mode, `searchOnce`), the voice button (open, close, focus, disabled while busy, in quiz chats and in unsupported browsers), voice-screen refusals with no reply row, the privacy and AI lines, and Listen absent on image or streaming replies.
    - Existing `app/api/transcribe/route.test.ts`, `app/api/speak/route.test.ts` and `lib/voice/voice.test.ts` cover the reused routes. Add cases only if something there changes.
26. **The four chats are unchanged.** Dictation, voice conversation, read aloud and image creation in ChatGPT, Claude, Gemini and Grok behave exactly as on main: their policy in `lib/chat/turn.ts` is untouched (voice still 1,200 on `/api/chat`), and `VoiceMode`/`VoiceButton`/`SpeakButton` behave the same when the new optional props aren't passed. Every existing test in `app/api/chat/*.test.ts`, `app/api/transcribe/route.test.ts`, `app/api/speak/route.test.ts`, `lib/voice/voice.test.ts`, `app/chat/*.test.ts(x)` and the existing Orbit tests passes **unedited**. The PR description lists any edited existing test and why, and the reviewer decides. *Proof:* `git diff main...HEAD -- '*.test.ts' '*.test.tsx'` shows only additions or listed edits. Tester has one voice exchange and one dictation in a four-AI chat (mocked).
27. **Plain Orbit answers are unchanged.** A typed Orbit question with no voice, files, search or image mode takes the same path as on main (voting or adaptive) with no new paid call. Text tool turns keep 4,000 tokens and the student's thinking level. *Proof:* existing Orbit tests pass unedited. Route test that a non-voice tool turn still gets 4,000 and the thinking level.
28. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` all pass on the final commit, with results pasted in the review. No live calls were made.
29. **Scope and files.** Only the files in "In scope", their tests, and the review, tester, handoff and PR description files. No harnesses, mock servers, screenshots, scripts, logs or temp configs committed. No new dependency and no migration.

### G. Docs and release

30. **Cost per question in the PR description and handoff** (plan section 7 estimates, prices from `config/voice.ts` and `config/models.ts`, unchanged; a plain Orbit question is about $0.0107):

    | Use | Estimate | Against plain | Inside the $0.15 turn? |
    |---|---|---|---|
    | Dictation, 15 s | $0.00075 (reserved $0.0015); $0.003 a minute, up to $0.015 for 5 min | added to the question | No (own request) |
    | Voice answer (Haiku 5.5, about 2,000 in / 350 out; $0.10 / $0.50 per M) | about $0.0004; reserved at 1,200 out, about $0.0008 | well under 1× | **Yes** |
    | Spoken reply, 500 characters | $0.010 (OpenAI) or $0.025 (ElevenLabs); browser voices free | added | No |
    | **One voice exchange** (15 s + answer + 500 characters) | **$0.0111 to $0.0261** | 1.0× to 2.5× | answer only |
    | Search on | about +$0.0085 | +0.8× | Yes |
    | Longest spoken answer (1,200 tokens ≈ 4,800 characters, 8 requests) | about $0.096 (OpenAI) or $0.24 (ElevenLabs) | up to 22× | No; bounded only by the allowance |
    | Filler clips, once per cloud voice per browser (185 characters) | about $0.0037 (OpenAI) or $0.0093 (ElevenLabs) | one time | No |
    | Read aloud, 3,000-character answer | $0.06 or $0.15 | 5.6× to 14× | No |

    The PR description says which rows are inside the $0.15 turn limit and which are only bounded by the allowance and per-request caps, and that no price, allowance or limit changed.
31. **Docs.** A short dated note in `docs/ORBIT_MODE.md` (voice in Orbit: one AI, Haiku then Luna, 1,200 tokens, no thinking level, explicit controls only, dictation never sent automatically). `docs/ORBIT_TOOLS_PLAN.md` only where the build differs, with the reason. A handoff PR 9b section with decisions, checks and "Next action", which includes: Noah's production check row ("Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud: each works."); that the privacy page should name OpenAI (audio and transcripts), ElevenLabs (spoken text) and Tavily; the `/api/speak` rate-limit and provider-pause follow-up and the `/api/transcribe` provider-pause gap; and, for `docs/CURRENT_STATE.md` after merge, "Orbit has dictation, voice conversation and read aloud." An issue comment for each feature-session decision. No "fix/close/resolve #<number>" wording.
32. **Ends at step 8.** The `needs-human` label, no auto-merge, `Part of #146` in the description, and the second-model review that `docs/DECISIONS.md` asks for on paid-call and engine changes, with its result recorded in the PR description and handoff.

## Safeguards that apply (AGENTS.md)

- **Server-side secrets:** provider and speech keys only in server code (item 20).
- **No student content in logs:** transcripts, answers, audio and the course hint are never logged or stored outside the saved chat text (item 19).
- **Ownership and RLS:** the voice POST and GET use the existing `user_id` + `orbit_mode` checks, with course and file ownership before any write, lease or charge. Another student's chat is refused (items 13, 21).
- **Eligibility and early access:** `requireAppUser` on every route touched or reused (item 21). No change to `lib/auth`.
- **Reserve → call → reconcile:** transcription, the voice answer, a voice search, a due summary and every speech request each reserve before and settle after, including failures, Stop and broken streams. The voice answer and its search stay inside the $0.15 / 8-call turn limit (items 4, 7, 11, 12, 16, 17).
- **No silent model substitution:** voice AI from a disclosed config order, chosen before any paid call, never swapped after it starts, and the screen names the AI that really answered (items 9, 15). A quiz-chat voice body is refused, never quietly sent to voting (item 13). No silent provider substitution for speech beyond the existing disclosed ElevenLabs → OpenAI → browser order shown on the screen.
- **Truthful states:** a refused, stopped or cut-off voice turn is never shown or spoken as complete, and a refusal is shown on the voice screen (items 11, 16). Dictated text is never silently cut (item 2).
- **Consent:** the microphone opens only after the student's press, through the browser prompt. The disclosure lines come first (items 8, 18).
- **Payments disabled:** nothing touches billing activation.
- **Config in `config/`:** `ORBIT_TOOLS.voiceModels` is added to `config/orbit.ts` with existing IDs. The 1,200 cap reuses `VOICE_MAX_OUTPUT`, and prices come from `config/voice.ts` and `config/models.ts`, unchanged.

## Human review needed

- **HUMAN REVIEW REQUIRED:** this PR adds paid live-provider calls from Orbit and changes the shared engine. The files are `app/api/orbit/route.ts` (the voice tool path and `?tools=voice`), `lib/chat/turn.ts` (Orbit policy: voice cap, voice body), `lib/orbit/tool-route.ts` and `config/orbit.ts` (voice AI order, thinking level ignored for voice), and `components/orbit-chat.tsx` with any `components/voice-mode.tsx`/`voice-button.tsx`/`lib/voice/*` change (calls `/api/transcribe`, `/api/orbit` voice and `/api/speak` from Orbit). Noah or Jake approves in Slack, after the second-model review.
- **HUMAN REVIEW REQUIRED** if the diff touches `lib/billing/*`, `config/economics.ts`, `config/voice.ts`, or accounting in `app/api/transcribe/route.ts` or `app/api/speak/route.ts`. None is expected.
- **HUMAN REVIEW REQUIRED** if a file under `supabase/migrations` appears. None is expected, and it would also need the user's go-ahead first.
- Not expected: `lib/auth`, `proxy.ts`, `app/login`, `app/signup`. If any appears, HUMAN REVIEW REQUIRED, and it's likely out of scope.
- **Live paid model tests:** not allowed on #146. Noah's production check after merge (plan section 13): "Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud: each works." It uses real allowance.

## Open decisions for the feature session

1. **Continue on a cut-off voice reply.** Today Continue only accepts AIs in `searchModels`, so it would fail on Haiku or Luna. Recommended: allow Continue on a tool reply whose saved AI is in `voiceModels` too, staying on the same AI as a text turn at 4,000 tokens, never swapped. The voice screen itself never offers Continue. The alternative is to hide Continue on voice replies with a short note. Either way, no "unavailable" error for a valid Continue. Test it.
2. **Voice in quiz chats.** Recommended: refuse (button disabled, server 409) rather than send voice through voting. The four chats aren't affected.
3. **Dictation in image mode.** Recommended: allowed (fills the description, still explicit Send to OpenAI). The 9a checklist had suggested hiding it. The voice-conversation button ignores image mode: voice turns are always questions and never call `/api/images`.
4. **How `VoiceMode` learns about a refusal.** Recommended: an optional `onSend` result, e.g. `{ error }`, or an optional prop, used only by Orbit, so the four chats are unchanged. The four chats have the same silent-return gap; fixing it there is a follow-up, not this PR.
5. **44px for reused voice controls on phones.** Recommended: an additive size prop or class on `VoiceButton` (mic and cancel) and the voice picker used by Orbit only. Otherwise, record it with the existing 36px Send/Tools follow-up.
6. **`/api/speak` rate limit and provider pause** stay a follow-up (issue comment "PR 9 plan"). The handoff should note that a shared 12-a-minute limit would block the filler and sentence requests, so it needs a speech-specific count. `/api/transcribe` also has no provider-pause check: same follow-up.

## Rounds

| Round | Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|---|
| 0 | 2026-12-21 | (this commit) | Checklist written | None yet | None (docs only; no code to check) |
| 1 | 2026-12-21 | `d478a63` (build `fccb26d`) | CHANGES_REQUESTED | 5 (1 major, 4 minor); see "Review round 1" | lint, typecheck, test (208 files, 2,454 tests), build: all pass |
| 2 | 2026-12-21 | `a572225` (merge `3d63af3` with main `a6c0004`, fix round 2) | PASS (ready for human review; HUMAN REVIEW REQUIRED stays) | 0 blocking; 1 minor non-blocking wording defect, 2 notes; see "Review round 2" | lint, typecheck, test (214 files, 2,541 tests), build: all pass |
| 3 | 2026-12-21 | `e89e7ed` (fix round 3 `92b7b11`, tester rounds 3 and 4) | PASS (ready for human review; HUMAN REVIEW REQUIRED stays) | 0 defects; round 2 defect 1 fixed; PR description placeholders to fill before the PR opens; see "Review round 3" | lint, typecheck, test (215 files, 2,549 tests), build: all pass |

## Review round 1

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED stays (see below).

- Date: 2026-12-21. Commit reviewed: `d478a63` (build `fccb26d`, tester report `d478a63`). Base: `origin/main` `25fa649`, fetched again at the end of the review; it hasn't moved (PR 7b not merged yet).
- Inputs: `git diff origin/main...HEAD`, `git log`, the PR description (`docs/reviews/feature-146-orbit-only-9b-pr.md`), the PR 9b handoff section, and the tester report (`docs/reviews/feature-146-orbit-only-9b-tester.md`).

### Checks I ran (local, `LIVE_MODELS=off`, provider keys unset, through the session's safe-env wrapper; no dev server, no live or paid call)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `npm test`: pass, 208 files, 2,454 tests.
- `npm run build`: pass (exit 0), with one existing warning ("Failed to find font override values for font `Google Sans`").

### Scope

`git diff --stat origin/main...HEAD`: 16 files. Code: `app/api/orbit/route.ts`, `components/orbit-chat.tsx`, `components/voice-button.tsx`, `components/voice-mode.tsx`, `config/orbit.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `lib/voice/client.ts`. Tests (new only): `app/api/orbit/voice-route.test.ts`, `components/orbit-voice.test.tsx`, `lib/orbit/tool-route-voice.test.ts`. Docs: `docs/ORBIT_MODE.md`, the handoff, and the review, tester and PR files. All are in scope. No harness, screenshot, script, log, temporary config, dependency or migration. No existing test edited (`git diff --diff-filter=M` lists no test file). `lib/billing`, `config/economics.ts`, `config/voice.ts`, `app/api/transcribe`, `app/api/speak`, `lib/auth`, `proxy.ts`, `supabase/migrations` are untouched.

### Problems (most serious first)

**Defects**

1. `components/voice-button.tsx:69` (`start()`) — **Major.** There's no guard while `getUserMedia` is pending, so a double tap on "Dictate a message" starts two `MediaRecorder`s. Only the second is kept in `rec.current`. The first keeps the microphone live after Stop, and at its own 5-minute timer it makes a second paid `/api/transcribe` call and adds words to the box the student never asked for (tester bug 1, reproduced). This breaks the consent safeguard (the microphone stays on after the student stopped) and adds a paid call with no student action. It was already on main in the four chats, but 9b puts this button beside Send in Orbit, so it is fixed here. Decision for the feature session to record on the issue: fix the shared component. This is a bug fix, not a behaviour change for the four chats; the PR description must list it. — **Done looks like:** a second `start()` while one is starting or recording does nothing (a synchronous ref set before `await getUserMedia`, cleared on failure and when the recorder stops). If a stream still arrives after Stop, Cancel or unmount, its tracks are stopped at once and no recorder or timer is created. The 5-minute timer belongs to its own recorder and is cleared on stop. A test proves it in the node test setup (for example by moving the start logic into a small function that takes `getUserMedia` and `MediaRecorder` as arguments, and calling it twice with fakes): `getUserMedia` is called once, and after stop no track is live and no transcription is made. The tester repeats the double tap in Orbit and in one four-AI chat: one stream, released on Stop, no later transcription.

2. `components/orbit-chat.tsx:293` (`voiceButtonState`) and `:928` — **Minor.** "Talk with Orbit" stays enabled while dictation is recording or transcribing, so the voice screen opens a second microphone stream while dictation keeps recording behind the modal, and dictation is still recording after the screen closes (tester bug 3). — **Done looks like:** `voiceButtonState` takes the dictation state, and Talk is disabled (or hidden, see item 3) while dictation isn't idle. The pure test in `components/orbit-voice.test.tsx` covers it.

3. `components/orbit-chat.tsx:921-930` (the row beside Send) — **Minor.** At 375px wide, while dictation records, the recording controls plus Talk push Send 9px past the box's right edge (tester bug 2; 375×812, 375×667 and 375×600). — **Done looks like:** while recording, every control stays inside the box at 375px (for example, hide Talk while dictation isn't idle, which also covers item 2, or let the row shrink). The tester confirms at 375×812 and 375×600, light and dark, and at 1280×800.

4. `components/orbit-chat.tsx:847-851` (`dictated`) — **Minor.** A dictation error ("You're offline…", "Voice works once live answers are turned on.", "That's too long…") stays above the box after the next dictation succeeds, so it reads as "dictation is still broken" (tester bug 4). — **Done looks like:** a dictation error is cleared when the next dictation starts or succeeds. Errors from other sources (files, a refused send) are left alone. A small pure test, or the tester's retry check, proves it.

5. `components/orbit-chat.tsx:223-228` (`toolErrorText`, used for the voice screen's message) and `:272-274` (`voiceAIText`) — **Minor (wording a student sees).** The voice screen shows text-chat wording (tester bug 5): 503 `orbit_tool_unavailable` says "That tool isn't available right now." (and in a chat with files, the "no AI can read the files" text), although the student picked no tool; 402 `orbit_turn_budget` and `orbit_call_limit` say "…or turn off Search the web." even when Search the web is off; 402 `budget` has no way to reach Usage from the voice screen. `voiceAIText` also shows "That tool isn't available right now." when no voice AI is available. — **Done looks like:** a voice turn's refusals have voice wording, for example "Voice answers aren't available right now. Try again later.", "That question is too big for a voice answer. Try a shorter question." (mentioning Search the web only when it is on), and an allowance line that says where to see usage (for example "You've used your AI allowance for now. Close voice to open Usage."). `voiceAIText(null, null)` uses the same unavailable text. A pure test maps each code to its voice text. The four chats' and Orbit's typed-turn text is unchanged.

**Suggestions (not blocking)**

- Dictated words land in whichever chat is open when transcription finishes (tester note). Consider dropping the transcript, with a short message, if the chat changed while it was transcribing. It is never sent, so it's low risk.
- With `size="large"`, consider moving focus to "Stop recording and transcribe" when recording starts, so a keyboard user doesn't fall to `<body>` (tester note; existing `VoiceButton` behaviour).
- Pre-existing, for the handoff's follow-up list rather than this PR: Read aloud is 32px on phones, and a refused cloud read (402/502) goes back to "Read aloud" with no message.

### Checklist status

- **A. Dictation.** 1 met (pure tests `appendDictation`; tester: appended, zero `/api/orbit` or `/api/images` posts, focus and caret back in the box). 2 met (pure test; tester 14,990 + 16 refused with typed text kept). 3 met (pure tests for image mode and `searchOnce`; disabled while busy, `disabled={busy||loading}`; tester kept image mode, search chip and file chip). 4 met (route untouched; `app/api/transcribe/route.test.ts` passes unedited; hint is `course?.name` as in the four chats). 5 met, except the stale message (item 4 above): `lib/voice/client.ts` adds `paused`, `not_signed_in` and offline text, the tester saw each. 6 met (button and Talk hidden without `getUserMedia`/`MediaRecorder`; tester checked both removals). **Not met overall until defect 1 is fixed:** a double tap records and transcribes without the student's action.
- **B. Read aloud.** 7 met (`showListen` hides it on streaming, failed and empty replies; image replies render without it; speak tests unedited; tester with mocked cloud speech). Browser-voice playback not verifiable here (headless Chrome has no voices).
- **C. Voice conversation.** 8 met, except item 2 above (Talk enabled while dictating). Opens only on press, focus starts on the orb and returns to Talk (tester). 9 met (route tests: Haiku, Luna on pause, none → 503 with zero reserves, inserts and claims; adaptive on and off both take the tool path; failure after start → no second adapter; the voice order never uses search or page-reader AIs). 10 met (route test: `thinkingLevel: "high"` → Haiku, no level at the adapter; `lib/chat/turn.ts` drops it on voice; invalid level still 400). 11 met (route test: `maxOutput` 1,200, reservation sized at 1,200, no tools, `fast`, `parentRequestId` = reply ID, $0.15 refusal before reserve, partial saved as partial; the 8-call limit is the unchanged `lib/orbit/tool-budget.ts`). 12 met (route test: one search under the reply ID, only with `web: true`; pure test: `searchOnce` neither used nor cleared; Tavily line only with Search the web on). 13 met (route tests for each 400, 409 `voice_quiz_chat` before any write, lease or reserve, 404s; tester confirmed from the browser). 14 met (route tests for lease, busy, new chat in a course then the same chat; tester two exchanges and a reload). 15 met (GET test: Haiku, Luna on pause, none; pure test on the label after a reply). 16 met, apart from the wording in item 5 (refusals with no reply row are shown on the screen and pause; tester checked every code and saw no re-listen). 17 met by reading: no new speech path; a refused turn pauses before speaking; fillers are the existing cached clips.
- **D. Privacy.** 18 met (dictation line while recording and as the button's description; voice screen lines; existing footer; tester read them). 19 met: no `console.`, logger, `localStorage`, `sessionStorage`, `caches`, IndexedDB or `NEXT_PUBLIC_` in the added code (grep of the diff), and a route test checks that what was heard is never logged. 20 met (keys only in server code; build passes). 21 met (route tests: 401, 403, flag off for POST and GET; tester signed out).
- **E. Screens.** 22 not met until item 3 (Send past the box border at 375 while recording); otherwise met (44px mic, cancel, stop, Talk and voice picker; 375×600 End reachable; contrast 6.69–9.98 at 16px, tokens only). 23 met (names, polite status, dialog focus, reduced motion), with the focus suggestion above. 24 met (tester and component code).
- **F. Tests and unchanged code.** 25 met (the three new files). 26 met: no existing test edited; the shared component changes are optional props with the old defaults (`voiceButtonSizes("default")` keeps `h-9`/`h-8` and the old animations; `VoiceMode` `sendRefusal(undefined)` is null, so the four chats behave as before); the only change the four chats see is the added `paused`, signed-out and offline text in `lib/voice/client.ts`, which the checklist allows. The tester checked dictation and a voice conversation in the Claude chat. 27 met (route test: a non-voice tool turn keeps 4,000 and the thinking level; existing Orbit tests unedited and passing). 28 met at `d478a63` (above). 29 met.
- **G. Docs and release.** 30 met (the cost table is in the PR description and handoff, with the in/out-of-$0.15 column). 31 met (`docs/ORBIT_MODE.md` note; handoff "Next action" has the production check, the privacy page, the speak/transcribe follow-ups and the CURRENT_STATE line; no "fix/close/resolve #" wording). 32 not verifiable yet: the second-model review, `needs-human` label and PR come after PASS. The PR description's tester and reviewer lines are still placeholders, to fill in then.

### Safeguards

- Server-side secrets: met (no key in client code; build passes).
- No student content in logs or browser storage: met (diff grep; route log test).
- Ownership and RLS: met (POST and `?tools=voice` GET use `user_id` + `orbit_mode`; route tests and the tester's student B checks).
- Eligibility and early access: met (`requireAppUser` first; 401/403 tests). `lib/auth` untouched.
- Reserve → call → reconcile: met for the voice answer and its search (route tests: reservation at 1,200, `parentRequestId`, settle on Stop and failure). Transcription and speech go through the unchanged routes. **Not met in one case:** the orphan recorder in defect 1 makes a transcription with no student action. It is still reserved and settled, but it is a paid call the student never made.
- No silent substitution: met (one AI from a config order, chosen before any paid call; Continue stays on the saved AI; a quiz chat is refused, never sent to voting; the screen names the AI that answered).
- Truthful states: met (partial is never complete; refusals are shown on the screen).
- Consent: **not met** until defect 1 (the microphone stays live after Stop) and defect 2 (two microphone streams) are fixed.
- Payments disabled: met (untouched). Config in `config/`: met (`ORBIT_TOOLS.voiceModels`; `VOICE_MAX_OUTPUT` reused).

### HUMAN REVIEW REQUIRED

This PR adds paid calls from Orbit (transcription, a voice answer, an optional search, speech) and changes the shared engine's Orbit policy. Files: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `config/orbit.ts`, `components/orbit-chat.tsx`, `components/voice-mode.tsx`, `components/voice-button.tsx`, `lib/voice/client.ts`. It ends with `needs-human` and Slack approval after the second-model review, even after a PASS. No `lib/auth`, `lib/billing`, `config/economics.ts` or migration in the diff.

## Review round 2

**Verdict: PASS** (the code is ready for human review). **HUMAN REVIEW REQUIRED** stays: this PR gets `needs-human`, Slack approval and the second-model review, whatever this verdict says. The PASS assumes the student-tester's round 3 retest of fix round 2 (running in parallel) finds no new bug; if it does, the loop goes back to the updater.

- Date: 2026-12-21. Commit reviewed: `a572225` (fix round 2), on top of `3d63af3` (merge of `origin/main` `a6c0004`, with PR 7a #166 and PR 7b #167). `git fetch` at the end of the review: `origin/main` hasn't moved past `a6c0004`.
- Inputs: `git diff origin/main...HEAD`, `git log origin/main..HEAD`, the PR description, the handoff's PR 9b section, and tester rounds 1 and 2 (`docs/reviews/feature-146-orbit-only-9b-tester.md`). Tester round 3 wasn't available yet.

### Checks I ran (local, `LIVE_MODELS=off`, provider keys unset, through the session's safe-env wrapper; no live or paid call; no server started)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `npm test`: pass, 214 files, 2,541 tests.
- `npm run build`: pass (exit 0), with the existing warning "Failed to find font override values for font `Google Sans`". The tester's dev server on 3047 still answered 200 afterwards.

### Scope

`git diff --stat origin/main...HEAD`: 20 files. Since round 1 it adds `lib/voice/recorder.ts` with `lib/voice/recorder.test.ts` (fix round 1, defect 1), `app/api/orbit/voice-course-only-route.test.ts` (the course-only test the coordination section asked for), the tester report and four lines in `app/chat/chat-app.tsx` (below). All are in scope. No harness, screenshot, script, log, temporary config, dependency or migration. No test from `main` was edited (`git diff --diff-filter=M` lists no test file). `lib/auth`, `lib/billing`, `proxy.ts`, `app/login`, `app/signup`, `config/economics.ts`, `config/voice.ts`, `app/api/transcribe`, `app/api/speak` and `supabase/migrations` aren't in the diff. No "fix/close/resolve #<number>" wording in the commit messages (grep was empty). The diff adds no `console.`, logger, `localStorage`, `sessionStorage`, `caches`, IndexedDB or `NEXT_PUBLIC_` (grep matched only the review file's own text).

### What I checked in the merge and fix round 2

- **Request rules and the order of refusals** (`app/api/orbit/route.ts`). `voice` that isn't a boolean, and `voice` with `startQuiz`, are 400 at `:85`, before any read. Voice with `continueReply` or `attachmentIds` is 400 at `:579`, before any read. A quiz chat is 409 `voice_quiz_chat` at `:625`, right after the ownership read, and before course-only is worked out. That's why a quiz chat with `courseOnly: true` gets `voice_quiz_chat`. Course-only with `web` is 400 `course_only_web` at `:648`. No course, a removed section and another student's course are refused in `courseOnlyFiles` or the course read. All of these come before `toolModel`, `overRateLimit`, `claim_orbit_turn` and `runChatTurn`, so nothing is saved, leased or reserved. `voice-course-only-route.test.ts` asserts `expectNothingDone` for each one.
- **No web with course-only.** The route refuses it (`:648`). The engine also keeps `wantsWeb` false when `course_only` (`lib/chat/turn.ts:308`). The client sends `web` only when course-only is off (`components/orbit-chat.tsx`: `web=!courseOnly&&searchForSend(...)`). The Tools toggles set `courseOnly` and `searchOn` together. Tested in the route (no `fetch` and nothing done) and in the request body test.
- **The 1,200 cap and the reservation.** The policy uses `min(ORBIT.answerOutput, VOICE_MAX_OUTPUT)` (`route.ts:702`), and the engine applies `VOICE_MAX_OUTPUT` again to `orbitMaxOutput` (`lib/chat/turn.ts:327`). That one cap sizes the search-fit check, the summary-fit check, the reservation and `maxOutput`. The course-only test checks `maxOutput` and that the answer reservation equals `reservationMicros(haiku, inputEstimate, VOICE_MAX_OUTPUT)`, with adaptive on and off.
- **The voice AI order, with no silent substitution.** `toolOrder(files, voice)` returns `ORBIT_TOOLS.voiceModels` before the page readers. The thinking level is skipped only for voice. If no AI is available, the turn is 503 with nothing done. If a voice AI can't read pages a turn needs, the turn is 503 before any charge (`PDF_INPUT`). Continue on a cut-off voice reply stays on the saved AI, with no thinking level, at 4,000 tokens (`savedVoice`, `:674`). The new `supportsThinkingLevel(model.apiModel)` guard on the policy changes nothing for search models: `chooseToolModel` already skips a model that doesn't take the level. When Haiku is paused, Luna answers a course-only voice turn, and the screen names the AI from the reply's `model_id`.
- **The `quizChat`/`voiceQuiz` merge.** PR 7b's `quizChat` state is reused. `voiceQuiz` (`orbit-chat.tsx:997`) is `quizChat`, the preview's `quiz`, or a quiz ready to start. A voice send never sets `startQuiz` (`firstQuizTurn` is false for voice). The server refuses either way.
- **`active` prop and the recorder's cancel path** (`components/voice-button.tsx:32,61`, `lib/voice/recorder.ts`). When `active` turns false, `control.stop(true)` runs. While recording, the recorder stops, `onstop` releases the tracks, and `onEnd({cancelled:true})` returns to idle with no transcription. The time limit is cleared with the recording. If the start is still waiting for `getUserMedia`, `generation` is bumped, the stream is released when it arrives, and no recorder or timer is made ("aborted"). With no control yet, nothing happens. A transcription that has already started still lands in its own box, never sent. That's acceptable: the student pressed Stop, and the PR description says so. `recorder.test.ts` covers recording-then-hidden (no live track, no transcription even after the limit) and hidden-while-asking (stream released, no recorder). Orbit passes `active={visible}` and closes its voice screen when hidden (`orbit-chat.tsx:726,1061`). Unmounting `VoiceMode` closes its microphone and speech.
- **`app/chat/chat-app.tsx`** (`:256`, `:1509`). It adds two small things: `active={!orbitMode}` on the four chats' `VoiceButton`, and closing their voice screen when Orbit opens. It's the same consent fix as tester round 2's bug, applied the other way round (that path was already on `main`). With `orbitMode` false, the four chats behave as before. Their existing tests pass unedited. The PR description lists the change under the human-review files. This is acceptable as a bug fix that the feature needed.
- **`voiceComposerText`.** It never shows a raw code: unknown codes give "Orbit couldn't answer that voice question. Try again." It names Search the web only when that search was on. The allowance line is followed by the composer's Open Usage link. One exception is defect 1 below.

### Problems

**Blocking defects:** none.

**Minor defect (not blocking; fix it in the next round if there is one, or before opening the PR)**

1. `components/orbit-chat.tsx:305` (`VOICE_TEXT.wait`) via `:329` and `:344` (`voiceComposerText`): a 409 `orbit_busy` voice refusal shows the voice screen's direction "…Wait a moment, then tap the circle." under the message box. The voice screen may already be closed, so there's no circle there. `voiceComposerText`'s own comment says the composer drops "Tap the circle". The test at `components/orbit-voice.test.tsx:251` checks only the capitalised "Tap the circle", so this case passes it. **Done looks like:** add a composer line for busy, for example "Orbit is still busy with this chat. Wait a moment and try again.", and make the test case-insensitive (`not.toMatch(/tap the circle/i)`).

**Notes (not defects)**

- If Orbit is hidden while a voice answer is being written, the voice screen unmounts without calling `onStop`. The answer finishes in the hidden chat and is saved and settled like a typed answer. The microphone and speech do stop, so consent holds. I'm only recording this so nobody reads "ends a voice conversation" as "stops the answer".
- Some new tests check the `active` wiring in `orbit-chat.tsx` and `chat-app.tsx` by matching the source text. They're brittle, but the behaviour is covered by `recorder.test.ts` and the tester's browser retest, so I accepted them. The repo's Vitest has no DOM.

### Checklist status (changes since round 1)

- **A. Dictation.** 1–6 met. Round 1 defect 1 is fixed: `createDictation` sets `starting` before the `await`, a late stream is released, and each recording has its own limit. `recorder.test.ts` covers it, and tester round 2 saw one stream on a double tap. Defect 4 (stale error) is fixed with `errorAfterDictation`, and tester round 2 retested it.
- **B. Read aloud.** 7 met (unchanged since round 1).
- **C. Voice conversation.** 8 met: Talk is hidden and disabled while dictation runs, and the screen closes when Orbit is hidden. 9–15 met, now also in a course-only chat (Haiku, Luna on pause, 503 with nothing done, strict prompt with `VOICE_PROMPT`). 16 met: the voice screen wording was fixed in fix round 1, the composer wording in fix round 2, and the busy line is minor defect 1. 17 met by reading the diff.
- **D. Privacy.** 18–21 met (unchanged; grep above).
- **E. Screens.** 22: tester round 2 retested Send inside the box at 375px. Round 3 covers the fix round 2 changes at both sizes. 23 and 24 met.
- **F. Tests and unchanged code.** 25 met, plus the course-only route test, the recorder tests and the hidden-screen tests. 26 met: no test from `main` edited, and the four chats change only through the `active` prop and the voice screen closing when Orbit opens. 27 met. 28 met at `a572225` (above). 29 met.
- **G. Docs and release.** 30 and 31 met. The PR description's "Retest of fix round 2" line is still "_to be filled_" and must be filled from tester round 3 before the PR opens. 32 comes after PASS: `needs-human`, no auto-merge, and the second-model review recorded in the PR description and handoff.

### Safeguards

- Server-side secrets: met. No student content in logs or browser storage: met.
- Ownership and RLS: met. Voice in a course-only chat refuses another student's course with 404, before anything is done (test).
- Eligibility and early access: met (`requireAppUser` first; tests from round 1).
- Reserve → call → reconcile: met. Round 1's orphan-recorder transcription is gone (fix round 1), and so is the hidden-screen transcription (fix round 2).
- No silent substitution: met. There's one config order, Continue stays on the saved AI, a quiz chat is refused and never sent to voting, and course-only with web is refused, never dropped.
- Truthful states: met. Consent: met. A double tap opens one microphone, and hiding a screen releases its microphone.
- Payments disabled: met. Config in `config/`: met.

### HUMAN REVIEW REQUIRED

This PR adds paid calls from Orbit (transcription, a voice answer, an optional search, speech) and changes the shared engine's Orbit policy. Voice in a course-only chat now combines two paid paths. Files: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `config/orbit.ts`, `components/orbit-chat.tsx`, `components/voice-mode.tsx`, `components/voice-button.tsx`, `lib/voice/recorder.ts`, `lib/voice/client.ts`, `app/chat/chat-app.tsx`. It ends with `needs-human`, no auto-merge, and Slack approval after the second-model review. A PASS doesn't replace that review. No `lib/auth`, `lib/billing`, `config/economics.ts` or migration is in the diff.

## Review round 3

**Verdict: PASS** (the code is ready for human review). **HUMAN REVIEW REQUIRED** stays: this PR gets `needs-human`, no auto-merge, and Slack approval.

- Date: 2026-12-21. Commit reviewed: `e89e7ed`. Since round 2 (`5ba0145`): tester round 3 (`dbab4ed`), fix round 3 (`92b7b11`), tester round 4 (`e89e7ed`, no bugs).
- Inputs: `git diff 5ba0145..HEAD`, `git log 5ba0145..HEAD`, tester rounds 3 and 4, the PR description and handoff changes, and the feature session's summary of the second-model review.

### Checks I ran (local, `LIVE_MODELS=off`, through the session's safe-env wrapper; no live or paid call)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `npm test`: pass, 215 files, 2,549 tests.
- `npm run build`: pass (exit 0).
- `git status` clean after the checks.
- Closing keywords: `git log origin/main..HEAD --format=%B | grep -niE "(fix|close|resolve)[a-z]* *#[0-9]+"` found nothing.

### Scope

`git diff --stat 5ba0145..HEAD`: 6 files. `components/orbit-chat.tsx` (wording and `voiceNotes`), `components/orbit-voice.test.tsx`, `components/orbit-voice-r3.test.tsx` (new tester test), the handoff, the PR description and the tester report. Nothing else changed. No harness, screenshot, script, log, config, dependency or migration. No server, billing, auth or config file is touched since round 2.

### What changed and whether it is right

- **Round 2 minor defect 1 is fixed.** `VOICE_COMPOSER_TEXT.wait` ("Another Orbit turn is running on your account. Wait a moment and try again.") replaces the voice screen's line under the message box (`voiceComposerText`, `components/orbit-chat.tsx:352`). The test across codes is now case-insensitive (`/tap the circle/i`), and the tester's `orbit-voice-r3.test.tsx` checks every code with search on and off.
- **Account-wide busy wording.** `VOICE_TEXT.wait` now names the account, not "this chat", which matches `orbit_busy` being an account lease. Tested on both screens.
- **Course-only voice notes.** `voiceNotes` takes `courseOnly`. With it on, the short-answer line is "Voice gives short, quick answers, only from your course material." and there is no Tavily line, even if `searchOn` is somehow true. The call passes `courseOnly:courseOnlyOn` (`:1192`), which is `courseOnly&&Boolean(course)` (`:741`), so a chat without a course keeps the old lines. The default (`courseOnly` absent) is unchanged (tested). This is truthful: the server refuses web with course-only (round 2).
- Display text only; no request, reservation or routing change.

### Problems

**Defects:** none.

**Before the PR opens (process, not code):** `docs/reviews/feature-146-orbit-only-9b-pr.md` still has three placeholders: "Retest of fix round 3: _to be filled._" (fill from tester round 4), the reviewer verdict line, and "Second-model review: _to be filled._" (fill with the summary below). Checklist item 31 needs them filled.

### Second-model review (for the human reviewer)

The feature session ran a second-model review (Sonnet) of `92b7b11`. Its verdict: PASS, with HUMAN REVIEW REQUIRED. Two notes, informational, not defects:

1. **Hiding the screen doesn't cancel a transcription that is already uploading.** That transcription is reserved and settled as usual, and its text lands in the hidden screen's box or as the "you switched chats" note. Only a recording or a pending microphone request is cancelled. I agree this is acceptable (the student pressed Stop, so they asked for it), and the PR description says so.
2. **Voice with Search the web (not course-only) runs one reserved search sized to the 1,200-token voice cap.** This is how round 2 found it (one cap sizes the search-fit check, the reservation and `maxOutput`). The product question for Noah or Jake: is one web search per voice turn the intended cost and behaviour?

### Notes carried forward (not defects, not changed in this PR)

- Leaving Orbit while a voice answer is thinking finishes it as saved, settled text instead of stopping it.
- Ctrl+K in Orbit opens the four chats' hidden search dialog and blocks clicks until Escape. Found by the tester in passing; it is on `main`, so it belongs in a separate follow-up.
- A four-AI transcription in flight is lost when the student opens Orbit and taps that AI again (same on `main`).

### Checklist status

Unchanged from round 2 except: C.16 (voice wording) is now met in full, including busy and course-only lines; E.22 is retested by tester rounds 3 and 4 at 1280×800, 375×812 and 375×600; F.28 is met at `e89e7ed` (above); G.31 needs the PR description placeholders filled. Safeguards: unchanged from round 2, all met.

### HUMAN REVIEW REQUIRED

Same files as round 2: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `config/orbit.ts`, `components/orbit-chat.tsx`, `components/voice-mode.tsx`, `components/voice-button.tsx`, `lib/voice/recorder.ts`, `lib/voice/client.ts`, `app/chat/chat-app.tsx`. This PR adds paid calls from Orbit (transcription, voice answers, an optional search, speech). It ends with `needs-human`, no auto-merge, and Slack approval. A PASS doesn't replace that review.
