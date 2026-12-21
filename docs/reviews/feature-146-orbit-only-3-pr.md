Part of #146

## What students can now do

- Open the app and land straight in Orbit, without first choosing an AI.
- See one message box with one **Tools** button and short, plain sentences instead of small labels and long notes.
- Use **Tools** to add up to 3 text files (like PDF or Word), remove the chosen course (before a chat is saved), and pick a thinking level (Auto, Low, Medium, High). The course itself shows in the line just above the message box.
- On a phone, tapping **Courses** in Orbit's menu closes the menu, so the course page and any chat started from it aren't hidden behind it.
- See errors right above the message box, also on short phones, in plain words. A lost connection never shows "Failed to fetch".
- Keep attached files when choosing a course in Orbit's sidebar.

The four separate AIs (ChatGPT, Claude, Gemini, Grok) are still one tap away: icons at the top on a phone, the bar on the left on a computer.

## What changed

**Start-up**
- `app/chat/start-app.ts` (+ test), `app/chat/chat-app.tsx`: Orbit opens by default, even if the browser last saved another AI. Course launches that name a separate AI still open it.

**Orbit's screen** (`components/orbit-chat.tsx`)
- Simpler empty screen, header and composer; one short disclosure line ("Orbit can make mistakes. Your message is shared with the AIs that answer it.").
- Errors show above the message box; network failures get plain messages and dropped answers stay marked incomplete.
- Plain file messages: "Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok." and "A file is still being read. Send once it shows Ready."
- With Orbit switched off, the message names where the other AIs are on phone and computer.
- Choosing a course no longer removes attached files.
- Short phones (under 704px tall) hide the Orbit graphic on the empty screen so the box, Tools, Send and the disclosure line stay on screen; a long unbroken word in a message wraps instead of widening the page.
- The phone drawer closes when Courses is pressed or a course launch reaches Orbit (pre-existing; fixed here because Orbit is now the default).

**Tools button** (`components/orbit-tools.tsx`, new)
- Holds only what Orbit already does: Add files, one compact "Remove course" item when the course can be removed (none in a saved chat), Thinking level. It doesn't repeat the course name, so the whole menu fits on a 375×600 phone (about 286px against 319px of room).
- Opens upward or downward, whichever has room below the header; never sits under it. Opening it doesn't scroll the page.
- A double tap leaves it open; keyboard and single taps still toggle.
- Static text in the menu is marked for screen readers; unique label ids.

**Shared**
- `components/file-chip.tsx`: the chip is `relative`, so its hidden screen-reader status can't make the page taller than a phone screen (this caused the page to jump after an error).

**Tests**: `components/orbit-chat-screen.test.ts`, `components/orbit-tools.test.tsx`, `components/file-chip.orbit-scroll.test.tsx`, `app/chat/start-app.test.ts`.

## How it was tested

Final checks, run locally on December 21, 2026 after merging `origin/main` `7b8b689` (#156) into the reviewed code, with live models off (demo replies, synthetic accounts):

- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 172 files, 1,718 tests passed, 5 expected failures from #145's bug audit (none added by this PR)
- `npm run build`: passed (prints the existing `Google Sans` font warning)
- The merge with #156 had one conflict in `components/file-chip.tsx`; both changes were kept (this PR's `relative`, #156's wider error chip).

Student-tester ([report](feature-146-orbit-only-3-tester.md)), phone 375×812, 375×667 and 375×600, desktop 1280×800, light and dark, signed out, a second synthetic account, offline:

- Round 1: 4 bugs (page jumping and header lost after an error on a phone; Tools menu under the header on 375×600; flag-off message pointing to the wrong menu; double tap closing Tools) plus 1 pre-existing (files cleared when choosing a course). All fixed.
- Round 2: message box, Tools and Send below the screen on 375×600 with a course; a long word widening the page. Fixed (graphic hidden on short phones; long words wrap).
- Round 3: Tools menu still scrolling inside on short phones with a long course name; phone drawer staying open after Courses (pre-existing). Fixed (Tools no longer repeats the course name; drawer closes).
- Round 4: both round 3 fixes pass in every size and theme. One pre-existing bug, R4-1 (keyboard Tab goes into the closed drawer on phones), left for #145.
- Signed out: `/chat` goes to `/login` and Orbit requests return 401. Second account: 404 on the first account's chat, archive, delete and course.

## Reviewer verdict

PASS in round 4 (reviewed `d4eb8ee`), after CHANGES_REQUESTED in rounds 1–3 (6, 2 and 2 items, all fixed). Review file: `docs/reviews/feature-146-orbit-only-3.md`.

## Decisions (feature session; Noah or Jake can overrule)

- Orbit opens first even when the browser last saved one of the four separate AIs. That AI's chat is one tap away; course launches that name a separate AI still open it.
- Orbit has its own Tools button (`components/orbit-tools.tsx`) instead of changing the four chats' Tools menu, so those stay untouched until PR 10 removes them.
- On short phones (under 704px tall) the empty screen hides the Orbit graphic so the message box, Tools, Send and the disclosure line stay on screen.
- Choosing a course in Orbit keeps the attached files (Orbit uploads aren't tied to a course). New chat and opening a saved chat still clear them.
- Errors show just above the message box on the empty screen and in a chat.

## Left for later

- R4-1: keyboard Tab goes into the closed Orbit drawer on phones (`components/orbit-chat.tsx`, already on main). For #145.
- The four chats' OneDrive hint says "Western or personal files" (`app/chat/chat-app.tsx`). For PR 8 or PR 10.

## Human review

Not required: no auth, sign-up, billing, migration, config or paid-call change. The reviewer agreed. Safe change; auto-merge on.

## Not verified yet

- Real iOS and Android phones (checks used browser sizes), a real screen reader and the on-screen keyboard, live model replies, staging and production.
- Next step: after merge, check Orbit's start screen, Tools and the course line on the Vercel deploy at phone and desktop size with a synthetic account.

## Rollback

Revert this PR. No data, settings or database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
