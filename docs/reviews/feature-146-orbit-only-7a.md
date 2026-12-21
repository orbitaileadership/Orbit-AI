# Review: feature/146-orbit-only-7a (#146 PR 7a)

> **Split (feature session, December 21, 2026):** this branch is 7a (sections A, C, D, E, F and G). Section B ("Only my course material", items 14–17) moved to 7b (`feature/146-orbit-only-7b`, its own review file). Section B is kept below for reference only and is not part of this PR.

## Goal

A student can give Orbit a photo, a pasted screenshot, a scanned PDF or a full document (dragged in, pasted or attached, with or without a question typed) and get one AI's answer that actually read it, with numbered `[S#]` citations to the pages it used, instead of "For images or scanned pages, use ChatGPT, Claude, Gemini or Grok". In a course chat they can also choose "Only my course material". Every paid call stays inside the existing $0.15 and 8-call limits per question. **Priority: P1** (essential student experience for the Orbit-only direction; it touches P0 areas: paid calls, file ownership, truthful citations and incomplete states).

**This PR is risky.** It changes which AI is paid for file and image questions and how much they cost. It ends with the `needs-human` label and Slack approval, never auto-merge.

Part of #146. Baseline: `origin/main` at `bca4d7e` (PRs 1–6 merged; PR 6 is #163). Design source: `docs/ORBIT_TOOLS_PLAN.md` sections 2 (Search, files and images), 4 (Which AI answers, row 3 and row 4), 5 (Images, scanned PDFs, documents; Course excerpts; Only my course material), 6, 7, 8, 9 items 2 and 4, 10, 11 and 12 row 7, and its "Where PR 6 differs" note. Noah's December 20 answers on #146 (all five "yes") that matter here:

- **(1)** Orbit counts each finished tool round at its real cost; the $0.15 stays. PR 6 already does this in `lib/orbit/tool-budget.ts` (settled = actual, reserved/uncertain = reservation). PR 7 adds no AI-requested tool rounds, so this rule is reused, not changed.
- **(2)** When a file request is too big for $0.15, Orbit reads fewer pages and **says which it read**.
- **(4)** Orbit stays at 3 files and about 15,000 characters a message. The box must match (today it allows 24,000, `components/orbit-chat.tsx:571`).
- **(5)** One free rule decides when to *offer* tools. How PR 6 ended (`docs/handoffs/2026-12-19-orbit-only.md`, PR 6 section): the shared engine is `lib/chat/turn.ts`; the Orbit tool path is taken only for `web: true` or an accepted Continue; any `run` body is refused 400; an accepted suggestion searches one message; the AI is offered no tools. PR 7 adds a second, non-guessing trigger for the tool path: **the turn or chat has attached files** (and, in 7b, course-only). That is a fact about the request, not a word rule, so it does not reopen the PR 6 rule decisions.
- Choices already made: one AI per tool question, no planner or voting; Grok 4.7 usually; Claude Sonnet 5.5 reads scanned PDFs (Grok can't read PDF pages, `config/models.ts:331`).

### #143 status (checked December 21, 2026)

#143 (Orbit quality) is **open**. Its only merged PR is #144 (`feature/143-orbit-quality-1`, rubric and fixtures). No PR exists for `feature/143-orbit-quality-2` and that branch is not on the remote. `lib/orbit/direct-context.ts` on `main` was last changed by #118. **So the `[S#]` change to the plain Orbit path (`lib/orbit/direct-context.ts`) is out of this PR** (plan section 5 and 12: "Don't edit it until #143's change merges"). `[S#]` on **tool turns** is in scope: it comes from the shared engine's existing material code (`lib/chat/material.ts`, `grounding`, `stripInventedCitations`), which does not touch `direct-context.ts`.

## Split recommendation: 7a and 7b

Row 7 bundles three separable things: (a) routing every file and image question to one AI with a new budget-fit step for pages, (b) the composer (attach images, paste, drag, send without text, box limit, privacy lines), and (c) course-only plus course `[S#]`. Together that is server routing, cost accounting, engine changes and a large screen change, too much for one careful review of paid-call logic. Recommended:

- **7a (this branch, `feature/146-orbit-only-7`): files and images on one AI.** Checklist sections A, C, D, E and F below. Attached text documents, images and scanned PDFs go to a tool turn; the AI is chosen by what the files need; follow-up questions in a chat with files stay on tool turns; fewer pages when too big, and which pages were read; `[S#]` for attached files (and, in a course chat, the course files the engine already gathers) with source cards; send without text; paste and drag; box at the 5,000-token / about 15,000-character limit; the privacy lines.
- **7b (next branch, `feature/146-orbit-only-7b`, its own review file): "Only my course material" in Orbit.** Checklist section B. Tools item in course chats; the server reads `courseOnly` for Orbit; course-only questions take the tool path with the engine's strict rules (`lib/chat/context.ts:134-144`); search off; course `[S#]` on those turns.
- **Later (7c, or folded into whichever PR is open when #143 merges): `[S#]` on the plain Orbit path** in `lib/orbit/direct-context.ts`, on top of #143's change.

If the feature session keeps PR 7 as one branch instead, every section below applies to it, and the session records that choice on the issue. If it accepts the split, section B moves to `docs/reviews/feature-146-orbit-only-7b.md` unchanged and this file covers sections A, C–G only. The PR list in the issue changes only after the user agrees (AGENTS.md "Features" step 7); until then the split is a recommendation recorded as an issue comment.

## In scope (7a)

- `app/api/orbit/route.ts`: a request with `attachmentIds`, or in a chat that already has attached files, goes to the tool path (`toolTurn` → `runChatTurn`, Orbit policy) before the adaptive and all-four checks, with or without `web`. Empty text allowed when files are attached. The GET preview (today `?tools=search`) also names the AI for the files in the composer and chat.
- `lib/orbit/tool-route.ts`: AI choice by content, plan section 4 rows 3–4: a PDF with scanned or picture pages (`needs_ocr`, or `visual_pages` the question would read) → Claude Sonnet 5.5, then GPT-6.1 Sol; anything else (images, text documents, search) → Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol. Mixed turns follow the same order. Pure function, no AI call.
- `config/orbit.ts`: additive only, e.g. a `ORBIT_TOOLS.visualPdfModels` list using existing IDs (`anthropic-default`, `openai-default`). No price, limit, model ID or existing-flag change.
- `lib/chat/turn.ts`: Orbit-policy-only changes (four chats unchanged): refuse unusable or unowned attachment IDs instead of silently dropping them; fit the request to $0.15 by reading fewer scanned/picture pages and saying which; allow an empty question with files.
- `lib/chat/material.ts`: only if the fewer-pages step needs a page cap parameter; default behaviour for the four chats unchanged.
- `lib/orbit/tool-budget.ts`: only if a helper is needed for the page fit (for example "largest number of pages that fits"). The counting rule stays as PR 6 left it.
- `lib/orbit/details.ts`: the `orbit-tools-v1` details may record the files read and pages skipped (optional fields; older records still parse; no new version unless needed).
- `components/orbit-chat.tsx`, `components/orbit-tools.tsx`: attach images and scanned PDFs, paste a screenshot, drag files in, send with no text, box limit, file chips with "read as page images", source cards and `[S#]` chips (reuse the four chats' components), the privacy lines, the "pages read" notice.
- `lib/orbit/attachments.ts`: either unchanged and unreachable for new file turns, or removed if nothing calls it any more (with its test). Not both kept and half-used.
- Tests (section F). `docs/ORBIT_MODE.md`: short dated note. `docs/ORBIT_TOOLS_PLAN.md` only where the build differs, with the reason. Review, tester report, handoff (`docs/handoffs/2026-12-19-orbit-only.md`, PR 7 section) and PR description (`docs/reviews/feature-146-orbit-only-7-pr.md`).

## Out of scope

- **`lib/orbit/direct-context.ts` and `[S#]` on the plain Orbit path** (waits for #143, see above). `git diff main...HEAD -- lib/orbit/direct-context.ts` must be empty.
- **Course-only** if the split is accepted (7b). Course `[S#]` on plain text-only course questions (they stay on the plain path, unchanged).
- The adaptive planner, voting, specialist and plain-answer paths in `lib/orbit/` (other than the routing decision in `app/api/orbit/route.ts` that sends file turns away from them).
- YouTube, Python, plugins, folder, Wolfram, skills, study modes, Add from apps, @mention, older-message lookup on tool turns, the memory "Memory updated" line (PR 8). Create image, dictation, voice (PR 9). Removing the four chats (PR 10).
- More than 3 files, longer messages, a higher $0.15, more than 8 calls, a different answer cap (Noah's answers 2 and 4: no limit changes). Any change to prices, allowances, model IDs, fallbacks or existing flags: `config/models.ts`, `config/economics.ts`, `config/context.ts`, `config/files.ts`, `config/search.ts`, `config/thinking.ts`, existing keys in `config/orbit.ts`.
- Changing how files are uploaded, extracted or indexed (`app/api/files/route.ts`, `lib/files/*`): no new OCR step and no new paid call at upload time. Uploads stay free and server-side as today.
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `supabase/migrations`. `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`. The public privacy page (note any gap under "Next action" in the handoff).
- New dependencies, new outside services, live model calls (live tests are **not allowed** on #146).

## Done checklist

"Tool turn" = an Orbit question sent to one AI through `runChatTurn` with the Orbit policy. "File turn" = a tool turn because the message or chat has attached files. "Mocked" = fake provider replies and fake file storage; no live model calls (`LIVE_MODELS=off`). Where a check needs the live branch of the engine (the $0.15 check runs only when `live`), tests mock `isLive`/keys and the provider adapter. Browser checks use synthetic accounts, synthetic files (a made-up lecture PDF, a photo of a hand-drawn graph, a two-page scanned PDF made from images) and local Supabase.

### A. Files and images on one AI (7a)

1. **A file turn goes to one AI.** A message with 1–3 attached files (text document, image or scanned PDF) is answered by one AI through `runChatTurn`: no planner, no ballots, no specialist, whether `ORBIT_ADAPTIVE_ENABLED` is on or off. *Proof:* route test with adaptive on and off asserts one provider call, zero `orbit_plan`/ballot/specialist reservations, and the reply's `model_id` is the chosen AI; tester sends a file question at 375×812 and 1280×800 and sees one AI named on the reply.
2. **The right AI reads it.** Choice happens before any paid call, from the files' saved `kind`, `status` and `visual_pages`: a scanned PDF (`needs_ocr`) or a PDF whose picture/diagram pages the question will read → Claude Sonnet 5.5, then GPT-6.1 Sol; images, text documents and everything else → Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol. Mixed turns follow the order (scanned PDF + image → Claude). The student's thinking level is honoured or the AI is skipped. IDs come from `config/orbit.ts`. *Proof:* `lib/orbit/tool-route.test.ts` table: image, text doc, scanned PDF, PDF with diagram pages, mixed, each with first-choice unavailable, thinking level set; reviewer reads the order against plan section 4.
3. **No silent model substitution.** If no AI that can read everything is available, nothing is saved, sent or charged and the student sees "No AI can read all of this right now: scanned pages. Remove it or try again later." (or the plan's "That tool isn't available right now."). A chosen AI that fails after the call starts fails the turn; no second AI is called. Grok is never chosen for scanned pages (it would only be told it "can't see" them). *Proof:* route tests: Claude and Sol both unavailable + scanned PDF → 503 `orbit_tool_unavailable`, no message row, no reservation; provider error after start → error state, one provider call only.
4. **Follow-ups stay with the files.** Once a chat has attached files, every later question in it (no new file) is also a tool turn, so the files and earlier file-based answers keep going to one AI, not to four voters (plan section 10, "A later plain question is different"). Quiz chats keep their current path (see item 12). *Proof:* route test: second message with no `attachmentIds` in a chat with a file → tool path, file passages included, no ballots; tester asks a follow-up and the answer still cites the file.
5. **Send with no text.** A message with files and an empty box sends (the server accepts empty `content` only when `attachmentIds` has at least one usable file); the bubble shows the files, and the chat title is the first file name or a short default, never blank. Empty text and no files is still refused. *Proof:* route tests (empty + file → 200 tool turn; empty + no file → 400); component test; tester pastes a screenshot and presses Send with no text.
6. **Images, scanned PDFs and full documents are actually read.** Images go to the AI as images (up to `MAX_IMAGES` 4, `IMAGE_TOKENS` each); scanned and picture pages go as page PDFs (up to `MAX_VISUAL_PAGES` 8) to Claude/Sol; text documents use the engine's document budget (`CONTEXT.materialTokens`, or `largeTaskMaterialTokens` for "summarize/whole/entire…"), not the old 2,000-token excerpt cap. Anything not sent is named to the AI and the student (existing `notes`). *Proof:* route tests assert the mocked provider receives `images`/`documents` and the passage block; tester checks the answer describes the graph and answers about page 2 of the scanned PDF.
7. **Fewer pages when too big, and which were read (Noah's answer 2).** Before reserving, if the answer call with all selected pages/images would pass the turn's $0.15 (`checkCall`/`answerFits`) or the context cap, the server drops scanned/picture pages from the end until it fits, then tells the AI and shows the student "Orbit read pages 1–5 of scan.pdf, not pages 6–8. Ask about the others in another message." (wording may differ but must name the file and pages). If even zero visual pages don't fit, it's refused before any charge (402 `orbit_turn_budget`, user message not left half-done; same handling as PR 6). Text passages are never dropped silently. *Proof:* `lib/orbit/tool-budget.test.ts` or a new pure-function test for the page fit (Claude, 8 pages + 12,000 tokens of text → fewer pages); route test asserts the notice in the stream and saved details, and the reservation is ≤ $0.15; tester sees the notice with a large synthetic scan (mocked live path or unit evidence if demo can't reach it, stated in the tester report).
8. **Ownership, RLS and unusable files.** Only the student's own, ready (or `needs_ocr`), not-yet-used uploads attach. Another student's file ID, a file already in another chat or course, a failed or still-processing file, or a non-UUID → refused **before** any chat, message, link or reservation (404 `attachment_unavailable` / 400), never silently dropped. Today the engine drops unknown IDs silently (`lib/chat/turn.ts:166-169`); the Orbit policy must refuse instead, and the four chats keep their current behaviour. Follow-up turns read only files linked to this chat (`conversation_id`), checked with `user_id` and RLS. GET returns attachment metadata only for the owner. *Proof:* route tests for each case with zero reservations and zero inserts; a test that a second student's chat ID with files returns 404 and no file data; tester tries a file ID from another synthetic account (devtools request).
9. **3 files, about 15,000 characters.** At most `ORBIT.maxAttachments` (3) files per message, enforced on the screen (the 4th shows a short message, nothing is lost) and the server (400). The box's `maxLength` matches the server's 5,000-token check (about 15,000 characters) instead of 24,000, and a too-long paste shows a plain message rather than a 413 after sending. *Proof:* component test for the limit and `maxLength`; route test 4 files → 400; tester pastes a very long text.
10. **Cost of every paid call: reserve → call → reconcile.** The answer call reserves with the real input estimate including images (`IMAGE_TOKENS` each) and visual pages (`PAGE_TOKENS` each), carries `parentRequestId` = reply ID, and settles at real cost or releases on refusal; uncertain outcomes are charged in full. A due summary and a "Search the web" search in the same turn still go through their own reserve/settle and count in the same $0.15 and 8 calls. **No separate OCR or vision call is added**; scanned pages and images are read inside the one answer call. If the build adds any other paid call, it needs its own reserve → call → reconcile, is listed in the PR description and is HUMAN REVIEW REQUIRED. *Proof:* route tests assert one `reserve` + one `settle` per answer, the reserved micros include the image/page tokens, `parentRequestId` on every reservation, release on a 429 before start; reviewer greps the diff for provider calls outside `runChatTurn`.
11. **Stop, failure and incomplete states.** Stop during a file answer ends loading, saves the reply as partial (never complete) and settles as PR 6 does. A provider error, timeout (one 240-second deadline) or cut-off answer shows the existing incomplete/error states; Continue on a cut-off file answer stays on the same AI and still sees the files. A failed send restores the typed text and the file chips. *Proof:* route tests for error, timeout and `finishReason: "length"` → partial + Continue on the same model; component test for chips restored after a failed send; tester presses Stop and goes offline mid-send at both sizes.
12. **Quiz chats and the four chats unchanged.** Quiz chats and quiz starts keep today's path (PR 6: `toolTurn` returns null for `mode === "quiz"`); the session decides whether images are refused there with a clear message or allowed via the tool path, records it, and tests it. The four chats (`/api/chat`, `app/chat/chat-app.tsx`) behave exactly as on `main`: same output cap, same attachment handling (silent filtering kept), same material and citation code by default. *Proof:* every existing test in `app/api/chat/route.test.ts`, `app/api/chat/route.ownership.test.ts`, `lib/chat/*.test.ts` passes **unedited** (`git diff main...HEAD -- app/api/chat lib/chat/*.test.ts` shows only added cases, if any); tester attaches an image in one four-AI chat and it works as before.
13. **Plain Orbit unchanged.** A text-only question in a chat with no files (and no "Search the web") still takes the plain adaptive or voting path, with the same prompts and cost. Course chats with no files keep their current excerpts on the plain path. `lib/orbit/direct-context.ts` is not in the diff. *Proof:* existing Orbit route tests pass unedited; `git diff main...HEAD -- lib/orbit/direct-context.ts lib/orbit/direct.ts lib/orbit/voting.ts lib/orbit/call.ts` empty.

### B. "Only my course material" in Orbit (7b if split)

14. **The choice exists only where it makes sense.** In a course or course-folder Orbit chat, Tools shows "Only my course material" (on/off, visible state, keyboard reachable, 44px). It is not shown in a chat with no course. Turning it on turns "Search the web" (and any one-message search) off and says so; the two can't both be on. *Proof:* component test; tester at both sizes.
15. **The server enforces it.** `courseOnly: true` on `/api/orbit` is saved to `conversations.course_only` (existing column, no migration) only for the student's own course chat, and sends the question to a tool turn with the engine's strict prompt (`lib/chat/context.ts:134-144`). `web: true` with course-only is refused or ignored **with a visible note**, never silently (the engine today ignores it silently, `lib/chat/turn.ts:285`). A plain-path Orbit turn never runs while course-only is on. *Proof:* route tests: course-only → tool path, strict text in the system prompt, no Tavily call; course-only in a chat without a course → 400; course-only + web → refused or note.
16. **Says so when the course doesn't cover it.** No matching passage → "I couldn't find this in your course files" (existing strict prompt); no course files at all → the existing "no course files yet" text. No general-knowledge answer. *Proof:* route test with an empty `search_chunks` result asserts the strict "couldn't find" instruction; tester asks an unrelated question with course-only on.
17. **Course `[S#]` on tool turns.** Course files gathered by the engine are numbered `[S#]`, saved as sources with the reply, shown as source cards, and invented numbers are stripped (`stripInventedCitations`). Section chats still see only their section files plus the parent syllabus (`docs/COURSE_WORKSPACE.md`); a deleted section → `section_unavailable`, never wider context. *Proof:* route tests for a course chat and a section chat; tester in a synthetic course.

### C. Citations and saved sources

18. **Truthful `[S#]`.** On file turns, passages and page images are numbered `[S#]` by the engine; the reply keeps only numbers that were sent; sources (file name, page, excerpt or "(page read as an image)") are saved on the reply and returned by GET for the owner only; the screen shows them as source cards with `[S#]` chips using the four chats' existing components. A scanned page is cited by its page number. No `[S#]` is shown for a file that wasn't sent. *Proof:* route test: mocked answer with `[S1]` and an invented `[S9]` → saved content has no `[S9]`, sources saved; GET returns them; component test renders chips; tester reloads the chat and the chips are still there.
19. **Honest about partial reading.** When only some passages or pages were used (budget, page cap, large PDF over `INLINE_INDEX_BYTES`, unreadable file), the AI is told and the student sees a short note ("Orbit read part of this, not all of it" or the specific pages). The answer never claims to have read the whole file when it didn't. *Proof:* route test asserts the note in saved details/stream for each case; tester sees it with a large document.

### D. Privacy and consent

20. **One AI named before sending.** When a file or image is in the composer (or the chat already has files), the line by the chips reads "One AI reads this: Grok (xAI)." with the AI the server would use **now** for those files (scanned → Claude (Anthropic)), from the same choice function as the POST (no second copy of the order). It replaces today's "parts of it go to the AIs that answer". The always-visible line "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. *Proof:* GET preview route test (scanned vs image vs unavailable); component test for the text; tester at both sizes, light and dark.
21. **More than one company in a chat is disclosed.** If files in this chat have been read by more than one AI company (for example Grok for a photo, then Claude for a scanned PDF), the chat shows "More than one AI has read files in this chat: Grok (xAI), Claude (Anthropic)." before the student sends the next file question. Derived from saved replies' `model_id`, not from the browser. *Proof:* route/GET test and component test; tester makes this happen with a photo then a scan.
22. **Existing consent steps kept.** Memory: as today, a fact may be saved from a file turn only if the student turned memory on; when memory is on and a file is added, the student sees "Orbit may remember facts from this file and use them in other chats." No new memory path. Uploads stay private (owner-only storage, existing route). *Proof:* component test for the memory note; route test that memory off → no `saveMemories` call on a file turn.
23. **No student content in logs or analytics.** No file names, passages, image data, message text or answers in `console.*`, error messages returned to the screen, `trackEvent` properties or ledger metadata (the existing `usageContext` shape only). Provider keys stay server-side. *Proof:* reviewer greps the diff for `console.`, `trackEvent(`, logged objects; a test that a provider error response body is not echoed.

### E. What students see (375×812 and 1280×800, light and dark)

24. **Attach, paste, drag.** The attach button accepts images and PDFs (scanned included) as well as documents. Pasting an image into the box attaches it (text paste still pastes text). Dragging files onto the chat shows a drop area and attaches them; dragging works on desktop and the attach button covers phones. Upload progress, "Reading…" and a failed upload are shown on the chip with a remove button. Unsupported type or too-large file: a short plain message, nothing sent. *Proof:* component tests for paste (image vs text), drop, and the unsupported message; tester does each at both sizes.
25. **Chips and the composer fit.** File chips wrap; long file names don't widen the page; no sideways scroll at 375px; the message box stays visible with 3 chips and the privacy line on a 375×812 phone; all new targets at least 44px; no text under 16px; colours from `app/globals.css` tokens, contrast at least 4.5:1 in both themes. *Proof:* tester screenshots described in the report (not committed); reviewer checks classes use tokens.
26. **Keyboard and screen readers.** Attach, remove chip, the drop area alternative and any new toggle are reachable by keyboard with visible focus; removing a chip moves focus to the next chip or the box; chips have accessible names including state ("lecture.pdf, scanned, read as page images"); upload and "pages read" status changes are announced (`aria-live`). *Proof:* component tests for names and focus; tester tabs through at both sizes.
27. **Clear errors, never stuck.** Signed out mid-send → "Please sign in again." with the typed text and chips kept. Offline → the existing offline text, nothing lost. Out of allowance → "You've used your AI allowance for now." with Usage link. Over $0.15 even after fewer pages → a plain message, no charge. Every failure ends the loading state. *Proof:* component tests for each error mapping; tester runs signed-out, offline and a mocked 402.
28. **The answer says which AI read the files.** The reply shows the one AI that answered (existing tool-turn details), and the old "Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok." text is gone from Orbit. *Proof:* component test; grep that `FILE_NOT_TEXT_TEXT` no longer blocks images or scans.

### F. Tests to add (all mocked)

29. New or extended: `lib/orbit/tool-route.test.ts` (AI choice by content, mixed, unavailable, thinking level); `app/api/orbit/tools-route.test.ts` or a new `app/api/orbit/files-route.test.ts` (file turn routing adaptive on/off, follow-ups, empty text, ownership cases, 4 files, quiz chats, fewer pages + notice, reservation includes image/page tokens, `parentRequestId`, release on refusal, error/timeout/length, `[S#]` kept/stripped and saved, GET preview and "more than one AI", memory off; 7b: course-only cases); `lib/orbit/tool-budget.test.ts` (page fit helper if added); component tests for attach/paste/drop/limits/chips/privacy lines/errors (`components/orbit-*.test.tsx`). Each covers success, failure and out-of-allowance as plan section 11 asks. *Proof:* listed in the PR description; reviewer reads them and runs `npm test`.

### G. Checks and process

30. **Scope and size.** Only the files in "In scope" plus tests and the review/tester/handoff/PR description files. No harnesses, screenshots, scripts, logs, temp configs, new dependencies or unrelated refactors. *Proof:* `git diff --stat main...HEAD`.
31. **No migration.** `supabase/migrations` not in the diff (`files.conversation_id`, `messages.attachment_ids`, `messages.sources`, `orbit_details` and `conversations.course_only` already exist). *Proof:* `git diff --stat main...HEAD -- supabase`.
32. **Payments stay off; config untouched.** No change to `config/economics.ts`, prices, allowances, limits or model IDs; any new `config/orbit.ts` key is additive and uses existing IDs. *Proof:* `git diff main...HEAD -- config`.
33. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; results pasted in the round log. *Proof:* reviewer re-runs them.
34. **Student tester report** shows each item in sections A–E working on phone (375×812) and desktop (1280×800), including signed-out, offline, Stop, a wrong file ID and the over-budget notice, with no open bugs. Items the demo mode can't reach (the live $0.15 branch) are marked as unit-test evidence, not browser evidence.
35. **Second-model review** of the paid-call routing and accounting (`docs/DECISIONS.md` and plan section 12), recorded in this file, before the PR is marked ready.
36. **Docs.** `docs/ORBIT_MODE.md` dated note (file turns, which AI, fewer pages, privacy lines). `docs/ORBIT_TOOLS_PLAN.md` "Where PR 7 differs" only if needed. Handoff PR 7 section with decisions, checks, not-verified list, rollback (revert; saved file replies stay readable) and next action. Decisions also posted as an issue comment. PR description says `Part of #146` and lists the HUMAN REVIEW REQUIRED files.

## Cost per question (estimates from `docs/ORBIT_TOOLS_PLAN.md` section 7; no live calls)

| Question | AI | Estimate | Against a plain question ($0.0107) |
|---|---|---|---|
| Image | Grok 4.7, 4,600 in / 700 out | $0.0134 | 1.3× |
| Ordinary document | Grok 4.7, 5,000 / 700 | $0.0142 | 1.3× |
| Large document | Grok 4.7, 15,000 / 700 | $0.0342 | 3.2× |
| Scanned PDF, 8 pages | Claude Sonnet 5.5, 19,000 / 700 | $0.0450 | 4.2× |
| Largest file request | Claude, capped by fewer pages | ≤ $0.15 | up to 14× |

Effect against today: file questions in Orbit today send up to 2,000 tokens of excerpts to four voters plus a lead (or the adaptive planner plus answer); moving them to one AI removes the planner/voting calls (about $0.0005 saved) but sends more of the file, so most file questions cost about the same to 3× more, and scanned PDFs cost more because Claude reads them. Images already attached earlier in the chat are re-sent on follow-ups (up to 4), so follow-ups in an image chat cost about as much as the first question. The PR description must state this.

## Safeguards that apply (AGENTS.md)

- **Server-side secrets:** provider keys only on the server; images and page PDFs are built server-side from private storage. Items 10, 23.
- **No student message content in logs:** item 23.
- **Ownership and RLS:** items 8, 15, 17 (owner checks plus RLS on files, chats, courses, sections; refusal before any write or charge).
- **Reserve → call → reconcile:** item 10, including the summary and search in the same turn and release/uncertain outcomes; no new uncounted call.
- **No silent model substitution or dropped history:** items 3, 4, 7, 19 (one AI chosen before any paid call, never swapped; pages and passages left out are named; history trimming keeps PR 6's notices).
- **Truthful citations and incomplete states:** items 11, 18, 19.
- **Payments disabled; config in `config/`:** item 32.
- **Course workspace rules** (`docs/COURSE_WORKSPACE.md`): section scope, protected course sources, no widening after a section is deleted, selective excerpts disclosed. Items 13, 17.

## HUMAN REVIEW REQUIRED

This PR changes which AI is paid for and how much a question can cost, so it is `needs-human` regardless of the verdict. Expected files:

- `app/api/orbit/route.ts` (paid-call routing for file turns, GET preview of the AI) — **HUMAN REVIEW REQUIRED**
- `lib/chat/turn.ts` (the shared billable engine: Orbit attachment refusal, page fit before reservation, empty question) — **HUMAN REVIEW REQUIRED**
- `lib/orbit/tool-route.ts` and `config/orbit.ts` (which paid AI reads files) — **HUMAN REVIEW REQUIRED**
- `lib/orbit/tool-budget.ts` and `lib/chat/material.ts` if changed (cost accounting, page counts in reservations) — **HUMAN REVIEW REQUIRED**
- Not expected, and HUMAN REVIEW REQUIRED if they appear: `lib/billing/*`, `config/economics.ts`, `supabase/migrations/*`, `lib/auth/*`, `proxy.ts`, `app/login`, `app/signup`, any live paid model test.

Before merge, Noah checks one real file question per kind in production (plan section 13, PR 7 rows): a pasted screenshot with no text, a scanned PDF page question, two questions about a text PDF, and (7b) course `[S#]` and course-only.

## Rounds

| Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|
| 2026-12-21 | (round 0) | Checklist written | None yet. #143 open, so `[S#]` on the plain path / `lib/orbit/direct-context.ts` is out. Split into 7a/7b recommended | None (no code yet) |
| 2026-12-21 | `2e32b4a` | CHANGES_REQUESTED | 5 defects (2 major, 3 minor) and 4 suggestions; see "Round 1" below | lint pass, typecheck pass, test 2 failed / 2,299 passed (198 files), build pass |

## Round 1 (December 21, 2026, commit `2e32b4a`)

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED stands regardless (list at the end).

Diff reviewed against `origin/main` `5364505` (`git diff origin/main...HEAD`; the local `main` ref is stale at `d2607f7`, so `main...HEAD` would show already-merged PRs). Commits: `7d66fa7`, `fc154ba`, `e16fdc0`, `4865365`, `8e8c19c` (merge of `5364505`), `1ce87da`, `2e32b4a` (tester).

### Checks I ran (worktree `Orbit-AI-7`, through the safe wrapper: LIVE_MODELS off, no provider keys, no live calls)

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: **failed**, 198 files, 2 failed / 2,299 passed. The two failures are the tester's round-1 tests: `lib/chat/material-scan-partial.test.ts` and `app/api/orbit/files-route.test.ts` "tester round 1: the GET preview in a quiz chat". The updater's 2,299 passing matches; the two new tests are the bugs below.
- `npm run build`: passed (exit 0).

### Scope (`git diff --stat origin/main...HEAD`, 21 files)

Every file is the change, a test for it, or the review, tester report, handoff or PR description: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/chat/material.ts`, `lib/orbit/tool-route.ts`, `lib/orbit/details.ts`, `config/orbit.ts`, `components/orbit-chat.tsx`, `components/file-chip.tsx`, `docs/ORBIT_MODE.md`, the handoff, three review files, and tests (`app/api/orbit/files-route.test.ts`, `lib/orbit/tool-route-files.test.ts`, `lib/chat/material-pages.test.ts`, `lib/chat/material-scan-partial.test.ts`, `components/orbit-files.test.tsx`, edits to `app/api/orbit/route.test.ts`, `app/api/orbit/adaptive-route.test.ts`, `components/orbit-chat-screen.test.ts`). No harness, screenshot, script, log, temp config or dependency. Empty: `supabase/`, `app/api/chat/`, `lib/billing/`, `config/economics.ts`, `lib/auth/`, `proxy.ts`, `lib/orbit/direct-context.ts`, `lib/orbit/direct.ts`, `lib/orbit/voting.ts`, `lib/orbit/call.ts`, `lib/orbit/attachments.ts`. No removed lines in `lib/chat/*.test.ts`.

### Updater decisions judged

- **Any scanned or picture PDF in the chat sends the turn to the page readers (Claude, then Sol)**, decided from saved file rows, not from the pages this question would pick. Accepted. It is a small, deliberate deviation from item 2 ("pages the question will read"): it costs more on some follow-ups but never sends pages to Grok, which can't read them, and the privacy line uses the same function. Keep the reason in the handoff (it is in `lib/orbit/tool-route.ts`).
- **Follow-ups with no new file re-read the chat's latest files** (cost about as much as the first question). Accepted: plan section 10 and item 4; the cost is stated in the PR description.
- **File turns take the tool path whenever the chat already has files.** Accepted (item 4). See defect 5 for the error case.
- **Quiz chats refuse images and scans (400 `orbit_quiz_files`) and keep `lib/orbit/attachments.ts`.** Accepted: item 12 left this to the session; `attachments.ts` is unchanged and reached only from quiz chats and quiz starts. The privacy line in quiz chats is wrong (defect 2).
- **Moved tests.** Justified. The 6 tests in `app/api/orbit/route.test.ts` and 1 in `adaptive-route.test.ts` only gain a `conversationId` for a quiz chat (setup), and every assertion is unchanged; files on the plain path only happen in quiz chats now, so this keeps that path tested. `components/orbit-chat-screen.test.ts` swaps a check of the removed sentence for a check that it is gone, which is item 28. Suggestion S1 fixes a wrong file name in the new comment.
- **Bug 1's AI note (pre-existing on `main`).** Decision: 7a fixes **both** the student-facing `partial` and the AI note, but only for the case where step 4 added no text at all for that file. "Only the opening passages were included" is false when zero passages were included, in Orbit and in the four chats alike, and a note that makes the AI hedge about a scan it read in full misrepresents what it saw. The four chats are affected only for files with no text chunks (scans), where their other notes (skipped pages, "can't read PDF pages") still describe what happened. Every existing `lib/chat/*.test.ts` must still pass unedited; if one breaks, stop and report instead of editing it.

### Changes requested (most serious first)

**Defects**

1. `lib/chat/material.ts:173-180` — step 4 sets `partial = true` and pushes "only the opening passages were included… Do not claim to have reviewed the entire file" for every just-attached file without hits, including a scan with no text chunks whose pages are all sent as images. Orbit then shows "Orbit read part of your files, not all of it." on every scanned-PDF answer and follow-up, and the AI is told it saw less than it did (items 19, 18; truthful partial states). — Done looks like: when step 4 takes no chunk for a file (no text chunks), it adds no note and does not set `partial`; when it takes some chunks, behaviour is unchanged. Partial reading of a scan's pages stays reported through `visualPages.skipped` / `pagesRead`. `lib/chat/material-scan-partial.test.ts` passes, and a route test in `files-route.test.ts` asserts a fully read 2-page scan saves no `files_partial` notice and no `pagesRead`. Existing `lib/chat/*.test.ts` pass unedited.
2. `app/api/orbit/route.ts:395-420` (`filesPreview`) and `components/orbit-chat.tsx:466-474` — the preview never reads the chat's `mode`, and the screen sends `conversationId` only when the chat already has files. In a quiz chat the line says "One AI reads this: Grok 4.7 (xAI)." while the file goes to the four voters and the lead (and, for an image, the send is then refused). A wrong privacy statement (items 12, 20). — Done looks like: the screen sends `conversationId` whenever a saved chat is open; `filesPreview` selects `mode` and, for a quiz chat, returns no single AI (e.g. `files: null` plus a `quiz: true` flag) and the screen shows a quiz-specific line that matches the server, e.g. "Your file goes to the AIs that answer." for text files, and for an image or scan the quiz refusal text before sending instead of naming an AI. The tester's quiz-chat GET test passes, plus a component test for the quiz line and a GET test for an image in a quiz chat.
3. `components/orbit-chat.tsx:606-608` — after Stop (or a dropped connection) before any server event in a new chat, the catch restores the chips and text with `active` still null, but the server already created the chat and linked the files, so resending fails with "An attached file is no longer available. Remove it and attach it again." while the file is on screen (items 11, 27: never stuck). — Done looks like: when a new-chat send with files ends with no `meta` event (abort or network failure), the screen refreshes the chat list and either opens the saved chat (if the refreshed list shows a new chat whose question matches) or drops the chips and says plainly that the question may have been saved and to open it from the chat list, keeping the typed text. A component test with a fetch that rejects on abort after the request is sent covers it; the existing failed-send-restores-chips tests still pass for refusals (`!res.ok`), which are unchanged.
4. `components/orbit-chat.tsx:637-641` — drag handlers are only on the composer `<form>`, so a file dropped on the messages, greeting or sidebar is not `preventDefault`ed and the browser opens the file, leaving Orbit and losing the draft (item 24: "Dragging files onto the chat shows a drop area"). — Done looks like: `dragover`/`drop` with files are handled on the whole Orbit chat area (the main column at least), showing the same drop area and attaching the files; a file drop anywhere else on the Orbit screen is at least `preventDefault`ed so the page never navigates; text and link drags into the box still behave as before. Component test that a drop on the message list attaches and calls `preventDefault`.
5. `app/api/orbit/route.ts:446-447` — when the "does this chat have files?" query fails, `toolTurn` returns null and a follow-up in a chat with files silently goes to the plain voting path, which does not see the files and says nothing (dropped context, item 4). — Done looks like: a query error returns the same `load_failed` refusal (500, `tool: true`) as the other file queries, nothing saved or charged; a route test with the files query failing asserts 500 and no reservation.

**Suggestions (not blocking)**

- S1. `app/api/orbit/route.test.ts:22` — the comment points to `tools-files-route.test.ts`; the file is `files-route.test.ts`.
- S2. `components/orbit-chat.tsx` user bubble — the Copy button still shows under a files-only message and copies empty text; hide it when `m.content` is empty.
- S3. `app/api/orbit/route.ts` `toolTurn` still checks `content.length > 24_000`; the 5,000-token check in the engine catches longer text (tester saw 413 at 15,001), but using `ORBIT.messageChars` here would make the two limits read the same.
- S4. With files attached, `orbit_tool_unavailable` reads "That tool isn't available right now." although the student picked no tool; `NO_FILE_AI_TEXT` would be clearer when `withFiles` is true.

### Checklist status (sections A, C–G; section B is 7b)

| Item | Status | Evidence |
|---|---|---|
| 1 One AI per file turn | Met | `files-route.test.ts` adaptive on/off; tester saw `orbit-tools-v1`, one AI named |
| 2 Right AI | Met (with the accepted chat-wide rule above) | `needsPageReader`/`toolOrder` in `lib/orbit/tool-route.ts`, `config/orbit.ts` `pageModels` existing IDs; `tool-route-files.test.ts` |
| 3 No silent substitution | Met | 503 `orbit_files_unavailable`/`orbit_tool_unavailable` before claim/reserve; Continue stays on the saved AI |
| 4 Follow-ups stay with the files | Not met | Works (tests, tester), but defect 5 |
| 5 Send with no text | Met | route tests; title from first file; tester |
| 6 Files actually read | Met in mocks; not verifiable here live | mocked provider receives images/documents; real reading needs live models (not allowed on #146) |
| 7 Fewer pages | Met in unit tests; not verifiable in browser | `turn.ts:435-452` drops pages before any reservation, 402 when none fit and no text; demo skips the live branch |
| 8 Ownership | Met | `ownFiles`/`chatFiles` with `user_id` before any write or lease; late recheck in `turn.ts`; tester's second-account checks, zero rows/ledger |
| 9 3 files, 15,000 chars | Met | `ORBIT.messageChars`, `maxLength`, paste check; 4 IDs → 400 |
| 10 Reserve → call → reconcile | Met | one reserve + settle with `parentRequestId`, image/page tokens in the estimate (tests); no new provider call outside `runChatTurn` (grep) |
| 11 Stop/failure states | Not met | defect 3 |
| 12 Quiz and four chats unchanged | Not met | four chats unchanged (no `app/api/chat` diff, no removed `lib/chat` test lines; tester ran ChatGPT and Grok); quiz privacy line wrong (defect 2) |
| 13 Plain Orbit unchanged | Met | `direct-context.ts`, `direct.ts`, `voting.ts`, `call.ts` not in diff; plain text turns only gain one owner-scoped files query |
| 18 Truthful `[S#]` | Met | tests for kept/stripped `[S#]`, owner-only GET; tester saw source cards and a scanned page cited by page |
| 19 Honest partial reading | Not met | defect 1 (says partial when not) |
| 20 One AI named | Not met | defect 2 |
| 21 More than one company | Met | GET test; tester saw the line after photo then scan |
| 22 Consent | Met | memory note when memory on; memory-off test |
| 23 No content in logs | Met | no added `console.*` or `trackEvent` lines in the diff; logs-test in `files-route.test.ts` |
| 24 Attach, paste, drag | Not met | defect 4 |
| 25 Fit, 44px, 16px, tokens, contrast | Met | tester measurements; classes use tokens (`border-brand`, `bg-surface-100`, `text-ink-muted`) |
| 26 Keyboard and screen readers | Met | tester; focus moves after remove; `aria-live` lines |
| 27 Clear errors | Not met | defect 3 (otherwise each mapping seen by the tester) |
| 28 Old text gone | Met | `FILE_NOT_TEXT_TEXT` removed; screen test |
| 29 Tests | Met for what exists; add the tests named in defects 1–5 | |
| 30 Scope | Met | see Scope |
| 31 No migration | Met | `supabase/` empty in diff |
| 32 Config additive | Met | `messageChars`, `pageModels` only |
| 33 Checks | Not met | `npm test` 2 failing |
| 34 Tester, no open bugs | Not met | 4 open bugs |
| 35 Second-model review | Not met yet | required before the PR is marked ready |
| 36 Docs | Met for this round | `ORBIT_MODE.md` note, handoff PR 7a section, PR description with HUMAN REVIEW REQUIRED list; update the handoff and PR description with these fixes and the bug-1 note decision |

### Safeguards

- Server-side secrets: met (no key or provider call on the client; images and pages built server-side).
- No student content in logs: met.
- Ownership and RLS: met (defect 5 is about dropped context, not access).
- Reserve → call → reconcile, $0.15 and 8 calls, `parentRequestId`, fewer pages before any reservation: met in mocked tests; live branch not verifiable here.
- No silent substitution or dropped history: not met (defect 5).
- Truthful partial states and citations: not met (defect 1).
- Privacy lines match the server's choice: not met (defect 2).
- Payments disabled; config additive in `config/`: met.

### HUMAN REVIEW REQUIRED

This PR changes which paid AI reads files and how much a question can cost, so it is `needs-human` whatever the verdict. Files:

- `app/api/orbit/route.ts` — HUMAN REVIEW REQUIRED (paid-call routing for file turns, file ownership, GET preview)
- `lib/chat/turn.ts` — HUMAN REVIEW REQUIRED (shared billable engine: late file refusal, page fit before reservation, follow-up files)
- `lib/orbit/tool-route.ts`, `config/orbit.ts` — HUMAN REVIEW REQUIRED (which paid AI reads files)
- `lib/chat/material.ts` — HUMAN REVIEW REQUIRED (page counts that feed the reservation)

A second-model review of the paid-call routing and accounting (item 35) is still needed before merge, and a PASS here would not replace Noah's or Jake's approval.

## Round 2 (December 21, 2026, commit `7558b11`)

**Verdict: PASS** (code and checks), on the condition that student-tester round 3 (running at the time of this review) reports no open bug. If it reports one, this PASS lapses and the loop goes back to the updater. HUMAN REVIEW REQUIRED stands, and the second-model review (item 35) is still needed before merge.

Reviewed: fix round 1 (`5b54750`), tester round 2 (`caf0960`), fix round 2 (`7558b11`). `origin/main` fetched: still `5364505` (not moved); diff taken against `origin/main...HEAD`.

### Checks I ran (worktree `Orbit-AI-7`, through `safe-env.sh`: LIVE_MODELS off, no provider keys, no live calls, no dev server)

- `npm run lint`: passed (no problems reported)
- `npm run typecheck`: passed
- `npm test`: 199 files, 2,319 tests passed, 0 failing (round 1: 2 failing)
- `npm run build`: passed

### Scope

`git diff --stat origin/main...HEAD`: 22 files. App code: `app/api/orbit/route.ts`, `components/file-chip.tsx`, `components/orbit-chat.tsx`, `config/orbit.ts`, `lib/chat/material.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/tool-route.ts`. The rest are tests and docs (`docs/ORBIT_MODE.md`, handoff, review, tester report, PR description). No harnesses, screenshots, logs, temp configs or new dependencies. No `supabase/` change. No removed test cases in `lib/chat/` or `app/api/chat`. No GitHub closing keyword in commits, handoff or PR description.

### Round 1 change list

| # | Status | Evidence |
|---|---|---|
| 1 Scan marked partial | Met | `lib/chat/material.ts:177-178` skips files with no text chunks (no note, no `partial`); files with chunks unchanged. `material-scan-partial.test.ts` passes; `files-route.test.ts` asserts a fully read 2-page scan saves no `files_partial` and no `pagesRead`. Tester round 2 confirmed. |
| 2 Quiz privacy line | Met | `filesPreview` selects `mode`; a quiz chat returns `files: null, quiz: true, quizRefused` (owner-checked through `ownFiles`); the screen always sends `conversationId` for a saved chat (`filesPreviewQuery`) and shows `QUIZ_FILE_TEXT` or the `orbit_quiz_files` text. GET tests for text, image and scan; component test. |
| 3 Stop before meta in a new chat | Met | `lostFileSendAction`: open the new chat when the refreshed list shows exactly one new chat with the server's title, drop the chips when the GET preview says 404 (files no longer free), otherwise restore. Refusals (`!res.ok`) unchanged. Tests for each branch. |
| 4 Drops outside the composer | Met | handlers on `<main>` (`fileDropHandlers`); window-level `blockFileDrop` while Orbit is visible; text and link drags untouched. Tests. |
| 5 Files check failing | Met | `route.ts:456`: query error → 500 `load_failed`, `tool: true`, before any save or reserve; route test asserts no reservation. |
| S1–S4 | Met | comment points to `files-route.test.ts`; Copy hidden on files-only bubbles; tool path uses `ORBIT.messageChars`; `orbit_tool_unavailable` with files → `NO_FILE_AI_TEXT`. |

### Tester round 2 bugs

- **R2-1 (major), one Stop resubmitted the files: fixed in code.** Cause addressed: Stop and Send are separate keyed buttons (`ComposerAction`), so React never reuses the pressed Stop node as a submit button. Stop is `type="button"`, Send `type="submit"` with `data-orbit-send`. The form ignores a submit from another button or during the Stop task (`acceptSubmit`). After meta, Stop or a lost connection no longer restores chips (`chipsToRestore`), since the files are saved on the stopped message and follow-ups re-read the chat's files anyway. Any one of the three would stop the resend; together they are a sound fix. Browser retest is tester round 3's job.
- **R2-2 (minor), box 15,000 vs server 14,988: fixed.** `orbitMessageTooLong = content.length > ORBIT.messageChars` on both Orbit paths (`route.ts:90` plain, `route.ts:471` tool), checked before any write, reserve or provider call. The plain-path change (14,988 → 15,000 characters, about 4 tokens more) is economically negligible; the plain path's later `ORBIT.inputTokens` checks and the reservation are unchanged. Route tests: 15,000 answered and 15,001 → 413 with no call (plain), 15,000 answered (tool).
- **The tester's limit test was rewritten: justified.** The original test pinned `estimateTokens(15,000 chars) ≤ 5,000`, which was the server's rule at the time. The server no longer uses that rule, so the test would assert something the server doesn't do. The rewrite asserts the real check at the boundary (15,000 accepted, 15,001 refused) and keeps the limit at about 5,000 tokens. The tester's intent (a full box is never refused) is now covered end to end by the two route tests. Nothing was weakened.

### Updater decisions judged

- **Extra files check (GET preview) after Stop, before open/drop/restore: accepted.** It is owner-scoped and read-only, costs nothing, and keeps the offline case (the request never reached the server) restoring chips as before. It also catches the case where the chat isn't in the list yet but the files are already linked.
- **The remaining race: accepted as a documented limit.** If the server links the files only after both checks, the chips come back and a resend is refused with the existing "no longer available" text. Nothing is saved or charged on that refusal, and the message tells the student what to do. Closing it fully would need a client-supplied request ID and server deduplication, which is out of scope for 7a. It is in the handoff's known limits.
- **Helper-based screen tests instead of a DOM environment: accepted.** Vitest runs in node and adding jsdom or Testing Library would be a new dependency (AGENTS.md "Features" step 7). The helpers hold the decisions and the browser behaviour is covered by the tester. This is the same pattern earlier #146 PRs used.
- **Drop highlight on the composer only: accepted.** A drop anywhere on the main column attaches the files and the highlight shows where they land. Item 24 is met. Not a defect.
- **Stream `error` event after meta still restores chips (pre-existing, `components/orbit-chat.tsx:646-647`): 7a does not have to handle it.** R2-1 was harmful because it sent a paid question without the student asking. Here no submit happens on its own: the student must press Send. The server accepts files already linked to the same chat (`ownFiles` with `conversationId`), so a resend is a deliberate, normally reserved and priced retry, not a refusal and not a silent call. The only cost is redundant chips, since follow-ups re-read the chat's files anyway. See suggestion S5.

### Paid-call safety on the tool path (re-checked)

- Reserve → call → reconcile: unchanged since round 1. Round 2 code changes on the server are the length check and the files-query refusal, both before any claim, save or reservation. No new provider call outside `runChatTurn` (grep).
- Nothing saved or reserved on refusals: 413 (length), 500 `load_failed` (files check), 400/404 (ownership) all return before `runChatTurn` claims the chat or reserves. Tests assert no reservation or messages for these.
- Ownership: `ownFiles`, `chatFiles` and the quiz-chat preview all filter by `user_id`. The new quiz branch of `filesPreview` checks the chat's owner first and then the files' owner.

### Checklist changes since round 1

Items 4, 11, 12, 19, 20, 24, 27 and 33 are now **met** (evidence above). Item 29 is met: tests for each defect and for R2-1 and R2-2. Item 34 (tester, no open bugs) is **pending tester round 3**: tester round 2's two bugs are fixed in code but not yet retested in a browser. Item 35 (second-model review) is **not met yet** and is required before merge. Item 36: the handoff and PR description record the round 1 and round 2 decisions. All other items are unchanged from round 1 (met).

### Suggestions (not blocking)

- S5. `components/orbit-chat.tsx:646-647` — the tool-path `error` event after meta could use `chipsToRestore({accepted:true,…})` (no chips) like Stop does, so the chips and the saved message don't both show the same files. Fine to leave for a later PR. It is pre-existing behaviour and not a duplicate send.
- S6. `lostFileSendAction` matches the new chat by title. Two new chats with the same first file name and no text, both created during the Stop window, fall to "drop", which is the safe choice. No change needed. Noted only so a later change keeps "drop" for ambiguous cases.

### HUMAN REVIEW REQUIRED

Unchanged from round 1. This PR is `needs-human` whatever the verdict:

- `app/api/orbit/route.ts` — HUMAN REVIEW REQUIRED (paid-call routing for file turns, file ownership, GET preview, message length on both Orbit paths)
- `lib/chat/turn.ts` — HUMAN REVIEW REQUIRED (shared billable engine)
- `lib/orbit/tool-route.ts`, `config/orbit.ts` — HUMAN REVIEW REQUIRED (which paid AI reads files; `orbitMessageTooLong`)
- `lib/chat/material.ts` — HUMAN REVIEW REQUIRED (page counts that feed the reservation; scan partial rule)

Second-model review of the paid-call routing and accounting is still required before merge. This PASS does not replace Noah's or Jake's approval.

## Round 3 (December 21, 2026, commit `3a3e142`)

**Verdict: PASS** (code, merge and checks), on the condition that the two passes running at the time of this review (the second-model re-check of fix round 3 and the student-tester pass on the merged composer) report no open defect or bug. If either does, this PASS lapses and the loop goes back to the updater. HUMAN REVIEW REQUIRED stands.

Reviewed since round 2 (`6eb6fe6`): tester round 3 (`687bc7d`, no bugs, S5 confirmed), merge of `origin/main` `b545079` (`1f86cda`: PR 9a Create image #165 and #145 PR 5d #164), fix round 3 (`3a3e142`). Diff taken against `origin/main...HEAD` (`b545079`).

### Checks I ran (worktree `Orbit-AI-7`, through `safe-env.sh`: LIVE_MODELS off, no provider keys, no live or paid calls, no dev server)

- `npm run lint`: passed (exit 0)
- `npm run typecheck`: passed (exit 0)
- `npm test`: 205 files, 2,393 tests passed, 0 failing
- `npm run build`: passed (exit 0)

### Scope

`git diff --stat origin/main...HEAD`: 23 files. App code is the same 8 files as round 2 (`app/api/orbit/route.ts`, `components/file-chip.tsx`, `components/orbit-chat.tsx`, `config/orbit.ts`, `lib/chat/material.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/tool-route.ts`). New since round 2: one line in `components/orbit-image.test.tsx` (judged below). The rest are tests and the review, tester, handoff, PR description and `docs/ORBIT_MODE.md` files. No harnesses, screenshots, logs, temp configs or dependencies (`package.json` and lockfile not in the diff). No `supabase/`, `lib/auth`, `lib/billing`, `proxy.ts`, login/sign-up or `config/economics.ts` change. No existing `lib/chat/*.test.ts` or `app/api/chat` test changed (only the three new `lib/chat` test files). No GitHub closing keyword in any commit message, the handoff, the PR description, the tester report or this file (grep).

### Merge resolution (`1f86cda`)

- `app/api/orbit/route.ts`: the only conflict was the import block; both kept (7a's `needsPageReader`/`FileFacts`, 9a's `signedImageUrls`/`withImageMarker`). The GET keeps 7a's attachment rows and 9a's signed image URLs (`route.ts:52-62`); the plain path keeps 9a's `kind` filter and image marker (`route.ts:151-168`). `lib/chat/turn.ts` merged cleanly and keeps 9a's marker for image replies on the tool path (`turn.ts:236-238`), which 7a's file chats now use. Kept: both.
- `components/orbit-chat.tsx`: 7a's files-only send, paste, drop, 15,000-character box, `ComposerAction` and `stop()` are kept; 9a's image mode, placeholder, image-mode reset on edit and the disabled button while an image is created are kept (`orbit-chat.tsx:811-813`). `ComposerAction` takes 9a's label. An empty description in image mode never calls `createImage` and Send is disabled anyway (`canSend`). Create image can't be turned on with files attached or uploading (`canImage`), and the new `attach()` guard refuses a paste or drop in image mode with "Turn off Create image to add files." (`orbit-chat.tsx:615`), so a file can never reach `/api/images` or sit unseen next to an image request. Kept: both, and the guard closes a gap the merge would otherwise open (the Add files button was already disabled there, but paste and drop are 7a's). Accepted.
- `docs/ORBIT_MODE.md`: both sections kept, in date order.
- `components/orbit-image.test.tsx:128`: **justified.** PR 9a's test pinned `addFilesHint`'s non-image-mode text, which 9a copied from the old "text documents" hint. PR 7a's whole point is that Orbit now takes images and scans, so the old text would be false. Only that one expected string changed; the image-mode hint and the "the most for one message" assertions are unchanged, so nothing 9a tests was weakened.

### Fix round 3 (`3a3e142`) against the second-model finding

- **Silent image drop: fixed.** `loadImages` (`lib/chat/material.ts:376-398`) now returns `{ images, leftOut }`: every image row on the kept turns that wasn't sent (beyond the newest `MAX_IMAGES`, or not downloadable), oldest first, deduplicated against images also sent from a newer message. `turn.ts:521-523` adds `imagesLeftOutNote` to the AI's notes when any were left out, and `turn.ts:610-611` saves `files_partial` on an Orbit reply in that case, also when a pages-read note shows. `MAX_IMAGES` is unchanged. The only caller is `turn.ts` (grep).
- **Reservation:** the note is pushed before `system` is built (`turn.ts:538`), and the reserved input estimate uses `estimateTokens(system)` and counts only sent images (`turn.ts:540`), so the note is reserved for and no unsent image is charged. Reserve → call → reconcile unchanged.
- **Four chats:** they now get the same AI note (same silent drop existed there); no student-visible change in them. This extends round 1's accepted decision on shared truthfulness notes and is documented in the handoff and PR description. Accepted.
- **Test:** `files-route.test.ts` "6 images across 2 messages": first turn of 3 → no note, no `files_partial`; second turn of 3 more → 4 images sent, the note names exactly `synthetic-1.png` and `synthetic-2.png`, `files_partial` saved. Passes.
- **S5: fixed.** Both stream `error` branches call `restoreAfter()` → `chipsToRestore({accepted,…})` (`orbit-chat.tsx:653, 677-678`), so after meta the chips don't come back and a resend can't attach the same file twice; before meta (`accepted` false) they are restored as before. Test passes; the browser check is the concurrent tester pass.
- **Nit:** `TOO_LONG_TEXT` reads `ORBIT.messageChars`. Keeping the plain path's earlier `> 24_000` 400 check is reasonable (unchanged behaviour).

### Docs

- PR description and handoff describe the merge, fix round 3, the four-chat note, the new test counts (205 files, 2,393, which I reproduced), and keep the HUMAN REVIEW REQUIRED list and "Part of #146". Accurate, with the doc nits below.

### Suggestions (not blocking; apply when the updater finalizes the PR description)

- S7. `lib/chat/material.ts` `imagesLeftOutNote` — when an image is left out only because its download failed (fewer than `MAX_IMAGES` sent), the note still opens "Only the newest 4 images in this chat were sent", which gives the AI a wrong reason to repeat. The rest of the note is true. A neutral opening ("Some of this chat's images weren't sent with this question.") would fix it. Rare (storage failure), so not blocking.
- S8. `docs/reviews/feature-146-orbit-only-7a-pr.md:12` — "`lib/chat/turn.ts` (Orbit policy only; the four chats are unchanged)" now contradicts the next bullet: the four chats get the left-out-images note. Say "Orbit policy only, except the left-out-images note, which the four chats get too".
- S9. `docs/reviews/feature-146-orbit-only-7a-pr.md` "Reviewer verdict" still says round 3 pending; update it to this round, and record the outcome of the concurrent second-model re-check and tester pass. The handoff's fix round 2 bullet ("Orbit has no separate image mode") was true before the merge; a short "(before PR 9a)" avoids confusion.
- S10. In image mode a file drag still shows "Drop files to add them" before the drop is refused. Fine to leave.

### Checklist changes since round 2

Item 33 (checks) met again after the merge (above). Item 34 (tester, no open bugs): met at `7558b11` (tester round 3); the merged composer and fix round 3 are pending the concurrent tester pass. Item 35 (second-model review): done, one defect found and fixed in code; its re-check is pending. Items 3 and 19 (no silent drop, honest partial reading) re-checked with the image fix: met. All other items unchanged (met).

### Safeguards

- Server-side secrets: met. No student content in logs: met (no added `console.*` or `trackEvent` in `3a3e142`; file names go only into the AI prompt, as file names already do in material blocks). Ownership and RLS: unchanged, met. Reserve → call → reconcile: met (above). No silent substitution or dropped history: met, now including images beyond the newest 4. Payments disabled; config in `config/`: met.

### HUMAN REVIEW REQUIRED

Unchanged. This PR is `needs-human` whatever the verdict; a PASS here doesn't replace Noah's or Jake's approval:

- `app/api/orbit/route.ts` — HUMAN REVIEW REQUIRED (paid-call routing for file turns, file ownership, GET preview, merged with PR 9a)
- `lib/chat/turn.ts` — HUMAN REVIEW REQUIRED (shared billable engine; now also the left-out-images note for all chats)
- `lib/orbit/tool-route.ts`, `config/orbit.ts` — HUMAN REVIEW REQUIRED (which paid AI reads files)
- `lib/chat/material.ts` — HUMAN REVIEW REQUIRED (page counts that feed the reservation; `loadImages` return shape)

## Round 4 (December 21, 2026, commit `6c31fdb`)

**Verdict: PASS.** HUMAN REVIEW REQUIRED stands (list unchanged from round 3).

### What changed

`git show 6c31fdb` (nit round after round 3 PASS `93016d0`, second-model re-check PASS, tester round 4 `fa6d74c` with no bugs) touches only `lib/chat/material.ts`, `lib/chat/turn.ts`, `components/orbit-chat.tsx`, two test files (additions only), the PR description and the handoff. Scope: met; no harness, screenshot, log, config or dependency. `origin/main` fetched: still `b545079`, no merge needed.

- **S7: met.** `loadImages` returns `sent: count` (0 on the empty path). `imagesLeftOutNote(leftOut, sent)` opens "Only the newest 4 images..." when `sent >= MAX_IMAGES`, else "Some images in this chat were not sent with this question."; `lib/chat/turn.ts:521-523` passes the count; it is the only caller. Tested in `lib/chat/material.test.ts` (5 downloadable images → "newest 4", names `photo-0.png`; 1 of 2 missing in storage → neutral opening, no "newest").
- **Name cap: met.** Each name is cut to 100 characters (`n.slice(0, 100)`), the 15-name limit kept; tested (300-character name → 100, no 101; no note when nothing is left out).
- **S10: met.** `dropOverlayText({imageMode})` returns `IMAGE_TEXT.noFiles` ("Turn off Create image to add files", the same constant as the paste/drop refusal and the Add files hint) in Create image mode, else `DROP_TEXT`; used in the overlay. Tested in `components/orbit-files.test.tsx`.
- No existing test edited (both test diffs are additions only: one import line extended, new cases appended).
- **S8/S9 docs: met.** The PR description no longer says the four chats are unchanged in `lib/chat/turn.ts`; reviewer verdict, second-model re-check and tester round 4 are current; the handoff's fix round 2 line notes Create image mode (PR 9a) and the status/next action are current. The test counts (205 files, 2,397) match what I ran. No closing keywords anywhere in the commit; "Part of #146" present.

### Suggestions (not blocking)

- `lib/chat/material.ts` `imagesLeftOutNote`: if one of the newest images fails to download and an older one fills the 4th slot, `sent` is 4 and the note says "Only the newest 4 images"; the named images are still the right ones, so the AI is never told it saw an image it didn't. Rare; fine to leave.
- `docs/reviews/feature-146-orbit-only-7a-pr.md` "Screen" bullet: a period is missing after "instead of "Drop files to add them"" before "A connection error...". Fix when the PR is opened, if convenient.

### Checks run (worktree `/home/user/Orbit-AI-7`, through `safe-env.sh`, live models off, no paid call)

- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 205 files, 2,397 tests passed, 0 failing
- `npm run build`: passed

### Checklist and safeguards

Unchanged from round 3 (all met); item 34 (tester, no open bugs) now met at `3a3e142` by tester round 4; item 35 (second-model review) met with its re-check PASS. The nit round adds no logging (file names go only into the AI prompt, now capped), no new paid call and no change to reservation or routing. The drag text and the note wording are unit-test evidence only (not retested in a browser), as the handoff says.

### HUMAN REVIEW REQUIRED

Unchanged: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-route.ts`, `config/orbit.ts`, `lib/chat/material.ts` — HUMAN REVIEW REQUIRED (paid-call routing and accounting). The PR ends with `needs-human`, not auto-merge; this PASS doesn't replace Noah's or Jake's approval.
