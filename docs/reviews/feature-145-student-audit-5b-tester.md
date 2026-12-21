# Student-tester report: feature/145-student-audit-5b (#145 PR 5b)

4 bugs found (none blocker, 1 major, 3 minor). Two of them were already there before this PR. No regressions found in what PR 5b changed.

Tested at commit `da18703` in `/home/user/orbit-145-5b`. Live models off, no dev server, no database. Every command ran with the env prefix from the checklist.

How: the real `ChatApp` (and the Orbit screen inside it) mounted in a Vite build with real Tailwind and `app/globals.css`, mocked `/api/*` with synthetic data (`student1@example.test`), headed Chrome under `xvfb-run`, at 375×812 and 1280×800. The harness is a copy of the updater's, extended. It is outside the repo at `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5b/` (scripts `t-chat2.mjs`, `t-chat2b.mjs`, `t-menus.mjs`, `t-collapse.mjs`, `t-crud.mjs`, `t-404.mjs`, `t-model.mjs`, `t-more.mjs`, `t-notice.mjs`, `t-focus.mjs`, `t-switch.mjs`, mock `mock6.mjs`, screenshots in `shots/`). "Offline" means a Playwright `route.abort("internetdisconnected")`, and the stream drops come from an in-page `fetch` wrapper, so this is not a real network cycle.

## Results by item

| # | Item | 375×812 | 1280×800 |
|---|---|---|---|
| 1a | Existing chat: Q2 with a file sent offline, reconnect, double-click Try again | PASS | PASS |
| 1b | Server saved Q2, stream broke before `meta`: check, then regenerate | PASS | PASS |
| 1c | New chat offline: Try again creates it | PASS | PASS |
| 1d | Drop after `meta`: `retry: true` | PASS | PASS |
| 1e | New chat, stream drops before its id arrives: no Try again | PASS (but see bug 3) | PASS (but see bug 3) |
| 1f | The check fails while still offline: a message | PASS | PASS |
| 1g | No "Your chat is saved" before the server accepted the turn | **FAIL** (bug 2) | **FAIL** (bug 2) |
| 2 | Row menus with 1, 2, 8 (and 20) chats and in the course tree, Move to folder, Escape, outside click, keyboard, collapse animation | PASS | PASS |
| 3 | Delete: Cancel, OK, offline, 500 (and 404) | PASS | PASS |
| 4 | Rename: offline, refused, success, paste of 200 characters | PASS | PASS |
| 5 | Move: offline, 400, 404, success | PASS | PASS |
| 6 | A 401 on delete, rename and move | PASS | PASS |
| 7 | Model: slow save then Enter at once, and a failed save | PASS | PASS |
| 8 | "More models" in the model menu | **FAIL** in a new chat (bug 1) | **FAIL** in a new chat, ChatGPT (bug 1) |
| 9 | Search notice: contrast in light and dark, shown only when it should be | PASS | PASS |
| 10 | Focus after the first message, and after New chat plus a first message | PASS with Enter, **FAIL** when Send is clicked or tapped (bug 4) | same |
| 11 | CHAT-6: one Orbit send offline | PASS | PASS |
| 12 | `npx vitest run lib/chat components/chat-row-menu components/sidebar-section app/api/chat app/api/conversations` | 17 files, 228 tests passed | |

### Evidence

**1a.** The error reads "You’re offline or the connection dropped. Your message wasn’t sent." It never says "Failed to fetch" or "Your chat is saved". A double-click on Try again made exactly one more `POST /api/chat`: `{content: "Synthetic Q2 café 🚀", retry: false, attachmentIds: 1, conversationId: <existing>}`. The mocked server holds Q2 once. The thread shows Q1, A1, Q2 with `synthetic.pdf`, and the new answer. The emoji and accents arrived intact.

**1b.** The error reads "…Your message may have been saved. Try again: it checks first, so it won’t be sent twice." A double-click gave exactly `GET /api/conversations/<id>`, then one `POST /api/chat` with `retry: true` and an empty `content`. Q2 is on the server once, and there's no duplicate in the thread.

**1b (not saved).** The same failure, but the server never saved Q2. After the check, Try again sent Q2 once as a new turn (`retry: false`), and the server holds it once.

**1c.** A double-click on Try again sent one `POST` with no `conversationId` and no `retry`. The chat was created and shows in the sidebar.

**1d.** In an existing chat, the error reads "Partial · The connection dropped before the answer finished. Your question is saved, so Try again gets a new answer." A double-click sent one `POST` with `retry: true` and the chat's id, and Q2 got its answer. In a new chat, the retry carried the id it adopted from `meta`.

**1e.** No Try again button. The error reads "…Your message may have been saved. Open your chats to check before sending it again."

**1f.** With `GET /api/conversations/<id>` failing, Try again shows "Couldn't check whether your message was saved. Check your connection and try again." and makes 0 `POST`s. Once the connection is back, Try again works.

**Extra check for 1.** I switched to another chat while the check was still loading (1.5 s delay). That sent 0 `POST`s, and the other chat's thread was untouched.

**A 401 from `/api/chat`** goes to the sign-in route (`router.replace("/")`).

**2.** In every case below, each menu item's box is inside the viewport, and `elementFromPoint` at its centre returns the item itself. Cases: the last chat of 1, 2, 8 and 20 chats; the "Move to folder" sub-list (2 folders); and the last chat of a course group, with its sub-list and "Remove from folder". Clicking a folder sent the PATCH. Escape and an outside click close the menu. Keyboard: Tab reaches "Options for …", and it is visible (opacity 1) when reached by Tab. Enter opens the menu, Tab goes to Rename, Enter opens the rename box. No sideways scroll.

Collapsing and expanding the Chats section still animates. The rows go 124px → 22px → 1px → 0px with opacity fading on the way down, and the reverse on the way up. The wrapper is `overflow: hidden` during the animation and `visible` once it's open.

One small edge case, not counted as a bug: a menu opened during the 250 ms of opening is clipped until the timer ends, then it's fine.

**3.** The confirm text is "Delete “Chat 1”? Its messages are deleted too. This can’t be undone.", and it is the same in the course tree. Cancel makes 0 `DELETE` requests in the Chats list and in the course tree. Offline gives "Couldn't delete the chat. Check your connection and try again." A 500 or a 404 gives "Couldn't delete the chat. Try again." The chat stays in the list. OK deletes it in both lists.

**4.**
- Offline gives "Couldn't rename the chat. Check your connection and try again.", and the old name comes back.
- A 400 gives "Couldn't rename the chat. Try again.", and the old name comes back.
- A 403 or 401 goes to sign-in. The new name stays on screen until the redirect, which is acceptable.
- On success, the server has the new name.
- Pasting "Ünïcødé 🚀 " plus 200 characters leaves 120 UTF-16 units in the box, and exactly that string is sent, so what is saved matches what is shown.
- A blank name sends no PATCH and keeps the old name.

**5.**
- Offline gives "Couldn't move the chat. Check your connection and try again."
- A 400 or 404 gives "Couldn't move the chat. Try again."
- On success, the server's `projectId` is the folder.
- No unhandled rejections. The word "migration" never appears.

**6.** A 401 on delete, rename or move each goes to sign-in, with no raw code shown.

**7.**
- **Slow save (1.5 s):** while it saves, Enter sends nothing, the model menu is disabled and the typed text stays in the box. After the save, Enter sends `modelId: "openai-astra"`, which is the model picked. The reply is labelled "Switched to GPT-6 Astra · it has the chat so far".
- **Failed save (500):** shows "Couldn't save the model change. Try again.", the picker stays on Sol, and the next message goes to `openai-default`, with no "Switched" label.

**8.** The main menu fits at 375 (left 38, right 358) in all four apps, and right/left fit at 1280. In a chat that already has messages, every "More models" option can be reached. In a **new** chat it fails: see bug 1.

**9.** The notice "Web search isn't set up, so this answer didn't search the web." shows when `meta.webSkipped` is set. Contrast in each app's theme, from the computed text colour against the nearest opaque background:

| App | Light | Dark |
|---|---|---|
| ChatGPT | 6.58 | 7.77 |
| Claude | 6.26 | 8.31 |
| Gemini | 8.94 | 10.9 |
| Grok | 6.52 | 7.24 |

All are at least 4.5:1, and the text renders at 16px. The notice is absent on the next reply without the flag. "Absent with the toggle off, in course-only chats and when a search ran" is proven by the route test `app/api/chat/route.test.ts` ("has no flag when the toggle is off, in course-only chats, or when a search ran"), which passes. In the harness, the server is mocked, so I checked only that the UI shows the notice exactly when the flag is set.

**10.** After pressing Enter for the first message, in a blank chat and after New chat, `document.activeElement` is the message box, and typing straight away lands in it. Clicking or tapping Send loses focus: see bug 4.

**11.** Orbit offline shows "You’re offline or the connection dropped. Your message wasn’t sent. Try again." There's no "Failed to fetch". The text is put back in the box, and Enter after reconnecting sends it once and gets the reply. Two `POST /api/orbit` in total: the failed one and the resend.

## Bugs

### 1. "More models" opens off the top of the screen in a new chat (major, already on `main`, CHAT-10)

**Where:** the four chats' model menu in an empty chat (greeting screen), at 375×812 for ChatGPT and Claude, and at 1280×800 for ChatGPT. Code: `components/model-menu.tsx:86-87` (the panel and flyout always open upward, `bottom-full` and `bottom-0`) with `max-h-[50vh]` / `max-h-[70vh]` at `:113` and `:116`. This PR doesn't change it.

**Steps:**
1. Open ChatGPT with no chat selected (or press New chat).
2. Tap the model button ("Sol") in the composer.
3. Tap "More models".

**Expected:** the whole list is on screen and every model can be picked.

**Actual:** the panel's top is at −182px at 375 (−189 for its box). The "‹ More models" back row and these options can't be reached even after scrolling the list to the top:
- ChatGPT at 375: GPT-6 Sol, GPT-5.6 Sol, GPT-5.6 Terra and GPT-5.6 Luna.
- Claude at 375: Haiku 4.5.
- ChatGPT at 1280 (desktop flyout): GPT-6 Sol, GPT-5.6 Sol, GPT-5.6 Terra, GPT-5.6 Luna and GPT-5.5.

The page itself doesn't scroll (`scrollTop` 0). In a chat with messages, where the composer is at the bottom, everything can be reached. Screenshots: `shots/more-openai-375.png` and `shots/more-openai-1280.png`.

**Test:** harness only (`t-more.mjs`). This is layout, so a node unit test can't show it.

### 2. "Your chat is saved" shows when the server sent back an error with no code (minor, wording already on `main`)

**Where:** `app/chat/chat-app.tsx:951-957`. A non-OK `/api/chat` response whose body isn't JSON (or has no `error`) maps to `errorText("unknown")` at `:117`, which says "…returned an unexpected error. Your chat is saved; try again shortly." Both sizes.

**Steps:**
1. New chat. Send "Synthetic new 500" while `/api/chat` answers with an HTML 500 page (for example a crashed function or a proxy error).
2. Read the error under the reply.

**Expected:** no claim that the chat is saved, because the server never accepted the turn (no `meta`, no chat id). The checklist says "'Your chat is saved' only appears when it's true".

**Actual:** "ChatGPT returned an unexpected error. Your chat is saved; try again shortly." It reads the same in an existing chat.

Try again does the right thing: it resends in a new chat, and in an existing chat it checks, then resends once with no duplicate. So only the sentence is wrong. The checklist puts other `errorText` strings out of scope, but this one is the CHAT-2 promise.

**Test:** harness only (`t-chat2.mjs`, case G). `errorText` isn't exported, so a test would need an app change.

### 3. "Open your chats to check" sends students to a list that doesn't show the chat (minor)

**Where:** `lib/chat/resend.ts:43-45` (the text) and the sidebar list in `app/chat/chat-app.tsx`. Both sizes.

**Steps:**
1. New chat. Send "Synthetic new nometa saved". The server saves the chat, then the stream breaks before its first event.
2. The error says "…Your message may have been saved. Open your chats to check before sending it again."
3. Open the sidebar.

**Expected:** the chat shows there, or the message says to refresh.

**Actual:** the Chats list still says "No chats yet." (`shots/E2-375.png`). It only shows after a page reload. A student who follows the advice sees nothing and sends again, so the server gets a second copy of the same chat (and a second charge on live models). The box is also empty: the question is only visible in the failed bubble.

**Test:** harness only (`t-chat2b.mjs`, case E2).

### 4. Focus still leaves the message box when the first message is sent by clicking or tapping Send (minor)

**Where:** `app/chat/chat-app.tsx:878`. `refocusComposer` is set only when the textarea is focused at the moment of sending, which is true for Enter but not for clicking Send. Both sizes.

**Steps:**
1. Open a blank chat. Type "Synthetic by tapping Send".
2. Click the Send button.
3. Start typing the next question.

**Expected:** the text goes into the message box, as it does after Enter.

**Actual:** `document.activeElement` is `BODY` (the Send button was remounted along with the composer), so the typing goes nowhere until the box is clicked again. On phones, keeping the keyboard closed after a tap may be what you want. On desktop, mouse users hit this every first message.

**Test:** harness only (`t-focus.mjs`).

### Smaller notes (not counted as bugs)

- Escape in a chat row's "…" menu, after Tabbing into it, leaves focus on `BODY` rather than back on the "…" button. This was already the case before.
- Rows in a collapsed sidebar section are still in the Tab order (opacity 0 and 0 height, but no `inert`). This was already the case before.
- New chat doesn't put focus in the message box. This was already the case before, and it isn't in this PR's scope.

## Not checked, and why

- **Awaiting staging:**
  - a real offline/online cycle against the real server, including whether a dropped request was saved before `meta`;
  - RLS for rename, delete and move against Supabase, with two real synthetic accounts (another student's chat id). Here only the existing route tests cover it, and they pass;
  - live "Always search first", with and without a search key;
  - real phones (iOS Safari and Android Chrome keyboards, safe areas).
- **Live models:** not allowed for this PR, so there were no live messages and no cost.
- **Signed-out page loads:** not checked through the real Next server, because there was no dev server. The 401 handling was checked in the harness, and the route tests cover the API.

## Test files added or changed

None. I added no `*.test.ts(x)`: all four bugs are layout or UI flow, or sit in a function that isn't exported. The harness evidence for each is listed above.

## Round 2: retest at cd0f7bd

**No bugs found.** All four round-1 bugs are fixed, and nothing regressed after the merge of origin/main f34e9dc (#158, #160, #161).

Same harness and rules as round 1, rebuilt against `cd0f7bd`. New scripts in `/tmp/claude-0/s/050387677479/scratchpad/tester-pr5b/`: `t-r2.mjs`, `t-r2b.mjs`, `t-model-save.mjs`, `t-tap.mjs` and `mock6touch.mjs`. `mock6.mjs` gained an offline chat-list reload, an HTML 500 after saving, and a coded `budget` refusal.

The vitest subset (`lib/chat components/chat-row-menu components/sidebar-section components/model-menu app/api/chat app/api/conversations`) gave 19 files, 246 tests passed.

| Item | 375×812 | 1280×800 |
|---|---|---|
| CHAT-2 1a–1g | PASS | PASS |
| Delete (item 3) | PASS | PASS |
| Model save (item 7) | PASS | PASS |
| R1 "More models" | PASS | PASS |
| R2 HTML 500 before `meta` | PASS | PASS |
| R3 chat list reload | PASS | PASS |
| R4 focus after clicking or tapping Send | PASS | PASS |

### CHAT-2 1a–1g on the merged commit

Every case behaves as in round 1:

- **Q2 and its file offline:** a double-click sends one resend (`retry: false`, 1 attachment), the server holds Q2 once, and A1 stays.
- **Saved before the drop:** one GET check, then one `retry: true`.
- **Not saved:** a check, then one resend.
- **The check fails offline:** "Couldn't check whether your message was saved…" and 0 POSTs.
- **New chat offline:** Try again creates the chat, and it shows in the sidebar.
- **Drop after `meta`:** `retry: true` with the chat id.
- **New chat, stream drops before its id:** no Try again button.
- **A 401 from `/api/chat`:** goes to sign-in.

The only wording change is in 1e. It now reads "…Your message may have been saved, so your Chats list is being reloaded. If the chat is there, open it instead of sending again."

### Delete (item 3)

- Cancel sends 0 DELETEs, in the Chats list and in the course tree.
- Offline and 500 show plain messages, and the chat stays in the list.
- OK deletes in both lists.
- A 401 goes to sign-in.
- No unhandled rejections and no sideways scroll.

### Model save (item 7)

- **Slow save:** nothing is sent while it saves, the menu is disabled and the text stays in the box. Then the message goes to `openai-astra`, labelled "Switched to GPT-6 Astra".
- **Failed save:** shows "Couldn't save the model change. Try again.", the picker stays on Sol, and the message goes to `openai-default`.

### R1: "More models"

Checked in a new chat and in an open chat, in all four apps. Every menu panel (including the desktop flyout) is inside the viewport. Every option is reachable after scrolling it into view in the list (none unreachable), and a real mouse click on the first option picks it.

- **New chat at 375:** the panel opens downward. ChatGPT's panel runs from 413 to 802 (viewport 812), and the list scrolls inside it.
- **Open chat:** the panel opens upward.

| Case | Option clicked |
|---|---|
| ChatGPT, new chat, 375 | GPT-6 Sol (unreachable in round 1) |
| Claude, new chat, 375 | Haiku 4.5 (unreachable in round 1) |
| Gemini | 3.8 Flash at 375 / 3.6 Flash at 1280 |
| Grok | Grok 4.5 at 375 / Grok 4.7 at 1280 |

The "‹ More models" back row on phone is now inside the scrolling list, so it scrolls away and back with the list.

### R2: HTML 500 before `meta`

**New chat:** reads "Something went wrong before the reply started. Your message may have been saved, so your Chats list is being reloaded. If the chat is there, open it instead of sending again."
- No "Your chat is saved".
- No Try again button.
- One reload of the chat list.
- One POST in total.

**Open chat:** reads "Something went wrong before the reply started. Your message may have been saved. Try again: it checks first, so it won’t be sent twice." A double-click on Try again gave one GET check, then one POST:
- server never saved Q2: a resend with `retry: false`, Q2 on the server once;
- server saved Q2 before failing: a regenerate with `retry: true`, Q2 once and once in the thread.

**Coded refusals** keep their own text:
- `budget`: "You don't have enough budget left for a GPT-6.1 Sol answer, so this reply was paused. Your chat is saved." with Switch to Luna and Try again.
- `message_too_long`: "That message is too long. Try splitting it up."

### R3: chat list reload (case E2)

**Server saved the new chat, then the stream broke before its id:**
- The list reloads exactly once.
- The sidebar then lists "Synthetic new nometa saved" above the older chat, so the text matches what the student sees.
- No Try again button and no error notice.

**Reload while offline:** the notice "Couldn't reload your chats. Check your connection, then reload the page." The list still shows the older chat, so it isn't wiped, and there are no unhandled errors.

### R4: focus after Send

With a mouse click on Send for the first message, `document.activeElement` is the message box (`TEXTAREA`, aria-label "Message") at both sizes. With a touch-emulated context at 375 (`hasTouch`, `isMobile`) and `tap()` on Send, it is also the message box. Enter still keeps the focus, after New chat too.

### Still open, and awaiting staging

The three small accessibility notes from round 1 were not re-checked and are unchanged: Escape focus in a row menu, collapsed rows still tabbable, and New chat focus. All predate this PR.

Awaiting staging, as in round 1:
- a real offline/online cycle against the real server;
- RLS for rename, delete and move with two synthetic accounts;
- live "Always search first", with and without a key;
- real phones. iOS Safari's handling of focus on a tapped button can't be emulated in Chrome.

No live calls, so no cost. No test files added in round 2.
