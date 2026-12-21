Part of #146

## What students can now do

In Orbit, students can add a photo, a pasted screenshot, a scanned PDF or a full document (up to 3 files), by the attach button, by pasting, or by dragging them onto the chat, with or without typing a question. One AI reads them and answers, with numbered source cards for the pages it used. Before sending, the line by the files says which AI will read them ("One AI reads this: Grok 4.7 (xAI)."). Later questions in that chat keep going to one AI, which still sees the files. If a chat has more than 4 images, the AI is shown the newest 4 and told which older ones it can't see, and the reply says "Orbit read part of your files, not all of it." If a file is too big to read in one question, Orbit reads fewer pages and says which ("Orbit read pages 1–5 of scan.pdf, not pages 6–8."). The old message "For images or scanned pages, use ChatGPT, Claude, Gemini or Grok" is gone.

## What changed

**Routing and paid calls (server)**
- `app/api/orbit/route.ts`: a question with files, or in a chat with files, is a tool turn (one AI through `runChatTurn`), with adaptive Orbit on or off. Files are checked against the signed-in student before any write, lease or reservation: another student's, already used elsewhere, in a course, failed, still processing or missing → 404 `attachment_unavailable`; 4 files or bad IDs → 400. Empty text is allowed when files are attached (the chat is titled with the first file's name). No AI that can read everything → 503 (`orbit_files_unavailable` for scanned pages), nothing saved or charged. Quiz chats keep today's path; images and scans there are refused (`orbit_quiz_files`). New `GET /api/orbit?tools=files` names the AI and every AI company that has read files in the chat (owner only, no paid call).
- `lib/orbit/tool-route.ts`, `config/orbit.ts`: AI choice by what the files need: scanned or picture PDFs → Claude Sonnet 5.5, then GPT-6.1 Sol (`ORBIT_TOOLS.pageModels`, new, existing IDs); everything else → Grok 4.7, then Claude, then Sol. Chosen once before any paid call; never swapped. `ORBIT.messageChars` (15,000) added. No price, allowance, limit or model ID changed.
- `lib/chat/turn.ts` (Orbit policy, except the left-out-images note below, which the four chats also get; nothing new shows on their screen): refuses a file used elsewhere since the route's check (never drops it silently); follow-ups and Continue re-read the chat's latest files; if the question and its pages don't fit the turn's $0.15 or the AI's context, reads fewer pages from the end before anything is reserved and tells the AI which; a scan with no page left is refused (402) with no charge; saves which pages were read and a partial-read notice with the reply.
- `lib/chat/material.ts`: an optional page cap (default unchanged) and a record of the pages sent and left out. `loadImages` also returns the names of images it didn't send (beyond the newest 4, or not downloadable) and how many it sent, and `lib/chat/turn.ts` tells the AI which ones (in the four chats too, which had the same silent drop). The note says "Only the newest 4 images…" only when the limit was the cause, otherwise "Some images in this chat were not sent with this question."; each file name in it is cut to 100 characters. In Orbit the reply saves the partial-read notice.
- `lib/orbit/details.ts`: optional `pagesRead` and a `files_partial` notice in `orbit-tools-v1` (older records still parse).

**Screen**
- `components/orbit-chat.tsx`: images and scanned PDFs attach; paste a screenshot; drop files on the chat (desktop; the attach button covers phones); send files with no text; the box stops at 15,000 characters with a plain note for a too-long paste; the privacy lines and the memory note by the files; file source cards and `[S#]` chips (the four chats' components); the pages-read and partial-read notes; plain words for each refusal.
- After merging PR 9a (Create image): files-only sends and Create image mode both work in the same composer; a paste or drop while Create image is on says "Turn off Create image to add files.", and dragging files over the chat in that mode shows the same words instead of "Drop files to add them". A connection error after Orbit has taken the question no longer brings the files back as chips, so a resend can't attach them twice.
- `components/file-chip.tsx`: an optional 44px remove button (Orbit only); focus moves to the next chip or the box after removing one.

## Cost per question (estimates from docs/ORBIT_TOOLS_PLAN.md section 7; no live calls)

| Question | AI | Estimate | Against a plain question ($0.0107) |
|---|---|---|---|
| Image | Grok 4.7 | $0.0134 | 1.3× |
| Ordinary document | Grok 4.7 | $0.0142 | 1.3× |
| Large document | Grok 4.7 | $0.0342 | 3.2× |
| Scanned PDF, 8 pages | Claude Sonnet 5.5 | $0.0450 | 4.2× |
| Largest file request | Claude, fewer pages | ≤ $0.15 | up to 14× |

File questions no longer buy a planner or four votes (about $0.0005 saved) but send much more of the file, so most cost about the same to 3× more, and scanned PDFs cost more because Claude reads them. Follow-ups in a chat with images or scans re-send them, so they cost about as much as the first question. Every paid call still goes through reserve → call → reconcile with the reply's `parentRequestId`, inside the existing $0.15 and 8 calls per question. No new kind of paid call (no OCR or vision call) was added.

## How it was tested

- Final checks at `eab018b` (December 21, 2026; `origin/main` still `b545079`): `npm run lint` passed; `npm run typecheck` passed; `npm test` 205 files, 2,397 passed, 0 failing; `npm run build` passed. Run locally through the safe wrapper (live models off, no keys, local Supabase).
- First checks, after merging `origin/main` `5364505`: lint passed; typecheck passed; `npm test` 197 files, 2,299 passed, 0 failing; build passed.
- New tests (all mocked): `app/api/orbit/files-route.test.ts` (44 cases: one AI per file turn with adaptive on and off, AI choice and fallbacks, none available, follow-ups for text, images and scans, empty text, 4 files, too long, each ownership case with zero writes and reservations, another student's chat, the engine's late refusal, quiz chats, one reserve and settle with `parentRequestId`, image and page tokens in the reservation, release on 429, uncertain on mid-stream error, Stop, fewer pages with the notice, refusal when no page fits, the 8-page cap, partial-read notice, `[S#]` kept and stripped and returned to the owner only, a scanned page cited by page, Continue on the same AI with the files, memory off and on, no content in logs, demo mode, the GET preview and "more than one AI"); `lib/orbit/tool-route-files.test.ts`; `lib/chat/material-pages.test.ts`; `components/orbit-files.test.tsx`.
- Existing tests changed, with why: 6 attachment tests in `app/api/orbit/route.test.ts` and 1 in `app/api/orbit/adaptive-route.test.ts` now run in a legacy quiz chat, because files take the plain path only there now (assertions unchanged). `components/orbit-chat-screen.test.ts` checked the removed "use ChatGPT…" text; it now checks the text is gone. No test in `app/api/chat` or `lib/chat/*.test.ts` changed.
- Student-tester round 1 (phone 375×812 and desktop 1280×800, light and dark, demo replies): 4 bugs, all addressed in fix round 1 with the reviewer's 5 defects: a scan read in full was called "read part of your files" (now not, in Orbit and in the AI's note, only for files with no text); the quiz-chat privacy line named one AI (now "In a quiz chat, your files go to the AIs that answer.", or the quiz refusal for an image or scan); Stop before the reply started left a chip that couldn't be sent (the screen now opens the saved chat or drops the chips and says to open it from the chat list); a file dropped outside the message box opened in the browser (now the whole chat area takes drops, and drops elsewhere are blocked). Also: a failed "does this chat have files?" check now refuses (500) instead of answering without the files, no Copy button under a files-only message, and the tool path's length limit matches the box (15,000 characters).
- After fix round 1: lint passed; typecheck passed; `npm test` 198 files, 2,312 passed, 0 failing (the tester's two failing tests pass); build passed.
- Student-tester round 2: all four round 1 bugs fixed; 2 new bugs, both fixed in fix round 2. Pressing Stop once after the answer had started sent the files again as an empty question (the Stop button turned into Send under the pointer); now Stop and Send are separate buttons, a submit from the Stop click is ignored, and the files stay on the stopped message instead of coming back as chips. The box took 15,000 characters but the server refused anything over 14,988; both Orbit paths now use the box's limit (15,000 accepted, 15,001 refused).
- After fix round 2: lint passed; typecheck passed; `npm test` 199 files, 2,319 passed, 0 failing; build passed.
- Student-tester round 3 (at `7558b11`, both sizes): no bugs; both round 2 bugs confirmed fixed. Two observations: an error after the answer started brought the files back as chips, so a resend attached them twice (fixed in fix round 3), and a message with a lone surrogate character can make the API return 500 (API-only, left as a follow-up).
- Second-model review of the paid-call routing and accounting: one defect found, fixed in fix round 3: with more than 4 images in a chat, the older ones were dropped silently (no note for the AI, nothing on screen). Re-check of the fix pending.
- Merged `origin/main` `b545079` (PR 9a Create image, #145 PR 5d); conflicts in the Orbit route, the Orbit screen and `docs/ORBIT_MODE.md` resolved keeping both PRs. PR 9a's `components/orbit-image.test.tsx` now expects PR 7a's Add files hint.
- After the merge and fix round 3: lint passed; typecheck passed; `npm test` 205 files, 2,393 passed, 0 failing (new: 6 images across 2 messages → 4 sent, the note names the 2 left out, the notice is saved; 3 images → no note; an error after meta restores no chips); build passed. No test in `app/api/chat` or `lib/chat/*.test.ts` changed.
- Student-tester round 4 (at `3a3e142`, phone and desktop, light and dark, demo replies): no bugs. Checked in the browser: the partial-read notice with 6 images (none with 4), no chips back after an error after meta, and the merged composer with Create image (files refused by paste and drop, one image request per double-click, files-only send).
- Nit round after reviewer round 3 and the second-model re-check (both PASS): the left-out-images note no longer says "newest 4" when the images failed to download, file names in it are capped at 100 characters, and the drag overlay in Create image mode says "Turn off Create image to add files". Lint passed; typecheck passed; `npm test` 205 files, 2,397 passed, 0 failing (new: 3 cases added at the end of `lib/chat/material.test.ts`, limit vs failed download, name cap, no note; 1 in `components/orbit-files.test.tsx` for the drag text; no existing test edited); build passed.

## Reviewer verdict

Round 1 CHANGES_REQUESTED; round 2 PASS at `7558b11` on condition of tester round 3 (no bugs); round 3 PASS (`93016d0`) on the merge and fix round 3. The second-model review of paid-call routing and accounting found the silent image drop, fixed in `3a3e142`; its re-check PASS. Student-tester rounds 1–4 (round 4: no bugs). Reviewer round 4 on the nit round: PASS, HUMAN REVIEW REQUIRED. Review file: `docs/reviews/feature-146-orbit-only-7a.md`.

## HUMAN REVIEW REQUIRED

- `app/api/orbit/route.ts` (paid-call routing for file turns, file ownership, GET preview of the AI)
- `lib/chat/turn.ts` (the shared billable engine: late file refusal, page fit before reservation, follow-up files)
- `lib/orbit/tool-route.ts` and `config/orbit.ts` (which paid AI reads files)
- `lib/chat/material.ts` (page counts that feed the reservation)

The second-model review of the paid-call routing and accounting found one defect (silent image drop), fixed in `3a3e142`; its re-check passed.

## Not verified yet

The nit round (unit tests only); the fewer-pages path in a live session (demo mode skips the $0.15 check, so it is unit-test evidence only); real image and scanned-PDF reading and real costs; staging and production. Next: this PR has the `needs-human` label and no auto-merge; Noah or Jake approves it by replying `approve` in its Slack thread (#orbit-releases or the feature channel), and the Slack approvals workflow merges that commit once checks pass. Before approving, Noah checks one real question per kind in production: a pasted screenshot with no text, a scanned PDF page question, and two questions about a text PDF.

## Rollback

Revert the PR. Saved file replies stay readable; a reply saved with the new partial-read notice shows without its "Answered by" chip on older code.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
