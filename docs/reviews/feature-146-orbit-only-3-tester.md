# Student test: feature/146-orbit-only-3 (#146 PR 3)

**4 bugs found** (1 major, 3 minor). Tested at commit `ca5a8b9`, December 21, 2026.

Setup: local dev server (`next dev -p 3003`, and `-p 3013` with `ORBIT_MODE_ENABLED=off`) started through the scratch `safe-env.sh` wrapper. I checked the server process environment: `LIVE_MODELS=off`, no provider keys, Supabase `http://127.0.0.1:54321` from `.env.local`. I also set `EARLY_ACCESS_DOMAINS=example.test` on the local server only, because the container shell has `WAITLIST_MODE` on and synthetic accounts landed on `/waitlist`. Accounts: `orbitonly-a@example.test` (two synthetic courses, one with a long name without spaces and one with accents and an emoji) and `orbitonly-b@example.test` (brand new), both created with the local admin API. Files: a small text PDF, a DOCX, TXT files, a 1×1 PNG and a 32 MB TXT, all made in scratch. Browser: Playwright Chromium (headless), at 375×812, 375×667, 375×600 and 1280×800, light and dark. Demo replies only, no live model calls.

Harness scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr3/` (not committed).

## Bugs

### 1. After a message with a file, any error scrolls the whole page on phones, and the header disappears (major, in PR 3 scope)

- **Where:** Orbit chat view, 375×812, 375×667 and 375×600 (not seen at 1280×800). The trigger is new in PR 3, `components/orbit-chat.tsx` (the `errorLine.current?.scrollIntoView?.({block:"nearest"})` effect, about line 228). The cause underneath is older: in `components/file-chip.tsx:38` the screen-reader status `<span class="sr-only">` is absolutely positioned with no positioned parent inside the transcript's scroll area.
- **Steps:**
  1. Sign in as a synthetic student on a 375×600 phone and open Orbit.
  2. Send two short questions and wait for the demo replies.
  3. Tools → Add files → pick a small `.txt`, then send a question with it.
  4. Go offline and send another question.
- **Expected:** the offline message shows above the message box, and the header (menu button and AI switcher) stays at the top.
- **Actual:** the page itself scrolls up by 212 to 399 px. The header and the chat leave the screen, the error and message box sit at the top, and a large blank area fills the rest. The page stays shifted after reconnecting and sending again. Measured: `document.documentElement.scrollTop` goes from 0 to 317 at 375×600 and to 212 at 375×812, the page's `scrollHeight` is 1024 instead of 600, and the header's top is at −317.
- **Root cause confirmed:** the only element below the screen was the chip's `sr-only` status ("notes.txt: Ready", at y≈1056). Adding `position: relative` to the chip root in the browser removed the overflow, and the same steps then left the page at scrollTop 0. A fix could also scroll only the composer's own container instead of calling `scrollIntoView`.
- **Test:** `components/file-chip.orbit-scroll.test.tsx` (`it.fails`, so `npm test` stays green while the bug exists; flip it once fixed).
- Screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/repro-scroll-375x600.png`, `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/offline-chat-375x812.png`.

### 2. Tools menu at 375×600 with a course: top row tucked under the header, thinking buttons cut off (minor, in PR 3 scope)

- **Where:** empty Orbit screen, 375×600, with a course chosen. `components/orbit-tools.tsx`, `toggle()` (about lines 455-464): the space above is measured from the window top, not from under the header and the scrolling empty-screen area.
- **Steps:** 1. At 375×600, open the menu and pick a course in the sidebar. 2. Tap Tools.
- **Expected:** the whole menu is visible.
- **Actual:** the menu top is at y=32, under the 56 px header. The top edge of "Add files" is covered by the AI switcher, which `elementFromPoint` confirms at the item's top. The menu is 369 px tall for 396 px of content, so the bottom of the Auto/Low/Medium/High row is cut off until you scroll inside the menu. You can still tap every item in its middle. It fits at 375×667, 375×812 and 1280×800, and at 375×600 without a course.
- Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/tools-course-light-375x600.png`.

### 3. Flag-off message points phone users to an "app menu" that doesn't have the other AIs (minor, in PR 3 scope)

- **Where:** `components/orbit-chat.tsx`, `ERRORS.orbit_not_enabled`. Phone, 375×812, server with `ORBIT_MODE_ENABLED=off`.
- **Steps:** 1. Start the server with the flag off. 2. On a phone, send a message in Orbit.
- **Actual:** "Orbit isn’t switched on yet, so your message wasn’t sent. You can still use the other AIs from the app menu." On a phone the button labelled "menu" (☰) opens the chats sidebar, which has no AI choices. The AIs are the row of logos at the top right. The rest worked: 503 with `orbit_not_enabled`, no model call, the typed text stayed, and all four AIs opened at both sizes.
- **Suggestion:** "...use the other AIs from the icons at the top" (phone) or "from the side bar" (desktop), or "from the AI buttons".

### 4. Double-tapping Tools opens and closes it again (minor, in PR 3 scope)

- **Where:** `components/orbit-tools.tsx`, the toggle. 375×812.
- **Steps:** double-click or double-tap the Tools button.
- **Actual:** `aria-expanded` ends `false`, so nothing seems to happen. The second tap reads as "close". This is common for students who double-tap. Low impact, because a single tap works.

## Found but not in PR 3's scope (already existing)

- **The separate chats' first message still does nothing** (#145 CHAT-1). In ChatGPT, typing in a blank chat and pressing Enter or Send sends nothing until New chat is pressed. Seen at both sizes. PR 3 leaves the four chats alone.
- **Choosing a course in Orbit's sidebar silently removes the attached files** (`openFolder` calls `setFiles([])`). I attached a PDF, a DOCX and a TXT, then picked a course, and the chips disappeared without a message. Unchanged code.
- **The image message uses jargon:** "Orbit can read indexed text documents. Images and scanned files work in the single-AI chats." ("indexed", "single-AI chats"). Unchanged string.
- **`/chat` while signed in is a 404.** The app lives at `/`, and `/chat` only redirects to login when signed out. There is no `app/chat/page.tsx` on main either.

## What passed

| Checklist item | Result |
| --- | --- |
| 1 Orbit opens first | Clean profile opens Orbit. With `polar.app.v1=openai`, a reload still opens Orbit (the saved value is then rewritten to `orbit`). ChatGPT is one tap away in the rail (desktop) and header icons (phone). |
| 2 Old chats reachable | A ChatGPT chat made earlier is listed and opens with its message after a reload into Orbit, at 375 and 1280. Claude, Gemini and Grok open from Orbit. Course launches naming a provider: diff read only (the `courseLaunch.provider` effect is untouched), not exercised in the browser. |
| 3 Flag off | See bug 3 for the wording. Otherwise as expected. |
| 4 First message in a new account | Brand-new B: a Send double-click at 375 and Enter pressed twice after New chat at 1280 each produced exactly one `POST /api/orbit` and a demo reply. |
| 5-6 One Tools button, working items | Only Tools and Send are in the row. The menu has Add files, the course with Remove (new chat only; gone in a saved chat), and Thinking level. Nothing for search, images, voice and so on. PNG rejected with a message, 32 MB file: "Files can be up to 20 MB…". Four files at once: three added, "Orbit accepts up to 3 text documents per message." When full, Add files is disabled with "3 files added, the most for one message". PDF and DOCX attach and are sent as `attachmentIds`. Remove clears the course line and returns focus to Tools, and the next send has no `projectId`. |
| 7 Thinking level | Fresh screen shows "Thinking level: Medium". The request sends `"thinkingLevel":"high"` after choosing High and leaves it out for Auto. It resets to Medium after a reload. |
| 8-9 Wording | The exact disclosure line shows. No "Thinking policy". The subtitle and header are plain. The course line reads "Text from this course goes to the AIs that answer." File chips read "parts of it go to the AIs that answer". |
| 10 Errors | Offline before sending (empty screen and in a chat): "You’re offline or the connection dropped. Your message wasn’t sent. Try again." The text (with accents and an emoji) and the file come back, and the retry after reconnecting sent exactly once with the file. A stream that ends without `done` shows "The connection ended before Orbit finished…" plus "[Incomplete answer]". A stream that fails mid-answer shows "The connection dropped before Orbit finished. Part of the answer may be saved…" plus "[Incomplete answer]". Stop mid-answer shows "Stopped locally…" and the answer is marked incomplete. |
| 11 Short phones | The error is visible above the message box at 375×667 and 375×600 (y=338 and y=271 on the empty screen) with `role="alert"`, except for bug 1. |
| 13 Layout | No sideways scroll at 375 (`scrollWidth` 375) on the empty screen, in a chat, with a 23,990-character message and with long course names. No visible text under 16 px in Orbit's main area in either theme (empty screen, Tools open, course plus Tools, error). Every text node computed at 4.5:1 or more, except the gradient greeting, which my script can't measure (transparent text colour, unchanged since PR 2). The Orbit graphic is 184×184 and the four logos are visible in both themes. |
| 14 Menu fits | On screen at every size in both themes, the empty screen and with long course names (which wrap) and an accented or emoji course name. The 375×600 course case is bug 2. |
| 15 Keyboard | Tab from the message box reaches Tools. Enter and Space open it with focus on Add files. ArrowDown and ArrowUp wrap, Home and End work, Escape closes and returns focus to Tools, a click outside closes it, and tabbing out closes it. The focus ring is visible (brand blue box shadow). `aria-haspopup="menu"` and `aria-expanded` are set. |
| 16 Busy | During a delayed demo reply, Tools and the message box are disabled and Stop shows and works. |
| 17 Signed out | `/` shows the public page and `/chat` redirects to `/login`. `POST /api/orbit`, `GET /api/orbit?conversationId=…` and `GET /api/conversations?provider=orbit` return 401 `not_signed_in`. |
| 18 Another student's data | A signed out through the account menu, then B signed in on the same browser. localStorage held only `polar.app.v1=orbit` and an empty `orbit.extensions`. B saw none of A's chats or courses. With A's ids, B got 404 for GET and POST of A's Orbit chat, archive and delete, and 404 `course_unavailable` for a POST naming A's course. A's chat was unchanged afterwards. |
| Other mistakes | A message of only spaces keeps Send disabled. Refreshing mid-answer: the chat is saved and listed. Back mid-answer stays in the app. |

Unit tests: `app/chat/start-app.test.ts`, `components/orbit-chat-screen.test.ts`, `components/orbit-tools.test.tsx`, `app/design-tokens.test.ts` and `components/sidebar-section.chat-audit.test.tsx` all pass (30 passed, 1 expected fail).

## Not checked

- **The on-screen keyboard** (real phone): headless Chromium has no software keyboard, so the error and menu placement with the keyboard open is not checked.
- **A real screen reader:** I checked the roles and labels in the DOM only.
- **Course launches into a separate AI from an assignment:** diff read only. The synthetic courses had no assignment folders.
- **Live model behaviour:** not allowed by the issue. All replies were demo replies.
- **Stop while a request is held by Playwright's network interception** didn't abort; with an in-page stream, Stop worked. I treat the first as a harness artefact, not a bug.

## Test files added

- `components/file-chip.orbit-scroll.test.tsx` (bug 1, `it.fails`).
