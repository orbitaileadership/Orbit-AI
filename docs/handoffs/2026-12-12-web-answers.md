# Task handoff: web-search answer page (feature #138)

- Date / owner: 2026-12-12 / Noah (engineering), Jake (product). Built by the feature session's updater, student-tester and reviewer subagents.
- Status:
  - PR 1 (Sources row and citation chips, #139): merged.
  - PR 2 (Related follow-up questions): reviewer PASS on `b3643b8`; opened with auto-merge.
  - Awaiting real-chat validation after deploy.
- Task and acceptance criteria: issue #138. Checklists: `docs/reviews/feature-138-web-answers-1.md` (PR 1, items 1-21) and `docs/reviews/feature-138-web-answers-2.md` (PR 2, items 1-23).
- Repository / branch / exact commit or PR: `orbitaileadership/Orbit-AI`.
  - PR 1: `feature/138-web-answers-1`, squash-merged as #139.
  - PR 2: `feature/138-web-answers-2`, reviewer PASS at `b3643b8`; the PR is listed on issue #138.
- Working tree: clean.

## What changed and why

**PR 1.** When a reply used web search:
- A "Sources" row of cards (letter badge, site, title) shows above the answer, with up to 4 cards, a "+N more" card and a "View all sources" list.
- `[W#]` markers are numbered chips that open a small card on hover, tap or keyboard (title, site, "Open page").
- Web sources left the pill list under the answer; "From your files" is unchanged.
- `.msg-in` now uses fill-mode `backwards`, so the fixed popover is placed against the screen.

**PR 2.** Under a completed web-search answer, a "Related" list shows up to 3 follow-up questions. Clicking one sends it as the next message in the same chat, with the same model. The questions come from the same model reply, with no extra call and no change to cost logic.

## Decisions and their approval source

All were made by the feature session under AGENTS.md "Decide, don't ask" and are also posted on issue #138.

### PR 1

- **Badge letter:** drop `www.`, the top-level domain and a common second-level label (`en.wikipedia.org` → W, `statcan.gc.ca` → S). No favicons, so no third-party requests.
- **Layout:** 4 cards plus "+N more" on both phone and desktop. The row swipes sideways on phone. "View all sources (N)" is always shown.
- **Popover:** it stays in the page as `hidden` and is not portalled (theme tokens live on `div[data-theme]`). It closes on Escape, an outside tap, or when focus leaves.
- **Links and order:** unsafe (non-http) URLs are never links. Cited sources come first, ignoring `[W#]` inside code.
- **`.msg-in`:** fill-mode changed from `both` to `backwards`. Orbit Mode replies get the same change; the animation looks the same.

### PR 2

**Marker format.** The marker is `[[related: Q1 | Q2 | Q3]]` at the very end of the reply. It is defined in `lib/chat/related.ts` along with the instruction text and UI caps: 3 questions, 150 characters each, a 600-character body.
- A body may span several lines up to `]]`. When the body has no `|`, it is split one question per line.
- Bullets, numbering, `[W#]`/`[S#]`, Markdown and quotes are stripped from questions.
- Dropped: blank or duplicate questions, questions over 150 characters, links, HTML.
- Only the last marker supplies questions; a garbled or unclosed one gives none.
- A line holding only the marker plus a bullet, a short "Related"/"Follow-up" label or punctuation is removed whole, and so is a label line just above it.
- Markers inside fenced or inline code are never touched.

**Saved and hidden.** The marker is kept in the saved `messages.content`, so no migration is needed and the list survives a reload. It is hidden everywhere text is read:
- the rendered answer (`prepareMarkdown`, `AnswerText`);
- copy, export, read-aloud and table/flashcard extraction (`cleanAnswer`);
- voice mode (`nextSpeakable`/`spokenText` input);
- Sources-row ordering;
- the chat route's history rows, which feed provider turns, the summary, retrieval and `usageContext`.

**When the instruction is sent.** It is added only inside the web-results block of the system text, and not in voice conversations. The server also never keeps a marker on a voice reply.

**Reused searches.** Follow-up turns that reuse an earlier search (`previousWeb`) also count as web turns, so they get the instruction and a Related list.

**What the server saves.** It reads the questions, runs the existing remember/quiz/citation steps on the text without the marker, and then adds one canonical marker. This happens only for `complete` replies with web results that are not voice replies. Partial, stopped, error, non-web and voice replies are saved without one.

**Wrong keyword.** `[[relatd: …]]` (or any other keyword) is shown as written. This is a deliberate deviation from checklist item 4, for Noah to overrule. Hiding look-alike keywords would also eat ordinary `[[…]]` text such as wiki links.

**`relatedFor` doesn't require web sources.** It shows questions for any `complete` text reply with a valid marker. Requiring a web source could hide the list on reused-search follow-ups that cite nothing new. The server-side rule above already limits saved markers to web turns.

**Tool runs.** Tool-run text (`priorText`, `run.steps[].text`) is not stripped. The marker comes only at the end of a reply, and a tool round is saved as `partial`, which never keeps a marker.

**Click behaviour.** `send(q, false, { related: true })` sends the question as text in the same chat, with the same model and settings.
- Image mode is skipped, and no pending uploads or `@mentions` are attached.
- The composer draft, pending files and mentions are left untouched.
- While any reply runs or a chat is archiving, the buttons are `aria-disabled` (focus is kept), styled `opacity-75`, and do nothing. `send()` also returns early in those states.

**Demo marker.** None was added to `mockStream`, because demo mode never runs a search.

## Evidence

- Relevant source files / documents / service records:
  - PR 1: `components/web-sources.tsx`, `components/markdown.tsx`, `components/answer-text.tsx`, `app/chat/chat-app.tsx`, `app/globals.css`.
  - PR 2: `lib/chat/related.ts`, `lib/chat/context.ts`, `components/related-questions.tsx`, `components/voice-mode.tsx`, `lib/export/export.ts`, `app/api/chat/route.ts` (history rows and save step only), `app/chat/chat-app.tsx`.
  - Reviews and tester reports: `docs/reviews/feature-138-web-answers-{1,2}.md` and `-tester.md`.
- Checks actually run and results (all local and synthetic, with `LIVE_MODELS` off and no live model calls):
  - PR 2 on the PASS commit: `npm run lint` pass, `npm run typecheck` pass, `npm test` with `TAVILY_API_KEY` unset pass (146 files, 1526 tests), `npm run build` pass.
  - The route tests prove one provider call, one chat reserve plus one search reserve and the same `maxOutput` for a web answer. They also prove history, summary and retrieval inputs carry no marker, and code-block marker text is saved unchanged.
  - The tester worked at 375×812 and 1280×800 in a harness built from the real components and CSS.
    - PR 2 round 1 found 4 bugs: multi-line markers, markers in code, marker-line debris, and no visible disabled state.
    - Round 2 found 1 more: one question per line.
    - All are fixed.
    - Contrast was at least 6.26:1 when enabled. Signed-out `/api/chat` returns 401.

## Database, release and risk

- Database state: no migration and no database change.
- Release state: PR 1 deployed via `main` after merge. PR 2 is not deployed; it auto-merges after required checks pass, and Vercel then deploys `main`.
- Known risks or unverified behavior:
  - The tester could only use a harness, because the only database is the shared Supabase project. So the real `send()` in the signed-in chat, reload, the real streaming `done` event and voice mode in the UI were not exercised.
  - How often live models follow the marker format is unknown, because live tests were not allowed.
  - Real devices and non-Chromium browsers were not tried.
- Rollback/recovery: revert the PR's squash commit. Display and prompt only, with no data to undo. Saved replies would then show the marker line as text, because the hider would be gone. If that matters, revert only `components/related-questions.tsx` and the instruction line in `lib/chat/context.ts`, and keep the hider.

## Next action and owner

- **Noah:** after deploy, check one real web-search reply on phone and desktop (with live models, which is a paid call, so it's your decision). Look at the Sources row, the chip popover, and the Related list: shows, click sends, copy and export are clean.
- **Noah:** known edge cases, both rare:
  - An unclosed `[[related:` written in ordinary prose within 600 characters of the end of a final reply hides the text after it.
  - A "Related:" label line written before the marker may show briefly while streaming, and voice mode may speak that one label.
- **Noah/Jake:** the PR 1 squash commit was titled "Fix #138 PR 1 …", which auto-closed issue #138. It was reopened. The `Feature channels` workflow may have archived the `#web-answers` Slack channel when the issue closed; check it and unarchive if needed. PR 2's commits and PR text avoid closing keywords.
- **Noah:** `npm test` fails 4 cases in `app/api/chat/route.test.ts` when `TAVILY_API_KEY` is exported in the shell. Run tests with it unset, or make those tests clear the key (a separate small fix).
- **Jake:** decide whether a mixed answer showing two "1" chips (file and web) needs a change.
- **Feature session:** once PR 2 merges, tick its box, post a summary on #138 and close the issue.
- **Suggested CURRENT_STATE note** (not edited here): "Web-search answers show a Sources row, numbered citation chips with a popover, and up to 3 Related follow-up questions."
- Authorization still needed: none for PR 2 (safe change, auto-merge). The live check after deploy costs money and needs Noah's go-ahead.
