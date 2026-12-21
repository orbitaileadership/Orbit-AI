# Review: feature/146-orbit-only-3 (#146 PR 3)

## Goal

A student who opens the app lands in Orbit and sees one message box, one Tools button and a few short plain sentences, instead of an AI choice, small labels and long notes such as "Thinking policy". **Priority: P1.**

Part of #146. Baseline: `origin/main` at `0ed761e` (PRs 1 and 2 merged). Noah confirmed on December 20 that Orbit Mode is on in production (`ORBIT_MODE_ENABLED`, `config/orbit.ts:22`).

## In scope

- `app/chat/chat-app.tsx`: the start-up choice of app (`APP_KEY`, lines ~340-367) so Orbit opens by default. Nothing else in this file unless the default needs it.
- `components/orbit-chat.tsx`: the empty screen, header, composer, disclosure line and the error area (including "Failed to fetch" and where the error shows on short phones).
- One Tools button in Orbit's composer. It holds **only things Orbit already does today**: Add files (up to `ORBIT.maxAttachments` text documents), the course or folder already chosen (shown, and cleared, if Orbit supports that today) and Thinking level with one plain sentence. Reusing `components/tools-menu.tsx` is preferred; if it changes, the four separate chats must behave exactly as before.
- Small wording changes to Orbit strings on this screen, kept truthful.
- Tests for the above, this review, the tester report, the handoff and the PR description.

## Out of scope

- Any new tool or paid call: web search, images, scanned PDFs, Python, plugins, connected apps, computer folders, study modes, "Only my course material", create image, dictation, voice (PRs 6-9). No placeholder or "coming soon" item for them either.
- Removing the four separate AIs, the app rail, `AppSwitcher` or any AI picker (PR 10). They stay reachable.
- Courses, quizzes, calendar, plugins, settings and dialogs (PRs 4a, 4b), home page (PR 5), login and signup (PR 11).
- `app/api/orbit/route.ts` behaviour, routing, voting, the adaptive path, `config/` values (prices, limits, model IDs, thinking levels and default), payments.
- `lib/orbit/direct-context.ts` (#143's unmerged work), `docs/CURRENT_STATE.md`, `docs/DECISIONS.md`, new dependencies, new settings.
- #145 bugs on other screens: CHAT-1 in the four chats, CHAT-2, CHAT-3 (sidebar menu cut off, `components/sidebar-section.chat-audit.test.tsx` must keep its `it.fails`), CHAT-10, COURSE-7, PLUGINS-1/7, and the Orbit Helper storage note. PR 3 must not edit `components/sidebar-section.tsx`, `lib/plugins/state.ts` or `lib/folder/helper-client.ts`.

## Done checklist

Browser checks use synthetic `orbitonly-*@example.test` accounts on local Supabase with `LIVE_MODELS=off` (demo replies). Sizes: phone 375×812, short phone 375×667 and 375×600, desktop 1280×800, in light and dark.

### Orbit opens by default

1. **Orbit is the first screen.** A browser with nothing saved opens `/chat` in Orbit. A browser whose saved choice is Orbit, or is missing or invalid, opens Orbit. A browser whose saved choice is one of the four AIs also opens Orbit; that student reaches the old chat in one tap from the rail or switcher. If the session instead keeps a saved separate-AI choice, it records that decision on the issue and in the handoff, and the checklist is read that way. *Proof:* unit test on the start-up choice (a small pure function is fine); tester with a clean profile and with `polar.app.v1` set to `openai`.
2. **Old chats stay reachable.** From Orbit the student can still open ChatGPT, Claude, Gemini and Grok and read an existing chat in each. Course launches that name a separate AI still open it. *Proof:* tester at both sizes; diff shows the rail, switcher and `courseLaunch.provider` handling kept.
3. **Flag off is plain and safe.** With `ORBIT_MODE_ENABLED` off locally, opening the app shows Orbit; sending shows a short plain message, makes no model call, keeps the typed text, and the other chats stay reachable. *Proof:* tester run with the flag off; the route's `orbit_not_enabled` check (`app/api/orbit/route.ts:56`) is untouched.
4. **The first message in a new Orbit chat sends.** With no chats at all (new account) and after New chat, typing a question and pressing Send or Enter sends it once and a demo reply appears. This is the Orbit version of #145's CHAT-1. *Proof:* tester with a brand-new synthetic account at both sizes.

### Simplified screen

5. **One message box, one Tools button.** The composer has the message box, one button labelled "Tools" (visible text or `aria-label`), and Send/Stop. The separate attach button, the thinking-level dropdown and the "Orbit routing · one answer" strip are no longer in the composer row. There is no second Tools-like menu. *Proof:* component test with `renderToStaticMarkup`, or diff read plus tester screenshots.
6. **Tools holds only working items.** Opening Tools shows Add files and Thinking level, plus the chosen course or folder if Orbit supports that today. Each item works: Add files opens the picker and keeps the 3-file and text-document rules and messages; Thinking level offers the same options as today (Auto, Low, Medium, High) and its choice is used on the next send. Nothing for search, images, Python, plugins, folders, study modes, voice or dictation appears. *Proof:* tester; diff read; a test that the menu lists no tool Orbit can't do.
7. **Thinking level default is unchanged.** A fresh Orbit screen starts at `DEFAULT_THINKING_LEVEL` (Medium), and the request sends `thinkingLevel` exactly as before (omitted for Auto). The current level is visible somewhere without opening a long note, for example in the Tools item. One plain sentence explains it, truthfully, such as that higher thinking can take longer and use more allowance. *Proof:* unit test or diff read of the request body; tester checks the network request.
8. **Long notes gone, short line kept.** The "Thinking policy" details block and the long `title` tooltips about routing and policy are removed. Under the message box this line shows, word for word: "Orbit can make mistakes. Your message is shared with the AIs that answer it." *Proof:* test asserts the exact line and the absence of "Thinking policy"; tester screenshots.
9. **Short plain text elsewhere.** The empty-screen subtitle and header use short plain words (no "routing", "participating models", "legacy", "bounded"). Disclosures that matter stay, in plain words: when a course or files are attached, the student is told that their text goes to the AIs that answer; demo, simulated, partial ("[Incomplete answer]"), dropped-history and availability notices stay as truthful as today. *Proof:* diff read of every changed string; tester screenshots with a course and a file attached.

### Errors

10. **No "Failed to fetch".** With the network off (DevTools offline), sending in Orbit shows a plain message such as "You're offline or the connection dropped. Your message wasn't sent. Try again." The typed message and attached files come back, and sending again after reconnecting works once. A connection lost mid-answer still says the answer is incomplete and is never shown as complete. This fixes #145 CHAT-6 for Orbit. *Proof:* unit test of the error-text mapping for a `TypeError` network failure; tester offline run at both sizes.
11. **Errors are visible on short phones.** At 375×667 and 375×600, an error after sending from the empty screen and from a chat with messages is visible without scrolling (near the composer, or the view scrolls to it), and it is announced (`role="alert"` kept). *Proof:* tester screenshots at both short sizes, with the on-screen keyboard closed.
12. **Other error codes still read correctly.** Every existing `ERRORS` code still maps to a message, and messages that say completed calls may use allowance still say so. *Proof:* diff read; existing tests pass.

### Layout, readability and access

13. **Fits and reads well.** No page scrolls sideways at 375px (`scrollWidth <= clientWidth`; the starter chips may scroll in their own row). No student text computes under 16px (`app/design-tokens.test.ts` still passes with no new exemption). New or changed text and icons meet 4.5:1 (text) and 3:1 (icons and focus rings) in light and dark, using tokens from `app/globals.css`. The Orbit graphic stays a true circle with all four logos visible. *Proof:* guard test; tester measurements at all sizes in both themes.
14. **Tools menu fits every size.** It opens fully on screen at 375×812, 375×600 and 1280×800, empty screen and chat view, and long course names wrap or truncate without overflow. *Proof:* tester screenshots.
15. **Keyboard and screen readers.** Tools is a button with `aria-haspopup`/`aria-expanded`; it opens with Enter or Space, its items are reachable by Tab or arrows, Escape closes it and returns focus to the button, and clicking outside closes it. The thinking control has a label. Focus rings are visible. Touch targets are at least as large as today. *Proof:* tester keyboard pass on desktop; diff read.
16. **Busy and loading states.** While an answer runs, Tools items that would change the turn are disabled, Stop still works, and the vote panel or activity panel shows as before. *Proof:* tester during a demo reply.

### Access and data

17. **Signed out.** `/chat` while signed out still goes to login; `POST /api/orbit` signed out still returns 401. *Proof:* tester; diff touches no route, `proxy.ts` or `lib/auth`.
18. **Another student's data.** Student B opening or posting to student A's Orbit chat id gets 404 and sees nothing; A's chats, courses and files never appear in B's Orbit screen, including after A signs out and B signs in on the same browser (the saved app choice holds no chat or user data). *Proof:* tester with two synthetic accounts.

### Tests and release

19. **Tests are real and cheap.** New tests cover items 1, 5-8 and 10. They need no browser or network and make no model call. No existing test is removed or loosened, and #145's `it.fails` tests stay as they are. *Proof:* reviewer reads the tests and runs `npm test`.
20. **Checks pass.** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. *Proof:* reviewer re-runs them and records the results.
21. **Small diff.** Only the files in scope plus tests, this review, the tester report, the handoff and the PR description. No screenshots, scripts, harnesses, logs or new dependencies. `lib/orbit/direct-context.ts` and `config/` are untouched. *Proof:* `git diff --stat origin/main...HEAD`.
22. **Handoff and PR.** `docs/handoffs/2026-12-19-orbit-only.md` is updated: PR 3 status, the default-opening decision, which #145 findings PR 3 fixes (CHAT-6 for Orbit, Orbit's first-message check) and which it leaves. The PR says `Part of #146` and ends with auto-merge once it passes.

## Safeguards that apply

- Secrets stay server-side; nothing new reaches the client. No student message content in logs. Synthetic accounts and data only; no production Supabase.
- Ownership checks, RLS, email eligibility and early-access rules untouched. The saved app choice in `localStorage` holds only the app name.
- No billable call is added or changed. Reserve → call → reconcile in `/api/orbit` is untouched. `LIVE_MODELS` stays off: the issue says live tests are not allowed.
- No silent model substitution, no dropped history. Demo labels, partial-answer, dropped-context and availability notices stay visible and truthful. The disclosure line stays visible.
- Citations: none added or changed.
- Payments stay disabled. Model IDs, prices, limits, thinking levels and their default stay in `config/` unchanged.
- Colours and styles come from `app/globals.css` tokens and `components/brand.tsx`. Provider logos are not redrawn and nothing suggests the AI companies endorse Orbit.
- Orbit Mode routing and collaboration (`docs/ORBIT_MODE.md`) are unchanged.

## Human review needed

None planned, so this PR is safe.

**HUMAN REVIEW REQUIRED** applies if the diff touches `app/login`, `app/signup`, `lib/auth`, `proxy.ts`, `lib/billing`, `config/economics.ts`, `supabase/migrations`, or anything that could make a live paid model call. The fix for an accidental touch is to take it out of this PR.

## Rounds


### Round 1 — 2026-12-21 — reviewed `bae9421` — CHANGES_REQUESTED

**Checks I ran** (through the scratch wrapper that removes `LIVE_MODELS`, provider keys and the remote Supabase variables):

- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: 162 files passed; 1,592 tests passed, 10 expected fails (#145's 9 plus the new `components/file-chip.orbit-scroll.test.tsx` `it.fails`).
- `npm run build`: passed (exit 0).

**Scope:** `git diff --stat main...HEAD` lists 11 files: `app/chat/chat-app.tsx`, `app/chat/start-app.ts` (+test), `components/orbit-chat.tsx`, `components/orbit-tools.tsx` (+test), `components/orbit-chat-screen.test.ts`, `components/file-chip.orbit-scroll.test.tsx`, the handoff, this checklist and the tester report. None of them is a harness, script, screenshot or log, and nothing touches `config/`, `lib/orbit/direct-context.ts`, `components/sidebar-section.tsx`, `app/api/orbit/route.ts`, auth, billing or migrations. Writing a new `components/orbit-tools.tsx` instead of changing `components/tools-menu.tsx` is recorded in the handoff, reuses `ClipIcon` and leaves the four chats untouched. I accept it.

**Problems, most serious first:**

1. `components/file-chip.tsx:25` (root `<div>`) and `components/orbit-chat.tsx:258` — on phones, any error after a message with a file scrolls the whole page by 212 to 399 px, so the header and AI switcher leave the screen (tester bug 1, major). Cause: the chip's `sr-only` status at line 38 is absolutely positioned with no positioned parent, and the new `scrollIntoView` then scrolls the document. — Done looks like this: add `relative` to the chip root, which is harmless for the four chats because it only contains the sr-only span. You may also bring the error into view by scrolling only Orbit's own scroll container instead of `scrollIntoView`. Flip `components/file-chip.orbit-scroll.test.tsx` from `it.fails` to `it`. The tester repeats the steps at 375×600 and 375×812 and sees `document.documentElement.scrollTop` stay 0, with the header still on screen after the error and after the retry.
2. `components/orbit-tools.tsx:485-494` (`toggle`) — at 375×600 with a course chosen, the menu opens under the 56 px header. "Add files" is partly covered, and the thinking row is cut off until you scroll inside the menu (tester bug 2; checklist 14 not met). — Done looks like this: measure the space above from the bottom of the header or of the scroll container, not from the window top. Open whichever way has room, so the whole menu, with its Auto/Low/Medium/High row, is visible and nothing sits under the header at 375×600 with a course. 375×667, 375×812 and 1280×800 stay as they are. The tester confirms with `elementFromPoint` at the top of the first item.
3. `components/orbit-chat.tsx:206` (`ERRORS.orbit_not_enabled`) — "from the app menu" points phone students to ☰, which opens the chats list and has no AIs (tester bug 3; checklist 3 is only partly met). — Done looks like this: one short sentence naming something visible at both sizes, for example "Orbit isn’t switched on yet, so your message wasn’t sent. Tap ChatGPT, Claude, Gemini or Grok at the top to use one of them instead." The updater checks where the switcher actually sits on desktop (rail or header) and words it to match, and the tester confirms that the place named exists at 375×812 and 1280×800 with the flag off.
4. `components/orbit-tools.tsx:493` (`setOpen((o) => !o)`) — a double tap or double click opens Tools and closes it again, so nothing seems to happen (tester bug 4). — Done looks like this: a second activation within a short window (about 400 ms) after opening is ignored, or the button only opens and closing is left to Escape, outside click, an item or a later single tap. Keyboard Enter/Space and a single tap still toggle. The tester double-clicks at 375×812 and 1280×800 and `aria-expanded` ends `true`.
5. `components/orbit-chat.tsx:292` — the image/scan rejection reads "Orbit can read indexed text documents. Images and scanned files work in the single-AI chats." It uses jargon ("indexed", "single-AI chats"), which breaks checklist 9's short plain words on this screen. — Done looks like this: plain and truthful, for example "Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok." Keep the same condition and keep the message from saying Orbit can read images. Do the same for line 298 ("A file is still being indexed…"), for example "A file is still being read. Send once it shows Ready." Add or extend a test that asserts the new strings, or that "indexed" and "single-AI" are absent.
6. `components/orbit-chat.tsx:348` (`openFolder`, the trailing `setFiles([])`) — picking a course in Orbit's sidebar silently removes the attached files (pre-existing, found by the tester). Decision: **include it in PR 3.** It is one call in Orbit-only code, on the screen this PR simplifies, and it fits checklist 9 and the course item in Tools. — Done looks like this: picking a course keeps the attached files, so remove `setFiles([])` from `openFolder` only. `newChat` and `openChat` keep clearing them. If the updater finds a reason the files must be cleared (for example, files tied to the previous course), show a short plain notice instead, such as "Your attached files were removed because you changed course." The tester attaches a file, picks a course and sees the chip still there, and the next send carries the file and the new `projectId`. Leave the typed-text clear (`setInput("")`) in the same function as it is unless the session decides otherwise, and record it in the handoff.

**Suggestions (non-blocking):**

- `components/orbit-tools.tsx:549` and `:564-566`: a `role="menu"` should contain only menu items and groups. The course row's `<div>` and the thinking `<p>` lines are static text inside the menu. Screen readers mostly cope, but you could give the course row `role="none"`/`role="presentation"` or move the static text into the group's label. Use `useId()` instead of the fixed `id="orbit-thinking-label"`.
- `docs/handoffs/2026-12-19-orbit-only.md`: before opening the PR, update the status line and the "Left for later" row, which still say "waiting for tester and reviewer" and "being tested". Also record decisions 1-6 above and note for #145 that `/chat` signed in is a 404 (the app lives at `/`; `/chat` only redirects when signed out). That 404 is pre-existing and not PR 3.
- The `PHASES.adaptive_summarizing` rewording ("Updating the conversation summary…") is truthful and in scope. No change needed.

**Checklist status at `bae9421`:**

| # | Status | Evidence |
|---|---|---|
| 1 | Met | `app/chat/start-app.ts` and its test; the tester ran a clean profile and `polar.app.v1=openai` |
| 2 | Met | Rail, switcher and `courseLaunch.provider` effect unchanged in the diff; tester at 375 and 1280. Course launch to a separate AI: diff read only |
| 3 | Not met | Behaviour correct (503, no model call, text kept, route line 56 untouched), but the wording is wrong on phone (problem 3) |
| 4 | Met | Tester: brand-new account, exactly one POST at both sizes |
| 5 | Met | `components/orbit-chat-screen.test.ts`; tester |
| 6 | Met | `components/orbit-tools.test.tsx`; tester (3-file and type rules, thinking choice used on the next send) |
| 7 | Met | `orbitRequestBody` tests; tester saw `thinkingLevel` in the request, and none for Auto |
| 8 | Met | Exact disclosure asserted; "Thinking policy" absent |
| 9 | Not met | Header and subtitle plain; the image and indexing messages use jargon (problem 5); attached files are cleared silently (problem 6) |
| 10 | Met | `orbitFailureText` tests; tester offline and mid-stream runs, "[Incomplete answer]" kept |
| 11 | Not met | Error visible and `role="alert"` kept, but the page shifts after a message with a file (problem 1) |
| 12 | Met | `ERRORS` map unchanged apart from problem 3; allowance wording kept in `orbitFailureText` |
| 13 | Met | Tester: no sideways scroll, ≥16px guard test passes, contrast ≥4.5:1 except the unchanged gradient greeting, circle and logos intact |
| 14 | Not met | 375×600 with a course (problem 2) |
| 15 | Met with a gap | Tester keyboard pass. Double tap (problem 4); see the ARIA suggestion |
| 16 | Met | Tester: Tools disabled while busy, Stop works |
| 17 | Met | Tester: `/chat` redirects to login, `POST /api/orbit` returns 401; no route, proxy or auth file in the diff |
| 18 | Met | Tester with two synthetic accounts: 404 on A's ids; localStorage holds only the app name |
| 19 | Met | New tests are static renders and pure functions, with no network or model call; #145's `it.fails` unchanged |
| 20 | Met | Lint, typecheck, test and build re-run above |
| 21 | Met | See Scope |
| 22 | Not yet | Handoff needs a final status and the decisions above; the PR is not opened yet |

**Safeguards:** met. No secrets reach the client and nothing new is logged. No billable call was added or changed; reserve → call → reconcile in `/api/orbit` is untouched; the tester kept `LIVE_MODELS=off`. Ownership checks and RLS are untouched, and the isolation tests passed. Partial and incomplete states stay truthful (`orbitFailureText` never marks a dropped stream complete). Payments are untouched, and `config/` is unchanged. The new UI uses only tokens from `app/globals.css`.

**Human review:** not required. The diff touches no auth, signup, eligibility, billing, budget or migration file and no live paid call. This stays a safe PR unless a fix adds one.
