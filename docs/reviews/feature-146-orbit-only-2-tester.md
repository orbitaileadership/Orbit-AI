# Tester report: feature/146-orbit-only-2 (#146 PR 2)

**12 bugs found** (3 major, 9 minor). No blocker. The Orbit graphic passes every check.

Code at `0945390`, local dev server on port 3047, local Supabase (`http://127.0.0.1:54321`), `LIVE_MODELS=off`, two synthetic accounts. Headless Chrome ran a script over every rendered text node (computed `font-size` times zoom and transform, contrast, clipping, overlap, off-screen controls). Sizes: 375×812 and 1280×800, light and dark unless a row says otherwise.

"Before this PR" below means checked against `origin/main` source, or by putting the old text sizes back in the browser. `main` itself was not run.

## Bugs

### 1. Major: the Gemini message box is 38px wide on a phone
- Where: Gemini chat with messages, 375×812. `config/themes.ts:79` (`inlineComposer`) puts the model menu, mic, voice and send on the same row as the text box.
- Steps: 1. Open a Gemini chat on a phone. 2. Type "Explain how hash tables handle collisions with chaining".
- Expected: a box you can read your message in. ChatGPT, Claude and Grok give 323px.
- Actual: words break after about 5 letters ("chain / ing"), and the placeholder shows only "Ask" with the second line cut off.
- Before this PR: also bad (47px with the old text sizes). The bigger text made it worse.

### 2. Major: saved flashcard quizzes are unreadable on a phone
- Where: course, Quiz, Saved quizzes, 375×812. `components/course-workspace-revamp.css:52-56`, `components/course-quiz.tsx:126-130`.
- Steps: 1. Open a course, Quiz. 2. Start a Flashcards set. 3. Go back to Quiz.
- Expected: the section name and type.
- Actual: "A…" and "Fl…" in 28px, squeezed by Export and Open. `flex-wrap` is set but never wraps, because the text column may shrink to nothing (`min-w-0 flex-1`).
- Before this PR: already cut (about 39px at 14px text), now worse.

### 3. Major: course badge letters are under 16px
Measured from `components/course-ui.tsx:24` (`fontSize: size * 0.38`):

| Place | Badge | Letters | 16px? |
|---|---|---|---|
| Course sidebar, "Your courses", every course screen (phone: in the opened menu) | 24px | **9.12px** | No |
| All courses, Archived courses list | 32px | **12.16px** | No |
| Course cards | 44px | 16.72px | Yes |
| Course page heading | 56px | 21.28px | Yes |

The checklist (item 8) lists these as allowed because they are `aria-hidden` with the name beside them, so the guard test passes. The session's instruction for this round is that they must meet the minimum.

### 4. Minor: the Orbit message box shows almost no focus
- Where: Orbit chat, both modes, all sizes. `app/globals.css:490`.
- Steps: 1. Open Orbit chat. 2. Press Tab until the message box is focused.
- Expected: the blue 4px ring the CSS asks for, at least 3:1 (checklist item 5).
- Actual: computed `box-shadow` is `none`. `--elev-composer` is `none`, so `none, 0 0 0 4px …` is invalid and dropped. Only a grey border is left (`#b0b0b0` in light, about 2:1) plus the text cursor.
- The Settings search box has the same weak grey border only (`components/settings-dialog.tsx:247`).
- Before this PR: same.

### 5. Minor: a failed send shows no visible message on a short phone
- Where: empty Orbit chat, 375×600.
- Steps: 1. Type a question. 2. Go offline. 3. Press Send.
- Expected: a clear message you can see.
- Actual: the error is below the starter buttons, off screen, so nothing seems to happen. Its text is the raw "Failed to fetch". The typed message is kept, and Send works again once online. Before this PR: same placement and text.

### 6. Minor: file type letters are 9.6px
- Where: course section resources, file tile ("txt", "pdf"). `components/file-tile.tsx:8`. Decorative and allowed by checklist item 8, but the same kind of text as bug 3.

### 7. Minor: some placeholder and code text is under 4.5:1 in the Orbit look
| Text | Mode | Contrast |
|---|---|---|
| "Search courses", "Search sections", "Search section resources" | light | 3.69 |
| Feedback form placeholders | light | 3.69 |
| New event "https://…", short answer "Write your answer here…" | light | 3.74 |
| Code comments in Orbit answers (`.hljs-comment`) | light | 4.28 |
| Step numbers in diagrams (white on `--viz-1`) | dark / light | 3.64 / 4.42 |

The placeholders use the browser default (half-strength ink), not a token.

### 8. Minor: "Archive chat" wraps to two lines in the phone header
- Where: any Orbit chat with messages, 375px. It makes the header taller and uneven. Caused by the larger text.

### 9. Minor: phone month view shows two letters per event
- Where: Calendar, Month, 375×812. Events read "As…", "La…", "Mi…". They are 16px and nothing overlaps, and Agenda shows more of the title.

### 10. Minor: the course dashboard has very tall empty boxes
- Where: Courses, Dashboard. With 0 overdue items, the Overdue box is 611px tall on a phone and 500px on desktop, because all rows match the tallest (`grid-auto-rows:1fr`, `course-workspace-revamp.css:19`). On a phone it fills the first screen. The rule existed before; larger text stretches it. Could wait for PR 3-5.

### 11. Minor: the chat "…" menu is cut off (not caused by this PR)
- Where: ChatGPT sidebar, desktop, with few chats. The Rename, Archive and Delete menu opens under the row and is hidden by `overflow-hidden` (`components/sidebar-section.tsx:41`), so it can't be seen. That file is unchanged here.

### 12. Minor: account button starts below the screen on short windows
- Where: 1280×500, left rail. The rail is 548px tall, so the page scrolls 48px to reach Account. Fine at 560px and taller.

## Orbit graphic: pass

| Check | Empty chat (184px) | Vote panel (104px) |
|---|---|---|
| Width equals height, graphic and ring | Yes, at 375×812, 375×600, 320×568, 1280×800, 1280×500 | Yes |
| Logos inside the box and every clipping parent, 72 steps of a full turn | Yes, 0 clipped, both modes | Yes at 375×812 light and 1280×800 dark |
| Short windows | Page scrolls, top reachable | Whole graphic in view at 375×600 and 1280×500 when sent there |
| Long first name | Still 184×184, heading wraps | Not tried |
| Matches `orbit-mark.png` | Solid centre, one bold ring. The ring's taper in the logo is not copied | Same |

Dark mode: all four logos visible. The chosen lead gets a blue ring. System reduced motion and the Settings option both stop all movement in the empty chat.

## 16px minimum: every computed size under 16px

- Course badges 9.12px and 12.16px (bug 3); file tiles 9.6px (bug 6).
- Known PR 11 leftovers: school names 10px on feedback, waitlist and reset (`auth-ui.tsx`); 11px on signup ("Western University", "Other school", the logo note).
- KaTeX sub-parts 12 to 12.7px (allowed).
- Nothing else, including form fields, citation chips, tables, code, charts and calendar.

## Screens

Result covers size, contrast, sideways scroll, clipping, overlap and reachable controls. No screen scrolled sideways.

| Screen | Result |
|---|---|
| Home, contact, feedback, privacy, terms, waitlist, reset, login, signup | OK apart from PR 11 leftovers and bug 7 |
| Orbit empty, sidebar, long answer, thinking policy | Bugs 4, 5, 7, 8 |
| Vote panel, voting and decided (375×812 light, 1280×800 dark) | OK, bug 8 |
| ChatGPT, Claude, Gemini, Grok chats | Bug 1. Weak grey text in light themes (about 3.1 to 3.6) is the old per-AI colours, left for PR 10 |
| Course dashboard, menu, all courses, list view, archived | Bugs 3, 7, 10 |
| Course page, sections, edit, resources, chats, options, archive and delete dialogs | Bugs 3, 6, 7 |
| Quiz setup, saved quizzes, quiz, short answer and flashcards | Bug 2 |
| Calendar day, week, month, agenda, new event | Bug 9 |
| Charts, pie, diagram, calculator | Bug 7. The pie centre shortens "Reading notes" to "Reading n…" |
| Plugins, skills, connections, tools menus, model menu | OK |
| Settings: General, Profile, Account, Usage, Billing, Privacy, Memory, Courses, Import | OK, bug 4 for search |
| GitHub, OneDrive, Gmail, Outlook, Notion, Zotero, YouTube, folder, archive, search, voice | OK (opened, not connected) |
| Document preview: PDF and "not available" for TXT (PDF in dark, TXT in light) | OK |
| Admin analytics and feedback | Usable. Feedback logs a hydration warning in the dev overlay; not compared with main |

## Other checks

- **Saved "small" text:** loads as Medium, and Settings shows Medium selected. Orbit text is 16px at Medium and 17.6px at Large, kept after a page load. Large had no overflow at 375×812 or 1280×800.
- **200% zoom** (640×400 at 2x): chat and Settings usable, nothing clipped. Only 135px of chat shows above the message box.
- **Keyboard:** 41 to 44 Tab stops each on chat, courses and Settings, both modes. All had a 2px blue outline except bug 4.
- **Provider chat offline:** clear message and "Try again"; the question is kept.
- **Oversized file:** clear 20 MB message, nothing lost.
- **Signed out:** `/chat` goes to login. Eight API calls returned 401 (no IDs leaked).
- **Another student:** account B got 404 for account A's course, quiz, chats (read, rename, delete), Orbit chat and file (read, preview, delete), and 403 for admin. A's items were still there afterwards.

## Not checked

- Real phones and iPhone focus zoom (headless Chrome only).
- Flashcards built through a course quiz: demo replies can't make a study set, so it needs live models (not allowed). The flashcard, quiz and short answer screens were checked with a seeded chat.
- Connected Gmail, Outlook, OneDrive, Notion and GitHub lists, and Google Drive: they need real accounts.
- Microphone and speaking states of voice mode, a three-AI vote in the browser (component test only), used-up allowance, and refreshing during a save.
- Reduced motion inside the vote panel (same CSS rules as the empty chat).

No test files were added or changed. The test scripts and all screenshots are in the session scratchpad (`tester2`, `pr2-shots`), outside the repo. The dev server is stopped.

## Round 2

**No new bugs found.** Code at `d85c629`, same setup, port 3047. Every bug that was to be fixed in this PR is fixed.

| Round 1 bug | Result | Measured |
|---|---|---|
| 1. Gemini message box | Fixed | 317px wide at 375px (was 38px), 262px at 320px. Long text with a 135-letter word wraps and scrolls inside the box |
| 2. Saved quizzes on phone | Fixed | Name column 229px (was 28px), full name shown, buttons below, light and dark |
| 3. Course badges | Fixed | 16px in the sidebar and archived list, 16.72px on cards |
| 4. Focus | Fixed | 2px blue ring on the Orbit message box; blue border and ring on Settings search, light and dark |
| 5. Failed send off screen, "Failed to fetch" | Deferred to PR 3 | Not retested |
| 6. File type letters | Fixed | Now an icon |
| 7. Placeholders, code comments, diagram numbers | Fixed | None under 4.5:1 in the Orbit look. Light code comments are now `#59636e`. Diagram numbers are white on black in light and black on white in dark at 1280 |
| 8. "Archive chat" wrapping | Fixed | One line, "Archive", on phone; "Archive chat" on desktop |
| 9. Phone month view | Deferred to PR 4 | Not retested |
| 10. Tall dashboard boxes | Fixed | Each box is as tall as its content (248, 224 and 362px on desktop) |
| 11. Chat "…" menu cut off | Expected | Tracked as #145 CHAT-3 |
| 12. Account button on short windows | Fixed | Fully in view at 1280×500 |

Also checked:

- **"Quiz me" chip:** in ChatGPT, Claude, Gemini and Grok at 375px, light and dark, the chip, Send and every other button stay inside the box and can be clicked, empty and with long text.
- **Larger logos:** a true circle, nothing clipped and no logo touching another or the centre through a full turn (72 steps). Empty chat: 375×812, 375×600, 1280×800 and 1280×500, light and dark. Vote panel, voting and decided: 375×812 light, 1280×800 and 375×600 dark. The closest gap to the centre is 4.3px in the empty chat and 1.2px for the chosen lead in the vote panel.
- **Dangerous folder action button:** the real card can't be reached with demo replies. A test button with the same classes passed 4.5:1 in all four provider themes, light and dark.
- **Sweep:** Orbit chat, charts and quiz widgets (phone only), the four provider chats, menus, search, archived chats, Settings tabs (1280×800 light, 375×812 dark), and every course screen from round 1 (1280×800 dark, 375×812 light). No text under 16px except KaTeX sub-parts. No sideways page scroll. No Orbit text under 4.5:1 apart from disabled controls. Weak greys in the old provider themes remain for PR 10.

Not repeated: public and admin pages, connector dialogs, zoom, offline and access checks. No tests added. Screenshots replaced, dev server stopped.
