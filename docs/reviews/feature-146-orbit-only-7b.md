# Review: feature/146-orbit-only-7b (#146 PR 7b)

## Goal

In an Orbit chat with a course (or a section or course folder), a student can turn on "Only my course material" and get an answer that uses only their course files, with numbered `[S#]` citations they can open, or a plain "I couldn't find this in your course files" when the files don't cover it, instead of a general-knowledge answer they can't tell apart from their notes. **Priority: P1** (essential student experience: reliable course materials and citations). It touches P0 areas: which paid AI answers, ownership of the course and its files, truthful citations and no silent drops.

**This PR is risky.** It sends course-only questions down the paid tool path (one AI through `runChatTurn`) instead of the plain adaptive/voting path. It ends with the `needs-human` label and Slack approval, never auto-merge.

Part of #146. Baseline: `origin/main` at `25fa649` (PR 7a #166 and PR 9a #165 merged). Starts from section B of `docs/reviews/feature-146-orbit-only-7a.md` (items 14–17, moved here as the split note there says), updated below for what is now on `main`. Design source: `docs/ORBIT_TOOLS_PLAN.md` sections 4 (rows 3–4), 5 ("Only my course material": our server, strict rules at `lib/chat/context.ts:134-144`, chosen, turns search off), 7, 10, 11 ("Course-only" test row), 12 row 7 and 13 (the two course rows). The PR 7 plan comment on #146 (December 21): course-only waits for nothing; `[S#]` on the plain path waits for #143.

### #143 status (checked December 21, 2026)

`gh api repos/orbitaileadership/Orbit-AI/issues/143 --jq .state` → **open**. So `[S#]` on the plain Orbit path (`lib/orbit/direct-context.ts`) stays out of this PR. Course `[S#]` comes only on course-only tool turns, from the shared engine's existing material code.

### What is on `main` now (read before building)

- `app/api/orbit/route.ts` `toolTurn` (from 7a) takes the tool path for `web: true`, Continue, attached files, or a chat that already has files; quiz chats (`mode === "quiz"`) and `startQuiz` stay on the plain path. The engine body it builds has no `courseOnly` (`route.ts:503-504`: "no study mode, course-only, folder…"). The plain path ignores `courseOnly` entirely. `GET /api/orbit?conversationId=` returns `course` but not `course_only`.
- `lib/chat/turn.ts:164` saves a boolean `body.courseOnly` to `conversations.course_only` (existing column, migration `0002`) for the chat it loaded under RLS. `turn.ts:301` **silently** drops `web` when `course_only` is on; `turn.ts:403` passes `courseOnly` to `systemPrompt`; the `meta` event already carries `courseOnly` (`turn.ts:649`).
- `lib/chat/context.ts:134-144`: with passages, "answer ONLY from these passages… say \"I couldn't find this in your course files\""; with files but no match, "nothing in their files matched"; with no files, "this chat has no course files yet". Shared with the four chats.
- Course scope in the engine: `conversationScope` (a section chat reads its section folder; a deleted section → `section_unavailable` 409, never wider context). `gatherMaterial` (`turn.ts:266-278`): a course with `course_data` reads the chat's files plus **only the syllabus** (`docs/COURSE_WORKSPACE.md` October 24); a section or course folder reads its own files plus the parent syllabus. `courseContext` (`turn.ts:260`) also appends a course reference (term, schedule, items, deadlines) and up to ~1,600 tokens of **unnumbered** "Source: …" excerpts to the "Course instructions" part of the prompt.
- 7a's file turns in a course chat already gather course material with `[S#]`, source cards and `stripInventedCitations`.
- The four chats offer "Only use my course material" in `components/tools-menu.tsx:193` and make it exclusive with "Always search first" (`app/chat/chat-app.tsx:1487-1488`). Orbit's Tools (`components/orbit-tools.tsx`) has no such item. Orbit's "Search the web" is screen state (`searchOn`, `searchOnce`), reset when a chat opens.

### 7a decisions kept

- **Quiz chats** keep the plain path; images and scans are refused there (`orbit_quiz_files`); their privacy line doesn't name one AI.
- **Files:** a message with files, or a chat with files, is a one-AI file turn; follow-ups re-read the chat's files; scanned or picture PDFs go to Claude Sonnet 5.5 then GPT-6.1 Sol, everything else to Grok 4.7 then Claude then Sol; fewer pages when over $0.15, and which were read.
- **One-message search:** the free rule only suggests search; it runs only for "Search the web" or an accepted suggestion, for that one message.
- Continue on a cut-off tool answer stays on the same AI; any `run` body is refused.

## In scope

- `app/api/orbit/route.ts`: read `courseOnly` (boolean only) and the chat's saved `course_only`; a course-only question goes to `toolTurn` → `runChatTurn` (Orbit policy) with `courseOnly` in the engine body, before the adaptive and all-four checks; refusals listed in the checklist, all before any write or reservation; GET returns `courseOnly` for the owner's Orbit chat; the files/AI preview names the AI for a course-only turn.
- `lib/orbit/tool-route.ts`: only if the AI choice needs the scoped course files' facts (decision D4). Pure, no AI call.
- `lib/chat/turn.ts`: only Orbit-policy changes the checklist needs (for example refusing `web` with course-only instead of dropping it, or passing scoped course file facts). The four chats unchanged.
- `lib/chat/context.ts`: only if decision D5 is taken, with tests; any change the four chats also see is listed in the PR description.
- `components/orbit-tools.tsx`, `components/orbit-chat.tsx`: the toggle, its chip, exclusivity with search, the privacy line, state from GET and `meta`, error texts.
- `lib/orbit/details.ts`: only if a saved flag is needed (optional field; older records still parse).
- Tests (section E). `docs/ORBIT_MODE.md` dated note. `docs/ORBIT_TOOLS_PLAN.md` only where the build differs, with the reason. This review, the tester report (`docs/reviews/feature-146-orbit-only-7b-tester.md`), the handoff (`docs/handoffs/2026-12-19-orbit-only.md`, PR 7b section) and the PR description (`docs/reviews/feature-146-orbit-only-7b-pr.md`).

## Out of scope

- `lib/orbit/direct-context.ts` and `[S#]` on the plain Orbit path (waits for #143). `git diff origin/main...HEAD -- lib/orbit/direct-context.ts` must be empty.
- The plain adaptive, voting, specialist and direct paths (`lib/orbit/direct.ts`, `voting.ts`, `call.ts`, `adaptive-*`). Course chats with course-only **off** and no files stay on the plain path, unchanged.
- The four chats: `app/api/chat/*`, `app/chat/chat-app.tsx`, `components/tools-menu.tsx` (except a change D5 makes in shared `lib/chat/context.ts`, which must be stated).
- Which course files a chat can read: `lib/courses/*`, `conversationScope`, `gatherMaterial`'s scope rules, the syllabus-only rule for course chats. Uploads, extraction, indexing (`app/api/files`, `lib/files/*`).
- `/api/images` and Create image (decision D7). Voice (9b). Study modes, plugins, Python, folder (PR 8). Removing the four chats (PR 10).
- Any change to prices, allowances, limits, model IDs, fallbacks or existing flags: `config/models.ts`, `config/economics.ts`, `config/context.ts`, `config/files.ts`, `config/search.ts`, `config/thinking.ts`, existing keys in `config/orbit.ts` (an additive key using existing IDs is allowed).
- `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing/*`, `supabase/migrations` (`conversations.course_only` already exists). `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`.
- New dependencies, outside services, live model calls (live tests are **not allowed** on #146).

## Decisions for the feature session (recommended defaults; record each on the issue and in the handoff)

- **D1. Where it's offered.** Recommended: in any Orbit chat or draft that has a course, a section or a course folder (the screen's `course` is set; the server checks the chat's `project_id` or an owned `projectId`). Also shown, so it can be turned off, in a chat whose saved `course_only` is on but which no longer has a course (moved out). Not shown elsewhere.
- **D2. Quiz chats.** Recommended: not offered; `courseOnly: true` in a quiz chat or with `startQuiz` is refused (400) before anything is saved. Keeps 7a's quiz path.
- **D3. Search with course-only.** Recommended: they are exclusive on the screen (turning one on turns the other off and says so), the "Search the web for this?" suggestion isn't shown while course-only is on, and the server refuses `web: true` with course-only (400, `tool: true`) before anything is saved, instead of the engine's silent drop.
- **D4. Which AI.** Recommended: course-only turns use `chooseToolModel` with the chat's files **plus the scoped course files the engine can read** (syllabus, section files, parent syllabus), so a scanned or picture course PDF goes to Claude, then Sol, as 7a's chat-wide rule does. The preview names the same AI. Cost effect in the table below. If the session chooses the cheaper "Grok unless the chat's own files need a page reader", the AI must still never be Grok while the engine sends it course page images, and the "can't see these pages" note must reach the student.
- **D5. An image or scanned page with course-only and no text passage.** On `main`, an image with no matching text takes the "nothing in their files matched" branch (`context.ts:140-141`), so the AI is told to refuse while it can see the image. Recommended: when images or page images were sent, that branch is not used (the AI answers from what it was shown and cites pages as `[S#]`). If fixed in shared `lib/chat/context.ts`, the four chats get the same truthfulness fix (as 7a did for the scan "partial" note), every existing `lib/chat/*.test.ts` passes unedited, and the PR description says so. Otherwise record it as a known limit.
- **D6. Course details and the unnumbered course reference.** `courseContext` adds the course's items and deadlines plus unnumbered excerpts outside the `[S#]` block. Under the strict prompt a deadline question may be refused, or answered without a `[S#]`. Recommended: no engine change in 7b; the tester asks one deadline question with course-only on and reports what happens; the handoff records it. If the session changes it, the change is Orbit-only and tested.
- **D7. Create image.** Recommended: unaffected (`/api/images` not in the diff); course-only applies to questions only, and its chip stays on while image mode is used.
- **D8. Turning it off.** The setting is saved per chat. The updater chooses how `courseOnly: false` is saved (for example an owner-scoped update before routing), but turning it off must take effect on that same send: the question then takes its normal path at normal cost (plain if the chat has no files), and a reload shows it off.

## Done checklist

"Course-only turn" = an Orbit question in a chat with course-only on, answered by one AI through `runChatTurn` with the Orbit policy and `courseOnly`. "Mocked" = fake provider replies and fake storage, `LIVE_MODELS=off`. Where a check needs the engine's live branch (the $0.15 check runs only when live), tests mock `isLive`/keys and the adapter. Browser checks use synthetic accounts, a synthetic course with a made-up syllabus PDF, one section with a made-up lecture PDF, and local Supabase.

### A. The choice (7a item 14, updated)

1. **Offered where it makes sense.** Per D1, Tools shows "Only my course material" as a `menuitemcheckbox` with a visible on/off state, keyboard reachable, at least 44px, with a one-line hint (for example "Answers only from your course files, with sources"). Not shown in a chat with no course (unless already on, D1) or in a quiz chat (D2). When on, a chip "My course material only" with a 44px × shows by the message box. *Proof:* `components/orbit-tools.test.tsx` (shown/hidden, `aria-checked`, hint); component test for the chip; tester at 375×812 and 1280×800.
2. **Exclusive with search.** Turning it on turns "Search the web" and any one-message search off and says so in a short line; turning on "Search the web" turns course-only off and says so. The "Search the web for this?" suggestion isn't shown while it's on. *Proof:* pure-helper tests in `components/orbit-search.test.tsx` or a new `components/orbit-course-only.test.tsx`; tester tries both orders.
3. **Saved with the chat.** The setting is sent as `courseOnly` and saved to `conversations.course_only` for the student's own chat. A reload, opening the chat on another device, or switching chats and back shows the saved state (GET returns `courseOnly`; the `meta` event's `courseOnly` updates the screen). New chat and opening a non-course chat start with it off. Turning it off follows D8. *Proof:* route tests (on → saved true; off → saved false and the next question is not strict); GET test returns `courseOnly` for the owner and 404 for another student; tester reloads at both sizes.

### B. The server enforces it (7a item 15, updated)

4. **A course-only question goes to one AI.** With course-only on (in the body or saved on the chat), the question goes to `toolTurn` → `runChatTurn` with `courseOnly: true` and the strict prompt from `lib/chat/context.ts:134-144`, whether `ORBIT_ADAPTIVE_ENABLED` is on or off. No planner, ballots, specialist or plain-path call. A plain-path Orbit turn never runs while course-only is on, including follow-ups with no new file and an accepted Continue (which stays strict and on the same AI). *Proof:* route tests with adaptive on and off: one provider call, zero `orbit_plan`/ballot/specialist reservations, the system prompt contains the strict text, `orbit-tools-v1` details saved; a follow-up in a saved course-only chat with no `courseOnly` in the body still takes the tool path.
5. **Refused before anything is saved or charged.** Each of these returns an error with no chat, message, link or reservation and no provider call: `courseOnly` not a boolean (400); `courseOnly: true` in a chat or draft with no course (400, D1); in a quiz chat or with `startQuiz` (400, D2); with `web: true` (400, D3; never the engine's silent drop at `turn.ts:301`); another student's chat (404) or course (`course_unavailable` 404); a deleted section (`section_unavailable` 409, never wider context). *Proof:* one route test per case asserting the status, zero reservations and zero inserts.
6. **Ownership of the course and its files.** A course-only turn reads only the student's own course, section and files under RLS and the existing `user_id` checks (`conversationScope`, `courseContext`, `gatherMaterial`). Another student's course ID in `projectId`, another student's chat ID, and a file ID from another account are refused as in 7a. Section chats see only their section files plus the parent syllabus; a direct course chat sees its chat files plus the syllabus (`docs/COURSE_WORKSPACE.md`). *Proof:* route tests with a second synthetic student's course and files present in the fake DB: their passages never appear in the system prompt; tester sends a request with another account's course ID (devtools) and gets the refusal.
7. **The right AI, named before sending.** Per D4, the AI is chosen before any paid call with `chooseToolModel`; the student's thinking level is honoured or the AI is skipped; if none can read everything, nothing is saved or charged (`orbit_files_unavailable`/`orbit_tool_unavailable` 503). The privacy line by the message box, while course-only is on, names that AI: "One AI reads your course material: Grok (xAI)." (wording may differ but must name one AI and company), from the same function the POST uses, replacing "Text from this course goes to the AIs that answer." for that chat. The always-visible "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. *Proof:* `lib/orbit/tool-route` test if D4 adds course files to the choice (text-only course → Grok; scanned syllabus → Claude; Claude unavailable → Sol; none → null); GET preview test for a course-only chat; component test for the line; tester in light and dark.

### C. Answers that stay in the course (7a items 16–17, updated)

8. **Says so when the course doesn't cover it.** No matching passage → the AI is given the strict "nothing in their files matched… I couldn't find this in your course files" instruction; no course files at all → the "this chat has no course files yet" instruction. No general-knowledge answer is asked for. D5 is handled as decided and tested. *Proof:* route tests with an empty `search_chunks` result (strict "couldn't find" text in the system prompt) and with no files (the "no course files yet" text); a test for D5's case; tester asks an unrelated question with course-only on.
9. **Course `[S#]` that are true.** Course passages and course page images the engine sends are numbered `[S#]`, saved as `sources` on the reply, returned by GET for the owner only, and shown as source cards with `[S#]` chips (7a's components). Numbers that weren't sent are stripped (`stripInventedCitations`). A course page read as an image is cited by its page. *Proof:* route test: mocked answer with `[S1]` and an invented `[S9]` in a course chat → saved content has no `[S9]`, sources saved with file name and page; same in a section chat (section file plus parent syllabus only); GET returns them; tester reloads and the chips are still there.
10. **Honest about partial reading.** When only some passages or pages fit (budget, page cap, large file, still processing, unreadable), the AI is told (existing notes) and the student sees 7a's notice ("Orbit read part of this…" or the pages read). Course files still processing are never cited. *Proof:* route test with a processing course file and with a page cap; tester with a large synthetic course PDF if the demo can reach it, otherwise unit evidence stated in the tester report.

### D. Cost, failure and what students see

11. **Reserve → call → reconcile.** The one answer call reserves with the real input estimate (course reference, passages, page images and images), carries `parentRequestId` = reply ID, settles at real cost or releases on refusal, and counts in the turn's $0.15 and 8 calls with any summary in the same turn. No search runs. **No new paid call is added**; if the build adds one, it gets its own reserve → call → reconcile, is listed in the PR description and is HUMAN REVIEW REQUIRED. Fewer pages when over $0.15 works as in 7a. *Proof:* route test: one `reserve` + one `settle` with `parentRequestId`, no Tavily reservation, reserved micros include the passage and page tokens; reviewer greps the diff for provider calls outside `runChatTurn`.
12. **Stop, failure and incomplete states.** Stop, a provider error, the 240-second deadline or a cut-off answer show 7a's existing states; Continue on a cut-off course-only answer stays strict and on the same AI; every failure ends the loading state and keeps the typed text and the setting. Signed out → "Please sign in again."; offline → the existing offline text; out of allowance → "You've used your AI allowance for now." with Usage; each new refusal code (D1–D3) has a short plain message in `orbit-chat.tsx`'s error map, not a raw code. *Proof:* route tests for error, timeout and `finishReason: "length"`; component tests for each new error text; tester runs signed-out, offline and Stop at both sizes.
13. **Plain Orbit, files and quiz chats unchanged.** Course chats with course-only off and no files take the plain path with the same prompts and cost. File turns (7a), one-message search (PR 6), Create image (9a) and quiz chats behave as on `main`. The four chats are unchanged. *Proof:* every existing test in `app/api/orbit/*.test.ts`, `app/api/chat/*.test.ts`, `lib/chat/*.test.ts` and `components/orbit-*.test.tsx` passes **unedited** (diff shows only added cases); `git diff origin/main...HEAD -- lib/orbit/direct-context.ts lib/orbit/direct.ts lib/orbit/voting.ts lib/orbit/call.ts app/api/chat app/chat components/tools-menu.tsx app/api/images` is empty.
14. **No student content in logs or analytics.** No course names, file names, passages, message text or answers in `console.*`, error bodies sent to the screen, `trackEvent` properties or ledger metadata. *Proof:* reviewer greps the diff for `console.`, `trackEvent(` and logged objects.
15. **Phone and desktop.** At 375×812 and 1280×800, light and dark: the Tools item, the chip, the privacy line and the exclusivity note fit with no sideways scroll; the message box stays visible on a 375×812 phone with the course line, the chip and the privacy line; targets at least 44px; no text under 16px (`text-xs` and `text-sm` are 1rem in `app/globals.css:154-157`; no arbitrary smaller sizes); colours from `app/globals.css` tokens; contrast at least 4.5:1. Keyboard: the item and the chip's × are reachable with visible focus; removing the chip moves focus to the message box; the state change is announced (`aria-live` or the checkbox state). *Proof:* tester measurements in the report (screenshots not committed); reviewer checks classes use tokens.

### E. Tests to add (all mocked)

16. New or extended: `app/api/orbit/course-only-route.test.ts` (or cases in `tools-route.test.ts`): routing adaptive on/off, saved setting and follow-ups, turning off, each refusal in item 5 with zero reservations and inserts, ownership with a second student's course and files, strict prompt texts, D5, `[S#]` kept/stripped/saved in a course chat and a section chat, GET `courseOnly` and preview, one reserve + settle with `parentRequestId`, error/timeout/length, Continue strict. `lib/orbit/tool-route` test if D4 changes the choice. Component tests for the Tools item, chip, exclusivity, privacy line and error texts. Each covers success, failure and out-of-allowance (plan section 11). *Proof:* listed in the PR description; reviewer reads them and runs `npm test`.

### F. Checks and process

17. **Scope and size.** Only the files under "In scope" plus tests and the review, tester, handoff and PR description files. No harnesses, screenshots, scripts, logs, temp configs, new dependencies or unrelated refactors. *Proof:* `git diff --stat origin/main...HEAD`.
18. **No migration; payments off; config additive.** `supabase/` not in the diff. No change to `config/economics.ts`, prices, allowances, limits or model IDs; any new `config/orbit.ts` key is additive and uses existing IDs. *Proof:* `git diff origin/main...HEAD -- supabase config`.
19. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; results pasted in the round log. *Proof:* reviewer re-runs them.
20. **Student tester report** shows items 1–15 working on phone (375×812) and desktop (1280×800), including signed-out, offline, Stop, another account's course ID, an unrelated question, a deadline question (D6) and turning search on in a course-only chat, with no open bugs. Items the demo can't reach (the live $0.15 branch, real answer quality) are marked as unit-test evidence, not browser evidence.
21. **Second-model review** of the paid-call routing (which questions now go to one paid AI, and which AI) recorded in this file before the PR is marked ready.
22. **Docs.** `docs/ORBIT_MODE.md` dated note (course-only in Orbit, which AI, search exclusivity, what stays plain). `docs/ORBIT_TOOLS_PLAN.md` "Where PR 7b differs" only if needed. Handoff PR 7b section with D1–D8 as decided, checks, not-verified list, rollback and next action. Decisions also posted as an issue comment. PR description says `Part of #146`, states the cost effect and lists the HUMAN REVIEW REQUIRED files. No GitHub closing keyword anywhere.

## Cost per question (estimates; prices from `docs/ORBIT_TOOLS_PLAN.md` section 7; no live calls)

Grok 4.7 $2 in / $6 out per million tokens; Claude Sonnet 5.5 $2 / $10. Base question 3,000 tokens in, 700 out. A course-only turn adds the course reference (up to about 1,600 tokens), course passages (`CONTEXT.materialTokens` 2,000, or 12,000 for "summarize/review/compare/whole/entire") and page images (`PAGE_TOKENS` 2,000 each, at most 8).

| Course-only question | AI, tokens in/out | Estimate | Against a plain question ($0.0107) |
|---|---|---|---|
| Nothing in the course matches | Grok, about 4,600 / 700 | $0.0134 | 1.3× |
| Ordinary question with passages | Grok, about 6,600 / 700 | $0.0174 | 1.6× |
| "Summarize the syllabus" | Grok, about 16,600 / 700 | $0.0374 | 3.5× |
| Course with a scanned PDF, 8 pages read (D4) | Claude, about 22,600 / 700 | $0.0522 | 4.9× |
| Largest request | capped by fewer pages | ≤ $0.15 | up to 14× |

Against today: a course question in Orbit today goes to the plain path (planner plus one answer, or four voters plus a lead) with up to about 1,600 tokens of course excerpts. A course-only question saves the planner call (about $0.0005) but sends more course text to one AI, so most cost about the same to 1.6×, summaries about 3.5×, and course chats with scanned PDFs about 5× when D4's chat-wide rule sends them to Claude. Only students who turn course-only on pay this. The PR description must state it.

## Safeguards that apply (AGENTS.md)

- **Server-side secrets:** provider keys stay on the server; passages and page images are built server-side from private storage. Item 11.
- **No student message content in logs:** item 14.
- **Ownership and RLS:** items 3, 5, 6 (owner checks plus RLS on chats, courses, sections and files; refusal before any write or charge; section scope never widens).
- **Reserve → call → reconcile:** item 11 (one answer call, `parentRequestId`, release on refusal, no search, no new uncounted call; $0.15 and 8 calls shared with the summary).
- **No silent model substitution:** item 7 (one AI chosen before any paid call; none available → nothing charged; never swapped; Continue stays on the same AI).
- **No silent drops:** items 4, 5 (`web` with course-only refused instead of dropped; course-only never silently falls back to the plain path), 10 (partial reading disclosed).
- **Truthful `[S#]` citations and incomplete states:** items 8, 9, 10, 12; D5 and D6.
- **Disclosures:** item 7 (one AI named for course material), the always-visible line, item 2 (search turned off is said).
- **Payments disabled; config in `config/`:** item 18.
- **Course workspace rules** (`docs/COURSE_WORKSPACE.md`): section scope, syllabus-only course files, `section_unavailable`, selective excerpts disclosed. Items 6, 9, 10.

## Rollback

Revert the PR. No data needs undoing. Orbit chats saved with `course_only = true` then get normal plain-path answers again (the plain path ignores the column, as before this PR) and the screen no longer shows the setting; the handoff must say so. Saved replies and their sources stay readable.

## HUMAN REVIEW REQUIRED

This PR changes which paid AI answers course-only questions and how much they can cost, so it is `needs-human` whatever the verdict, and needs a second-model review (item 21). Expected files:

- `app/api/orbit/route.ts` (paid-call routing for course-only turns, course ownership, GET and preview) — **HUMAN REVIEW REQUIRED**
- `lib/chat/turn.ts` if changed (the shared billable engine) — **HUMAN REVIEW REQUIRED**
- `lib/orbit/tool-route.ts` and `config/orbit.ts` if changed (which paid AI reads course files) — **HUMAN REVIEW REQUIRED**
- `lib/chat/context.ts` if changed (shared prompt, also used by the four chats) — **HUMAN REVIEW REQUIRED**
- Not expected, and HUMAN REVIEW REQUIRED if they appear: `lib/billing/*`, `config/economics.ts`, `supabase/migrations/*`, `lib/auth/*`, `proxy.ts`, `app/login`, `app/signup`, any live paid model test.

Before merge, Noah checks in production (plan section 13): in a course, a question about a saved course file answers with `[S#]` sources; with course-only on, an unrelated question says the material doesn't cover it.

## Rounds

| Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|
| 2026-12-21 | (round 0, base `25fa649`) | Checklist written | None yet. #143 open, so plain-path `[S#]` and `lib/orbit/direct-context.ts` stay out. Decisions D1–D8 open for the feature session | None (no code yet) |
