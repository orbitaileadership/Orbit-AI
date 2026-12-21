Part of #145

## What students can now do

This covers the four separate chats (ChatGPT, Claude, Gemini, Grok).

- **Try again after a lost connection answers the question they asked.**
  - Before, Try again could re-answer an older question and replace its answer, or fail in a new chat with "couldn't handle that request".
  - Now it sends the question that failed, with its files, exactly once.
  - The error never says "Your chat is saved" or "Failed to fetch" when that isn't known.
- **Every chat's "…" menu is fully visible**, including on the last chats in the list and in the course tree, on phone and desktop.
- **Delete asks first.** A failed rename, delete or move to a folder says so in plain words, and the chat stays as it was. The old "migration 0002" message is gone.
- **The model menu always fits on screen**, including "More models" in a new chat. A message sent while a model change saves goes to the model the picker shows.
- **Chat names stop at 120 characters while typing**, so what the student sees is what is saved.
- **"Always search first" no longer fails silently.** When web search isn't set up, the reply says "Web search isn't set up, so this answer didn't search the web."
- **After the first message in a blank chat, the cursor stays in the message box**, whether it was sent with Enter or Send.

## What changed

**Chat screen (`app/chat/chat-app.tsx`)**
- `send()` records whether the server accepted the turn (its `meta` event) and stores a plan on a failed reply. The new `tryAgain()` follows that plan:
  - **Accepted:** it regenerates the question, as before.
  - **Not accepted, open chat:** it reloads the chat. If that question is saved with no answer, it regenerates. Otherwise it sends the question and its files again as a new turn.
  - **New chat that never reached the server:** it sends the question again.
  - **New chat that may have been saved under an id the browser never got:** there is no Try again. The Chats list is reloaded (`reloadChatList`), and the text says so.
- Delete uses `window.confirm` with the chat's name. Rename, delete and move handle offline, refused and 401 responses. A failed rename puts the saved name back.
- While a chat's model change is saving, Send, Enter and the model menu wait.
- The new composer box takes the focus back after the first message.
- The "didn't search the web" notice uses the `text-ink-muted` token.

**Helpers (`lib/chat/resend.ts`)**
- `retryPlan` and `savedQuestionPlan` decide what Try again does.
- `lostConnectionText` and `refusalText` give truthful wording. A refusal with no error code before `meta` says "may have been saved". Coded errors keep their text.

**Menus**
- `components/sidebar-section.tsx` clips only while a section is closed or opening.
- `components/chat-row-menu.tsx` opens upward when the menu doesn't fit below (`opensUp`).
- `components/model-menu.tsx` opens up or down, whichever has more room, and scrolls inside that room (`menuPlacement`).

**Chat names**
- `CHAT_TITLE_MAX_CHARS = 120` in `config/context.ts`. It is used by both rename boxes (`maxLength`, including `components/course-chat-tree.tsx`) and by `app/api/conversations/[id]/route.ts`. The value is unchanged.

**Web search (`app/api/chat/route.ts`, 3 lines)**
- `meta` carries `webSkipped: true` when "Always search first" was on but no search could run (demo mode or no search key).
- No new search, model call, reservation or settle. Reserve/settle, the retry/edit branch and the budget errors are unchanged.

**Tests**
- New: `lib/chat/resend.test.ts`, `components/chat-row-menu.test.ts`, `components/model-menu.test.ts`.
- `app/api/chat/route.test.ts`: when `webSkipped` is set and when it isn't.
- `app/api/conversations/[id]/route.test.ts`: the 120 limit, and that another student's chat still gives 404.
- `components/sidebar-section.chat-audit.test.tsx`: CHAT-3's `it.fails` is now a plain `it`.

**Docs**
- `docs/STUDENT_FEATURE_AUDIT.md`: status lines for each bug.
- The feature handoff `docs/handoffs/2026-12-19-student-audit.md`.
- The review and tester reports.

## How it was tested

All checks ran locally with `LIVE_MODELS=off` and the provider, Supabase and `ORBIT_ADAPTIVE_ENABLED` variables unset. No live model calls and no database writes.

- **`npm run lint`:** exit 0.
- **`npm run typecheck`:** exit 0.
- **`npm test`:** 181 files, 1819 passed, 0 failed.
- **`npm run build`:** exit 0, with the existing `Google Sans` font warning only.

**Phone (375×812) and desktop (1280×800):** the student-tester ran the real chat screen with mocked server routes and real styles in headed Chrome.
- Round 1 found four bugs, all fixed in round 1:
  - "More models" opened off the top in a new chat.
  - A code-less server error said "Your chat is saved".
  - "Check your chats" pointed to a list that hadn't reloaded.
  - Clicking Send lost focus.
- Round 2 found no bugs:
  - all seven Try again cases;
  - delete, rename and move failures;
  - menus with 1, 2, 8 and 20 chats;
  - model save;
  - the model menu in all four apps, in new and existing chats;
  - the search notice: contrast 6.26–10.9:1, light and dark;
  - focus after Enter, click and tap;
  - 401s going to sign-in;
  - no sideways scroll and no unhandled errors.
- Orbit's offline message (CHAT-6, fixed earlier by #157) was re-confirmed.

## Review

Reviewer verdict: **PASS** in round 2 at `cd0f7bd`, safe change, no HUMAN REVIEW REQUIRED.
- Review: `docs/reviews/feature-145-student-audit-5b.md`.
- Tester report: `docs/reviews/feature-145-student-audit-5b-tester.md`.

## HUMAN REVIEW REQUIRED

None. The change touches no auth, billing, migrations or paid calls. The chat route change is one extra field on an existing event.

## Not verified yet

These need staging or real devices:
- a real offline/online cycle against the real server (whether a dropped request was saved);
- rename, delete and move against Supabase RLS with two real accounts;
- live "Always search first" with and without a search key;
- focus after the first message on real iOS Safari and Android Chrome.

Left for later (already on `main`): Escape in a chat's "…" menu leaves focus on the page, and New chat doesn't focus the message box.

Next step: after this merges, check the four chats on staging, both online and offline.

## Rollback

Revert the squash commit. There are no data or schema changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNH49Sh5UECHdpJzqZh
