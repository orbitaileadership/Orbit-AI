Part of #146

## What students can now do

In an Orbit chat that belongs to a course, a section or a course folder, students can turn on **Tools → Only my course material**. From then on, every question in that chat is answered by one AI using only their course files, with numbered source cards they can open, or with a plain "I couldn't find this in your course files" when the files don't cover it. A chip "My course material only" by the message box shows it is on (its × turns it off), and the course line names the AI before sending ("One AI reads your course material: Grok 4.7 (xAI)."). The setting is saved with the chat, so it is still on after a reload or on another device. It can't be on together with Search the web: turning one on turns the other off and says so.

## What changed

**Routing and paid calls (server)**
- `app/api/orbit/route.ts`: a question with course-only on (in the request, or saved on the chat) goes to the existing tool path (`toolTurn` → `runChatTurn`, Orbit policy) with `courseOnly`, with adaptive Orbit on or off. No planner, votes or specialist. Follow-ups and Continue stay strict; Continue stays on the same AI.
- Refused before anything is saved, reserved or called: `courseOnly` not a boolean (400); no course (400 `course_only_no_course`); a quiz chat or quiz start (400 `course_only_quiz`); with Search the web (400 `course_only_web`, instead of the engine silently dropping the search); another student's chat (404) or course (404 `course_unavailable`); a removed section (409 `section_unavailable`, never the whole course).
- Which AI: chosen before any paid call with the existing `chooseToolModel`, from the chat's files plus the course files the engine reads for that chat (section or folder: its files plus the parent syllabus; course with course details: its syllabus; other courses: their files; every query checks the student). A picture course PDF goes to Claude Sonnet 5.5, then GPT-6.1 Sol; otherwise Grok 4.7 first. A scanned course file (no searchable text) counts only when the question names it, or when a follow-up like "and page 1?" (or a short chain of them, up to 3 questions back: "and page 1?" then "and page 2 again?") comes after a question that named it (the same rule the engine uses to pick the pages it sends, now shared from `lib/chat/material.ts`), because only then are its pages sent; otherwise the AI is told the file wasn't read and the student sees "A scanned course file wasn't read for this question. Ask about it by name to read it." None available → 503, nothing saved or charged.
- Partial reading: a course-only reply now says "Orbit read part of your files, not all of it." (or which pages were read) when passages were cut to fit, a large PDF was read as text only or the page limit skipped pages, like a question with attached files, also after a reload (`lib/chat/turn.ts`, Orbit only). If the AI that answers can't read pages at all, the reply never says "Ask about fewer pages" (no page could be read); an unread scan gets only "A scanned course file wasn't read…".
- Turning it off takes effect on that send: on a tool turn the engine saves it; on a plain turn the route saves it off just before the question is saved. The screen says `courseOnly` on every non-quiz send, so a chat that left its course can turn it off and be used again.
- `GET /api/orbit?conversationId=` returns `courseOnly` (always off in a quiz chat) and `quiz` (owner only). `GET /api/orbit?tools=files&courseOnly=1` (with `projectId` for a new chat) names the AI with the course files counted and, for a course with scanned files, the AI that reads one asked about by name.

**Shared prompt (also used by the four chats)**
- `lib/chat/context.ts` and one line in `lib/chat/turn.ts`: with course-only on and no matching text passage, an AI that was shown images is now told to answer only from those images, instead of being told "nothing in their files matched" while it can see them. The four chats get the same correction; every existing `lib/chat` test passes unedited.

**Screen**
- `components/orbit-tools.tsx`: the "Only my course material" checkbox item (44px, hint "Answers only from your course files, with sources"), only where offered (a course, section or folder, or already on; never in quiz chats).
- `components/orbit-chat.tsx`: the chip with a 44px ×, focus back to the message box; the exclusivity line; no "Search the web for this?" while on; the course line naming the one AI (never the previous chat's AI: the preview only counts for the view it was asked for); state from GET and the stream's `meta`; plain messages for the three new refusal codes and the new notice.
- `lib/orbit/details.ts`: the new notice `course_scan_unread` (older saved replies still read).

**Docs**: `docs/ORBIT_MODE.md` dated note; PR 7b section in `docs/handoffs/2026-12-19-orbit-only.md`.

No migration (`conversations.course_only` already exists). No change to prices, allowances, limits, model IDs, billing, auth or `lib/orbit/direct-context.ts` (`[S#]` on the plain Orbit path still waits for #143).

## Cost

Estimates, no live calls: about $0.013–0.037 per course-only question on Grok 4.7 (1.3–3.5× a plain Orbit question; "summarize the syllabus" is the top of that range), about $0.052 when a question names a scanned course PDF and Claude Sonnet 5.5 reads it (8 pages), and never more than the existing $0.15 per-question limit (fewer pages are read). No new paid call: one answer call through the existing reserve → call → reconcile, with the reply ID as `parentRequestId`, and no web search. Only students who turn it on pay this. One known cost: a course whose text PDF has a picture or diagram page sends every course-only question to Claude Sonnet 5.5 (7a's rule for picture pages), even when that page isn't matched.

## How it was tested

- `npm run lint`: passed (final run on the PR head)
- `npm run typecheck`: passed
- `npm test`: 209 files, 2,458 tests passed, 0 failing (final run on the PR head, December 21, 2026; no existing `lib/chat`, `app/api/chat` or other test from `main` edited)
- `npm run build`: passed
- New tests (all mocked, no live model call): `app/api/orbit/course-only-route.test.ts` (39: tester round 3's chain-of-follow-ups case, unedited, and two for its fix: the third question in the chain reads page 2 as `[S1]` on Claude; the earlier questions failing to load → 500 with nothing saved, claimed or reserved; tester round 2's follow-up case, unedited, and three for its fix: "and page 2?" after naming the scan → Claude reads page 2 as `[S1]` with no notice; the same follow-up with no page reader → 503 with nothing saved or charged; a follow-up to a question that named no scan stays with Grok, told the scan wasn't read; plus 32 earlier, including the tester's scanned-syllabus case and review round 1: an unnamed scan → Grok with the note and notice, after reload too; a named scan and page → Claude with `[S1]` and its page; Sol fallback; 503 with nothing charged; a chat that left its course turned off → plain turn saved off; partial-reading notice with no attachments, after reload too; a quiz chat reads as off; plus round 0's 24: routing with adaptive on and off, saved setting and follow-ups, turning it off on plain and file turns, every refusal with zero reservations, inserts, lease claims and provider calls, a second student's course and files, section scope, `[S#]` kept and invented ones stripped and saved, GET `courseOnly` for the owner and 404 for another student, the AI choice and preview for text-only, scanned syllabus, Claude unavailable and none, the strict "couldn't find" and "no course files yet" prompts, the image case, a still-processing file, one reserve and one settle with `parentRequestId` and no search, out of allowance, provider error and timeout, cut-off answer and Continue); `components/orbit-course-only.test.tsx` (15: the Tools item, where it is listed, which sends say `courseOnly`, the chip, exclusivity, the request body, the preview query, the privacy line with scanned files, the preview only for its own view, the error texts); `components/orbit-course-only-tester.test.tsx` (the tester's case, unedited); `lib/chat/material-follow-up.test.ts` (6: the shared follow-up rule; a chain of two follow-ups; the 3-question bound; a question that isn't a follow-up ends the chain).
- Phone (375×812) and desktop (1280×800), tester round 1: offered where it should be, chip and keyboard, exclusivity, saved after reload, sources, another account refused, refusals, failures, layout and contrast passed. Four bugs found, fixed in review round 1: a chat that left its course couldn't send again; a scanned course syllabus picked Claude but wasn't read and nobody was told; the previous chat's AI showed on the course line for a few seconds; a quiz chat saved with course-only showed the chip. Tester round 2: the round 1 fixes held; one minor bug found and fixed: after "What does page 2 of scanned-notes.pdf say?" (Claude), the follow-up "and page 1?" went to Grok, which can't read pages, and the reply showed two contradicting notes. The follow-up now goes to the page reader, and a reply never says "Ask about fewer pages" for pages the AI couldn't read. Tester round 3: bug 5 fixed in the browser, regression pass clean; one minor bug found and fixed: a second follow-up in a row ("and page 2 again?" after "and page 1?") went to Grok with the "wasn't read" notice, because the rule looked only one question back. Follow-ups now walk back through consecutive follow-ups (up to 3 questions) to the one that named the file, in the shared helper, so the AI choice and the pages sent agree; the four chats get the same bounded rule. Tester round 4 (at `197ec6e`): no bugs. Bug 6 fixed in the browser (a named question and three follow-ups all read the right page on Claude, on phone and desktop); a chain longer than 3 follow-ups and a chain broken by an unrelated question get the "wasn't read" notice as intended; regression pass clean (text course `[S#]`, plain Orbit question, another account refused with 404, signed out 401, no sideways scroll); the four chats' follow-ups on an attached PDF still work.

## Reviewer verdict

**PASS** (round 3, `docs/reviews/feature-146-orbit-only-7b.md`), with HUMAN REVIEW REQUIRED. Round 1: CHANGES_REQUESTED (five items, all fixed). Round 2: conditional PASS; its two suggestions were done in fix round 3. Round 3: PASS, conditional on the tester's round 4 (no bugs found) and a second-model re-check of fix round 3 (PASS, no defects). Second-model review of the paid-call routing: PASS, no defects, at both rounds. Its nits are known limits: the route reads the newest 20 question rows while the engine reads all of them (if more than 17 of those were failed or empty, the route sees fewer and sends the question to Grok with the "wasn't read" notice: the safe direction); Continue after a question that named a scan doesn't send the scan again (the student is told it wasn't read); a follow-up chain stops after 3 earlier questions.

## HUMAN REVIEW REQUIRED

- `app/api/orbit/route.ts`: which paid AI answers course-only questions, course ownership, GET and preview.
- `lib/chat/turn.ts`: the shared billable engine (the image flag for the prompt; Orbit only: the unread-scan note and notice, partial-reading notices on course-only turns, and no pages-read note when the AI can't read pages).
- `lib/chat/material.ts`: the shared follow-up rule moved into exported helpers and now walks back through up to 3 consecutive follow-ups (also in the four chats; every existing `lib/chat` and `app/api/chat` test passes unedited).
- `lib/chat/context.ts`: shared prompt, also used by the four chats.

## Not verified yet

Real answers and cost with live models (not allowed on #146): what a real AI says to a deadline question (D6), an unrelated question that matches a passage by keyword, the live $0.15 fewer-pages branch for course pages. The "no page reader" 503 on a follow-up in the browser (demo mode always has Claude; route-tested only). Staging and production. Next step: this PR has `needs-human` and waits for Noah or Jake to approve it in Slack. Before approving, Noah checks in production one real course-only question of each kind: a course question answered with `[S#]` sources, an unrelated question that says the material doesn't cover it, and a question that names a scanned course file.

Follow-ups outside this PR: the phone "Open menu" button is about 26px; a section chat opened from the sidebar names the parent course on the course line.

## Rollback

Revert the PR. No data needs undoing. Chats saved with course-only on then get normal Orbit answers again and the screen no longer shows the setting; saved replies and their sources stay readable.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
