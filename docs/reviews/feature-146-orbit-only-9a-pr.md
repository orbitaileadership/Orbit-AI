Part of #146

## What students can now do

In Orbit, a student can open **Tools → Create image**, describe a picture and get an image back, without switching to ChatGPT. It works for one message: after the image is made, the next message is a normal question again. The image stays in the chat after a reload, and later Orbit answers know an image was made there without pretending they drew it. Orbit images are always made by OpenAI, and the screen says "Your description goes to OpenAI." while image mode is on.

## What changed

**Server (paid call)**
- `app/api/images/route.ts`: a request with `orbit: true` goes to the new Orbit path; every other request (the four chats) runs exactly as before.
- `lib/orbit/image.ts` (new): the Orbit path. Always OpenAI's image model (`ORBIT_IMAGES` in `config/orbit.ts`, model and price from `IMAGE_MODELS.openai` in `config/models.ts`); a different `provider` is refused. Before anything is written or reserved it checks: Orbit switched on, OpenAI set up, priced and not paused, the chat is the student's own Orbit chat (by `user_id` and `orbit_mode`) and not a quiz, the course is theirs, the rate limit, and the Orbit lease (one Orbit reply at a time). Then reserve → save the chat and description (a failed save releases the reservation) → generate → settle → store in the private `generated` bucket under the student's id. Demo mode makes no call and no charge.
  - A description over 4,000 characters (`ORBIT_IMAGES.maxPrompt` in `config/orbit.ts`) is refused with `too_long` before anything is reserved or saved, never cut. The box keeps the text and the screen says "Keep the description to 4,000 characters or fewer."
  - Two save codes, each with true wording: `save_failed` means the chat or description couldn't be saved before the image was made (the reservation is released, nothing made or charged: "Your description couldn't be saved, so no image was made. Try again."). `image_not_saved` means the image was made and charged but couldn't be stored or added to the chat ("The image was made but couldn't be saved to this chat.").
  - New chat reservation (fix after the second-model review): a new chat isn't saved until after the reservation, and the ledger's reserve function refuses a chat id the student doesn't own yet. So a new chat's reservation no longer names the chat (an existing chat's still does), and the chat id is recorded in the ledger row's metadata when it's settled. Without this every live image in a new Orbit chat would have failed with `reserve_failed`. Checked against the real reserve function on the local database (see below).
  - **Cost-accounting trade-off (please confirm):** for images in a new chat, `ledger.conversation_id` stays empty, so they're left out of the admin report's per-chat spend (`conversation_spend` in migration `0020`). They're still counted per student, per model and in totals, budget limits don't use `conversation_id`, and the chat id is kept in the ledger row's metadata. Images in an existing chat keep `conversation_id` as before. The other option, saving the chat before reserving as the four chats do, would leave a chat behind when the allowance refuses the image.
- `config/orbit.ts`: new `ORBIT_IMAGES` (`provider: "openai"`, `maxPrompt: 4000`). No existing key, price or limit changed.

**Chat history and reload**
- `app/api/orbit/route.ts`: GET returns `kind` and a one-hour signed URL for image replies in the student's own folder (`lib/orbit/image-urls.ts`, new); the storage path isn't sent. The plain/adaptive answer path now reads image rows and sends them as a neutral marker.
- `lib/chat/turn.ts` (4 lines, Orbit policy only): tool turns also see the marker. The four chats' history is unchanged.
- `lib/orbit/image-marker.ts` (new): the marker text and helpers.

**Screen**
- `components/orbit-tools.tsx`: "Create image" item in the existing Tools menu.
- `components/orbit-image.tsx` (new): image texts, request body, outcome rules and the image reply (creating, image, demo, error with Try again).
- `components/orbit-chat.tsx`: image mode (chip with 44px ×, "Describe an image", Send labelled "Create image", privacy line, low-allowance line), sending, and showing image replies. Search the web's chip and Add files step aside while image mode is on ("Turn off Create image to add files"). Create image is off while an answer runs and while files are attached.
- Image mode is for one message. Emptying the box keeps image mode on (changed in review, so rewording a description can't turn it into a paid question by accident); ×, an accepted send, New chat, opening another chat, choosing a course, a starter or a course launch turn it off.

## Cost

One image costs **$0.04 flat** (GPT Image 2.5, `config/models.ts`), about **3.8×** a plain Orbit question (about $0.0107). It's its own request, so it isn't counted in a search turn's $0.15 / 8-call limit; the flat price, the student's allowance and the 12-a-minute rate limit bound it. No price, allowance or limit changes.

## How it was tested

Local only, synthetic accounts and data, `LIVE_MODELS` off. No live or paid call was made.
- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 197 files, 2,271 tests pass
- `npm run build`: pass (one existing font warning)
- Final run on the pushed branch (after review round 4, `origin/main` `5364505`): all four pass again, same counts.
- New tests: `app/api/images/orbit-route.test.ts` (success order reserve → generate → settle, new and existing Orbit chat, course, OpenAI forced, flag off, signed out, no key, paused, missing price, another student's chat, four-AI chat, missing chat, bad id, quiz chat, another student's course, empty description, rate limit, busy lease, allowance, failed save releases, 429 released, timeout uncertain, upload failure, new request id per click, four chats unchanged), `app/api/orbit/image-history.test.ts` (GET kind and signed URL for the owner only, own-folder paths only, older rows; plain path marker), `components/orbit-image.test.tsx` (Tools item, chip, one-message rules, explicit-only sending, double click, all reply states, error words), `lib/orbit/image-marker.test.ts`, and one added case in `app/api/orbit/tools-route.test.ts` (tool path marker). Also covered: `too_long` at 4,001 characters (4,000 accepted), both save codes, and the one-message rules. No existing test was edited; `app/api/images/route.test.ts` and `route.ownership.test.ts` pass unedited.
- New chat reservation: the route test's fake reserve now refuses a chat id that isn't a saved chat of the student's, as the real reserve function does, and one test checks a new chat's reservation names no chat. These tests fail on the code before the fix.
- Real reserve function, local database only (synthetic `@example.test` user, no provider call, no money): reserving with a not-yet-saved chat id fails with "conversation ownership" (the bug); reserving the way the fixed code does succeeds, releases to zero, and a settle after the chat is saved records the chat id in the row's metadata.
- Phone (375×812) and desktop (1280×800), light and dark: student-tester rounds 1 and 2 (`docs/reviews/feature-146-orbit-only-9a-tester.md`). Round 1 found 5 minor bugs (save wording, long descriptions cut silently, emptying the box, "Try again" shown twice, the Add files hint); all fixed, round 2 found none.

## Reviewer verdict

Review file: `docs/reviews/feature-146-orbit-only-9a.md`.
- Round 2: PASS with HUMAN REVIEW REQUIRED.
- Second-model review: found the new-chat reservation defect above. Fixed in `e60c801`; the second model re-checked `e60c801` and passed it.
- Round 3 (on `e60c801`): code accepted, CHANGES_REQUESTED on the docs only (this description and the handoff). HUMAN REVIEW REQUIRED still applies.
- Round 4 (docs re-check): PASS with HUMAN REVIEW REQUIRED.

## HUMAN REVIEW REQUIRED

This PR adds a paid provider call to Orbit. Please check:
- `lib/orbit/image.ts` and `app/api/images/route.ts` (OpenAI image generation, reserve → generate → settle, refusals before writes)
- `config/orbit.ts` (`ORBIT_IMAGES`)
- `app/api/orbit/route.ts` and `lib/chat/turn.ts` (what later answers see)

The **second-model review** required for paid-call changes (`docs/DECISIONS.md`) is done: it found the new-chat reservation defect, `e60c801` fixed it, and the re-check passed. No migration, no change to `lib/billing`, `config/economics.ts`, `lib/auth` or prices.

## Not verified yet

- A real image from Orbit, and a real reserve and settle against a shared Supabase: not verifiable here, because live model tests aren't allowed on #146. The reserve function was checked only on the local database. Noah's production check after merge: "Create an image: an image appears, and stays after a reload."
- Next: this PR has the `needs-human` label and no auto-merge; it waits for Noah or Jake to approve in Slack. Voice (dictation, read aloud, voice conversation) follows in PR 9b.

## Rollback

Revert this PR. No database change. Orbit chats that already have images still open; the older screen shows an image reply as its description text.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
