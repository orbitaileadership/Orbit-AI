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

## Round 2: re-test of updater commit `6159e24` (2026-12-12)

**1 bug found** (minor, new). Round 1 bugs 1–3 are fixed. Bug 4 was accepted as designed, as was the `[[relatd: …]]` decision.

Same rules and setup as round 1: the scratchpad harness `harness138/`, the in-app browser at 375×812 and 1280×800, `LIVE_MODELS=off`, `TAVILY_API_KEY` unset, no shared-DB seeding and no live calls.
- The harness stream now ends with a label line plus a marker split over lines: `**Related questions:**\n[[related:\nQ1 |\nQ2 |\nQ3]]`.
- A code-example reply was added, with a fenced block and inline code that both contain `[[related: …]]`.
- `parseRelated`, `hideRelatedMarkers`, `prepareMarkdown` and `cleanAnswer` were probed directly with variants, and with every 1- and 2-character prefix while streaming.

### New bug 5: one bulleted question per line (no pipes) becomes a single merged question (minor)

- **Where:** `lib/chat/related.ts`, `parseRelated`. A multi-line body is split only on `|`.
- **Steps:** a web reply ends with:
  ```
  [[related:
  - What is chlorophyll?
  - Where does the Calvin cycle happen?
  - Why are leaves green?
  ]]
  ```
- **Expected:** three questions, or none, but never a merged one.
- **Actual:** the marker is hidden correctly, but the Related list shows one entry: "What is chlorophyll? - Where does the Calvin cycle happen? - Why are leaves green?". Clicking it sends that whole string as the next question. A model that ignores the pipe format and writes a list is plausible now that multi-line bodies are accepted.
- **Test:** `lib/chat/related-tester.test.ts`, "Related marker with one bulleted question per line and no pipes (round 2)". It fails, and I kept it that way.

### Round 1 bugs re-checked

- **Bug 1 (multi-line marker leak): fixed.**
  - The multi-line marker is hidden and parsed into 3 questions. In the harness, the "multi-line marker" reply shows "What is chlorophyll?", "Where?" and "Why?". Copy is "Answer." and read-aloud is "Answer [W1]." with no `|` or `]]`.
  - The smaller variants are removed with their whole line:
    - text after `]]` (`]].`)
    - a `- [[related: …]]` bullet
    - `**Related:** [[related: …]]` on the same line
    - a `**Related questions:**` label line above the marker
  - A `## Related reading` heading with real content above the marker is kept.
  - My round 1 test now passes.
- **Bug 2 (markers in code): fixed.**
  - Fenced and inline code keep `[[related: …]]` exactly in the rendered answer, the copy text and the read-aloud text.
  - Code produces no Related questions (`relcode` shows no list), and both round 1 code tests pass.
  - Note: a `[[related: Topic]]` written in plain prose (not in code) is still removed. If one is unclosed within 600 characters of the end of a final reply, everything after it is hidden (`"Some markup like [[related: is not closed here, then …"` shows only "Some markup like"). That's rare and in line with the design, but it does lose text.
- **Bug 3 (disabled look): fixed.**
  - While a reply streams, the Related buttons have `aria-disabled="true"` and opacity 0.6, so they visibly dim on phone and desktop. Clicking, tapping or pressing Enter records nothing.
  - Afterwards they return to normal (`aria-disabled` removed) and a click sends `{ q: "Where?", retry: false, opts: { related: true } }`.
  - Measured contrast of the dimmed text (blended at 0.6 opacity over the background):

    | Mode | Default (Orbit) | OpenAI | Anthropic | Google | xAI |
    |---|---|---|---|---|---|
    | Dark | 3.80 | 3.71 | 3.95 | 4.61 | 3.39 |
    | Light | 2.79 | 2.69 | 2.63 | 3.12 | 2.68 |

  - Normal (enabled) contrast is unchanged at 6.26–10.9.
  - WCAG 1.4.3 exempts inactive controls, and the state lasts only while a reply runs, so I don't count it as a bug.
  - In light themes (about 2.6–2.8) the questions get hard to read for a few seconds. If you want to keep them readable, opacity-75 or switching to `text-ink-subtle` would stay closer to 3:1. That's optional.
- **Bug 4 (non-web reply with a marker shows Related):** accepted as designed. Not re-tested.

### Streaming with multi-line markers

- Streaming 1 and 2 characters at a time through a label line plus a multi-line marker, no `[[`, `]]`, `|`, trailing `[` or question text appeared in the rendered answer at any step.
- No Related list appeared while streaming. When the reply finished, the answer was "…and an unmatched end." and 3 questions appeared.
- The fenced-code and inline-code streams showed nothing disappearing and no leaks.
- Cosmetic note: if the model writes a label line such as `**Related questions:**` before the marker, that label is visible while streaming and disappears once `[[` arrives. It's harmless and only happens when the model adds a label against the instruction.

### Regression checks (all pass)

- **Related list:** 3 questions on a complete web reply. No list for the reply without a marker, the malformed marker, the partial reply cut inside a marker, or the typo keyword (still shown as written, as decided). Long, French and emoji questions wrap.
- **Phone layout:** at 375 px, `document.documentElement.scrollWidth` and the chat scroller are both 375. Related buttons are at least 36 px tall.
- **Desktop layout:** the list spans 264.5–1000.5 at 1280 px.
- **PR 1:**
  - Popover at 79–367 on phone, drawn on top.
  - 10 sources show 4 + "+6 more" and 5 sources show 4 + "+1 more".
  - "View all sources" opens the list and is 24 px tall.
- **Signed out (real dev server, port 3038):** `/chat` returns 307 to `/login`, `/api/conversations` returns 401, and `POST /api/chat` with `web: true` returns 401 `{"error":"not_signed_in"}`.
- **Unit tests:** `npx vitest run` with `TAVILY_API_KEY` unset gave 145 files passing and 1522 tests passing. The only failure is my new bug-5 test.

### Not checked in round 2

Same as round 1: the real `send()` inside a signed-in `ChatApp`, the real demo stream, reload, another student's data, voice mode and exports in the UI, how often live models use each marker format, and real devices or non-Chromium browsers.

Both servers were stopped and the viewport was reset.
