Part of #146

## What students can now do

In an Orbit chat that belongs to a course, a section or a course folder, students can turn on **Tools → Only my course material**. From then on, every question in that chat is answered by one AI using only their course files, with numbered source cards they can open, or with a plain "I couldn't find this in your course files" when the files don't cover it. A chip "My course material only" by the message box shows it is on (its × turns it off), and the course line names the AI before sending ("One AI reads your course material: Grok 4.7 (xAI)."). The setting is saved with the chat, so it is still on after a reload or on another device. It can't be on together with Search the web: turning one on turns the other off and says so.

## What changed

**Routing and paid calls (server)**
- `app/api/orbit/route.ts`: a question with course-only on (in the request, or saved on the chat) goes to the existing tool path (`toolTurn` → `runChatTurn`, Orbit policy) with `courseOnly`, with adaptive Orbit on or off. No planner, votes or specialist. Follow-ups and Continue stay strict; Continue stays on the same AI.
- Refused before anything is saved, reserved or called: `courseOnly` not a boolean (400); no course (400 `course_only_no_course`); a quiz chat or quiz start (400 `course_only_quiz`); with Search the web (400 `course_only_web`, instead of the engine silently dropping the search); another student's chat (404) or course (404 `course_unavailable`); a removed section (409 `section_unavailable`, never the whole course).
- Which AI: chosen before any paid call with the existing `chooseToolModel`, from the chat's files plus the course files the engine reads for that chat (section or folder: its files plus the parent syllabus; course with course details: its syllabus; other courses: their files; every query checks the student). A scanned or picture course PDF goes to Claude Sonnet 5.5, then GPT-6.1 Sol; otherwise Grok 4.7 first. None available → 503, nothing saved or charged.
- Turning it off takes effect on that send: on a tool turn the engine saves it; on a plain turn the route saves it off just before the question is saved.
- `GET /api/orbit?conversationId=` returns `courseOnly` and `quiz` (owner only). `GET /api/orbit?tools=files&courseOnly=1` (with `projectId` for a new chat) names the AI with the course files counted.

**Shared prompt (also used by the four chats)**
- `lib/chat/context.ts` and one line in `lib/chat/turn.ts`: with course-only on and no matching text passage, an AI that was shown images is now told to answer only from those images, instead of being told "nothing in their files matched" while it can see them. The four chats get the same correction; every existing `lib/chat` test passes unedited.

**Screen**
- `components/orbit-tools.tsx`: the "Only my course material" checkbox item (44px, hint "Answers only from your course files, with sources"), only where offered (a course, section or folder, or already on; never in quiz chats).
- `components/orbit-chat.tsx`: the chip with a 44px ×, focus back to the message box; the exclusivity line; no "Search the web for this?" while on; the course line naming the one AI; state from GET and the stream's `meta`; plain messages for the three new refusal codes.

**Docs**: `docs/ORBIT_MODE.md` dated note; PR 7b section in `docs/handoffs/2026-12-19-orbit-only.md`.

No migration (`conversations.course_only` already exists). No change to prices, allowances, limits, model IDs, billing, auth or `lib/orbit/direct-context.ts` (`[S#]` on the plain Orbit path still waits for #143).

## Cost

Estimates, no live calls: about $0.013–0.037 per course-only question on Grok 4.7 (1.3–3.5× a plain Orbit question; "summarize the syllabus" is the top of that range), about $0.052 for a course with a scanned PDF read on Claude Sonnet 5.5 (8 pages), and never more than the existing $0.15 per-question limit (fewer pages are read). No new paid call: one answer call through the existing reserve → call → reconcile, with the reply ID as `parentRequestId`, and no web search. Only students who turn it on pay this.

## How it was tested

- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 207 files, 2,434 tests passed, 0 failing
- `npm run build`: passed
- New tests (all mocked, no live model call): `app/api/orbit/course-only-route.test.ts` (24: routing with adaptive on and off, saved setting and follow-ups, turning it off on plain and file turns, every refusal with zero reservations, inserts, lease claims and provider calls, a second student's course and files, section scope, `[S#]` kept and invented ones stripped and saved, GET `courseOnly` for the owner and 404 for another student, the AI choice and preview for text-only, scanned syllabus, Claude unavailable and none, the strict "couldn't find" and "no course files yet" prompts, the image case, a still-processing file, one reserve and one settle with `parentRequestId` and no search, out of allowance, provider error and timeout, cut-off answer and Continue); `components/orbit-course-only.test.tsx` (13: the Tools item, where it is offered, the chip, exclusivity, the request body, the preview query, the privacy line, the error texts).
- Phone (375×812) and desktop (1280×800) checks: waiting for the student-tester.

## Reviewer verdict

Waiting for the reviewer (`docs/reviews/feature-146-orbit-only-7b.md`) and the second-model review of the paid-call routing.

## HUMAN REVIEW REQUIRED

- `app/api/orbit/route.ts`: which paid AI answers course-only questions, course ownership, GET and preview.
- `lib/chat/turn.ts`: the shared billable engine (one line: the image flag for the prompt).
- `lib/chat/context.ts`: shared prompt, also used by the four chats.

## Not verified yet

Browser checks on phone and desktop, a deadline question with course-only on (D6), the live $0.15 fewer-pages branch for course pages (unit evidence only), real answer quality and costs, staging and production. Next step: student-tester and reviewer rounds; before merge Noah checks in production that a course question with course-only on answers with `[S#]` sources and that an unrelated question says the material doesn't cover it.

## Rollback

Revert the PR. No data needs undoing. Chats saved with course-only on then get normal Orbit answers again and the screen no longer shows the setting; saved replies and their sources stay readable.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
