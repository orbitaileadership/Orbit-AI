# Student-tester report: feature/146-orbit-only-8c (#146 PR 8c), round 1

Part of #146. Tested December 22, 2026 at HEAD `71620cd`. Local dev server on port 3049 (`safe-env.sh`, `LIVE_MODELS` off, demo replies only, no paid calls). Local Supabase. Synthetic accounts `student8c1@example.test` and `student8c2@example.test`. Seeded chats use made-up content only.

Browser checks used headless Chrome driven by Playwright, at 375×812 and 1280×800, in light and dark. Scripts, seeds and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8c-r1/` (not committed). Screenshots are in `shots/` there.

**7 bugs found** (0 blocker, 1 major, 6 minor). Two are not new in 8c. They are marked.

## Bugs

### 1. The Edit box goes invisible if you click away while editing (major)
- **Where:** a chat at 1280×800 (any screen with hover). `components/orbit-chat.tsx:1594-1595`. `<EditQuestion>` is inside the Copy row, which is `opacity-0 … focus-within:opacity-100 group-hover:opacity-100` (`max-md:opacity-100` only below md).
- **Steps:**
  1. Send any question and wait for the reply.
  2. Press Edit under the question and type a few words.
  3. Click on the reply text, then move the mouse away from the question.
- **Expected:** the edit box, your words, Cancel and Save and send stay visible until you save or cancel.
- **Actual:** the whole edit box fades to opacity 0 (measured 0). It still takes up space, so there is a blank gap. Cancel and Save and send are invisible but still clickable and reachable with Tab.
- **Screenshot:** `shots/t13-edit-blur-1280.png`.
- **Test:** `components/orbit-study-tester.test.tsx`, "bug 1" (fails).

### 2. The reason Quiz me is unavailable is too faint, and keyboard users never reach it (minor)
- **Where:** Tools → Study mode in a file, folder or course-only chat, both sizes. `components/orbit-study-mode.tsx:63-71`. The reason sits inside the disabled button, so it takes `disabled:opacity-50`.
- **Steps:**
  1. Open a chat that has a file (or a folder, or Only my course material).
  2. Open Tools and scroll to Study mode.
- **Expected:** "Quiz me isn't available in chats with files, your folder or Only my course material." at 4.5:1 or better.
- **Actual:**
  - The reason measures 2.42:1 in light and 3.15:1 in dark. The "Quiz me" label measures 3.61:1 in light.
  - Arrow keys skip the disabled item (path: …Explain → Hints only), so a keyboard or screen-reader user never hears why Quiz me is missing.
- **Screenshots:** `shots/t7-folder-quiz-1280.png`, `shots/t5-filechat-quiz-1280.png`.
- **Test:** `components/orbit-study-tester.test.tsx`, "bug 2" (fails).

### 3. The quiz progress panel squeezes into a narrow column on a phone (minor)
- **Where:** a quiz chat at 375×812. `components/orbit-study-mode.tsx:84-95` (`flex-wrap` row; the "To review" span is `min-w-0 flex-1` with no basis, so it shrinks instead of wrapping below the score).
- **Steps:**
  1. Open a quiz chat whose saved progress has a few missed concepts. The seed was Osmosis ×2 and one long concept name.
  2. Look above the message box.
- **Expected:** the score, the "To review" list and the button wrap onto lines that fit the screen.
- **Actual:**
  - "To review" becomes a column about 70px wide, with one or two words per line.
  - The panel is about 400px tall, half the screen, and covers the chat.
  - The desktop layout is fine.
- **Screenshot:** `shots/t7-quizpanel-375-dark.png` (desktop: `shots/t7-quizpanel-1280.png`).

### 4. Regenerate removes the old reply from the screen at once, before the server replaces it (minor)
- **Where:** a plain (voting) chat at 1280×800. `components/orbit-chat.tsx:1118`. The retry swaps the old reply for the streaming placeholder at click time.
- **Steps:**
  1. Send a question and wait for the reply.
  2. Slow the network (I held the response 3s) and press Regenerate.
- **Expected (from the brief):** the old reply stays until the new one starts.
- **Actual:**
  - The old reply disappears at once, and the screen shows "Preparing this turn…" while the server is still voting.
  - It comes back only if the retry is refused or fails. That worked in every case I tried: offline, 401, 402, 409, 503, and a stream error before `replaced`.
  - Nothing is lost in the database. On a slow live vote, the student sees no answer for several seconds.
- **Screenshot:** `shots/t2-slow-mid-1280.png`.

### 5. Nothing outside the Tools menu shows which study mode is on (minor)
- **Where:** the composer, both sizes.
- **Steps:**
  1. Open Tools and choose Explain, Hints only or Quiz me.
  2. Close the menu.
- **Expected (item 34):** the mode "shows as on until changed". Search, Python and the folder each show a chip.
- **Actual:**
  - The composer and the Tools button look exactly as they do in Chat mode ("Tools").
  - Only the menu's checked item shows the mode. Choosing Quiz me also silently hides Regenerate and Edit until you send.
- **Screenshot:** `shots/t4-quiz-chosen-1280.png`.

### 6. A refused plain retry for allowance has no "Open Usage" link (minor; not new in 8c)
- **Where:** a plain chat, retry or edit, both sizes. `components/orbit-chat.tsx:1189` sets the Usage link only for `d.tool || voice`, and the stream-error branch at `:1172` never sets it.
- **Steps:**
  1. In a plain chat, press Regenerate (or Edit, then Save and send) while out of allowance.
  2. Demo mode can't run out of allowance, so I stubbed a 402 `{"error":"budget"}` response, and a stream that sends `error: budget` before `replaced`.
- **Expected (item 41):** the allowance text and the Usage link.
- **Actual:**
  - The text shows: "Your remaining allowance could not cover the next step…".
  - The old reply and question are restored exactly. The edited words don't stick.
  - There is no Open Usage button. Plain new sends behave the same on `main`.
- **Screenshot:** `shots/t9-http402-budget-regen-1280.png`.

### 7. In a quiz chat, Search the web can be turned on, its line names one AI, then it's silently dropped (minor; not new in 8c)
- **Where:** quiz chats, including the new ones Quiz me makes. `components/orbit-chat.tsx:1458` still offers Search in quiz chats. `:1139` sends `web` only when `!quizNow`.
- **Steps:**
  1. Open a quiz chat.
  2. Choose Tools → Search the web.
  3. Send a question.
- **Expected:** Search isn't offered in a quiz chat, or the send is refused with a reason.
- **Actual:**
  - The chip shows "Search the web", with the line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)."
  - The request body has no `web`, so the question goes to four-AI voting with no search and no message.
  - Choosing Quiz me does turn Search off, with a note, but you can turn it straight back on.

## Passed

### Study mode
- **Each mode saves on the chat.** Chat, Explain, Hints only and Quiz me each save per chat (`conversations.mode`) on the first send after choosing.
- **Reload and switching chats keep the mode.** The mode survives a reload and switching chats, and a new chat starts on Chat.
- **Leaving a quiz.** Switching a legacy quiz chat back to Chat works, and Regenerate and Edit come back.
- **Quiz me refused in private chats.** It is disabled in the menu, and the server refuses it (409 `orbit_quiz_private`) with nothing changed, in:
  - a file chat;
  - a folder-used chat (seeded `tools:["folder"]`);
  - a course-only chat.
- **A course quiz chat keeps its mode.** Study mode isn't offered there, and the API refuses explain, chat and hints with 409 `orbit_mode_locked`.
- **Quiz progress.** In a seeded quiz chat, `GET` returns `quizState` and the panel shows "Score 2/5 · To review: Osmosis (missed 2×), …". Practise sends "Quiz me again on what I missed: …" from the keyboard, and the button is 44px. A course quiz with no misses shows "Nothing to review yet — nice."
- **The menu.** Text is 16px, with contrast of 8.15:1 or better in both themes. Items are 44px or taller. The menu scrolls inside itself at 375px. Escape returns focus to Tools.

### Retry and edit
- **Placement.** Regenerate and Edit show only on the newest reply and question.
- **Exactly one reply after each retry.** Each retry or edit left one user and one assistant row with a new reply ID, on the plain path and on the tool path. On the tool path (search chat, file chat) the retry stayed on the same AI (`xai-default`).
- **Double-clicking Regenerate** still gave one reply.
- **The edit box.**
  - Cancel and Escape close it, and focus returns to the Edit button.
  - An empty edit shows "Type your question before saving."
  - A 15,001-character edit shows "That's too long … (about 15,000 characters)", and the box stays.
  - Emoji and accents save correctly.
- **The API.**
  - An empty edit returns 400, and a too-long edit returns 413.
  - A malformed `retry`, both IDs at once, `edit` without `retry`, `content` without `edit`, `mode` with `retry`, and a bad mode each return 400.

### Error cases
- **A stale tab.** Tab B sends, then tab A presses Regenerate or edits. Both get 409, with "This chat changed. Reload it to try again.", and nothing changes in the database.
- **Offline mid-retry.** A real offline context and an aborted request both show "You're offline … Your message wasn't sent. Try again." The old reply stays, and Regenerate works once back online.
- **A cut stream.**
  - A stream that breaks after `replaced` says to refresh, and the database holds one complete reply.
  - A reload mid-retry left one reply.
  - Switching chats mid-retry left one reply, and the controls came back.
- **Signed out.**
  - With cookies cleared, Regenerate and Edit show "Please sign in again." The old reply and question stay, and the edit isn't kept.
  - Without a session, the API returns 401 for POST with `retry`, `edit` or `mode`, and for `GET ?conversationId=`.
- **Another student.** Student 2 got 404 for each of these against student 1's chat, and student 1's rows and mode were byte-identical afterwards:
  - a `retry` by reply ID;
  - a `retry` by question ID;
  - an edit;
  - `mode: quiz`;
  - `mode: explain`;
  - `GET`.

### Long chats
- **Plain chat (2,202 rows).** Regenerate and Edit changed only the newest question and its reply. The row count stayed at 2,202, and the md5 of every row before the newest question was unchanged.
- **Tool chat (2,202 rows, newest reply a search tool reply).** The same, and the reply stayed on Grok.

### "Memory updated" (mocked `done` with `remembered`)
- The line shows the saved items, with emoji, at both sizes.
- Manage is 44px, opens Settings → Memory from the keyboard, and focus returns to Manage on Escape.

### Four-chat regression
- ChatGPT and Claude chats send and Regenerate as before: one reply each, with Edit message and Regenerate present.

### Whole screen
- No sideways scroll on any checked screen at 375 or 1280.

## Not checked, and why
- **Real "Memory updated" saves and the older-message lookup.** These need live models (and `SMART_MEMORY_ENABLED=on`). Demo saves no memories and runs no lookup. I checked "Memory updated" only through a mocked `done` event. The lookup's budget rules aren't verifiable in the browser, so I relied on the PR's route tests: 4 files, 67 tests, all passing here.
- **Real out-of-allowance and `orbit_turn_budget`.** Demo makes no reservation. I checked them only with stubbed 402 and stream errors.
- **A real folder retry.** The browser folder picker can't be driven headless, so I seeded the folder chat with a copied tool reply.
- **Continue on a cut-off plain reply and Stop during a live retry.** Demo replies never cut off.
- **Screen reader output** (I checked only labels and focus order).

## Test files added
- `components/orbit-study-tester.test.tsx`: two failing tests, for bugs 1 and 2. They are kept failing on purpose.

---

# Round 2

Tested December 22, 2026 at HEAD `91f0245` (fix round 1). Same setup as round 1: port 3049 through `safe-env.sh`, `LIVE_MODELS` off, demo replies only, no paid calls, local Supabase, `student8c1@example.test` and `student8c2@example.test`, round 1 seeds. Headless Chrome with Playwright at 375×812 and 1280×800, light and dark. Slow responses were held with an in-page `fetch` wrapper that re-streams the real `/api/orbit` reply line by line and pauses before chosen events (for example before `replaced`). Scripts and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8c-r2/` (not committed).

**3 bugs found** (0 blocker, 0 major, 3 minor). Two are new in fix round 1. One is the rest of round 1 bug 6, which fix round 1 didn't cover.

## Bugs

### R2-1. While an Edit waits for the server, the screen shows the old question (minor, new in fix round 1)
- **Where:** an Orbit chat, both sizes and themes. `components/orbit-chat.tsx:1127`. The pending branch marks the old reply `retryPending` but leaves the question as it was. Only `swap()` (on `replaced`) shows the new words.
- **Steps:**
  1. Send a question and wait for the reply.
  2. Slow the network. I held the response about 4.5s before `replaced`.
  3. Press Edit, type new words and press Save and send.
- **Expected:** the edited question shows (or the box stays) while the old reply is marked "Trying again…".
- **Actual:**
  - The box closes, and the old question comes back with the old reply under it, marked "Trying again…".
  - The new words appear nowhere until the server replaces the reply. It looks as if the edit was thrown away and the same question is being asked again.
  - On a live vote this lasts several seconds.
  - After `replaced`, the edited question appears and the database is right.
- **Screenshot:** `shots/a3-edit-pending-1280.png`.
- **Test:** `components/orbit-study-tester.test.tsx`, "bug R2-1" (fails).

### R2-2. "Trying again without Run Python or the folder…" stays after the retry has finished (minor, new in fix round 1)
- **Where:** an Orbit chat, both sizes. `components/orbit-chat.tsx:1153` sets the note, and nothing clears it when the send ends (the `finally` at `:1256`).
- **Steps:**
  1. Have a turn whose reply the server never named. I made one by hiding `reply`/`delta`/`done` and ending with `error: provider_error`, then deleted the reply row so the server would accept a question retry.
  2. Turn on Tools → Run Python.
  3. Press Try again.
- **Expected:** the note shows while the retry runs, then goes away (or reads in the past tense) once the new reply is in.
- **Actual:**
  - The note is right while the retry runs.
  - After the new reply finishes, "Trying again without Run Python or the folder. Turn them on in Tools and send again if you need them." stays above the message box, with the Run Python chip on, until the next send.
  - It also stays after a refused retry, under "This chat changed. Reload it to try again."
- **Screenshot:** `shots/a5-after-375-dark.png`.
- **Test:** `components/orbit-study-tester.test.tsx`, "bug R2-2" (fails).

### R2-3. A plain retry refused for allowance inside the stream still has no Open Usage (minor; the rest of round 1 bug 6, not new in 8c)
- **Where:** a plain chat, Regenerate or Edit, both sizes. `components/orbit-chat.tsx:1184`. The stream-error branch before `replaced` (`ev.t==="error"&&retrying&&!accepted`) shows the allowance text but never calls `setUsageLink`.
- **Steps:**
  1. In a plain chat, press Regenerate (or Edit, then Save and send).
  2. Have the stream send `meta`, `stage`, `decision`, `reply`, then `error: budget` (stubbed).
- **Expected:** the allowance text and Open Usage, the same as for an HTTP 402.
- **Actual:** "Your remaining allowance could not cover the next step. Earlier routing or specialist calls may already have used allowance." with no Open Usage. Everything else is restored exactly.
- **Screenshot:** `shots/a4-stream-error-before-replaced-regen-1280.png`.

## Round 1 fixes re-checked (all pass)
- **Edit box (bug 1).**
  - At 1280, light and dark: after clicking the reply and moving the mouse away, the edit box, Cancel and Save and send stay at opacity 1. The draft with emoji and accents ("Half-typed edit ✨ naïve") is kept.
  - The closed Edit button and Copy are still hover-only (opacity 0).
  - At 375 everything shows.
  - Cancel returns focus to Edit.
  - No sideways scroll.
  - Screenshot: `shots/a2-editblur-1280.png`.
- **Quiz me unavailable (bug 2).** Checked in the file, folder and course-only chats, at 375 and 1280, light and dark:
  - From Tools, the arrow keys reach Quiz me ("… Chat → Explain → Quiz me").
  - It is `aria-disabled="true"`, not `disabled`, and its `aria-describedby` reads "Quiz me isn't available in chats with files, your folder or Only my course material."
  - The label and reason measure 8.15:1 in light and 8.59:1 in dark, with no opacity dimming.
  - A forced click, Enter and Space change nothing: the checked item stays Explain, and `conversations.mode` is unchanged.
  - The item is 112px tall and on screen at 375.
- **Quiz panel at 375 (bug 3).**
  - The panel is 343×174: Score on its own line, then "To review" across the full width (309px, three lines), then Practise (44px).
  - No sideways scroll. Screenshot: `shots/a2-quizpanel-375-dark.png`.
  - On desktop, "To review" now wraps under the score (768×126), which reads fine.
- **Study mode chip (bug 5).**
  - The chip reads "Study mode: Hints only" or "Study mode: Quiz me".
  - Its × is 44×44 and labelled "Switch back to Chat mode". Enter on it switches to Chat, Tools shows Chat checked, and focus goes to the message box.
  - Choosing Quiz me says "Try again and Edit aren't available in quiz chats." and hides Regenerate and Edit. Switching back brings both back.
- **Slow Regenerate or Edit (bug 4).** Checked at 1280 light and dark and at 375 dark, on the plain path and the tool path (search chat):
  - The old reply stays, with "Trying again…" (shimmer text, the existing phase style), until `replaced` (plain) or `meta` (tool). Then the new reply streams in.
  - There is never a second answer on screen. Each retry left one question and one reply with a new ID, and the tool retry stayed on Grok.
- **Refusals restore exactly.** With the response held about 2.5s, I compared the chat's text before and after:
  - Cases: HTTP 402, 409 stale, 401, 503, a stream `error` before `replaced`, offline, and Stop while pending.
  - Each one put the screen back exactly, the edited words did not stick, and the database was byte-identical.
  - Each showed its message ("This chat changed. Reload it to try again.", "Please sign in again.", "Stopped locally…", the offline text).
  - A stream cut just before `replaced` (the server had already replaced) restores the old reply and says "The connection dropped… Reopen your chats to check". After reopening, the saved reply shows.
- **Search in quiz chats (bug 7).**
  - Search the web isn't in Tools in a quiz chat, a course quiz, or after choosing Quiz me.
  - A standing Search chip is removed when Quiz me is chosen, and no search suggestion shows for a news-like question.
- **Open Usage on a stubbed 402 (bug 6, 402 part).** Shows for Regenerate and Edit at both sizes.
- **Try again with no saved reply.**
  - With Run Python on, the note "Trying again without Run Python or the folder…" shows during the retry.
  - The request names the question (`retry.questionId`) and sends no Python. See R2-2 for the note staying afterwards.
  - The folder variant was not driven: the folder picker can't be used headless.
- **Long chats (2,202 rows).**
  - Regenerate and Edit changed only the newest question and reply: the row count stayed 2,202, and the md5 of every earlier row was unchanged, in the plain and tool chats.
  - In the tool chat, with no summary and with a summary far behind (`summary_upto` at the 10th row), the reply shows "Older messages weren't summarized for this answer, so it may not remember them." The reply's notices hold `summary_skipped`, and `summary_upto` did not move.
  - With the summary up to date (just before the 1,000 rows read), no such notice shows.
- **Switching chats while "Trying again…".** Opening the quiz chat or New chat mid-retry left the other screen untouched (no stray question). Coming back showed one finished reply with Regenerate and Edit.

## Round 1 passes re-checked
- **Stale tab.** 409 "This chat changed. Reload it to try again.", with no database change.
- **Another student.** Student 2 got 404 for retry by reply and by question ID, edit, `mode: quiz`, `mode: explain` and `GET` on student 1's chat. Student 1's rows were unchanged.
- **Signed out.**
  - The API returns 401 for retry, edit, mode and `GET`.
  - With cookies cleared, the screen shows "Please sign in again." and keeps the old reply.
- **Offline, reload and switching mid-retry.** Each left one reply.
- **Four-chat regenerate.** The ChatGPT and Claude chats each kept one reply per turn after Regenerate.
- **Route and unit tests.** `orbit-study-retry`, `retry-route`, `study-memory-route` and round 1's tester tests: 79 passing. Round 1's two tester tests now pass.

## Not checked, and why
- **Live voting latency, a real budget refusal, real "Memory updated" saves and the summary update.** These need live models. Everything here used demo replies and stubs.
- **The folder retry and the folder version of the no-saved-reply note.** The folder picker can't be driven headless.
- **Screen reader output.** I checked only roles, labels, `aria-describedby` and focus.

## Test files changed
- `components/orbit-study-tester.test.tsx`: added "tester round 2", with two failing tests for R2-1 and R2-2. They are kept failing on purpose. Round 1's two tests now pass.

# Round 3

Tested December 22, 2026 at HEAD `64967da` (fix round 2). Same setup as rounds 1 and 2: port 3049 through `safe-env.sh`, `LIVE_MODELS` off, demo replies only, no paid calls, local Supabase, `student8c1@example.test` and `student8c2@example.test`, round 1 seeds. Headless Chrome with Playwright at 375×812 and 1280×800, light and dark. Slow or failing responses used the round 2 in-page `fetch` hold and fake streams, plus Playwright route stubs for HTTP refusals. Scripts and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8c-r3/` (not committed).

**1 bug found** (0 blocker, 0 major, 1 minor). It is not new in 8c: plain sends behave the same way. All three round 2 bugs are fixed.

## Bugs

### R3-1. A refusal that arrives after you switch chats is never shown, so the edit disappears without a word (minor, pre-existing)
- **Where:** an Orbit chat, both sizes and themes. The same happens to a plain follow-up, so it is older than 8c. 8c's Edit makes it easier to hit because Edit waits for the server.
- **Steps:**
  1. Send a question and wait for the reply.
  2. Make the server slow to refuse. I stubbed a 409 after 3s, and separately a stream `meta` then `error: budget` after 3s.
  3. Press Edit, type new words and press Save and send.
  4. Within the 3 seconds, open another chat from the sidebar.
  5. Wait for the refusal, then go back to the first chat.
- **Expected:** a note somewhere, such as "Your edit wasn't sent" on returning, or the edit box reopened with the typed words, so the student knows to try again.
- **Actual:**
  - The other chat shows no alert, and correctly gets no stray question.
  - Back in the first chat, the original question and reply are shown with Regenerate and Edit, and there is no alert.
  - The typed edit is gone, and so is Open Usage for the budget case. The database is unchanged, which is correct.
  - A plain follow-up refused with 402 the same way also vanishes with no message, and the message box is empty.
- **Test:** none added. It needs a DOM test environment, which the repository's component tests don't use.

## Round 2 bugs re-checked (all fixed)
- **R2-1: the edit shows while it waits.** Checked at 1280 and 375, in light and dark.
  - While held, the edited words ("EDITED … ✨ é") show in place of the old question, which is no longer on screen. The old reply is marked "Trying again…".
  - Each refusal put the screen back exactly (chat text before and after compared) and left the messages byte-identical in the database:
    - 402, with its allowance text and Open Usage;
    - 409, "This chat changed. Reload it to try again.";
    - a stream error before `replaced`;
    - offline, "You're offline or the connection dropped…". This one is refused before the pending view is drawn;
    - Stop while pending, "Stopped locally…".
  - A successful held edit showed the new words for the whole wait and then saved one question and one reply.
  - Tool path (search chat on Grok), at 1280 light and 375 dark:
    - a held 402 shows the edit, then restores exactly with Open Usage;
    - a held success keeps the edit on screen and saves on Grok.
  - Switching chats during a held edit leaves no stray question on the other screen, and the first chat's rows are unchanged. See R3-1 for the missing message.
  - Screenshot: `shots/b1-pending-375-dark.png`.
- **R2-2: the no-tools note clears.** Checked at 1280 and 375, in light and dark.
  - Setup: a turn with no saved reply, then Run Python turned on.
  - "Trying again without Run Python or the folder…" shows during the retry and is gone afterwards in each case:
    - a successful retry;
    - a 409 refusal;
    - a stream `error: budget`, which also shows Open Usage;
    - offline.
  - The Run Python chip stays on, as the student chose.
- **R2-3: Open Usage on an in-stream budget error.** Checked at 1280 and 375, in light and dark. Open Usage (99×44) showed with the allowance text in each case:
  - Regenerate before `replaced` and after `replaced`;
  - Edit before `replaced` and after `replaced`;
  - a plain send mid-stream;
  - a tool send, and a tool Regenerate.
  - Clicking it opens "Usage & limits". No sideways scroll.

## Regression pass (all pass)
- **One reply per retry.**
  - A double-clicked Regenerate in an Orbit chat left one reply with a new ID.
  - Each held Edit left one question and one reply.
  - A double-clicked Regenerate in the ChatGPT, Claude, Gemini and Grok chats kept one reply per turn in each, with no alerts.
- **Long tool chat (2,202 rows), Regenerate.** The notice follows the summary position:

  | `summary_upto` | Notice? |
  |---|---|
  | no summary | yes |
  | far behind (10th row) | yes |
  | two rows before the oldest row read | yes |
  | one unread row before the oldest row read | yes |
  | the row just before the oldest row read (the new shortcut) | no |
  | up to date | no |

  - "Yes" means the reply showed "Older messages weren't summarized for this answer, so it may not remember them." and its notices held `summary_skipped`. "No" means no notice and `[]`.
  - The row count stayed 2,202, `summary_upto` never moved, and the AI stayed Grok.
  - Checked at 1280 light, and the far-behind and up-to-date cases at 375 dark (`shots/b4-far-375-dark.png`).
- **Another student.** Student 2 got 404 for each of these on student 1's chats, and student 1's rows, summary and mode were unchanged:
  - retry by reply ID and by question ID, edit, a follow-up and `mode: hints` on the long tool chat;
  - retry, edit and both modes on a plain chat, plus `GET`.
  - Opening student 1's chat ID in the address bar showed none of student 1's messages.
- **Signed out.** The API returned 401 for retry, edit, mode, a plain send and `GET`. `/orbit` redirects to `/login`, and no chat data shows on `/` or `/?c=<id>`.
- **Bad requests.** These returned 400 with no change: an empty retry, a bad ID, both IDs, an edit with no content or only spaces, a retry with content, a retry with a mode, and an unknown mode. A 15,001-character edit returned 413.
- **Stale tab.** Retry and Edit in a stale tab return 409 with no database change.
- **Route and unit tests.** `orbit-study-tester`, `orbit-study-retry` and `retry-route` all pass (61 tests), including round 2's two tester tests, which used to fail.

## Not checked, and why
- **Live models.** Live voting latency, a real budget refusal, real "Memory updated" saves and the summary update all need live models. Demo replies and stubs only.
- **The folder retry and the folder version of the no-tools note.** The folder picker can't be driven headless.
- **Screen reader output.** I checked only roles, labels and alerts.

## Test files changed
- `components/orbit-study-tester.test.tsx`: added "tester round 3", which checks that every in-stream error branch offers Open Usage for a budget error. It passes.

# Round 4

Branch `feature/146-orbit-only-8c` at 7a5e695. Dev server on port 3049 through safe-env (LIVE_MODELS off, demo replies, no paid calls). Synthetic accounts student8c1 and student8c2@example.test. Headless Chrome (Playwright) at 1280×800 and 375×812, light and dark. Scratch files, harnesses and screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr8c-r4/` (not committed).

**3 bugs found** (all minor). One correction to round 3 comes first.

## Correction to round 3 (R3-1)

R3-1 can't happen through the normal screen.
- While any request is pending, every chat row, New chat, Search chats, Archived chats and the course tree are disabled (`disabled={busy||loading}`, `components/orbit-chat.tsx` lines 1547-1577). Ctrl K does nothing either.
- In round 3 my harness clicked a disabled row. Playwright waited for the row to be enabled, so the click really landed *after* the refusal had already shown in the first chat. Opening the other chat then cleared that alert. The "missing message" came from my harness, not the app.
- Today, a slow refusal always shows in the chat it was sent from. For example, "This chat changed. Reload it to try again.", Open Usage for 402, and the database unchanged (checked at 1280 light and 375 dark).
- Switching to ChatGPT on the left rail and back to Orbit doesn't change the open Orbit chat. The refusal and Open Usage are there on return (1280 light, 375 dark).

The round 3 fix only runs if a chat switch happens while a request is pending. To test it anyway, I forced the switch by calling the disabled row's React `onClick` directly.

## R3-1 fix, re-checked with a forced switch

Checked at 1280 and 375, in light and dark (24 runs). Each case was held 3–4.5 s in a page fetch wrapper. The forced switch went to chat B, or to B and then C.

| Case | Other chat | Back in chat A | Second return |
|---|---|---|---|
| Edit, held 409 | nothing | "While you were in another chat, your last request here didn't go through. This chat changed. Reload it to try again."; the Edit box is open and focused with the typed words (emoji and accents kept) | no alert, box closed |
| Edit, held 402, B then C | nothing | the same prefix and the allowance text; Open Usage; the Edit box is open with the words | no alert |
| Plain follow-up, offline after 3 s | nothing | the prefix and "You're offline or the connection dropped…"; the words are back in the empty message box | no alert |
| Plain follow-up, held 402, B then C | nothing | the prefix, the allowance text, Open Usage; the words are back in the message box | no alert |
| Regenerate, offline after 4.5 s, B then C | nothing | the prefix and the offline text | no alert |
| **Regenerate, in-stream `meta` then `error: budget`** | **chat A's alert and Open Usage show on chat B, and A is marked current in the list** | nothing | nothing (see R4-1) |

In all runs the rows of A, B and C were byte-identical in the database, and there was no sideways scroll. Screenshots: `shots/a1-back-edit-402-B-then-C-375-dark.png`, `shots/a1-other-regen-budget-stream-1280.png`.

## Bugs

### R4-1: A stream `meta` that arrives after a chat switch takes over the open chat (minor: only reachable with a forced switch today)
- **Where:** `components/orbit-chat.tsx`, the `ev.t==="meta"` branches (about lines 1188–1193) call `setActive(ev.conversationId)` with no `away()` check. Seen at 1280 and 375, in light and dark.
- **Steps:**
  1. Open chat A, then press Regenerate. The stream is held 3 s, then sends `meta` for A and `error: budget`.
  2. While it is held, switch to chat B. This needs a forced switch, because the rows are disabled.
  3. Wait for the stream, then type "R4 follow-up typed on chat B screen 🧪" and send it.
- **Expected:** B stays B. The refusal is kept for A and shown only in A.
- **Actual:**
  - B's messages stay on screen, but A is marked current in the list.
  - A's alert, "While you were in another chat, your last request here didn't go through. Your remaining allowance could not cover the next step…", and Open Usage show on B.
  - The follow-up typed on B's screen was saved in **chat A** (A +2 rows, B +0), while the screen still showed B.
  - Returning to A shows no alert.
- **Why minor:** chat switching is disabled while a request is pending, so a student can't get here today. If rows are ever enabled during a request, this sends messages to the wrong chat. Then it is major.
- **Test:** none added. It needs a DOM test environment.

### R4-2: A refused Edit throws away the typed words when the student stayed in the chat (minor)
- **Where:** an Orbit chat, both sizes and themes. `components/orbit-chat.tsx`, `setMessages(before)` on a refused retry. `EditQuestion` closes on Save.
- **Steps:**
  1. Send a question and wait for the reply.
  2. Press Edit, type "R4 in-place edit words ✨", then press Save and send.
  3. The server refuses with one of:
     - 402 budget;
     - 409;
     - a stream error before `replaced`;
     - offline;
     - Stop;
     - the new 503 `history_unavailable` on a tool chat.
- **Expected:** like the away case, the Edit box reopens with the typed words, so "Try again shortly" means pressing Save again.
- **Actual:**
  - The old question and reply come back exactly (correct), with the right alert.
  - The edited words are nowhere on screen or in any text box, so the student has to type the edit again.
  - The away case reopens the box with the words, so the two paths behave differently.
- **Test:** none added. It needs a DOM test environment.

### R4-3: Disabled chat rows look enabled (minor, older than 8c)
- **Where:** the Orbit sidebar, most visible on the phone menu at 375 dark (`shots/a2-rows-disabled-375-dark.png`).
- **Steps:**
  1. Start any slow request.
  2. Open the menu and tap another chat.
- **Expected:** the rows look unavailable, or a short note says to wait or press Stop.
- **Actual:** the rows keep full contrast and nothing happens when tapped. New chat is dimmed, but the rows are not.

## History read failure (new 503), checked in the browser
- **How:** a temporary restrictive RLS policy on `messages`, scoped to one synthetic tool chat (the SEARCHCHAT chat on Grok). It raised an error only for the engine's history select: `attachment_ids` and `model_id`, without `image_path`. It was dropped straight after; 0 policies and 0 functions were left.
- **Regenerate and Edit:** the request returned 503. The alert read "Orbit couldn't read this chat's earlier messages, so no answer was started and nothing was charged. Try again shortly." The old question and reply stayed on screen, and the rows were byte-identical in the database.
  - Checked at 1280 light, 1280 dark and 375 dark. No sideways scroll.
  - There were no ledger rows, but this is a demo run, so "nothing charged" isn't really tested here.
  - Screenshot: `shots/a3-edit-375-dark.png`.
- **A plain follow-up in that chat** went to the voting path, not the tool turn. The guard didn't apply, and it was answered normally.
- **After restoring access:** Regenerate replaced the reply. There was one question and one reply, the old reply ID was gone, and the AI was still Grok.

## Quick regression (all pass)
- **Held Edit in one chat** (round 3 b1 script), at 1280 light and 375 dark.
  - 402, 409, a stream error, offline and Stop each restored the screen exactly, with the right alert. The database was unchanged.
  - A held success showed the edited words throughout and saved one question and one reply.
- **One reply per retry:** a double-clicked Regenerate (375 dark) left one question and one reply with a new ID, and no alert.
- **Another student:** student 2 got 404 on student 1's plain chat and tool chat for each of these, and both chats were unchanged:
  - retry by reply and by question;
  - edit (both shapes);
  - a follow-up;
  - `mode`;
  - `GET`.
  Opening `/?c=<id>` showed none of student 1's text.
- **Signed out:** POST retry, edit and send, and `GET`, returned 401. `/orbit` redirects to `/login`, and `/?c=<id>` shows the public landing page with no chat text.

## Not checked, and why
- **Live models.** A real budget refusal or history failure under live calls; LIVE_MODELS stayed off.
- **R3-1 through the normal screen.** It can't be reached, because rows are disabled while busy. Only the forced switch was tested.
- **The folder retry.** The folder picker can't be driven headless.
- **Screen reader output.**

## Test files changed
None this round. R4-1 and R4-2 need a DOM test environment, which the repository's component tests don't use.

# Round 5

Branch `feature/146-orbit-only-8c` at 55e3674 (checked out at 1124adb, which only adds the review file). Dev server on port 3049 through safe-env: LIVE_MODELS off, demo replies, no paid calls. Synthetic accounts student8c1 and student8c2@example.test. Headless Chrome (Playwright) at 1280×800 and 375×812, light and dark. Scratch files, harnesses and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8c-r5/` and are not committed. I didn't need the RLS guard this round; 0 guard policies are left. For the course tree, the synthetic course "BIO 1001 Synthetic" got `course_data = {"items":[]}`, plus one section ("R5 Section Lab") and two ChatGPT course chats.

**2 bugs found** (both minor). One note about the four chats follows them.

## R4-2 re-check: refused edits (fixed)

I tested Edit, then Save and send, in the open chat at 1280 light, 1280 dark, 375 light and 375 dark (24 runs). Each refusal was held for 1.5 s. Stop was pressed during a 20 s hold. The typed words were "R5WORDS <case> ✨ café 🌀"; the 402 case used about 300 characters.

| Refusal | Alert | Edit box | Old question and reply | Database |
|---|---|---|---|---|
| 402 | allowance text and Open Usage | reopened with the exact words, focused | byte-for-byte the same screen text | unchanged |
| 409 | "This chat changed. Reload it to try again." | same | same | unchanged |
| 503 `history_unavailable` | "…so no answer was started and nothing was charged. Try again shortly." | same | same | unchanged |
| Stream `meta` then `error` before `replaced` | "Orbit could not start this turn (provider)…" | same | same | unchanged |
| Offline (a stubbed fetch failure, and real browser offline at 1280 light and 375 dark) | "You're offline or the connection dropped…" | same | same | unchanged |
| Stop | "Stopped locally. A dispatched answer may still finish…" | same | same | unchanged |

- There was no sideways scroll in any run.
- Cancel closes the box and moves focus back to the Edit button.
- After real offline, pressing Save and send again from the reopened box saved the edited question ("R5 offline edit é 🌐") with one reply.

## The restore is used once (pass, all four sizes and themes)
- **Refused edit, Cancel, then Regenerate (success):** the box stays closed and the refused words appear nowhere.
- **Refused edit, Cancel, then Regenerate refused with 402:** the box stays closed. Only the allowance alert shows.
- **Refused edit with the box left open, then a new message:** the box closes and doesn't come back after the reply.
- **Refused edit, Cancel, then a later edit:** the box opens with the current question, not the refused words. The successful edit saved one question and one reply, and the old words appeared nowhere.

## Later-round history text (pass)
- **How:** I stubbed `/api/orbit` with Run Python on. The real first round was answered, then rewritten to a `tool_calls` event for `run_python`. The round-2 POST returned 503 `{"error":"history_unavailable"}`.
- **Result:** the alert read "Orbit couldn't read this chat's earlier messages for the next step. Your reply may be partly saved, and completed calls may use allowance. Reopen the chat before trying again." It did not say "nothing was charged".
- **Where:** 1280 light and dark, 375 light and dark, with no sideways scroll. Screenshot: `shots/b3-py-history-375-dark.png`.
- **Limitation:** the Pyodide sandbox couldn't load (cdn.jsdelivr.net is blocked here), so the Python card showed "Python run failed". Round 2 was still sent.

## Disabled rows (Orbit chat rows pass, see B5-2)
- **Orbit chats:** while a request is pending, every chat row is disabled and dimmed (opacity 0.5). The course tree's chat rows are dimmed too. Real taps on a chat row, a course chat, the course name and the section name changed nothing. Checked at 1280 light and 375 dark.
- **Course and section names:** these are disabled but not dimmed. See B5-2.
- **Four chats:** see the note below.

## Bugs

### B5-1: On a phone, the reopened Edit box after a refusal is partly hidden under the top bar (minor)
- **Where:** an Orbit chat at 375×812, light and dark. Desktop is fine: the box stays where it was. The cause is probably the scroll to the new alert or to the bottom after the refusal (`components/orbit-chat.tsx` around lines 872 and 906).
- **Steps:**
  1. On a phone, send a question and wait for the reply.
  2. Tap Edit, type a few words, then tap Save and send.
  3. The request is refused (for example 409 or 402).
- **Expected:** the reopened box and its words are fully visible, as they are after a fresh Edit tap. That box's top is at y=177, below the 64 px top bar.
- **Actual:**
  - The box is focused, but its top is at y=45, under the 64 px top bar. The first line of the words is cut off ("R5WORDS 409 ✨ café" is only half visible).
  - In the 402 case, the alert is taller (it adds Open Usage), so almost the whole text area is off screen. Only Cancel and Save and send show.
  - Screenshots: `shots/b1-409-375.png`, `shots/b1-402-375-dark.png`, `shots/b2-poslong-375.png`.
- **Test:** none added. It needs a browser layout, which the jsdom-free component tests can't measure.

### B5-2: Course and section names in the Orbit course tree don't look disabled while a request is pending (minor)
- **Where:** the Orbit sidebar course tree, at 1280 and 375 dark (`shots/b4-orbit-pending-375-dark.png`). `components/course-chat-tree.tsx` lines 42 and 50: the course and section buttons have `disabled` but no `disabled:opacity-50`.
- **Steps:**
  1. Have a course with a section and a chat in it.
  2. In Orbit, send a message that takes a while.
  3. Open the menu while it is pending.
- **Expected:** everything that can't be tapped looks dimmed, like the chat rows.
- **Actual:**
  - The chat rows under the course are dimmed (opacity 0.5).
  - "BIO 1001 Synthetic" and "R5 Section Lab" keep full contrast (opacity 1), and tapping them does nothing.
- **Test:** none added. It's a style check.

### Note: the four chats' course tree isn't disabled while a reply is pending
- **What happens:** in ChatGPT (1280 light and 375 dark), the course tree rows stay enabled while a send is pending. `app/chat/chat-app.tsx` line 1669 passes no `disabled`, as on main.
- **What I did:** tapping "R5 GPT course chat two" during a held 402 opened chat two.
- **Result:** going back to chat one showed the refusal ("You don't have enough budget left for a GPT-6.1 Sol answer…") and the typed message. Nothing was lost.
- **Why it isn't a bug:** the four chats keep a pending run per chat and allow switching by design, and their plain chat list isn't disabled either. So the check's expectation of "dimmed in the four chats" doesn't apply. I'm noting it in case the reviewer expected otherwise.

## Quick regression (all pass)
- **Held Regenerate:**
  - Success: "Trying again…" showed while held, then a new reply ID, with one question and one reply.
  - Refusal (stream `meta` then `error: budget`): the screen was restored exactly, the reply ID was unchanged, and Open Usage showed. No edit box opened.
  - Checked at 1280 light and 375 dark.
- **One reply per retry:** a double-clicked Regenerate left one question and one reply with a new ID. Checked at 1280 light and 375 dark, plus one more run at 375 dark.
- **Long tool chat summary notice (LONGTOOL seeded, 2202 rows):**
  - "Older messages weren't summarized" shows with `summary_upto` null and with A1001.
  - It doesn't show with A1000 (375 dark) or when the summary is up to date.
  - The row count was unchanged, and the AI stayed Grok.
- **Another student:** student 2 got 404 on student 1's plain chat and tool chat for retry by reply, retry by question, a follow-up, `mode` and `GET`, and 400 for the edit shape. Both chats were unchanged, and `/?c=<id>` showed none of student 1's text.
- **Signed out:** POST retry, edit and send, and `GET`, returned 401. `/orbit` redirects to `/login`, and `/?c=<id>` shows the public landing page with no chat text.
- **Four-chat regenerate:** a double-clicked Regenerate in ChatGPT, Claude, Gemini and Grok kept the row count unchanged (all complete) with no alert.

## Not checked, and why
- **Live models:** a real budget refusal or history failure under live calls. LIVE_MODELS stayed off.
- **A real Python round 2:** Pyodide is blocked by this sandbox's network, so the round-2 refusal was stubbed. The server side is covered by the run-round route test.
- **Stop after the server has dispatched the edit:** my Stop came before the request reached the server.
- **Screen reader output.**

## Test files changed
None this round. B5-1 needs real layout and B5-2 is a style check; neither fits the repository's unit tests.

# Round 6

Branch `feature/146-orbit-only-8c` at e086d24 (checked out at 1344151, which only adds the round 6 review file). Dev server on port 3049 through safe-env: LIVE_MODELS off, demo replies, no paid calls (0 ledger rows for student 1 during the round). Synthetic accounts student8c1 and student8c2@example.test. Headless Chrome (Playwright) at 1280×800 and 375×812, light and dark. Scratch files, harnesses, seeds and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr8c-r6/` and are not committed. Three synthetic search chats were seeded (`R6SEARCH-CONT`, `R6SEARCH-ORIG`, `R6SEARCH-COURSEONLY`), each question carrying a saved search with one result on `enzymes.example.test`.

**No bugs found.** B5-1 and B5-2 are fixed.

## B5-1 re-check: reopened Edit box after a refusal (fixed)
- **How:** Edit, type, Save and send, with the request held 1.2 s and then refused with 409 (`orbit_retry_stale`) or 402 (`budget`, about 300 characters of words). Three chats: a one-turn chat, a four-turn chat, and LONGPLAIN (2,202 rows). 1280 light, 1280 dark, 375 light and 375 dark: 48 runs.
- **Result in every run:**
  - The reopened box is fully on screen and nothing covers its top or bottom line. On a phone its top is at y=177 to 253, or y=73 when the taller 402 alert is shown in the four-turn chat. All are below the 64 px top bar.
  - Focus is in the box, and it holds the exact words.
  - The alert is fully visible. With 402, Open Usage is on screen too.
  - No sideways scroll.
- Screenshot: `shots/b1-long-402-375-dark.png`.

## B5-2 re-check: course tree while a request is pending (fixed)
- While a held send is pending, "BIO 1001 Synthetic" and "R5 Section Lab" are disabled and at opacity 0.5, like the course chats under them. When idle they are at opacity 1.
- Tapping them while pending changed nothing.
- Checked at 1280 light, 1280 dark, 375 light and 375 dark. Screenshot: `shots/b2-tree-pending-375-dark.png`.

## Search on retry (pass)
Demo mode never calls Tavily: the server searches only when LIVE_MODELS is on. So I checked what each retry asks for and uses, shown by the reply's `search` state, the demo text ("I found 1 matching passage … enzymes.example.test") and `webSkipped`. The Tavily call counts are covered by `app/api/orbit/retry-route.test.ts`, which passed (58 tests with `components/orbit-edit-restore.test.tsx`). Checked at 1280 light, 375 light and 375 dark.
- **Continue, then Regenerate the Continue:**
  - The retry body was `{conversationId, retry: {replyId}, thinkingLevel}`, with no `web`.
  - The new reply has `search: "ok"`: the earlier search was reused, its result reached the AI, and there was no "no search ran" note.
  - The reply ID changed, and the chat still had one Continue question and one reply.
  - The earlier reply's source (citation chip and `enzymes.example.test`) still shows.
- **Regenerate the original search reply:** it kept its search, with `search: "ok"` and the saved result used. By design (item 61), a plain retry reuses the question's saved search with no new Tavily call; only an Edit searches anew (route test).
- **A search that couldn't run (SEARCHCHAT, `search: "unavailable"`):** Regenerate asks for the search again. The meta event has `webSkipped: true`, which in demo means "no search ran".
- **Course-only chat, Regenerate the follow-up after a search:** 200, `search: "ok"`, with no `course_only_web` refusal and no alert. Screenshot: `shots/b3-co-regen-375.png`.

## Voice reply Regenerate (pass)
- Speech can't be driven headless, so the voice turn was sent as the screen sends it (`{content, voice: true}`) from the signed-in page. It was answered by `anthropic-haiku-5-5`.
- I opened the chat and pressed Regenerate with the default thinking level. The body carried `thinkingLevel: "medium"`.
- The result was 200 with a new reply ID, still by `anthropic-haiku-5-5`, one question and one reply, and no alert.
- Checked at 1280 dark and 375 light.

## Study mode after a refusal (pass)
- **How:** in a chat whose saved mode is `chat`, I turned on Search the web (a tool turn), picked Explain (the chip read "Study mode: Explain") and sent. The request (body `mode: "explain"`, `web: true`) was refused with a stubbed 402 after 1.2 s.
- **After the refusal:**
  - The allowance alert showed and the typed words stayed in the composer.
  - The database mode was still `chat`.
- **Then I switched back to Chat and sent:**
  - The chip was gone.
  - The body carried no `mode`.
  - The demo reply had no ", explain mode" tag, so it was answered in Chat.
  - The database mode was still `chat`.
- Checked at 1280 light and 375 dark, with no sideways scroll.
- **Limitation:** the 402 was stubbed in the browser, because demo mode makes no reservation. The server-side rule ("saved only once the answer is reserved") is covered by the route test "a study mode is saved only once the answer is reserved", which passed.

## Quick regression (all pass)
- **A refused Edit restores the words** (375 dark):
  - 402, 409, 503 `history_unavailable`, a stream error, offline and Stop each reopened the box with the exact words and focus in it, restored the old screen exactly and left the database unchanged.
  - The restore is used once: after Regenerate, a refused Regenerate, a new message or a later good edit, the old words don't come back.
- **One reply per retry:** a double-clicked Regenerate (375 dark) left one question and one reply with a new ID, and no alert.
- **Long tool chat notice (LONGTOOL, 375 dark):**
  - "Older messages weren't summarized" shows with `summary_upto` null and with A1001.
  - It doesn't show with A1000 or when the summary is up to date.
  - The row count stayed 2,202 and the AI stayed Grok.
- **Another student:** student 2 got these results on student 1's plain chat and on the SEARCHCHAT tool chat. Both chats were byte-identical afterwards, and `/?c=<id>` showed none of student 1's text.
  - 404 for retry by reply, retry by question, an edit (`edit: true`), a follow-up, `mode` and `GET`.
  - 400 for the malformed edit shape.
- **Signed out:** POST retry, edit and send, and `GET`, all returned 401. `/orbit` redirects to `/login`, and `/?c=<id>` shows the public landing page with no chat text.
- **Four-chat regenerate:** a double-clicked Regenerate in ChatGPT, Claude, Gemini and Grok left the row count unchanged, all complete, with no alert.

## Not checked, and why
- **Live models:** a real Tavily call or a real allowance refusal. LIVE_MODELS stayed off, so searches and server-side 402s don't happen in demo. Both are covered only by route tests.
- **A spoken voice turn:** microphone and transcription can't be driven headless. The voice request was sent directly.
- **Screen reader output.**

## Test files changed
None this round. The new fixes are covered by the route and component tests the updater added, and everything else needed a real browser layout.
