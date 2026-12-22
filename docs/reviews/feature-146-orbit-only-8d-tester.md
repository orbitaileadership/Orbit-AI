# Student-tester report: feature/146-orbit-only-8d (#146 PR 8d), round 1

Part of #146. Tested December 21, 2026 at `9cba619`. Dev server on port 3048 with a fresh local Supabase, `LIVE_MODELS=off` and demo replies only. No paid or live calls. Two synthetic accounts (`student8da@example.test`, `student8db@example.test`) with synthetic courses ("BIOL 1001 Test" with section "Week 1", "CHEM 1301 Test", "PSYC 1000 Other" for B), a standalone folder "Study notes", and seeded Orbit chats. One of them is a 130-message chat with a created-image row and a partial answer. The browser was headless Chrome driven by Playwright at 375×812 and 1280×800, in light and dark. Harnesses, screenshots, exports and the synthetic import file are in `/tmp/claude-0/s/782726663303/scratchpad/pr8d-r1/` and are not committed.

**3 bugs found** (2 major, 1 minor).

## Bugs

### 1. Phone: the Export menu opens off the left edge of the screen (major)

- **Where:** open Orbit chat header, 375×812, light and dark. `components/orbit-chat.tsx`, the phone `ExportMenu compact touch align="right"` (around line 1254). The menu is right-aligned to a button that sits near the left edge.
- **Steps:**
  1. On a phone, open the menu (☰) and open any chat with an answer.
  2. Tap the download icon (Export) at the top left.
- **Expected:** the three options ("Whole chat as Markdown", "…as text", "…as Word (.docx)") show fully on screen.
- **Actual:** the menu box is at x = −109 and is 198px wide, so 109px of it is off screen. The labels read "s", "s text" and "s Word" (screenshot `shots/phone-export-open-light.png`). The options still work if tapped blind, but a student can't tell which is which.
- **Test:** none (layout only; there is no DOM test environment).

### 2. Phone: an open Orbit chat scrolls sideways; the Grok icon is cut off (major)

- **Where:** open Orbit chat header at 375×812, light and dark. Same header row (`components/orbit-chat.tsx` around lines 1251–1262).
- **Steps:**
  1. On a phone, open any Orbit chat that has an answer, so Export shows.
  2. Look at the top right, or swipe sideways.
- **Expected:** no horizontal scrolling, and every app icon is fully visible.
- **Actual:** `document.documentElement.scrollWidth` is 396 against a 375 viewport. The header's last control (Grok, 32px) ends at x = 396 and is cut in half (`shots/phone-header-light.png`). A new chat with no Export button is 375/375. Without the 44px Export button and its gap the row would end at about 348, so the new Export button is what pushes it over. Desktop is 1280/1280 in both themes.
- **Test:** none (layout only).

### 3. Course-chat rename: Escape doesn't cancel, and the next click saves the abandoned name (minor)

- **Where:** Orbit sidebar → Courses → a chat's "⋯" → Rename, 1280×800 and 375×812. `components/course-chat-tree.tsx:19`: the rename box handles Enter but not Escape. Under "Chats", Orbit's own box handles Escape (`components/orbit-chat.tsx`, the `renaming===c.id` input).
- **Steps:**
  1. Under Courses → BIOL 1001 Test, open "⋯" on "Cell biology notes" and choose Rename.
  2. Type "Cell bio ESC test" and press Escape.
  3. Click anywhere else on the page.
- **Expected:** Escape closes the box, the old name stays, and focus goes back to the row (this is what happens under "Chats").
- **Actual:** after Escape the box stays open with the typed text and keeps focus. The click then saves "Cell bio ESC test" (it persisted after a reload).
- **Test added:** `components/course-chat-tree-rename.test.tsx` fails on this commit: `expected false to be true` (nothing cancelled the rename on Escape). It accepts any reasonable fix: a cancel callback, putting the old name back, or committing the unchanged name.

## Smaller observations (not counted as bugs; the feature session decides)

- **Offline save to course** says "Couldn't save some files. Try again." even when every file failed for lack of a connection. That matches checklist item 5's wording, but rename, move, archive and delete each get a "Check your connection" version and this one doesn't.
- **Errors under the chat stay on screen.** After an offline export failed ("Couldn't make that file. Try again."), the line stayed after later actions succeeded, until another chat was opened.
- **Ctrl+K over another dialog.** With Archived chats open, Ctrl+K opens Search chats on top, so two dialogs are open. Each Escape closes one and the page is never frozen. One press still opens one dialog.
- **After choosing a chat in Search chats with Enter, focus goes to `<body>`**, not to the message box. The four chats do the same today (checked in ChatGPT), so this isn't new.
- **The row menu ignores arrow keys** (Tab works). This comes from the shared `ChatRowMenu` and is the same in the four chats.
- **The "Put them in" select** in Settings → Import is about 30px tall. It isn't in item 17's 44px list.
- **Importing a ChatGPT export from Orbit** still defaults to "ChatGPT", so the student has to pick Orbit. This follows decision "default stays as today".
- **Moving a chat into a standalone folder** shows "Study notes · Text from this course goes to the AIs that answer." in the course line. That is the same line that reopening the chat shows, so it's consistent, but the folder is called a course.

## What passed

| # | Check | Phone 375×812 | Desktop 1280×800 | Notes |
|---|---|---|---|---|
| 1 | Rename from the row menu (Chats) | pass | pass | Enter, click away and Escape (Chats) work; empty name changes nothing; 200 typed characters are cut to 120 (`maxLength`); accents and emoji kept; reload keeps the name; focus returns to the row (Enter, Escape) or the options button (course tree). Phone rename box is 16px, so no zoom |
| 1 | Rename (course tree) | pass except bug 3 | pass except bug 3 | Enter and click away save; Escape is bug 3 |
| 2 | Move into course, section, folder, out | pass | pass | Menu lists BIOL, "BIOL 1001 Test · Week 1", CHEM, Study notes (no other student's course), and "Remove from folder" when in one. The tree updates without a reload. The open chat's course line changes at once (course → section keeps the course name → folder → CHEM → none). After a reload everything is where it was moved |
| 2 | Course-only chat moved out of its course | pass | pass | The "My course material only" chip stays, the draft is kept, and sending shows "Only my course material needs a course. Turn it off in Tools, or open a chat in a course." No crash |
| 3 | Search chats (sidebar, drawer, Ctrl+K) | pass | pass | Typing filters (course chats included, archived chats excluded), "No chats match “zzzz-nothing”." shows, arrows and Enter open the match (phone: the drawer closes), Escape closes and focus returns to the "Search chats" entry or the message box |
| 4 | Ctrl+K freeze bug | n/a | pass | In Orbit, Ctrl+K opens exactly one visible dialog (640×399) and the page stays clickable after Escape. Pressing it twice toggles, three times in a row leaves one dialog. Ctrl+Shift+O starts a new Orbit chat and the hidden ChatGPT screen keeps its open chat. In ChatGPT, Ctrl+K opens ChatGPT's dialog once and again closes it. The ChatGPT draft clears on any app switch, with or without the shortcut (behaviour before 8d) |
| 5 | Save file to course | pass | pass | "Save file to BIOL 1001 Test" (1 file) and "Save 2 files to BIOL 1001 Test" (one accented and emoji name). A double-click sends 2 PATCHes for 2 files (no duplicates). The confirmation reads "Saved to BIOL 1001 Test. Every chat in this course can use them." (and "…it." for one file), then the button goes away and stays gone after reopening. `GET /api/files?projectId=` and the database show all three files in the course. A new chat outside a course has no button. The 44px target was measured |
| 6 | Export Markdown, text, Word | pass | pass except bug 1 | All 130 messages are in each format (128 `MSG-` lines, plus "[Image]" and the partial answer). The image is "[Image]" with no URL or storage path. The partial answer is followed by "_[Incomplete answer]_" (text: "[Incomplete answer]"). The Word document text has no URL and no "secret". Each AI is named ("Claude Sonnet 5.5"; the image author is "AI"). Export is disabled while a turn runs (sampled every frame: disabled from about 113 to 518 ms). Focus returns to Export after a choice or Escape. File names come from the title (`long-revision-chat-kb.txt`) |
| 7 | Archive and restore; delete | pass | pass | A row Archive of a chat that isn't open keeps the open chat. The status says "Chat archived. You can restore it anytime from Archived chats." Delete confirms with "Delete “Random question”? Its messages are deleted too. This can’t be undone."; Cancel sent no request, OK sent DELETE. Archiving the open chat shows a new chat. Restore from Archived chats brings it back to the list |
| 8 | Import a ChatGPT export into Orbit | pass | pass | "Put them in" lists ChatGPT, Claude, Gemini, Grok, Orbit. Status: "Imported 2 chats into Orbit. They're in its chat list." Both chats appear without a reload, open as plain answers (no vote panel), and a demo send continues the chat. A second import says "Imported 0 chats into Orbit (2 already imported, skipped)." The imported chats are not in ChatGPT's list. Rows are `provider=openai, orbit_mode=true, model_id=openai-default` |
| 9 | Signed out (cookies cleared while the tab was open) | — | pass | Rename, Save file, Export, row Archive, header Archive, header Delete and Move each show "Please sign in again." |
| 9 | Offline | — | pass | Rename: "Couldn't rename the chat. Check your connection and try again." (old name restored, and retrying online works). Move: "Couldn't move the chat. Check your connection and try again." Save: see observations. Export: "Couldn't make that file. Try again." |
| 10 | Another student's chat (B using A's IDs through the API) | — | pass | GET, rename, move to B's course, remove from course, archive, DELETE and `/api/orbit?conversationId=` all return 404 `not_found`. B moving B's own chat into A's course returns 404. Import with a spoofed `user_id` gets 400. A's row is unchanged in the database. Signed-out GET, PATCH, DELETE, import, files PATCH and the list all return 401 `not_signed_in` |
| 11 | 44px targets | pass | pass | Row "⋯" 44×44 (tree and Chats); menu items 44 tall (Move is 64, wrapped); Search chats 264×44; Export 44×44 (phone) and 92×44 (desktop); export options 44 or more; Save file 44; header Archive 78×44; Delete 44×44 |
| 11 | Keyboard-only (desktop) | pass | pass | Tab reaches Search chats, row "⋯" (visible on focus), Rename (Enter opens the box, then focus goes back to the row), Export (Tab to an option, Enter downloads, focus back on Export) and Archive chat. Escape returns focus to the opener |
| 11 | Contrast | pass | pass | Light: Search chats 18.6, "Ctrl K" 8.8, Export and Archive 9.3, menu items 17.4, export hint 5.9, Save file and the saved line 9.3, "No chats match" 5.9. Dark: 18.0, 9.4, 10.0, 16.3, 6.6, 10.0, 6.6 |
| 11 | No sideways scroll | fail (bug 2) | pass | Phone new chat 375/375; phone open chat 396/375 |
| 11 | Row menu in the phone drawer | pass | — | It opens inside the drawer, fully visible, upward from the bottom rows (light and dark) |
| 12 | Four AI chats regression (ChatGPT) | — | pass | Row menu unchanged (28px button, "Move to folder"), rename saved, Ctrl+K search and Enter, Export shown, row Archive (appears in the archived list), `POST /api/import` with `provider: "openai"` still imports into ChatGPT, and an unknown provider gets 400 |

## Not checked, and why

- **Real phone hardware and iOS Safari:** I used headless Chrome at 375×812, not a device, so I checked no touch gestures or real-device zoom.
- **The real "sign out in another tab" flow:** I simulated signing out by clearing the session cookies while the tab stayed open (every request then returns 401). I didn't use the account menu's Sign out.
- **Course retrieval from another chat:** in demo mode, a course-only send in another course chat didn't quote the saved file. The files are in the course (API and database), but retrieval quality needs live models, so I skipped it.
- **Claude-format import into Orbit:** only the ChatGPT format was tried in the UI. The route was also checked directly.
- **Gemini, Claude and Grok four-chat apps:** only ChatGPT was checked for regression.
- **Opening the Word file in Word:** I unzipped the .docx and checked the XML and text, but didn't open it in Microsoft Word.
- **Screen reader output:** I checked labels in the accessibility tree, not with a real screen reader.

## Test files added

- `components/course-chat-tree-rename.test.tsx`: fails on `9cba619` because of bug 3. `npm run typecheck` and eslint on the file pass.

# Round 2 (retest after fix round 1)

Part of #146. Tested December 21–22, 2026 at `788958a` (fix round 1, after merging main). Same setup as round 1: dev server on port 3048, local Supabase, `LIVE_MODELS=off`, demo replies only, no paid or live calls, the same synthetic accounts (`student8da@example.test`, `student8db@example.test`). New synthetic data: a ChatGPT chat "CG tree chat" moved into "BIOL 1001 Test", an Orbit import "R2 import: Meiosis" (and its Café twin), and two "R2 delete me" chats. Headless Chrome via Playwright. Harnesses, screenshots and exports are in `/tmp/claude-0/s/782726663303/scratchpad/pr8d-r2/` and are not committed.

**1 bug found** (minor). Round 1's three bugs are fixed.

## Bugs

### 1. 320px-wide phone: an open Orbit chat still scrolls sideways (minor)

- **Where:** open Orbit chat header at 320×640 (iPhone SE first generation, small Android phones). `components/orbit-chat.tsx`, header actions row (around lines 1257–1273).
- **Steps:**
  1. Set the window to 320 wide, sign in, open the menu (☰) and open any chat with an answer ("Long revision chat (kb)" or "Imported: Café essay ✍️").
  2. Look at the top right.
- **Expected:** no sideways scrolling, every app icon visible.
- **Actual:** `scrollWidth` is 352 against 320. The Grok icon sits at x = 320..352, fully off screen (`shots/hdr-320.png`). A new chat is 320/320. At 375 everything fits (below). On `main` the same open-chat header would already end at about x = 338 (16 + 26 + 8 + text Archive + 4 + 36 + 4 + 168), so this was over 320 before this PR as well. The Export button adds about 14px more.
- **Test:** none (layout only).

## Round 1 bugs, re-checked

| Round 1 bug | Result | Evidence |
|---|---|---|
| 1. Phone Export menu off the left edge | **fixed** | 375×812 light and dark: menu x = 57..265 inside 375. Labels read "Whole chat as Markdown / Questions, answers, equations and sources", "Whole chat as text", "Whole chat as Word (.docx)", no clipping (each item scrollWidth = clientWidth). Same at 375×600 and with a 120-character title and a course chat ("Week 1 lab", dark). At 320 the menu is at 46..254, also on screen. `shots/exp-*.png` |
| 2. Phone open chat scrolls sideways, Grok cut | **fixed at 375** | 375×812 light and dark, 375×600, long title, course chat: `scrollWidth` 375/375, also with the Export menu open. Grok at 331..363. Export, Archive and Delete each 44×44. Archive is an icon with accessible name and tooltip "Archive chat". Still over at 320 (bug 1 above) |
| 3. Course-tree rename: Escape didn't cancel | **fixed** | Orbit and ChatGPT, 1280×800 and 375×812: Escape closes the box, the old name stays, no PATCH sent, a later click saves nothing, and after a reload the old name is still there. Escape on an untouched box sends nothing. Focus goes to the row (Orbit: the row's "Options for …" button; ChatGPT: the chat's own button). Enter saves (accents and emoji kept) and click-away saves. The box is 16px in both apps. `components/course-chat-tree-rename.test.tsx` passes |

## Other fix-round items

| Item | Result | Notes |
|---|---|---|
| Desktop header | pass | 1280×800 light and dark: `scrollWidth` 1280. Export 92×44, Archive shows the text "Archive chat" (114×44), Delete 44×44. The Export menu opens right-aligned (menu right edge 1098 = button right edge 1098) |
| Search skips chats in an archived course | pass | Moved "Imported: Mitosis basics" into CHEM 1301 Test and archived the course: desktop and phone search for "mitosis" say "No chats match “mitosis”."; "week" still lists the active course's chats. After restoring the course the chat is found again |
| Offline save to course | pass | "Couldn't save some files. Check your connection and try again." A retry online says "Saved to BIOL 1001 Test. Every chat in this course can use it." and the error is gone |
| Export error clears | pass | The offline "Couldn't make that file. Try again." goes away after a later successful export, after renaming another chat, and after moving another chat. A send error ("You’re offline or the connection dropped. Your message wasn’t sent. Try again.") stays after a later successful rename, as intended |

## Round 1 passes, quick regression

All still pass: rename in Chats (Enter saves "R2 Meiosis renamé 🧬", focus back on the row, Escape keeps the name); move into "BIOL 1001 Test · Week 1" and back out with "Remove from folder" (targets: BIOL, BIOL · Week 1, CHEM, Study notes); Ctrl+K opens one dialog, typing and Enter opens the chat and closes it; export of the 130-message chat in Markdown, text and Word (128 `MSG-` lines, "[Image]", "Incomplete answer", no URL, focus back on Export); row Archive keeps the open chat and the chat is in the archived list; header Archive of the open chat; header Delete (Cancel keeps it, OK deletes) and row Delete, both with "Delete “R2 delete me”? Its messages are deleted too. This can’t be undone."; import into Orbit ("Imported 2 chats into Orbit. They're in its chat list.", opens, a demo send continues, re-import says "Imported 0 chats into Orbit (2 already imported, skipped)."); cookies cleared in the open tab: export, rename (old name comes back) and header Archive say "Please sign in again."; signed out `/chat` redirects to `/login` and no chat data shows; student B with A's IDs gets 404 `not_found` on GET, rename, move, archive, DELETE and `/api/orbit?conversationId=`, B moving its own chat into A's course is 404, a spoofed `user_id` import is 400, and every signed-out API call is 401 `not_signed_in`. `npx vitest run components/course-chat-tree-rename.test.tsx components/orbit-chat-manage.test.tsx`: 27 pass.

## Observations (not counted)

- **ChatGPT course-tree rename with Enter leaves focus on `<body>`** (Orbit puts it on the row's options button). Escape now returns focus in both apps. The four chats' Enter path isn't changed by this PR, so this predates it.
- The phone import harness from round 1 could not reach the account menu at 375 (a harness problem, not checked further). Import was re-checked on desktop only.

## Not checked, and why

- Real phone hardware and iOS Safari zoom (headless Chrome only; the 16px box was measured, not tried on iOS).
- Keyboard-only pass beyond Escape, Enter and focus return (round 1's full pass wasn't repeated).
- Screen reader output (labels read from the accessibility tree only).
- Live models (not allowed; demo replies only).

## Test files added or changed in round 2

None.

# Round 3 (retest after fix round 2)

Part of #146. Tested December 22, 2026 at `e082b20` (fix round 2). Same setup: dev server on port 3048, local Supabase, `LIVE_MODELS=off`, demo replies only, no paid or live calls, synthetic accounts `student8da@example.test` and `student8db@example.test`. New synthetic data: "R3 import: Meiosis", "R3 delete me", "R3 phone delete" (seeded through `/api/import`), an import file with "R3 file import: Osmosis", and small `r3-*.txt` files in "Cell biology – week 2". Headless Chrome via Playwright. Harnesses, screenshots and exports are in `/tmp/claude-0/s/782726663303/scratchpad/pr8d-r3/` and are not committed.

**No bugs found.** Round 2's bug (320px sideways scroll) is fixed.

## Round 2 bug and fix round 2, re-checked

| Check | Result | Evidence |
|---|---|---|
| 320×640, open chat, light and dark | **pass** | `scrollWidth` 320/320 for "Long revision chat (kb)", a 120-character title and the course chat "Week 1 lab". Header 100px tall: Export 172..216, Archive 218..262, Delete 264..308 (each 44×44) on line 1; the five app icons on line 2, right-aligned, Orbit 140..172 to Grok 276..308 (32×32). Every button's centre hit-tests to itself. Tapping ChatGPT and Grok on line 2 switches app. `shots/hdr-*-320x640-*.png` |
| 320 Export menu | **pass** | Menu 8..216 (inside 320), opens downward over the icon line. Items read "Whole chat as Markdown / Questions, answers, equations and sources", "Whole chat as text", "Whole chat as Word (.docx)", no clipping (scrollWidth = clientWidth), dark text on light and light on dark. `scrollWidth` stays 320 with it open. Escape closes it and focus is on Export; choosing "as text" downloads the file and focus is on Export. Same for the long title and course chat |
| 359×640, light and dark | **pass** | Wrapped like 320: `scrollWidth` 359/359, Export 211..255, Grok 315..347 on line 2, menu 47..255; Escape and a choice both return focus to Export. Long title and course chat the same |
| 360 and 375 | **pass** | One row as in round 2: 360×640 `scrollWidth` 360, header 64px, Export 46..90, Grok 320..352, menu 46..254. 375×812 `scrollWidth` 375, Export 57..101, Grok 331..363, menu 57..265; also for "Week 1 lab". Focus returns to Export |
| 1280×800, light and dark | **pass, unchanged** | `scrollWidth` 1280, header 64px; Export 92×44, "Archive chat" text button 114×44, Delete 44×44; the menu opens right-aligned 890..1098 |
| New chat at 320 | **pass** | 56px header on one row, `scrollWidth` 320 |
| Upload error, then save to course | **pass** | 1280×800 and 375×812: an upload that fails (POST `/api/files` answered 500) shows "We couldn't process that file. Try again, or upload it as PDF."; a later successful "Save file to BIOL 1001 Test" says "Saved to BIOL 1001 Test. Every chat in this course can use it." and the upload error stays (the Save button count dropped, so the save really happened) |
| Offline save, then online save | **pass** | 1280×800 and 375×812: offline "Couldn't save some files. Check your connection and try again."; the same Save online shows the saved note and the error is gone |

## Quick regression

All pass. Rename in Chats (Enter saves "R3 Meiosis renamé 🧬", focus back on the row; Escape keeps the name and a later click saves nothing); move into "BIOL 1001 Test · Week 1" and back out (four targets listed); Ctrl+K opens one dialog, "meiosis" finds the chat, Enter opens it and closes the dialog; search at 320 ("lab" finds "Week 1 lab", no sideways scroll); export of the 130-message chat as Markdown, text and Word (128 `MSG-` lines, "[Image]", "Incomplete answer", no URL, focus back on Export); row Archive (open chat kept, chat in the archived list) and header Archive at 320 (in the archived list, no sideways scroll); header Delete at 1280 (Cancel keeps it, OK deletes) and at 320 (confirm text "Delete “R3 phone delete”? Its messages are deleted too. This can’t be undone.", gone from the list); import of a ChatGPT file into Orbit ("Imported 2 chats into Orbit. They're in its chat list.", shown without a reload, opens and takes a demo reply; a second import says "Imported 0 chats into Orbit (2 already imported, skipped)."). Account B with A's chat and course ids: GET, rename, move, archive, delete, Orbit open and moving B's own chat into A's course all 404 `not_found`; a spoofed `user_id` on import 400. Signed out: GET, PATCH, DELETE, list, import and files PATCH all 401 `not_signed_in`; `/chat` redirects to `/login`; `/` shows the public page with no chat titles. `components/orbit-chat-manage.test.tsx` and `components/course-chat-tree-rename.test.tsx` pass (28 tests).

## Observations (not counted)

- **The ChatGPT app's open-chat header scrolls sideways at 320** (`scrollWidth` 330, the Grok icon partly off screen, `shots/tap-ChatGPT.png`). That header is in the four chats, which this PR doesn't change; seen while checking that the Orbit header's app icons are tappable.
- A file named `r3-bad.exe` (text content, `application/x-msdownload`) was accepted and showed "Ready". Upload type checks are outside this PR (7a); I used a forced 500 for the failing-upload check instead.

## Not checked, and why

- Real phone hardware and iOS Safari (headless Chrome only).
- Screen reader output (labels from the accessibility tree only).
- Live models (not allowed; demo replies only).

## Test files added or changed in round 3

None.
