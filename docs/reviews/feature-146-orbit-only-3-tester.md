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

## Round 2

**1 bug found** (minor, partly left over from round 1 bug 2). Tested at commit `da21a69` (includes the merge of `origin/main` `8f471f2`), December 21, 2026.

Setup: `next dev -p 3003`, then `-p 3013` with `ORBIT_MODE_ENABLED=off`, both started through the scratch `safe-env.sh` wrapper. I checked the server process: `LIVE_MODELS=off`, `WAITLIST_MODE=off`, no provider keys or remote Supabase variables in its environment, Supabase `http://127.0.0.1:54321` from `.env.local`. No `EARLY_ACCESS_DOMAINS` workaround was needed. Accounts: `orbitonly-a@example.test` (two synthetic courses) and `orbitonly-b@example.test`. Playwright Chromium (headless), with touch on for phone sizes. Demo replies only, no live model calls. Both servers were stopped afterwards. Scripts and screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr3/r2/` and `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r2/` (not committed).

### Bug

#### R2-1. At 375×600 with a course, Tools and Send start below the bottom of the screen, and with a long course name the thinking row is still hidden inside the menu (minor, in PR 3 scope)

- **Where:** empty Orbit screen, 375×600, with a course chosen. The header overlap from round 1 is fixed. What's left: `components/orbit-chat.tsx`, the course line that now wraps (`break-words`, about line 360) plus the 184 px graphic make the empty screen's scroll area (`div.overflow-y-auto`, line ~200) taller than the screen. `components/orbit-tools.tsx` `useLayoutEffect`/`visibleArea`: the menu is measured, then opening it focuses Add files, which scrolls that area again, so the measured space no longer matches where the button ends up.
- **Steps:**
  1. At 375×600, sign in, open ☰ and pick a course with a long name (my synthetic one: `Synthetic_Biochemistry_and_Molecular_Pathways_Section_Two_Winter_Term_LongName`).
  2. Look at the empty screen without scrolling.
  3. Scroll down and tap Tools.
- **Expected:** the message box, Tools and Send are on screen, and the whole menu, including Auto/Low/Medium/High, is visible.
- **Actual:**
  - Step 2: Tools and Send are below the screen (button top y=611, Send bottom y=647 on a 600 px screen; the area scrolls by up to 224 px). With the accented course name, the button sits at y=587-623, so Send is still partly off screen. At 375×667 the long name also pushes Send to y=647 (on screen, just), and without a course everything fits (button at y=483).
  - Step 3: the menu opens upward, below the header (top y=114, header bottom y=56; `elementFromPoint` at the top of Add files hits Add files). But it is 313 px tall for 396 px of content, so the Auto/Low/Medium/High buttons (y=457-501) sit below the menu's visible bottom (y=429). `elementFromPoint` at their bottom edge hits the disclosure line under the composer. You have to scroll inside the menu to reach them. If you close it, scroll the area to the top and reopen, you get the same result (menu top y=64, 313 of 396 px shown).
  - With the accented course name at 375×600 the whole menu fits (it is 420 px tall and opens from y=134 to y=556). It also fits in every other case I tried (see below).
- **Impact:** low. Every item can still be reached by scrolling, and the case needs a short phone plus a long course name. But the "whole row visible" check from the reviewer's item 2 is not met at 375×600 with this name.
- **Test:** none added. This depends on real layout and scroll positions, which the existing `renderToStaticMarkup` tests can't reproduce. `placeMenu` itself behaves as its unit tests say.
- Screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r2/s2-empty-light-375x600.png`, `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r2/s2d-600-Synt.png`.

### Updater's list

| # | Check | Result |
| --- | --- | --- |
| 1 | File message, then offline error, at 375×600 and 375×812 | **Pass.** After two demo replies and a message with `notes.txt`: `documentElement.scrollTop` stays 0, `scrollHeight` equals the screen (600 / 812), and the header stays at y=0-60, after the offline error and after the retry. The offline line shows, and the retry sends and clears the box. |
| 2 | Tools placement with a course | **Pass except R2-1.** Nothing under the header in any case (`elementFromPoint` at the top of Add files hits Add files everywhere). In a chat at 375×600 the menu opens from y=127 to 477 with the whole Auto/Low/Medium/High row visible and tappable. 375×667, 375×812 and 1280×800, empty screen and in a chat, light and dark: whole menu visible, no scrolling inside it, no sideways scroll. |
| 3 | Flag off | **Pass.** 503, no model call, the typed text (with an accent and emoji) stays. The message reads "Orbit isn’t switched on yet, so your message wasn’t sent. To use ChatGPT, Claude, Gemini or Grok instead, tap its icon at the top of the screen on a phone, or pick it in the bar on the left on a computer." At 375×812 the only visible AI switcher is the row of icons at the top (y=12) and at 1280×800 the bar on the left (x=0, 76 px wide). Each of the four AIs opens from there and Orbit opens again. At 768×1024 (a tablet, not required) the left bar shows, which the "computer" half of the sentence covers. |
| 4 | Double click / double tap | **Pass** at both sizes. A double click and a touch double tap (two taps 120 ms apart) both end `aria-expanded="true"`. A triple click also ends open. A single tap opens, and a later single tap closes. Enter opens with focus on Add files, Escape closes and returns focus to Tools, Space opens and a second Space closes. |
| 5 | Plain file messages | **Pass.** A PNG gives "Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok." and no chip. With the upload response rewritten to `processing`, sending gives "A file is still being read. Send once it shows Ready.", no `POST /api/orbit` is made, and the typed text and chip stay. |
| 6 | File kept when choosing a course | **Pass** at 375×812 and 1280×800. The chip stays after picking a course in Orbit's sidebar, and the next `POST /api/orbit` carries both `attachmentIds` and the new course's `projectId` (200, demo reply). New chat and opening a saved chat still clear the file. Extra check: B posting with A's attachment id gets 404 `attachment_unavailable`. |
| 7 | First message in a blank chat (#151) | **Pass.** For B, after a fresh load and after New chat, at 375×812 (Send double-tapped) and 1280×800 (Enter pressed twice): exactly one `POST /api/orbit` and one demo reply each time. Switching to ChatGPT and sending its first message (fresh and after New chat) makes exactly one `POST /api/chat`, and the demo reply shows. |
| 8 | Menu labels | **Pass** at both sizes. By role: `menu "Tools"` has `menuitem "Add files …"`, the course name as plain text, `menuitem "Remove course Économie et société 🌍 — Introduction aux méthodes quantitatives débutants"`, and `group "Thinking level: Medium"` (described by "Higher thinking can take longer and use more of your allowance.") with four `menuitemradio`s, Medium checked. After choosing High the group's name reads "Thinking level: High". |

### Regression pass of round 1's passes

| Check | Result |
| --- | --- |
| Opening defaults | With `polar.app.v1=openai` a reload opens Orbit (saved value rewritten to `orbit`). Old ChatGPT chats are listed and open with their message at 375 and 1280. Signing in with no saved choice opens Orbit. |
| Offline restore | Offline before sending (empty screen and in a chat) shows the plain offline line. The text with accents and an emoji and the file chip come back, and the retry sends once with the file. |
| Incomplete answer | A stream ending without `done`: "The connection ended before Orbit finished. Refresh to check the saved answer before continuing." plus "[Incomplete answer]". A network error mid-stream: "The connection dropped before Orbit finished. Part of the answer may be saved…" plus the marker. Stop: "Stopped locally…" plus the marker. Tools and the box are disabled while busy, and Stop shows. |
| 16px and contrast | No visible Orbit text under 16 px and every measured text at 4.5:1 or more, light and dark, 375×812 and 1280×800, on the empty screen, with Tools open, with course and Tools, and with an error. As before, the gradient greeting can't be measured by my script. The Orbit graphic is 184×184. |
| No sideways scroll | `scrollWidth` 375 at every phone size and 1280 on desktop in all the Tools placement runs. |
| Signed out | `/chat` goes to `/login`. `POST /api/orbit`, `GET /api/orbit?conversationId=…` and `GET /api/conversations?provider=orbit` return 401 `not_signed_in`. |
| B against A | After A signed out and B signed in on the same browser, localStorage held only `polar.app.v1` and empty `orbit.extensions`, and B saw none of A's chats or courses. With A's ids: GET and POST to A's chat, archive and delete return 404 `not_found`, and naming A's course returns 404 `course_unavailable`. A's chat was unchanged. |

Unit tests: `components/orbit-tools.test.tsx`, `components/orbit-chat-screen.test.ts`, `components/file-chip.orbit-scroll.test.tsx` (now a normal passing test), `app/chat/start-app.test.ts`, `components/sidebar-section.chat-audit.test.tsx` and `app/design-tokens.test.ts`: 38 passed, 1 expected fail (#145's sidebar `it.fails`, unchanged).

### Not checked in round 2

- **The on-screen keyboard** and **a real screen reader**: headless Chromium has neither. Roles and names were checked through the accessibility tree.
- **Live model behaviour:** not allowed by the issue. All replies were demo replies.
- **Real phone touch timing:** the double tap used Playwright's touchscreen, not a real device.

### Test files added or changed in round 2

None.

## Round 3

**2 bugs found** (both minor: one in PR 3 scope, left over from R2-1; one pre-existing outside PR 3's diff). Tested at commit `025c26d` (includes the merge of `origin/main` `13efd4d` with PR 5), December 21, 2026.

Setup: `next dev -p 3003`, then `-p 3013` with `ORBIT_MODE_ENABLED=off` for the flag-off check, both started through the scratch `safe-env.sh` wrapper (checked in the server process: `LIVE_MODELS=off`, `WAITLIST_MODE=off`, no provider keys, Supabase `http://127.0.0.1:54321`). Accounts `orbitonly-a@example.test` and `orbitonly-b@example.test`. I added two synthetic courses for A: `Bio 101` (the short course) and `Long Word Course` with one assignment whose title is 120 characters with no spaces (`SyntheticPneumonoultramicroscopicsilicovolcanoconiosis…`). Playwright Chromium (headless), touch on at phone sizes. Demo replies only, no live model calls. Both servers were stopped afterwards. Scripts and screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr3/r3/` and `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r3/` (not committed).

### Bugs

#### R3-1. On a short phone with a course chosen, the empty screen's Tools menu still hides the thinking row (minor, in PR 3 scope; R2-1 continued)

- **Where:** empty Orbit screen, 375×600 and 375×667, with a course chosen. `components/orbit-chat.tsx` (empty screen, about line 438) and `components/orbit-tools.tsx` (`placeMenu`/`visibleArea`). Hiding the graphic moved the composer up, so there is now less room above Tools. On the empty screen the menu also has the course row with Remove, which makes it taller than in a chat (396-420 px against 348 px). Room above Tools is about 340-370 px and room below is about 150-180 px, so the menu opens upward and scrolls inside.
- **Steps:**
  1. At 375×667 (or 375×600), sign in, tap ☰ and pick `Synthetic_Biochemistry_and_Molecular_Pathways_Section_Two_Winter_Term_LongName` (or `Économie et société 🌍 — Introduction aux méthodes quantitatives débutants`).
  2. Tap Tools.
- **Expected:** the whole menu, including Auto/Low/Medium/High, is visible without scrolling inside it.
- **Actual:** the menu opens from y=64 (header bottom y=56, so nothing is under the header) but scrolls inside:

  | Size | Course | Menu content / shown | Thinking buttons bottom / menu bottom | `elementFromPoint` at the buttons' bottom edge |
  | --- | --- | --- | --- | --- |
  | 375×600 | long name | 396 / 331 px | 451 / 397 | composer (`DIV.orbit-composer`) |
  | 375×600 | Économie | 420 / 319 px | 475 / 385 | disclosure line |
  | 375×667 | long name | 396 / 365 px | 451 / 431 | High hidden, others cut |
  | 375×667 | Économie | 420 / 353 px | 475 / 419 | composer |
  | 375×600 | Bio 101 | 300 / 295 px | 355 / 361 | all four hit (5 px of padding scroll, fine) |

  In round 2 the Économie course fitted at 375×600, because the graphic pushed Tools lower and left more room above. Now it doesn't. Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r3/em-375x667-light-Synt.png` (the thinking row is cut at the menu's bottom edge).
- **Impact:** low. You can scroll inside the menu to reach the buttons. It needs a short phone, a course and the empty screen.
- **Test:** none added. It depends on real layout, which the static-markup tests can't reproduce. `placeMenu` does what its unit tests say given these measurements.

#### R3-2. On a phone, the Orbit drawer is still open after starting a chat from Courses (minor, pre-existing, not in PR 3's diff)

- **Where:** 375×812 and 375×600. `components/orbit-chat.tsx:404`: the drawer's Courses button is `onClick={onCourses}` and doesn't call `setSidebar(false)` (it is the same on `origin/main`; blame shows commit `0ed761e4`). PR 3 makes Orbit the default, so this is now the usual way into Courses on a phone.
- **Steps:**
  1. At 375×812, sign in (Orbit opens) and tap ☰ then Courses.
  2. Tap `Long Word Course`, then its assignment, then the Chats tab, then Start chat.
- **Expected:** you land on the Orbit chat with the prompt filled in and the drawer closed.
- **Actual:** the Orbit drawer is open over the chat (`Close menu` is visible) and covers the prompt you were sent to. Pressing Enter still sends, because the box behind the overlay has focus. Screenshot: `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r3/lw-launched-375x812.png`.
- **Test:** none added.

### Updater's list

| # | Check | Result |
| --- | --- | --- |
| 1 | Empty screen at 375×600 and 375×667: no course, `Bio 101`, `Économie…`, the long course | **Pass for the screen.** No large graphic in any case. The box, Tools, Send and the disclosure line are all on screen with nothing to scroll (`scrollMax` 0). For example, 375×600 with the long course: box at y=334-394, Tools and Send at 405-441, disclosure at 460-508. 375×667 with the long course: Tools at 439-475, disclosure at 494-542. `scrollWidth` 375. The small logos in the header still show. |
| 1b | Tools on that screen | **Fail with Économie and the long course (R3-1).** Pass with no course (238 px menu, no inner scroll, every thinking button hit) and with `Bio 101` at 375×667 (fits fully) and 375×600 (5 px padding scroll, all buttons hit). In every case: nothing under the header (`elementFromPoint` at the top of Add files hits Add files), focus goes to Add files, the page doesn't scroll when the menu opens (`scrollTop` stays 0), and Escape closes it and returns focus to Tools. |
| 2 | Tools in a chat at 375×600 and 375×667 (no course, `Bio 101`, `Économie…`, long course) | **Pass.** No inner scroll, the whole Auto/Low/Medium/High row hit, nothing under the header (for example, 375×600 with the long course: menu at y=127-477, header bottom 60). Escape returns focus to Tools. |
| 3 | 375×812 and 1280×800, light and dark | **Pass.** The full 184×184 graphic shows with all four logos (screenshot `e-375x812-dark-none.png`), the screen is unchanged, and the whole menu shows without inner scroll. 375×812 with the long course: graphic at y=64 (just under the header), Tools at 611-647, menu 396 px from y=205, all thinking buttons hit. 1280×800 with the long course: menu from y=157 to 555, no inner scroll. |
| 4 | Long word: Courses → item → Chats → Start chat → send | **Pass** at 375×812, 375×600 and 1280×800. The course, item and chat pages stay at `scrollWidth` 375 / 1280. After sending, `documentElement.scrollWidth` is 375 (1280 on desktop), no element goes past the right edge, and the bubble is 292 px wide (626 px on desktop) with `scrollWidth` equal to `clientWidth`. The whole title wraps and can be read (`lw-sent-375x600.png`, `lw-sent-1280x800.png`). The course line above the box wraps too. It shows the folder name cut to 80 characters, which is the saved name, not a layout problem. See R3-2 for the drawer. |

### Quick regression

| Check | Result |
| --- | --- |
| Orbit opens by default | Pass. A saved `openai` choice reloads to Orbit (and is saved back as `orbit`). Old ChatGPT chats are listed and open at 375 and 1280. |
| First message sends once | Pass. Exactly one `POST /api/orbit` after a fresh load and after New chat, at 375×812 and 1280×800. The first ChatGPT message is exactly one `POST /api/chat`. |
| Offline restore | Pass. The offline line shows. The text (with an accent and emoji) and the file chip are kept, and the retry sends once with `attachmentIds`. Busy: Tools and the box are disabled and Stop shows; after Stop you see the "Stopped locally…" line and the incomplete marker. |
| File error doesn't scroll page | Pass at 375×600 and 375×812. `documentElement.scrollTop` stays 0 and the header stays at y=0-60 after the file message, after the offline error and after the retry. |
| Double tap Tools | Pass at 375×812 and 1280×800. Double click and double tap end open, and a later tap closes. Enter opens with focus on Add files, Escape closes and returns focus to Tools, Space toggles. |
| Flag off | Pass (3013, `ORBIT_MODE_ENABLED=off`). 503 with the same sentence as round 2, and the text stays. At 375×812 the visible switcher is the row of icons at the top, and at 1280×800 it is the bar on the left. All four AIs open. |
| 16 px and contrast | Pass. No visible Orbit text is under 16 px and nothing measured is under 4.5:1, light and dark, at 375×812 and 1280×800 (empty, Tools open, course with Tools, error). The gradient greeting still can't be measured by the script (it reports 1.00, as before). Graphic 184×184. |
| Signed out | Pass. `/chat` goes to `/login`. `POST /api/orbit`, `GET /api/orbit?conversationId=…` and `GET /api/conversations?provider=orbit` return 401 `not_signed_in`. |
| B against A | Pass. With A's ids, B gets 404 `not_found` for GET and POST of A's chat, archive and delete, and 404 `course_unavailable` for A's course. A's chat is unchanged. After A signed out, localStorage held only `polar.app.v1=orbit`. |

Unit tests: `components/orbit-tools.test.tsx`, `components/orbit-chat-screen.test.ts`, `components/file-chip.orbit-scroll.test.tsx`, `app/chat/start-app.test.ts`, `components/sidebar-section.chat-audit.test.tsx` and `app/design-tokens.test.ts`: 39 passed, 1 expected fail (#145's sidebar `it.fails`, unchanged).

### Not checked in round 3

- **The on-screen keyboard, a real screen reader and real touch timing:** headless Chromium has none of them.
- **Live model behaviour:** not allowed by the issue. All replies were demo replies.
- **Tablet size (768×1024):** dropped from the flag-off run this round.

### Test files added or changed in round 3

None.

## Round 4

**1 bug found** (minor, pre-existing, not in PR 3's diff). Both round 3 bugs are fixed. Tested at commit `828964c` (includes the merge `b08741f` of `origin/main` `99deaa8` with PR 4a), December 21, 2026.

Setup: `next dev -p 3003` started through the scratch `safe-env.sh` wrapper (`LIVE_MODELS=off`, `WAITLIST_MODE=off`, no provider keys, local Supabase `http://127.0.0.1:54321`). Accounts `orbitonly-a@example.test` and `orbitonly-b@example.test`, with the courses from round 3 (`Bio 101`, `Économie et société 🌍 — Introduction aux méthodes quantitatives débutants`, `Synthetic_Biochemistry_and_Molecular_Pathways_Section_Two_Winter_Term_LongName`, `Long Word Course`). Playwright Chromium (headless), touch on at phone sizes. Demo replies only, no live model calls. The flag-off server (3013) was not run this round. The server was stopped afterwards. Scripts and screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr3/r4/` and `/tmp/claude-0/s/782726663303/scratchpad/pr3/shots/r4/` (not committed).

### Bugs

#### R4-1. On a phone, keyboard Tab goes into the closed Orbit drawer (minor, pre-existing, not in PR 3's diff)

- **Where:** 375×812 (any phone width below `md`). `components/orbit-chat.tsx:391`: the closed drawer is only moved off screen with `-translate-x-full`. It has no `inert` (or `hidden`), so its buttons stay in the tab order. The same line is on `origin/main` (line 371).
- **Steps:**
  1. At 375×812, sign in (Orbit opens) and leave the drawer closed.
  2. Press Tab from the top of the page.
- **Expected:** focus goes to ☰, the AI icons, the message box and Tools.
- **Actual:** the first 14 Tab presses land on drawer controls you can't see: `Close menu` at x=-44, then `New chat`, `Archived chats`, `Courses`, `Bio 101` and the chat rows, all at x=-255 to -276. A keyboard or switch user sees no focus ring until they get past every course and chat in the list.
- **Test:** none added (needs real layout). Also explains why Playwright's `isVisible()` reported `Close menu` as visible after a launch: it is in the off-screen drawer, not on screen (see check 3).

### Retest list

| # | Check | Result |
| --- | --- | --- |
| 1 | Tools at 375×600 and 375×667, light and dark, empty screen and in a chat, no course / `Économie…` / long course | **Pass (R3-1 fixed).** Every case: `scrollHeight` equals `clientHeight` (236 px with no course, 284 px with a course on the empty screen), nothing under the header (header bottom 56, menu top 95-145), `elementFromPoint` hits the top of Add files and the bottom edge of each of Auto/Low/Medium/High, opening puts focus on Add files, Escape closes and returns focus to Tools, `scrollTop` stays 0. For example 375×600 with the long course: menu y=111-397, thinking row bottom 386. In a chat the menu is 236 px (y=239-477 at 375×600, 306-544 at 375×667). |
| 1b | Menu wording | **Pass.** The menu reads "Add files / Remove course / Thinking level…/ Auto / Low / Medium / High". The course name is not visible text in the menu; it is only in the item's label (`Remove course Économie et société 🌍 — …`). The item is one line, 48 px tall. The name still shows in the course line above the box (for example y=208 at 375×600). |
| 1c | Remove, outside click, saved chat | **Pass** at 375×600, 375×667, 375×812 and 1280×800 with both courses. Outside click closes the menu. Remove course clears the course line, closes the menu and puts focus on Tools; reopening shows no course item. After sending, the saved chat's menu has no course item (236 px). |
| 2 | 375×812 and 1280×800, light and dark | **Pass, unchanged apart from the shorter menu.** The 184×184 graphic shows. With the long course the menu is 284 px (375×812: y=317-603; 1280×800: y=269-555), with no inner scroll and every thinking button hit. Without a course: 236 px. |
| 3 | Drawer: ☰ → Courses → `Long Word Course` → item → Chats → Start chat | **Pass (R3-2 fixed)** at 375×812 and 375×600. You land on the Orbit chat with the prompt filled in. The drawer is closed: its `Close menu` button is at x=-44 (drawer at x=-288), nothing covers the box, `elementFromPoint` at the box's centre hits the textarea and a tap focuses it (screenshot `lw-launched-375x812.png`). Sending works, `scrollWidth` 375, bubble 292 px. 1280×800 unchanged (no drawer, `scrollWidth` 1280, bubble 626 px). |
| 4 | PR 4a: Courses and calendar from Orbit and back | **Pass** at 375×812 and 1280×800. ☰ → Courses opens the hub (on phone through "Open course navigation"), Calendar shows "Your calendar" with New event, Today, Day/Week/Month/Agenda, `scrollWidth` 375 / 1280. "Back to chat" returns to the Orbit box at `/`. No page errors. |

### Quick regression

| Check | Result |
| --- | --- |
| Orbit opens by default | Pass. A saved `openai` choice reloads to Orbit (saved back as `orbit`). Old ChatGPT chats are listed and open at 375 and 1280. |
| First message sends once | Pass. One `POST /api/orbit` after a fresh load and after New chat, at 375×812 and 1280×800. The first ChatGPT message is one `POST /api/chat`. |
| Offline restore | Pass. The offline line shows, the text (`Synthetic offline question é 🌍`) and the file chip are kept, and the retry sends once with `attachmentIds`. Busy: Tools and the box are disabled and Stop shows; after Stop the "Stopped locally…" line and the incomplete marker show. |
| File error doesn't scroll page | Pass at 375×600 and 375×812. `scrollTop` stays 0 and the header stays at y=0-60 after the file message, the offline error and the retry. |
| 16 px and contrast | Pass. No visible Orbit text under 16 px and nothing measured under 4.5:1, light and dark, at 375×812 and 1280×800 (empty, Tools open, course with Tools, error). The gradient greeting still reads 1.00 in the script, as before. Graphic 184×184. |
| Signed out | Pass. `/chat` goes to `/login`. `POST /api/orbit`, `GET /api/orbit?conversationId=…` and `GET /api/conversations?provider=orbit` return 401 `not_signed_in`. |
| B against A | Pass. With A's ids, B gets 404 `not_found` for GET and POST of A's chat, archive and delete, and 404 `course_unavailable` for A's course. A's chat is unchanged. After A signed out, localStorage held only `polar.app.v1=orbit`. |

### Not checked in round 4

- **Flag off (`ORBIT_MODE_ENABLED=off`):** not rerun; this round's code changes don't touch it.
- **The on-screen keyboard, a real screen reader and real touch timing:** headless Chromium has none of them.
- **Live model behaviour:** not allowed by the issue. All replies were demo replies.

### Test files added or changed in round 4

None.
