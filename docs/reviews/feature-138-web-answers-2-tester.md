# Student-tester report: feature #138 PR 2 (Related follow-up questions)

Branch `feature/138-web-answers-2`, commit `6dd2fa3`. Date 2026-12-12. `LIVE_MODELS=off`, `TAVILY_API_KEY` unset, no live or paid calls, synthetic text only.

**4 bugs found** (all minor), plus a view on the `[[relatd: …]]` decision.

## How it was tested

- **No shared-DB seeding:** the only database configured is the shared Supabase project, so nothing was seeded there.
- **Harness:** the round 1 harness (session scratchpad `harness138/`, not committed) was extended. It renders this branch's `WebSourcesRow`, `Markdown`, `SourceList` and `RelatedQuestions`/`relatedFor` with the real `app/globals.css`, inside the chat's reply markup (`li.msg-in.relative`).
  - The copy and read-aloud text use the same expressions as `chat-app.tsx`: `normalizeMath(cleanAnswer(...))` with tags removed, and `cleanAnswer(...)`.
  - `onAsk` records the question and the flags the chat passes (`send(q, false, { related: true })`).
  - While the simulated stream runs, the list gets `disabled`.
- **Synthetic replies:**
  - a complete web reply ending in `\n\n[[related: Q1? | Q2? | Q3?]]`
  - an old reply without a marker
  - a non-web reply with a marker
  - a malformed marker (`| <b>x</b> | https://x.test`)
  - a partial reply ending `[[related: How does`
  - 3 long questions (one with a 60-character unbroken word, one French with an emoji)
  - a marker over several lines
  - the typo keyword `[[relatd: …]]`
  - a stream that sends the reply plus marker 1 or 2 characters at a time
- **Browser:** the in-app browser at 375×812 and 1280×800.
- **Real dev server:** `next dev -p 3038` with `LIVE_MODELS=off`, used for the signed-out checks.
- **Probing `lib/chat/related.ts`:** `parseRelated`, `hideRelatedMarkers`, `prepareMarkdown` and `cleanAnswer` were probed directly with marker variants a model might plausibly write.
- **Not covered by the harness:** the real `send()` in `chat-app.tsx` can't be mounted without a signed-in Supabase session. I read its new code path instead; see "Send path" below.

## Bugs

### 1. A Related marker written over several lines shows as junk text in the answer and is saved that way (minor; could be major depending on how often models do it)

- **Where:** `lib/chat/related.ts`. `COMPLETE` and `UNCLOSED` only match within one line. The leak shows everywhere the answer is read: the rendered answer, copy, export, read-aloud, and the saved reply. `route.ts` saves `hideRelatedMarkers(finalText, true)`.
- **Steps:**
  1. Make a web reply whose model output ends with the marker spread over lines (a common way to format a list):
     ```
     Answer [W1].

     [[related:
     What is chlorophyll? |
     Where? |
     Why?]]
     ```
  2. Let it finish and look at the answer, the copy text and the Related list.
- **Expected:** the marker is hidden (or parsed), and no `|` or `]]` pieces show.
- **Actual:**
  - Only the `[[related:` line is hidden.
  - The student sees "What is chlorophyll? | Where? | Why?]]" as a paragraph under the answer, at both sizes.
  - Copy and read-aloud text contain `What is chlorophyll? |\nWhere? |\nWhy?]]`, and no Related list shows.
  - Because the route saves the same text, the junk is in the saved reply and in the history sent to the next model.
  - Similar but smaller variants:
    - text after `]]` (for example `]].`) leaves a stray "." line
    - `- [[related: …]]` leaves an empty bullet "-"
    - a model lead-in such as `**Related:** [[related: …]]` leaves a bold "Related:" above the real Related heading
- **Test:** `lib/chat/related-tester.test.ts`, "Related marker written over several lines". It fails, and I kept it that way.

### 2. `[[related: …]]` inside a code block or inline code is deleted from the answer and turned into Related questions (minor)

- **Where:**
  - `components/markdown.tsx` `prepareMarkdown` runs `hideRelatedMarkers` on the whole text before it separates out code.
  - `lib/export/export.ts` `cleanAnswer` does the same, and so does `route.ts` when saving.
  - `parseRelated` reads markers inside code.
- **Steps:**
  1. Ask (with web on) about wiki or template syntax that uses double brackets. The reply contains:
     ````
     ```
     [[related: Page A | Page B]]
     ```
     ````
     or ``Write `[[related: Page A]]` on the page.``
- **Expected:** code examples are shown exactly as written, as `[S#]`/`[W#]` handling already does by leaving code alone.
- **Actual:**
  - The fenced block renders empty, and inline code becomes an empty `` `` ``.
  - Copy and export lose the line.
  - The saved reply loses it permanently, on web and non-web replies alike, because the route strips it from every reply.
  - `parseRelated` returns `["Page A", "Page B"]` and `["Page A"]`. On a web reply those become the canonical Related list.
- This is rare for first-year students, but it silently deletes part of an answer.
- **Test:** `lib/chat/related-tester.test.ts`, "Related marker text inside code" (2 cases). Both fail, and I kept them that way.

### 3. While a reply is running, Related questions look clickable but do nothing, with no hint why (minor)

- **Where:** `components/related-questions.tsx`, `aria-disabled` styling. Both sizes.
- **Steps:**
  1. Start a reply (the harness stream).
  2. While it streams, click, tap or press Enter on a Related question under an earlier reply.
- **Expected:** a visible disabled state, or a message such as "Wait for the reply to finish".
- **Actual:** the question looks the same as normal (same colour, same text). Only the mouse cursor changes to not-allowed, and only on desktop. Nothing happens and nothing is recorded (`aria-disabled="true"`, focus stays). On a phone there is no cursor, so a tap looks broken. When the reply finishes, it works (clicks recorded with `{ related: true }`, `retry: false`).

### 4. A saved non-web reply that contains a marker shows a Related list (minor, low likelihood)

- **Where:** `components/related-questions.tsx` `relatedFor`. It checks kind, status and content only, not whether the reply has web sources.
- **Steps:** render a complete reply with no sources whose content ends with `[[related: …]]`.
- **Expected:** "Replies without web search show no Sources row and no Related list" (issue "Done when").
- **Actual:** the three questions show under "Plain answer."
- The chat route strips markers from non-web replies before saving (route test "no marker is kept on a non-web reply"), so this needs data saved another way, such as an imported or older row. Adding the same check in `relatedFor` (`m.sources?.some(s => s.kind === "web")`) would make the rule hold on the client too.

## On the `[[relatd: …]]` decision (shown as written)

It's acceptable, but not ideal for students. A typo'd keyword is rare (the instruction gives the exact format), and hiding any `[[word: …]]` could hide real content. Showing it is the honest failure. But the student then sees `[[relatd: A? | B? | C?]]` in the answer, in copy and read-aloud, and in later model history, which looks like a bug.

A narrower rule would catch near-misses without hiding real text:
- only on the last non-empty line of a web reply,
- only for `[[` + a keyword within edit distance 1–2 of `related` + `:` + at least one `|` + `]]`.

Bug 1 (multi-line markers) is the more likely real-world leak and deserves priority over typos.

## Things that worked

- **List and parsing:**
  - A complete web reply shows "Related" with exactly 3 questions under the answer and action row, at both sizes.
  - The old marker-less reply, the malformed marker (no valid questions) and the partial reply cut inside the marker show no list and no marker text.
  - The 3 long questions wrap inside the column.
- **Streaming:** sending the reply plus marker 1 character (and 2 characters) at a time:
  - no `[[`, trailing `[`, `relat…`, `|` or question text appeared in the rendered answer at any step
  - no Related list while streaming
  - once done, the list appeared with 3 questions and the answer read "…and an unmatched end." (the unmatched `[W7]` was dropped)
- **Copy and read-aloud:** for the normal reply these are "Photosynthesis uses light and water." and "Photosynthesis uses light [W1] and water [W2]." with no marker, the same as main's handling of tags.
- **Click, tap and keyboard:**
  - A mouse click, a real tap at 375 px, Enter and Space each send exactly the clicked question with `retry: false, opts: { related: true }`, from older replies too.
  - Tab order in a reply: View all sources, source cards, list links, chips and "Open page", Copy, Read aloud, then the 3 Related questions.
  - Focus ring is 2px solid.
  - Buttons are at least 36 px tall.
- **Send path (code review of `chat-app.tsx`, not run):** `related` skips image mode and sends no pending files, no `mentions`, and doesn't clear `input`/`mentions`/`mention`/`pending`. `startRun` runs before any `await`, so a double click sends once. Regenerate (`send("", true)`) isn't affected.
- **Layout:** at 375×812, `document.documentElement.scrollWidth` and the chat scroller are both 375, and no Related button overflows. At 1280×800 the list fits the chat column (left 264.5 to right 1000.5).
- **Contrast** (transitions off), in default, OpenAI, Anthropic, Google and xAI themes, dark and light: no failures, lowest 6.26.

  | Element | Default dark | Default light | OpenAI light |
  |---|---|---|---|
  | Related heading | 18.74 | 17.83 | 19.44 |
  | Question text | 9.15 | 7.07 | 6.58 |
  | Hover (ink on surface-200) | 16.82 | 16.57 | 17.67 |

- **PR 1 still works:**
  - The chip popover opens under the chip inside 375 px and is drawn on top.
  - The 10-source row shows 4 + "+6 more".
  - "View all sources" opens the list and is 24 px tall.
  - The unmatched `[W9]` is dropped.
  - Sources rows show on web replies only.
- **Signed out (real server, port 3038):** `/chat` returns 307 to `/login`, `/api/conversations` returns 401, and `POST /api/chat` with `web: true` returns 401 `{"error":"not_signed_in"}`.
- **Unit tests:** `npx vitest run` with `TAVILY_API_KEY` unset gave 145 files passing. The only failures are my 3 new bug-showing tests: 1506 tests passed and 3 failed.

## Not checked

- **Real `send()` and the full round trip:** the real `send()` running against a mocked fetch inside `ChatApp`, the real demo stream, and a reload of a saved reply. All need a signed-in session; the only DB is shared.
- **Another student's data:** not checked. There are no route ownership changes, and the existing route tests pass.
- **Voice mode, exports and Orbit Mode:** the voice-mode screen and the export files weren't opened (`cleanAnswer` is covered by the probe and tests), and Orbit Mode wasn't checked in the UI.
- **Live behaviour:** live models aren't allowed, so I couldn't check how often real models write the marker over several lines (bug 1) or omit it.
- **Devices:** no real touch device or non-Chromium browser.

## Test files added

- `lib/chat/related-tester.test.ts`: 3 failing tests that show bugs 1 and 2. They are kept failing on purpose.
