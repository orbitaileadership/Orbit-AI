Part of #138

## What students can now do

When an answer used web search, students see where it came from straight away:

- A **Sources** row above the answer shows compact cards. Each card has a letter badge for the site, the site name and the page title, and opens the page in a new tab.
- On a computer the row shows up to 4 cards plus a "+N more" card. On a phone the row swipes sideways. "View all sources" opens a list of every web source used for that answer.
- Citation markers like `[W1]` are now small numbered chips ("1", "2"…). Hover on a computer, or tap on a phone, to see the page title, the site and an "Open page" link. Escape, tapping outside or tabbing away closes it, and it works with the keyboard.
- Course-file citations and the "From your files" list look and work exactly as before. Answers without web search don't change.

## What changed

**Web sources and chips**
- `components/web-sources.tsx` (new):
  - the Sources row, its cards, the "+N more" and "View all sources" list, and the web citation chip with its popover;
  - small tested helpers for the badge letter, title, site name, safe links (only http/https), card order (cited first) and popover placement (kept inside the screen).
- `components/markdown.tsx`: `[W#]` markers now render the new chip. `[S#]` chips are unchanged.
- `components/answer-text.tsx`: the list under the answer now shows only "From your files". Web sources moved to the Sources row.
- `app/chat/chat-app.tsx`: shows the Sources row above text replies that have web sources.

**Styles**
- `app/globals.css`:
  - styles for the chip and popover, using Orbit tokens only (no new colours);
  - the reply entry animation (`.msg-in`) now uses fill-mode `backwards`, so a reply keeps no transform after it slides in. Without this, the popover was placed relative to the reply instead of the screen. The animation looks the same, including in Orbit Mode.

**Tests**
- `components/web-sources.test.tsx`: helpers and rendered markup. It covers 3, 4, 5 and 10 sources, unsafe URLs, no web sources, mixed file and web answers, streaming chips, dropped unmatched citations and accessible names.
- `components/web-sources-popover.test.ts`: the tester's regression test for the misplaced popover.

Not changed: search, billing, providers, `config/`, API routes, copy, export and read-aloud text, Orbit Mode's own code. No new dependencies and no migrations.

## How it was tested

- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test` (with `TAVILY_API_KEY` unset): 143 files, 1454 tests passed. The existing `[S#]` and export tests are unedited. With `TAVILY_API_KEY` exported in the shell, 4 tests in `app/api/chat/route.test.ts` fail for an unrelated reason: they expect no web search tool. Noted in the handoff.
- `npm run build`: pass
- **Student-tester, phone 375×812 and desktop 1280×800** (synthetic sources, `LIVE_MODELS` off, using a harness built from the real components, CSS and reply markup):
  - Round 1 found 4 bugs, all fixed:
    - the popover appeared off-screen or under the next reply;
    - a pinned popover stayed open after keyboard focus left;
    - the "+N more" accessible name didn't match its text;
    - the "View all sources" tap target was too small.
  - Round 2 found no bugs.
  - No horizontal page scroll at 375 px, even with 10 sources.
  - Text contrast was at least 5.27:1 across 10 theme and mode combinations.
  - Report: `docs/reviews/feature-138-web-answers-1-tester.md`.

## Reviewer verdict

PASS (round 2, commit 48742f7). Review: `docs/reviews/feature-138-web-answers-1.md`.

## Human review required

None. Display-only change. It touches no auth, signup, billing, `config/economics.ts`, migrations or paid calls.

## Not verified yet

- Not checked in the signed-in chat with real saved replies. The only database is the shared Supabase project, so the tester used a harness.
- Real streaming of the `done` event was simulated.
- Not tried on real touch devices or non-Chromium browsers.
- Next step: after deploy, check one real web-search reply on phone and desktop (Sources row, chip popover near the right edge, "View all sources"). Then PR 2 adds the "Related" follow-up questions.

## Rollback

Revert this PR's squash commit. There is no data or config to undo.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
