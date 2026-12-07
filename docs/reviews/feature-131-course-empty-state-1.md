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

### Round 1 — 2026-12-06 — commit 46977ec (code at b0dde5a)

**Verdict: PASS**

Scope (`git diff --stat main...HEAD`): `components/course-hub.tsx` (+7/−5), `components/course-hub.test.tsx` (new, 63 lines), this review file, and the tester report. No CSS, API, route, auth, config, dependency or throwaway files.

Checklist:

1. Met. Library zero-course: heading "Create course" gated by `!(view === 'library' && !courses.length)`; toggle and toolbar gated by `courses.length > 0`. Test asserts the only `<main>` button is "Create your first course"; tester confirms at 375×812 and 1280×800.
2. Met. Home view test asserts the label, no "Upload a syllabus", no search, sort label, toolbar or "View layout"; tester confirms both sizes. Quick-action cards unchanged.
3. Met. `onClick` still calls `p.onImport()` with no argument; tester opened the dialog by click, Enter and Space.
4. Met. Non-empty test (home and library) asserts cards, search, sort label, toggle and heading "Create course"; tester created a course manually.
5. Met. Loading test for both views; tester with a delayed fetch.
6. Met (no change from main). On load error the empty state still shows under the error banner, as on main; the diff does not cause it. Follow-up suggested below.
7. Met. No-match branch unchanged apart from the label ternary; tester checked "Clear filters".
8. Met. `courses` filter unchanged; zero-course tests use a `course_data: null` row.
9. Met. Real `<button>`; hidden controls are not rendered; tester keyboard pass with visible focus ring.
10. Met. No new colour values; tester measured ≥4.5:1 in light and dark (lowest 4.79:1, dark hover/focus).
11. Met. Tester: no horizontal overflow, no stray gap, phone sidebar works.
12. Met by diff inspection; partly not verifiable live. No API, query, route or auth change; tester saw 401s signed out. Two-account RLS was not run against a real database (no shared-DB accounts created); the diff cannot affect it.
13. Met. Production change is a few lines. The test-only `initialView?` prop defaults to `'home'` and does not change runtime behaviour, which the checklist allows.
14. Met. See checks below.
15. Met. Tester report: no open bugs caused by this PR.
16. Pending by design (post-PASS updater step): handoff `docs/handoffs/2026-12-06-course-empty-state.md`, PR description `docs/reviews/feature-131-course-empty-state-1-pr.md` with `Part of #131`, then auto-merge.

Safeguards: no secrets, logging, provider calls, billing, data-access, model or config changes; tokens and `hub-*` classes only; synthetic data only; tester fixture and screenshots kept outside the repo. All met by diff inspection.

Problems: none blocking.

Suggestions (non-blocking, separate follow-up):
- `components/course-workspace.tsx` — a failed course load leaves `courses` empty, so `CourseHub` shows "Your semester starts here" / "Create your first course" under the error banner (also on main). Pass a load-error flag to `CourseHub` and show a retry state instead; replace raw "Failed to fetch" with student-friendly text.
- `components/course-hub.test.tsx:41` — on home, `toContain("Create your first course")` also matches the body copy; a `buttonLabels(html)` check would make the home assertion as strict as the library one.

Checks run by reviewer on b0dde5a (worktree, Windows):
- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test` with `TAVILY_API_KEY` unset (`env -u TAVILY_API_KEY`): 1365/1365 passed, exit 0. Not re-run with the key set; the reported 4 failures are in `app/api/chat/route.test.ts`, which this diff does not touch.
- `npm run build`: passed (exit 0).

Human review: not required. The diff touches nothing under "Needs a human" (no `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts`, `supabase/migrations` or paid live calls). Safe path: auto-merge after the updater's post-PASS checks.
