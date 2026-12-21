> **Split (feature session, issue #146 comment "PR 9 plan"):** this branch is **9a**, Create image (section A) plus the shared sections D–G as they apply to images. Sections B and C (dictation, read aloud, voice conversation) moved to **9b** (`feature/146-orbit-only-9b`, `docs/reviews/feature-146-orbit-only-9b.md`).

# Review: feature/146-orbit-only-9 (#146 PR 9)

## Goal

A student in Orbit can create an image from a description, dictate a message, have a spoken back-and-forth (voice conversation) and hear an answer read aloud, without switching to ChatGPT, Claude, Gemini or Grok. Each of these is something the student turns on themselves, and every paid call (image, transcription, speech and the voice answer) still goes through reserve → call → reconcile inside the existing limits. **Priority: P1** (essential student experience in the Orbit-only direction; PR 10 can't remove the four chats until these work in Orbit. It touches P0 areas: paid calls, ownership, privacy and incomplete states).

**This PR is risky.** It adds paid calls to Orbit (OpenAI image generation, OpenAI transcription, ElevenLabs or OpenAI speech, and a voice-answer AI call). It ends with the `needs-human` label and Slack approval, never auto-merge.

Part of #146. Baseline: `origin/main` at `bca4d7e` (PRs 1–6 merged; PR 6 is #163). **PR 9 must be rebased on, or restarted from, `main` after PR 7a merges** (see "Coordination with PR 7a" below). Design source: `docs/ORBIT_TOOLS_PLAN.md` sections 2 (Create image, Voice), 4 ("Which AI answers", row 2, and the voice bullet), 5 (Create image, Dictation and read aloud, Voice conversation, "The one Tools button"), 7, 8 (rows Create image, Dictation, Read aloud), 10, 11 (rows Create image, Dictation, Read aloud, Voice conversation, and the screen checks) and 12 (row 9), plus its "Where PR 6 differs" note. Noah's December 20 answers on #146 (all five "yes") and the feature session's PR 6 decisions that matter here:

- **(5)** One free rule decides when to *offer* tools. PR 6 ended with the rule only **suggesting** search ("Search the web for this?"); nothing paid starts from a guess, and an accepted suggestion applies to one message. PR 9 follows the same principle: **image creation and voice start only from an explicit student action.** No word rule ("draw me…", "make a picture of…") may call `/api/images`, open the microphone or start speech by itself.
- **(1)** Each finished tool round counts at its real cost; the $0.15 and 8-call limits per question stay (`ADAPTIVE_ORBIT.reservationBudgetMicros`, `maxCalls`).
- "Two smaller losses" accepted on the issue: Orbit answers are capped at 4,000 tokens, and **only OpenAI makes images** in Orbit.
- How PR 6 left the shared engine (`docs/handoffs/2026-12-19-orbit-only.md`, PR 6 section): Orbit tool turns run through `runChatTurn` in `lib/chat/turn.ts` with an Orbit policy; the Orbit tool path is taken only for `web: true` or an accepted Continue; any `run` body is refused 400 at the top of `POST /api/orbit`; the AI is offered no tools; the server runs the one search before the answer.

What exists today (checked at `bca4d7e`):

- **Create image:** `app/api/images/route.ts` (auth → ownership → gates → reserve flat `IMAGE_MODELS[provider].pricePerImage` → generate → store in the private `generated` bucket → settle). It takes `provider`, checks a given chat's `provider` column only (no `orbit_mode` check), and a new chat it starts is a non-Orbit chat. Orbit chats are saved with `provider: "openai"` and `orbit_mode: true` (`app/api/orbit/route.ts:123`). Orbit's history GET (`app/api/orbit/route.ts:47`) doesn't select `kind` or `image_path`, so an image would not show in Orbit after a reload.
- **Dictation:** `app/api/transcribe/route.ts` (OpenAI `VOICE.model` `gpt-4o-mini-transcribe`, reserve at `VOICE.reservePerMinute`, settle at `pricePerMinute`, 5 minutes and 4 MB max, 12 a minute). `components/voice-button.tsx` in the four chats. Orbit's composer has no button.
- **Voice conversation:** `components/voice-mode.tsx` in the four chats, sending `voice: true` to `/api/chat`; the engine caps a voice answer at `VOICE_MAX_OUTPUT` 1,200 tokens and offers no tools (`lib/chat/turn.ts:47`, `:408`), but **the Orbit policy currently ignores the voice cap** (`lib/chat/turn.ts:530`: `orbit ? orbitMaxOutput : voice ? …`). `/api/orbit`'s tool body has no `voice`.
- **Read aloud:** `components/speak-button.tsx` already sits under Orbit answers (`components/orbit-chat.tsx:677`), using `/api/speak` (ElevenLabs, then OpenAI, then the browser's free voices; 600 characters a request; reserve → stream → settle). The plan says PR 9 "checks it".

## Split recommendation: 9a and 9b

Row 9 bundles two independent paid paths that touch different code:

- **9a: Create image in Orbit** (`feature/146-orbit-only-9a`). `app/api/images/route.ts` (an Orbit path), Orbit's history GET, the Tools item, the image reply on screen. One flat-priced call per click; no engine change. Checklist sections A, D, E, F (image rows), G.
- **9b: Voice in Orbit** (`feature/146-orbit-only-9b`): dictation button, voice conversation as a one-AI Orbit tool turn (Claude Haiku 5.5, then GPT-6 Luna), and the read-aloud check. This changes `lib/chat/turn.ts`'s Orbit policy (voice cap), `lib/orbit/tool-route.ts` (voice AI choice), `config/orbit.ts` and `/api/orbit`'s tool body, which is the part that needs the careful paid-call review. Checklist sections B, C, D, E, F (voice rows), G.

Why: each half is a clean, separately revertible paid-call change, and the engine change in 9b deserves a review that isn't diluted by image storage and history work. 9a is the smaller one and can go first; 9b also has to settle with whatever 7a does to the tool-turn AI choice. If the feature session keeps PR 9 as one branch instead, every section applies to it and the session records that choice on the issue. If it accepts the split, this file covers 9a and a copy of sections B, C and the shared sections goes to `docs/reviews/feature-146-orbit-only-9b.md`. The issue's PR list changes only after the user agrees (AGENTS.md "Features" step 7); until then the split is a recommendation recorded as an issue comment.

## Coordination with PR 7a

PR 7a (files and images on one AI, branch `feature/146-orbit-only-7a`, worktree `/home/user/Orbit-AI-7`) changes the same files. PR 9 (or 9a/9b) starts from `main` **after 7a merges**, never from the 7a branch, and must not redo or overwrite 7a's work:

- `components/orbit-chat.tsx`: 7a adds attach, paste, drag, send-without-text, a 15,000-character box and the "One AI reads this: …" line. PR 9 adds the image mode, the dictation and voice buttons beside the message box, and the image reply. Dictated text appended to the box must respect 7a's character limit.
- `components/orbit-tools.tsx`: "Create image" goes into PR 3's existing Tools button next to 7a's items. No second menu.
- `lib/orbit/tool-route.ts` and `config/orbit.ts`: 7a generalises `chooseToolModel` beyond `ORBIT_TOOLS.searchModels` (e.g. `visualPdfModels`). 9b adds a voice order through the same mechanism (`ORBIT_TOOLS.voiceModels`, existing IDs `anthropic-haiku-5-5`, `openai-luna`), not a second chooser. Plan section 4 order: voice (row 2) comes after YouTube and **before** scanned PDFs, so a voice turn in a chat with files uses the voice order; Haiku 5.5 and Luna both read images and PDFs, but if the chosen voice AI can't read everything in the turn, it is refused before any charge, never swapped.
- `app/api/orbit/route.ts`: 7a makes attached files (and chats with files) take the tool path and extends the GET preview. 9b adds `voice` to the tool body; 9a adds `kind`/`image_path` to the history GET. 7a's "One AI reads this" and "More than one AI has read files in this chat" lines must count a voice turn's AI from saved `model_id` like any other.
- `lib/chat/turn.ts`: 7a changes the Orbit policy for files. 9b changes only the voice output cap and the voice/web combination on the Orbit policy.

## In scope

**9a, Create image:**
- `app/api/images/route.ts`: an Orbit path (e.g. body `orbit: true`). Server forces OpenAI's image model for Orbit (`IMAGE_MODELS.openai`, from `config/`), whatever `provider` the browser sends; refuses if `ORBIT.enabled()` is off; an existing chat must be the student's (`user_id`) Orbit chat (`orbit_mode = true`) and not a quiz chat; a new chat is created as an Orbit chat (`orbit_mode: true`, same `provider`/`model_id` convention as `app/api/orbit/route.ts:123`) with the course check as today. The four chats' path is unchanged.
- `app/api/orbit/route.ts` GET: returns `kind` and a short-lived signed URL for the owner's image replies (same signing as `app/api/conversations/[id]/route.ts:25-53`).
- `components/orbit-tools.tsx`, `components/orbit-chat.tsx`: "Create image" in Tools, its chip/state, placeholder, privacy line, the image reply with loading, error and Try again, reusing the four chats' image message pieces where possible.
- `config/orbit.ts`: additive only if needed (e.g. `ORBIT_TOOLS.imageProvider: "openai"`).

**9b, Voice:**
- `components/orbit-chat.tsx`: the existing `VoiceButton` (dictation) and a voice-conversation button beside the message box; mounts the existing `VoiceMode` screen for Orbit; read aloud stays as is.
- `app/api/orbit/route.ts` tool body: `voice: true` (boolean only) sends the turn to the tool path with the voice AI order.
- `lib/orbit/tool-route.ts`, `config/orbit.ts` (additive `voiceModels` using existing IDs).
- `lib/chat/turn.ts`: the Orbit policy uses `min(ORBIT.answerOutput, VOICE_MAX_OUTPUT)` for voice, no tools, no thinking level.
- `components/voice-mode.tsx`, `components/voice-button.tsx`, `components/speak-button.tsx`, `lib/voice/*` only if a prop is needed for Orbit; the four chats must behave the same and their tests pass unedited.

**Both:** tests (section F), a short dated note in `docs/ORBIT_MODE.md`, `docs/ORBIT_TOOLS_PLAN.md` only where the build differs (with the reason), the handoff section (`docs/handoffs/2026-12-19-orbit-only.md`, PR 9), the tester report and the PR description (`docs/reviews/feature-146-orbit-only-9-pr.md`, or `-9a-`/`-9b-` if split).

## Out of scope

- Any automatic start from a word rule: no "this looks like an image request" call, no auto-listening, no auto-play of answers. A suggestion chip ("Create an image instead?") is also out of scope for PR 9 (smaller and reversible; can follow later like PR 6's).
- Gemini or Grok image models in Orbit, image editing, images as input to the next answer (7a), several images per request, sizes or quality choices.
- Any change to prices, allowances, limits, model IDs, fallbacks or existing flags: `config/models.ts`, `config/voice.ts`, `config/economics.ts`, `config/context.ts`, `config/thinking.ts`, existing keys in `config/orbit.ts`. `config/economics.ts` and `lib/billing/*` must not be in the diff.
- `supabase/migrations` (no migration is expected: images already save as a message with `kind` and `image_path`, voice turns save as text, and `orbit_mode`/`orbit_details` exist). A migration in the diff is CHANGES_REQUESTED unless the session asked the user first.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`. Plugins, folder, Python, study modes (PR 8). Removing the four chats or `/api/images`' provider path (PR 10).
- `lib/orbit/direct-context.ts` (waits for #143). The adaptive planner, voting, specialist and plain-answer paths (must behave exactly as on `main`).
- Pre-existing gaps noticed while reading, not fixed here unless the session decides otherwise and records it: `/api/speak` has no `overRateLimit` and no provider-pause check (`app/api/speak/route.ts:24-33`); a failed image leaves the student's prompt row with no reply (same in the four chats).
- `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`. New dependencies, new outside services, live model or live provider calls.

## Done checklist

"Mocked" means fake provider replies; no test or tester check may call a live model, image, transcription or speech API (`LIVE_MODELS=off`; live tests are **not allowed** on #146). Browser checks use synthetic accounts and local Supabase. In demo mode `/api/transcribe` returns `voice_demo` and `/api/speak` falls back to browser voices, so the tester proves those paths with mocked network responses (devtools/route interception in a temporary folder outside the repo) and states which checks were mocked.

### A. Create image (9a)

1. **Explicit control only.** Tools → "Create image" turns on image mode for the next send: a visible chip ("Create image" with a 44px ×), the placeholder "Describe an image" and the Send button labelled "Create image". It applies to **one message**, like PR 6's accepted search: once the server accepts the request the mode clears; a send that fails before the server accepts it (offline, signed out, refused) keeps it. New chat, opening another chat, choosing a course and emptying/replacing the box's text clear it, matching PR 6's one-message rules. No text pattern ever calls `/api/images`. If the feature session prefers a sticky mode like the four chats, it records that as a decision; the server rule (only an explicit request) doesn't change. *Proof:* component test (on/off, chip, cleared after accept, kept after a failed send, cleared on new chat); a test that typing "draw me a cat" and pressing Send with image mode off posts to `/api/orbit`, not `/api/images`; tester at both sizes.
2. **Which provider, from config, no substitution.** Orbit images are always made by OpenAI's image model, `IMAGE_MODELS.openai` (GPT Image 2.5, `gpt-image-2.5-flare`, flat $0.04 in `config/models.ts:323`), because the plan chose it (section 5, issue's "only OpenAI makes images") and it is the lowest flat price shared with Grok while OpenAI already handles Orbit's dictation. The server decides; a browser `provider` other than `openai` on the Orbit path is ignored or refused (400), never honoured. If OpenAI has no key, is paused (`isProviderDisabled`) or its price is missing, the student sees "Image creation isn't available right now." and nothing is reserved; Gemini or Grok is never tried. *Proof:* route tests: Orbit body with `provider: "xai"` → OpenAI model or 400; no key → 503 and zero reservations; disabled → 503, zero reservations, no Gemini/Grok adapter call.
3. **Ownership, Orbit-only and flag.** On the Orbit path: `ORBIT_MODE_ENABLED` off → refused before any write or reservation. An existing `conversationId` must be the signed-in student's chat (`user_id`, not only RLS) with `orbit_mode = true`; another student's chat, a four-AI chat, a missing chat or a non-UUID → 404/400 with no message row, no reservation. A quiz-mode Orbit chat is refused with a clear message. A new chat is created with `orbit_mode: true`; a `projectId` must be the student's course (existing check), else 404 before any insert. The four chats' requests (no Orbit flag) behave exactly as on `main`. *Proof:* route tests for each case asserting zero `messages` inserts and zero `reserve` calls; existing `app/api/images/route.test.ts` and `route.ownership.test.ts` pass **unedited**.
4. **Reserve → call → reconcile.** One `reserve` per image at the flat price (`operation: "image"`, `costBasis` as today), before the provider call; `settle` with the real/flat cost after success; on a provider error `failureState(e)` (released for a clear refusal, uncertain for timeouts) and no image row; over the allowance → 402 before any provider call; `overRateLimit` (12 a minute) → 429 before reserve. Image creation is its own request, not part of an Orbit answer turn, so it is **not** counted inside the $0.15/8-call turn limit (plan section 8 table); it is still bounded by the flat price, the allowance and the rate limit. Retry is a new click with a new request ID; a double click sends one request. *Proof:* route tests: success (reserve then settle, in that order), provider 429 → released, timeout → uncertain, budget → 402 with no adapter call, rate limit → 429 with no reserve; component test for one request on double click.
5. **What the student sees.** While creating: an image placeholder with "Creating image…" (announced politely) and Stop/disabled Send as today. Success: the image in the transcript at the chat's width with the prompt as its accessible name (`alt`), no sideways scroll at 375px, and the model label (GPT Image 2.5) like other replies. Demo mode: the existing demo note, clearly marked as a demo. Failure: a short message from the existing error text (budget: "You've used your AI allowance for now." with Usage; offline: kept prompt and Try again; `save_failed`: the existing "couldn't be saved" wording), never a stuck spinner and never shown as complete. *Proof:* component tests for creating, success, demo, error and Try again; tester at 375×812 and 1280×800, light and dark, offline and signed out (typed prompt kept, "Please sign in again").
6. **Stays after a reload; old chats readable.** `GET /api/orbit?conversationId=…` returns image replies with `kind: "image"` and a signed URL for the owner only (path under the student's own folder in `generated`); another student's chat stays 404 with no URL. Orbit chats from before PR 9, four-AI chats with images, and PR 6 `orbit-tools-v1` replies all still open and render. *Proof:* GET route tests (image row → signed URL; another student → 404; old row without `kind` → text); tester creates an image, reloads, and opens an older Orbit chat and a four-AI image chat.
7. **Later Orbit answers aren't misled.** An image reply is saved with the prompt as `content`, so later plain or tool turns in the same chat must not present it to the AIs as an assistant answer the AI wrote; it is either left out of the turn's history or replaced with a short neutral marker (e.g. "[An image was created from the description: …]"). The choice is stated in the handoff. *Proof:* route test on the plain path (`app/api/orbit/route.ts` history build) and the tool path (`lib/chat/turn.ts` history) with an image row in the chat.
8. **Not while an answer runs.** Create image is disabled while an Orbit answer is streaming in that chat, and vice versa, so two replies can't interleave. *Proof:* component test; tester tries it.
9. **Privacy line.** While image mode is on, the composer shows "Your description goes to OpenAI." (plan section 10). The always-visible "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. *Proof:* component test; tester reads it at both sizes.
10. **Cost per question stated.** The PR description and handoff say: create image $0.04 flat a click (about 3.8× a plain Orbit question at about $0.0107), from `config/models.ts`; no change to any price. The low-allowance warning (PR 6) also shows in image mode if one image would not fit what's left. *Proof:* reviewer reads the PR description; component test for the warning if added.

### B. Dictation and read aloud (9b)

11. **Dictation button.** The existing `VoiceButton` sits beside Orbit's message box (not inside Tools), at least 44px on phones, labelled for screen readers ("Dictate a message" or the existing label), with the recording timer announced. It is hidden in image mode, disabled while an answer runs. Transcribed text is **put in the box for the student to check; it is never sent automatically**, and is appended to any typed text within 7a's character limit (a transcript that would pass the limit is cut with a notice, or refused, never silently truncated). Focus returns to the box. *Proof:* component test with a mocked `/api/transcribe` (text appended, not sent; over-limit case); tester at both sizes with a mocked response.
12. **Dictation paid call unchanged and checked.** `/api/transcribe` is reused as is: reserve by length at `VOICE.reservePerMinute`, settle at `VOICE.pricePerMinute`, `failureState` on error, 5 minutes / 4 MB max, 12 a minute, allowance refused before the call. Not counted in the Orbit turn's $0.15 (plan section 8). If PR 9 doesn't change the route, existing `app/api/transcribe/route.test.ts` passes unedited and covers it; any change adds tests for success, too long, provider error (uncertain/released) and budget. *Proof:* diff read; test run.
13. **Dictation errors.** Microphone blocked ("Microphone access was blocked…"), not configured / demo ("Voice isn't set up yet…"), too long, offline, signed out and out of allowance each show the existing short message above the box (PR 3's error placement), leave typed text in place and end the recording state. *Proof:* component tests with mocked failures; tester with the microphone blocked in the browser.
14. **Read aloud still works.** The existing Listen button under each finished Orbit answer reads the copy text without hidden markers or `[W#]` numbers (`spokenAnswer`), uses `/api/speak` (reserve by characters → stream → settle; uncertain on a broken stream), plays one answer at a time, and falls back to the browser's free voices when no speech key is set. It is not shown on streaming, failed or image replies. *Proof:* existing `app/api/speak/route.test.ts` and `lib/voice/voice.test.ts` pass unedited; a component test that Listen is absent on an image reply; tester plays one answer (browser voices in demo).

### C. Voice conversation (9b)

15. **Explicit control only.** A voice-conversation button beside the message box opens the existing `VoiceMode` screen for Orbit. Nothing starts listening until the student opens it; closing it stops the microphone, any speech and any running answer, and returns focus to the button (or the box if the button is disabled). *Proof:* component test (open, close, focus return); tester by keyboard and touch.
16. **One AI, chosen by the server, from config.** A voice turn goes to `/api/orbit` with `voice: true` and takes the **tool path** (one AI, no voting, no planner) before the adaptive and all-four checks, with the AI order from `config/orbit.ts` using existing IDs: Claude Haiku 5.5 (`anthropic-haiku-5-5`), then GPT-6 Luna (`openai-luna`) (plan section 4 row 2: quick, cheap, short answers; both read images and PDFs). Chosen before any paid call with the same strict availability check as PR 6 (`adaptiveDispatchGate`); none available → "That tool isn't available right now." with nothing reserved; if the chosen AI fails after the call starts, the turn fails and no other AI is tried. Voice has no thinking level (a sent level is ignored or refused, not used to skip the AI). `voice` must be a boolean; any other type → 400. *Proof:* `lib/orbit/tool-route.test.ts` (order, first unavailable, none); route tests in `app/api/orbit/tools-route.test.ts` (voice → Haiku with mocked adapter; Haiku paused → Luna; both paused → 503, zero reservations; failure after start → no second adapter call; `voice: "yes"` → 400).
17. **Short answers, inside the limits.** The Orbit policy gives voice turns `min(ORBIT.answerOutput, VOICE_MAX_OUTPUT)` = 1,200 output tokens (today the Orbit branch at `lib/chat/turn.ts:530` would give 4,000), no tools, and the `fast` flag as in the four chats. Every paid call in the turn (answer, search if on, a due summary) carries the reply ID as `parentRequestId` and is checked against the turn's $0.15 and 8 calls by `lib/orbit/tool-budget.ts`, unchanged. A cut-off answer is saved as partial with Continue, never complete. *Proof:* route test asserting the mocked adapter receives `maxOutput` 1,200 and no `tools`; budget test that a voice turn over $0.15 is refused before reserve; partial test.
18. **Search in voice.** If "Search the web" is on in Tools, the voice turn searches first (as the four chats' voice does with "Always search first"), with Tavily getting only the search words. The free rule's suggestion and the one-message acceptance don't apply inside the voice screen. The voice screen says "Voice gives short, quick answers. Turn on Search the web if you need recent facts." *Proof:* route test (`voice: true, web: true` → one search then the answer, both under one `parentRequestId`); component test for the line.
19. **Each spoken turn is a normal saved turn.** The question and answer save as text in the chat (with the Orbit tool details naming the AI), so a reload shows them; each utterance is a new turn with its own $0.15; the turn lease (`claim_orbit_turn`) is taken and released as for other tool turns, so a second utterance while one runs gets "orbit_busy" rather than two answers. The spoken reply uses `/api/speak` (section B, item 14 rules) or browser voices. *Proof:* route tests (lease taken and released, busy → 409, nothing reserved); tester has two exchanges and reloads.
20. **Voice errors and stops.** Microphone blocked, transcription failed, answer refused (budget, busy, unavailable), network lost and Stop each show a short spoken-screen message and return to a state where the student can try again or close; a stopped answer settles at its real cost (or uncertain) and is never saved as complete. *Proof:* component tests with mocked failures; route test for Stop; tester with the microphone blocked and offline.

### D. Privacy, consent and logs (both)

21. **Which company gets what, said before it happens.** Create image: "Your description goes to OpenAI." Dictation and voice: "Your voice is sent to OpenAI to turn into text." shown with the dictation control (first use or as its description) and on the voice screen. Voice conversation also names the answering AI from the server ("One AI answers: Claude (Anthropic).", from the same choice function as the POST, no second copy of the order) and keeps the existing "Voice by ElevenLabs / OpenAI" or "Voices are your browser's own." line from `GET /api/speak`. With Search the web on, the existing Tavily line shows. Existing consent steps are kept: the browser's microphone permission prompt is never bypassed, nothing records before the student presses a control, and the "saved in this chat as text" line stays. *Proof:* component tests for each line; tester reads each at both sizes.
22. **No content or audio in logs or storage.** No `console.*` or logger call in the changed code includes prompts, transcripts, answer text, audio bytes, image bytes, signed URLs or file paths. Audio is sent to OpenAI and discarded (not saved to Supabase or the browser's storage); the transcript is saved only if the student sends it. Generated images are stored only in the private `generated` bucket under the student's ID. *Proof:* reviewer greps the diff for `console.`/`logger`; tests don't assert on content in logs; diff read.
23. **Keys stay on the server.** OpenAI, ElevenLabs and AI keys are read only in server routes (`apiKeyFor`, `speechService`); no new `NEXT_PUBLIC_` variable; nothing key-like in client code. *Proof:* diff read; `npm run build` output.
24. **Sign-in, access and eligibility on the server.** `/api/images`, `/api/transcribe`, `/api/speak` and `/api/orbit` (voice) all start with `requireAppUser` (401 signed out, 403 waitlisted) before any work. Signed out on the screen: "Please sign in again." with the typed text or prompt kept. *Proof:* route tests for 401/403 on each changed route (existing tests count if unchanged); tester signed out at both sizes.

### E. Screens (both)

25. **Phone and desktop.** At 375×812 and 1280×800, light and dark: Tools → Create image, the image chip, an image reply, the dictation button and its recording state, the voice button and voice screen, and Listen all fit with no sideways scroll, tap targets at least 44px on phones, text at least 16px and contrast at least 4.5:1, using `app/globals.css` tokens and `components/brand.tsx` only. On short phones (375×600, 375×667) the message box, Send and the new buttons stay on screen (PR 3's rule). *Proof:* tester report with both sizes and both themes; `app/design-tokens.test.ts` passes.
26. **Keyboard and screen readers.** Every new control has an accessible name; Tools → Create image works by keyboard with focus returned when the menu closes; the voice screen traps focus while open and returns it on close; status changes (creating, recording, listening, thinking, speaking, errors) are announced politely. *Proof:* component tests for names and focus; tester by keyboard only.
27. **Empty, loading and error states.** Create image with an empty description can't be sent; voice with nothing heard says so and listens again or stops as in the four chats; every failure ends the loading state. *Proof:* component tests; tester.

### F. Tests, checks and unchanged code (both)

28. **Tests to add** (all with fake providers):
    - `app/api/images/route.test.ts` or a new `app/api/images/orbit-route.test.ts`: Orbit image saved in an Orbit chat (new and existing), OpenAI forced, flag off, another student's chat, a four-AI chat, quiz chat, provider error → no image row and the right settle state, budget → 402 with no adapter call, rate limit.
    - `app/api/orbit/route.test.ts` (or a new GET test): image rows return `kind` and a signed URL for the owner only; older rows unchanged.
    - `app/api/orbit/tools-route.test.ts`: voice turn → voice AI order, 1,200 cap, no tools, `parentRequestId`, $0.15/8-call refusal, voice + web, lease/busy, bad `voice` type, unavailable AIs.
    - `lib/orbit/tool-route.test.ts`: voice order and its place before scanned PDFs (after 7a).
    - Component tests for Orbit's image mode, dictation button, voice screen mount, privacy lines and Listen on image replies.
    - Existing `app/api/transcribe/route.test.ts`, `app/api/speak/route.test.ts`, `lib/voice/voice.test.ts` cover the reused routes; add cases only if a route changes.
29. **The four chats are unchanged.** Image creation, dictation, voice conversation and read aloud in ChatGPT, Claude, Gemini and Grok behave exactly as on `main`; their policy in `lib/chat/turn.ts` is untouched (voice still 1,200 on `/api/chat`). Every existing test in `app/api/chat/*.test.ts`, `app/api/images/*.test.ts`, `app/api/transcribe/route.test.ts`, `app/api/speak/route.test.ts`, `lib/voice/voice.test.ts`, `app/chat/*.test.ts(x)` and the existing Orbit tests passes **unedited**. Any edited existing test is listed in the PR description with why, and the reviewer decides whether it's justified. *Proof:* `git diff main...HEAD -- '*.test.ts' '*.test.tsx'` shows only additions or listed edits; tester creates one image and has one voice exchange in a four-AI chat (mocked).
30. **Plain Orbit answers unchanged.** A typed Orbit question with no voice and no image mode takes the same path as on `main` (voting or adaptive), with no new paid call. *Proof:* existing Orbit tests pass unedited; route test that a plain body makes no `/api/images`-style or voice-path call.
31. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass on the final commit, with results pasted in the review. No live calls were made.
32. **Scope and files.** Only the files in "In scope", their tests, and the review, tester, handoff and PR description files. No harnesses, screenshots, scripts, logs, mock servers or temp configs committed; no new dependency; no migration.

### G. Docs and release (both)

33. **Cost per question in the PR description** (plan section 7 estimates; a plain Orbit question is about $0.0107): create image $0.04 flat (3.8×); dictation $0.003 a minute (reserved at $0.006); read aloud $0.012 (OpenAI) or $0.03 (ElevenLabs) per 600-character request, about $0.06 or $0.15 for a 3,000-character answer; one voice exchange $0.0111 to $0.0261 (15 s dictation, Haiku 2,000/350, 500 characters spoken; search adds about $0.0085). Image, dictation and speech are separate requests outside the $0.15 turn limit; the voice answer is inside it. No price, allowance or limit changes.
34. **Docs.** A short dated note in `docs/ORBIT_MODE.md` (images and voice in Orbit; one AI for voice; explicit controls only). `docs/ORBIT_TOOLS_PLAN.md` only where the build differs, with the reason. Handoff PR 9 section with decisions, checks and "Next action" (including Noah's production check rows for PR 9 from plan section 13, and that the privacy page should name ElevenLabs if it doesn't already). Issue comment for each feature-session decision.
35. **Ends at step 8.** `needs-human` label, no auto-merge, `Part of #146` in the description, and the second-model review that `docs/DECISIONS.md` asks for on paid-call changes.

## Safeguards that apply (AGENTS.md)

- **Server-side secrets:** OpenAI and ElevenLabs keys only in server routes (item 23).
- **No student content in logs:** prompts, transcripts, answers, audio and image data never logged (item 22).
- **Ownership and RLS:** every chat, image and reply checked against the signed-in student with `user_id` and `orbit_mode`, RLS behind it; another student's chat refused before any write or charge (items 3, 6, 24).
- **Eligibility and early access:** `requireAppUser` on every route (item 24); no change to `lib/auth`.
- **Reserve → call → reconcile:** image, transcription, speech, the voice answer, a voice search and a due summary each reserve before and settle after, including failures and Stop (items 4, 12, 14, 17, 19, 20).
- **No silent model substitution:** images always OpenAI, never Gemini/Grok as a fallback; voice AI chosen before the call from a disclosed order and never swapped after it starts (items 2, 16).
- **Truthful states:** no image or voice answer shown as complete when it failed, was stopped or was cut off (items 5, 17, 20); image replies don't masquerade as AI answers in later context (item 7).
- **Payments disabled:** nothing touches billing activation.
- **Config in `config/`:** image provider and voice order in `config/orbit.ts` as additions using existing IDs; prices from `config/models.ts` and `config/voice.ts` unchanged.

## Human review needed

- **HUMAN REVIEW REQUIRED:** the PR adds paid live-provider calls to Orbit: `app/api/images/route.ts` (Orbit image path, OpenAI image generation), the voice path in `app/api/orbit/route.ts`, `lib/chat/turn.ts` (Orbit policy voice cap), `lib/orbit/tool-route.ts` and `config/orbit.ts` (voice AI order), and `components/orbit-chat.tsx` wiring that calls `/api/transcribe` and `/api/speak` from Orbit. Noah or Jake approves in Slack.
- **HUMAN REVIEW REQUIRED** if the diff touches `lib/billing/*`, `config/economics.ts`, `config/voice.ts` prices, `app/api/transcribe/route.ts` or `app/api/speak/route.ts` accounting (none is expected).
- **HUMAN REVIEW REQUIRED** if a file under `supabase/migrations` appears (none expected; it would also need the user's go-ahead first).
- Not expected: `lib/auth`, `proxy.ts`, `app/login`, `app/signup`. If any appears, HUMAN REVIEW REQUIRED and likely out of scope.
- **Live paid model tests:** not allowed on #146. Noah's production check after merge (plan section 13): "Create an image: an image appears, and stays after a reload"; "Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud: each works." Uses real allowance.

## Open decisions for the feature session

1. **Split into 9a (image) and 9b (voice)?** Recommended yes (above).
2. **Image mode for one message or sticky?** Recommended one message, matching PR 6's accepted-search rule; the four chats keep their sticky mode.
3. **Image replies in later Orbit context:** left out, or a neutral marker? Either is fine if stated and tested (item 7).
4. **Voice with a thinking level set:** ignore it for voice (recommended, plan section 4) rather than skip Haiku.
5. **Pre-existing `/api/speak` gaps** (no rate limit, no provider pause check): leave for a follow-up (recommended) or fix here with tests and human review.

## Rounds

| Round | Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|---|
| 0 | 2026-12-21 | (this commit) | Checklist written | None yet | None (docs only; no code to check) |
| 1 | 2026-12-21 | de8829d | CHANGES_REQUESTED (+ HUMAN REVIEW REQUIRED) | 5 required fixes (tester bugs 1–5), no safety defects | lint pass, typecheck pass, test 1 failed / 2,264 passed (the tester's failing test), build pass |
| 2 | 2026-12-21 | 6fa8454 (fix 9867ddb) | PASS (+ HUMAN REVIEW REQUIRED) | None blocking; 3 suggestions | lint pass, typecheck pass, test 2,270 passed / 197 files, build pass |

## Review round 1

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED as well (paid OpenAI image calls from Orbit; see below).

- Date: 2026-12-21. Commit: `de8829d` on `feature/146-orbit-only-9a`. `origin/main` fetched: still `5364505`, already merged into the branch (main hasn't moved).
- Inputs: `git diff origin/main...HEAD` (21 files), `git log origin/main..HEAD` (7 commits), the tester report `docs/reviews/feature-146-orbit-only-9a-tester.md` (round 1, 5 minor bugs).

### Checks run by the reviewer (safe env: keys and production Supabase unset, `LIVE_MODELS=off`, no live or paid calls)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | **1 failed**, 2,264 passed, 198 files. The failure is the tester's deliberate `components/orbit-image.tester.test.tsx` (bug 1). Everything else passes, including the unedited `app/api/images/route.test.ts` and `route.ownership.test.ts`. |
| `npm run build` | pass (exit 0); no `NEXT_PUBLIC_` in the diff |

### Scope

Every file is the change, its tests, or the review/tester/handoff/PR description files. No harness, screenshot, script, log, dependency, migration, `lib/billing`, `config/economics.ts`, `config/models.ts`, `lib/auth`, `proxy.ts`, login or signup change. The edits to existing tests are additions only (`app/api/orbit/tools-route.test.ts` +18). `config/orbit.ts` is additive (`ORBIT_IMAGES`). Met.

### Safeguards (from the code, `lib/orbit/image.ts`)

- **Reserve → call → reconcile:** met. Order is flag → provider → ids → prompt → config/key/pause → ownership (`user_id` + `orbit_mode`) → quiz → course → rate limit → lease → **reserve** → save chat and prompt (release on a failed save, `:73`, `:79`, `:83`) → generate → `failureState(e)` on error (`:101`) → settle at the flat price with provider cost basis (`:105`). Over the allowance → 402 before any write. No `parentRequestId`, so it isn't counted inside the $0.15 / 8-call turn limit, as the checklist says. Tests in `app/api/images/orbit-route.test.ts` cover order, released, uncertain, budget, rate limit, failed save.
- **Lease:** met. `claim_orbit_turn` (5-minute lease, longer than the 110 s image timeout) → 409 `orbit_busy`, released in `finally`.
- **Ownership, flag, quiz:** met. Another student's chat, a four-AI chat, a missing chat, a bad id, another student's course → 404/400 before any write; quiz chat → 409 `image_quiz_chat`. GET signs only paths under the student's own folder (`lib/orbit/image-urls.ts`) after the existing `user_id` + `orbit_mode` check.
- **No substitution:** met. Provider fixed by `ORBIT_IMAGES.provider` in config; any other browser `provider` → 400; no key / paused / no price → 503 with no other adapter.
- **History:** met. Image rows reach later plain, adaptive and tool turns as a neutral marker (`lib/orbit/image-marker.ts`), never as an assistant answer, never dropped; the four chats' history is unchanged (`orbit` null).
- **Logs and keys:** met. No `console.`/logger lines added; keys only via `apiKeyFor` on the server.
- **Design tokens, contrast, 44px:** met for the new controls (chip ×, Try again, Open Usage at `min-h-11`; tester measured 6.05:1 and higher). Send and Tools at 36px are PR 3's controls, not new here (see "Not blocking").
- **Payments:** untouched.

### Checklist A (9a)

| Item | Status | Evidence |
|---|---|---|
| A1 explicit control, one message | met, **rule amended** (fix 3) | `sendTarget`, tests in `components/orbit-image.test.tsx`; tester both sizes |
| A2 OpenAI only, from config | met | `lib/orbit/image.ts:26-37`; route tests (xai → 400, no key, paused, no price) |
| A3 ownership, Orbit-only, flag | met | route tests; tester against real local routes |
| A4 reserve → call → reconcile | met | see Safeguards |
| A5 what the student sees | **not met** (fixes 1, 2, 5) | duplicate "Try again"; `save_failed` wording untrue; silent 4,000 cut |
| A6 stays after reload | met | `app/api/orbit/image-history.test.ts`; tester reloaded a real image row |
| A7 later answers not misled | met | marker tests on plain and tool paths; choice stated in handoff |
| A8 not while an answer runs | met | `busy` on the client, the lease on the server; tester |
| A9 privacy line | met | test and tester |
| A10 cost stated | met | PR description and handoff: $0.04 flat, about 3.8×. Low-allowance line not seen live (demo), covered by a unit test |
| D21–D24, E25–E27, F28–F32, G33–G35 (image rows) | met, except F31 (one failing test until fix 1) | as above |

### Decisions on the tester's bugs

1. **Duplicate "Try again":** fix now (one string).
2. **`save_failed` wording:** confirmed from code. Before generation (`lib/orbit/image.ts:79`, `:83`) the reservation is released and nothing is made; after generation (`:112`, `:115`) the image is paid for and nothing is saved, so a reload never shows it. "Reopen the chat to check" is untrue in every case. Fix now (truthful states).
3. **Emptying the box turns image mode off:** change it. The mode is switched on only by an explicit Tools action and stays visible (chip, placeholder, Send label), so keeping it while the box is emptied is still explicit; turning it off silently sends the reworded description as a normal paid question, which is not what the student asked for. **Item A1 is amended:** emptying the box no longer clears image mode; replacing the text (starter, course launch), ×, an accepted send, New chat, opening a chat and choosing a course still do. The feature session records this on the issue.
4. **Add files disabled with no reason:** fix now (one hint string).
5. **Silent 4,000-character cut:** fix now for Orbit. This is a new route, the fix is a few lines, and PR 10 removes the four chats, so a follow-up would only ever be for Orbit. The four chats keep their behaviour.

### Required changes (most serious first)

1. `lib/orbit/image.ts:112` and `:115` with `components/orbit-image.tsx:21` — `save_failed` tells the student to reopen the chat to find an image that was never saved — use two codes: before generation (`:79`, `:83`, released, not accepted) say e.g. "Your description couldn't be saved, so no image was made. Try again."; after generation (`:112`, `:115`, e.g. `image_not_saved`) say e.g. "The image was made but couldn't be saved to this chat." Neither may mention reopening the chat. Tests in `app/api/images/orbit-route.test.ts` (both codes, and the existing settle and release states unchanged) and `components/orbit-image.test.tsx` (wording).
2. `lib/orbit/image.ts:30` — a description over 4,000 characters is cut silently, and the limit is a literal — move the limit to `config/orbit.ts` (`ORBIT_IMAGES.maxPrompt: 4000`, additive) and refuse a longer description with 400 `too_long` before anything is reserved or saved (the text and image mode stay, as for other refusals). Map it in `imageErrorText` to e.g. "Keep the description under 4,000 characters." Optionally also block Send in image mode on the client. Route test: 4,001 characters → 400, zero reservations, zero inserts; 4,000 → accepted.
3. `components/orbit-chat.tsx:624` and `components/orbit-image.tsx:59` — emptying the box silently turns image mode off — keep image mode when the box is emptied (amended A1 above); a replacement (starter, course launch) still clears it. Update the "emptying the box or replacing its text clears it" test in `components/orbit-image.test.tsx:76` to the new rule.
4. `components/orbit-image.tsx:19` — "The image couldn't be created. Try again." followed by the Try again button reads "Try again" twice — change the text to "The image couldn't be created." and make `components/orbit-image.tester.test.tsx` pass (keep it, or move its case into `components/orbit-image.test.tsx` and delete the tester file).
5. `components/orbit-chat.tsx:632` — in image mode Add files is disabled but its hint still describes text documents — when `imageMode` is on, the hint says e.g. "Turn off Create image to add files". Component test for the hint.

After these: `npm run lint`, `npm run typecheck`, `npm test` (all passing, no failing tester test) and `npm run build`, then a short tester re-check of items 1–5 at 375×812 and 1280×800.

### Not blocking (suggestions or follow-ups)

- **36px Send and Tools on phones:** PR 3's existing controls; this PR only reuses them (the disabled "Create image" Send copies the same size). Not blocking 9a. Worth a small follow-up for the composer controls (item 25 asks 44px).
- **Try again after a provider failure saves the description twice:** listed out of scope in the checklist (a failed image leaves the prompt row, also in the four chats). Not blocking; it doesn't charge twice (each click is one reservation). Follow-up.
- A new chat whose prompt row fails to save after the chat row was created leaves an empty Orbit chat (released, no charge). Harmless; no change needed.

### HUMAN REVIEW REQUIRED

HUMAN REVIEW REQUIRED: `lib/orbit/image.ts` and `app/api/images/route.ts` (new Orbit path making paid live OpenAI image calls, reserve/settle), plus the history changes in `app/api/orbit/route.ts` and `lib/chat/turn.ts` (context sent to paid answers). This PR ends with `needs-human` and Slack approval, never auto-merge, and needs the second-model review for paid-call changes before merge. A PASS from this reviewer won't replace that.

## Review round 2

**Verdict: PASS.** HUMAN REVIEW REQUIRED still applies (paid OpenAI image calls from Orbit; see below).

- Date: 2026-12-21. Commit: `6fa8454` on `feature/146-orbit-only-9a` (fix commit `9867ddb`, tester round 2 `6fa8454`). `git fetch origin`: `origin/main` is still `5364505`, so main hasn't moved and the branch needs no new merge.
- Inputs: `git diff origin/main...HEAD` (20 files; the round 1 tester test `components/orbit-image.tester.test.tsx` is gone), `git show 9867ddb`, and the tester's round 2 in `docs/reviews/feature-146-orbit-only-9a-tester.md` (no bugs at 375×812 and 1280×800, light and dark).

### Checks run by the reviewer (safe env: keys and production Supabase unset, `LIVE_MODELS=off`, no live or paid calls)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 197 files, 2,270 tests, 0 failed |
| `npm run build` | pass (exit 0) |
| Diff greps | no `console.`/logger or `NEXT_PUBLIC_` lines added in code (only in this review file's text); test files changed vs `origin/main` are additions only (633 insertions, 0 deletions); `app/api/images/route.test.ts` and `route.ownership.test.ts` unedited |

### Scope

Unchanged from round 1 apart from the fix: `9867ddb` touches only `lib/orbit/image.ts`, `config/orbit.ts` (additive `ORBIT_IMAGES.maxPrompt`), `components/orbit-image.tsx`, `components/orbit-chat.tsx`, their tests, the handoff, and removes the tester's test file. No harness, screenshot, script, log, dependency, migration, `lib/billing`, `config/economics.ts`, `config/models.ts`, `lib/auth`, `proxy.ts`, login or signup change. Met.

### Round 1 changes, checked against `9867ddb`

| # | Required change | Status | Evidence |
|---|---|---|---|
| 1 | Two save codes with true wording | met | `lib/orbit/image.ts:82`, `:86` return `save_failed` (before generation, no chat id, so not accepted: text and mode stay); `:116`, `:119` return `image_not_saved` with the chat id. `components/orbit-image.tsx:23`, `:25`: "Your description couldn't be saved, so no image was made. Try again." and "The image was made but couldn't be saved to this chat." Neither mentions reopening the chat (test "the save messages say what happened…"). Route tests for both codes, including a failed prompt insert in an existing chat and a failed reply-row insert. Tester saw both screens (stubbed). |
| 2 | Limit in config, refuse with `too_long` | met | `config/orbit.ts` `maxPrompt: 4000`; `lib/orbit/image.ts:30-33` trims, then refuses over the limit with 400 `too_long` before the config/key check, ownership, rate limit, lease, reserve and any insert; no more `.slice(0, 4000)`. Route test: 4,001 → 400, nothing written or reserved, no settle; 4,000 → 200, one reserve, the full prompt saved and sent. `imageErrorText("too_long")` maps it. Tester: real route, box keeps all 4,001 characters, mode stays on. |
| 3 | Emptying the box keeps image mode | met | `imageModeAfterEdit` is now `on && !edit.replaced` (`components/orbit-image.tsx`); the `onChange` call is no longer gated on `input.trim()`. Starter (`orbit-chat.tsx:713`), course launch (`:454`), New chat, opening a chat or folder, ×, and an accepted send still clear it. Test updated to the amended A1 rule; handoff records the amendment. |
| 4 | "Try again" once | met | `IMAGE_TEXT.failed` is "The image couldn't be created."; image timeouts use the new `IMAGE_TEXT.timeout` "This took too long and stopped." (tool turns keep `TOOL_TEXT.timeout`). Test counts one "Try again" for provider error, timeout and `image_not_saved`. Tester test deleted, its case moved into `components/orbit-image.test.tsx`. |
| 5 | Add files hint in image mode | met | `addFilesHint` in `components/orbit-chat.tsx` returns "Turn off Create image to add files" when image mode is on; component test renders it on the disabled menu item. Tester measured 8.15:1 (light), 8.59:1 (dark). |

### Reserve → call → reconcile for the new codes (read from `lib/orbit/image.ts`)

- **`too_long`:** returned at `:33`, before `isLive`/key checks, ownership reads, `overRateLimit`, `claim_orbit_turn` (`:60`), `reserve` (`:68`) and every insert. Nothing reserved, written or leased. Met.
- **`save_failed`:** only at `:82` (new chat insert failed) and `:86` (prompt insert failed), both after `reserve` and before `generateImage`; each calls `release()` = one `settle(…, "released", 0, …, "save_failed")` (live only) and returns. No provider call. Tests assert one settle, released, no adapter call. Met.
- **`image_not_saved`:** only at `:116` (upload failed) and `:119` (reply row failed), both after the single `settle(…, "settled", price, …)` at `:108`. Neither path calls `settle` again or releases, so the paid image is settled exactly once. Tests assert one settle, settled at the flat price, never released. The lease is released in `finally` on every path. Met.
- Provider errors are unchanged: `failureState(e)` settle and 502 with the chat id.

### Checklist A (9a), round 2

A1 (amended), A2, A3, A4, A6, A7, A8, A9, A10 met as in round 1. **A5 now met** (fixes 1, 2 and 4: true save wording, no silent cut, one "Try again"). D21–D24, E25–E27, F28–F32 and G33–G35 rows for images met; F31 now met (all four checks pass on `6fa8454`, shown above). G35 (needs-human, no auto-merge, second-model review) is the updater's step 8 and stays open until the PR exists.

**Not verifiable here:** a real image, real reserve/settle against Supabase and the real `image_not_saved` path (live models aren't allowed on #146; covered by mocked route tests and the tester's stubs); real screen readers.

### Decisions in the fix (accepted)

- Image-reply timeout text "This took too long and stopped." (image only). Accepted.
- The four chats keep their silent 4,000 cut (`app/api/images/route.ts` non-Orbit path unchanged, its tests unedited). Accepted: out of scope for 9a, and PR 10 removes the four chats.
- The limit counts UTF-16 code units (`String.length`), so an emoji counts as two. Accepted: it only makes the limit slightly stricter, the refusal is explicit, and nothing is cut.
- No client-side Send block on long text; the server refuses and the box keeps the text. Accepted.

### Not blocking (suggestions)

1. `components/orbit-image.tsx:26` — "Keep the description under 4,000 characters." while exactly 4,000 is accepted; "to 4,000 characters or fewer" would be exact. Wording only.
2. `docs/reviews/feature-146-orbit-only-9a-pr.md:11` and `:35` — the PR description doesn't yet mention `too_long` (the 4,000 limit in `config/orbit.ts`), the two save codes, or the amended "emptying the box keeps image mode" rule; the handoff does. Add one line each so Noah and Jake approve what is actually built.
3. Round 1's follow-ups still stand (36px Send/Tools on phones from PR 3; a provider failure followed by Try again saves the description twice, with no double charge).

### HUMAN REVIEW REQUIRED

HUMAN REVIEW REQUIRED: `lib/orbit/image.ts` and `app/api/images/route.ts` (new Orbit path making paid live OpenAI image calls, reserve/settle, including the new `save_failed` / `image_not_saved` / `too_long` paths), `config/orbit.ts` (`ORBIT_IMAGES`), plus the history changes in `app/api/orbit/route.ts` and `lib/chat/turn.ts` (context sent to paid answers). This PR ends with the `needs-human` label and Slack approval, never auto-merge, and needs the second-model review for paid-call changes before merge. This PASS doesn't replace that.

## Review round 3

**Verdict: CHANGES_REQUESTED (docs only).** The code fix in `e60c801` is accepted; the PR description and handoff need to say what Noah and Jake are approving. HUMAN REVIEW REQUIRED still applies.

- Date: 2026-12-21. Commit: `e60c801` on `feature/146-orbit-only-9a` (after round 2 PASS at `bbfdbf3`). `git fetch origin`: `origin/main` is still `5364505`, so main hasn't moved and the branch needs no new merge.
- Inputs: `git show e60c801` (6 files: `lib/orbit/image.ts`, `app/api/images/orbit-route.test.ts`, `components/orbit-image.tsx`, `components/orbit-image.test.tsx`, the handoff, the PR description), `git diff --stat origin/main...HEAD` (20 files, same set as round 2), and the feature session's summary of the second-model review (defect found; re-check of `e60c801` PASS; `lib/chat/turn.ts` and `lib/orbit/call.ts` insert the chat before reserving).

### Checks run by the reviewer (safe env: keys and production Supabase unset, `LIVE_MODELS=off`, no live or paid calls)

| Check | Result |
|---|---|
| `npm run lint` | pass (exit 0) |
| `npm run typecheck` | pass (exit 0) |
| `npm test` | pass: 197 files, 2,271 tests, 0 failed |
| `npm run build` | pass (exit 0) |
| Fix is tested | In a throwaway worktree outside the repo (removed afterwards), `lib/orbit/image.ts` from `bbfdbf3` with the `e60c801` tests: 8 tests in `app/api/images/orbit-route.test.ts` fail, including "a new chat's reservation never names a chat that isn't saved yet". So the PR's "these tests fail on the code before the fix" is true. |

### Scope

`e60c801` touches only the Orbit image path, its tests, the wording change and the two docs. No harness, script, screenshot, log, dependency, migration, `lib/billing`, `supabase/`, `config/economics.ts`, `lib/auth`, `proxy.ts`, login or signup change. Met.

### The fix, read against the code and the database functions

- `lib/orbit/image.ts:70`: reserve metadata spreads `conversationId` only when `existing` (a chat already checked as the student's own Orbit chat at `:42-48`); a new chat sends none. The ownership raise in `reserve_budget_v2` (`supabase/migrations/0025_trial_usd_budget.sql:21`) only fires for a non-null `conversationId`, so a new chat's reservation no longer fails. Met.
- Reserve still comes before every write (`:68-75` before the inserts at `:80-86`); `release()` still settles once with `released` and no `conversationId` (the chat may not exist). Met.
- `:106` (provider failure) and `:110` (success) pass `{ conversationId: conversation.id }` to `settle`; `settle_budget_v2` merges it with `metadata = metadata || p_metadata` (`supabase/migrations/0009_usage_analytics.sql:118`) and does not set the `conversation_id` column. So for a new chat `ledger.conversation_id` stays null and the id is only in `metadata`, as the handoff says. Settle still happens exactly once per path. Met.
- Trade-off (accepted, Noah can overrule): new-chat images are missing from the admin report's per-chat spend (`conversation_spend` in `0020`, `where conversation_id is not null`) but are still counted per student, per model and in totals; budget enforcement doesn't use `conversation_id`. The other option (save the chat before reserving, as `lib/chat/turn.ts` does) would break the "nothing left behind on an allowance refusal" rule this PR chose. Smaller and reversible as is.
- Route test fake reserve now applies the same ownership rule; new test checks both cases. Met.
- `too_long` wording "Keep the description to 4,000 characters or fewer." (round 2 suggestion 1). Met.

### Checklist

A1-A10, D21-D24, E25-E27, F28-F32 and G33-G34 for images stay met as in round 2; F31 met again on `e60c801` (above). G35 (needs-human, no auto-merge, second-model review) stays open until the PR exists. Not verifiable here: a real image and real reserve/settle against a shared Supabase (live models not allowed on #146); the updater's local `reserve_budget_v3` check was a throwaway script I didn't re-run.

### Problems (CHANGES_REQUESTED, docs only, most serious first)

1. `docs/reviews/feature-146-orbit-only-9a-pr.md:14` — the PR description doesn't mention the cost-accounting trade-off, and Noah and Jake approve from this file — add that `ledger.conversation_id` stays empty for new-chat images, so they're missing from the admin per-chat spend report (`0020`, `conversation_spend`) but still counted per student, per model and in totals, with the chat id kept in the ledger row's metadata.
2. `docs/reviews/feature-146-orbit-only-9a-pr.md:46` and `:55` — stale: says the fix "needs the reviewer's re-check" and "A second-model review is needed before merge" — say the second-model review found the new-chat reservation defect, it was fixed in `e60c801`, the second model re-checked `e60c801` and passed it, and give the reviewer's round 3 result (and round 4 once run).
3. `docs/reviews/feature-146-orbit-only-9a-pr.md:59` and `:61` — "Not verified yet" lists the reviewer re-check as the next step — update to the actual state after the re-check.
4. `docs/handoffs/2026-12-19-orbit-only.md:341`, `:348`, `:349` — the fix round 2 line doesn't record the second-model re-check PASS, and "Next action" ("runs the student-tester and reviewer round … then a second-model review") and "Authorization still needed: … second-model review" are stale — record defect found, fixed in `e60c801`, re-check PASS; next action is the reviewer's round 4 on the docs, then `needs-human` and Slack approval; remove second-model review from what is still needed.

No code change is requested. Once the docs are fixed, round 4 only needs to check those lines (plus the four checks if any code moves).

### HUMAN REVIEW REQUIRED

HUMAN REVIEW REQUIRED: `lib/orbit/image.ts` and `app/api/images/route.ts` (paid live OpenAI image calls from Orbit, reserve/settle metadata including the new-chat `conversationId` change), `config/orbit.ts` (`ORBIT_IMAGES`), and the history changes in `app/api/orbit/route.ts` and `lib/chat/turn.ts`. The PR ends with `needs-human` and Slack approval, never auto-merge.

## Review round 4

**Verdict: PASS (docs only).** HUMAN REVIEW REQUIRED still applies.

- Date: 2026-12-21. Commit: `1fe72b1` on `feature/146-orbit-only-9a` (after round 3 at `af4a0a0`). `git fetch origin`: `origin/main` is still `5364505`, so the branch needs no new merge.
- Scope: `git show 1fe72b1 --stat` touches only `docs/handoffs/2026-12-19-orbit-only.md` and `docs/reviews/feature-146-orbit-only-9a-pr.md`. `git diff e60c801 HEAD --stat` shows only those two files plus this review file, so no code changed since `e60c801` and the round 3 results (lint, typecheck, 197 files / 2,271 tests, build, all pass) still hold. Not re-run this round. `git diff --check e60c801 HEAD` is clean. No "fix/close/resolve #<number>" wording in the three docs.

### Round 3 items

1. PR description cost-accounting trade-off (`-pr.md:15`): met. It says `ledger.conversation_id` stays empty for new-chat images, that they're missing from `conversation_spend` (`0020`) but still counted per student, per model and in totals, that the chat id is kept in the ledger row's metadata, and that budget limits don't use `conversation_id`. This matches what round 3 read in `lib/orbit/image.ts:70,106,110` and `settle_budget_v2`. The alternative it names (save the chat first) matches round 3.
2. Stale second-model and re-check text (`-pr.md:47-51`, `:60`): met. Lists round 2, the second-model review (defect found, fixed in `e60c801`, re-check passed), round 3 (code accepted, docs changes requested) and round 4 as pending. That was true when written. This round is its result.
3. "Not verified yet" (`-pr.md:64-65`): met. The reviewer re-check is gone. It now lists the real image and real reserve/settle against a shared Supabase as not verifiable (live tests not allowed on #146), and gives the next step as `needs-human` plus Slack approval.
4. Handoff (`docs/handoffs/2026-12-19-orbit-only.md:341`, `:348`, `:349`): met. The fix round 2 line records the defect, the `e60c801` fix and the re-check passing. Next action is reviewer round 4, then `needs-human` (no auto-merge) and Slack approval. The second-model review is no longer listed under authorization still needed.

Status line (`:325`): "implemented; tester rounds 1-2 done, reviewer round 3 accepted the code, round 4 (docs) pending", still risky with `needs-human` and no auto-merge. Accurate as of `1fe72b1`.

Not verifiable here: the second-model review and its re-check PASS come from the feature session's summary. I didn't see that review myself.

Suggestion (non-blocking): when the PR opens, the updater can change "Round 4 (docs re-check): pending" in the PR description and the handoff Status line to "PASS". That's a docs-only change and doesn't need another review.

### HUMAN REVIEW REQUIRED

HUMAN REVIEW REQUIRED: `lib/orbit/image.ts` and `app/api/images/route.ts` (paid live OpenAI image calls from Orbit, reserve/settle metadata including the new-chat `conversationId` change), `config/orbit.ts` (`ORBIT_IMAGES`), and the history changes in `app/api/orbit/route.ts` and `lib/chat/turn.ts`. The PR ends with `needs-human` and Slack approval, never auto-merge.
