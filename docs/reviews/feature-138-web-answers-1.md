# Feature #138 review — web-search answer page, PR 1 of 2: Sources row and citation chips

Branch: `feature/138-web-answers-1` · Issue: [#138](https://github.com/orbitaileadership/Orbit-AI/issues/138) · Base: `70b9f27` (origin/main) · Risk: **safe** (display only: components, CSS, tests, docs), unless the diff ends up touching a "Needs a human" path. Live model tests: **not allowed**.

## Goal

P1: when a reply used web search, a student can see at a glance where the answer came from and check any `[W#]` citation on phone or desktop. Today `[W#]` shows as a tiny "W1" link with only a browser tooltip (nothing on a phone tap), and web sources sit in a pill list under the answer. After this PR: a Sources row of compact cards above the answer, an expandable list of every web source, and numbered citation chips that open an accessible popover. Engineering acceptance: Noah. Product acceptance: Jake.

## Where the code is today (for the updater)

- `components/markdown.tsx` is what the chat actually renders. `prepareMarkdown()` turns `[S#]`/`[W#]` into `cite:` links (dropped when `final` and unmatched); `makeComponents()` → the `a` override renders a web chip as `<a class="md-cite">W2</a>` with `title=` only, and file chips as `<sup class="md-cite">`. Styles: `.md .md-cite` / `a.md-cite:hover` in `app/globals.css:407-408`.
- `components/answer-text.tsx`: `Source` type, `citationParts()` (used by `lib/export/export.ts` and tests), `AnswerText` (currently not used by any page), `SourceList` → `SourceGroup` (the "From your files" and "From the web" pill groups).
- `app/chat/chat-app.tsx:1719-1732`: the reply renders `<Markdown text sources final={m.status !== "streaming"}>`, then `<SourceList sources={m.sources} />` under it. Sources arrive only on the stream's `done` event (`chat-app.tsx:896`), so during streaming web chips have no source and render as plain chips. `components/orbit-chat.tsx:442` renders Markdown without sources (Orbit Mode, out of scope; must stay unchanged).
- Web sources are built in `app/api/chat/route.ts:302-305`: `kind: "web"`, `url`, `fileName = domainOf(url)`, `label = "<domain> — <title>"`, `excerpt`. There is no separate title field; derive the title from `label` (strip the `"<fileName> — "` prefix) and fall back to the label or the URL. `domainOf()` lives in `lib/search/web.ts:48` (reuse it, don't duplicate it).
- Tests run in vitest's `node` environment (`vitest.config.mts`), with `renderToStaticMarkup` (see `components/markdown.test.tsx`). There is no jsdom or Testing Library, and none may be added. Put logic in pure, exported helpers (badge letter, ordering, visible/more split, title from label, safe URL) and test them plus the static markup. Interactive behaviour (hover, tap, Escape, outside tap, focus) is proven by the tester.

## In scope

- New or extended components for the Sources row, its cards, the all-sources view, and the web citation chip with its popover (in `components/answer-text.tsx` or a new file under `components/`).
- `components/markdown.tsx`: the web branch of the `cite:` renderer only. The file `[S#]` branch and `prepareMarkdown()` behaviour stay the same.
- `app/chat/chat-app.tsx`: render the Sources row above the answer for text replies with web sources; `SourceList` no longer renders the web group. "From your files" stays under the answer as today.
- `app/globals.css`: styles using existing tokens only, if needed.
- Tests: `components/*.test.ts(x)` for the new helpers and markup; the existing web-chip expectation in `components/markdown.test.tsx` may change to the new markup, but no `[S#]` assertion may change.
- Docs: this review, tester report `docs/reviews/feature-138-web-answers-1-tester.md`, PR description `docs/reviews/feature-138-web-answers-1-pr.md`, feature handoff `docs/handoffs/<YYYY-MM-DD>-web-answers.md`.

## Out of scope

- Related follow-up questions, `lib/chat/context.ts` prompt changes, marker hiding (PR 2).
- Anything in `app/api/**`, `lib/search/**` (other than importing `domainOf`), `config/search.ts`, `config/economics.ts`, `lib/billing`, providers, Tavily settings, search limits.
- Course-file `[S#]` chips and the "From your files" list (look and behaviour unchanged).
- Orbit Mode (`components/orbit-chat.tsx`), voice-mode layout, image search, favicons or any third-party request, page previews or screenshots.
- Export, copy and read-aloud text (they must not change; see item 16).
- Perplexity's logo, colours, fonts, wording or layouts. New dependencies. Migrations. `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`.

## Done checklist

"Tester" means the student-tester's report at 375×812 and 1280×800 with a synthetic account and `LIVE_MODELS` off, using synthetic saved web-search replies (demo replies or seeded messages; the report says which and how they were made). "Unit test" means a vitest case under `components/`.

### Sources row

1. **Shown above web answers.** A text reply with at least one `kind: "web"` source shows a "Sources" row above the answer text, with an accessible name (heading or `aria-label`). Proof: unit test (static markup of the row component); tester screenshot description at both sizes.
2. **Card content.** Each card shows a letter badge from the domain (first letter of the registrable-looking name, uppercased; for example `en.wikipedia.org` → "W", `www.statcan.gc.ca` → "S"), the domain, and the page title (title derived from `label`, falling back cleanly for odd labels, titles containing " — ", or a bad URL). Long titles and domains truncate without breaking layout. Proof: unit tests for the badge and title helpers including edge cases (subdomains, `www.`, IP or unparsable URL, empty title); tester.
3. **Order.** Sources cited in the answer come first, in order of first citation, then the uncited ones in their `n` order. Proof: unit test.
4. **Desktop overflow.** At 1280 px the row shows at most 4 cards plus a "+N more" card when there are more than 4 (N = remaining count); with 4 or fewer, no "+N more". Proof: unit test of the split helper and markup for 3, 4, 5 and 10 sources; tester.
5. **Phone row.** At 375 px the row scrolls horizontally inside itself (swipe), the page itself has no horizontal scroll (`document.documentElement.scrollWidth <= 375`), and cards can be reached by keyboard/screen reader. Proof: tester at 375×812, including the scrollWidth check.
6. **Cards open the page.** Each card is a real link to the source URL in a new tab with `rel="noreferrer"` (or `noopener noreferrer`) and an accessible name that includes the title and site. Proof: unit test of markup; tester.
7. **All-sources view.** "+N more" (and a "View all sources" control, available on phone too) expands a list of every web source saved with that reply, each with title, site and a working link in a new tab. It is a button with `aria-expanded` (or a labelled dialog that traps and returns focus); it closes again; focus is not lost. Proof: unit test (markup lists every source); tester at both sizes, keyboard only on desktop.
8. **No web sources, no row.** Replies with only file sources, `sources: []`, `sources: undefined`, a failed search, or Orbit Mode replies show no Sources row and no web group; the "Not from your files" / "Not found in your course files" notes behave as today. Proof: unit test; tester checks one non-web reply.

### Citation chips

9. **Numbered chip.** `[W1]` renders as a chip reading "1" (not "W1"), with an accessible name that says it is a web source and names the site or title (for example "Source 1: wikipedia.org"). Proof: updated `components/markdown.test.tsx` case; unit test.
10. **Popover content.** Hover (desktop) or tap/click (phone) opens a small card with the source title, site name and an "Open page" link (new tab, `rel` set). Only one popover is open at a time. It stays inside the viewport at 375 px (no horizontal page scroll when open near the right edge). Proof: tester at both sizes, including a chip near the right edge on phone.
11. **Keyboard and closing.** The chip is a focusable control (button) with visible focus; Enter/Space opens the popover; Tab reaches "Open page"; Escape closes it and returns focus to the chip; tapping or clicking outside closes it; moving the pointer away on desktop doesn't make it impossible to reach the link. The control exposes `aria-expanded` and links to the popover (`aria-controls` or `aria-describedby`). Proof: tester (keyboard-only on desktop, tap on phone); unit test of static attributes.
12. **Unmatched and streaming rules unchanged.** A final reply drops `[W#]` with no matching source (`prepareMarkdown`/`citationParts` behaviour unchanged). While streaming (no sources yet) chips render as plain, non-interactive numbered chips without errors, and become interactive once the `done` event supplies sources. A web source without a valid http(s) URL never renders as a link (no `javascript:` or other schemes in any `href`). Proof: existing tests pass unchanged plus a unit test for the unsafe-URL case; tester watches one streaming demo reply.
13. **`[S#]` unchanged.** File chips still render as `<sup class="md-cite">n</sup>` with the same title; the "From your files · tap a source to check the passage" list renders and behaves as before under the answer. All existing `[S#]` assertions in `components/answer-text.test.ts`, `components/markdown.test.tsx` and `lib/export/export.test.ts` pass without edits. Proof: `git diff` of those tests shows no change to `[S#]` assertions; `npm test`.
14. **Mixed reply.** A reply with both web and file citations shows the Sources row above (web only), numbered web chips with popovers, `[S#]` chips as today, and "From your files" under the answer. No web source appears in the files list and vice versa. Proof: unit test with mixed sources; tester.

### Visual and accessibility

15. **Orbit tokens and contrast.** Only `app/globals.css` tokens and existing classes (`ink`, `ink-muted`, `surface-*`, `line*`, `brand`); no hex colours or arbitrary colour values in the diff. All new text meets 4.5:1 in default dark, default light, and each provider theme in light and dark. Note: some provider light themes set `--ink-subtle` near 3:1 on white (`#8f8f8f`), so new text should use `ink`/`ink-muted` or be measured. Proof: diff inspection; tester reports measured contrast for card text, badge letter, chip number and popover text in at least default light/dark and one provider light theme.
16. **Copy, export, read-aloud unchanged.** Copy, Markdown/other exports and read-aloud of a web reply produce the same text as on main (no "Sources" heading, card text or chip numbers injected). Proof: `lib/export/export.test.ts` unchanged and passing; diff shows no change to `cleanAnswer`, `CopyAnswer`, `SpeakButton` inputs or `lib/export/*`.
17. **No layout regressions.** At both sizes, the reply actions (copy, speak, export, regenerate), "Memory updated", partial/"Continue reply" and error states still render in place; no horizontal page scroll at 375 px on a long reply with 10 sources. Proof: tester.

### Access and data

18. **Signed out and other students.** Signed-out users still can't load chats (redirect/401), and opening another student's conversation id still shows nothing of theirs. Unchanged by this diff (no route or data changes). Proof: tester request; existing route tests pass.

### Docs and checks

19. **Handoff, tester report and PR description.** `docs/handoffs/<date>-web-answers.md` (from `TEMPLATE.md`), `docs/reviews/feature-138-web-answers-1-tester.md` and `docs/reviews/feature-138-web-answers-1-pr.md` exist; the PR description says `Part of #138`; decisions made under AGENTS.md "Decide, don't ask" are in the handoff and an issue comment. `docs/CURRENT_STATE.md` and `docs/DECISIONS.md` are not edited. Proof: diff inspection.
20. **Checks.** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass. Proof: reviewer re-runs and pastes results.
21. **Scope.** `git diff --stat main...HEAD` shows only files listed under In scope; no new dependency (`package.json`/lockfile unchanged), no screenshots, scripts, harnesses, logs, `.env*`, AGENTS.md drift or migrations. Proof: reviewer.

## Safeguards that apply (AGENTS.md)

- Secrets server-side: nothing new on the client beyond already-sent source data. No keys in tests or docs.
- No student message content in logs: no logging added; tests and tester use synthetic text and synthetic sources (no real student data).
- Ownership and RLS: no route or query changes; item 18.
- Reserve → call → reconcile: no billable call added or changed; no change to search or model calls (items 21, out of scope list).
- No silent model substitution, dropped history, invented citations or incomplete answers shown as complete: citations still resolve only against sources saved with the reply, unmatched `[W#]` still dropped when final (item 12); partial states unchanged (item 17).
- Truthful citations: cards and popovers show the saved title, domain and URL only; no fetched favicons or previews (no third-party requests).
- Payments disabled: not touched.
- Config values in `config/`: no new limits or flags expected; if the "4 cards" count is made configurable it is a UI constant, not a cost setting.
- Live model calls: not allowed; `LIVE_MODELS` stays off.

## Human review needed

- None expected. The planned diff touches no `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts`, `supabase/migrations`, and makes no live paid calls. If any of those appear in the diff: HUMAN REVIEW REQUIRED.

## Rounds

<!-- Append one entry per round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-12 — commit 9871c9c (updater 3fd814b + tester 9871c9c)

**Verdict: CHANGES_REQUESTED**

Scope: `git diff --stat origin/main...HEAD` lists `app/chat/chat-app.tsx`, `app/globals.css`, `components/answer-text.tsx`, `components/markdown.tsx`, `components/web-sources.tsx`, `components/web-sources.test.tsx`, `components/web-sources-popover.test.ts`, this review and the tester report. All in scope. No dependency, lockfile, migration, `app/api/**`, `lib/**` or Orbit Mode change; no harness, screenshot or log committed. `components/markdown.test.tsx`, `components/answer-text.test.ts` and `lib/export/*` are unchanged.

Problems (most serious first):

1. `app/globals.css:451` + `components/web-sources.tsx:271-272` — the `position: fixed` popover is placed with viewport coordinates, but `.msg-in { animation: msg-in … both }` leaves a transform on every reply `<li>` (`app/chat/chat-app.tsx:1692`), which becomes the containing block. Confirmed: the tester's regression test `components/web-sources-popover.test.ts` fails on this commit. On phone the popover renders off-screen (top about -251 px), on desktop about 256 px to the right and under the next reply, and hover can't reach "Open page". Items 10 and 11 are not met. — Done looks like: the popover renders under (or above) its chip inside the viewport at 375 px and 1280 px, above the next reply, and `web-sources-popover.test.ts` passes unedited. Preferred fix: change the `.msg-in` fill-mode to `backwards` (the end state is the default style, so nothing else changes). If you portal instead, do not portal to `document.body`. The provider theme tokens live on `div[data-theme]` (`app/chat/chat-app.tsx:1436`), and the popover styles are partly scoped under `.md` (`.md .md-cite-pop-link`). A body portal would drop both, so portal into the themed container and unscope those selectors.
2. `components/web-sources.tsx:265-268` — a pinned popover stays open after keyboard focus moves past the chip and "Open page" (tester bug 2). It ends up covering text the student is reading. — Done looks like: an `onBlur`/focusout on the wrapper closes the popover when `relatedTarget` is outside both the chip and the popover (no refocus). Escape, outside tap and the one-at-a-time rule keep working.
3. `components/web-sources.tsx:140` — after expanding, the "+N more" button keeps its visible text "+6 more" but its `aria-label` changes to "Hide all sources" (WCAG 2.5.3, label in name; tester bug 3). — Done looks like: the accessible name always contains the visible text, for example `aria-label` "+6 more sources" in both states (or no `aria-label`, relying on the text and `aria-expanded`). Update the markup test.
4. `components/web-sources.tsx:132` — the "View all sources (N)" / "Hide all sources" button is about 20 px tall at 375 px, below the 24 px minimum target (tester bug 4). — Done looks like: at least 24 px tall (for example `min-h-6` or `py-1`) using existing tokens, with no change to the layout.

Not blocking (for later rounds):

- Item 19: the handoff `docs/handoffs/<date>-web-answers.md` and PR description `docs/reviews/feature-138-web-answers-1-pr.md` don't exist yet. They are expected at Agent loop step 6, after PASS.
- Suggestion: `orderWebSources` (`components/web-sources.tsx:74`) also counts `[W#]` inside code blocks, which `prepareMarkdown` leaves alone. This is harmless (it only affects card order) and doesn't block.
- Suggestion: the inline chips are 18 px, which the inline-text exception allows. The tester's note on two "1" chips in mixed answers (file and web) goes to the product owner, not this PR.

Checklist status:

- **Met (unit tests in `components/web-sources.test.tsx`, plus the tester's report via a harness with real components and CSS):**
  - 1 (row and label)
  - 2 (badge and title helpers, edge cases)
  - 3 (order)
  - 4 (3, 4, 5 and 10 split)
  - 5 (phone row scroll; `documentElement.scrollWidth` 375)
  - 6 (card links: `rel`, name)
  - 7 (all-sources list, `aria-expanded`; except problem 3)
  - 8 (no row without web sources)
  - 9 (chip "1" with `aria-label` "Web source 1: site"; proven in `web-sources.test.tsx:139` rather than `markdown.test.tsx`, accepted)
  - 12 (unmatched dropped, streaming plain `<sup>`, unsafe URL never linked)
  - 13 (`[S#]` tests unchanged and passing)
  - 14 (mixed reply)
  - 15 (no hex colours in the diff; tester measured at least 5.27:1 across 10 theme combinations)
  - 16 (no change to copy, export or speak code; tests unchanged)
  - 18 (signed-out 307/401; no route or data changes)
  - 21 (scope)
- **Not met:**
  - 10 and 11 (problem 1: popover position and hover reach; problem 2: closing on focus loss)
  - 7, partly (problem 3)
  - Tap-target quality (problem 4)
  - 20 (`npm test` fails, 1 test)
- **Not verifiable here:**
  - 17 in the real signed-in chat. The tester used a harness with the chat's markup, because the only database is the shared Supabase project. Re-check after the fix.
  - Real `done`-event streaming (simulated).
  - The two-account other-student check (no route or data change; existing route tests pass).

Safeguards:

- No secrets, logging, routes, billable calls, model selection, payments or `config/` changes.
- Citations only resolve against saved sources, and unsafe schemes are never linked.
- No third-party requests (no favicons).
- All met.

Checks run by the reviewer on 9871c9c:

- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `TAVILY_API_KEY= npm test`: 1 failed, 1453 passed (143 files). The failure is `components/web-sources-popover.test.ts`, which is problem 1.
- `npm run build`: exit 0.

Human review: none required. The diff touches no auth, signup, billing, `config/economics.ts`, migrations or live paid calls.

### Round 2 — 2026-12-12 — commit 43ccd11 (updater 37a825d + tester 43ccd11)

**Verdict: PASS**

Round 1 fix list:

1. **Popover position: fixed.** `app/globals.css:451` now uses fill-mode `backwards` on `.msg-in`, so replies keep no transform after their entry animation.
   - `components/web-sources-popover.test.ts` passes unedited.
   - The tester measured the popover at the chip and inside the viewport: a right-edge chip on phone flips above (left 79, right 367 of 375); on desktop it sits at the chip's position and is drawn above the next reply. Hover reaches "Open page".
   - The body-portal trap was avoided.
   - Side effect: Orbit Mode replies (`components/orbit-chat.tsx:435-436`) share `.msg-in`. Their entrance animation looks the same; it just doesn't keep a transform after it ends. Accepted.
2. **Focus close: fixed.** `components/web-sources.tsx` now has an `onBlur` on the wrapper that closes the popover when `relatedTarget` is outside both the chip and the popover.
   - Tester: Tab past "Open page" closes it.
   - Clicking text inside the card keeps it open.
   - Escape still returns focus to the chip.
3. **"+N more" label: fixed.** `aria-label` is "+N more sources" in both states, and the markup test was updated (`web-sources.test.tsx`).
4. **Tap target: fixed.** The "View all sources" button has `min-h-6` (24 px, measured by the tester at both sizes).
- **Suggestion taken:** `orderWebSources` now ignores `[W#]` inside inline code and fenced code. A unit test covers it.

Scope:

- The diff from round 1 is limited to `app/globals.css` (1 line), `components/web-sources.tsx`, `components/web-sources.test.tsx` and the tester report.
- The overall diff is still only in-scope files: no dependency, migration, harness, screenshot or log.

Checklist:

- **Met:** items 1–16, 18, 20 and 21. For 10 and 11, round 2 measurements are in the tester report; 20 is the checks below.
- **Item 17:** met in the harness that uses the chat's real markup and CSS (partial reply / "Continue reply" in place, scrollWidth 375 with 10 sources). It was not re-checked in the signed-in chat, because the only database is the shared Supabase project.
- **Item 19 (handoff, PR description, issue comment):** due at Agent loop step 6. The updater must write `docs/handoffs/2026-12-12-web-answers.md` and `docs/reviews/feature-138-web-answers-1-pr.md` (with `Part of #138`) before opening the PR.
- **Not verifiable here:**
  - The real `done` event streaming (simulated).
  - The two-account check on another student's data (no route or data changes; route tests pass).
  - Real touch devices and non-Chromium browsers.

Safeguards: all still met. There are no secrets, logging, route, billing, model, payment or `config/` changes. Unsafe URLs are never linked, and there are no third-party requests.

Checks run by the reviewer on 43ccd11:

- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `TAVILY_API_KEY= npm test`: 143 files, 1454 tests passed.
- `npm run build`: exit 0.

Human review: none required. No auth, sign-up, billing, `config/economics.ts`, migrations or live paid calls are in the diff. This is a safe change, so the updater turns on auto-merge after step 6.
