# Student-tester report, round 1: claude/happy-thompson-f89dc0 (chat history past 1,000 messages)

3 bugs found (all minor).

Tested at HEAD 54bdf9d in a scratch worktree, with `LIVE_MODELS` off, no provider keys and no paid calls. All data was synthetic (`student1`, `student2`, made-up course "Synthetic Biology 1001", synthetic filler messages).

**No phone or desktop browser check was possible this round.** Local Supabase couldn't start in this session: Docker Hub's data limit is used up, and the image mirror's download host isn't allowlisted. Without a database the app can't run, so no screen was opened at 375×812 or 1280×800. Everything below was checked through route-level tests with a fake database that returns at most 1,000 rows per read and honours `limit()`, as PostgREST does.

## Bugs

### 1. The four chats' "history_unavailable" text says "nothing was charged" on a Continue that was already charged (minor)
- **Where:** `app/chat/chat-app.tsx:131` (text), shown for the 503 from `lib/chat/turn.ts:241` (Continue's newest-row read) and `lib/chat/turn.ts:302` (main history read) during a folder-tool Continue. All screen sizes.
- **Steps:**
  1. In one of the four chats with more than 1,000 messages, connect a folder and ask "fix my notes".
  2. The first round streams "Let me check." and asks to read a file. This round is reserved and charged.
  3. While the app sends the file result back (Continue), a page read of the chat's messages fails.
- **Expected:** a message that matches what happened. Part of the reply is saved and shown, its first round may have used allowance, and nothing more was charged. Orbit already does this (`components/orbit-chat.tsx:541`, the `finish`-phase text).
- **Actual:** under the partly shown reply, the student reads "Couldn't read this chat's earlier messages, so this answer wasn't started and nothing was charged for it. Your chat is saved; try again shortly." Both "wasn't started" and "nothing was charged" are false here. Before this PR, the four chats ignored these read errors, so this case is new.
- **Test:** `app/api/chat/history-1000-student.test.ts`, "a Continue whose history read fails is refused (503 history_unavailable) after its first round was already reserved". It passes and shows the server side: a 503 `history_unavailable` after one reservation, with "Let me check." saved. `errorText` isn't exported and no component test renders it, so the wording itself has no test. The rest of the text is plain and readable, and it is true for a new send, Try again and Edit: those return before any reservation, and the question is already saved.

### 2. Reopening after a one-off page failure silently drops every reply's activity list (tool_log) (minor)
- **Where:** `GET /api/conversations/:id`, `app/api/conversations/[id]/route.ts:26`. All screen sizes.
- **Steps:**
  1. Have a four-chat chat with more than 1,000 messages whose replies used folder tools (saved `tool_log`).
  2. Reopen it while one page read (for example the 2nd or 3rd) fails once, as on a flaky network.
- **Expected:** either the full chat with its activity, or a clear failure ("Could not open this chat…").
- **Actual:** 200 with all 2,200 messages but no `toolLog` on any of them. The fallback meant for a missing column (migration 0004 not run) runs on *any* error, and re-reads every page without `tool_log`. The activity lists and the "context limited" marks disappear with no notice. The fallback is older than this PR, but paging now does 3+ reads where there used to be one, so a blip is more likely to hit it.
- **Test:** `app/api/chat/history-1000-student.test.ts`, "reopening while one page read fails once keeps the reply's activity (tool_log), or fails; it never silently drops it". **It fails**: `expected undefined to deeply equal [ ObjectContaining{ name: "read_file" } ]`. The test's fake strips `tool_log` from reads that don't name it, as a real database would.

### 3. The four chats' main history read has no owner filter (checklist item 12) (minor)
- **Where:** `lib/chat/turn.ts:298`, `readAllMessages<Row>(supabase, conversation.id, null, historyColumns)`. Server only.
- **Steps:**
  1. Student1's 2,200-message chat holds one row saved under `user_id = student2`, between the newest question and its answer.
  2. Student1 sends a follow-up.
- **Expected:** per checklist item 12 ("every changed `messages` read filters `.eq("user_id", user.id)` … rows belonging to another user inside the fake are never returned"), the row isn't sent.
- **Actual:** the row is in the history sent to the AI. In production, RLS ("own messages") and the new owner check on the conversation (`turn.ts:147`) still keep other students' rows out, so no data leaks today. This is a gap in the extra safety layer the checklist asks for, not an exposure. `GET /api/conversations/:id` and the quiz GET do filter, and passed the same check.
- **Test:** `app/api/chat/history-1000-student.test.ts`, "student1's own chat never sends a row saved under another student's id". **It fails**: `expected [ …(294) ] to not include 'Synthetic foreign row'`.

## What passed (route-level, fake database capped at 1,000 rows)
- **Send, Try again twice quickly, Edit, Continue (2,200 messages):**
  - Every call answered the newest question.
  - No older question or reply was lost or duplicated.
  - Edit rewrote the newest question. Continue worked on the edited reply and was refused (400) on the reply the edit replaced and on an older saved reply past row 1,000.
  - Emoji and accents came through.
  - Note: two Try again requests sent at the same moment both succeed and leave two answers to the same question. There's no server lock in the four chats. This is older than this PR, and the app's button blocks a second press while a reply runs (`runRef`).
- **Reopen after a send:** all 2,202 rows came back in order, first to last.
- **Reopen while a page read keeps failing:** 500 `load_failed` with no partial message list. The app then shows "Could not open this chat. Reopen it to try again."
- **Export** (Orbit whole-chat Markdown) of a chat whose newest message is a question with a file: it contains the first message, the newest question and the file name.
- **Sizes 0, 1, 999, 1,000, 1,001, 2,000, 2,001:**
  - The send carries the newest rows, and `dropped` is set above 1,000.
  - Reopen returns every row with no duplicates.
  - At 1,001 rows, ending with an unanswered question, Try again answers it.
  - At 0 rows, Try again gives 400 `nothing_to_retry`.
  - 2,500 rows with gaps in `seq` and negative `seq` values read in order.
  - A 20,000-character newest question is the one answered.
- **Quiz chats:**
  - A Study-mode quiz and a started section quiz, each with 2,200 rows: the next answer follows the newest quiz question.
  - Section quiz reopen with 0, 1, 1,000, 1,001 and 2,001 rows returns every message in order.
  - A failed page gives 500 `load_failed` with no partial list.
- **Another student's chat ID:** student2 sending to, retrying, editing, continuing or reopening student1's chat gets 404 every time. Nothing is changed, reserved or sent to a model, and the quiz reopen gives 404 with no rows.
- **Signed out:** send, retry and reopen return 401, read no messages and show no chat text. The quiz reopen returns 401 too.
- **Orbit, more than 1,000 rows:** the branch's own `app/api/orbit/history-1000.test.ts` (plain path and tool path) passes. I added no Orbit-specific case.
- **Full suite** in the scratch copy: 238 of 239 files and 2,969 of 2,971 tests pass. The only failures are the two failing tests above.

## Not checked
- **Phone (375×812) and desktop (1280×800) screens:** not checked, because no browser or database was available (see above). This includes scrolling to the first and last message, the "older messages" notice, the offline-while-opening error state, tap targets, focus and the downloaded export file.
- **Real PostgREST paging under load** (a 1,000-row cap below the page size, timeouts on very long chats): only simulated.
- **Live models:** not used and not allowed for this task.

## Test files added
- `app/api/chat/history-1000-student.test.ts`: 23 tests. 2 fail on purpose and show bugs 2 and 3.
- `app/api/courses/[id]/quiz/history-1000-student.test.ts`: 8 tests, all pass.

The scratch worktree was `/tmp/claude-0/s/782726663303/scratchpad/prhist-r1/wt` (detached at 54bdf9d, not committed).
