# Student-tester report: feature #138 PR 1 (web sources row and citation chips)

Branch `feature/138-web-answers-1`, commit `3fd814b`. Date 2026-12-12. `LIVE_MODELS` off (dev server started with `LIVE_MODELS=off`), `TAVILY_API_KEY` unset, no live model calls, no paid calls.

**4 bugs found** (1 major, 3 minor).

## How it was tested

- The only database configured in `.env.local` is the shared hosted Supabase project, so no accounts were created and no messages were seeded there. Instead, a harness page outside the repo (Vite, in the session scratchpad `harness138/`, not committed) rendered the real `WebSourcesRow`, `Markdown` and `SourceList` from this branch, styled by the real `app/globals.css`, inside the same markup the chat uses (`div[data-theme]` > `#scroller.overflow-y-auto` > `.chat-column.chat-transcript.max-w-3xl` > `ul.space-y-8` > `li.msg-in.relative`).
- The synthetic saved replies covered 3, 5 (citing W5 first), and 10 web sources (long reply); mixed `[S#]` and `[W#]`; an unmatched `[W9]`; `javascript:` and `ftp:` URLs; file sources only; `sources: []`; `sources` undefined; a partial reply with a length finish reason; odd labels (empty label and domain, a title containing " — ", an unparsable URL); and a simulated stream (text chunks with no sources, then `done` with sources).
- The in-app browser was used at 375×812 and 1280×800.
- The real app ran on `next dev -p 3038` for the signed-out checks.

## Bugs

### 1. The citation popover opens in the wrong place: off-screen on phone, far right and under the next reply on desktop (major)

- **Where:** `[W#]` chips in any chat reply, both sizes. `components/web-sources.tsx` (`.md-cite-pop` is `position: fixed`, placed by `popoverPosition` with viewport coordinates) combined with `app/globals.css:450-451`. In that CSS, `.msg-in { animation: msg-in 0.28s ease-out both; }` ends on `transform: none`, and `app/chat/chat-app.tsx:1691` wraps every reply in `<li className="msg-in relative">`.
- **Cause:** After the entry animation, Chrome reports `transform: matrix(1, 0, 0, 1, 0, 0)` on the `<li>`. A transformed ancestor becomes the containing block and stacking context for `position: fixed`. So the popover's `left`/`top` are measured from the reply's top-left corner instead of the viewport, and its `z-index: 50` only counts inside that reply. I confirmed this by setting `animation: none` on the `<li>`: the popover then lands exactly under the chip.
- **Steps:**
  1. Open a chat with a saved web-search reply (the harness uses the real chat markup and CSS).
  2. At 1280×800, hover or click chip "1" in the first sentence.
  3. At 375×812, scroll to the 10-source reply and tap chip "10".
- **Expected:** A card right under the chip with title, site and "Open page", fully inside the viewport and drawn above the text.
- **Actual:**
  - **Desktop:** The chip was at x=604, y=217. The popover's style said `left: 604px; top: 223px`, but it rendered at x=869, y=281. That is shifted by the chat column's left offset (256 px) and the reply's top. The next reply's "View all sources (5)" and its cards were painted over it. Hover can't reach "Open page": the card is about 260 px away, so the 200 ms close timer fires first.
  - **Phone:** The chip shows as expanded (`aria-expanded="true"`), but the popover rendered at top −251 px, completely above the screen. A student who taps a chip sees nothing. The popover's box also overflows the chat scroller sideways: `#scroller.scrollWidth` was 383 with a client width of 375, so the thread could be dragged sideways. `document.documentElement.scrollWidth` stayed 375.
  - With the transform removed, everything is correct: the popover sits under the chip, clamps to the right edge (chip at x=176 → popover left 79, right edge 367 ≤ 375), and flips above when there's no room below.
- **Test:** `components/web-sources-popover.test.ts` fails on this commit. It passes once the popover is portaled out of the reply (`createPortal`) or once `.msg-in` no longer keeps a transform after its animation (for example, fill-mode `backwards`). I kept it failing on purpose.

### 2. A pinned popover stays open after keyboard focus leaves it (minor)

- **Where:** `WebCitationChip`, desktop keyboard.
- **Steps:**
  1. Tab to chip "1" and press Space. The popover opens.
  2. Press Tab three times.
- **Expected:** Once focus leaves both the chip and the popover, the popover closes (or at least doesn't stay over the content being read).
- **Actual:** Focus is on chip "3" while chip 1's popover is still open (1 open popover). It only closes on Escape, an outside pointer press, or opening another chip.

### 3. "+N more" has an accessible name that doesn't match its text after expanding (minor)

- **Where:** `WebSourcesRow` "+N more" button, both sizes.
- **Steps:**
  1. Open the 10-source reply.
  2. Click "+6 more".
- **Expected:** The visible label and the accessible name agree (WCAG 2.5.3, label in name).
- **Actual:** The text still reads "+6 more", but its `aria-label` becomes "Hide all sources". A voice-control user saying "click 6 more" won't match it.

### 4. Small tap targets on phone (minor)

- **Where:** `[W#]` chips (18.4×18.4 px) and the "View all sources (N)" / "Hide all sources" button (20 px tall) at 375×812.
- **Expected:** Easy to hit with a thumb; about 24 px is the minimum.
- **Actual:** They were hard to hit. Inline chips fall under the WCAG inline-text exception, but the "View all sources" button doesn't. I mis-tapped it once and hit nearby content instead.

## Things that worked

- **Sources row:** Shows above web answers with `aria-label="Sources"` and an h3 "Sources" heading. Badges read W (en.wikipedia.org), S (www.statcan.gc.ca), B (bbc.co.uk), O, K. Titles are taken from the label; "Population estimates, quarterly — Canada" kept its inner " — ". The very long title clamps to 2 lines and the accented/emoji title renders.
  - **Order:** Cited sources come first, so the "cites W5 first" reply showed openstax (W5) first.
  - **Desktop:** 3 sources gave 3 cards and no "+N more"; 5 gave 4 cards plus "+1 more"; 10 gave 4 cards plus "+6 more".
  - **Phone:** The row scrolls inside itself (row scrollWidth 840, client 351, `overflow-x: auto`). `document.documentElement.scrollWidth` was 375 with 10 sources, with the list expanded and collapsed.
- **Card links:** `target="_blank"` and `rel="noopener noreferrer"`. The name includes title and site.
- **Unsafe URLs:** A `javascript:` or `ftp:` URL renders as a plain card (a div) with no link and no "Open page" link. No `href` with another scheme appeared anywhere.
- **All-sources list:** "View all sources (N)" and "+N more" expand all N sources with working new-tab links, on desktop and by tap on phone. `aria-expanded` toggles, and so does the "Hide all sources" text.
- **Chip:** Reads "1" with `aria-label="Web source 1: en.wikipedia.org"`, `aria-expanded` and `aria-controls`.
  - **Keyboard:** Enter opens it, Tab goes to "Open page", and Escape closes it and returns focus to the chip.
  - **Focus ring:** A visible focus ring shows (2px outline, `:focus-visible`).
  - **One at a time:** Only one popover is open at once; opening chip 3 closed chip 10. An outside pointer press closes it, and tapping the same chip again closes it.
  - **Hover:** With the transform workaround from bug 1, hover can reach "Open page" and moving the pointer away closes the popover.
- **Unmatched and streaming:**
  - An unmatched `[W9]` is dropped in the final reply, and `sources: []` drops `[W1]`.
  - While streaming, chips are plain `<sup>` with labels like "Web source 1", there's no row and no raw `[W` text. Once sources arrive, the row appears, the chips become buttons, and the unmatched `[W7]` is dropped.
- **Mixed reply:** The row lists web sources only. `[S#]` stays `<sup class="md-cite">` and "From your files · tap a source to check the passage" stays under the answer with file sources only. Note for the product owner: file and web chips both show bare numbers ("1", "2"), so a mixed answer has two "1" chips that differ only in vertical position and interactivity. This is expected from the spec, but it may confuse students.
- **No row:** Replies with only file sources, `sources: []` or undefined sources show no row. The partial reply still shows "[Reply reached its output limit]" and "Continue reply". The copy and read-aloud slots stay in place.
- **Contrast:** Measured with transitions disabled in default (Orbit), OpenAI, Anthropic, Google and xAI themes, dark and light (10 combinations). Nothing fell below 4.5:1. Lowest ratios: card site 5.67, card title 11.17, badge 9.6, chip number 5.27, popover site 5.98, popover title and link 12.86, "View all sources" 6.26, "+N more" 5.67. Examples:
  - default dark: chip 7.31, card site 8.21, popover title 17.94
  - default light: chip 5.94, card site 6.57
  - OpenAI light: chip 5.57, card site 5.99
- **Copy, export and read-aloud:** No diff to `cleanAnswer`, `CopyAnswer`, `SpeakButton` inputs or `lib/export/*`. `components/markdown.test.tsx`, `components/answer-text.test.ts` and `lib/export/export.test.ts` are unchanged from `70b9f27` and pass.
- **Signed out (real dev server, port 3038):**
  - `GET /chat` returns 307 to `/login`.
  - `GET /chat?c=<uuid>` returns 307 to `/login?c=<uuid>`.
  - `GET /api/conversations` and `GET /api/conversations/<uuid>` return 401.
  - `POST /api/chat` returns 401.
  - No redirect went to port 3000.
- **Unit tests:** `npx vitest run` with `TAVILY_API_KEY` unset gave 142 files and 1453 tests passing before I added my test.

## Not checked

- **Inside the real chat page:** Not checked signed in with seeded messages, because the only configured database is the shared Supabase project and I wasn't allowed to create accounts or seed messages there. The harness used the real components, CSS and reply markup instead. Bug 1 depends only on `li.msg-in` and `globals.css`, which the chat uses as-is (`chat-app.tsx:1691`).
- **Another student's data (two accounts):** Needs two accounts on the shared database. The diff has no route or data changes; the existing route tests pass.
- **Real `done` event from the chat route:** Streaming was simulated in the harness; a real demo-reply stream would need a signed-in session.
- **Copy, export and read-aloud output:** I didn't click these in the UI; they're verified by the unchanged code and tests.
- **Orbit Mode:** Not opened; `components/orbit-chat.tsx` isn't in the diff.
- **Real touch device or non-Chromium browsers:** Not checked. All checks were in the in-app browser (Chromium) with mobile emulation.

## Test files added

- `components/web-sources-popover.test.ts`: regression test for bug 1. It currently fails, on purpose.

The temporary harness (Vite config, `index.html`, `main.tsx`, `app.css`) was in the session scratchpad `harness138/` and was not committed.

## Round 2: re-test of updater commit `37a825d` (2026-12-12)

**No bugs found.** All four round 1 bugs are fixed. The things that passed in round 1 still pass.

Same setup and rules as round 1: the scratchpad harness `harness138/` with the real components, `app/globals.css` and `li.msg-in.relative` reply markup, the in-app browser at 375×812 and 1280×800, `LIVE_MODELS=off`, `TAVILY_API_KEY` unset, and no shared-DB seeding. I added replies to the harness with one chip at increasing line lengths, to put a chip at the right edge on phone (rightmost chip edge at x=349.7 of 375).

Testing note: while the browser pane was hidden, Chrome paused CSS animations at 0 ms. So the `<li>` reported `matrix(1, 0, 0, 1, 0, 6)` until a frame was painted. After a frame, every `li.msg-in` reports `transform: none` and no running animations. This is an artifact of the hidden pane, not an app issue. Screenshots taken while the pane was hidden were also unreliable, so positions below are measured with `getBoundingClientRect` and `elementFromPoint`.

### Bug 1 (popover position): fixed

- `.msg-in` now computes as `msg-in backwards`, and replies keep no transform after their entry animation.
- **Phone, right-edge chip** (left 331, top 668): the popover is at left 79, right 367, top 544, bottom 662. It flips above because there's no room below and stays inside 375 px. `document.documentElement.scrollWidth` is 375 and the chat scroller's `scrollWidth` is 375 (was 383). `elementFromPoint` inside the card hits the card.
- **Phone, long 10-source reply:** chips 1, 10 and the trailing 10 each open directly under the chip (top 449, chip bottom 443) at left 79–367 or 48–336. The card is on top in every case.
- **Desktop:** chip "1" at left 604 opens its popover at left 604, top 432 (chip bottom about 426), not offset any more. `elementFromPoint` at both corners hits the popover, so it is drawn above the next reply.
- **Hover:** moving the real pointer in 4 steps from the chip to "Open page" keeps it open, and the link is hovered (`a:hover` matched).
- `components/web-sources-popover.test.ts` now passes.

### Bug 2 (pinned popover after keyboard focus leaves): fixed

- Enter on chip 1 opens the popover and Tab moves to "Open page" (still 1 open). The next Tab goes to chip 2 and the popover closes (0 open).
- Shift+Tab back to chip 1, Space, then Tab Tab: focus is on chip 2 and nothing is open.
- Clicking the popover's title text, then its site text, keeps it open (1 open; focus goes to body). Escape then closes it and returns focus to chip 1.

### Bug 3 ("+N more" name): fixed

- `aria-label` is "+6 more sources" with text "+6 more" both before and after expanding (`aria-expanded` changes false to true). The list shows all 10 sources.

### Bug 4 (tap target): fixed for the button

- "View all sources (10)" / "Hide all sources" is 24 px tall at both sizes.
- Inline chips are still 18.4 px. That is accepted under the WCAG inline-text exception and was not part of the fix.

### Regression checks (all pass)

- **New replies still slide in:** a new streaming reply's `<li>` runs the `msg-in` animation with fill `backwards`.
- **Streaming:** 0 to 3 plain `<sup>` chips with no row while streaming. Once sources arrive, 2 chip buttons, the row appears, and the unmatched `[W7]` is dropped.
- **Cards:** 3, 5 and 10 sources give 3 cards, 4 + "+1 more", and 4 + "+6 more". The "cites W5 first" reply lists openstax first.
- **Unsafe URLs:** the `javascript:`/`ftp:` reply has only https hrefs.
- **No row:** an unmatched `[W9]` is dropped. File-only, `[]` and undefined sources show no row.
- **Mixed reply:** 2 web cards, `[S#]` as `<sup>` with the file title, 2 web chip buttons, "From your files" present, and no "From the web" group.
- **Partial reply:** still shows "Continue reply".
- **Phone layout:** the 10-source row scrolls inside itself (840/351), and with the full list open `document.documentElement.scrollWidth` and the scroller are both 375.
- **Contrast:** colour tokens and text classes are unchanged in this diff, so round 1's measurements still hold (minimum 5.27).
- **Signed out, real dev server on port 3038:** `/chat` returns 307 to `/login`. `/api/conversations` and `/api/conversations/<uuid>` return 401, and `POST /api/chat` returns 401.
- **Unit tests:** see the result line below.

### Still not checked in round 2

Same as round 1: the signed-in chat page with seeded replies, the real `done` event, another student's data, Orbit Mode in the UI, real touch devices and non-Chromium browsers.

Both servers were stopped at the end.
- **Unit tests:** `npx vitest run` with `TAVILY_API_KEY` unset gave 143 files and 1454 tests passing, including `components/web-sources-popover.test.ts`.
