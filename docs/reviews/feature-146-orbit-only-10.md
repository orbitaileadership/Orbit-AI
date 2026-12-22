# Review: feature/146-orbit-only-10 (#146 PR 10, remove the four separate AIs)

## Goal

A student sees one AI, Orbit: no AI switcher and no ChatGPT, Claude, Gemini or Grok picker anywhere (chat, courses, quizzes, assignments, import), every new chat goes to Orbit, and every old chat (four-AI, Wolfram, quiz) still opens and can be searched, exported, renamed, moved, archived and deleted as read-only history. The removal sits behind one server switch in `config/orbit.ts` so it can be undone until Noah confirms it in production. **Priority: P1** (issue #146, "Removal (last)").

**This PR is risky: it removes features.** It gets `needs-human`, no auto-merge, and a second-model review. The owner's production check that unblocks it ("looks good, keep going with 146") is recorded at https://github.com/orbitaileadership/Orbit-AI/issues/146#issuecomment-7960669448, relayed by the dispatcher session.

Part of #146. Baseline: `origin/main` at `e50bb83` (PRs 1–9 and 11 merged). Branch `feature/146-orbit-only-10`.

Sources: issue #146 ("Removal (last)", "Out of scope", "Done when"); `docs/ORBIT_TOOLS_PLAN.md` "The removal switch (PR 10)" (about line 553), section 13 (Noah's production checklist) and section 14; `docs/handoffs/2026-12-19-orbit-only.md` ("Left for later" rows assigned to PR 10); `docs/ORBIT_MODE.md`.

## What exists on main (checked at `e50bb83`)

- **Switcher:** `app/chat/chat-app.tsx` renders `AppRail` (desktop, about line 1551) and `AppSwitcher` (phone header, about line 1695) from `components/app-rail.tsx`, and Orbit's `onSelectProvider` (about line 1547) jumps to a separate AI. Each AI chat has its own model picker (`components/model-menu.tsx`) and per-AI colour theme (`data-theme={provider}`, `THEMES[provider]`, about lines 277 and 1549).
- **Pickers:** `components/course-quiz.tsx` ("Choose quiz AI", about line 124), `components/assignment-workspace.tsx` ("Choose an AI for this section", about line 136), `components/import-history.tsx` ("Put them in" select over `IMPORT_TARGETS = [...PROVIDERS, "orbit"]`, about line 16 and 85–89). `components/course-workspace.tsx:66` keeps `ai` state, default `'orbit'`.
- **Server routes that take a separate-AI choice:** `POST /api/chat` (only the four chats call it; `lib/chat/turn.ts:162` already refuses Orbit chats there), `POST /api/images` without `orbit: true`, `POST /api/import` with a provider other than `"orbit"`, `POST /api/courses/[id]/quiz` with a provider other than `'orbit'`, and `PATCH /api/conversations/[id]` with `modelId`. Orbit uses `/api/orbit`, `/api/images` with `orbit: true`, `/api/import` with `"orbit"`, the quiz route with `'orbit'`, `/api/speak` and `/api/transcribe` (neither takes an AI choice; `voice` on `/api/speak` is a speech voice). `/api/courses/import` (syllabus) uses the configured extraction provider, not a student choice. `GET /api/conversations?provider=…&archived=…` lists one app's chats at a time.
- **Copy that offers the four chats:** `components/course-workspace.tsx:31` ("…chat about it with Orbit, ChatGPT, Claude, Gemini or Grok"), `components/import-history.tsx:74` ("…keep talking in them with any model"), `components/settings-dialog.tsx:460` ("Monthly AI usage shared across ChatGPT, Claude, Gemini, Grok and Orbit"), `components/orbit-chat.tsx:71` `NOT_ENABLED_TEXT` (points to the four chats; a main test pins it). `docs/PRODUCT_SPEC.md:7` still promises "switch models mid-conversation"; `docs/ORBIT_MODE.md:61-65` describes Orbit "beside" the four chats as a text-only preview.
- **Config:** `config/orbit.ts` has `ORBIT.enabled()` (`ORBIT_MODE_ENABLED === "on"`). No `SINGLE_AI_CHATS_ENABLED` yet. `vitest.config.mts` sets no test env.
- **Wolfram:** removed by PR 8b. `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` remain only in main's existing tests that stub them to prove `wolfram_query` is refused (`app/api/plugins/public/route.test.ts:19`, `lib/plugins/public.test.ts:80`, `components/orbit-plugins.test.tsx:172`) and in struck-through history in `docs/ACCOUNTING_ACCURACY.md:20`. The owner, relayed by the dispatcher session, reports both variables were deleted from Vercel production.

## In scope

- `config/orbit.ts`: the switch and its reader (section A).
- Hiding (not deleting) the switcher, rail, every AI picker and the four chats' composer controls when the switch is off; sending every new chat to Orbit.
- Server refusals on every route that accepts a separate-AI choice (section B).
- Old chats as read-only history reachable from Orbit (section C).
- Copy on the chat, course, import, settings and home screens that offers the four chats (section E).
- `.env.example` (the new switch only), `docs/PRODUCT_SPEC.md`, `docs/ORBIT_MODE.md`, `docs/ARCHITECTURE.md` where they describe the separate chats, `docs/ORBIT_TOOLS_PLAN.md` only where the build differs (with the reason), the PR 10 section of `docs/handoffs/2026-12-19-orbit-only.md`, the tester report `docs/reviews/feature-146-orbit-only-10-tester.md`, the PR description `docs/reviews/feature-146-orbit-only-10-pr.md`, appended tests, and at most one line in `vitest.config.mts` (section F).

## Out of scope

- Deleting the hidden code (rail, pickers, four-chat composer, per-AI themes, `components/model-menu.tsx`, `lib/providers`). It stays until Noah confirms the result in production (plan line ~561). Orbit uses `lib/providers`.
- Deleting, converting or copying old chats into Orbit, or changing `orbit_mode`/`provider` on existing rows.
- Prices, allowances, limits, model IDs, provider fallbacks, payments: `config/models.ts`, `config/economics.ts`, `config/voice.ts`, `config/thinking.ts`, `config/context.ts`, `lib/billing/*`, and existing keys in `config/orbit.ts`.
- `app/api/orbit/route.ts`, `lib/orbit/*` and `lib/chat/turn.ts` Orbit behaviour (no edits expected; if one is needed it must be a no-op for Orbit and be named in the PR).
- `supabase/migrations` (none: the switch is a server setting; plan section 12 row 10). `lib/auth`, `proxy.ts`, `app/login`, `app/signup`.
- The "Indexing…" file-chip label (handoff "Left for later" row): `components/file-chip.test.tsx` on main pins it, so changing it would edit a main test. Leave it and record it as a follow-up.
- The admin pages, except where shared components change them; they must stay usable.
- `docs/CURRENT_STATE.md` and `docs/DECISIONS.md`. New dependencies, new outside services, live model or provider calls (live tests are **not allowed** on #146).

## Decisions made here (smaller and reversible; the owner can overrule)

1. **Switch name, place and default.** `SINGLE_AI_CHATS_ENABLED` in `config/orbit.ts`, read on the server only (no `NEXT_PUBLIC_`), as `process.env.SINGLE_AI_CHATS_ENABLED === "on"`. **Default when unset: off** (separate AIs removed). Turning them back on is setting it to `on` in Vercel and redeploying, or reverting the PR.
2. **Orbit itself switched off.** If `ORBIT_MODE_ENABLED` is not `on`, the four chats stay available as before even with the switch off (effective rule: `SINGLE_AI_CHATS_ENABLED === "on" || !ORBIT.enabled()`), so a misconfigured deploy never leaves students with no AI. This keeps main's `NOT_ENABLED_TEXT` truthful and unedited. One helper in `config/orbit.ts` computes it; every server route and `app/page.tsx` use that same helper.
3. **Continue, retry, regenerate, edit and Python/folder continuation (`run`) in an old single-AI chat when off: refused**, not moved to Orbit. Moving would convert or copy old chats, which the issue puts out of scope, and could look like a silent provider swap. The screen shows the chat read-only with one short line and a "New chat in Orbit" button; the server refuses with no charge and no call.
4. **Old chats render in Orbit's neutral tokens when off**, not their per-AI theme, so text meets 4.5:1 (the handoff's "weak grey text in the old AI themes" row). The per-AI theme code stays for switch-on.
5. **Tests from main stay unedited.** Main's tests run with the switch on through one `test.env` line in `vitest.config.mts` (`SINGLE_AI_CHATS_ENABLED: "on"`); new tests stub it off (and `ORBIT_MODE_ENABLED` on) explicitly. Client components that gain a prop default to today's behaviour so main's component tests pass unedited; only `app/page.tsx` decides, from the server helper, and a test pins that it passes "off" when the variable is unset. The `vitest.config.mts` line is listed for the human reviewer.

## Done checklist

Each item says how it is proven. "Test" means a new appended `*.test.ts(x)` file or appended cases; "tester" means the student-tester's report at 375×812 and 1280×800 with synthetic data and `LIVE_MODELS=off`.

### A. The switch

1. `config/orbit.ts` exports the switch reader (decision 1) and the effective helper (decision 2), with a short comment naming #146 PR 10 and how to roll back. No other key in `config/orbit.ts` changes. Proof: diff; unit test for unset → off, `"on"` → on, `"off"`/`"true"`/other → off, and Orbit off → four chats available.
2. The value reaches the browser only as a prop from the server (`app/page.tsx` → `StudentApp` → `ChatApp` and the course workspace). No `NEXT_PUBLIC_` variable, no client `process.env` read. Proof: grep; a test on `app/page.tsx` (appended to or beside `app/page.test.tsx`) showing the prop is off when unset and on when `"on"`.
3. `.env.example` gains `SINGLE_AI_CHATS_ENABLED` with a one-line comment (unset/off = Orbit only). Proof: diff.
4. **Switch on: everything is exactly as on main.** Rail, phone switcher, model menu, the three pickers, the four chats' composer and tools, per-AI themes, and every route behave as before. Proof: the whole main suite passes unedited with the switch on; tester spot-checks switch on at both sizes (switch, quiz picker, import target, one four-AI send in demo mode).

### B. Server refusals (switch off)

5. Each route below refuses a new separate-AI request with HTTP 403 and `{ error: "single_ai_chats_off" }`, **after** the sign-in check (signed out stays 401) and **before** any database write, rate-limit count, reservation, provider or tool call. Proof, per route: a test with the switch off that asserts the status and code, that `reserve`/the ledger and the provider adapter are never called, and that no conversation or message row is inserted.
   - `POST /api/chat`: every body, including a new chat, an old chat's `conversationId`, `retry`, `edit`, `run` (continuation) and voice.
   - `POST /api/images` without `orbit: true`.
   - `POST /api/import` with a provider other than `"orbit"`.
   - `POST /api/courses/[id]/quiz` with a provider other than `'orbit'`.
   - `PATCH /api/conversations/[id]` with `modelId` on a single-AI chat (title, project move and archive still work; section C).
   - Any other route the updater's grep finds that takes a separate-AI provider or model choice; the PR lists the grep and its result. `/api/speak`, `/api/transcribe` and `/api/courses/import` take no AI choice and stay unchanged.
6. **Nothing Orbit uses breaks** with the switch off: `/api/orbit` (plain, tool, voice, quiz, retry/edit), `/api/images` with `orbit: true`, `/api/import` with `"orbit"`, the quiz route with `'orbit'`, `/api/speak`, `/api/transcribe`, `/api/files`, `/api/conversations` (list, read, rename, move, archive, delete), plugins and memories. Proof: the main Orbit route tests pass unedited, plus at least one appended test per shared route above run with the switch off and showing success.
7. Another student's chat: refusals do not reveal whether a `conversationId` exists (the refusal comes before the lookup), and the read paths kept in section C keep their owner filters and RLS. Proof: a switch-off test with another student's `conversationId` on `/api/chat` returning the same 403; main's ownership tests (`app/api/chat/route.ownership.test.ts`, `app/api/images/route.ownership.test.ts`, conversation archive tests) pass unedited.
8. Refusals are logged, if at all, with the error code only: no message content, no title, no prompt. Proof: diff review.

### C. Old chats (switch off)

9. From Orbit, with no switcher, a student can find and open every old chat: four-AI chats (each provider, including chats in old four-AI folders), chats with saved Wolfram or other tool steps, and old non-Orbit quiz chats. They appear in Orbit's chat history (for example an "Older chats" group) and in Search chats (sidebar and ⌘/Ctrl+K). Archived old chats are listed in Settings → Archived chats. Proof: test for the history/search lists with synthetic rows of each kind; tester opens one of each at both sizes.
10. An open old chat shows its full content as on main: every message, files, `[S#]`/`[W#]` sources, images, Python/folder/app/Wolfram steps as read-only history (no Run again, Apply or Send), and quiz widgets (local clicks still work and make no model call). Incomplete replies stay marked incomplete. Nothing is dropped or relabelled as another AI. Proof: render test with a synthetic four-AI chat with a Wolfram step and a quiz chat; tester.
11. Rename, move (to a course, section or folder), save files to course, export (Markdown, text, Word, whole chat), archive, unarchive and delete work on old chats. Proof: tests on the client calls or the routes with the switch off; tester tries each once.
12. In an old chat the composer, Tools, model menu, image mode, voice, dictation, @mentions, Continue, Try again, Regenerate and Edit are **not rendered** (no dead or disabled focus targets). In their place is one short line, for example "This is an older chat. It's read-only now." and a 44px "New chat in Orbit" button that opens Orbit with focus in its message box. One visible control returns to Orbit. Proof: render test; tester keyboard pass.
13. If a refusal still reaches the screen (stale tab, course launch, double tap), it shows a clear message naming what happened and what to do, never a stuck spinner, a partial answer marked complete, or a silent resend to Orbit. Proof: a client test mapping `single_ai_chats_off` to its text; tester with a stale tab opened before the switch flip (or the response stubbed).
14. Old chats open in Orbit's neutral tokens, not the per-AI theme (decision 4), with text at least 4.5:1 in light and dark. Proof: test on the theme attribute with the switch off; tester contrast check.

### D. New chats, quizzes, courses and import (switch off)

15. Every new chat goes to Orbit: app start (any saved separate AI in local storage is ignored for what is shown), New chat, ⌘/Ctrl+Shift+O, course and section "Start a chat", assignment "Get started", and a course launch carrying a non-Orbit provider without a `conversationId`. A course launch carrying an old chat's `conversationId` opens it read-only. Proof: tests on the launch routing (`app/chat/start-app.ts` stays as on main; any new rule is added beside it); tester.
16. `components/course-quiz.tsx` and `components/assignment-workspace.tsx` show no AI picker; quizzes and assignments start in Orbit and work as on main through Orbit (create, progress, Practise what I missed). Saved old non-Orbit quiz sessions are still listed with their logo and name, and open read-only. Proof: render tests with the switch off; tester makes one quiz and one assignment chat at both sizes.
17. `components/import-history.tsx` shows no "Put them in" select; imports go to Orbit, and the done message says so. `IMPORT_TARGETS` stays as on main (a main test pins it); the off list is separate. Proof: render test; route test for `"orbit"` with the switch off; tester imports a synthetic ChatGPT export.
18. The course workspace's `ai` state can't send anything but `'orbit'` when off. Proof: test.

### E. Home page, settings, onboarding and copy (switch off)

19. No student screen offers ChatGPT, Claude, Gemini or Grok as a separate chat or a choice: chat, courses, quizzes, assignments, import, settings, onboarding/empty states, home page. Proof: a grep listed in the PR for `AppRail`, `AppSwitcher`, `ModelMenu`, `PROVIDERS.map`, "Choose … AI" and the copy strings in "What exists on main", with each remaining hit explained (hidden behind the switch, old-chat label, or Orbit's own badges); tester walks each screen.
20. Copy fixed where it offers the four chats, behind the switch: `components/course-workspace.tsx:31`, `components/import-history.tsx:74`, `components/settings-dialog.tsx:460`, and any onboarding text found. Switch-on wording stays as on main. New text is short, plain and at least 16px. Proof: render tests in both states; tester.
21. Branding stays truthful: Orbit may say it uses AIs from four companies (it does); nothing says students can pick or switch between them, promises unlimited use, or suggests the AI companies endorse Orbit. The usage meter does not list separate apps. Proof: diff review of every changed string.

### F. Tests

22. Tests from main are only appended to. `git diff main...HEAD` shows no removed or changed line in any existing `*.test.ts(x)`. Main tests that assert the switcher or a picker keep passing because they run with the switch on (decision 5). If any main test still had to change, the PR lists it by file and line under "Human review" with the reason. Proof: `git diff main...HEAD --stat -- '*.test.ts' '*.test.tsx'` and a scan of the hunks.
23. New tests cover sections A–E with the switch off and with it on, success and refusal, and signed-out access. Proof: the test list in the PR; `npm test`.
24. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass, run by the reviewer and pasted below.

### G. Accessibility and layout

25. With the switch off, nothing hidden keeps a tab stop: the rail, phone switcher and pickers are not rendered (not just visually hidden), and Tab order on the Orbit header, an old chat and the course screens has no dead stop. Proof: render tests asserting the elements are absent; tester keyboard pass at both sizes.
26. New or changed controls are at least 44×44px with a visible focus ring; text at least 16px and 4.5:1 in light and dark; no page scrolls sideways at 375px; the Orbit header still lays out cleanly on a phone without the switcher. Proof: tester at 375×812 and 1280×800, light and dark.
27. Labels: the "New chat in Orbit" button and any "Older chats" group have accessible names; the old-chat read-only line is plain text (no role abuse). Proof: render test; tester screen-reader-name check.

### H. Wolfram environment variables (owner, relayed by the dispatcher session)

28. PR 10 does not reintroduce `WOLFRAM_APP_ID` or `WOLFRAM_REQUEST_USD_MICROS` anywhere: config, `.env.example`, code, new or changed tests that read or stub `process.env`, or docs that tell anyone to set them. Main's existing tests that stub them only to prove `wolfram_query` is refused stay unedited (append-only rule) and are not copied into new tests. Proof: `git diff main...HEAD | grep -n WOLFRAM` shows no added line, except the handoff note in item 29.
29. The PR 10 handoff section records that both variables were deleted from Vercel production, attributed to "the owner, relayed by the dispatcher session". Proof: diff of `docs/handoffs/2026-12-19-orbit-only.md`.

### I. Docs and PR

30. `docs/PRODUCT_SPEC.md`, `docs/ORBIT_MODE.md` and `docs/ARCHITECTURE.md` describe Orbit as the only chat when the switch is off, the switch and its rollback, old chats as read-only history, and the refused routes. Historical dated sections are kept, not rewritten. `docs/ORBIT_TOOLS_PLAN.md` changes only where the build differs from "The removal switch (PR 10)", with the reason. No edit to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md`; needed changes go under "Next action" in the handoff. Proof: diff; link/path check.
31. The handoff `docs/handoffs/2026-12-19-orbit-only.md` gets a PR 10 section: what changed, the decisions above, checks run, the Wolfram note (item 29), rollback steps, follow-ups ("Indexing…" label; deleting the hidden code and per-AI themes after Noah confirms), and "Next action" for shared docs. Proof: diff.
32. `docs/reviews/feature-146-orbit-only-10-pr.md` says "Part of #146" only, with no closing keyword (`Closes`, `Fixes`, `Resolves`). It lists `docs/ORBIT_TOOLS_PLAN.md` section 13 as a checkbox checklist for the approver, the human-review files, the rollback (set `SINGLE_AI_CHATS_ENABLED=on` in Vercel and redeploy, or revert), and that the PR is `needs-human` with auto-merge off. Proof: read the file; `grep -niE "(close[sd]?|fix(e[sd])?|resolve[sd]?):? +#[0-9]+" docs/reviews/feature-146-orbit-only-10-pr.md` prints nothing.
33. Scope: every file in `git diff --stat main...HEAD` is the change, its tests, `.env.example`, the one `vitest.config.mts` line, the four docs above, the handoff, or this review, tester and PR files. No harnesses, scripts, screenshots, logs, temporary configs, new dependencies (`package.json`/`package-lock.json` unchanged) or `eslint-disable` lines. Proof: `git diff --stat`, `git diff main...HEAD | grep -n "eslint-disable"`.

## Safeguards that apply

- **Server-side secrets:** the switch is a server env var passed as a prop; no key or secret reaches the client. Proof: grep for `NEXT_PUBLIC_`/`process.env` in client files.
- **No student message content in logs:** refusals log codes only. Proof: diff review.
- **Ownership and RLS:** unchanged read/write paths for old chats keep their owner filters; any new history/search query filters by `user_id` and is tested against another student's rows. Proof: items 7, 9.
- **Reserve → call → reconcile:** refusals happen before any reservation; Orbit's paid paths are untouched. Proof: items 5, 6.
- **No silent model substitution or dropped history:** old chats are never continued by Orbit or another AI behind the student's back; their history shows in full. Proof: items 3 (decision), 10, 12, 13.
- **Truthful citations and incomplete states:** saved sources and incomplete markers render as on main. Proof: item 10.
- **Payments disabled:** untouched. Proof: no diff in `lib/billing`, `config/economics.ts`.
- **Config in `config/`:** the switch lives in `config/orbit.ts`. Proof: item 1.
- **Design tokens:** only `app/globals.css` tokens and `components/brand.tsx`; no arbitrary colours. Proof: diff review.
- **LIVE_MODELS off, synthetic data:** tester and tests use demo replies and synthetic accounts. Proof: tester report.
- **No migration.** If one seems needed, the updater stops and flags it to the feature session; it is not written in this PR.

## Human review needed

- **HUMAN REVIEW REQUIRED:** the whole PR removes student-facing features (the four chats, every AI picker) and changes the product promise in `docs/PRODUCT_SPEC.md` (Jake owns it; the issue says Noah is checking with him). `needs-human`, no auto-merge, second-model review.
- **HUMAN REVIEW REQUIRED:** the approver confirms `docs/ORBIT_TOOLS_PLAN.md` section 13 rows in production, and after merge Noah confirms the switch-off result in production before any hidden code is deleted.
- **HUMAN REVIEW REQUIRED:** `vitest.config.mts` (the one `test.env` line) and any main test that had to change (expected: none).
- No auth, sign-up, billing, budget or migration file is expected in this diff, and no live paid model tests. If the diff touches `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code or `supabase/migrations`, each is an added HUMAN REVIEW REQUIRED item.

## Open questions for the owner

None block building. The decisions above are the feature session's call and can be overruled on the issue. Worth a glance from Noah or Jake when approving:

- Decision 2 (four chats stay on if Orbit itself is switched off) versus refusing all chat in that case.
- Decision 3 (old single-AI chats are read-only; no "continue in Orbit"). A later "continue this in Orbit" would copy history into an Orbit chat, which the issue currently puts out of scope.

## Rounds

| Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|
| 2026-12-22 | `dc399cd` (updater `911d298`) | CHANGES_REQUESTED | 5 must-fix (below) | lint pass, typecheck pass, test 1 failed / 3,180 passed (256 files), build pass |
| 2026-12-22 | `715ff92` (updater `952c232`) | CHANGES_REQUESTED | 4 must-fix (round 2 below) | lint pass, typecheck pass, test 3,191 passed (256 files), build pass |
| 2026-12-22 | `f3c1a9e` (updater `790df3f`) | CHANGES_REQUESTED | 2 must-fix (round 3 below) | lint pass, typecheck pass, test 3,196 passed (256 files), build pass |
| 2026-12-22 | `1b8a152` (updater `5c351ba`) | PASS (HUMAN REVIEW REQUIRED) | none blocking | lint pass, typecheck pass, test 3,198 passed (256 files), build pass |

### Round 1 — 2026-12-22, `dc399cd`

**Verdict: CHANGES_REQUESTED** (and HUMAN REVIEW REQUIRED stays, see the end).

Reviewed `git diff origin/main...HEAD` (base `e50bb83`, updater commit `911d298`, tester commit `dc399cd`), the updater's handoff section and the tester report `docs/reviews/feature-146-orbit-only-10-tester.md`.

#### Checks run by the reviewer

All through `safe-env.sh` (provider keys unset, `LIVE_MODELS` off, no paid call):

- `npm run lint`: pass (no output from eslint).
- `npm run typecheck`: pass.
- `npm test`: **fail**. 256 files, 3,181 tests: 3,180 passed, 1 failed: `components/single-ai-off.tester.test.tsx` > "is still reachable on a computer with the switch off, not only in the phone sidebar" (the tester's test for bug 1, failing on purpose).
- `npm run build`: pass (compiled, 43/43 static pages).
- `git status` clean afterwards.

#### Must fix in this PR (most serious first)

1. `components/orbit-chat.tsx:1682` and `:1748`, and `app/chat/chat-app.tsx:1604-1606` — **with the switch off a computer has no Settings or Sign out.** The only desktop account menu was the `AppRail` one, which is no longer rendered; Orbit's other copy is `md:hidden`, and the old-chat screen has none at any size (the rail and the four-chat sidebar that held it are both gone). A student on a shared computer cannot sign out. Done looks like: with the switch off, Orbit at md+ renders `account(...)` (Settings, Sign out) in a visible place (for example the sidebar footer without `md:hidden`, or the header), and the old-chat screen has a way to the same menu or keeps the Orbit sidebar that holds it (item 2). Switch on stays exactly as on main. `components/single-ai-off.tester.test.tsx` passes unedited.
2. `app/chat/chat-app.tsx:630` (`newOrbitChat`), `components/orbit-chat.tsx:1574` (`answerRequest` calls `newChat()`), `app/chat/chat-app.tsx:1604` (`hidden={orbitMode}` full-screen layout) — **leaving an old chat throws away the open Orbit chat and its pending files, and on a computer the Orbit sidebar disappears while an old chat is open.** Reading old chats must not cost the student their Orbit place. Done looks like: at md+ the Orbit sidebar (Chats, courses, Older chats, account) stays visible beside an open old chat, so the student can pick an Orbit chat or another old chat in one click; and the control that leaves an old chat returns to Orbit as it was (same open chat, draft and pending files), with a separate "New chat" still available in Orbit's sidebar. If keeping the button labelled "New chat in Orbit", it must not drop the previous Orbit chat's pending files without the student asking; a "Back to Orbit" that just shows Orbit is the smaller option. Phone keeps one clear way back. Item 12 is updated in spirit: one control returns to Orbit, and it no longer discards anything. Test: render test that the Orbit sidebar is present with an old chat open at md+ (switch off), and a source/unit check that returning does not call `newChat`.
3. `components/orbit-chat.tsx:957` and `app/api/conversations/route.ts:29` — **only the newest 200 old chats can be reached** (before this PR each AI listed its own 200; now all four share one page, and Search only searches what is loaded). Checklist item 9 requires every old chat to be findable. Done looks like: Older chats has a "Load more" (44px, accessible name) that fetches `provider=older&offset=200…` and appends until a page returns fewer than 200 rows, and Search chats includes every loaded row. The route already pages; no route change needed. Test: a unit test for the paging helper or the append logic with a synthetic 200-row first page.
4. `app/chat/chat-app.tsx:518` and `:530` — **an old chat that fails to load looks like an empty chat**; the only error is a toast that disappears, and in read-only mode there is no composer or Try again, so a student can think their history is gone (a dropped-history impression the safeguards forbid). Done looks like: with the switch off, a failed `GET /api/conversations/:id` leaves a lasting `role="alert"` line on the old-chat screen ("Couldn't load this chat. Your chat is saved." or similar) with a 44px "Try again" that reloads only that chat (a read, no model call). Switch on stays as on main. Test: render or source test for the switch-off error branch.
5. `app/chat/chat-app.tsx:636` (`openOlder`) and the old-chat header `h1` (`readOnly && <h1 …>`) — **focus goes to `<body>` when an old chat opens**, so nothing is announced (item 25/27). Done looks like: after opening an old chat from Older chats, Search or Archived, focus moves to the chat's title heading (`tabIndex={-1}`, no visible ring change needed beyond the global one). Test: source or render check that the heading is focusable and focused on open.

#### Follow-ups (not blocking; record in the handoff "Follow-ups")

- Tester bug 6: Search chats and Archived chats don't say which AI an old chat came from. The old-chat screen names it on open and the Older chats list names it, so nothing is mislabelled; adding a subtitle means changing the shared `components/search-chats.tsx` and `ArchivedChats` row shape. Follow-up.
- Stale tab: `courseFetch` in the course quiz treats the 403 refusal as signed out and reloads `/` (tester observation; the reload lands in the correct state). Already in "Known risks"; keep it there.
- With the switch off the hidden `ChatApp` still loads the four apps' lists and the first ChatGPT chat on every app load (tester observation). Wasted reads, no leak; follow-up when the hidden code is deleted.
- Read aloud in an old chat uses `/api/speak` (Orbit's metered route, reserve → call → reconcile unchanged). Acceptable; it is a student-initiated action, not a continuation. Keep it in "Known risks".

#### Checklist and safeguards, item by item

Met = evidence seen in the diff, tests or tester report. Not verifiable = no browser/DB here.

- **A1** met: `config/orbit.ts:34-39` adds `SINGLE_AI_CHATS` and `singleAIChatsAvailable()` only; `config/orbit-single-ai.test.ts`.
- **A2** met: `app/page.tsx` passes `singleAI={singleAIChatsAvailable()}`; the only `process.env.SINGLE_AI_CHATS_ENABLED` read is `config/orbit.ts:34`; no `NEXT_PUBLIC_` variant (`app/page.single-ai.test.tsx` pins unset → off, `on` → on, Orbit off → on, and no client read). The browser gets a boolean prop only.
- **A3** met: `.env.example` adds the variable with one comment line.
- **A4** met for tests: main's suite passes unedited with the switch on (`vitest.config.mts` `test.env`); tester spot-checked switch on in the harness.
- **B5** met: refusal placement checked per route. `/api/chat` right after `requireAppUser`, before the body is parsed; `/api/images` after the `orbit: true` branch and before any read or reserve; `/api/import` before validation or insert; course quiz before `isUuid` and the course read; `PATCH /api/conversations/[id]` with `modelId` before the lookup. `requireAppUser` (`lib/api.ts:8`) only reads the session; it counts nothing. Tests in `app/api/single-ai-chats.test.ts` assert no reserve, provider or insert. Reviewer grep of `app/api/**/route.ts` for `provider`, `modelId`, `isProvider`, `body.provider`: the only other routes are `orbit` (Orbit's own; every lookup filters `orbit_mode = true`, so an old chat id can't be continued there), `speak`/`transcribe` (no AI choice), `courses/import` (configured provider), `projects`, `courses`, `courses/[id]`, `assignments/[itemId]` and `usage` (no AI choice taken from the student). None missed.
- **B6** met by tests: Orbit route tests on main pass unedited; appended switch-off success tests for images `orbit: true`, import `"orbit"`, quiz `'orbit'`, and conversation rename/move/archive/delete/read.
- **B7** met: refusal before lookup, same 403 for another student's id (test at `app/api/single-ai-chats.test.ts:106`); main's ownership tests pass. `provider=older|all` keep `.eq("user_id", auth.user.id)` and the archived filter on every branch (`app/api/conversations/route.ts:22-25`), tested against another student's rows (`:218`, `:234`). RLS untouched.
- **B8** met: `singleAIRefusal()` logs nothing.
- **C9** not met: item 3 above (200-row cap). Otherwise listed in Older chats, Search and Archived (`all`); tester opened one of each kind.
- **C10** met in the harness (tester): messages, Wolfram/Python steps without Run again, quiz chat; incomplete/partial markers untouched in code.
- **C11** met: tests on the routes and tester for rename, move, archive, restore, delete; export and save-to-course remain on the old-chat screen.
- **C12** partly met: composer, Tools, model menu, voice, Edit, Continue, Regenerate, Try again, Related and Run again are not rendered (render and source tests). Not met: item 2 (leaving drops the Orbit chat) and item 1 (no account menu).
- **C13** met: `/api/chat` and `/api/images` 403s map to `SINGLE_AI_OFF_TEXT`, `retryPlan: "unknown"`, no resend (tester stale-tab check). Course quiz stale-tab reload is a follow-up.
- **C14** met: no `data-theme` with the switch off; tester measured 4.5:1 on visible text in light and dark.
- **D15** met: `startApp` always opens Orbit; `launchFor` sends non-Orbit launches without a `conversationId` to Orbit and drops `submitQuiz` for old chats (`app/chat/single-ai.test.ts`).
- **D16** met by render tests; not verified in a browser (tester had no course fixtures).
- **D17** met: no select when off, `dest` forced to `"orbit"`, `IMPORT_TARGETS` unchanged; tester imported into Orbit.
- **D18** met: `courseAi()` in `components/course-workspace.tsx`.
- **E19/E20/E21** met: rail, switcher and pickers gated on `singleAI`; copy switched only when off; plan line names the four companies without offering a choice or unlimited use. `NOT_ENABLED_TEXT` stays true because Orbit off keeps the four chats.
- **F22** met: `git diff --name-status origin/main...HEAD -- '*.test.ts' '*.test.tsx'` shows only added files (`A`), no edited main test.
- **F23** met except the failing tester test.
- **F24** not met: `npm test` has 1 failure (must-fix 1).
- **G25** met by render tests (rail, switcher, pickers absent). **G26** met per tester (44px button, no sideways scroll at 375). **G27** not met: item 5 (focus).
- **H28** met: `git diff origin/main...HEAD | grep WOLFRAM` shows only context lines and the handoff and checklist notes; nothing sets or stubs either variable. **H29** met (handoff line).
- **I30** met: dated sections in `docs/PRODUCT_SPEC.md`, `docs/ORBIT_MODE.md`, `docs/ARCHITECTURE.md`; history kept; `ORBIT_TOOLS_PLAN.md` "As built" note with reasons. `CURRENT_STATE.md`/`DECISIONS.md` untouched. The PRODUCT_SPEC section says Jake owns it and is marked awaiting approval. Update the handoff "Status" line after the fixes (it still says "awaiting tester and reviewer").
- **I31** met. **I32** not yet written (PR step). **I33** met: every file is the change, its tests, `.env.example`, the one `vitest.config.mts` line, the four docs, the handoff, the checklist or tester report; `package.json`/`package-lock.json` unchanged; no `eslint-disable`.
- **Safeguards:** secrets server-side (met; a boolean prop only); no message content logged (met); ownership/RLS (met, B7); reserve → call → reconcile (met: refusals come before any reserve, Orbit paths untouched, `lib/billing`, `config/economics.ts`, `app/api/orbit`, `lib/orbit`, `lib/chat/turn.ts` unchanged); no silent substitution (met: old chats are never continued in Orbit; non-Orbit launches without a chat go to Orbit openly as new Orbit chats); no dropped history (met for content; see must-fix 4 for the failed-load impression); payments disabled (unchanged); config in `config/` (met); design tokens (met: `bg-brand`, `text-on-brand`, `border-line`, `bg-surface-100`, `text-ink` from `app/globals.css`); no migration (met).
- **Switch default and how it reaches the browser:** default off when unset (decision 1). Note for the approver: merging and deploying with the variable unset in Vercel removes the four chats in production at once; set `SINGLE_AI_CHATS_ENABLED=on` before merge if that is not wanted yet.

**HUMAN REVIEW REQUIRED:** the whole PR (removes student-facing features), `docs/PRODUCT_SPEC.md` (Jake), `vitest.config.mts` (the `test.env` line that runs main's tests with the switch on), and the `docs/ORBIT_TOOLS_PLAN.md` section 13 production checks. No file under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code or `supabase/migrations` is touched, and no live paid call was made. `needs-human`, no auto-merge, second-model review.

### Round 2 — 2026-12-22, `715ff92`

**Verdict: CHANGES_REQUESTED** (and HUMAN REVIEW REQUIRED stays).

Reviewed `git diff eeeac00..715ff92` (updater fix commit `952c232`, tester round 2 `715ff92`) and re-read the whole PR diff against `origin/main` `e50bb83`.

#### Checks run by the reviewer

Through `safe-env.sh` (provider keys unset, `LIVE_MODELS` off, no paid call): `npm run lint` pass; `npm run typecheck` pass; `npm test` pass, 256 files, 3,191 tests (including `components/single-ai-off.tester.test.tsx`); `npm run build` pass (43/43 pages). `git status` clean afterwards.

#### Round 1 must-fix items

1. Account menu at every size with the switch off: **met** (`components/orbit-chat.tsx` sidebar footer drops `md:hidden` only when `singleAI` is false; tester saw it at 768 and 1280 and beside an old chat; tester test passes).
2. Orbit kept beside an old chat, Back to Orbit keeps the open chat, draft and files: **met** (`app/chat/single-ai.ts` `olderLayout`, `backToOrbit` sends `"show"`, which never calls `newChat`; tester confirmed at three sizes).
3. Load more: **met** (`addOlderPage`, `loadMoreOlder`, `refresh` reloads as many pages as were loaded; tester reached 257 rows and found a page-2 chat in Search).
4. Lasting load error with Try again (a read only): **met**.
5. Focus to the title on open: **met**.

#### New layering: can hidden Orbit send, and is switch on unchanged?

- **Hidden Orbit cannot send.** With an old chat open, Orbit's `<main>` (composer, Tools, voice, header actions) is `hidden`, so nothing in it can be focused or clicked, and Orbit's own shortcuts stay off because `visible` is still `orbitMode`. A turn that was already running when the old chat opened keeps streaming in Orbit; that is the same turn, not a new send. The sidebar controls that stay reachable (New chat, chat rows, course tree, folders, Search, Archived, Usage, account) only open or manage chats, and each calls `showOrbit()` first. None calls `/api/orbit` or another paid route. The old-chat layer still refuses every send (`readOnly` guards plus the server refusal).
- **Switch on is unchanged.** `olderLayout(true, …)` returns `orbitHidden: !orbitMode` and `chatClass: "flex h-dvh"`, as on main; the Orbit wrapper condition only adds `readOnly`, which is false; `olderOpenId` is always null, so `showOrbit`, `shownActive` and the Search `open` condition behave as before; the account footer keeps `md:hidden`. Main's suite passes unedited with the switch on.
- No main test edited (`git diff --name-status origin/main...HEAD -- '*.test.ts' '*.test.tsx'` lists only added files). No new route, dependency, WOLFRAM line or `eslint-disable`. Server routes unchanged since round 1, so B5–B8 stand as reviewed.

#### Must fix in this PR (most serious first)

1. `components/orbit-chat.tsx:1724` (the `aside`), with the old-chat layer from `app/chat/chat-app.tsx:1629` — **R2-4: on a phone, 32 Tab stops go through Orbit's off-screen sidebar behind an open old chat, and Enter on one acts unseen** (checklist items 25 and 26: no dead stop on an old chat). Done looks like: while an old chat is open (`olderOpenId` set) and Orbit's phone sidebar is closed, the `aside` is out of the tab order below `md` only, for example `max-md:invisible` (visibility removes it from the tab order and the accessibility tree) or `inert` driven by a `md` media query. At md+ the sidebar stays usable beside the old chat. Orbit's `<main>` is already `hidden`, so it needs nothing more. The same off-screen stops on main's Orbit home screen are older than this PR: leave that as a follow-up, not in this diff. Test: a source or render check that the `aside` gets the phone-only hiding class when `olderOpenId` is set and the sidebar is closed, and not with the switch on.
2. `components/orbit-chat.tsx:1159` (`renameChat`) and `:1175` (`moveChat`), with `app/chat/chat-app.tsx:361`, `:336` and `:1761` (`active?.title`) — **R2-1: renaming (or moving) the open old chat from the sidebar leaves the old title in its header and in Export's file name and heading.** The header names the wrong title for history the student just renamed. Done looks like: when Orbit renames or moves the chat whose id is `olderOpenId`, it tells `ChatApp` (a small callback such as `onOlderChanged(id, { title } | { projectId, sectionFolderId })`), and `ChatApp` patches that row in `convs[provider]`, so the header, Export and the folder chip show the new values at once. Switch on: no change. Test: a unit or source check that the callback is called for the open old chat and that ChatApp patches its summary.
3. `app/chat/chat-app.tsx:261` — **R2-3: Ctrl+K from an old chat closes it** (it calls `setOrbitMode(true)` before asking Orbit for Search). Done looks like: for `"search"` the handler only sends the request and leaves `orbitMode` false, so Search opens over the old chat, as the sidebar's Search button already does (`SearchChats` opens when `olderOpenId` is set), and Escape returns focus to the old chat's title. Ctrl+Shift+O keeps switching to Orbit. Test: source check on the handler.
4. `components/orbit-chat.tsx:1603` (`answerRequest`) — **R2-2: Ctrl+Shift+O from an old chat, while Orbit had a chat open, leaves focus on `<body>`**; one `requestAnimationFrame` runs before the empty-chat composer replaces the open-chat one. Done looks like: focus is moved after the new-chat render commits, for example by bumping a counter in `answerRequest` and focusing `messageBox` in a `useEffect` keyed on that counter (the pattern `titleFocus` already uses in `ChatApp`), for both `"new"` and `"show"`. Test: source check.

#### Follow-ups (not blocking)

- Off-screen Orbit sidebar Tab stops on Orbit's own phone home screen (older than this PR).
- After archiving or deleting the open old chat from the sidebar, focus goes to `<body>` (tester observation). Fix it alongside must-fix 4 if the same focus helper covers it; otherwise follow-up.
- A synchronous double click on Load more sends `offset=200` twice; `addOlderPage` drops the duplicates, so rows stay unique. A ref guard would stop the extra read; not blocking.
- Round 1 follow-ups stand: bug 6 (Search and Archived don't name the AI), the stale-tab course quiz reload, the hidden ChatApp's wasted reads, and metered Read aloud.
- Handoff: after this round, update the PR 10 section's Status and "Checks actually run" lines (they still describe round 0/1).

**HUMAN REVIEW REQUIRED:** unchanged from round 1. The whole PR removes student-facing features; `docs/PRODUCT_SPEC.md` (Jake); `vitest.config.mts` (`test.env` line); the `docs/ORBIT_TOOLS_PLAN.md` section 13 production checks. No file under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code or `supabase/migrations` is touched, and no live paid call was made. `needs-human`, no auto-merge, second-model review. Approver note stands: the switch defaults to off when unset, so merging with `SINGLE_AI_CHATS_ENABLED` unset in Vercel removes the four chats in production at once.

### Round 3 — 2026-12-22, `f3c1a9e`

**Verdict: CHANGES_REQUESTED** (and HUMAN REVIEW REQUIRED stays).

Reviewed `git diff 28b050f..f3c1a9e` (updater fix commit `790df3f`, tester round 3 `f3c1a9e`) and re-checked the PR as a whole against `origin/main` `e50bb83`.

#### Checks run by the reviewer

Through `safe-env.sh` (provider keys unset, `LIVE_MODELS` off, no paid call): `npm run lint` pass; `npm run typecheck` pass; `npm test` pass, 256 files, 3,196 tests; `npm run build` pass (43/43 pages). `git status` clean afterwards.

#### Round 2 must-fix items

1. R2-4 phone Tab stops: **met**. `components/orbit-chat.tsx:1732` adds `max-md:invisible` only when `olderOpenId` is set and the phone sidebar is closed; tester saw no hidden stops at 375 and a usable sidebar at md+.
2. R2-1 rename/move of the open old chat: **met** for the header, Export and course chips (`onOlderChanged` → `patchConvs` in `app/chat/single-ai.ts`). The standalone-folder chip is still missing for non-starting apps (R3-2, below).
3. R2-3 Ctrl+K over an old chat: **met** (`app/chat/chat-app.tsx:262` switches to Orbit only for `"new"`).
4. R2-2 focus after Ctrl+Shift+O: **met** (`boxFocus` counter plus effect). The archive/delete half is not (R3-1, below).

Switch on is still unchanged: `onOlderChanged` fires only for rows in `older` (empty with the switch on), `setBoxFocus` is called only from `answerRequest` (fed only by the old-chat screen) and from archive/delete when `olderOpenId` is set, and the `invisible` class needs `olderOpenId`. Hidden Orbit still cannot send (its `<main>` stays `hidden`). No main test edited, no route, dependency, WOLFRAM line or `eslint-disable` added.

#### Must fix in this PR

1. `components/orbit-chat.tsx:1609` (the `boxFocus` effect), with the `setBoxFocus` calls in `archiveChat` (about `:1138`) and `deleteChat` (about `:1150`) — **R3-1: after archiving or deleting the open old chat, focus falls to `<body>`.** Both call `setBoxFocus` while `loading` is still true; the message box is `disabled={busy||loading}` (`:1676`), so `focus()` does nothing and is never retried. The handoff's fix-round-2 note says this was fixed, which is not true yet. Done looks like: the effect runs on `[boxFocus, loading, busy]`, focuses only when `!loading && !busy`, and consumes each request once (for example remember the last handled `boxFocus` in a ref), so a later `loading` change never steals focus. Correct the handoff note. Test: a source check that the effect depends on `loading` and guards on it.
2. `app/chat/chat-app.tsx:650` (`openOlder`) and `:373` (`activeProject` reads `projects[provider]`) — **R3-2: an old Claude, Gemini or Grok chat in a standalone folder shows no folder chip** (and so no way to its folder dialog), because `openOlder` seeds `convs[p]`, so the per-app loader at `:429` never fetches `/api/projects?provider=p` for that app. Done looks like: when `openOlder` opens a chat for an app whose folders haven't been loaded, it fetches `/api/projects?provider=<p>` once (an owner-filtered read, no model call) and stores it in `projects[p]`; a failure leaves the chat open with no chip and no error loop. Switch on: unchanged. Test: a source or unit check that `openOlder` loads that app's folders when missing.

#### Follow-ups (not blocking)

Unchanged from round 2: off-screen Tab stops on Orbit's own phone home screen (older than this PR), the Load more double-click read, bug 6 (Search and Archived don't name the AI), the stale-tab course quiz reload, the hidden ChatApp's wasted reads, and metered Read aloud. Update the handoff's Status and checks lines after this round.

**HUMAN REVIEW REQUIRED:** unchanged. The whole PR removes student-facing features; `docs/PRODUCT_SPEC.md` (Jake); `vitest.config.mts` (`test.env` line); the `docs/ORBIT_TOOLS_PLAN.md` section 13 production checks. No file under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code or `supabase/migrations` is touched; no live paid call. `needs-human`, no auto-merge, second-model review. Approver note stands: merging with `SINGLE_AI_CHATS_ENABLED` unset in Vercel removes the four chats in production at once.

### Round 4 — 2026-12-22, `1b8a152`

**Verdict: PASS.** HUMAN REVIEW REQUIRED (listed at the end): this PASS does not replace Noah's or Jake's review. The PR gets `needs-human` and no auto-merge.

Reviewed `git diff 310bfd1..1b8a152` (updater fix round 3 `5c351ba`, tester round 4 `1b8a152`, which found no bugs) and did a last full pass of `git diff origin/main...HEAD` against every checklist item and `docs/code_review.md`.

#### Checks run by the reviewer

Through `safe-env.sh` (provider keys unset, `LIVE_MODELS` off, no paid call): `npm run lint` pass; `npm run typecheck` pass; `npm test` pass, 256 files, 3,198 tests, 0 failing; `npm run build` pass (43/43 pages). `git status` clean afterwards.

#### Round 3 must-fix items

1. R3-1 focus after archiving or deleting the open old chat: **met**. `components/orbit-chat.tsx` focus effect on `[boxFocus, loading, busy]` waits for `loading` to end and handles each request once (`boxFocused` ref). Tester saw focus stay on the title while the archive loaded, then move to "Message Orbit", at 768 and 1280 in light and dark.
   - **The updater's deviation is accepted.** A request made while a turn is running is dropped, not held. The tester confirmed the rows and their menus are disabled during a turn, so the case can't be reached. Dropping it also means focus never jumps when a long turn ends, which is the safer behaviour.
2. R3-2 folder chip: **met**. `app/chat/chat-app.tsx` `openOlder` reads `/api/projects?provider=<app>` once per app when that app's list was never loaded (owner-filtered `GET`, no model call, no retry on failure). Tester: Claude, Gemini and Grok chats in "My folder" each show the chip, with one read per app; a failed read leaves the chat open with no chip, no retry and no console error.

#### Final pass

- **Scope (items 33, code_review "Blocking"):** every file in `git diff --stat origin/main...HEAD` is one of these: the change, its tests (6 new test files), `.env.example`, the one `vitest.config.mts` line, the four docs, the handoff, this review or the tester report. No harness, script, screenshot, log or temporary config. `package.json` and `package-lock.json` are unchanged. No added `eslint-disable`, `console.*` or `NEXT_PUBLIC_` switch. The size fits a feature removal with a read-only history view.
- **Main tests:** none edited. `git diff --name-status origin/main...HEAD -- '*.test.ts' '*.test.tsx'` lists only added files. Main's suite runs with the switch on through `vitest.config.mts` `test.env`.
- **A1–A4:** met (round 1). The switch is server-only, default off when unset, and reaches the browser only as the `singleAI` boolean prop from `app/page.tsx`.
- **B5–B8:** met (round 1, routes unchanged since).
  - The refusal comes after sign-in and before any read, write, rate-limit count, reservation or provider call on `/api/chat`, `/api/images` (non-Orbit), `/api/import` (non-Orbit), the course quiz (non-Orbit) and `PATCH` with `modelId`.
  - No other route takes a separate-AI choice. Orbit's routes all filter on `orbit_mode = true`.
  - `provider=older|all` is owner-filtered and keeps the archived filter.
  - Nothing is logged.
- **C9–C14:** met.
  - Older chats, Load more (257 rows reached) and Search cover every old chat.
  - Old chats open read-only with full content, the AI named, Orbit's neutral tokens and 4.5:1 contrast.
  - Rename, move, archive, restore, delete, export and save-to-course all work.
  - A lasting load error with Try again.
  - Stale-tab refusals show their own text, never a resend.
  - Item 12 as built: "Back to Orbit" returns to Orbit exactly as it was, and Orbit's sidebar keeps New chat. This replaces "New chat in Orbit" (round 1 must-fix 2) and is better: it never discards a draft or files.
- **D15–D18, E19–E21:** met (round 1; render tests; tester).
- **F22–F24:** met.
- **G25–G27:** met.
  - No hidden tab stops: the phone sidebar is `max-md:invisible` behind an old chat, Orbit's `<main>` is `hidden`, and rail, switcher and pickers are not rendered.
  - Focus goes to the title on open and to the message box on return.
  - New controls are 44px with accessible names.
- **H28–H29:** met. No added WOLFRAM line except the handoff and checklist notes.
- **I30–I31:** met. The docs are dated and honest: `PRODUCT_SPEC.md` marks the change as Jake's and awaiting approval, and `ORBIT_TOOLS_PLAN.md` explains each place the build differs. `CURRENT_STATE.md` and `DECISIONS.md` are untouched.
- **I32:** to be written at the PR step: `docs/reviews/feature-146-orbit-only-10-pr.md`. It must have no closing keyword, section 13 as checkboxes, the rollback, `needs-human`, and auto-merge off.
- **Before opening the PR, the updater also updates the handoff's PR 10 Status line** (it still says "awaiting tester round 4 and reviewer round 4") and its final checks line (3,198 tests).
- **Safeguards:** all met.
  - Secrets stay server-side; the browser gets a boolean only.
  - No student content is logged.
  - Ownership and RLS are unchanged and tested.
  - Reserve → call → reconcile: refusals come before any reserve, and the Orbit paid paths, `lib/billing` and `config/economics.ts` are untouched.
  - No silent substitution: old chats are never continued in Orbit, and launches without a chat open as new Orbit chats openly.
  - No dropped history.
  - Citations and incomplete markers render as on main.
  - Payments stay disabled.
  - The switch lives in `config/orbit.ts`.
  - Design tokens only.
  - No migration.
  - The tester used synthetic data with `LIVE_MODELS` off.
- **Student-tester:** rounds 1–4 at 375×812, 768×800 and 1280×800, in light and dark, with the switch off and on. Round 4 found no open bugs.
  - **Limit, stated plainly:** the tester ran a harness with stubbed `fetch`, not a real server or database, because local Supabase couldn't start. The real routes, RLS and signed-out pages were checked through route tests only.
  - The approver should do the `docs/ORBIT_TOOLS_PLAN.md` section 13 checks in production or staging before relying on this.

#### Follow-ups (not blocking; for the handoff)

- Off-screen Tab stops on Orbit's own phone home screen (older than this PR).
- Search and Archived chats don't name an old chat's AI (tester bug 6).
- A stale-tab course quiz reloads `/` on the 403.
- The hidden `ChatApp` still makes wasted list reads with the switch off.
- Read aloud in old chats is metered through `/api/speak`.
- A double click on Load more reads the same page twice; duplicates are dropped.
- The "Indexing…" file-chip label.
- Delete the hidden four-chat code after Noah confirms the result in production.

#### HUMAN REVIEW REQUIRED

- **HUMAN REVIEW REQUIRED:** the whole PR removes student-facing features (the four separate chats and every AI picker). `needs-human`, no auto-merge, second-model review before merge.
- **HUMAN REVIEW REQUIRED:** `docs/PRODUCT_SPEC.md`, a product-promise change Jake owns (same-chat model switching no longer applies with the switch off).
- **HUMAN REVIEW REQUIRED:** `vitest.config.mts`, the `test.env: { SINGLE_AI_CHATS_ENABLED: "on" }` line that keeps main's tests unedited and running with the switch on.
- **HUMAN REVIEW REQUIRED:** the approver ticks `docs/ORBIT_TOOLS_PLAN.md` section 13 in production. After merge, Noah confirms the switch-off result in production before any hidden code is deleted.
- **HUMAN REVIEW REQUIRED, deploy timing:** the switch defaults to off when unset. Merging with `SINGLE_AI_CHATS_ENABLED` unset in Vercel removes the four chats in production at once. Rollback: set it to `on` and redeploy, or revert. No data changes either way.
- No file under `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `lib/billing`, `config/economics.ts`, reserve/settle code or `supabase/migrations` is touched. No migration, and no live paid model call was made.

## Second-model review (December 22, 2026)

Independent review of `git diff origin/main...HEAD` (base `e50bb83`, code at `1b8a152`; HEAD `ad46fa1` adds only the first reviewer's round 4). The first reviewer's verdicts were not relied on.

**Verdict: CHANGES_REQUESTED** (one observed layout bug; the rest are low and need not block).

### Observed

1. **`app/chat/single-ai.ts:28` (`fixed inset-0 flex md:left-72`): on a computer, Orbit's sidebar paints over modals opened from an old chat.** The old-chat layer is `position: fixed` with no z-index, so it is its own stacking context at level 0. Orbit's `<aside>` (`components/orbit-chat.tsx`, `z-30`, a flex item even at `md:static`) paints above everything inside that layer, including the `fixed inset-0 z-[80]` file preview (`components/document-preview.tsx:72`).
   - Scenario: at 1280x800, switch off, open an old chat that has an attached file and click its chip. The preview's left 224px (from x=64 to x=288), including "Document preview", the file name and the start of every line, is hidden behind the sidebar. The sidebar also stays clickable through the `aria-modal` dialog. At 768px wide, 288 of 768px are hidden.
   - Reproduced in headless Chromium with the built CSS and the class strings copied into static markup (scratchpad only, not the running app): `elementFromPoint` at the file name returns the sidebar.
   - New with this PR: with the switch on, the chat layer is not fixed.
   - Done looks like: the preview, and any other non-`<dialog>` overlay opened from an old chat, covers the whole window above the sidebar (for example, give the old-chat layer a z-index above the sidebar's), checked at 768px and 1280px.
2. Low. `app/chat/chat-app.tsx` (the `active && (dropped[...] || chatSettings.summarized)` banner, about line 1849): a long old chat still says "<model> gets a summary of older messages plus the recent ones", or "ask again or restate any important details". Nothing is sent from a read-only chat and there is no box to ask in. Done: hide or reword it when `readOnly`.
3. Low. `components/archived-chats.tsx:49`: with the switch off the dialog lists old chats and says "Restore a chat to continue where you left off", but restored old chats cannot be continued.

### Read from the code, not run

4. Low. `components/orbit-chat.tsx:979` (`if(old?.ok)`, no else): if `GET ?provider=older` fails on first load while the other reads succeed, there is no "Older chats" group, Search finds no old chat and nothing is said. History looks gone until a reload. Done: one short line with Try again.
5. Low. `components/orbit-chat.tsx:1138` and `:1150`: while an old chat is open, Orbit's own open chat is not highlighted. Archiving or deleting that row from the sidebar calls `newChat()`, which calls `showOrbit()` and closes the old chat the student was reading.
6. Limitation, already disclosed in the handoff: a tab still running main's code treats the 403 as signed out and reloads, so the typed message is lost without the new text.
7. Suggestion: `app/layout.tsx:23` still describes the site as "GPT, Claude, Gemini and Grok in one place for students."

### Checked, no problem found

- **Refusals:** every route that takes a separate-AI choice (`chat`, non-Orbit `images`, non-Orbit `import`, non-Orbit course quiz POST, `PATCH` with `modelId`) refuses right after sign-in, before any database read or write, rate-limit count, reservation or provider call. `/api/chat` refuses before reading the body, so retry, edit, run, voice and continuation are covered. `/api/orbit` and `lib/orbit/image.ts` only accept `orbit_mode` chats, so an old chat cannot be continued in Orbit. No silent substitution.
- **Reserve, call, reconcile:** no billing, economics, Orbit or turn code changed.
- **`provider=older|all` and the folder read:** both filter by `user_id` (plus RLS); the folder read returns only the caller's folders. No leak found.
- **Switch on:** no behaviour difference from main found in the diff.
- **Scope:** main's tests are unedited (test files are additions only); no `package.json` change, `eslint-disable`, Wolfram variable or literal colour added. The one test config change is the `vitest.config.mts` line.
- **Docs:** match the code, apart from the copy in items 2 and 3.

Checks run through `safe-env.sh` with `LIVE_MODELS` off and no paid calls: `npm run lint` clean; `npm run typecheck` pass; `npm test` 256 files / 3,198 tests pass; `npm run build` pass.

HUMAN REVIEW REQUIRED stays (the PR removes features).

## Second-model re-check (December 22, 2026)

Re-check of `git diff a5793d8..af8fb1f` (fix round 4) and of `docs/reviews/feature-146-orbit-only-10-pr.md`.

**Verdict: CHANGES_REQUESTED, PR description text only.** The code passes. Once item 1 is corrected, this verdict is a PASS with no further code check needed from the second reviewer.

### Must fix

1. `docs/reviews/feature-146-orbit-only-10-pr.md:176-179`: the decisions are listed under **"Owner decisions"**, but the linked comment (7960865673) says they are the feature session's decisions, which Noah or Jake can overrule. An approver could read them as already approved. Done: head them as the feature session's decisions, not yet approved. Also say that the production check on line 178 was relayed by the dispatcher session, as the linked comment does.

### Suggestions (same file)

- Line 31: "It nothing logs" should be "It logs nothing".
- Line 99: tester rounds 2 and 3 also found new bugs (4 and 2, all minor, all fixed).
- Line 160: nothing in fix round 4 has been checked in a browser by the updater or tester, not only the layer change. The static-markup check below covers the layer.

### Fixes confirmed

- **Layer (item 1 above in the first pass):** `z-40` is in the built CSS. In headless Chromium with that CSS and the class strings copied into static markup (not the running app), at 375x812, 768x800 and 1280x800: the file preview covers the whole window and the file name is on top; the toast and a modal `<dialog>` are on top; at 768 and 1280 the sidebar's account menu and row menu stay on top beside an old chat; with Orbit shown, the phone drawer's menus are unaffected. The only path I found that opens an old chat from the phone drawer closes the drawer first.
- **Long-chat notice:** hidden only when read-only; switch on unchanged.
- **Archived chats line:** changed only for `provider="all"`, which only the switch-off screen asks for.
- **Older chats load failure:** a lasting `role="alert"` with a 44px Try again; a failed older read no longer rejects the rest of the refresh. Read from the code, not run in a browser.
- No new route, billing, ownership or dependency change. Tests from main are still unedited.
- The PR description says "Part of #146", has no closing keyword, ends with both attribution lines, and lists all 25 rows of `ORBIT_TOOLS_PLAN.md` section 13.

Checks run through `safe-env.sh` with `LIVE_MODELS` off and no paid calls: `npm run lint` clean; `npm run typecheck` pass; `npm test` 256 files / 3,202 tests pass; `npm run build` pass (43/43 pages).

HUMAN REVIEW REQUIRED stays (the PR removes features).
