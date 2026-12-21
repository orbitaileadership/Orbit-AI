Part of #146

## Voice in Orbit: dictation, voice conversation and read aloud (PR 9b)

### What students can now do

- **Dictate a message.** A microphone button beside Orbit's message box turns speech into text and puts it in the box. Nothing is sent until the student checks it and presses Send. It works in Create image mode too (it fills the description).
- **Talk with Orbit.** A second button opens the voice screen: the student speaks, Orbit answers out loud with a short answer, and both stay in the chat as text. One AI answers (Claude Haiku 5.5, or GPT-6 Luna if Haiku is unavailable), and the screen says which one. It searches the web only if the student turned on "Search the web".
- **Hear an answer read aloud.** Listen under a finished answer works as before.
- If something goes wrong (out of allowance, another answer running, signed out, offline, a quiz chat), the voice screen says so and pauses, instead of quietly listening again.

Voice only starts when the student presses one of these buttons. The browser asks for the microphone first.

### What changed

**Server**
- `config/orbit.ts`: `ORBIT_TOOLS.voiceModels` = Claude Haiku 5.5, then GPT-6 Luna (existing model IDs; no price, limit or model change).
- `lib/orbit/tool-route.ts`: the voice order goes through the existing `toolOrder` / `chooseToolModel`, comes first, and ignores the thinking level.
- `app/api/orbit/route.ts`: `voice: true` is a tool turn (one AI, no voting, planner or specialist, whether adaptive Orbit is on or off), capped at 1,200 output tokens, with no thinking level. Refused before anything is saved, leased or charged: `voice` not a boolean, voice with Continue, with new files or with a quiz start (400), voice in a quiz chat (409 `voice_quiz_chat`), no voice AI available (503). Continue on a cut-off voice reply stays on the same AI as a normal text turn at 4,000 tokens, never swapped. New `GET /api/orbit?tools=voice` names the AI before the student speaks (same choice function as the question) and, for the student's own saved chat, whether it is a quiz chat.
- `lib/chat/turn.ts` (Orbit policy only): a voice Orbit turn's cap is `VOICE_MAX_OUTPUT` (1,200), which sizes the reservation, the search and summary checks and the AI's answer; no thinking level is sent. The four chats' path is unchanged.

**Voice components** (only new optional props; the four chats don't pass them and behave as before)
- `components/voice-button.tsx`: `size="large"` (44px buttons, reduced-motion dot and spinner), `label`, `describedBy`, `onState`.
- `components/voice-mode.tsx`: `onSend` may return `{ error }` (shown on the screen, then Paused), `notes` (extra lines), `size="large"` (44px voice picker, smaller circle on short phones, the screen scrolls so End stays reachable).
- `lib/voice/client.ts`: clear text for paused, signed out and offline (they used to show "Couldn't turn that into text."). This text also shows in the four chats.

**Orbit screen** (`components/orbit-chat.tsx`)
- "Dictate a message" and "Talk with Orbit" beside Send, 44px. "Your voice is sent to OpenAI to turn into text." while recording. A transcript that would pass 15,000 characters is refused with the existing "too long" text, never cut, and the typed text stays.
- The voice screen names the AI ("One AI answers: Claude Haiku 5.5 (Anthropic)." then "Answered by …"), says "Orbit sends what it hears as your question.", "Voice gives short, quick answers. Turn on Search the web if you need recent facts.", and Tavily's line when Search the web is on.
- A voice turn never changes the typed draft, file chips, image mode or a one-message search. Listen isn't shown on failed replies.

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
- `npm test`: 208 files, 2,454 tests pass
- `npm run build`: pass (one existing font warning)
- New tests: `app/api/orbit/voice-route.test.ts` (Haiku, Luna on pause, none → 503 with nothing reserved, 1,200 cap with no tools and `fast`, reservation sized at 1,200, `parentRequestId`, $0.15 refusal, search only with Search the web, partial, Continue on Haiku at 4,000, failure with no second AI, Stop, lease and busy, new chat in a course, quiz chat 409, bad bodies 400, 401/403/flag off, `?tools=voice`), `lib/orbit/tool-route-voice.test.ts`, `components/orbit-voice.test.tsx`. No existing test was edited.
- Phone and desktop checks: _to be filled after the student-tester round._

### Reviewer verdict

_To be filled: `docs/reviews/feature-146-orbit-only-9b.md`._ Second-model review: _to be filled._

### HUMAN REVIEW REQUIRED

- Adds paid calls from Orbit (transcription, a voice answer, an optional search, speech) and changes the shared engine's Orbit policy: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `config/orbit.ts`, `components/orbit-chat.tsx`, `components/voice-mode.tsx`, `components/voice-button.tsx`, `lib/voice/client.ts`.
- Not touched: `lib/billing`, `config/economics.ts`, `config/voice.ts`, `app/api/transcribe/route.ts`, `app/api/speak/route.ts`, `supabase/migrations`, `lib/auth`.

### Not verified yet

- No live voice turn, transcription or speech (live tests aren't allowed on #146). Noah's production check after merge: "Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud: each works."
- Follow-ups: `/api/speak` has no rate limit or provider-pause check and trims to 600 characters silently; `/api/transcribe` has no provider-pause check; the four chats' voice screen still returns to listening after a refused send. The privacy page should name OpenAI, ElevenLabs and Tavily.

### Rollback

Revert this PR. Voice turns already saved stay as normal text messages in their chats. No data or settings change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
