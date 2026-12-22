Part of #146

## Managing Orbit chats (PR 8d)

### What students can now do

In Orbit, on phone and computer:

- **Rename a chat.** The "⋯" button on any Orbit chat in the sidebar (in a course or under Chats) has Rename. Type the new name and press Enter or click away. An empty name or the same name changes nothing.
- **Move a chat** to a course, a course section or a folder, or take it out of one. The chat shows in its new place at once. If it is the open chat, the course name above the message box changes straight away.
- **Search chats.** "Search chats" in the sidebar, or Ctrl+K (⌘K on a Mac) while Orbit is open. Type, use the arrows, press Enter to open a chat. Ctrl+Shift+O starts a new Orbit chat.
- **Save a chat's files to its course.** In a course chat, a message with files shows "Save file to <course>". Afterwards every chat in that course can use the file.
- **Export the whole chat** as Markdown, text or Word, from the Export button at the top of an open chat. The file has every saved message, not only the ones on screen. A created image appears as "[Image]" (no links), and an answer that didn't finish is marked incomplete.
- **Archive or delete any chat** from its "⋯" menu, not only the open one. Delete asks first and names the chat.
- **Import ChatGPT or Claude history into Orbit.** Settings → Import → "Put them in" now lists Orbit. The chats appear in Orbit's list straight away and can be continued there.
- **Fixed:** Ctrl+K in Orbit used to open the hidden ChatGPT/Claude search, which made the page look frozen until Escape, and Ctrl+Shift+O quietly cleared the hidden app's draft. Both now act in Orbit only.

None of this calls an AI or uses the student's allowance. Signed out, each action asks the student to sign in again.

### What changed

**Orbit screen**
- `components/orbit-chat.tsx`: row menu on every chat (course tree and Chats), Search chats entry and dialog, the two shortcuts while Orbit is shown, header Export (whole chat), Save file to course, 44px header Archive and Delete, sign-in text on 401, list reload after an import into Orbit.
- New `components/orbit-manage.ts`: the requests and the words for these actions, and the whole-chat export builder (uses the shared `lib/export` helpers).

**Four chats** (`app/chat/chat-app.tsx`)
- Their shortcut listener does nothing while Orbit is shown. An import into Orbit tells Orbit to reload.
- Course-tree rename (`components/course-chat-tree.tsx`, shared): Escape cancels and the box is 16px, in Orbit and the four chats.

**Shared components** (optional props only; the four chats pass none and look and work as before)
- `components/chat-row-menu.tsx`: `touch` (44px, focus back on the button), `disabled`, `moveLabel`.
- `components/export-menu.tsx`: `touch` (44px, focus back on the button), `disabled`.
- `components/search-chats.tsx`: the shortcut rule as a small pure function, `chatShortcut`.
- `components/import-history.tsx`, `components/settings-dialog.tsx`: Orbit as an import choice (the default choice is unchanged).

**Server**
- `app/api/import/route.ts`: `provider: "orbit"` saves Orbit chats the way a new Orbit chat is saved (`provider` "openai", `orbit_mode` true, `openai-default`). Duplicate detection is unchanged.
- `app/api/conversations/[id]/route.ts`: the GET (used by export) also checks the owner, as PATCH and DELETE already do.
- Not touched: `app/api/orbit/route.ts`, `lib/chat`, `lib/orbit`, billing, auth, config, migrations.

### How it was tested

- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 218 files, 2,608 tests pass (new: `components/orbit-chat-manage.test.tsx`, `app/api/import/route.orbit.test.ts`, 6 cases in `app/api/conversations/[id]/route.test.ts`; no existing test edited)
- `npm run build`: pass
- Covered by tests: rename (save, empty, same, failure, offline, signed out), move targets and placement, archive and delete requests and words, save to course (all, some failed, signed out), export with more than 100 messages, hidden markers removed, image line with no link, incomplete answers marked, load failure and 401, the shortcut rule with Orbit shown and hidden, 44px and disabled states, shared component defaults, Orbit import rows, duplicates, ownership, signed out, no AI or allowance call.
- Phone (375×812, 320×640) and desktop (1280×800), light and dark, by the student-tester in headless Chrome with synthetic accounts and demo replies (no live or paid calls). Round 1 tried every action on both sizes, keyboard and focus, signed-out use, offline, and another student's chat IDs (all 404). Round 2 re-checked the fixes and repeated the round 1 list: all pass.
- Student-tester round 1 found 3 bugs, all fixed in fix round 1:
  - Phone: the Export menu opened off the left edge. It now opens to the right of its button.
  - Phone: an open chat scrolled sideways and the last app icon was cut off. On phones the header Archive is now a 44px icon (named "Archive chat"), with slightly tighter spacing, so the row fits 375px.
  - Course-tree rename: Escape didn't cancel, and a later click saved the abandoned name. Escape now restores the old name and returns focus to the row, and the box is 16px so iPhones don't zoom. This box is shared, so the four chats get the same fix.
  - Student-tester round 2 confirmed all three fixed and found 1 minor bug: on a 320px-wide phone an open chat still scrolled sideways and the Grok icon was off screen (already over 320 on `main`). Fixed in fix round 2: below 360px the app icons move to a second line in the header, and the Export menu opens leftward there. Measured afterwards at 320, 352, 359, 360, 375 and 1280 wide: no sideways scroll, the Export menu on screen, Export, Archive and Delete still 44px. 360px and up look as before.
  - Reviewer round 2: a successful save to course cleared an upload error shown under the chat. Fixed: it now clears only its own earlier error, with a test.
  - Also from the review and the tester's notes: Search chats no longer lists chats in archived courses; save to course offline says "Check your connection"; an export or header error under the chat clears after a later action succeeds.
- Student-tester round 3 (at `7e5c850`): no bugs. At 320 and 359 wide an open chat no longer scrolls sideways (the app icons sit on a second line) and the Export menu stays on screen; 360, 375 and 1280 look as before; an upload error stays on screen after a successful save to course; an offline save error clears after a later online save; the round 1 and 2 regression list passes.

### Reviewer verdict

Round 1 and round 2: CHANGES_REQUESTED, each item fixed (rounds 1 and 2 above). Round 3 (at `b063591`): **PASS**, safe, no HUMAN REVIEW REQUIRED (`docs/reviews/feature-146-orbit-only-8d.md`).

### Human review required

None expected: no paid call, no migration, no auth or billing file.

### Follow-ups (not in this PR)

- In the four chats (ChatGPT), an open chat's header scrolls sideways at 320px wide. Not part of this PR, which changes only Orbit's header.
- In ChatGPT's course tree, saving a rename with Enter leaves keyboard focus on the page body (older behaviour, not from this PR).
- The shared course-tree rename change (Escape cancels, 16px box) also applies to the four chats. Accepted.

### Not verified yet

Real phone hardware and iOS Safari, screen readers, staging, and a signed-in production check after merge.

### Rollback

Revert the PR. Chats imported into Orbit stay as Orbit chats and can be archived or deleted.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
