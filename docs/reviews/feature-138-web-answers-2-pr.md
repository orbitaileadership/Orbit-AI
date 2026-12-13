Part of #138

## What students can now do

After an answer that used web search, students see a short **Related** list under the answer with up to 3 follow-up questions. Clicking one asks it straight away, in the same chat and with the same model. It doesn't touch anything they were typing, any files they had attached, or image mode. The questions come from the same answer, so there is no extra AI call and no extra cost. Answers without web search look exactly as before.

## What changed

**Follow-up questions in the reply**
- `lib/chat/context.ts`: when web results are sent to the model (and not in voice conversations), one instruction asks for exactly 3 short follow-up questions at the end of the reply, in a hidden line `[[related: Q1 | Q2 | Q3]]`. Prompts without web results are unchanged.
- `lib/chat/related.ts` (new): reads and hides that line.
  - A line split over several lines is accepted, and so is one question per line.
  - Citations, Markdown, bullets, links, HTML, duplicates and over-long questions are cleaned out or dropped. At most 3 questions are kept.
  - A half-written line is hidden while the answer streams.
  - Code examples are never touched.
  - Leftover bullets or "Related:" labels on the marker's line are removed with it.

**Hidden everywhere text is read**
- The rendered answer (`components/markdown.tsx`, `components/answer-text.tsx`).
- Copy, read-aloud and every export (`lib/export/export.ts`).
- Voice mode (`components/voice-mode.tsx`).
- Ordering of the Sources row cards (`components/web-sources.tsx`).
- The chat history sent to any model, long-chat summaries and retrieval (`app/api/chat/route.ts`, history rows only).

**Saving** (`app/api/chat/route.ts`)
- The questions are kept with the answer as one tidy hidden line, so the list is still there after a reload (no database change).
- Only completed web answers keep it. Cut-off, stopped, failed, voice and non-web answers don't.
- Memories (`[[remember: …]]`), quiz scoring and citation checks work as before.
- No budget, search, provider or model-choice code changed.

**The list** (`components/related-questions.tsx`, `app/chat/chat-app.tsx`)
- A "Related" section under completed answers. Each question is a plain-text button.
- While a reply is running, the buttons are dimmed and do nothing, but keyboard focus stays on them.
- `send()` gained a `related` option. It sends the question as text, skips image mode, attaches no pending files or @mentions, and keeps the composer draft.

**Tests**
- New: `lib/chat/related.test.ts`, `lib/chat/related-tester.test.ts` (tester), `components/related-questions.test.tsx`.
- Additions in `lib/chat/context.test.ts`, `components/markdown.test.tsx`, `lib/export/export.test.ts`, `lib/voice/voice.test.ts` and `app/api/chat/route.test.ts`.
- No existing assertion changed.

## How it was tested

- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test` with `TAVILY_API_KEY` unset: 146 files, 1526 tests passed. With the key exported in the shell, 4 older chat-route tests fail for an unrelated reason; this is noted in the handoff.
- `npm run build`: pass
- Unit and route tests prove:
  - the hidden line never shows while streaming, at every 1-character split and in random chunks, including the multi-line form;
  - it never appears in copy, exports or speech;
  - it is never sent back to a model, whether the same or a switched one, nor to the summary;
  - code examples are saved unchanged;
  - a web answer still makes exactly one model call, with one chat reservation, one search reservation and the same output limit.
- **Student-tester**, phone 375×812 and desktop 1280×800 (synthetic replies, `LIVE_MODELS` off, using a harness built from the real components and CSS):
  - Round 1 found 4 bugs, all fixed: a marker split over lines, markers inside code, leftover bullets and labels, and no visible disabled state.
  - Round 2 found 1 bug, fixed: one question per line.
  - No horizontal scroll at 375 px. Buttons are at least 36 px tall. Contrast was at least 6.26:1 in 10 theme and mode combinations.
  - The PR 1 Sources row and chips are unchanged. Signed-out requests return 401.
  - Report: `docs/reviews/feature-138-web-answers-2-tester.md`.

## Reviewer verdict

PASS (round 2, commit b3643b8). Review: `docs/reviews/feature-138-web-answers-2.md`.

## Human review required

None. The change touches no auth, signup, billing, `config/economics.ts`, migrations or paid calls. In `app/api/chat/route.ts` only the history rows and the save step changed. No reservation, settlement, search or provider line changed.

## Decisions to know about

- A misspelled marker such as `[[relatd: …]]` is shown as written rather than guessed at. This is a deliberate deviation from checklist item 4, for Noah to overrule.
- Follow-up turns that reuse an earlier search also get questions.
- More detail is in `docs/handoffs/2026-12-12-web-answers.md` and on the issue.

## Not verified yet

- Not checked in the signed-in chat with real replies: the only database is shared, so the tester used a harness.
- How often live models follow the format is unknown, because live tests were not allowed.
- Next step: after deploy, Noah checks one real web-search reply on phone and desktop: the list shows, a click sends, and copy and export are clean.

## Rollback

Revert this PR's squash commit. There is no data to undo. Saved replies made in the meantime would then show their hidden line as text. To avoid that, revert only the list component and the prompt line and keep the hider.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
