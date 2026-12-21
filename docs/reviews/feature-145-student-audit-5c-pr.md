Part of #145

## What students can now do

- Create image no longer gets stuck on "Creating image…" when the connection drops. The student sees a plain message and a Try again button that sends the same prompt once.
- Settings > Memory: a quick double click on Add saves one memory, not two. A memory already deleted in another tab disappears without a false error. Turning memory on or off no longer wipes unsaved Profile edits.
- Import AI data explains a damaged or fake .zip in a plain sentence instead of the zip library's error.
- Export of the whole chat now works on phones. The menu stays on screen and the folder name stays visible (truncated).
- Voice conversation recovers once the microphone is allowed: Resume or the circle asks again. The screen works by keyboard: focus starts inside, Tab stays inside, Escape ends the conversation, and focus returns to the Voice button.
- Another student's folder, course or memory id always gets a plain "not found". This applies to images, chat, moving a chat and deleting a memory.

## Bugs in this area

| Bug | State |
|---|---|
| TOOLS-2 failed image request stuck, no retry | Fixed |
| TOOLS-3 double Add memory | Fixed |
| TOOLS-5 no whole-chat Export on phone | Fixed |
| TOOLS-6 deleting another student's memory answers 200 | Fixed |
| TOOLS-7 damaged .zip shows a library error | Fixed |
| TOOLS-9 Memory toggle replaces unsaved Profile edits | Fixed |
| TOOLS-10 another student's folder id in `/api/images` and `PATCH /api/conversations/:id` gives 500 or 400 | Fixed (404) |
| `POST /api/chat` with another student's folder gives 500 | Fixed (404) |
| TOOLS-11 voice stays paused after the microphone is allowed | Fixed |
| TOOLS-12 voice screen keyboard and focus | Fixed |
| TOOLS-13 duplicate folder dialog ids | Fixed |
| TOOLS-8 folder errors say "Failed to fetch" | Already fixed by PR 2 (#156); re-checked, no change |
| TOOLS-4 editing memories | Waiting on Jake's decision |
| FILES-5 removed attachments stay stored | Waiting on Noah's decision |

## What changed

**Server: ownership checks**
- `app/api/images/route.ts` and `app/api/chat/route.ts`: when a request starts a new chat with a `projectId`, the route first looks up `projects` with `id` and `user_id = auth.user.id`. A folder belonging to someone else, or a missing one, answers 404 `not_found` before any write. A lookup error answers 500 `load_failed`.
- `app/api/conversations/[id]/route.ts` PATCH: the same check runs before a chat moves into a folder or course. `projectId: null` still removes the folder.
- `app/api/memories/[id]/route.ts`: the delete filters by user and returns the deleted id. It answers 404 when nothing was deleted.

**Settings (`components/settings-dialog.tsx`)**
- Add memory has a ref lock and shows "Adding…" while it saves (TOOLS-3).
- The Memory toggle updates only `memory_enabled` in the Profile draft (TOOLS-9).
- A 404 on Delete keeps the row removed (TOOLS-6).
- Merged with #146 PR 4b's layout; both changes are kept.

**Chat (`app/chat/chat-app.tsx`)**
- Image requests: an offline failure gives "Couldn't reach Orbit, so the image may not have been made. Check your connection and try again."
  - A failed save gives "The image couldn't be saved, so it may not show in this chat. Reopen the chat to check, or try again."
  - Try again shows on a failed image that is the last message. It sends one request per click, in the chat the first answer created. There is no automatic retry.
- `errorText` gained `not_found`, and the reply error box is `role="alert"`.
- The header shows Export on phones as the icon-only menu, opening to the right. Wider screens keep the labelled button. The folder chip keeps a truncated name.
- Closing voice returns focus to the Voice button, or to the message box if that button is disabled.

**Other files**
- `components/voice-mode.tsx`:
  - The microphone is asked for again on Resume or a tap after a block. Only one request is pending per listener, which is safe under React StrictMode, and a late stream is released.
  - Focus starts on the circle and Tab stays inside the screen. Escape ends the conversation like End, without reaching other Escape handlers.
  - Resume uses `aria-disabled` while starting, so focus is kept.
- `components/project-dialog.tsx`: the Name and Instructions ids come from `useId()`.
- `lib/import/history.ts`: zip read errors become "Couldn't read that .zip. Choose the export file from ChatGPT or Claude again."

**Tests**
- New: `app/api/chat/route.ownership.test.ts`, `app/api/images/route.ownership.test.ts`, `components/project-dialog.test.tsx`.
- Extended: `app/api/conversations/[id]/route.test.ts`.
- The TOOLS-6 and TOOLS-7 `it.fails` tests are flipped and extended.

## Decisions (feature session and updater; can be overruled)

- Image Try again appears on the last message only, and resends the same prompt without adding a second prompt bubble.
- A folder lookup database error answers 500 `load_failed`.
- The chat reply error box is `role="alert"`, so text-reply errors are announced too.
- `not_found` wording also covers text chat errors.
- Export on phones is the compact icon menu.

## Billing note

The only change in the two paid routes is the owned-folder check, placed before the new-conversation insert:
- `app/api/images/route.ts` lines 37–43, above the first `reserve(` at line 79;
- `app/api/chat/route.ts` lines 106–112, above `reserve(` at lines 287, 466 and 472.

No reserve, settle, retry or budget line changed. In `git diff origin/main...HEAD` of those files, the only lines that mention them are the two new comments. Nothing under `lib/billing`, `config/`, auth or migrations changed.

## How it was tested

Every check below ran locally, with provider, Supabase and `ORBIT_ADAPTIVE_ENABLED` variables unset and `LIVE_MODELS=off`.

Checks after merging `origin/main` `154b000` (#146 PR 4b):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 178 files, 1792 passed, 1 expected failure, 0 failed.
- `npm run build`: exit 0 (the usual `Google Sans` font warning).

Before the merge, the reviewer's run on `435cc2c` gave: 176 files, 1765 passed, 1 expected failure.

**Phone and desktop**
- The student-tester mounted the real components with real Tailwind and a mocked `/api` in headed Chrome, at 375×812 and 1280×800. Report: `docs/reviews/feature-145-student-audit-5c-tester.md`.
- Round 1 found 4 minor bugs, all fixed in round 2:
  - the phone Export menu was cut off on the left;
  - the phone folder chip shrank to its icon;
  - voice showed "blocked" under StrictMode in dev;
  - focus dropped when Resume was pressed during a slow microphone prompt.
- Round 2 found no bugs.
- Signed-out (401) and other-student (404) cases are covered by route tests.

**Reviewer:** PASS on `435cc2c`. Review file: `docs/reviews/feature-145-student-audit-5c.md`. No HUMAN REVIEW REQUIRED.

## Known limits

- After a reload, a prompt can show twice when Try again resent a prompt the server had already saved. The clean fix needs a retry flag in `/api/images`, which needs human review.
- The `save_failed` image text says "Reopen the chat to check", but if the chat was never created there is nothing to reopen. When an image was made and paid for but storage failed, Try again pays for a new image.
- On a 375 px phone the folder chip shows only a few letters ("Che…"). Suggestion for #146 header work: give the chip `flex-1`.
- The existing Export menu hint text is 3.23:1 on the ChatGPT theme's `--ink-subtle`, which is older than this PR. For #146.

## Not verified yet

These need staging:
- two real accounts against real RLS (images, chat, conversation move, memory delete);
- real microphone permission prompts on iOS Safari and Android Chrome;
- a real expired session during Create image.

Not deployed.

## Rollback

Revert the squash commit. There are no data, schema or config changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNH49Sh5UECHdpJzqZh
