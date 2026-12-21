Part of #146

## What students can now do

- Open the app and land straight in Orbit, without first choosing an AI.
- See one message box with one **Tools** button and short, plain sentences instead of small labels and long notes.
- Use **Tools** to add up to 3 text files (like PDF or Word), see or remove the chosen course, and pick a thinking level (Auto, Low, Medium, High).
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

**Tools button** (`components/orbit-tools.tsx`, new)
- Holds only what Orbit already does: Add files, the chosen course, Thinking level.
- Opens upward or downward, whichever has room below the header; never sits under it.
- A double tap leaves it open; keyboard and single taps still toggle.
- Static text in the menu is marked for screen readers; unique label ids.

**Shared**
- `components/file-chip.tsx`: the chip is `relative`, so its hidden screen-reader status can't make the page taller than a phone screen (this caused the page to jump after an error).

**Tests**: `components/orbit-chat-screen.test.ts`, `components/orbit-tools.test.tsx`, `components/file-chip.orbit-scroll.test.tsx`, `app/chat/start-app.test.ts`.

## How it was tested

_To be finalized after the tester's retest and reviewer round 2._

- Round 1 fixes, locally on December 21, 2026 with live models off: `npm run lint`, `npm run typecheck`, `npm run build` passed; `npm test` 162 files, 1,606 passed, 9 expected failures from #145.
- Tester round 1 ([report](feature-146-orbit-only-3-tester.md)): phone 375×812 and 375×600, desktop 1280×800; 4 bugs plus 1 pre-existing, all fixed in round 1. Retest: _pending_.

## Reviewer verdict

_To be finalized._ Round 1: CHANGES_REQUESTED (6 items, all fixed). Review file: `docs/reviews/feature-146-orbit-only-3.md`.

## Human review

None expected: no auth, billing, migration, config or paid-call change. _Confirm after round 2._

## Not verified yet

- Staging, real phones and live model replies. Next step: check Orbit's start screen and Tools on staging after merge.

## Rollback

Revert this PR. No data or database changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
