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
