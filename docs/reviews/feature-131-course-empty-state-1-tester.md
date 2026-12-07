No bugs found

No bugs were caused by this PR. One minor issue already on `main` is listed below for follow-up. It does not block this PR (checklist item 6).

## Scope and environment

- Date: December 6, 2026. Branch `feature/131-course-empty-state-1`, commit `b0dde5a`. Demo replies only. `LIVE_MODELS` was forced off for the dev server process (`LIVE_MODELS=off npm run dev -- -p 3131`). The worktree `.env.local` has `LIVE_MODELS=on`, but the process environment overrode it. No live model calls were made.
- Real app on port 3131: used for signed-out page and API checks only.
- Signed-in screens: I did not create accounts in the shared Supabase project, because waitlist mode is on and the database is shared. I ran the real `StudentApp` (with the real `ChatApp`, `CourseWorkspace` and `CourseHub` from this commit) in a throwaway Next fixture outside the repository, on port 3132. It used an in-page `fetch` stub with synthetic per-account course lists (`student-a@example.test` / `student-b@example.test`), plus modes for a slow network, an offline network and a 500 error. Fixture location: `C:/Users/noaht/AppData/Local/Temp/claude/s/716830919661/scratchpad/fx/` (not committed).
- Browser: Claude desktop built-in browser at 375×812 and 1280×800, light and dark (`prefers-color-scheme` emulation). DOM measurements were taken from the live page with computed styles. Screenshots were viewed but not saved.

## Results by check

| # | Check | Result |
|---|---|---|
| 1 | All courses, zero courses (desktop and phone) | **Pass.** The only button inside `main.hub-main` is `["Create your first course"]`. No search box, no `hub-sort-label`, no `View layout` toggle and no heading "Create course" button. Heading, subtitle, "Course library", "Your semester starts here" and body copy are present. |
| 2 | Dashboard "Your courses", zero courses | **Pass** at both sizes. The message and "Create your first course" show, with no search, sort label or toggle. The quick-action cards are unchanged (out of scope). |
| 3 | Button opens existing dialog | **Pass.** Click, Enter and Space each open "Your semester, organized." with syllabus drop and "Enter course manually instead". Escape closes it and focus returns to the button. On phone the dialog fits in 375px with no horizontal scroll. |
| 4 | Create course manually → normal library | **Pass.** Created "Chimie Générale 1301 🧪" (accents and emoji). A double-click on "Confirm course" sent only one `POST /api/courses`. All courses then showed the card, search box, "Name · A–Z", grid/list toggle and the heading "Create course". |
| 5 | Loading state | **Pass.** With a 5 s delay on `/api/courses`, the page showed only "Loading your workspace…" with skeletons, and no empty state or button. After loading it showed the zero-course empty state. |
| 6 | Load error / offline | **Pass for this PR. The issue already exists on `main`, see below.** The error banner shows, "Reload" retries, and after the network recovers the real course list loads. |
| 7 | No-match state | **Pass.** "Astrophysics 9999" shows "No matching courses", "Try a different course name." and "Clear filters". Clear filters empties the query and the course card comes back. |
| 8 | Courses without `course_data` | **Pass** (code inspection plus the unit test that uses a `course_data: null` row). The behaviour is unchanged from `main`. |
| 9 | Keyboard | **Pass** at 1280×800. Tab order goes from the sidebar to "Create your first course" to "Back to chat". The 2px solid brand focus outline is visible (light `rgb(21,87,224)`, dark `rgb(77,163,255)`). The hidden controls are not rendered at all, so none of them are in the tab order. |
| 10 | Contrast | **Pass.** Light: button 6.05:1, heading 18.96:1, body 7.52:1, subtitle 7.07:1. Dark: button 7.1:1 at rest and 4.79:1 in the hover/focus state, heading 17.94:1, body 8.76:1. No new colour values appear in the diff. |
| 11 | Layout | **Pass.** `scrollWidth - innerWidth = 0` and no element extends past the viewport, at both sizes and in both themes. The gap from the section heading to the empty card is 18px, with no leftover toolbar row. The phone sidebar opens with the hamburger, and choosing "All courses" closes it. The button is 181×42 px. |
| 12 | Signed-out / other student | **Pass.** On the real server at 3131: `/chat` returns 307 to `/login`. `/` shows the landing page. `GET /api/courses`, `GET /api/courses/<uuid>`, `GET /api/courses/source`, `GET /api/course-calendar`, `POST /api/courses` and `PATCH /api/courses/<uuid>` all return `401 {"error":"not_signed_in"}`. `DELETE /api/courses/<uuid>` returns 405. The diff changes no API, query, route or auth code. I did not test two-account RLS live (see "Not checked"). |

Unit and suite checks: `npx vitest run components/course-hub.test.tsx` gave **5/5 passed**. `npm test` with `TAVILY_API_KEY` unset gave **138 files / 1365 tests passed**.

## Issue already on main (does not block)

**Minor: a failed course load looks like "you have no courses".**

- Where: Courses → Dashboard or All courses, any size. Cause: `components/course-workspace.tsx`. On a load error it sets the error and `loading=false` while `courses` stays `[]`, so `CourseHub` renders the zero-course state.
- Steps: 1) Sign in as a student who has at least one course. 2) Go offline, or make `/api/courses` fail. 3) Open Courses.
- Expected: an error state that does not suggest the student has no courses.
- Actual: the banner shows "Failed to fetch" (offline) or "Could not complete that action. Please try again." (500), with Reload and Dismiss. Below it the page shows "Your semester starts here" and "Create your first course". On `main` the same thing happens, but the button reads "Upload a syllabus" and there are search/toggle controls. This PR only changes the label and hides those controls. The new label ("first course") makes the misleading message a little stronger, and the raw "Failed to fetch" text is not student-friendly. Reload recovers correctly, and nothing is lost.
- Suggested follow-up (separate PR): pass a load-error flag to `CourseHub` and show a retry state instead of the empty state.

## Not checked

- Live two-account RLS and a real signed-in session: I created no synthetic accounts in the shared Supabase project. Ownership is unchanged by the diff and is covered by existing route tests. Account isolation in the fixture is only the stub's own data, so it is not evidence.
- Syllabus upload/extraction: that needs storage and an extraction model call, it is out of scope, and live models are not allowed.
- Browser network throttling: I simulated it with a delayed `fetch` stub, not real throttling.

## Files

Test files added or changed: none. Repository file added: this report only. Scratch fixture and logs: `C:/Users/noaht/AppData/Local/Temp/claude/s/716830919661/scratchpad/`.
