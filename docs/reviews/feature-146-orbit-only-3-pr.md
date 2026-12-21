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

_To be finalized after the tester's retest and reviewer round 4._

- Round 3 fixes, locally on December 21, 2026 after merging main (#155), live models off: `npm run lint`, `npm run typecheck`, `npm run build` passed; `npm test` 169 files, 1,688 passed, 8 expected failures from #145.
- Round 1 fixes, locally on December 21, 2026 with live models off: `npm run lint`, `npm run typecheck`, `npm run build` passed; `npm test` 162 files, 1,606 passed, 9 expected failures from #145.
- Tester round 1 ([report](feature-146-orbit-only-3-tester.md)): phone 375×812 and 375×600, desktop 1280×800; 4 bugs plus 1 pre-existing, all fixed in round 1. Rounds 2 and 3 found the short-phone message box, a long word widening the page, the Tools menu scrolling inside on 375×600/667 with a long course name, and the drawer staying open after Courses; all fixed. Retest of round 3 fixes: _pending_.

## Reviewer verdict

_To be finalized._ Rounds 1–3: CHANGES_REQUESTED (6, 2 and 2 items, all fixed); round 4 pending. Review file: `docs/reviews/feature-146-orbit-only-3.md`.

## Human review

None expected: no auth, billing, migration, config or paid-call change. Reviewer round 3 agreed (not required).

## Not verified yet

- Staging, real phones and live model replies. Next step: check Orbit's start screen and Tools on staging after merge.

## Rollback

Revert this PR. No data or database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
