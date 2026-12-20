# Review: feature/146-orbit-only-2 (#146 PR 2)

## Goal

Students get one calm black, white and blue look with no text under 16px, and an Orbit graphic that matches the logo and is never squashed or cut off. Today text goes down to 9px and the graphic can squash and clip the Grok logo. **Priority: P1.**

Part of #146. Baseline: `origin/main` at `eec22b8`.

## In scope

- `app/globals.css`: neutral black/white surfaces with a blue accent for the default (Orbit) tokens in dark, system light and chosen light; `--text-xs` and `--text-sm` become 1rem with matching line heights; explicit sub-16px sizes fixed.
- Sub-16px sizes in `components/course-hub.css`, `components/course-workspace-revamp.css`, and explicit `text-[…px]` classes and inline sizes in student-facing TSX.
- Text size "Small" in Settings (`:root[data-text="small"] .chat-transcript { zoom: 0.92 }`, `lib/appearance.ts`).
- `components/orbit-hero.tsx`, its CSS, and the smallest change to its two callers (`orbit-chat.tsx`, `orbit-vote-panel.tsx`) needed to stop squashing and clipping.
- Small wrapping, height or width fixes where bigger text would otherwise overflow or overlap.
- The browser bar colours in `app/layout.tsx` (`themeColor`), so they match the new `--surface-000`.
- One guard test file (plus updates to existing tests that the new values make wrong).

## Out of scope

- Layout simplification, copy cuts and tool buttons (PRs 3, 4, 5). A label may be shortened only if it cannot fit otherwise.
- Any edit under `app/login` or `app/signup` (PR 11). `components/auth-ui.tsx` also renders there, so its 10px school name waits for PR 11 too.
- Removing the per-AI `data-theme` blocks or fonts (PR 10). Their colours stay as they are, including existing weak contrast; they must not get worse.
- Redesigning admin. Admin only has to stay usable.
- `lib/orbit/direct-context.ts`, `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`, new dependencies, new settings.

## Done checklist

"Computed size" means the browser's computed `font-size` times any `zoom` on its ancestors, measured on visible text. "Screens" are listed in item 14. Browser checks use synthetic accounts on local Supabase with `LIVE_MODELS=off`.

### Colours

1. **Black, white and blue.** Default-theme surfaces, lines and ink are neutral: no navy or blue-grey tint, page close to black in dark and white in light. Blue is the only accent. Status colours, course colours and provider logos may keep their own colour. *Proof:* reviewer reads the tokens; tester screenshots of chat, a course and Settings in both modes.
2. **All three default blocks agree.** The system-light and chosen-light blocks hold identical values, and a chosen light or dark wins over the system setting. *Proof:* guard test compares the two light blocks; tester checks system and chosen modes.
3. **Courses use the same tokens.** The two course stylesheets add no raw hex or Tailwind palette colours, and course screens follow light and dark. *Proof:* diff read; tester course screenshots in both modes.
4. **Contrast is at least 4.5:1** in light and dark for `ink`, `ink-muted` and `ink-subtle` on every surface (`000`, `100`, `200`, `300`), `on-brand` on `brand` and `brand-strong`, and `brand`, `success`, `warning` and `danger` on each surface where they are used as text (`danger` on `danger-surface` too). Gradient text and the send button icon stay readable at their weakest point (4.5:1 for text, 3:1 for icons and large headings). *Proof:* guard test for token pairs; reviewer computes the gradient stops.
5. **Focus is visible.** Focus outlines are at least 3:1 against every default surface in both modes. *Proof:* guard test or reviewer calculation; tester tabs through chat, Settings and a course.

### 16px minimum

6. **Enforced by the tokens.** `text-xs` and `text-sm` both compute to 16px with a line height of at least 1.25, with no mass rename of class names. *Proof:* guard test; computed style in the browser.
7. **No smaller size left in student source.** No `text-[<16px]`, sub-1rem arbitrary sizes, inline `fontSize`, SVG text, `font-size` or `font:` shorthand below 16px in student-facing TSX and CSS. Em sizes must resolve to at least 16px: table text (0.92em), inline code (0.87em), code blocks (0.85rem), citation chips (10px) and citation popovers (0.75rem and 0.8rem). *Proof:* guard test, then browser measurement because nested em sizes can't be proven from source alone.
8. **Only these exceptions,** listed by name in the guard test with a reason:
   - letters drawn inside `aria-hidden` decorative images (file tile, provider monogram, course badge) where the same name is visible as text beside them;
   - KaTeX subscripts and superscripts;
   - admin-only files;
   - the known PR 11 leftovers: two in `app/signup/registration-form.tsx`, one in `components/auth-ui.tsx`.

   **Round 2 note (updater, on the session's instruction):** the session overruled the first exception. The issue counts labels and badges, so course badge letters and monograms must be 16px or more too, and file tiles now show an icon. The guard test has no exemption for them and requires a proven floor for any size computed from a prop.

   A citation chip's number, count badges, usage labels and calendar text are **not** exempt. The test must not skip whole student folders.
9. **The Small text setting** never shows text under 16px. Small, Medium and Large must still do something different from each other, or Small is removed and a saved `small` loads safely as Medium. No option may do nothing. *Proof:* unit test for saved `small`; tester measures the transcript at each setting, including after a reload.
10. **Form fields** compute to at least 16px, so iPhones don't zoom in on focus. *Proof:* browser measurement of the composer, search, course, calendar and settings fields.

### Orbit graphic

11. **Matches the logo.** Solid centre, one bold ring, and four large provider logos centred on the ring, like the dot in `public/brand/orbit-mark.png`. No second or dashed ring. It reads clearly in light and dark, and black logos stay visible in dark. *Proof:* tester screenshots beside the logo at both sizes used (empty chat and vote panel).
12. **Always a true circle, never cut off.** The cause is found and named in the handoff, not just hidden. Check these first: the graphic has no `shrink-0` inside a flex column (empty chat) and a flex row (vote panel), so it can shrink on one axis; the logos extend past its box; and the empty chat's `overflow-y-auto` with centred content can clip. *Proof:* measured width equals height within 1px for the graphic and ring, and all four logo boxes are inside every clipping ancestor and the viewport, through a full rotation, at 375×812, 375×600, 1280×800 and 1280×500, in the empty chat and the vote panel, with a long first name and a visible error. On short screens the page scrolls to show the whole graphic, including its top.
13. **States and motion still work.** Busy, chosen lead and unavailable AIs still display correctly (three logos spaced evenly, no gap or crash). Logos stay upright while moving. With system reduced motion **and** Settings → Reduced motion, nothing moves and all logos are visible. It stays `aria-hidden`, with the status still in text. *Proof:* component test for 4 logos, 3 logos and lead; tester checks both reduced-motion routes.

### Nothing breaks at the bigger size

14. **No overflow or overlap** at 375×812 and 1280×800, in light and dark. No page scrolls sideways (`scrollWidth <= clientWidth`); no text is cut off, overlapped or pushed outside its button; every control can be reached. Intentional inner scrollers (code, tables, calendar, starter chips) may scroll. *Proof:* tester report has a row per screen:
    - home, contact, feedback, privacy, terms, waitlist, reset;
    - login and signup (look only);
    - empty Orbit chat, Orbit chat with a long reply (code, table, maths, citations, sources, Related questions), vote panel;
    - one old provider chat for each of the four AIs;
    - sidebar and app rail, model menu, tools menu, search, usage meter;
    - course list and each course tab, calendar views, quiz and flashcards, folder browser, archived items;
    - plugins, every Settings tab, connector, mail, GitHub, project and document preview dialogs.

    Anything that can't be opened locally is listed as not checked, with the reason.
15. **Empty, loading and error states** are readable and fit: no chats, no courses, failed send with the network off, upload error, sign-in error, exhausted usage. The typed message is not lost on a failed send. *Proof:* tester report at both sizes.
16. **Admin stays usable.** Analytics and feedback pages open with no unreadable or overlapping controls. Wide tables may scroll inside their own box. *Proof:* tester check at 1280×800, or marked not verifiable with a source read if no local admin account exists.
17. **Old provider chats still work** with their own themes, and meet the 16px minimum. Contrast there is no worse than on `main`. *Proof:* guard test covers sizes; diff shows those colour values unchanged or improved.

### Access and accessibility

18. **Access is unchanged.** Signed out, `/chat` and a course link still lead to login, and signed-out API calls still return 401. Another student's chat or course link shows none of its content. *Proof:* tester checks with two synthetic accounts; diff touches no route, `proxy.ts`, `lib/auth` or data code.
19. **Accessibility basics.** Every existing label, role and `alt` is kept. Menus and dialogs still open, close with Escape and return focus. Touch targets do not shrink. At 200% browser zoom on desktop, chat and Settings stay usable. *Proof:* diff read; tester keyboard pass.

### Tests and release

20. **Guard test is cheap and real.** It runs in `npm test`, adds no dependency, needs no browser, and covers items 2, 4, 6, 7 and 8. It fails if a student component gains `text-[11px]`, the CSS gains `font: 600 10px/1 …` or `font-size: 0.8rem`, or `--ink-subtle` is made too light. *Proof:* reviewer tries each change temporarily and restores it.
21. **Existing tests stay honest.** `app/chat/sidebar-contrast.test.ts` still checks every theme at 4.5:1. Its thresholds are not loosened and no test is removed to get a pass. *Proof:* diff read.
22. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, run through the clean-environment wrapper. *Proof:* reviewer re-runs them and records results.
23. **Small diff.** Only the files in scope plus tests, this review, the tester report, the handoff and the PR description. No screenshots, scripts or harnesses. *Proof:* `git diff --stat origin/main...HEAD`.
24. **Handoff and PR.** `docs/handoffs/<date>-orbit-only.md` is created or updated with the graphic's root cause, the decisions made, and the three PR 11 leftovers. The PR says `Part of #146` and ends with auto-merge once it passes.

## Safeguards that apply

- No secrets in client code, files, screenshots or the report. No student message content in logs. Synthetic `orbitonly-*@example.test` accounts only; no production Supabase.
- Ownership checks, RLS, email eligibility and early-access rules untouched.
- No billable call is added or changed, so reserve → call → reconcile is untouched. `LIVE_MODELS` stays off: the issue says live tests are not allowed.
- No silent model substitution. Partial-answer warnings, context notices, demo labels and citations stay visible and truthful.
- Payments stay disabled. Model IDs, prices, limits and flags in `config/` unchanged.
- Colours come from `app/globals.css` tokens and `components/brand.tsx`. Provider logos are not redrawn or recoloured beyond the existing dark-mode inversion, and nothing new suggests endorsement.

## Human review needed

None planned, so this PR is safe. Login and signup change only through shared tokens.

**HUMAN REVIEW REQUIRED** applies if the diff touches `app/login`, `app/signup`, `lib/auth`, `proxy.ts`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, or anything that could make a live paid call. The fix for an accidental touch is to take it out of this PR.

## Rounds

### Round 1: 2026-12-19, `198543d`

**Verdict: CHANGES_REQUESTED.** Two small fixes, then the tester's retest.

Checklist item 8 is amended by the feature session: course badge letters are no longer exempt and must be 16px or more. They now are.

Problems:

1. `components/folder-activity.tsx:238` — the confirm button for dangerous folder actions (such as delete) is still `bg-danger text-white`, which is 2.52:1 in dark mode (item 4). `main` has the same problem, but this PR fixed the other three buttons of this kind and missed this one. Done when it uses `text-surface-000` like them.
2. `components/sidebar-section.tsx:41` — `has-[[role=menu]]:overflow-visible` fixes the clipped chat menu, which the tester marked as not caused by this PR. It is #145's finding CHAT-3, and `components/sidebar-section.chat-audit.test.tsx` still lists it as an open bug with `it.fails`, so that test would now be wrong. Done when the class is removed and the bug is left to #145 (`min-w-0` may stay if the bigger text needs it).

Suggestions, not blocking:

- `app/design-tokens.test.ts:84` — the guard misses `font:10px/1 x` (no space after the colon), `font-size:small` and `zoom:.9`. The course stylesheets are minified, so the first is a realistic slip. None is in the source today.

Items:

| Items | Result |
|---|---|
| 1, 2, 3 | Met: token diff read, light blocks identical, no new hex in course styles |
| 4 | Not met: problem 1. All token pairs pass |
| 5 | Met by tokens and by source for the two fixed fields; retest to confirm in the browser |
| 6, 7, 9, 10 | Met: guard test and tester measurements |
| 8 | Met as amended; retest to confirm badges and file tiles in the browser |
| 11, 12, 13 | Met: tester measurements and component tests. Cause was a shrinkable flex child; now `shrink-0` with logos inside the box |
| 14, 15 | Waiting for the retest (Gemini message box, saved quizzes, "Archive" on phone). "Failed to fetch" and the off-screen error are deferred to PR 3; phone month view and green course colours to PR 4 |
| 16, 17 | Met: admin usable; per-AI colour values unchanged |
| 18, 19 | Met: no route, auth or data code changed; labels and roles kept |
| 20 | Met: temporary `text-[11px]`, `font:600 10px/1`, `0.8rem` and a lighter `--ink-subtle` each failed the test (run on a copy) |
| 21 | Met: `sidebar-contrast.test.ts` unchanged and passing |
| 22 | Lint and tests pass. Typecheck and build: see below |
| 23 | Not met: problem 2. No throwaway files or dependencies |
| 24 | Due after PASS |

Overlap with #145: local branches `feature/145-student-audit-3` and `-5a` both merge with this one without conflicts. The only functional overlap is problem 2.

Safeguards: met. No secrets, logging, billing, model, config limit, auth or migration change.

Checks run by the reviewer:

- `npm run lint`: pass.
- `npm test`: pass, 158 files, 1575 passed, 9 expected failures.
- `npm run typecheck`: failed only in `.next/dev/types/routes.d.ts`, a generated file garbled while the tester's dev server was running. `tsc` without `.next/dev` passes.
- `npm run build`: compiled, then stopped on the same generated file. Not verified here; rerun both with the dev server stopped.

Human review: none needed. No "Needs a human" file is touched.

### Round 2: 2026-12-20, `d85c629`

**Verdict: PASS.**

- Round 1 problem 1 fixed: `components/folder-activity.tsx:238` uses `text-surface-000`.
- Round 1 problem 2 fixed: the menu override is gone from `components/sidebar-section.tsx`; the bug stays with #145 (CHAT-3).
- The guard test now also catches `font:10px/1 x`, `font-size:small` and `zoom:.9`, each with its own case.
- Nothing else changed since `198543d`. The tester's round 2 found no open bugs, which closes items 4, 5, 8, 14, 15 and 23.

Deferred by the feature session, not blocking: "Failed to fetch" and the off-screen error (PR 3), phone month view and green course colours (PR 4), weak greys in the old provider themes (PR 10), three sign-up and sign-in text sizes (PR 11).

Not checked: real phones, live-model flashcards and connected accounts. The dangerous folder action button was checked with a test button, not the real card.

Checks run by the reviewer, with no dev server running: lint, typecheck and build pass. Tests pass: 158 files, 1575 passed, 9 expected failures.

Still to do before auto-merge: the handoff entry and PR description (item 24).

Human review: none needed.
