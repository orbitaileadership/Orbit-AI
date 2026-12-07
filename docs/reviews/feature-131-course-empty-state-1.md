# Feature #131 review — course library empty state (PR 1 of 1)

Branch: `feature/131-course-empty-state-1` · Issue: [#131](https://github.com/orbitaileadership/Orbit-AI/issues/131) · Risk: **safe** (UI-only; nothing under "Needs a human" in `docs/code_review.md` is expected to change).

## Goal

P1: a student with zero courses sees one clear message ("Your semester starts here") and a single main-area action, "Create your first course", in All courses and in the Dashboard's "Your courses" section, instead of an empty search box, a grid/list toggle and competing buttons. Engineering acceptance: Noah; product acceptance: Jake.

## In scope

- `components/course-hub.tsx`, the course-list block (`view === 'library'` and `view === 'home'`, currently lines ~69 and ~77–79):
  - empty-state button label "Upload a syllabus" becomes "Create your first course", still calling `p.onImport()` (the existing new-course dialog with syllabus upload and "Enter course manually instead");
  - when `courses.length === 0` and `!p.loading`: hide the `ViewToggle`, the `hub-toolbar` (search box and "Name · A–Z" label), and on the library view the page-heading "Create course" button.
- One component test, `components/course-hub.test.tsx`, covering zero courses, loading, and one-or-more courses.
- Review, tester report, feature handoff and PR description files.

## Out of scope

- Sidebar "New course" button and sidebar text ("Your courses will appear here.").
- Dashboard quick-action cards ("Start with a syllabus" / "Create a course"), Calendar view, course detail views and tabs.
- Course creation, syllabus import, `components/course-workspace.tsx` dialog behaviour, APIs, database, migrations, model calls, config.
- New illustrations, icons, CSS tokens or copy beyond the button label. `components/course-hub.css` should not need to change; if it does, the change must be minimal and use existing tokens.
- New dependencies (no `@testing-library/*`, `jsdom` or `happy-dom`; Vitest runs in the `node` environment and existing component tests use `react-dom/server` `renderToStaticMarkup`).

## Done checklist

Each item is proven by the named evidence. "Tester" means the student-tester's browser report at 375×812 and 1280×800 with synthetic accounts and data, demo replies only (`LIVE_MODELS` off).

1. **Library, zero courses (desktop and phone).** All courses with zero courses shows the "Your semester starts here" heading and existing body copy, and exactly one button in `<main>`: "Create your first course". No search box, no "Name · A–Z" label, no grid/list toggle, no page-heading "Create course" button. Proof: tester at 375×812 and 1280×800 (count of buttons inside `main.hub-main`), plus code inspection of the conditions in `course-hub.tsx`.
2. **Dashboard, zero courses.** Dashboard's "Your courses" section with zero courses shows the same message and single "Create your first course" button, with no search box, sort label or toggle. The quick-action cards above it stay unchanged (out of scope). Proof: `course-hub.test.tsx` (initial view is `home`) asserts the label is present, "Upload a syllabus" is absent, and `Search courses`, `hub-sort-label` and `View layout` are absent; tester confirms at both sizes.
3. **Button opens the existing dialog.** Clicking "Create your first course" calls `onImport` with no course argument and opens the existing new-course dialog offering syllabus upload and "Enter course manually instead". Proof: code inspection (`onClick` still calls `p.onImport()`); tester clicks it at both sizes.
4. **Creating a course restores the normal library.** After creating a course by manual entry (synthetic name), All courses shows the course card, search box, "Name · A–Z" label, grid/list toggle and heading "Create course" button, exactly as on main. Proof: tester; `course-hub.test.tsx` "one or more courses" case asserts search, sort label and toggle are rendered alongside the course card.
5. **Loading state.** While `loading` is true, the loading status ("Loading your workspace…") shows and neither the empty state nor the "Create your first course" button renders. Proof: `course-hub.test.tsx` loading case; tester with throttled network.
6. **Load error / network failure.** When courses fail to load, the existing behaviour is kept and the empty state is not shown as if the student had no courses, or any change from main is reported. Proof: tester with offline/failed course request; reviewer compares to main behaviour. A pre-existing defect here is reported but does not block this PR unless the diff causes it.
7. **No-match state unchanged.** With one or more courses, searching a non-matching name shows "No matching courses", "Try a different course name." and a "Clear filters" button that clears the query. Proof: tester; code inspection that the `courses.length` branch is unchanged.
8. **Courses without `course_data`.** The component counts only courses with `course_data` (`courses` filter at line ~37). Behaviour for such rows is unchanged from main (they count as zero for this state). Proof: code inspection; test may include one such row if the updater relies on it.
9. **Accessibility basics.** "Create your first course" is a real `<button>` with that visible name, reachable by Tab, activated by Enter and Space, with a visible focus ring; no hidden control remains in the tab order (hidden controls are not rendered, not just visually hidden). Proof: tester keyboard pass at 1280×800; test asserts hidden controls are absent from markup.
10. **Contrast and tokens.** Message text and the `hub-primary` button keep existing Orbit tokens and `hub-*` styles; text and button contrast is at least 4.5:1 in light and dark themes. No raw colours added. Proof: diff inspection (no new colour values); tester measures computed colours in light and dark at both sizes.
11. **Layout.** No horizontal overflow and no stray gap where the toolbar/toggle were, at 375×812 and 1280×800; phone sidebar open/close still works. Proof: tester screenshots kept outside the repository, and report.
12. **Signed-out and another student's data.** Signed-out visits to the courses page and course APIs show no course data (unchanged); student B never sees student A's courses or the non-empty library because of this change. Proof: tester signed-out check and two synthetic accounts; diff inspection confirms no API, route, auth or query change.
13. **Scope and size.** `git diff --stat main...HEAD` lists only `components/course-hub.tsx`, `components/course-hub.test.tsx` and the review, tester report, handoff and PR description files (any `course-hub.css` change must be justified per "Out of scope"). The production change is a few lines. Proof: reviewer diff inspection.
14. **Checks.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass. Proof: reviewer reruns where possible and records results; updater's post-PASS run.
15. **Tester sign-off.** Student-tester report shows no open bugs for items 1–12. Proof: tester report file in `docs/reviews/`.
16. **Release path.** Updater writes the feature handoff (`docs/handoffs/<YYYY-MM-DD>-course-empty-state.md`) and PR description (`docs/reviews/feature-131-course-empty-state-1-pr.md`) containing `Part of #131`, then turns on auto-merge (`gh pr merge --auto --squash`) after reviewer PASS and passing checks, unless a human-review trigger appears in the diff, in which case it adds `needs-human` instead.

Testing note: the Vitest environment is `node`, so the test can render only the initial `home` view with `renderToStaticMarkup`. The library-only part (heading "Create course" hidden) is proven by the tester in the browser and by code inspection. Adding a prop or export solely to reach the library view in tests is acceptable only if it is minimal and does not change runtime behaviour; adding a DOM test dependency is not.

## Safeguards

- Server-side secrets: no keys or provider calls added to client code. Expected untouched; verified by diff.
- No student message content in logs: no logging added. Verified by diff.
- Ownership and RLS: no route, query or data-access change. Verified by diff; item 12.
- Reserve → call → reconcile: no billable call added. Verified by diff.
- No silent model substitution, dropped history, invented citations: not touched. Verified by diff.
- Payments disabled: not touched.
- Config values stay in `config/`: no model IDs, limits or flags added.
- Design tokens: existing `app/globals.css` tokens and `hub-*` classes only (item 10).
- Synthetic data only; no screenshots, harnesses or logs committed.

## Human review needed

None expected. The approved change is UI-only in `components/course-hub.tsx` plus a test. If the diff touches `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code, `supabase/migrations`, or anything making live paid model calls, the reviewer writes HUMAN REVIEW REQUIRED naming those files and the PR takes the `needs-human` path. Live model tests are not allowed for this feature.

## Rounds

### Round 0 — 2026-12-06

Checklist written on `feature/131-course-empty-state-1` before any application code. Classification: safe. Implementation, tester report and checks pending.
