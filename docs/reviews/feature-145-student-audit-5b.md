# Review: feature/145-student-audit-5b (#145 PR 5b, chat and web search bugs)

Reviewer checklist, written in round 0 before any code. Branch `feature/145-student-audit-5b`, from `origin/main` `d2607f7` (#157, #146 PR 3). Part of #145.

## Goal

A student who loses the connection, deletes, renames or moves a chat, switches model or turns on "Always search first" always gets the question they asked answered, and gets a plain message when something didn't happen. Nothing fails silently, and no menu is cut off. **Priority: P1** (CHAT-2 and CHAT-3 are P1 bugs that give a wrong answer or block Delete and Archive. The rest are P1/P2 error states on the four separate chats students still use today).

## Where each bug is at d2607f7

All checked in the code at `d2607f7`. "Four chats" means `app/chat/chat-app.tsx` (ChatGPT, Claude, Gemini, Grok). #146 PR 10 removes that screen later, but it is still one tap from Orbit and PR 10 waits on PRs 6–9 and Noah's production check. So each fix below is still worth doing if it stays small.

| Bug | Status | Where now | Fix here? |
|---|---|---|---|
| CHAT-2 Try again after a lost connection | **Still present** | `chat-app.tsx:815-982` (`send`): a thrown fetch lands in `catch` at ~965 with `errorText("unknown")` ("…Your chat is saved…"). Try again at `:1823` calls `send("", true)`, so the server (`app/api/chat/route.ts:161-171`) regenerates the last **saved** question and deletes its answer. In a new chat, `retry` with no id gets `bad_request` (`route.ts:105`), shown as "… couldn't handle that request." Orbit (`orbit-chat.tsx:333-337`) already handles this: it puts the text and files back when the server never accepted the turn. | Yes. P1, gives a wrong answer |
| CHAT-3 "…" menu cut off | **Still present** | `components/sidebar-section.tsx:40`, content wrapper still `overflow-hidden` (#150 only added `min-w-0`). Menus: `components/chat-row-menu.tsx:41` (`absolute top-full`), used in the Chats list `chat-app.tsx:1564` and the course tree `chat-app.tsx:1537`. Orbit's sidebar has no row menus. | Yes. P1 |
| CHAT-4 Delete without asking | **Still present** in the four chats (`chat-app.tsx:599-605`). Orbit already confirms (`orbit-chat.tsx:284`, `window.confirm`). | Yes, reusing the same `window.confirm` pattern |
| CHAT-5 failed rename/delete silent | **Still present**: `deleteChat` returns silently on `!res?.ok` (`:601`). `renameChat` (`:607-613`) updates the title before the request, and its `fetch` has no `.catch` or `ok` check. | Yes |
| CHAT-6 Orbit "Failed to fetch" | **Already fixed by #157**: `orbitFailureText` / `OFFLINE_TEXT` (`orbit-chat.tsx:89-104`), tested in `components/orbit-chat-screen.test.ts:66-87`. | No code. Re-confirm only (item 9) |
| CHAT-8 send while model saves | **Still present**: `setModel` (`chat-app.tsx:557-564`) waits for the PATCH before updating `modelId`. `ModelMenu` and Send are only disabled by `busy`, so a send in that gap uses the old model. | Yes, small |
| CHAT-10 model menu off the left edge on phone | **Moved, probably fixed, unproven**: #150 changed `components/model-menu.tsx:90` to `sm:relative` and the panel to `w-80`. On phone the panel now anchors to the composer's `chat-column relative` box (`chat-app.tsx:1414/1431`). Nobody has re-measured it. | Measure first. Change code only if it still overflows |
| CHAT-11 names cut at 120 without notice | **Still present**: server `slice(0,120)` (`app/api/conversations/[id]/route.ts:76`). Neither rename box has `maxLength` (`chat-app.tsx:1552`, `components/course-chat-tree.tsx:18`). | Yes. The limit stays 120 |
| PLUGINS-8 "Always search first" silently didn't search | **Still present**: `route.ts:268-271` only adds a note for the model. The client gets no flag, and the demo reply ignores the note. Orbit has no web search yet (#146 PR 6), so only the four chats are affected. | Yes |
| Move chat to folder (suspected) | **Still present**: `moveToProject` (`chat-app.tsx:615-619`) has no `.catch`, so offline it throws an unhandled rejection and shows nothing. A refusal shows "…Make sure migration 0002 has been run." | Yes |
| Focus leaves the message box after the first message (handoff "Next action", found testing 5a) | **Still present**: `{composer}` is rendered at `chat-app.tsx:1658` (empty greeting) and `:1840` (below messages), so the textarea remounts. | Yes, if small (the handoff asked PR 5 to do it). The session may drop it with an issue comment |

## In scope

CHAT-2, CHAT-3, CHAT-4, CHAT-5, CHAT-8, CHAT-11, PLUGINS-8, the move-to-folder messages and the first-message focus loss in the four chats. CHAT-10 gets a measurement (and a fix only if it still overflows). CHAT-6 gets a re-confirmation only. The two `it.fails`/audit notes in `docs/STUDENT_FEATURE_AUDIT.md` for these bugs are updated ("Fixed in PR 5b" lines, as PR 2 did). The feature handoff `docs/handoffs/2026-12-19-student-audit.md` gets a PR 5b section.

## Out of scope

- TOOLS-* (5c), CHAT-7 and CHAT-9 (5d, `needs-human`), FILES-5 and TOOLS-4 (waiting on Noah and Jake), TOOLS-10's server status codes (5c).
- Orbit Mode quality and routing (#143). Anything #146 PR 4b or PR 10 replaces: no redesign of the four chats' sidebar, menus or composer, and no new confirm-dialog component.
- Limits, model IDs, fallbacks, prices, allowances. The 120-character title limit and `MAX_MESSAGE_ATTACHMENTS` stay as they are.
- Other developer-facing error strings in `errorText` (`reserve_failed`, `db_setup` mention migrations). Noted, not fixed here.
- Saving the "didn't search" notice so it survives a reload (would need a schema or `web_results` change). The live notice is enough for this PR. Say so in the handoff.
- Any change to `app/api/orbit/`, `lib/orbit/`, `lib/billing/`, `config/economics.ts`, `lib/auth/`, `proxy.ts`, login/signup, `supabase/migrations/`.

## Done checklist

Proof key: **unit** = vitest in node (`renderToStaticMarkup` or a pure helper, no DOM library). **route** = a route test with the existing fake Supabase (`test/fake-supabase.ts`) and `LIVE_MODELS=off`. **harness** = the student-tester's Vite + Playwright harness outside the repo. It mounts the real `ChatApp` / `OrbitChat` / `StudentApp` with real Tailwind and mocked `/api` at **375×812 and 1280×800**. **staging** = needs a real signed-in server, marked "awaiting staging".

### CHAT-2: Try again after a lost connection

1. **Lost before the server accepted the turn, in an existing chat.** Chat has Q1 + A1. Offline, send Q2 (with one ready file). The error never says "Your chat is saved" and never shows "Failed to fetch". It says plainly that the message wasn't sent. After reconnecting, Try again (or Send, if the fix puts the text back like Orbit does) sends **Q2 and its file** once, and A1 stays on screen and on the server. The request is never `retry: true` for a question the server never saved. *Proof:* unit test of a pure decision helper (e.g. "resend as new / regenerate saved / reload first") for the states: no response, response but no `meta`, `meta` received, `done` received. Also a harness offline → online run at both sizes that inspects the mocked `/api/chat` bodies (content, `attachmentIds`, `retry` flag).
2. **Lost in a brand-new chat.** Offline first message, then reconnect and Try again (or Send). Q1 is sent as a new chat (no `retry`, no "couldn't handle that request"). After the harness's reload mock, the question is in the list. *Proof:* helper unit test, plus the harness at both sizes.
3. **Lost after the server accepted the turn** (`meta` received, then the stream drops). Try again regenerates **that** saved question (`retry: true` with the conversation id), which is still correct here. The answer shows as error or partial, never complete. *Proof:* helper unit test, plus a harness run with a stream that ends after `meta`.
4. **No double charge, no duplicate question.** One press of Try again makes at most one `POST /api/chat`. The button is disabled while a run is going (`busy`). When the client can't tell whether the server saved the question (a response came back but no `meta`), it reloads the chat (`GET /api/conversations/[id]`) before deciding. It never resends blind, so the same question is never saved twice. Every resend goes through the normal `/api/chat` path, so reserve → call → reconcile is unchanged. `app/api/chat/route.ts` retry and billing code are not edited for CHAT-2. *Proof:* helper unit test of the "unknown" state, a harness count of `/api/chat` POSTs per click (double click too), and `git diff` showing no change to `reserve`/`settle`/retry lines in `route.ts`.
5. **Regenerate and Edit still work** as before (existing `route.test.ts:231,241` keep passing). *Proof:* `npm test`.

### CHAT-3: "…" menu not cut off

6. Open "…" on the **last** chat in the Chats list and on the last chat in a course group (`CourseChatTree`), with 1, 2 and 8 chats. Rename, Move to folder (when folders exist), Archive and Delete are all fully visible and clickable at 375×812 (sidebar drawer) and 1280×800. The "Move to folder" sub-list is visible too. Escape and an outside click still close the menu. *Proof:* harness measurements (each menu item's bounding box inside the viewport and not covered: `elementFromPoint` at its centre returns the item), plus a screenshot at each size.
7. Collapsing a section still hides its rows and the open/close animation still works. The Orbit sidebar, `FolderBrowser` and course tree sections look the same as on `main`. *Proof:* harness before/after screenshots of the Orbit sidebar and the four-chat sidebar at both sizes.
8. The audit test `components/sidebar-section.chat-audit.test.tsx` no longer has `it.fails` for CHAT-3. If the fix moves the menu instead of changing the wrapper class, the test is rewritten to check what the fix actually changed, and it must fail on `d2607f7`. *Proof:* `npm test`, and the reviewer runs the new test against `d2607f7`'s source (or reads why it would fail there).

### CHAT-6: Orbit offline

9. Re-confirm, no code: offline send in Orbit shows `OFFLINE_TEXT`, puts the text and files back, and a send after reconnecting works once, at both sizes. *Proof:* existing `components/orbit-chat-screen.test.ts`, plus one harness run.

### CHAT-4 and CHAT-5: delete and rename

10. **Delete asks first** in both the Chats list and the course tree: a confirmation that names the chat and says it can't be undone (the same `window.confirm` pattern Orbit and courses use). Cancel makes no request and keeps the chat. OK deletes it. *Proof:* harness with a stubbed `confirm` returning false, then true (count the DELETE requests), at both sizes.
11. **Failed delete says so.** Offline gives "Couldn't delete the chat. Check your connection and try again.", or close wording. A server refusal (500 or 404) gives a plain message without codes. The chat stays in the list either way. *Proof:* harness (offline and mocked 500), at both sizes. A unit test too if the text comes from a helper.
12. **Failed rename says so and keeps the truth on screen.** Offline or refused rename puts the old name back (or never shows the new one) and shows a plain message. A successful rename keeps the new name after the harness's reload mock. An empty name still keeps the old one (current behaviour). *Proof:* harness, at both sizes.
13. **Move to folder.** Offline gives a plain "check your connection" message, and the chat stays where it was (no unhandled rejection in the console). A refusal never mentions "migration 0002" or any code. A successful move still puts the chat in the folder. *Proof:* harness (offline, mocked 400/404, success) with the console checked for `Unhandled`. Plus `grep -n "migration 0002" app/chat/chat-app.tsx` returns nothing.

### CHAT-8: send while the model change saves

14. While the model PATCH is pending, the student can't send with the old model. Either Send/Enter and the model menu are disabled until the save settles, or the send waits for it. The model that answers is the one the picker shows when the message goes, and the reply's label matches the `modelId` sent. If the save fails, the picker stays on the old model, the existing "Couldn't save the model change. Try again." shows, and a send uses the old model with the old label. Model IDs and fallbacks are unchanged. *Proof:* harness with a slow mocked PATCH (pick, then press Enter at once, inspect the `/api/chat` body `modelId` and the reply label), plus a failed-PATCH run, at both sizes.

### CHAT-10: model menu on phone

15. At 375×812, in all four chats, with the menu open (and with "More models" open), the panel's left ≥ 0 and right ≤ 375, and no model name is hidden. Same at 1280×800. If this already holds on `main`, record "fixed by #150" with the numbers and change no code. *Proof:* harness `getBoundingClientRect` numbers in the tester report.

### CHAT-11: long chat names

16. Both rename boxes (Chats list and course tree) stop at the server's limit while typing or pasting, so what the student sees is what is saved. The limit is one shared value, still 120. It lives in an existing `config/` file or one exported constant, used by both the client and `app/api/conversations/[id]/route.ts`, with no second literal `120`. *Proof:* unit test that the server trims to the constant and that the constant is 120 (or a `renderToStaticMarkup` check of `maxLength` if the input is a component). Harness: paste 200 characters at both sizes, and the box holds 120.

### PLUGINS-8: "Always search first" when search isn't available

17. With "Always search first" on and search not run because of demo mode or a missing search key, the reply shows a short visible notice such as "Web search isn't set up, so this answer didn't search the web." It doesn't show when a search ran (with or without results), when the toggle is off, or in course-only chats (where `wantsWeb` is false). *Proof:* route test in `app/api/chat/route.test.ts` (demo mode, `web: true`: the `meta` or `done` event carries the new flag, absent when `web` is off or `courseOnly` is on). Harness: the notice renders at both sizes and is readable (text token, ≥ 4.5:1).
18. The route change is only an extra field on an existing event. No new search, model call, reservation or settle path, and the model note (`webNotes`) stays. *Proof:* `git diff main...HEAD -- app/api/chat/route.ts` reviewed line by line.

### Focus after the first message

19. After the first message in a blank chat (and after New chat), focus is still in the message box (`document.activeElement` is the textarea), at both sizes. *Proof:* harness `activeElement` check. If the session drops this item, it says so in an issue comment and the handoff.

### Cross-cutting

20. **Signed-out:** a 401 from rename, delete, move, model PATCH or chat still goes to the existing `handleAuth` / sign-in path, and never shows a raw code. *Proof:* harness with mocked 401s at one size, plus existing route tests.
21. **Another student's data:** no server ownership logic changes. Existing route tests for `PATCH`/`DELETE /api/conversations/[id]` and `/api/chat` with another user's id still give 404 or a refusal. If the updater touches `app/api/conversations/[id]/route.ts` (for item 16), a test shows that another student's chat id still gives 404. *Proof:* `npm test`, plus the reviewer reading the diff.
22. **Accessibility basics:** new messages use `role="alert"` or the existing `alertLine` region. The confirm and the menus can be used with the keyboard (Tab to "…", Enter opens, Escape closes). The rename box keeps `aria-label="Chat name"`. No new text below 16px, apart from the existing `text-xs` styles already on the same screens. Colours only from `app/globals.css` tokens. *Proof:* harness keyboard run at 1280×800, plus reading the diff.
23. **Phone and desktop:** every harness item above runs at 375×812 and 1280×800 with no sideways scroll (`scrollWidth ≤ innerWidth`). *Proof:* tester report.
24. **Checks:** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass with the env prefix below. Baseline at `d2607f7` (reviewer, round 0): `npm test` gave 172 files, 1718 passed, 5 expected fail, 0 failed. After this PR the expected-fail count drops by one (CHAT-3) unless the test is rewritten as a plain `it`. *Proof:* the reviewer reruns them.
25. **Scope:** `git diff --stat main...HEAD` lists only the change (expected: `app/chat/chat-app.tsx`, `components/sidebar-section.tsx` and/or `components/chat-row-menu.tsx`, `components/course-chat-tree.tsx`, `app/api/chat/route.ts`, `app/api/conversations/[id]/route.ts` if needed, one small helper in an existing `lib/` folder if needed, one existing `config/` file if needed), its `*.test.ts(x)`, `docs/STUDENT_FEATURE_AUDIT.md` (status lines only), the handoff, this review, the tester report and the PR description. No harness, screenshot, script, log, `.env*` or new dependency. `package.json` and the lockfile are unchanged.
26. **Handoff and PR:** the `docs/handoffs/2026-12-19-student-audit.md` PR 5b section lists each bug's status from the table above, the decisions made, and what is awaiting staging. The PR says `Part of #145`. It ends with auto-merge (safe) or `needs-human` if item 27 is triggered. Per AGENTS.md, opening the PR is not the end.

Awaiting staging (can't be proven here): a real offline/online cycle against the real server (whether a dropped request was saved), a real rename/delete/move against Supabase RLS, live "Always search first" with and without a search key, and real phones.

Env prefix for every command: `env -u XAI_API_KEY -u GEMINI_API_KEY -u OPENAI_API_KEY -u CLAUDE_API_KEY -u TAVILY_API_KEY -u SUPABASE_SECRET_KEY -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -u ORBIT_ADAPTIVE_ENABLED LIVE_MODELS=off`. No dev server, no database, no live calls.

## Safeguards that apply

- **Secrets server-side:** no keys, and no hint of which key is missing beyond "isn't set up", in client code or the PLUGINS-8 flag.
- **No student message content in logs:** the CHAT-2 helper and new error paths must not `console.log` the question or file names. Test data is synthetic.
- **Ownership and RLS:** the conversation routes keep `.eq("user_id", …)` and RLS. No route loses an ownership check.
- **Reserve → call → reconcile:** CHAT-2 resends only through `/api/chat`, one request per press. The `reserve`/`settle` lines and the retry branch in `route.ts` are not changed. PLUGINS-8 adds no paid call.
- **No silent model substitution:** CHAT-8 must send the model the picker shows, and label the reply with the model that answered. No fallback changes.
- **No dropped history, truthful states:** a retry never deletes a good answer for a question the student didn't retry. "Your chat is saved" only appears when it's true. Partial and failed replies are never shown as complete.
- **Truthful citations:** the PLUGINS-8 notice must not appear alongside web sources, and must not claim a search that didn't run.
- **Payments disabled:** untouched.
- **Config in `config/`:** the 120 title limit becomes one shared value, unchanged.
- **Design tokens:** only `app/globals.css` tokens and existing components. No new colours or dependencies.

## Human review needed

- **None expected.** No planned item touches `lib/auth`, `proxy.ts`, login/signup, `lib/billing`, `config/economics.ts`, `supabase/migrations` or live paid calls.
- **HUMAN REVIEW REQUIRED if** the diff edits the `reserve`/`settle` calls, the retry/edit branch or the budget error handling in `app/api/chat/route.ts`, adds a new provider or search call path, or touches any path listed above. In that case the PR is `needs-human` and also needs the second-model review AGENTS.md asks for on cost-accounting changes.

## Rounds

| Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|
| 2026-12-21 | `d2607f7` (round 0, base) | n/a (checklist written) | n/a | `npm test` with the env prefix: 172 files, 1718 passed, 5 expected fail, 0 failed |
| 2026-12-21 | `da18703` (round 1) | CHANGES_REQUESTED | 6 required (R1–R6), 2 suggestions; see "Round 1" below | lint 0, typecheck 0, `npm test` 174 files / 1738 passed / 4 expected fail / 0 failed, build 0 (`Google Sans` font warning only), all with the env prefix. `git merge-tree HEAD origin/main`: conflicts |
| 2026-12-21 | `cd0f7bd` (round 2; merge `980edb6` with `origin/main` `f34e9dc`) | PASS | none blocking; 1 suggestion | lint 0, typecheck 0, `npm test` 181 files / 1819 passed / 0 failed, build 0 (`Google Sans` font warning only), all with the env prefix |

### Round 1 (2026-12-21, `da18703`)

**Verdict: CHANGES_REQUESTED.**

**Checks (reviewer, env prefix, at `da18703`):**
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 174 files, 1738 passed, 4 expected fail, 0 failed. The CHAT-3 `it.fails` is now a passing `it`; its assertion is the same one that failed on `d2607f7`.
- `npm run build`: exit 0, with the `Google Sans` font warning only.

**Scope:** `git diff --stat d2607f7...HEAD` lists 16 files:
- the change: `app/chat/chat-app.tsx`, `components/chat-row-menu.tsx`, `components/sidebar-section.tsx`, `components/course-chat-tree.tsx`, `app/api/chat/route.ts`, `app/api/conversations/[id]/route.ts`, `config/context.ts`, `lib/chat/resend.ts`;
- tests: `lib/chat/resend.test.ts`, `components/chat-row-menu.test.ts`, the CHAT-3 audit test, the two route tests;
- docs: the audit doc, the handoff and this review.

There is no harness, screenshot, script, log, `.env*` or dependency, and `package.json` and the lockfile are unchanged. The tester report (`-tester.md`) is untracked and must be committed. Scope is accepted.

**Safeguards:**
- **Reserve → call → reconcile: met.** The `app/api/chat/route.ts` diff is three lines: a `webSkipped` flag, set where the existing demo or missing-key notes are added, and one field on `meta`. Nothing changed in `reserve`, `settle`, the retry/edit branch or budget handling. The route test checks that no `web-search` reservation is made and no search fetch happens. Every resend goes through `/api/chat`. The tester saw one POST per double-click (1a, 1b, 1c).
- **No silent model substitution: met.** CHAT-8 blocks send and the menu while the model save is pending (`savingModelRef`), and a failed save keeps the old model. Tester item 7 passed.
- **Ownership: met.** The PATCH 404 test for another student's chat was added. Every query keeps `user_id`.
- **Secrets and logs: met.** No new logging, and the notice doesn't say which key is missing.
- **Truthful states: not met.** See R2 and R3.
- **Payments: untouched.**
- **Config: met.** `CHAT_TITLE_MAX_CHARS = 120` in `config/context.ts`, used by both rename boxes and the server. No `120` literal remains in the route.

**Checklist status:**

| # | Status | Evidence |
|---|---|---|
| 1 | Not met (partly) | Resend logic is right (tester 1a, 1b). The wording fails for a code-less non-OK response before `meta` (tester bug 2, R2). |
| 2 | Met | Tester 1c; `retryPlan` tests |
| 3 | Met | Tester 1d; `retryPlan` "regenerate" |
| 4 | Not met (partly) | One POST per press (tester). The "unknown" path sends students to a list that doesn't show the chat, which invites a second copy (tester bug 3, R3). |
| 5 | Met | `route.test.ts:231,241` pass |
| 6 | Met | Tester 2 at both sizes (1, 2, 8, 20 chats, course tree, sub-list, `elementFromPoint`) |
| 7 | Met | Tester 2 (collapse animation); `SidebarSection` clips only while closed or opening |
| 8 | Met | `components/sidebar-section.chat-audit.test.tsx` is a plain `it` with the assertion that failed on `d2607f7`, plus `components/chat-row-menu.test.ts` |
| 9 | Met | Tester 11; `orbit-chat-screen.test.ts` |
| 10 | Met | Tester 3 (Cancel sends 0 DELETEs, OK deletes, in both lists) |
| 11 | Met | Tester 3 (offline, 500, 404) |
| 12 | Met | Tester 4 |
| 13 | Met | Tester 5. No "migration" text and no unhandled rejection |
| 14 | Met | Tester 7 (slow save then Enter, failed save) |
| 15 | **Not met** | Tester bug 1: in a new chat, "More models" opens to top −182px at 375 and off screen at 1280, so models can't be picked (R1) |
| 16 | Met | `app/api/conversations/[id]/route.test.ts`; tester 4 (a 200-character paste holds 120) |
| 17 | Met | Route test (flag set and not set); tester 9 (contrast 6.26–10.9, 16px, both themes) |
| 18 | Met | Diff read line by line (see Safeguards) |
| 19 | Not met (partly) | Enter keeps focus; clicking or tapping Send doesn't (tester bug 4, R4) |
| 20 | Met | Tester 6 (401 on delete, rename, move and chat goes to sign-in); `handleAuth` added on the new paths |
| 21 | Met | New PATCH 404 test; route tests pass |
| 22 | Met | Tester 2 keyboard run; `alertLine`; tokens only |
| 23 | Met | Tester: no sideways scroll at either size |
| 24 | Met at `da18703`, needs re-running after R5 | Checks above |
| 25 | Met | Scope above |
| 26 | Not yet | Handoff section exists; PR not opened (comes after PASS) |

**Required changes (most serious first):**

- **R1.** `components/model-menu.tsx:86-87,113,116` — the panel and the "More models" flyout always open upward (`bottom-full`, `bottom-0`) with `max-h-[50vh]`/`max-h-[70vh]`. When the composer sits mid-screen (a new chat's greeting), the list starts above the viewport (−182px at 375×812; off screen at 1280×800 for ChatGPT), so some models can't be picked. This is checklist item 15, a student-blocking P1 on a screen students use today. Done looks like this:
  - In a new chat and in a chat with messages, in all four apps at 375×812 and 1280×800, the main panel and "More models" (phone sub-list and desktop flyout) are fully inside the viewport, or scroll inside a box that is.
  - Every model can be picked.
  - Suggested fix: measure the room above and below the button and set the open direction and `max-height` from it, as `ChatRowMenu`'s `opensUp` does. Add a pure-helper unit test, plus the tester's `t-more.mjs` at both sizes.
- **R2.** `app/chat/chat-app.tsx:951-957` — a non-OK `/api/chat` response before `meta` with no error code (an HTML 500, a proxy error) shows `errorText("unknown")`, "…Your chat is saved; try again shortly." That is not known to be true, so it breaks checklist item 1 and the "truthful states" safeguard. Done looks like this:
  - When `!accepted` and the response had no `error` code, the text makes no "saved" claim. For example, reuse `lostConnectionText`, or add a small exported helper in `lib/chat/resend.ts` (such as "Something went wrong before Orbit got your message…" or similar), with a unit test.
  - Coded errors (`budget`, `paused`, …) keep their current text.
- **R3.** `lib/chat/resend.ts:43-45` with `app/chat/chat-app.tsx` (the `unknown` plan) — "Open your chats to check before sending it again" points to a Chats list that still says "No chats yet." until a page reload. A student who follows it sends again, and the server gets a second copy (and a second charge on live models). This breaks checklist item 4. Done looks like this: on the `unknown` plan the app reloads this app's chat list (the existing `setConvs(prev => ({ ...prev, [provider]: null }))` reload, as `onImported` does), so the chat appears if it was saved, and the text says what the student will actually see. Prove it with tester case E2 at both sizes.
- **R4.** `app/chat/chat-app.tsx:876` (`refocusComposer`) — focus is restored only when the textarea had focus, so clicking or tapping Send on the first message leaves focus on `BODY`. This is checklist item 19. Done looks like this: refocus when the send came from the composer, Enter or the Send button. For example, check `document.activeElement` is inside the composer `form`, or set the flag in the form's `onSubmit`. Prove it with the tester's `t-focus.mjs` at both sizes.
- **R5.** Branch vs `origin/main` — `origin/main` is now `f34e9dc` (#158 PR 4, #160 #146 PR 4b, #161 PR 5c). `git merge-tree` reports conflicts in `app/chat/chat-app.tsx`, `app/api/conversations/[id]/route.test.ts` and `docs/handoffs/2026-12-19-student-audit.md`. Done looks like this:
  - Merge `origin/main` and keep both sides: 5c's `errorText` and error-box changes and this PR's `failedPlan`/`tryAgain`/`retryPlan`. Keep both sets of conversation route tests.
  - Rerun lint, typecheck, test and build with the env prefix, and paste the results.
  - The tester reruns the CHAT-2 cases (1a–1g), item 3 (delete) and item 7 (model) on the merged commit, because 5c changed the same error paths.
- **R6.** `docs/reviews/feature-145-student-audit-5b-tester.md` — untracked. Done looks like: committed with the fixes (it is an allowed file).

**Suggestions (not blocking):**
- `lib/chat/resend.ts:733-741` (`savedQuestionPlan`): when the reloaded chat ends with the *same* question and a complete answer, the helper returns `resend` (the case where a student deliberately asks the same thing twice). If the server had in fact finished that turn without the client seeing `meta`, this resends it and charges again. That needs a complete answer saved without `meta` arriving, which is very unlikely because `meta` is sent before any text. A stronger check: compare the number of saved user messages with the number the client had before the failed send. If the server has one more, it was saved, so show it instead of resending.
- Tester's pre-existing notes (Escape in a row menu leaves focus on `BODY`; New chat doesn't focus the box) are on `main` already and can go in the handoff's "left for later".

**Human review:** not triggered. Nothing under `lib/auth`, `proxy.ts`, login or signup, `lib/billing`, `config/economics.ts` or `supabase/migrations` changed. The `app/api/chat/route.ts` change adds no call and leaves reserve, settle, retry and budget code unchanged (checked line by line). Re-check after the R5 merge.

### Round 2 (2026-12-21, `cd0f7bd`)

**Verdict: PASS.**

**Checks (reviewer, env prefix, at `cd0f7bd`):**
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 181 files, 1819 passed, 0 failed.
- `npm run build`: exit 0, with the `Google Sans` font warning only. It built in this worktree as is.

**Scope:** `git diff --stat origin/main...HEAD` lists 19 files:
- the round-1 set;
- `components/model-menu.tsx` and `components/model-menu.test.ts`;
- the committed tester report.

There is no harness, script, screenshot, log, `.env*` or dependency. The merge `980edb6` brings only `origin/main` (#158, #160, #161). Against `origin/main`, `app/api/chat/route.ts` is still the same 3-line `webSkipped` change, with no edit to reserve, settle, retry or budget code.

**Round-1 required changes:**

| | Status | Evidence |
|---|---|---|
| R1 | Met | `menuPlacement` opens the menu up or down, whichever has more room, and caps its height to that room. The list scrolls inside the panel, and the desktop flyout uses the same height. Tests: `components/model-menu.test.ts`. Tester round 2: new and open chats in all four apps at both sizes, every option reachable and clickable, including the ones unreachable in round 1. |
| R2 | Met | `refusalText` (`lib/chat/resend.ts`): a refusal with no code before `meta` says "may have been saved" and is treated as uncertain (plan `check` or `unknown`). Coded refusals keep their text. Unit tests, plus tester R2 at both sizes. |
| R3 | Met | `reloadChatList` fetches `/api/conversations?provider=…`. If that fails it keeps the shown list and says "Couldn't reload your chats…", and a 401 goes to sign-in. The updater's reason for not using `setConvs(null)` (it empties the list offline and auto-opens `list[0]`, replacing the error) is sound and is in the handoff. Tester R3 at both sizes. |
| R4 | Met | `fromComposer` on the form's submit, plus a check that focus is inside the composer form. Tester R4: click and tap at both sizes. |
| R5 | Met | Merged. 5c's `imageError`/`errorText` changes and 5b's `failedPlan`/`tryAgain` both kept, and both sets of conversation route tests are there. Checks above pass, and the tester re-ran CHAT-2 1a–1g, delete and model save on the merged commit with no regressions. |
| R6 | Met for round 1 | The tester report is committed. Its round-2 section is uncommitted and must be committed with the handoff before the PR opens (it is an allowed file). |

**Checklist:** items 1–25 are met. The evidence is the round-1 table plus the R1–R5 rows above: 1, 4, 15 and 19 are now met, and 24 was re-run here. Item 26 (handoff, PR description, `Part of #145`, auto-merge) is the updater's next step.

**Safeguards:** all met.
- Reserve → call → reconcile is unchanged, and one press makes one `/api/chat` call.
- No model substitution: tester model save, slow and failed.
- Ownership: PATCH 404 test.
- No new logging and no key details.
- No "saved" claim unless the question was saved.
- Payments untouched.
- The title limit is in `config/context.ts`.

**Suggestion (not blocking):** `app/chat/chat-app.tsx:1024` calls `failedPlan()` inside the `patchReply` updater. In the one case it would return `unknown` (an `error` event before `meta` in a new chat), it starts `reloadChatList` from inside a state updater, which React may run twice. The server sends `meta` before any `error` event, so this shouldn't happen. Computing the plan before `patchReply`, as the other two call sites do, would be tidier. The question-count suggestion from round 1 was declined with a reason in the handoff, and I accept that.

**Human review:** not required. No change under `lib/auth`, `proxy.ts`, login or signup, `lib/billing`, `config/economics.ts` or `supabase/migrations`, and no new or changed paid call path. This is a safe change: auto-merge after the PR opens, per AGENTS.md step 7.

**Awaiting staging (not provable here):**
- a real offline/online cycle against the server;
- RLS with two real accounts;
- live "Always search first" with and without a search key;
- real iOS/Android focus and keyboard behaviour.

