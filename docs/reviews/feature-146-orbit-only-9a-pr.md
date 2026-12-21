Part of #146

## What students can now do

In Orbit, a student can open **Tools → Create image**, describe a picture and get an image back, without switching to ChatGPT. It works for one message: after the image is made, the next message is a normal question again. The image stays in the chat after a reload, and later Orbit answers know an image was made there without pretending they drew it. Orbit images are always made by OpenAI, and the screen says "Your description goes to OpenAI." while image mode is on.

## What changed

**Server (paid call)**
- `app/api/images/route.ts`: a request with `orbit: true` goes to the new Orbit path; every other request (the four chats) runs exactly as before.
- `lib/orbit/image.ts` (new): the Orbit path. Always OpenAI's image model (`ORBIT_IMAGES` in `config/orbit.ts`, model and price from `IMAGE_MODELS.openai` in `config/models.ts`); a different `provider` is refused. Before anything is written or reserved it checks: Orbit switched on, OpenAI set up, priced and not paused, the chat is the student's own Orbit chat (by `user_id` and `orbit_mode`) and not a quiz, the course is theirs, the rate limit, and the Orbit lease (one Orbit reply at a time). Then reserve → save the chat and description (a failed save releases the reservation) → generate → settle → store in the private `generated` bucket under the student's id. Demo mode makes no call and no charge.
- `config/orbit.ts`: new `ORBIT_IMAGES` (`provider: "openai"`). No existing key, price or limit changed.

**Chat history and reload**
- `app/api/orbit/route.ts`: GET returns `kind` and a one-hour signed URL for image replies in the student's own folder (`lib/orbit/image-urls.ts`, new); the storage path isn't sent. The plain/adaptive answer path now reads image rows and sends them as a neutral marker.
- `lib/chat/turn.ts` (4 lines, Orbit policy only): tool turns also see the marker. The four chats' history is unchanged.
- `lib/orbit/image-marker.ts` (new): the marker text and helpers.

**Screen**
- `components/orbit-tools.tsx`: "Create image" item in the existing Tools menu.
- `components/orbit-image.tsx` (new): image texts, request body, outcome rules and the image reply (creating, image, demo, error with Try again).
- `components/orbit-chat.tsx`: image mode (chip with 44px ×, "Describe an image", Send labelled "Create image", privacy line, low-allowance line), sending, and showing image replies. Search the web's chip and Add files step aside while image mode is on. Create image is off while an answer runs and while files are attached.

## Cost

One image costs **$0.04 flat** (GPT Image 2.5, `config/models.ts`), about **3.8×** a plain Orbit question (about $0.0107). It's its own request, so it isn't counted in a search turn's $0.15 / 8-call limit; the flat price, the student's allowance and the 12-a-minute rate limit bound it. No price, allowance or limit changes.

## How it was tested

Local only, synthetic accounts and data, `LIVE_MODELS` off. No live or paid call was made.
- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 197 files, 2,264 tests pass
- `npm run build`: pass (one existing font warning)
- New tests: `app/api/images/orbit-route.test.ts` (success order reserve → generate → settle, new and existing Orbit chat, course, OpenAI forced, flag off, signed out, no key, paused, missing price, another student's chat, four-AI chat, missing chat, bad id, quiz chat, another student's course, empty description, rate limit, busy lease, allowance, failed save releases, 429 released, timeout uncertain, upload failure, new request id per click, four chats unchanged), `app/api/orbit/image-history.test.ts` (GET kind and signed URL for the owner only, own-folder paths only, older rows; plain path marker), `components/orbit-image.test.tsx` (Tools item, chip, one-message rules, explicit-only sending, double click, all reply states, error words), `lib/orbit/image-marker.test.ts`, and one added case in `app/api/orbit/tools-route.test.ts` (tool path marker). No existing test was edited; `app/api/images/route.test.ts` and `route.ownership.test.ts` pass unedited.
- Phone (375×812) and desktop (1280×800), light and dark: **not yet run**; the student-tester's report goes in `docs/reviews/feature-146-orbit-only-9a-tester.md`.

## Reviewer verdict

Pending. Checklist: `docs/reviews/feature-146-orbit-only-9a.md`.

## HUMAN REVIEW REQUIRED

This PR adds a paid provider call to Orbit. Please check:
- `lib/orbit/image.ts` and `app/api/images/route.ts` (OpenAI image generation, reserve → generate → settle, refusals before writes)
- `config/orbit.ts` (`ORBIT_IMAGES`)
- `app/api/orbit/route.ts` and `lib/chat/turn.ts` (what later answers see)

A **second-model review** is needed before merge (paid-call change, `docs/DECISIONS.md`). No migration, no change to `lib/billing`, `config/economics.ts`, `lib/auth` or prices.

## Not verified yet

- The tester's phone and desktop checks, and the reviewer's verdict.
- A real image from Orbit (live tests aren't allowed on #146). Noah's production check after merge: "Create an image: an image appears, and stays after a reload."
- Next: tester and reviewer round, then `needs-human` and Slack approval. Voice (dictation, read aloud, voice conversation) follows in PR 9b.

## Rollback

Revert this PR. No database change. Orbit chats that already have images still open; the older screen shows an image reply as its description text.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
