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
