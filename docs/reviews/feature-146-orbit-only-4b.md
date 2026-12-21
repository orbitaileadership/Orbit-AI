# Review: feature/146-orbit-only-4b (#146 PR 4b)

## Goal

Students can use the Plugins page, Settings (including Usage and Billing) and Orbit's smaller dialogs on a phone and a laptop without crowded rows, tiny buttons, repeated or school-specific wording, or menus that won't close. Today the Add menu ignores Escape and outside taps (PLUGINS-5), GitHub's sheet says "Public repositories already work" twice (PLUGINS-9), the "Soon" button is 54×26 px on a phone (PLUGINS-10), and Outlook's text mentions Western for every student (PLUGINS-11). **Priority: P1.**

Part of #146. PR 4 was split on December 20 (issue comment): 4a is courses, quizzes and calendar; 4b is plugins, settings and dialogs. Both are safe. Baseline: `origin/main` at `13efd4d` (#146 PRs 1, 2 and 5 merged; #145 PR 3, the plugin privacy fix, merged as `90f7de4`).

## In scope

Files 4b may change (plus their `*.test.ts(x)` files):

- Plugins: `components/plugins-page.tsx`, `components/plugin-connect.tsx`, and student-facing copy only (`tagline`, `description`, `examples`) in `lib/plugins/catalog.ts`.
- Settings: `components/settings-dialog.tsx` (every tab, including Usage, Billing, Memory, Import and Courses), `components/usage-meter.tsx`, `components/import-context.tsx`, `components/import-history.tsx`.
- Dialogs not owned by PR 3 or 4a, **style and copy only**: `components/project-dialog.tsx`, `components/archived-chats.tsx`, `components/search-chats.tsx`, `components/export-menu.tsx`, `components/feedback-form.tsx`, `components/account-menu.tsx`, `components/github-dialog.tsx`, `components/mail-dialog.tsx`, `components/onedrive-dialog.tsx`, `components/connector-dialogs.tsx`, `components/folder-dialog.tsx`.
- Shared styles in `app/globals.css` only if a 4b screen needs them, using existing tokens (no new colour values). Admin pages must stay usable after any shared-style change.
- Less common actions move into a "…" menu or a closed `<details>` section. **No action is removed.**
- Fixes for #145 PLUGINS-5, 9, 10 and 11 (`docs/STUDENT_FEATURE_AUDIT.md`), and updating those four entries in the audit as fixed in #146 PR 4b.
- The feature handoff `docs/handoffs/2026-12-19-orbit-only.md`, the tester report `docs/reviews/feature-146-orbit-only-4b-tester.md` and the PR description `docs/reviews/feature-146-orbit-only-4b-pr.md`.

## Out of scope

- **PR 3's files** (being built in `/home/user/Orbit-AI`): `components/orbit-chat.tsx`, `components/orbit-tools.tsx`, `app/chat/chat-app.tsx`, `app/chat/start-app.ts`, `components/file-chip.tsx`. 4b changes none of them. If a 4b change seems to need one (for example a renamed prop), the updater reports it instead.
- **PR 4a's files** (being built in `/home/user/Orbit-AI-4a`): `components/course-*.tsx`, `components/course-hub.css`, `components/course-workspace-revamp.css`, `lib/courses/*`, `docs/COURSE_WORKSPACE.md`.
- **#145's plugin privacy fix and its remaining PRs.** No #145 PR or branch is open right now (checked with `gh api "repos/orbitaileadership/Orbit-AI/pulls?state=open"`: none open; no remote `feature/145-*` branch). #145 PRs 2 (files), 4 (courses) and 5 (chat, web search, memory, import and others, including PLUGINS-8) are still to come. 4b must not touch:
  - `lib/plugins/state.ts`, `lib/folder/helper-client.ts`, `lib/folder/browser-fs.ts`, `lib/browser-data.ts`, `lib/connectors/*`, `components/sign-out-form.tsx`, `app/login/actions.ts`;
  - how plugins, skills, connector sign-ins, the computer folder, auto-approve or the Orbit Helper pairing are stored, claimed, cleared or saved; the sheet "busy" lock (`Sheet busy`, disabled buttons while saving) and failed-save alert from #145 PR 3; every Sign out button's `clearingFirst(signOut)` wiring;
  - `components/tools-menu.tsx` (PLUGINS-8, #145 PR 5), `lib/import/*` (TOOLS-7), `app/api/memories/*` (TOOLS-6), `app/api/plugins/*`, `app/api/extensions/*`.
- **Moving plugins or connected apps into Orbit.** That is #146 PR 8. Orbit's Tools button gains nothing in 4b.
- PLUGINS-1, 2, 3, 4, 6, 7 and 8. PLUGINS-7 (Back leaves Orbit) needs `app/chat/chat-app.tsx` and stays for a later PR.
- Removing any AI picker or any mention of ChatGPT, Claude, Gemini or Grok as separate chats (PR 10).
- Any change to `app/api/`, `config/` (prices, allowances, limits, model IDs, flags), `lib/billing`, `config/economics.ts`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `supabase/migrations`, routing or prompts. Payments stay off.
- Plugin ids, scopes, `auth`, `permissions`, actions and their model-facing descriptions in `lib/plugins/catalog.ts`.
- Admin pages, except through shared styles. `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`, new dependencies, new settings, new design tokens.

## Done checklist

Browser checks use synthetic accounts on local Supabase, `LIVE_MODELS=off` (run through `/tmp/claude-0/s/782726663303/scratchpad/safe-env.sh`), at 375×812 and 1280×800, in light and dark, and at Chat text size Large where it applies. "Sideways scroll" means `document.scrollingElement.scrollWidth > clientWidth`, or the same on the open dialog's scroll box.

### #145 fixes

1. **PLUGINS-5: the Add menu closes** on Escape, on a tap or click outside it, and after choosing an item. Escape returns focus to the Add button. It opens from the keyboard, its items are reachable with Tab or arrow keys, and it still works by mouse (it no longer depends only on `onMouseLeave`). Create skill and Upload skill still work. *Proof:* component test in `components/plugins-page.*.test.tsx` for Escape, outside pointer-down and focus return; tester at both sizes, keyboard and touch.
2. **PLUGINS-9: GitHub says it once.** With GitHub sign-in not set up, the GitHub sheet shows the "public repositories work without signing in" message exactly once. When sign-in is set up, the existing connect flow and its text are unchanged. *Proof:* component test counting the sentence in the rendered sheet; tester screenshot.
3. **PLUGINS-10: Soon is a real target.** At 375px the "Soon" control (or whatever replaces it) is at least 44×44 px, its text is at least 16px with 4.5:1 contrast in both themes, it has an accessible name that says the plugin isn't available yet, and it opens the same sheet as before. *Proof:* tester measures the box at 375px; component test for the name.
4. **PLUGINS-11: no school named for everyone.** Outlook's tagline, description and examples, and OneDrive's description, read correctly for a student at any school ("school or work account" or similar). No plugin id, scope, permission or action changes. *Proof:* reviewer diffs `lib/plugins/catalog.ts` (only `tagline`, `description`, `examples` lines change); a test asserting no catalog `tagline`/`description` contains "Western".
5. **Audit updated.** `docs/STUDENT_FEATURE_AUDIT.md` marks PLUGINS-5, 9, 10 and 11 as fixed in #146 PR 4b, and PLUGINS-7 stays listed as open. The expected-failure count stays 8 (`it.fails` across the suite), since none of these four had one. *Proof:* reviewer reads; `npm test` output; `grep -rn "it\.fails"`.

### Plugins page

6. **One clear main action per screen.** The Plugins and Skills tabs, search, rows and sheets keep one obvious main action (for example Install or Connect in a plugin sheet, Add on the page). *Proof:* tester screenshots; reviewer reads.
7. **Nothing removed.** Every plugin and skill action still exists and works: tab switch, search, open a plugin, Install, Uninstall, turn on and off, Connect and Disconnect for each sign-in type, Connections sheet, Create skill, Upload skill, edit, save, delete skill, "Soon" sheets, Close (✕, Escape, outside tap). *Proof:* before/after action table in the PR description; tester runs each at least once; existing `components/plugins-page.plugins-audit.test.tsx` passes.
8. **#145 PR 3's protections still hold.** While a save runs, sheet buttons stay disabled, Escape and outside taps are ignored and ✕ still closes; a failed save is undone and its alert takes focus; GitHub/pop-up failed sign-in still shows the install result. *Proof:* existing tests from #145 PR 3 pass unchanged; reviewer confirms the diff doesn't alter the `busy` and alert code; tester runs one failed save with the network off.

### Settings, Usage and Billing

9. **Every Settings tab fits and reads at 375px:** General, Profile, Account, Usage, Billing, Privacy, Memory, Import and Courses, with no sideways scroll of the page or the dialog body. The tab strip may scroll sideways inside its own box only if every tab can still be reached by touch and keyboard and the current tab scrolls into view; otherwise it must wrap or become a list. *Proof:* tester table, one row per tab and size.
10. **Less common settings behind "…" or a closed section.** Long explanations (for example "How your budget works") stay available in a closed `<details>` or behind a short link, never deleted. *Proof:* before/after action and text table in the PR description.
11. **Usage stays truthful.** The Usage tab still shows loading, error with Try again, the meter, and (for accounts allowed to see costs) trial end, used so far and in progress. Any shortened explanation still says that an estimate is held before each reply and settled to the actual cost, and that one Orbit message can make several model calls. No "unlimited" claim. *Proof:* existing `components/usage-meter*.test.ts(x)` pass; a component test for the error state if it changes; reviewer reads the copy.
12. **Billing shows the same numbers and stays off.** Prices and allowances still come from `ECONOMICS` with no new hard-coded amounts; the subscribe control stays disabled ("Coming soon"/"Payments aren't turned on yet"); the Payments row still says students won't be charged. `config/economics.ts` and `lib/billing` are untouched. *Proof:* reviewer diff; tester screenshot.
13. **Sign out still clears first.** Settings > Account Sign out keeps `clearingFirst(signOut)` and the "Signing out…" state. *Proof:* reviewer diff; tester signs out once.
14. **The Courses tab sentence stays true.** `components/settings-dialog.tsx:508` ('Create one with "New course" in the sidebar') still matches 4a's single "New course" button. If 4b rewords it, the new text still points to that button. *Proof:* reviewer reads against 4a's branch or main at review time.
15. **Saved settings unchanged.** Theme, Chat text size (Medium, Large), width and motion save and apply as before; profile, memory toggle, memory delete and import still work. No new setting. *Proof:* existing tests pass; tester changes each appearance setting once.

### Dialogs

16. **Each in-scope dialog fits at 375px and 1280px,** with no sideways scroll, a visible close control, Escape to close where it closed before, focus moved into the dialog on open and returned on close. *Proof:* tester table, one row per dialog in scope that the diff touches, plus Settings and every plugin sheet.
17. **Connector and folder dialogs: style and copy only.** The diff to `github-dialog.tsx`, `mail-dialog.tsx`, `onedrive-dialog.tsx`, `connector-dialogs.tsx` and `folder-dialog.tsx` changes no calls into `lib/connectors/*` or `lib/folder/*`, no consent or confirmation step, and no limits. *Proof:* reviewer reads the diff hunk by hunk.

### Readability, layout and accessibility

18. **16px minimum** for all text on changed screens, including hints, badges, menu items, meter labels, `Soon`, `<summary>` text and dialog footers. No `text-[Npx]` under 16. *Proof:* `app/design-tokens.test.ts` passes; reviewer greps the diff; tester measures the smallest text per screen.
19. **Contrast 4.5:1** for all text in light and dark, including `text-ink-subtle` on each background it sits on. Disabled controls are exempt only if a visible note explains them (as 4a did). Only tokens from `app/globals.css` and `components/brand.tsx`: no raw hex, `rgb()`, or Tailwind palette colours added. *Proof:* reviewer computes any new token pair; tester spot-checks with computed styles in both themes.
20. **Labels, keyboard and focus.** Every new or moved control has a visible label or accessible name, is reachable by Tab, shows a visible focus ring and works with Enter/Space. "…" menus open, close with Escape and on outside click, and return focus to their button. *Proof:* component test for any new menu; tester keyboard pass on desktop.
21. **Touch targets at least 44×44 px** on phone for controls changed by this PR. *Proof:* tester measures.
22. **Empty, loading and error states** fit and read clearly: no plugins installed, no skills, plugin search with no match, usage loading and failed, no memories, no courses in the Courses tab, a failed plugin save and a failed settings save with the network off (form kept, retry works). *Proof:* tester report.

### Access and isolation

23. **Signed out** `/` still goes to login, and the APIs these screens use (`/api/extensions`, `/api/usage`, `/api/profile`, `/api/memories`) still answer 401. *Proof:* tester curls each signed out; no `app/api/` change in the diff.
24. **Another student's data.** A second synthetic student signing in on the same browser after the first signs out sees none of the first student's plugins, skills, connections, memories or usage. 4b doesn't change this, but the tester repeats #145 PR 3's two-account check once to show 4b didn't regress it, or says why it couldn't. *Proof:* tester report.

### Checks and scope

25. **Checks pass:** `npm run lint`, `npm run typecheck`, `npm test` (expected failures still 8) and `npm run build`, run by the updater and re-run by the reviewer. *Proof:* pasted results.
26. **Scope.** `git diff --stat main...HEAD` lists only files from "In scope" and their tests. No harnesses, screenshots, scripts, logs, temporary configs or new dependencies. None of the PR 3, PR 4a or #145 files above appears. *Proof:* reviewer reads the stat.
27. **Size fits.** Mostly class, copy and small markup changes plus focused tests. Any new component (for example a shared "…" menu) reuses an existing one where one exists (`components/chat-row-menu.tsx`, the `model-menu` style) instead of adding a duplicate. *Proof:* reviewer reads.

## Safeguards that apply (AGENTS.md)

- **Secrets server-side:** no keys or tokens in client code; connector tokens stay where `lib/connectors/*` keeps them. 4b doesn't touch that code.
- **No student message content in logs:** no new logging.
- **Ownership and RLS:** no server or query change; isolation is re-checked by item 24.
- **Reserve → call → reconcile:** no model calls are added or changed. Usage copy stays truthful about it (item 11).
- **No silent model substitution, truthful citations, explicit incomplete states:** not affected; no chat code changes.
- **Payments disabled:** item 12.
- **Config in `config/`:** no prices, limits, model IDs or flags hard-coded or changed; billing amounts keep coming from `ECONOMICS`.
- **Design tokens and branding:** items 18–19.
- **#145 privacy fix preserved:** items 8, 13 and 24, and the file list under "Out of scope".

## Human review needed

- None expected. This PR must not touch `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, or anything that makes live paid model calls. Live model tests are **not allowed** for #146.
- If the diff touches any of those paths, that part is **HUMAN REVIEW REQUIRED** and the PR gets `needs-human` instead of auto-merge.
- Otherwise the PR ends with auto-merge (`gh pr merge --auto --squash`) after PASS and passing checks, per AGENTS.md.

## Rounds

<!-- One entry per round: date, commit SHA, verdict, problems, checks run. -->

### Round 1 — 2026-12-21 — `b5565a3` — CHANGES_REQUESTED

Compared against the merge base `13efd4d` (origin/main has since moved to `99deaa8` with PR 4a; the updater merges it next round).

**Checks re-run by the reviewer** (`safe-env.sh`, `LIVE_MODELS=off`, at `b5565a3`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 162 files passed; 1,630 passed, 8 expected failures (unchanged; `grep -rn "it\.fails"` finds 8).
- `npm run build`: exit 0.

**Scope:** `git diff --stat 13efd4d...HEAD` lists 16 files, all under "In scope": the plugin, settings and dialog components, `lib/plugins/catalog.ts` (only `tagline`, `description` and `examples` lines; `description` is the details-sheet text, not sent to the model), the new test `components/plugins-page.simplify.test.tsx`, the audit, the handoff, and the review, tester and PR description files. No harness, screenshot, script, log, config, dependency, PR 3, PR 4a or #145 file. Met.

**Needs a human: not touched.** Moving the yearly and Regular prices into a closed `<details>` in Settings > Billing (`components/settings-dialog.tsx:421-425`) is display-only. The values are still read from `ECONOMICS` with no new hard-coded amount, "Coming soon" stays disabled with "Payments aren't turned on yet", and the Payments row still says students won't be charged. `config/economics.ts`, `lib/billing`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup` and `supabase/migrations` are not in the diff, and nothing makes a paid model call. No HUMAN REVIEW REQUIRED for this PR as it stands; it stays a safe change (auto-merge after PASS).

**Checklist**
1. Met. Handlers tested in `plugins-page.simplify.test.tsx`; tester passes at both sizes, keyboard and touch.
2. Met. Test counts "public repositories" once both ways; tester confirms.
3. Met. 73×44, 16px, name tested; tester measures. Soon's `text-ink-muted` passes in light and dark.
4. Met. Catalog diff is copy only; test checks no "western"/"uwo".
5. Met. Audit marks 5, 9, 10, 11 fixed; PLUGINS-7 still open; 8 expected failures.
6. Met (tester screenshots, reviewer read).
7. Met. Tester ran every action; existing audit tests pass.
8. Met. Busy and alert code unchanged in the diff; tester ran the failed save offline.
9. Met for fit; the strip's keyboard scrolling is item 3 below.
10. Met as a pattern, but the closed sections lost their marker (problem 5) and the Billing text around them is no longer true (problem 2).
11. Met by reading (copy unchanged; meter not visible in demo mode, so not verifiable live here).
12. Met (see "Needs a human" above), apart from the wording in problem 2.
13. Met. `clearingFirst(signOut)` unchanged; tester signed out.
14. **Not met.** Problem 1.
15. Met (tester changed each setting; tests pass).
16. **Not met** for plugin sheets and Settings. Problem 3.
17. Met. Connector and folder dialog hunks are classes only.
18. Met for text this PR adds (16px); `design-tokens.test.ts` passes.
19. **Not met** for the Add menu hint (problem 4). Older `ink-subtle` failures in the openai theme: see decisions.
20. Met for the Add menu. The phone strip's focus scrolling is problem 6.
21. Met for changed controls (tester).
22. **Not met** for the Courses empty state (problem 1); other states met.
23. Met. Tester: signed-out APIs 401, `/chat` 307 to `/login`; no `app/api/` change.
24. Met. Two-account check repeated; B saw none of A's data.
25. Met (above).
26. Met (above).
27. Met. Small markup and class changes; `menuDismissHandlers` is a small local helper, not a duplicate menu.

**Safeguards:** secrets, logging, ownership and RLS, reserve → call → reconcile, model substitution, citations, config values: none touched by the diff (met). Payments stay disabled (met). Design tokens: no raw colours added (met).

**Problems (most serious first; all real defects unless marked)**
1. `components/settings-dialog.tsx:517-519` — the Courses tab lists folders (`projects[provider]`, and Edit opens "Folder settings"), but its heading says "Course instructions" and the empty state says to use "New course" in the sidebar, which isn't there; a course made with "New course" never appears here. — Done: the heading, description, empty-state sentence and the strip label for this section say what it shows (folders and their instructions) and point to the control that adds one (sidebar > Folders > New folder). Keep the `courses` tab key and props; no change to `app/chat/chat-app.tsx` or its data flow. Settings search still finds it.
2. `components/settings-dialog.tsx:412` — "Both plans include…" now sits above a closed section that holds the second plan, so with it closed only one plan is visible. — Done: with the section closed, every visible sentence is true on its own (for example "Every plan includes…", or move that clause inside the section and keep the trial sentence visible). Same `ECONOMICS` values, nothing hard-coded, Coming soon still disabled.
3. `components/plugins-page.tsx:398-410` (`Sheet`) and `components/settings-dialog.tsx:108-114` — after ✕ or an outside tap (plugin sheets) and after Escape, ✕ or an outside click (Settings), focus lands on `BODY`. — Done: in all three ways of closing, focus returns to the control that opened the sheet or dialog; for Settings, opened from an account-menu item that has gone, focus goes to the account menu button (`components/account-menu.tsx` is in scope). Busy lock behaviour unchanged. No change to `chat-app.tsx` or `tools-menu.tsx`. Tester re-measures the focused element after each close at both sizes.
4. `components/plugins-page.tsx:324-326` (`MenuItem`) — the hint uses `text-ink-subtle`, and the new `focus:bg-surface-300` puts it at 2.74:1 (light) and 3.52:1 (dark) in the openai theme. — Done: the hint is at least 4.5:1 on both the resting and focused background in every theme, light and dark. `text-ink-muted` on `surface-300` measures 5.27:1 or higher in every theme (reviewer computed from `app/globals.css`). Existing tokens only.
5. `components/settings-dialog.tsx:381` and `:422` — `flex` on `<summary>` removes the disclosure triangle, so "How your budget works" and "Yearly and Regular prices" don't look like they open. — Done: both show a visible marker (for example an `aria-hidden` chevron that turns when open) in light and dark, with Enter, Space and tap still working and the 44 px height kept. Existing tokens only.
6. `components/settings-dialog.tsx:265-270` — on the phone strip, Tab focuses tabs that are mostly off-screen and the strip doesn't scroll (Chrome only scrolls fully hidden elements). — Done: focusing any strip item (including the Plugins and Analytics entries) scrolls it fully into view at 375 px (`block: "nearest", inline: "nearest"`); desktop unaffected.

Suggestion (not blocking): `docs/handoffs/2026-12-19-orbit-only.md` PR 4b entry still says "awaiting tester and reviewer. Not pushed"; update it with this round when the fixes land.

**Feature session decisions (reviewer agrees with all)**
- Fix tester bugs 1, 2, 3, 4 (plugin sheets and Settings only), 5a and 6 in 4b: agreed; they are problems 1-6 above. Item 14 is amended accordingly: the Courses tab text must match what it shows rather than point to 4a's "New course" button.
- Leave out bug 5's older `ink-subtle` failures in the openai theme (sheet "Try asking", permissions line, Archived chats, GitHub, Zotero, YouTube): agreed. They predate 4b, PR 10 removes the per-AI themes, and they are already in "Left for later". Item 19 is therefore checked for text this PR adds or changes; the PR description must list the older ones as known.
- Leave out bug 4 for Tools > Add from apps dialogs: agreed. Their open and close state lives in `chat-app.tsx` and `tools-menu.tsx` (PR 3 and #145 PLUGINS-8), and item 17 keeps those dialogs style-only.
- Leave out bug 7 (`app/chat/chat-app.tsx:697`, "Western or personal files"): agreed; PR 3's file. Record it for PR 3 or later.
- Record for #145: unchanged controls under 44 px, accented plugin search, duplicate SKILL.md upload, and `DELETE /api/memories/<other student's id>` returning 200. Agreed. The last one is **not** an isolation problem: `app/api/memories/[id]/route.ts` deletes through the signed-in student's RLS-scoped client, so another student's row matches nothing, and the tester confirmed A's memory was still there. Returning 200 for both "missing" and "not yours" also reveals nothing about other students' ids. It is a wording and idempotency choice only.

**Human review:** none required for this round's diff.

### Round 2 — 2026-12-21 — `351e5dc` — CHANGES_REQUESTED

Compared against the merge base `7b8b689` (the round 1 fixes `1e6a5b1` and the merge `2eb7d70` of origin/main with PR 4a). origin/main has since moved to `d2607f7` (PR 3, #157); the updater merges it next round.

**Checks re-run by the reviewer** (`safe-env.sh`, `LIVE_MODELS=off`, at `351e5dc`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 170 files passed; 1,716 passed, 5 expected failures. `it.fails` count is 5 on this branch, on the merge base and on origin/main, so item 5's "stays 8" now reads "same as main" (other PRs fixed three).
- `npm run build`: exit 0.

**Scope:** `git diff --stat 7b8b689...HEAD` lists 18 files, all under "In scope" (round 1's 16 plus `components/account-menu.tsx` and the new `components/settings-dialog.test.tsx`). `account-menu.tsx` changes only a ref, a `data-account-menu` marker and focusing its own button before `onSettings()`; Sign out wiring untouched. No PR 3, PR 4a or #145 file, no harness, screenshot, script, log, config or dependency. Met.

**Needs a human: not touched.** The Billing change is copy only ("Every paid plan includes…", "Student yearly: …"); values still come from `ECONOMICS`, "Coming soon" stays disabled. No `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations` or paid call in the diff. Still a safe change.

**Round 1 problems**
1. Met. Tab is "Folders" with "Folder instructions" and points to Folders > New folder; search still finds it by "course"; test and tester confirm. Item 14 met as amended.
2. Met. Visible Billing text is true with the section closed (test and tester).
3. **Partly met.** Plugin sheets opened from a row, Soon, ✓, Connections and the skill tile return focus; desktop Settings returns to "Account and settings". Two cases left: problems 1 and 2 below.
4. Met. Hint uses `text-ink-muted`; tester measured 5.27:1 or higher on focused and resting backgrounds in every theme.
5. Met. Both summaries show an `aria-hidden` chevron that turns when open, 44 px tall, Enter, Space and tap work.
6. Met. All 10 strip items scroll fully into view at 375 px; desktop list unaffected.

**Checklist:** items 1-15, 17-19 and 21-27 met as in round 1, with the round 1 problems above fixed (tester round 2 table; checks above). Item 16 and item 20 (focus returned on close) **not met** for the two cases below. Tester round 2 found no other open bug.

**Safeguards:** unchanged from round 1; the round 2 diff adds no server, logging, config, billing or model-call code. Met.

**Problems (most serious first; both real defects)**
1. `components/settings-dialog.tsx:68-73` (`settingsFocusTarget`) — on the phone, closing Settings opened from the sidebar's account menu or its "Usage & limits" shortcut focuses a button in the slid-away sidebar (x = −276), so focus is invisible and Shift+Tab goes back to it (tester R2-2). The check uses `getClientRects().length`, which is true for an off-screen element, and the opener is returned when merely connected. — Done: the opener and the fallback are used only if their box is actually inside the viewport (for example `getBoundingClientRect()` intersects `0..innerWidth` × `0..innerHeight`); otherwise focus goes to a visible "Open menu" button (`button[aria-label="Open menu"]`, already in `app/chat/chat-app.tsx`), then any visible `[data-account-menu]`. No change to `app/chat/chat-app.tsx` (it is PR 3's file and now on main). A unit test with plain objects covers the off-screen opener and off-screen account button cases; tester confirms at 375 (Escape and ✕, from both the account menu and Usage & limits, light and dark) that the focused element is on screen with a visible ring, and that 1280 still lands on "Account and settings".
2. `components/plugins-page.tsx:145` (Add > "Create skill") with `rememberFocus` at `:397-401` — the menu item has unmounted when the sheet records focus, so closing by ✕, Escape or outside tap leaves focus on `BODY` (tester R2-1). — Done: a sheet opened from the Add menu returns focus to the Add button in all three ways of closing (for example focus `addButton` before `setSkillOpen("new")`, as `account-menu.tsx` now does for Settings). The "+ Create a skill" tile and other sheets keep returning to their own opener; busy lock unchanged. Tester re-measures at both sizes. Upload skill opens the file picker, not a sheet; leave it as is.

**Feature session decisions (reviewer agrees)**
- Fix R2-1 and R2-2 in 4b: agreed; they are problems 2 and 1.
- Leave the closed phone sidebar in the Tab order: agreed. It predates 4b, needs `app/chat/chat-app.tsx`, and is already recorded for #145 (PR 3's R4-1).
- Account menu items at 40 px: not changed by this PR; leave for #145 with the other under-44 px controls.

Suggestion (not blocking): after merging origin/main (`d2607f7`), confirm `button[aria-label="Open menu"]` still exists in PR 3's chat-app before relying on it, and that the merge doesn't touch PR 3's files.

**Human review:** none required for this round's diff.

### Round 3 — 2026-12-21 — `cccbc91` (tester report `543e928`) — CHANGES_REQUESTED

Round 3 diff: `git diff 594b005..cccbc91` (the two focus fixes, their tests, the handoff and PR description). Full diff: `git diff origin/main...HEAD`, 18 files, merge base `d2607f7`. origin/main is now `b14eb5a` (#145 PR 4); the only file both sides change is `docs/STUDENT_FEATURE_AUDIT.md`, and `git merge-tree --write-tree HEAD origin/main` merges with no conflict.

**Checks re-run by the reviewer** (`safe-env.sh`, `LIVE_MODELS=off`, at `543e928`, code identical to `cccbc91`):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 174 files passed; 1,745 passed, 5 expected failures (`grep -rn "it\.fails"` finds 5, same as main).
- `npm run build`: exit 0.

**Scope:** same 18 files as round 2, all under "In scope". `app/chat/chat-app.tsx`, `components/orbit-chat.tsx`, `components/tools-menu.tsx` and `lib/plugins/state.ts` are identical to the merge base. No harness, screenshot, script, log, config or dependency. Met.

**Round 2 problems**
1. Met. `settingsFocusTarget` (`components/settings-dialog.tsx:68-84`) now uses the opener only when `onScreen` (non-empty box intersecting the viewport), then a visible `button[aria-label="Open menu"]` (present twice in main's `app/chat/chat-app.tsx`, lines 1588 and 1612), then a visible `[data-account-menu]`, else `null`. No `chat-app.tsx` change. Unit tests cover the off-screen opener, off-screen account button, hidden `md:hidden` copy and below/right-of-viewport cases. Tester: phone lands on "Open menu" (16,15) or the visible Orbit account button with a 2 px ring in light and dark; desktop still lands on "Account and settings" / "Usage & limits".
2. Met. Add > Create skill focuses `addButton` before `setSkillOpen("new")` (`components/plugins-page.tsx:145`); tester: ✕, Escape and outside tap all return to Add at both sizes; the tile and other sheets still return to their own opener; busy lock unchanged.

**Checklist:** items 1-27 met (round 1 and 2 evidence plus the tester's round 3 table and the checks above), apart from the PR description problem below, which falls under the AGENTS.md safeguards rather than a numbered item.

**R3-1 and the seen-not-counted items: may be left for #145.** R3-1 (phone Shift+Tab after closing Settings reaches the slid-away sidebar) is the same pre-existing issue as PR 3's R4-1, already deferred; 4b's round 3 fix makes the first focus visible and doesn't make the Tab order worse. The fix needs `app/chat/chat-app.tsx` / `components/orbit-chat.tsx` (inert or hidden sidebar when closed), which this PR must not touch. Same for the phone Plugins page without an app switcher (PLUGINS-7 territory / PR 8), the Orbit account-menu Settings not closing the sidebar (`chat-app.tsx:1483`), and the 36 px Tools button / 40 px account menu items (unchanged by 4b). The handoff's "Next action" should list all four for #145 or a later #146 PR.

**Safeguards:** no server, logging, config, billing, auth or model-call code in the diff. Met.

**Problems**
1. `docs/reviews/feature-146-orbit-only-4b-pr.md:3` — real defect. The PR description starts "Fixes #145 PLUGINS-5, …". When this PR's description is used as the PR body and it merges into `main`, GitHub closes #145, which is still open ("Student feature audit and fixes") with PRs still to come. — Done: no "Fix/Fixes/Fixed/Close/Closes/Resolve/Resolves #145" (or #146) anywhere in the PR description, handoff, commit messages or PR title; say instead, for example, "Addresses #145 audit items PLUGINS-5, PLUGINS-9, PLUGINS-10 and PLUGINS-11 (#145 stays open)". `grep -niE "(fix|close|resolve)[a-z]* *#[0-9]+" docs/reviews/feature-146-orbit-only-4b-pr.md` finds nothing. (Reviewer missed this in rounds 1 and 2.)

Suggestions (not blocking): before opening the PR, merge origin/main (`b14eb5a` or later) and re-run the four checks; fill in the PR description's "Phone (375×812) and desktop (1280×800): _to be filled in_" line from the tester report; update the handoff status to this round.

No re-test by the student tester is needed for problem 1 (documentation only). Once it is fixed, the reviewer can pass on a diff check.

**Human review:** none required. The diff touches no `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations` or paid model call. After PASS, this is a safe change (auto-merge).

### Round 4 — 2026-12-21 — `210e627` — PASS

Docs diff check only. Round 4 diff: `git diff 2d85fff..210e627` (PR description and handoff). `2d85fff` merges origin/main `b14eb5a` (#145 PR 4) with no conflict.

**Branch history was rewritten by message only.** Every commit on the branch has a new id with an identical tree (checked with `git log --format='%h %T'`). Old ids used in earlier rounds map as follows: `b5565a3` → `5d4625b` (tester round 1), `1e6a5b1` → `2a5c163` (round 1 fixes), `cccbc91` → `0bdef34` (round 3 fixes), `f66c03e` → `543e928` (tester round 3), `58bea0e` → `594b005` (merge of `d2607f7`), `f1be23a` → `ef80e8e` (review round 3). The old ids exist only locally and won't resolve on GitHub after the push.

**Checks**
- Code diff unchanged: `git diff origin/main...HEAD -- . ':!docs'` is byte-identical to round 3's code diff against its merge base (`git diff 594b005^2 ef80e8e -- . ':!docs'`), 940 lines. `git diff --stat origin/main...HEAD` lists the same 18 files. Met.
- Closing keywords: `grep -niE "(fix|close|resolve)[a-z]* *#[0-9]+"` finds nothing in `docs/reviews/feature-146-orbit-only-4b-pr.md`, `docs/handoffs/2026-12-19-orbit-only.md`, or `git log origin/main..HEAD --format=%B`. Round 3 problem 1 is met: line 3 now reads "Addresses #145 audit items PLUGINS-5, PLUGINS-9, PLUGINS-10 and PLUGINS-11 (#145 stays open)".
- Round 3 suggestions: origin/main merged; the PR description's phone/desktop line and reviewer section are filled in from the tester report; the handoff status is at round 3 and "Next action" lists R3-1, the phone Plugins page without an app switcher, the Orbit account-menu Settings not closing the sidebar (`chat-app.tsx:1483`), and the 36 px Tools button / 40 px account menu items for #145. Met.
- Lint, typecheck, test and build: not re-run by the reviewer this round (docs-only change, code identical to round 3, where the reviewer ran all four). Updater reports lint, typecheck and build pass and `npm test` 175 files, 1,770 passed, 3 expected failures after the merge; the drop from 5 to 3 `it.fails` comes from main (#145 PR 4), not this PR.
- Links: the PR description's and handoff's paths (`docs/reviews/feature-146-orbit-only-4b-tester.md`, `docs/reviews/feature-146-orbit-only-4b.md`, `../reviews/feature-146-orbit-only-4b.md`) exist.

**Suggestions (not blocking)**
- `docs/handoffs/2026-12-19-orbit-only.md:202` names the reviewer round 3 commit as `f1be23a` (twice); it is now `ef80e8e`. The sentence saying that commit's message contains a closing keyword is stale: the reworded `ef80e8e` message has none. Setting an explicit squash body with `--body-file` is still a harmless precaution.
- `docs/reviews/feature-146-orbit-only-4b-pr.md` cites the tester rounds by the old ids `b5565a3`, `1e6a5b1` and `cccbc91`; use `5d4625b`, `2a5c163` and `0bdef34` (or drop the ids) so they resolve on GitHub.

**Verdict:** PASS. Every checklist item is met (rounds 1–3 evidence plus this round's diff check), no open bugs in this PR's scope (R3-1 and the other noted items are pre-existing and recorded for #145), safeguards unaffected.

**Human review:** none required. The diff touches no `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, `supabase/migrations` or paid model call. Safe change: auto-merge after required checks.
