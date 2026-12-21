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
| 2026-12-21 | `e3fd904` (build `8415353`, tester `e3fd904`) | CHANGES_REQUESTED | 2 major (scanned course file chosen for but never sent; chat that left its course can't send), 1 major-adjacent (partial-reading notices never shown on course-only turns without attachments), 2 minor (stale AI on course line; quiz chat chip). Details in Round 1 below | lint pass, typecheck pass, test FAIL (2 failing of 2,436: the tester's two cases), build pass |
| 2026-12-21 | `6c8a512` (fixes `21b3596`, tester `29f5e56`, fixes `6c8a512`) | PASS, conditional (concurrent tester retest of bug 5; item 21 before the PR is marked ready). HUMAN REVIEW REQUIRED stands | None blocking. All 5 round 1 items met; the scan-AI addition accepted; bug 5 fixed in code. Suggestions and two stale handoff lines in Round 2 below | lint pass, typecheck pass, test pass (209 files, 2,452 tests), build pass |
| 2026-12-21 | `197ec6e` (tester `adb5107`, fixes `197ec6e`) | PASS, conditional (concurrent browser retest of bug 6 and second-model re-check of `197ec6e`). HUMAN REVIEW REQUIRED stands | None blocking. Bug 6 fixed in code and by the tester's unedited test; both round 2 suggestions done; items 20 and 21 recorded. Two suggestions in Round 3 below | lint pass, typecheck pass, test pass (209 files, 2,458 tests), build pass |

### Round 1 — December 21, 2026, commit `e3fd904`

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED stays (see the end of this round).

`git fetch origin`: `origin/main` is still `25fa649`; it has not moved. Diff `origin/main...HEAD`: 13 files, +1,091 / −46.

#### Checks I ran (through `safe-env.sh`: LIVE_MODELS off, no provider keys, no dev server, no paid calls)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `npm test`: **fail**, exit 1. 208 files (2 failed, 206 passed); 2,436 tests (2 failed, 2,434 passed). The two failures are the tester's deliberate cases: `components/orbit-course-only-tester.test.tsx` (problem 2 below) and `app/api/orbit/course-only-route.test.ts` "tester round 1: a scanned course syllabus with course-only on" (problem 1 below). Everything else passes.
- `npm run build`: pass (exit 0).

#### Scope

Every file is in scope: `app/api/orbit/route.ts`, `components/orbit-chat.tsx`, `components/orbit-tools.tsx`, `lib/chat/context.ts` (D5), `lib/chat/turn.ts` (one line), `docs/ORBIT_MODE.md`, the handoff, this review, the tester report, the PR description and three test files. No harnesses, screenshots, scripts, logs, temporary configs or new dependencies. `git diff origin/main...HEAD -- lib/orbit/direct-context.ts lib/orbit/direct.ts lib/orbit/voting.ts lib/orbit/call.ts app/api/chat app/chat components/tools-menu.tsx app/api/images supabase config lib/billing lib/auth proxy.ts app/login app/signup` is empty. No existing test file is edited (the diff only adds files). No `console.` or `trackEvent(` added. No GitHub closing keyword in the docs.

#### Problems, most serious first (real defects)

1. `app/api/orbit/route.ts:589` (and the preview at `:497`), with `lib/chat/material.ts:299-325` — **a scanned course file decides the AI but is never sent, and nobody is told.** D4 counts every scoped course file in `chooseToolModel`, so a `needs_ocr` syllabus sends every course-only question to Claude Sonnet 5.5 and the course line says "One AI reads your course material: Claude Sonnet 5.5 (Anthropic)". But `pickVisualPages` only sends scanned pages of a chat attachment or of a file the question names, and a scanned file has no text chunks, so for most questions nothing from it is sent: the AI gets "nothing in their files matched" and the student pays Claude's price for a turn that read nothing, with no notice (tester bug 2, seen in the browser and in the failing route test). **Decision (smaller, cheaper, Orbit-only, no change to the shared `pickVisualPages`):** do not send every scanned course page on every question (that would put about $0.05 and up to 8 pages on every course-only question, including unrelated ones, and change the four chats' material code). Instead:
   - (a) In the course-only AI choice, count a `needs_ocr` course file (one that is not a chat attachment) only when the question names it, using the existing exported `namedFiles` from `lib/chat/material.ts` (the same matcher `gatherMaterial` uses to decide `referencedFileIds`). A ready course PDF with `visual_pages` keeps counting, as in 7a (its pages are sent when a passage on that page matches). Chat files keep 7a's rule unchanged. The preview (`filesPreview`) and the POST must use the same function so the line and the send agree; the preview has no question, so it names the AI for an unnamed question.
   - (b) When a course-only turn has a scoped scanned course file whose pages were not sent, the AI is told so in its prompt (for example "<file> is a scanned file with no searchable text and wasn't read for this question; if the answer may be in it, say so and suggest asking about it by name or page") and the student sees a notice on the reply (7a's `files_partial`, or a new `TOOL_NOTICES` entry with its own short text; an added notice must still parse in older records, `lib/orbit/details.ts`). Orbit-only: put the AI note in `app/api/orbit/route.ts` (for example through `orbit.systemNote`, combined with Continue's) or behind the Orbit policy in `lib/chat/turn.ts`; if it goes into shared `lib/chat/material.ts`, the four chats' change is listed in the PR description and every existing `lib/chat/*.test.ts` passes unedited.
   - **Done looks like:** route tests: (i) scanned syllabus, unnamed question → AI is Grok (`xai`), the system prompt names the scanned file as not read, the reply's saved notices include the notice; (ii) "what does <syllabus name> say on page 1" → Claude, page sent as `[S1]` with its page; (iii) Claude unavailable on (ii) → Sol; neither → 503 with nothing charged; (iv) the preview for an unnamed question names Grok. The tester's case at `app/api/orbit/course-only-route.test.ts:396-414` passes; its `expect(... ).toEqual(["anthropic"])` line may be changed to match this decision (it is this round's tester test, not a `main` test), and nothing else in that file is edited. `docs/ORBIT_MODE.md` and the handoff's D4 and cost lines say "a scanned course file counts only when the question names it; otherwise the student is told it wasn't read". If the feature session prefers a different fix, it records the decision on #146 and in the handoff and meets the same truthfulness bar: the named AI is the one that reads what is sent, and a course file that wasn't read is said to the AI and to the student.

2. `components/orbit-chat.tsx:687` and `:718` (`courseOnly: offered ? courseOnly : undefined`) with `app/api/orbit/route.ts:526` — **a chat that left its course with course-only on can never send again.** After the student presses × (as the refusal tells them), `offered` is false, so no `courseOnly: false` is sent; the server still reads the saved `course_only = true` and refuses 400 `course_only_no_course` forever, and a reload brings the chip back (tester bug 1). **Done looks like:** the screen sends `courseOnly: false` on the first send after the student turns it off in any non-quiz chat whose setting was on when it was opened (for example keep the saved value from GET/`meta` and send a boolean when `offered || savedOn`); the server then saves it off (the existing D8 update or the engine) and the question takes its normal path. `components/orbit-course-only-tester.test.tsx` passes unedited, plus a route test: chat with `project_id: null`, `course_only: true`, POST with `courseOnly: false` → 200 plain turn, `course_only` saved false, no reservation refused. Optional hardening (suggestion, not required): the server could also treat a saved `course_only` on a chat with no course as off instead of refusing a send that omits the field.

3. `lib/chat/turn.ts:609-612` — **checklist item 10 not met: partial-reading notices never reach the student on a course-only turn without attachments.** `pagesRead` and `files_partial` are computed only when `fileTurn` (some message in the chat has `attachment_ids`). A course-only chat that only reads course files never shows "Orbit read part of your files…" or the pages read, even when passages were cut to fit, a large course PDF was read as text only, the page cap skipped pages, or (problem 1) a scanned file wasn't read. The AI gets the notes; the student doesn't. **Done looks like:** under the Orbit policy, a course-only turn computes `pagesRead`/`files_partial` like a file turn (for example `const fileTurn = rows.some(...) || (orbit && conversation.course_only)`), the four chats unchanged (`orbit` is unset for them); a route test with a course file over the passage budget (or a page cap) and no attachments saves and streams the notice, and a reload (GET) shows it.

4. `components/orbit-chat.tsx:592-599`, `:628`, `:797` and the course-launch reset at `:626` — **the previous chat's AI stays on the course line until the new preview loads** (tester bug 3: the line named Grok (xAI) for 3–4 s in a chat that would send to Claude; a send in that window went to an AI the line didn't name). `fileAI` is never cleared when another chat, a new chat, a folder or a course launch opens, and `forCourse` stays true. **Done looks like:** `fileAI` is cleared (`setFileAI(null)`) wherever the view changes (open chat, new chat, open folder, course launch, clear course), or the stored preview is keyed to the query it answered and ignored when it doesn't match; until the new preview answers, the line shows "Text from this course goes to the AIs that answer." (no AI named). A pure-helper test if the keyed approach is used; tester re-checks with the delayed preview.

5. `components/orbit-chat.tsx:598` and `:832` — **a quiz chat with `course_only = true` shows the chip and "No AI can read your course material right now…"** (tester bug 4, database-only state, but the line is untrue: the send correctly goes to the plain quiz path). **Done looks like:** in a quiz chat (GET `quiz: true`, or a quiz start) the screen treats course-only as off: no chip, no course-only line, no `courseOnly=1` preview (for example `setCourseOnly(data.courseOnly===true&&data.quiz!==true)`, or GET returns `courseOnly: false` for a quiz chat); a pure-helper or route test pins it.

#### Suggestions (not blocking)

- `app/api/orbit/route.ts:406-427` `courseFiles` restates `gatherMaterial`'s scope rules (`lib/chat/turn.ts:268-270`, `lib/chat/material.ts:62-68`). I read both for the three shapes (section or folder → own files plus parent syllabus; course with `course_data` → chat files plus its syllabus; other course → all its files) and they agree today, with `courseFiles` adding `user_id` on every query. The risk is drift: a later scope change to one and not the other would name the wrong AI. The handoff already lists it as a known risk; a one-line cross-reference comment at `materialFor` in `lib/chat/turn.ts` (Orbit-only comment, no behaviour change) would help the next editor. Not required.
- Cost of D4 for ready course PDFs with `visual_pages` (a text syllabus with one diagram page sends every course-only question to Claude even when that page isn't matched): accepted as 7a's rule, but write it in the PR description's cost section and the handoff's known risks.
- Handoff: replace "Tester to ask one deadline question" with the tester's result (D6: the syllabus passage was cited `[1]`; the course details still go unnumbered, so a real AI may answer a deadline without `[S#]`; needs live models). Record the unrelated-question keyword match ("Final exam" for a FIFA question, the shared `search_chunks` ranking) as a known limit for Noah's production check, not a 7b change.
- Outside this diff, pre-existing: the phone "Open menu" button is about 26px, and a section chat opened from the sidebar names the parent course on the course line. Leave for a separate PR.

#### Checklist status

| Item | Status | Evidence |
|---|---|---|
| 1 Offered where it makes sense | Met except problem 5 | `components/orbit-course-only.test.tsx` "A. the Tools item"; tester: 306×88 item, 44×44 ×, keyboard, both sizes |
| 2 Exclusive with search | Met | `exclusiveTools` tests; tester both orders; suggestion hidden (`orbit-chat.tsx` `suggest`) |
| 3 Saved with the chat | **Not met** (problem 2) | Route tests for on/saved/off pass; GET returns `courseOnly`; fails for a chat that left its course |
| 4 One AI, adaptive on/off | Met | `course-only-route.test.ts:116` (`it.each(["off","on"])`), follow-up and Continue cases |
| 5 Refused before anything saved/charged | Met | `course-only-route.test.ts:175-235` with zero inserts, no `claim_orbit_turn`; tester devtools |
| 6 Ownership | Met | `:238` second student's course and file; tester B with A's IDs → 404; `courseFiles` `user_id` on every query |
| 7 Right AI named before sending | **Not met** (problems 1, 4) | Grok/Claude/Sol/none tests pass, but the named AI doesn't read the scanned file it was chosen for, and a stale AI shows on chat switch |
| 8 Says so when not covered; D5 | Met in code, live answer unverified | `:308`, `:319`, `:330`; D5 changes only the course-only "nothing matched" branch (shared, stated in the PR description) |
| 9 Truthful `[S#]` | Met | `:252` section chat, invented `[S9]` stripped, sources saved, GET returns them; tester reload |
| 10 Honest about partial reading | **Not met** (problems 1, 3) | AI notes present (`:339` processing file), student notice missing without attachments |
| 11 Reserve → call → reconcile | Met | `:348` one reserve + one settle with `parentRequestId`, no search; no provider call outside `runChatTurn` in the diff (`route.ts` adds DB reads only) |
| 12 Stop, failure, incomplete | Met | `:362`, `:370`, `:381`; error texts in `ERRORS`; tester 401/402/503/offline/Stop/timeout |
| 13 Plain, files, quiz unchanged | Met | Excluded paths empty in the diff; existing tests unedited and passing |
| 14 No student content in logs | Met | No `console.`/`trackEvent(` added; error bodies carry codes only |
| 15 Phone and desktop | Met | Tester: no sideways scroll, 16px text, contrast 9.29/9.98, 44px targets, focus to message box; token classes only (`text-ink-muted`, `text-brand`, `bg-surface-*`) |
| 16 Tests | Partly met | 24 + 13 cases cover the list; missing cases named in problems 1–3, 5 |
| 17 Scope and size | Met | See Scope above |
| 18 No migration, payments off, config | Met | `supabase/` and `config/` not in the diff |
| 19 Checks pass | **Not met** | `npm test` 2 failing (the tester's cases) |
| 20 Tester report, no open bugs | **Not met** | 4 open bugs (problems 1, 2, 4, 5) |
| 21 Second-model review | Not done yet | Required before the PR is marked ready; record it here |
| 22 Docs | Partly met | `docs/ORBIT_MODE.md` note and handoff present; D4 text, D6 result and cost line need the updates in problem 1 and the suggestions |

#### Safeguards

- Server-side secrets: met (no key or provider call in client code).
- No student content in logs: met.
- Ownership and RLS: met (owner filters on every new query; section scope never widens, `section_unavailable` 409).
- Reserve → call → reconcile: met; no new paid call.
- No silent model substitution: met (chosen before any paid call; Continue keeps the AI; none → 503, nothing charged).
- No silent drops: met for `web` (refused, not dropped); **not met** for the scanned course file (problem 1) and student-facing partial notices (problem 3).
- Truthful disclosures: **not met** while the course line names an AI for material it won't see (problem 1) or a stale AI (problem 4).
- Payments disabled, config in `config/`: met.
- `lib/orbit/direct-context.ts` untouched while #143 is open: met (empty diff).

#### HUMAN REVIEW REQUIRED

Whatever the next verdict, this PR is `needs-human`:
- `app/api/orbit/route.ts` (paid-call routing for course-only turns, which AI reads course files, course ownership) — **HUMAN REVIEW REQUIRED**
- `lib/chat/turn.ts` (shared billable engine; D5 line, and problem 3's change) — **HUMAN REVIEW REQUIRED**
- `lib/chat/context.ts` (shared prompt, also used by the four chats) — **HUMAN REVIEW REQUIRED**
- Plus the second-model review of the paid-call routing (item 21) before the PR is marked ready.

### Round 2 — December 21, 2026, commit `6c8a512`

**Verdict: PASS, conditional** on (a) the concurrent student retest at `6c8a512` confirming bug 5 is fixed in the browser with no new open bug, and (b) checklist item 21 (second-model review of the paid-call routing) recorded in this file before the PR is marked ready. **HUMAN REVIEW REQUIRED stands** (end of this round); this PR ends with `needs-human`, never auto-merge.

`git fetch origin`: `origin/main` is still `25fa649`; it has not moved. Diff `origin/main...HEAD`: 16 files, +1,544 / −53. Since round 1 (`43c98df..HEAD`): 12 files, +418 / −59.

#### Checks I ran (through `safe-env.sh`: LIVE_MODELS off, no provider keys, no dev server started, no paid calls)

- `npm run lint`: pass (exit 0).
- `npm run typecheck`: pass (exit 0).
- `npm test`: pass (exit 0). 209 files passed; 2,452 tests passed, 0 failing. Includes the tester's round 1 cases and the round 2 case ("tester round 2: a follow-up about a scanned course file…"), all passing.
- `npm run build`: pass (exit 0).

#### Scope

Still in scope. New since round 1: `lib/chat/material.ts` (follow-up rule moved to exported `isFollowUp`/`referencedFiles`), `lib/chat/material-follow-up.test.ts` (new test), `lib/orbit/details.ts` (one additive notice). No harnesses, screenshots, scripts, logs, temporary configs or new dependencies. `git diff origin/main...HEAD -- lib/orbit/direct-context.ts lib/orbit/direct.ts lib/orbit/voting.ts lib/orbit/call.ts app/api/chat app/chat components/tools-menu.tsx app/api/images supabase config lib/billing lib/auth proxy.ts app/login app/signup` is empty. Modified (not added) files are only app code and docs; no test file from `main` is edited. No `console.` or `trackEvent(` added. No GitHub closing keyword in the docs or commit messages.

#### Round 1 items

1. **Scanned course file chose the AI but wasn't sent — met.** `app/api/orbit/route.ts` `choiceFiles` counts a `needs_ocr` course file only when `referencedFiles` (the same resolution `gatherMaterial` uses for the pages it sends) points to it; preview and POST share it. When a scan's pages aren't sent, `lib/chat/turn.ts:461-468` (Orbit policy only, via `courseScans`) names it to the AI and adds `course_scan_unread`. Evidence: "review round 1" (i)–(iii) route tests (unnamed → `xai` with note and notice, also after GET; named with page → `anthropic`, `[S1] synthetic-syllabus-scan.pdf, p. 1`, page document sent, no notice; Claude off → `openai`; both off → 503 with `expectNothingDone`); the tester's round 1 case passes with only its AI line changed to `xai`, as round 1 allowed.
2. **Chat that left its course couldn't send — met.** `courseOnlyOffered` now means "this send says courseOnly" (every non-quiz send); the route's owner-scoped update (`route.ts:173-174`) saves it off before the plain turn. `components/orbit-course-only-tester.test.tsx` passes unedited; route test "problem 2" (plain `legacy` path, `course_only` false, no provider call, GET off). Tester round 2 confirmed in the browser.
3. **Partial-reading notices on course-only turns — met.** `turn.ts:623` `fileTurn` adds `orbit && conversation.course_only`; the four chats have `orbit` unset. Route tests: 25 MB course PDF → `files_partial` saved, streamed and returned by GET; a fully read turn has no notice. Tester confirmed in the browser.
4. **Stale AI on the course line — met.** `currentPreview` keys the stored preview to the query it answered; until the new one answers the line shows `COURSE_LINE_TEXT`. Component test in `components/orbit-course-only.test.tsx`; tester round 2 with a 2.5 s delayed preview.
5. **Quiz chat chip — met.** GET returns `courseOnly: false` for a quiz chat and the screen ignores it there; route test "problem 5"; tester confirmed.

#### The addition: the course line also names the scan AI — accepted

The preview has no question, so naming only the unnamed-question AI would hide that a named scan goes to a pricier AI. `filesPreview` returns `scans: { ai }` (computed with the same `toolModel` over the files plus the scans), and `courseOnlyPrivacyText` adds "A scanned file you ask about by name goes to <AI> (<company>)." only when it differs, or "No AI can read scanned course files right now." when none can. Truthful, short, token classes unchanged, covered by the preview tests in "D4" and the component test. The new notice `course_scan_unread` is an additive `TOOL_NOTICES` entry; older records still parse (`isToolDetails` checks membership only for present notices).

#### Tester round 2 bug 5 fix — met in code (browser retest running concurrently)

- `route.ts:621-627`: only when the course has a scan, the chat exists and the question is a follow-up, `lastQuestion` reads the newest user message (RLS client, after the chat was owner-checked at `:582` with `user_id`). It runs before the lease (`claim_orbit_turn`), any insert and any reservation, so its new 500 `load_failed` leaves nothing saved, claimed or charged. The current message isn't inserted yet, so "newest user message" equals the engine's `rows.filter(user).at(-2)`.
- Route tests: "and page 2?" after naming the scan → `anthropic`, `[S1] … p. 2`, no notice, no `pagesRead`; same with no page reader → 503 and `expectNothingDone`; a follow-up to a question that named no scan → `xai` with `course_scan_unread`. The tester's round 2 case passes unedited.
- `turn.ts:626`: `pagesRead` only when `PDF_INPUT[provider]`. `pagesRead` is used only in `orbitDetails` (Orbit), so the four chats are unaffected. With a non-page-reading AI `gatherMaterial` sets `partial = true` (`material.ts:210-223`), so another unread file still gets `files_partial`; a course scan gets `course_scan_unread`. Both notices together are consistent, not contradictory.

#### `lib/chat/material.ts` refactor — behaviour unchanged

Old: `named = directNamed.length ? directNamed : followUp ? namedFiles(referenceQuestion, ready) : []`, with `referenceQuestion` = previous question only when it exists. New `referencedFiles`: direct names if any; else, for a follow-up with a previous question, the previous question's names; else the (empty) direct result. The one differing branch (follow-up, no previous question) gave `namedFiles(question)` = the empty direct result before too. `isFollowUp` is the same regex on `trim()`. `referenceQuestion`/`pages` lines unchanged. Every existing `lib/chat/*.test.ts` and `app/api/chat/*.test.ts` passes unedited.

#### Paid-call safety

- No new paid call: `route.ts` adds DB reads only (`lastQuestion`); the answer is still the one `runChatTurn` call with reserve → call → reconcile and `parentRequestId` (round 0 test at `:348` still passes).
- Every refusal and the new 500 return before `claim_orbit_turn`, any write or reservation. The 503 (`orbit_files_unavailable`/`orbit_tool_unavailable`) returns before the lease, with no provider call and nothing saved (three tests use `expectNothingDone`).
- No silent substitution: the AI is chosen once before any paid call; Continue keeps its AI; a scan asked about with no page reader → 503, not a cheaper AI.
- Cost: a scanned course file now picks Claude only when referenced, which lowers cost from round 1's "every question in a course with a scan goes to Claude". The PR description states the remaining Claude-for-every-question case (a text PDF with a picture page, 7a's rule).

#### Truthful notices

"A scanned course file wasn't read for this question. Ask about it by name to read it." appears only when a scanned course file's pages weren't sent (`unreadScans` computed from `material.visualPages` after the $0.15 page cut, so a named scan cut to zero pages is noticed too). "Ask about fewer pages" no longer appears for an AI that can't read pages. Partial notices persist in `orbit_details` and show after reload.

#### PR description and handoff accuracy

PR description: says `Part of #146`, states the cost effect (including the picture-page and named-scan cases), lists the HUMAN REVIEW REQUIRED files (including `lib/chat/material.ts`), test counts match my run (209 files, 2,452 tests; `course-only-route.test.ts` 36 with the `it.each`). Accurate. Two stale handoff lines (minor, fix with the next handoff update, not blocking):
- `docs/handoffs/2026-12-19-orbit-only.md`, "Relevant files": `course-only-route.test.ts (32, …)` is now 36, and `lib/chat/material-follow-up.test.ts` isn't listed.
- Same file, "Not yet verified": still lists "browser checks at 375×812 and 1280×800 (student-tester)" and "the D6 deadline question"; the tester has done both (rounds 1 and 2). Replace with what is still unverified (round 2 retest result, live answers, the "No AI can read scanned course files" line in the browser).

#### Suggestions (not blocking)

- `app/api/orbit/route.ts:465-469` `lastQuestion` reads the newest user row without the engine's filters (`kind === "text"`, `status !== "error"`, non-empty, `lib/chat/turn.ts:241-243`). They agree in normal use (user rows are text, and the current message isn't saved yet); if they ever differ, the result stays truthful (the unread-scan notice or `files_partial`), but adding `.eq("kind","text")` would keep them aligned.
- No route test for the new `lastQuestion` 500 (`load_failed`, nothing saved or charged). The path mirrors the other `load_failed` returns before the lease; one test would pin it.
- Round 1's suggestions are done (cross-reference comment at `materialFor`; picture-page cost in the PR description and handoff; D6 result and the "Final exam" keyword match recorded).

#### Checklist status

| Item | Status | Evidence |
|---|---|---|
| 1 Offered where it makes sense | Met | `courseOnlyListed`; quiz chat reads off (GET, screen); tester round 2 |
| 2 Exclusive with search | Met | Unchanged since round 1; tester round 2 both orders |
| 3 Saved with the chat | Met | Route test "problem 2"; tester's component test unedited; tester round 2 in the browser |
| 4 One AI, adaptive on/off | Met | Unchanged; `it.each(["off","on"])` and follow-up/Continue tests pass |
| 5 Refused before anything saved/charged | Met | Round 0 refusal tests pass; new 500 and 503 paths before the lease (code read; 503 tested) |
| 6 Ownership | Met | Unchanged; `lastQuestion` runs after the owner check, on the RLS client; tester round 2 with B's IDs |
| 7 Right AI named before sending | Met | Problems 1 and 4 fixed; preview and POST share `choiceFiles`; scans AI on the line; follow-up uses the shared rule |
| 8 Says so when not covered; D5 | Met in code, live answer unverified | Unchanged since round 1 |
| 9 Truthful `[S#]` | Met | Named scan page cited `[S1] … p. 1`/`p. 2` in tests and in the browser (round 2) |
| 10 Honest about partial reading | Met | Problem 3 fixed; `course_scan_unread`; no wrong "fewer pages" note |
| 11 Reserve → call → reconcile | Met | No new paid call; round 0 reserve/settle test passes |
| 12 Stop, failure, incomplete | Met | Unchanged; tester round 2 re-ran errors, offline, Stop, timeout |
| 13 Plain, files, quiz unchanged | Met | Excluded paths empty; `material.ts` refactor behaviour-identical; no `main` test edited; all pass |
| 14 No student content in logs | Met | No `console.`/`trackEvent(` added; error bodies carry codes only |
| 15 Phone and desktop | Met | Tester round 2: contrast 9.29/9.98, no sideways scroll, 44px ×, longer line wraps on phone |
| 16 Tests | Met | 36 route cases, 15 component cases, 3 follow-up cases; the `lastQuestion` 500 untested (suggestion) |
| 17 Scope and size | Met | See Scope |
| 18 No migration, payments off, config | Met | `supabase/`, `config/` not in the diff |
| 19 Checks pass | Met | All four pass (above) |
| 20 Tester report, no open bugs | **Pending** | Bug 5 fixed in code and by its test; browser retest at `6c8a512` running concurrently |
| 21 Second-model review | **Not done yet** | Required before the PR is marked ready; record it here |
| 22 Docs | Met, two stale handoff lines | `docs/ORBIT_MODE.md` and PR description accurate; see "PR description and handoff accuracy" |

#### Safeguards

- Server-side secrets: met. No student content in logs: met.
- Ownership and RLS: met (owner filters on every new query; `lastQuestion` after the owner check).
- Reserve → call → reconcile: met; no new paid call; every refusal, the new 500 and the 503 come before the lease and any charge.
- No silent model substitution: met.
- No silent drops: met (`web` refused; unread scan and partial reading said to the AI and the student).
- Truthful disclosures: met (the line names the AI that reads what is sent, plus the scan AI).
- Payments disabled; config in `config/`: met. `lib/orbit/direct-context.ts` untouched while #143 is open: met.

#### HUMAN REVIEW REQUIRED

This PASS does not replace human review. This PR is `needs-human`:
- `app/api/orbit/route.ts` (paid-call routing for course-only turns, which AI reads course files including named scans and follow-ups, course ownership, GET and preview) — **HUMAN REVIEW REQUIRED**
- `lib/chat/turn.ts` (shared billable engine: D5 line; Orbit-only unread-scan note and notice, course-only partial notices, `pagesRead` only for page readers) — **HUMAN REVIEW REQUIRED**
- `lib/chat/material.ts` (shared material code used by the four chats; follow-up rule exported, behaviour unchanged) — **HUMAN REVIEW REQUIRED**
- `lib/chat/context.ts` (shared prompt, also used by the four chats) — **HUMAN REVIEW REQUIRED**
- Plus the second-model review of the paid-call routing (item 21) before the PR is marked ready.

### Round 3 — December 21, 2026, commit `197ec6e`

**Verdict: PASS, conditional** on (a) the concurrent student retest at `197ec6e` confirming bug 6 is fixed in the browser with no new open bug, and (b) the concurrent second-model re-check of `197ec6e` finding no defect. **HUMAN REVIEW REQUIRED stands** (end of this round); this PR ends with `needs-human`, never auto-merge.

Inputs: `git log origin/main..HEAD` (`b3cfc5e` review round 2, `adb5107` tester round 3, `197ec6e` fix round 3); `git show 197ec6e`; tester round 3 report (bug 6: "and page 2 again?" after "and page 1?" lost the scan and went to Grok); second-model review PASS (no defects; nits recorded in the handoff). `git fetch origin`: `origin/main` is still `25fa649` (has not moved), so the branch needs no rebase.

#### Checks (run by the reviewer through `safe-env.sh`: live models off, no live keys; no paid call)

- `npm run lint`: pass (exit 0, no warnings printed)
- `npm run typecheck`: pass (exit 0)
- `npm test`: pass, 209 files, 2,458 tests, 0 failing (includes the tester's round 3 case, unedited)
- `npm run build`: pass (compiled successfully)

#### Scope

`git diff --stat origin/main...HEAD`: 16 files, the same set as round 2; `197ec6e` adds no file. It changes `app/api/orbit/route.ts`, `lib/chat/material.ts`, `lib/chat/turn.ts`, two test files (appended only), the handoff and the PR description. No harness, screenshot, log, config or dependency. No test from `main` edited (`git diff --name-status 25fa649 HEAD` shows no modified test file; `lib/chat` and `app/api/chat` tests untouched). The tester's round 3 block in `course-only-route.test.ts` is unedited (the fix only appends). Met.

#### Fix round 3 findings

- **Route and engine agree.** Both use `followUpReference` (`lib/chat/material.ts`). The route's `earlierQuestions` (`app/api/orbit/route.ts`) reads the newest 20 user rows, owner-scoped (`conversation_id` + `user_id`, RLS client, after the conversation owner check), filters them like the engine's history (`kind === "text"`, `status !== "error"`, content or attachments; `lib/chat/turn.ts:241-243`) and keeps 3. The engine passes `rows` user rows minus the current one, newest first, 3 (`lib/chat/turn.ts:283`). The route reads before the current message is saved, the engine after, so both see the same earlier questions. Tool turns are never retry or edit, so the current question can't appear in the route's list. They could only differ if more than 17 of the newest 20 user rows were failed or empty; then the route sees fewer and the result stays truthful (Grok plus `course_scan_unread`, never a page reader that reads nothing).
- **Four chats' behaviour change: acceptable.** One follow-up behaves exactly as before: the chain is just the previous question, the pages come from it, and the search query is still "previous + question" (also when the follow-up names a file). Only a second or third follow-up in a row changes: it now finds the file named at the start of its chain (before, it found no file and used the previous follow-up's pages against every file). Wrong-file risk is low: the chain only walks follow-ups (`isFollowUp`), stops at the first question that isn't one, stops at the nearest question that names a file, and is capped at 3. Pages come from the nearest question in the chain that gave some, or from this question if it names pages. The search query grows by at most 3 short questions. Attachment-only rows have `""` content, which ends the chain (no crash). No new provider call.
- **Bounds as code constants: acceptable.** `FOLLOW_UP_LOOKBACK = 3` and `EARLIER_ROWS = 20` are algorithm bounds, not model IDs, prices, allowances or feature flags, so `config/` isn't required (the updater's decision is recorded in the handoff).
- **Paid-call safety: met.** The new read runs only when the course has a scan and the message is a follow-up, before claim, insert and reserve. On failure it returns 500 `load_failed` (new test: nothing saved, claimed or reserved, no model call). No new paid call; reserve → call → reconcile unchanged.
- **Ownership: met.** The read adds `.eq("user_id", userId)` on top of the earlier conversation owner check and RLS.
- **Tests: met.** 3 helper cases (chain reaches the file; cap at 3; a non-follow-up ends the chain) and 2 route cases (third question in the chain reads page 2 as `[S1]` on Claude; the read failing returns 500 with nothing done). The tester's bug 6 case passes unedited.
- **Round 2 suggestions: both done** (engine row filters on the route read; a route test for the read failing).
- **Docs: accurate.** The handoff and PR description describe the chain, the cap, the 20-row read, the second-model PASS and its nits, and the remaining unverified items. "After that the student is told to ask about the file by name" matches the `course_scan_unread` notice text (`components/orbit-chat.tsx:256`) and the AI note (`lib/chat/turn.ts:467`). The PR description now says the follow-up rule applies to the four chats too. No "fix/close/resolve #" keyword in the commits, handoff or PR description; commits say "Part of #146".

#### Suggestions (not blocking)

- `lib/chat/material.ts:58` keeps `previousQuestion` in `gatherMaterial`'s options, but no caller passes it now. It could be removed in a later cleanup; keeping it is harmless.
- `lib/chat/turn.ts:342` (web search query) still reads only the previous question for a follow-up. Unchanged behaviour and outside this PR's routing; note it if search follow-ups come up.

#### Checklist status (changes since round 2)

| Item | Status | Evidence |
|---|---|---|
| 7 Right AI named before sending | Met | Bug 6 fixed: the chain resolves in the route and the engine with the same helper and rows |
| 9 Truthful `[S#]` | Met | Third question in the chain cites `[S1] synthetic-syllabus-scan.pdf, p. 2` (new route test) |
| 13 Plain, files, quiz unchanged | Met, with an intended change | Four chats get the bounded chain (above); a single follow-up is identical; every `main` test passes unedited |
| 16 Tests | Met | 39 route cases, 6 follow-up cases, 15 component cases; the 500 read failure now tested |
| 19 Checks pass | Met | All four pass (above) |
| 20 Tester report, no open bugs | **Pending** | Bug 5 confirmed fixed (tester round 3); bug 6 fixed in code and by its test; browser retest at `197ec6e` running concurrently |
| 21 Second-model review | Met at `6c8a512`; re-check of `197ec6e` **pending** | PASS, no defects (recorded in the handoff and PR description); re-check running concurrently |
| 22 Docs | Met | Round 2's two stale handoff lines are updated |

All other items stay as in round 2 (met).

#### Safeguards

- Server-side secrets: met. No student content in logs: met (no `console.` or `trackEvent(` added; the 500 body is a code only).
- Ownership and RLS: met (the new read is owner-scoped and after the owner check).
- Reserve → call → reconcile: met; no new paid call; the new read and its 500 come before the lease and any charge.
- No silent model substitution or dropped history: met (a chain past the cap gets Grok and says the scan wasn't read).
- Truthful citations: met. Payments disabled; config in `config/`: met (no `config/` or `supabase/` change).

#### HUMAN REVIEW REQUIRED

This PASS does not replace human review. This PR is `needs-human`:
- `app/api/orbit/route.ts` (paid-call routing for course-only turns, including follow-up chains choosing a page reader) — **HUMAN REVIEW REQUIRED**
- `lib/chat/turn.ts` (shared billable engine; now passes earlier questions to `gatherMaterial` for all chats) — **HUMAN REVIEW REQUIRED**
- `lib/chat/material.ts` (shared material code used by the four chats; follow-up chain up to 3 questions) — **HUMAN REVIEW REQUIRED**
- `lib/chat/context.ts` (shared prompt, also used by the four chats) — **HUMAN REVIEW REQUIRED**
