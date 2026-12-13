# Feature #138 review: web-search answer page, PR 2 of 2: "Related" follow-up questions

Branch: `feature/138-web-answers-2` · Issue: [#138](https://github.com/orbitaileadership/Orbit-AI/issues/138) · Base: `452f57f` (main, includes PR 1 #139) · Risk: **safe** (prompt text, a pure parser/hider, display, tests), unless the diff touches a "Needs a human" path. Live model tests: **not allowed**.

Note: issue #138 currently shows as CLOSED although the PR 2 box is unticked. The feature session should reopen it (or confirm with Noah) so the PR's `Part of #138` line and the box tick land on an open issue.

## Goal

P1: after a web-search answer, a student sees three short follow-up questions under the answer and can ask one with a single click. The questions come from the same model reply, with no extra call and no new cost logic. The hidden marker that carries them must never reach the student's view, copy, export, read-aloud, voice mode, or the history sent to any model. Engineering acceptance: Noah. Product acceptance: Jake.

## Where the code is today (for the updater)

- **Web system text:** `lib/chat/context.ts` `systemPrompt()` ends with `if (o.web) { … <web_results> … }` (lines ~145-153). `o.web` is `webBlock` from `app/api/chat/route.ts:306-309`. It is set for a fresh search **and** when an earlier search is reused on a follow-up turn (`route.ts:263`, `previousWeb`). `o.voice` is set for voice conversations.
- **Existing marker pattern:** `lib/chat/quiz.ts` (`MARKER`, `parseQuiz`, `hideQuizMarkers` with its trailing half-marker regex) and `lib/profile/personal.ts:79-99` (`parseRemember`, `hideRememberMarkers`). Tests: `lib/chat/quiz.test.ts:32-33` and `lib/profile/personal.test.ts:37-38`. **Difference:** quiz and remember markers are removed by the server before saving (`route.ts:542-556`). The Related marker is **kept** in the saved `messages.content` (issue assumption: no migration). So every reader of saved content must hide it, not only streaming.
- **Places that hide the existing markers today (all need the new hider too):**
  - `components/markdown.tsx:27` `prepareMarkdown()`: the rendered answer, streaming and saved.
  - `components/answer-text.tsx:34` `AnswerText`: not used by a page, but keep it consistent.
  - `lib/export/export.ts:30` `cleanAnswer()`: this feeds copy (`chat-app.tsx:1748`), read-aloud (`SpeakButton`, `chat-app.tsx:1749`), single-answer and whole-chat exports (`answerMarkdown`, `chatMarkdown`, `toPlainText`), tables/flashcard extraction (`chat-app.tsx:279-280`) and `lib/export/office.ts`.
- **Places that read raw content and hide nothing today (must be covered):**
  - `components/voice-mode.tsx:72-75, 263`: `nextSpeakable(r.content, …)` and `spokenText(reply.content)` speak raw streaming content. `lib/voice/speaker.ts:11` only holds back an unfinished `[[`; a finished marker would be spoken.
  - `components/web-sources.tsx:120` `WebSourcesRow({ text: m.content })`: card order. Harmless if questions never contain `[W#]`, but pass hidden text or make sure the parser drops citation tags from questions.
  - `app/api/chat/route.ts:195` `history = rows.map(m => ({ role, content: m.content }))`. This one array feeds the provider turns (`ctx.turns` → `turns`), the long-chat summary (`droppedRows` → `updateSummary`, `route.ts:379-391`), retrieval sources (`route.ts:396-399`), `usageContext`, and `mockStream`. Stripping the marker where `rows`/`history` are built covers all of them. Do **not** edit `lib/chat/summary.ts` billing code; strip before it is called.
  - Tool runs: `priorText = reply.content` (`route.ts:157`) and `run.steps[].text` (`lib/chat/tool-context.ts`). Only matters if a marker shows up mid-run; the end-of-reply marker is the normal case.
- **Saving:** `route.ts:546-556` runs `parseStudyCards` → `parseRemember` → `parseQuiz` → `normalizeQuizOutput` → `stripInventedCitations` → `citedSources` on the final text. The Related marker must survive this chain intact (or be re-attached in canonical form). `done` sends `content: savedText` (`route.ts:581`), which the client stores as `m.content` (`chat-app.tsx:896`).
- **Chat titles:** set from the student's first message (`route.ts:108`, `content.slice(0, 60)`); there is no AI title. A clicked Related question becomes the title only if it starts a chat (it can't, because it is always sent inside an existing chat). The marker can't reach titles today. The checklist still asks for a test that a title is never built from assistant text.
- **Send path:** `app/chat/chat-app.tsx:776` `send(text, retry, opts)`. It always clears the composer (`setInput("")`, `setMentions([])`), attaches every ready pending upload (`ready.map(...)`), and goes to `sendImage()` when `imageMode` is on (`chat-app.tsx:807`). It returns early while a run is active or the chat is archived. The web flag comes from `chatSettings.web` (`chat-app.tsx:843`), so a clicked question follows the same search rules as a typed one.
- **Reply render:** `chat-app.tsx:1719-1757`: `WebSourcesRow` → `Markdown` → partial/"Continue reply" → `SourceList` (files) → memory note → action row (copy, speak, export, regenerate). The Related list belongs under the answer, near the action row.
- **Orbit Mode** (`app/api/orbit/route.ts`, `components/orbit-chat.tsx`) uses separate `orbit_mode` conversations with no web search (`route.ts:101` rejects them). It is out of scope and must stay unchanged.
- **Tests:** vitest, `node` environment, `renderToStaticMarkup` (see `components/web-sources.test.tsx`). No jsdom or Testing Library, and none may be added. Route tests mock providers in `app/api/chat/route.test.ts` (`describe("web search")` at line 664 stubs `TAVILY_API_KEY` and `fetch`). `npm test` must pass with `TAVILY_API_KEY` **unset** in the shell (see the PR 1 handoff note).

## In scope

- `lib/chat/context.ts`: one added instruction inside the existing `if (o.web)` block (skipped when `o.voice`; see item 2).
- A pure helper module, for example `lib/chat/related.ts`: marker constant, `parseRelated(text)` → `{ clean, questions }`, `hideRelatedMarkers(text)` (with half-marker handling at the end). Small exported caps (3 questions, max characters per question) live next to it as UI constants, not cost settings.
- Calls to the hider at every place listed above: `components/markdown.tsx`, `components/answer-text.tsx`, `lib/export/export.ts` (`cleanAnswer`), `components/voice-mode.tsx`, the `WebSourcesRow` text in `chat-app.tsx` if needed, and `app/api/chat/route.ts` history building (plus tool-run text if touched). `route.ts` may also canonicalise the marker in the saved text. It may not touch reservation, settlement, search or model selection lines.
- A small "Related" component (new file under `components/` or in `components/web-sources.tsx`) and its render in `app/chat/chat-app.tsx`, plus a narrow change to `send()` if one is needed (see items 13-14).
- `app/globals.css`: existing tokens only, if needed.
- Tests: `lib/chat/related.test.ts` (or similar), additions to `components/markdown.test.tsx`, `lib/export/export.test.ts`, `lib/voice/*.test.ts`, `lib/chat/context.test.ts`, `app/api/chat/route.test.ts`, and a component markup test. Existing assertions must not change.
- Optional, demo only: `mockStream` in `route.ts` may append a fixed synthetic marker **only when web results are present**, so the tester can see the list without paid calls. If added, it must be covered by a route test and must not change any non-web demo reply.
- Docs: this review, tester report `docs/reviews/feature-138-web-answers-2-tester.md`, PR description `docs/reviews/feature-138-web-answers-2-pr.md`, and the existing feature handoff `docs/handoffs/2026-12-12-web-answers.md` (updated, not a new file).

## Out of scope

- `lib/billing/**`, `config/economics.ts`, `config/search.ts`, search limits, Tavily calls, `lib/providers/**`, `config/models.ts`, output caps (`maxOutputFor`), reservation maths. No extra model call of any kind.
- Course-file `[S#]` chips, the "From your files" list, and PR 1's Sources row and chip behaviour (no visual change).
- Orbit Mode, voice-mode layout, image generation, page previews, favicons.
- New dependencies, migrations, new DB columns. `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`.
- Perplexity's wording, look or layout beyond the plain heading "Related".

## Done checklist

"Tester" means the student-tester's report at 375×812 and 1280×800 with a synthetic account and `LIVE_MODELS` off, using synthetic saved web replies that contain the marker (seeded messages, a harness built from the real components, or the optional demo marker; the report says which). "Unit test" means a vitest case.

### Prompt and cost

1. **Instruction only with web results.** `systemPrompt({ web })` includes one instruction asking for exactly 3 short follow-up questions at the very end, inside the fixed marker, written as the student would ask them, with no citations or links. `systemPrompt()` without `web` contains no mention of the marker. Course material, quiz, explain, hints and plain chat prompts are otherwise byte-for-byte unchanged. Proof: `lib/chat/context.test.ts` cases with and without `web`, and an equality check on a no-web prompt against the current output.
2. **Not in voice conversations.** With `voice: true` and `web` set, the instruction is left out, so spoken replies stay short. The hider still runs on voice replies (item 9). Proof: unit test. If the updater decides otherwise, the reason goes in the handoff and the item becomes "spoken text never includes questions or marker", proven by test.
3. **One model call, same accounting.** In mocked `app/api/chat/route.test.ts`, a web-search turn makes exactly one provider `stream` call and one chat `reserve` and one `settle`, the same as before (plus the existing single search reserve). The `maxOutput` passed to the adapter equals what main computes for the same input. `git diff main...HEAD -- lib/billing config/economics.ts config/search.ts lib/providers config/models.ts` is empty. Proof: route test, and diff inspection by the reviewer.

### Parsing

4. **Marker format and parser.** One fixed, documented marker (for example `[[related: Q1 | Q2 | Q3]]`, or a block form, chosen by the updater and named in the handoff). `parseRelated(text)` returns the text without the marker and the list of questions. Proof: unit tests for:
   - exactly 3 questions → 3, in order;
   - missing marker → `[]` and the text unchanged;
   - malformed marker (no closing `]]`, empty body, wrong keyword, nested `[[`) → `[]`, no throw, and the visible text never shows marker syntax;
   - fewer than 3 (1 or 2) → those questions, valid ones only;
   - more than 3 → at most the first 3 valid;
   - blank, duplicate (case-insensitive), over-long (more than the documented cap) or link/HTML-only entries dropped;
   - `[W#]`/`[S#]` tags, Markdown and surrounding quotes or bullets stripped from questions;
   - two markers → only one list is used (document which) and both are hidden.
5. **Hidden while streaming, including split chunks.** `hideRelatedMarkers` removes a complete marker and any unfinished prefix at the end of the text (`[`, `[[`, `[[r`, `[[related`, `[[related: Q1 | Q`…). Feeding a full reply in every possible 1-character and random chunking and checking each accumulated prefix shows **no** marker characters in the rendered/visible text at any step, and the final text matches `parseRelated().clean`. It does not eat ordinary text such as `[[1, 2], [3, 4]]` in a code block or a sentence ending in `[`, except as an unfinished trailing marker while streaming. Proof: unit tests with a chunk-splitting loop.
6. **Partial and cut-off replies.** A saved reply whose status is `partial` (output limit) and that ends inside an unfinished marker shows no marker text and no Related list. "Continue reply" keeps working. Proof: unit test of the hider on final text, plus the tester checking one partial reply.

### Hidden everywhere

7. **Rendered answer.** `<Markdown text={reply with marker}>` produces markup with none of the marker text or questions inline, for both `final` true and false, with and without sources. `[W#]` chips and `[S#]` chips still render. Proof: `components/markdown.test.tsx` additions.
8. **Copy and export.** `cleanAnswer()`, `answerMarkdown()`, `chatMarkdown()`, `toPlainText(...)` and the CSV/flashcard extraction from a reply with the marker contain no marker text and no Related questions. Exports match the same reply without the marker. Proof: `lib/export/export.test.ts` additions. Tester copies one web answer and checks the clipboard text.
9. **Read-aloud and voice mode.** `SpeakButton` input (via `cleanAnswer`) and voice mode (`components/voice-mode.tsx`: the `nextSpeakable` pieces and `spokenText` answer) never contain the marker or the questions, including while streaming with the marker split across chunks. Proof: unit test on whatever pure function voice mode now uses (for example `spokenText(hideRelatedMarkers(...))` or `nextSpeakable` on hidden text). Tester presses Speak on one web answer.
10. **History sent to any model, summaries, retrieval.** When the conversation holds an earlier assistant reply with the marker, the next `/api/chat` request sends that turn to the provider without the marker or the questions. The same holds for a different provider/model on the next turn, for the text passed to `updateSummary` when old turns are folded, and for retrieval sources. Other history is unchanged (no dropped turns, no other edits). Proof: route test that seeds a reply with the marker and inspects `state.lastArgs.history` on the next turn (same model and a switched model); a test or clear code path showing summary/retrieval inputs come from the stripped rows.
11. **Saved text and titles.** The saved `messages.content` of a completed web reply keeps one valid marker (so the list survives a reload), after `stripInventedCitations`, `parseRemember` and quiz-mode processing. A `[[remember: …]]` in the same reply is still saved as memory and removed. The conversation title is never derived from assistant text. Proof: route test checking the saved content and parsed questions and the memory still saved; existing title tests pass.

### Related list

12. **Shown under web answers.** A completed text reply whose content holds a valid marker shows a "Related" section under the answer (after the files list/notes, near the action row) with up to 3 questions. It is a labelled region or list (heading "Related" or `aria-label`), and each question is a `<button type="button">` with the full question as its accessible name. Questions render as plain text (React-escaped, no Markdown, no links, no HTML). Proof: component markup test; tester at both sizes.
13. **Not shown when it shouldn't be.** No Related section for: replies without the marker (old replies, non-web replies), a missing or malformed marker, a `streaming` reply (it appears only after `done`), `error` replies, image replies, the study-widget error text, or Orbit Mode. No errors in the console. Proof: markup tests for each data case; tester checks an old saved web reply from PR 1 and a non-web reply.
14. **Click sends it immediately, same chat and model.** Clicking (or Enter/Space on) a question sends exactly that text as the next student message in the same conversation, with the current model and the chat's current web/course-only/mode settings, through `send()`. The student's bubble shows the question, and a new reply streams. Proof: tester at both sizes, plus a route or unit test on the request body if `send()` gains a parameter.
15. **Safe click behaviour.** While a reply is streaming, or the chat is archived, Related buttons are disabled (or clicks do nothing, visibly) and nothing is queued. A click never starts image generation, even with image mode on: it sends a text message, or the buttons are disabled in image mode. It never wipes a draft the student has typed in the composer, and never attaches pending uploads or `@mentions` the student didn't send with it. The chosen behaviour (for example `send(q, false, { related: true })` keeping input, pending files and mentions, and skipping image mode) is in the handoff. Proof: tester (type a draft, attach a file, turn on image mode, then click a question); unit test if the logic is pulled into a pure helper.
16. **Old web replies.** Questions under an older web reply in the thread still send as a new message at the end of the chat (not a regenerate or edit). Proof: tester.

### Visual and accessibility

17. **Tokens, contrast, layout.** Only `app/globals.css` tokens and existing classes; no hex or arbitrary colour values in the diff. Heading and question text meet 4.5:1 in default light and dark and in each provider theme, light and dark (use `ink`/`ink-muted`, not `ink-subtle`). Buttons have visible focus and are at least 24 px tall. Long questions wrap and don't truncate the meaning. At 375 px there is no horizontal page scroll (`document.documentElement.scrollWidth <= 375`) with 3 long questions. Proof: diff inspection; tester reports measured contrast for at least default light/dark and one provider light theme, plus the scrollWidth check.
18. **Keyboard.** Tab reaches each question in order after the answer, and Enter/Space sends it. Focus is not lost or trapped after sending (it moves to the new message or stays sensible). Proof: tester, keyboard only on desktop.
19. **No regressions to PR 1 or the reply chrome.** The Sources row, citation chips and popovers, "From your files", the action row (copy, speak, export, regenerate), "Memory updated", partial/"Continue reply" and error/"Try again" states still render in place at both sizes. Proof: existing tests unchanged and passing; tester.

### Access and data

20. **Signed out and other students.** No route, auth or query changes. Signed-out `/api/chat` still returns 401, and another student's conversation id still can't be loaded or continued. Clicking a question in a chat only posts to that chat's own id. Proof: existing route tests pass; tester makes one signed-out request.

### Docs and checks

21. **Handoff, tester report, PR description.** `docs/handoffs/2026-12-12-web-answers.md` is updated for PR 2 (marker format, voice decision, click behaviour, any demo marker). `docs/reviews/feature-138-web-answers-2-tester.md` and `docs/reviews/feature-138-web-answers-2-pr.md` exist, and the PR says `Part of #138`. Decisions are also posted as an issue comment. `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` are not edited (the handoff's "Next action" may suggest a CURRENT_STATE note). Proof: diff inspection.
22. **Checks.** `npm run lint`, `npm run typecheck`, `npm test` (with `TAVILY_API_KEY` unset) and `npm run build` pass. Proof: the reviewer re-runs them and pastes the results.
23. **Scope.** `git diff --stat main...HEAD` shows only files listed under In scope. No dependency or lockfile change, no migration, no screenshots, scripts, harnesses, logs, `.env*` or stray AGENTS.md block. Proof: reviewer.

## Safeguards that apply (AGENTS.md)

- **Server-side secrets:** nothing new on the client. No keys in tests or docs; tests stub `TAVILY_API_KEY` locally only.
- **No student message content in logs:** no logging of questions, replies or markers is added. Tests and the tester use synthetic text only.
- **Ownership and RLS:** no route or query changes beyond stripping text in memory. Item 20.
- **Reserve → call → reconcile:** unchanged; no added billable call; follow-ups fit in the same reply's existing reservation and output cap (item 3).
- **No silent model substitution or dropped history:** a clicked question uses the current model. Stripping the marker removes only the marker from history, never a turn (item 10).
- **Truthful citations and complete-response states:** questions carry no citations or links. A partial reply never shows a Related list as if it were complete (items 6, 13). `stripInventedCitations` still runs on the answer.
- **Prompt-injection hygiene:** questions come from model output shaped by web pages, so they render as plain text only, length-capped, and sent only when the student clicks (item 12, 15).
- **Payments disabled:** not touched.
- **Config in `config/`:** no new model, price, limit or flag. The 3-question and length caps are UI parsing constants next to the parser. If the updater adds a flag to turn the feature off, it goes in `config/`.
- **Live model calls:** not allowed; `LIVE_MODELS` stays off.

## Human review needed

- None expected. The planned diff touches no `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts`, `supabase/migrations`, and makes no live paid calls. `app/api/chat/route.ts` is touched only to strip text from history (and optionally to keep the marker on save or add a demo-only marker). If the diff changes any reservation, settlement, search or provider line in that file, or touches any path above: **HUMAN REVIEW REQUIRED**.

## Rounds

<!-- Append one entry per round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-12 — commit 377cf31 (updater 6dd2fa3 + tester 377cf31)

**Verdict: CHANGES_REQUESTED**

**Risk stays safe.** The `app/api/chat/route.ts` diff has three parts:
- the rows used for history, summary and retrieval now go through `withoutRelated`;
- the save step parses and hides the marker before the existing study/remember/quiz/citation chain, then adds the canonical line again only when `status === "complete" && webBlock && !voice`;
- a `withoutRelated` helper.

No line that reserves, settles, searches, picks a provider or model, or sets output caps changed. `git diff origin/main...HEAD -- lib/billing config lib/providers lib/chat/summary.ts supabase lib/auth proxy.ts package.json package-lock.json` is empty. The route test proves one `stream` call, one chat reserve plus one search reserve, two settles, and the same `maxOutput` as before.

**Scope:** every file is in scope. Existing test files changed only their import lines; no assertion was removed. No harness, screenshot, log or dependency was committed. `lib/chat/related-tester.test.ts` (from the tester) stays and must pass.

Problems (most serious first):

1. **`lib/chat/related.ts:20-22` — a marker split over several lines leaks into the answer and into saved history.** Only the `[[related:` line is hidden. The student sees `What is chlorophyll? | … | Why?]]` in the answer, copy, export and read-aloud. `route.ts:550` saves it, so it also goes back to the next model. No Related list shows. Breaks items 4, 5, 7–10.
   - **Done looks like:**
     - a complete marker whose body runs over lines (up to a closing `]]`, with a sensible bound such as the end of the reply or a few hundred characters) is hidden and parsed as one;
     - an unclosed marker at the end of a final reply is hidden to the end of the text;
     - streaming still hides an open marker that has no `]]` yet;
     - `lib/chat/related-tester.test.ts` "several lines" passes unedited;
     - the chunk-splitting test covers a multi-line marker.
2. **`lib/chat/related.ts` with `components/markdown.tsx:28`, `lib/export/export.ts:32`, `app/api/chat/route.ts:550` and `route.ts` `withoutRelated` — `[[related: …]]` inside inline or fenced code is deleted.** This happens on render, copy and export, in history, and in the **saved text of every reply, web or not**. It is a silent change to answer content, and `parseRelated` also turns it into Related questions.
   - **Done looks like:**
     - `hideRelatedMarkers` and `parseRelated` skip code spans and fences, the same way `prepareMarkdown` already does for `[S#]`/`[W#]` (or only act on a marker outside code);
     - non-web replies' saved text is unchanged apart from real markers;
     - both "inside code" tests in `lib/chat/related-tester.test.ts` pass unedited;
     - a route test shows a code-block `[[related: …]]` saved unchanged.
3. **`lib/chat/related.ts` — lead-in and trailing debris around the marker is left behind.** With a marker on its own line:
   - `]].` leaves a stray `.`;
   - `- [[related: …]]` leaves an empty bullet;
   - `**Related:** [[related: …]]` leaves a bold "Related:" above the real heading.

   All of these show in the answer, copy and saved text.
   - **Done looks like:** a whole line holding only the marker plus a bullet, a short "Related"/"Follow-up" label and/or trailing punctuation is removed. A unit test covers each of the three forms.
4. **`components/related-questions.tsx:109-110` — `aria-disabled` questions look exactly like active ones while a reply streams.** On a phone, a tap looks broken (item 15 asks for a visible disabled state).
   - **Done looks like:**
     - a visible disabled style from existing tokens (for example `aria-disabled:opacity-60`, or a short "Available when the reply finishes" hint);
     - focus behaviour stays as it is;
     - the markup test asserts the disabled attribute and style class.

Suggestions (not blocking):

- **`components/related-questions.tsx:95` `relatedFor` (tester bug 4):** the server already drops markers from non-web replies, so this needs rows saved some other way. Adding `m.sources?.some(s => s.kind === "web")` would make the rule hold on the client too, but it would hide the list on follow-up turns that reuse an earlier search and cite nothing new. Only add it if it matches what `webBlock` saves, and say which in the handoff.
- **Wrong keyword `[[relatd: …]]` shown as written:** checklist item 4 says the visible text never shows marker syntax for a wrong keyword. Showing it is an honest failure mode, and hiding every `[[word: …]]` would eat real content. Either:
  - add the narrow rule the tester suggests (only on the last non-empty line, a keyword within edit distance 2 of `related`, at least one `|`, closing `]]`, outside code); or
  - keep the current behaviour and record it in the handoff as a deliberate deviation from item 4, for Noah to overrule.

  Either is acceptable.
- Tool-run text (`priorText`, `run.steps[].text`) isn't stripped. This is acceptable because the marker is end-of-reply only; mention it in the handoff.

Checklist status:

- **Met:**
  - Item 1: `context.test.ts` with and without web; a no-web prompt is unchanged.
  - Items 2, 3 and 11: route tests (canonical marker saved, memory still saved, nothing kept on non-web or cut-off replies).
  - Item 6: partial reply.
  - Items 12, 14, 16 and 18: markup test, plus the tester's click, tap, Enter and Space on old replies.
  - Item 15: no image mode, draft kept, no files or mentions, verified by reading the code. The visible part is problem 4.
  - Item 17: tester measured at least 6.26:1 in 10 theme combinations, buttons at least 36 px, scrollWidth 375.
  - Items 19, 20 and 23.
- **Not met:**
  - Items 4, 5, 7, 8, 9 and 10, for multi-line and code markers (problems 1–3).
  - Item 15's visible disabled state (problem 4).
  - Item 22: `npm test` fails 3 tests.
- **Pending:** item 21 (handoff update, PR description, issue comment) comes after PASS.
- **Not verifiable here:**
  - the real `send()` round trip and a reload in the signed-in chat (only the shared DB is available);
  - voice mode in the UI (covered by code and `lib/voice` tests);
  - how often live models split the marker over several lines (live tests not allowed).

Safeguards:

- **Not met yet:**
  - "no dropped or misrepresented history": problem 2 changes saved answer text inside code, and problem 1 sends junk back to the model.
  - "complete-response states": met.
- **Met:** secrets, logging, ownership, reserve → call → reconcile (unchanged), payments, `config/` and live calls.
- **Prompt-injection hygiene met:** questions are plain text, capped at 150 characters and 3 questions, links and HTML are dropped, and they are sent only on click.

Checks run by the reviewer on 377cf31:

- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `TAVILY_API_KEY= npm test`: 3 failed, 1506 passed (146 files). All 3 failures are in `lib/chat/related-tester.test.ts` (problems 1 and 2).
- `npm run build`: exit 0.

Human review: none required. No auth, signup, billing, `config/economics.ts`, migration or live paid call. The `route.ts` changes are text-only, as shown above.

### Round 2 — 2026-12-12 — commit 872e601 (updater 6159e24 and 872e601, tester b65f3ce)

**Verdict: PASS**

Round 1 fix list:

1. **Multi-line marker: fixed.** `lib/chat/related.ts` now uses `findMarkers`, which looks for a closing `]]` within `RELATED_MAX_BODY` (600 characters).
   - A marker that is still open at the end of the text is hidden to the end. An open marker in the middle of a long reply hides only the rest of its line.
   - The tester's "several lines" test passes unedited.
   - The tester streamed 1 and 2 characters at a time through a label line plus a multi-line marker, and no marker text leaked at any step.
2. **Markers inside code: fixed.** `maskCode` masks the same fenced and inline code spans that `prepareMarkdown` leaves alone.
   - Both "inside code" tester tests pass.
   - The new route test (`route.test.ts`, "marker text inside code…") shows the code saved and sent back to the model exactly as written. On a web reply, only the real marker is made canonical.
3. **Leftover text around the marker: fixed.** `widen` removes the marker's whole line when the rest of it is only a bullet, a heading mark, a short Related/Follow-up label, emphasis or punctuation. It also removes a label line directly above the marker.
   - Unit tests in `lib/chat/related.test.ts` cover these cases.
   - The tester confirmed that `## Related reading` with real content above the marker is kept.
4. **Disabled style: fixed.** `aria-disabled:opacity-75` is set and checked in `components/related-questions.test.tsx`.
   - The tester's 0.6-opacity measurements (about 2.6:1 in light themes) are now stale. WCAG 1.4.3 exempts inactive controls, and at 0.75 the dimmed text is more readable than what was measured.
- **Tester bug 5 (one bulleted question per line, no `|`): fixed in 872e601.** A body without any `|` is split on line breaks.
  - The tester's test passes unedited, and an updater unit test covers it.

Session decisions accepted. Each must be recorded in the handoff, and Noah may overrule:
- **`[[relatd: …]]` is shown as written.** This deliberately departs from item 4 ("visible text never shows marker syntax"). Hiding near-miss keywords would risk hiding real text.
- **`relatedFor` doesn't require web sources.** The server keeps a marker only when `webBlock` is set and the reply is complete and not a voice turn, which the route test "no marker is kept on a non-web reply…" proves.
- **Tool-round text isn't stripped** (`priorText`, `run.steps[].text`). Tool rounds are saved as partial and never keep a marker.

Not blocking, for the handoff's "Next action":
- **A literal `[[related:` in plain prose is still removed.** If it never closes within 600 characters of the end of a final reply, the text after it is hidden. This is rare, and code is safe. Consider limiting "hide to the end" to the trailing marker position if a real reply ever hits it.
- **A label line before the marker can flash during streaming.** If the model writes one (against the instruction), it shows while streaming and disappears when `[[` arrives. In voice mode it could already have been spoken. This is cosmetic.

Scope and risk:
- The round 2 diff touches only `lib/chat/related.ts`, `components/related-questions.tsx` and tests, plus `route.test.ts` (one new test) and the tester report.
- `app/api/chat/route.ts` is unchanged since round 1, and its round 1 changes are text handling only.
- `git diff origin/main...HEAD -- lib/billing config lib/providers lib/chat/summary.ts supabase lib/auth proxy.ts package.json package-lock.json` is empty.
- The change is safe.

Checklist:
- **Met:**
  - Items 1–3 (prompt only with web, not in voice, one call with unchanged accounting).
  - Items 4–5 (parser and streaming hider, including multi-line, code and per-line variants).
  - Item 6 (partial reply).
  - Items 7–11 (hidden in render, copy, export, read-aloud and voice, history, summary and retrieval; canonical marker saved and memory still saved).
  - Items 12–16 (list, when it shows, click sends, safe click with a visible disabled state, old replies).
  - Item 17 (contrast of at least 6.26 when enabled, buttons at least 36 px, `scrollWidth` 375).
  - Items 18–20, 22 and 23.
  - Item 4 has the wrong-keyword deviation noted above.
- **Pending:** item 21 (handoff update with the decisions above, PR description saying `Part of #138`, issue comment). The updater does this at Agent loop step 6. Also reopen issue #138 before the PR, as noted at the top of this file.
- **Not verifiable here:**
  - The real `send()` round trip in a signed-in `ChatApp`, and reloading a saved reply (only the shared database is available).
  - Voice mode and exports in the UI (covered by code and unit tests).
  - How often live models use each marker format (live tests not allowed).

Safeguards: all met.
- No secrets or logging added.
- Ownership is unchanged.
- Reserve → call → reconcile is unchanged.
- History drops only the marker, never turns or code.
- Partial replies show no list.
- Questions are plain text and capped.
- Payments and `config/` are not touched, and no live calls were made.

Checks run by the reviewer on 872e601:
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `TAVILY_API_KEY= npm test`: 146 files and 1526 tests passed.
- `npm run build`: exit 0.

Human review: none required. The diff has no auth, sign-up, billing, `config/economics.ts`, migrations or live paid calls. This is a safe change, so the updater turns on auto-merge after step 6.
