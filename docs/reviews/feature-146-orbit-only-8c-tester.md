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
