Part of #131

## What students can now do

A student who has no courses yet sees one clear button, "Create your first course", on the Courses Dashboard and on All courses. The empty search box, sort label, grid/list switch and the extra "Create course" button no longer appear when there is nothing to search or sort. Once a course exists, everything looks and works as before.

## What changed

**Course hub UI** (`components/course-hub.tsx`)
- With zero courses: the search toolbar and layout toggle are hidden, and on All courses the heading "Create course" button is hidden.
- The empty-state button now reads "Create your first course" (was "Upload a syllabus"). It still opens the same dialog, which offers syllabus upload or manual entry.
- Added a test-only `initialView?` prop (defaults to the Dashboard; students always start there).

**Tests** (`components/course-hub.test.tsx`, new, 5 tests)
- Zero courses on Dashboard and All courses: one "Create your first course" action, no search, sort or toggle.
- Loading shows only the loading state.
- With courses: cards, search, sort label, toggle and heading button are present.

No API, database, auth, config, CSS or dependency changes.

## How it was tested

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test` with `TAVILY_API_KEY` unset: 1365/1365 passed. Pre-existing environment issue: with `TAVILY_API_KEY` set locally, 4 tests in `app/api/chat/route.test.ts` fail; this PR doesn't touch that file.
- `npm run build`: passed.
- Student-tester, phone (375×812) and desktop (1280×800), light and dark: zero-course Dashboard and All courses, button by click/Enter/Space, manual course creation (one request on double-click), loading, offline and 500 errors, no-match search, keyboard focus, contrast (lowest 4.79:1), no horizontal overflow, phone sidebar. Signed-out: `/chat` redirects to login and course APIs return 401. No bugs caused by this PR. Report: `docs/reviews/feature-131-course-empty-state-1-tester.md`.

## Review

Reviewer verdict: **PASS** (round 1). Review file: `docs/reviews/feature-131-course-empty-state-1.md`.

HUMAN REVIEW REQUIRED: none. The diff touches nothing under "Needs a human".

## Not verified yet

- Signed-in screens were tested with a fake-fetch harness (real app components, synthetic course data), not a real signed-in Supabase session. No real two-account database check; the diff does not touch data access.
- Not checked in staging. Next step: open Courses with a fresh synthetic account on staging after merge.
- Known issue already on `main` (follow-up PR suggested in the handoff): if the course list fails to load, the empty state shows under the error banner with raw "Failed to fetch" text.

## Rollback

Revert the squash-merge commit on `main`. UI-only change, no data impact.

Handoff: `docs/handoffs/2026-12-06-course-empty-state.md`

🤖 Generated with [Claude Code](https://claude.com/claude-code)
