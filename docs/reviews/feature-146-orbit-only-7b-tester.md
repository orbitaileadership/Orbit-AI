# Student tester report: feature/146-orbit-only-7b (#146 PR 7b), round 1

Part of #146. Tested commit `8415353` (worktree `Orbit-AI-7b`), December 21, 2026.

**3 bugs found** (1 major, 2 minor), plus 1 major truthfulness gap for course files.

Setup: dev server on port 3046 started through the safe wrapper (LIVE_MODELS off, no provider keys, demo replies), local throwaway Supabase at 127.0.0.1:54321. Two synthetic accounts: `student7b1@example.test` (A) and `student7b2@example.test` (B). Each has a made-up course "ASTR 1777" with course details (two items with due dates) and a text syllabus PDF, a section "Week 3 · Frost moons" with a text lecture PDF, a course whose syllabus is a scanned, image-only PDF (saved as `needs_ocr`), and a course with no files. Other files: a PNG, a `.txt` with accents and an emoji. Browser: headless Chrome driven by Playwright at 375×812 (touch, mobile) and 1280×800, light and dark. No redirect to port 3000. No paid or live calls; the ledger stayed empty (demo). Harness scripts, files and screenshots are in the scratchpad folder `pr7b-r1/` outside the repo and are not committed. I stopped only my own server, by PID.

## Bugs

### 1. Major: a chat that left its course with course-only on can never be sent in again

- **Where:** an Orbit chat whose saved `course_only` is true and whose course is gone (moved out with `PATCH /api/conversations/<id>` `projectId: null`, or the course deleted, which sets `project_id` to null). Both sizes. `components/orbit-chat.tsx`: `offered=courseOnlyOffered({course:Boolean(course),on:courseOnly,…})` and `courseOnly:offered?courseOnly:undefined`. Once the student turns it off, `offered` is false, so `courseOnly: false` is never sent. The server (`toolTurn`, `savedCourseOnly`) then still reads the saved `true` and refuses.
- **Steps:**
  1. As A, in ASTR 1777, turn on Tools → Only my course material and ask "What topics are on the final?".
  2. Move that chat out of the course (I set `project_id` to null in the local database, the same as `PATCH` `projectId: null` does).
  3. Open the chat. The chip "My course material only" shows, and Tools lists the item as on (D1, as intended).
  4. Send "Another question about the final". You get "Only my course material needs a course. Turn it off in Tools, or open a chat in a course." That part is right.
  5. Press the chip's ×, as the message says. The chip goes and Tools no longer lists the item.
  6. Send again.
- **Expected:** the setting is saved off on this send (D8) and the question gets a normal answer.
- **Actual:** the POST body has no `courseOnly`. The server answers 400 `course_only_no_course` again, with the same message. A reload brings the chip back, so the chat is stuck for good.
- **Test:** `components/orbit-course-only-tester.test.tsx` fails today (the body after turning it off has no `courseOnly: false`).

### 2. Major (truthfulness): with a scanned course syllabus, the AI is named as reading it, but its pages are never sent unless the question names the file

- **Where:** a course-only question in a course (or a section, through its parent) whose syllabus is a scanned PDF. Both sizes. `lib/chat/material.ts` `pickVisualPages` sends scanned pages only for a chat's own attachments or a file the question names ("Scanned course files can't be searched; they're named in a note", but no such note is added). D4 in `app/api/orbit/route.ts` counts the scanned syllabus, so the turn goes to Claude Sonnet 5.5.
- **Steps:**
  1. As A, open the course "SCAN 1010 scanned syllabus" (its only file is a 2-page scanned PDF, with "Brightwake lasts 40 days" on page 1).
  2. Tools → Only my course material. The line reads "SCAN 1010 scanned syllabus · One AI reads your course material: Claude Sonnet 5.5 (Anthropic)."
  3. Ask "How long does Brightwake last?".
- **Expected:** Claude is sent the scanned pages as `[S#]` (the reason it was chosen), or the student is told the scanned syllabus wasn't read for this question.
- **Actual:** the reply has no sources, the saved `orbit_details.notices` is `[]`, and no page is sent. With live models the AI would get the "nothing in their files matched" instruction and say "I couldn't find this in your course files", even though the answer is in the syllabus. The student has just been told Claude reads their course material, and they pay Claude's price for a turn that read nothing. "What does page 2 of scanned-notes.pdf say?" does send page 2 and shows a `[S1]` source "scanned-notes.pdf, p. 2", so naming the file works.
- **Test:** the "tester round 1: a scanned course syllabus with course-only on" block at the end of `app/api/orbit/course-only-route.test.ts` fails today (no document sent, notices empty). In the fake database the engine's `and(...)` file filter doesn't run, so there the AI is told "this chat has no course files yet". On real Supabase it is told nothing matched. Either way the scan isn't read and nobody is told.

### 3. Minor: switching chats shows the previous chat's AI on the course line until the preview loads

- **Where:** `components/orbit-chat.tsx`. `fileAI` isn't cleared when another chat opens, and the course line uses it while `forCourse` is still true.
- **Steps:**
  1. Open a course-only chat in ASTR 1777. The line names Grok 4.7 (xAI).
  2. On a slow connection (I delayed `GET ?tools=files` by 2.5 s), open the course-only chat in "SCAN 1010 scanned syllabus".
- **Expected:** no AI named until the preview answers, or the right one.
- **Actual:** for about 3–4 s the line reads "SCAN 1010 scanned syllabus · One AI reads your course material: Grok 4.7 (xAI)." Then it changes to Claude Sonnet 5.5 (Anthropic). A question sent in that window goes to Claude, so the privacy line named the wrong AI and company.
- **Test:** none. The repository has no DOM test environment, so this needs a browser. Harness: `t14.js`.

### 4. Minor: a quiz chat with course-only saved on shows the chip and "No AI can read your course material right now"

- **Where:** quiz chats whose saved `course_only` is true. `openChat` sets `courseOnly` from GET whatever `quiz` is. The chip renders on `courseOnly` alone, and the line uses the quiz preview (`files: null`).
- **Steps:**
  1. Have a quiz chat with `course_only = true`. I set `mode = 'quiz'` on a course-only chat in the local database; I didn't find a screen path that makes one.
  2. Open it.
- **Expected:** neither the chip nor any course-only text in a quiz chat (D2).
- **Actual:** the chip "My course material only" shows. The course line reads "ASTR 1777 · No AI can read your course material right now. Turn off Only my course material or try again later." Tools doesn't list the item. Sending works and goes to the voters (correct), but the line is wrong. It is low-likelihood, which is why it's minor.

## What passed

At both sizes unless noted.

- **Offered where it should be (A1):** Tools shows "Only my course material" (`menuitemcheckbox`, `aria-checked`, hint "Answers only from your course files, with sources" / "On: answers come only from your course files", 306×88 px) in a course draft, a section draft and saved course chats. It isn't shown in a chat with no course, or in a quiz chat. Keyboard: Tab to Tools, Enter, ArrowDown reaches it with a 2px brand outline, and Enter toggles it.
- **Chip:** "My course material only" with a 44×44 × ("Turn off Only my course material"). The × works by tap and by Enter, and focus goes back to "Message Orbit".
- **Exclusive with search (A2), both orders:** turning on Search the web drops the chip and says "Only my course material is off while Search the web is on." Turning course-only back on drops the search chip and says "Search the web is off while Only my course material is on." The "Search the web for this?" suggestion is hidden while it's on and comes back when it's off.
- **Saved (A3):** reopening the chat (and after a page reload, from the sidebar) shows the chip and the line. New chat in the same course starts off. Turning it off and asking "Explain photosynthesis in one line" sent `courseOnly: false` and took the plain path ("Simulated lead Claude · 1 of 4 simulated votes"), and the database shows `course_only = false` (D8).
- **Course line (B7):** "ASTR 1777 · One AI reads your course material: Grok 4.7 (xAI)." for text courses, sections and the empty course. "… Claude Sonnet 5.5 (Anthropic)." for the scanned-syllabus course. The always-visible line stays.
- **Sources (C9):** a course chat question cites `[1] syllabus-astr1777.pdf, p. 1`. A section chat cites `lecture3-frost-moons.pdf, p. 1` and, for "When is the midterm?", the parent syllabus. "How wide is Velmora?" in the course chat (lecture is in the section only) found no passage, so the scope is right. The source cards are still there after reopening.
- **Unrelated question:** "Who won the 1998 FIFA World Cup final?" matched the syllabus' "Final exam" line by keyword, so the AI gets the strict "answer only from these passages" branch with an unrelated passage. Whether a real AI then says "I couldn't find this in your course files" needs live models. With a question that matches nothing (the scanned and empty courses), no sources are shown.
- **Course with no files:** the demo reply had no sources. The "no course files yet" prompt is unit-tested only.
- **Deadline question (D6):** "When is problem set 2 due and what is it worth?" found the syllabus passage (`[1] syllabus-astr1777.pdf, p. 1`). The course details (items with due dates) also go in unnumbered. What a real AI says, and whether it cites, needs live models.
- **Image with course-only (D5):** attaching a PNG and asking "What does my diagram show?" went to one AI (Grok, "One AI reads this: Grok 4.7 (xAI)" plus the course line). The D5 prompt branch is unit-tested only.
- **Create image (D7):** works with the chip on (GPT Image demo), and the chip stays.
- **Failures:** stubbed errors gave plain messages, kept the typed text and the chip, and ended loading:
  - 402: "You've used your AI allowance for now." with Open Usage
  - 503 `orbit_tool_unavailable`: "No AI can read all of this right now. Remove it or try again later."
  - `orbit_files_unavailable`
  - 400 `course_only_web` and `course_only_no_course`
  - 409 `section_unavailable`
  - 401: "Please sign in again."
- **Timeout and network:** a mid-stream timeout shows "This took too long and stopped. Try again." with "[Incomplete answer]". Offline shows "You're offline or the connection dropped. Your message wasn't sent. Try again.", and the retry sent once after reconnecting (phone). Stop before the reply shows 7a's "Stopped locally…" text with the question and chip kept. A double-click on Send made one POST.
- **Signed out:** GET chat, GET preview and both POSTs return 401 `not_signed_in`, with no data.
- **Another account (B with A's IDs):** GET A's chat and the preview by chat → 404 `not_found`. The preview and POST with A's course or section → 404 `course_unavailable`. POST to A's chat with `courseOnly` true, false or missing → 404. Attaching A's syllabus → 404 `attachment_unavailable`. A's row counts and A's `course_only` were unchanged, and B had no rows saved.
- **Refusals:** `web: true` plus `courseOnly` → 400 `course_only_web`; `courseOnly: "true"` → 400 `bad_request`; no course → 400 `course_only_no_course`; with `startQuiz` → 400 `course_only_quiz`. B's section chat, after the section was deleted, → 409 `section_unavailable` for on, saved and preview, with no rows added.
- **Layout and contrast:** no sideways scroll at 375 or 1280. The Tools menu fits on the phone (320×480 at x 33). With the chip, a file chip, both lines and a 600-character message with emoji and accents, the message box stays on screen (top 486, bottom 686 of 812). All text measured is 16px. Contrast: course line 9.29 (light) / 9.98 (dark), chip 17.37 / 16.33, disclaimer 6.69 / 7.66.

## Not checked

- Real answer quality, whether a real AI says "I couldn't find this in your course files", the D5 and D6 answers, and real cost all need live models, which #146 doesn't allow.
- The $0.15 fewer-pages branch and the ledger reserve and settle: demo mode doesn't reserve, so these are unit-test evidence only.
- I didn't find a screen path that makes a quiz chat with course-only on; bug 4 was set up in the database.
- Pre-existing and not in this diff: the phone "Open menu" button is about 26 px, and a section chat opened from the sidebar names the parent course on the course line.

## Tests added

- `components/orbit-course-only-tester.test.tsx` (new; fails today, bug 1)
- `app/api/orbit/course-only-route.test.ts`: added the "tester round 1: a scanned course syllabus with course-only on" block (fails today, bug 2). Existing cases unedited; the other 24 pass.

## Round 2

Tested commit `21b3596` (review round 1 fixes), December 21, 2026. Same setup as round 1: dev server on port 3046 through the safe wrapper (LIVE_MODELS off, demo replies, no provider keys), local Supabase, the same synthetic accounts `student7b1@example.test` (A) and `student7b2@example.test` (B) and courses. Headless Chrome via Playwright at 375×812 (touch, mobile) and 1280×800, light and dark. No redirect to port 3000. No live or paid calls; no ledger rows were added. Harness scripts and screenshots are in the scratchpad folder `pr7b-r2/`, outside the repo and not committed. I stopped only my own server, by PID.

**1 bug found** (minor). The five round 1 fixes all pass.

### Bug 5. Minor: "and page 1?" after naming a scanned course file says "Ask about fewer pages"

- **Where:** a course-only chat in a course with a scanned file, at both sizes. `app/api/orbit/route.ts` `choiceFiles(course, content)` picks the AI from this question only. `lib/chat/material.ts` `gatherMaterial` treats "and …" as a follow-up and uses the previous question (`previousQuestion`, lines 124–128), so it still picks page 1 of the scanned file. The AI chosen (Grok) can't read pages, so page 1 is skipped and saved as `pagesRead: [{ file: "scanned-notes.pdf", read: [], skipped: [1] }]`.
- **Steps:**
  1. As A, open "SCAN 1010 scanned syllabus", then Tools → Only my course material.
  2. Ask "What does page 2 of scanned-notes.pdf say?". It goes to Claude Sonnet 5.5 and cites `[1] scanned-notes.pdf, p. 2` (correct).
  3. Ask "and page 1?".
- **Expected:** page 1 goes to the AI that reads scanned files, because the material layer already knows which file is meant. At minimum, the student gets one clear note telling them to name the file (the known limit).
- **Actual:** the answer comes from Grok 4.7, and two notes show under it (also after reopening the chat):
  - "A scanned course file wasn't read for this question. Ask about it by name to read it."
  - "Orbit couldn't read page 1 of scanned-notes.pdf this time. Ask about fewer pages in another message."

  The second note is wrong advice, since the student asked about one page. The two notes also contradict each other. The notice the coordinator expected is there; the extra note is the bug.
- **Test:** the "tester round 2: a follow-up about a scanned course file that doesn't repeat its name" block at the end of `app/api/orbit/course-only-route.test.ts` fails today (provider `xai`, `pagesRead` skipped `[2]`). The rest of the suite passes (2445 of 2446).

### Round 1 fixes re-checked

- **Scanned course file (bug 2):** the course line reads "SCAN 1010 scanned syllabus · One AI reads your course material: Grok 4.7 (xAI). A scanned file you ask about by name goes to Claude Sonnet 5.5 (Anthropic)." Results:
  - "How long does Brightwake last?" goes to Grok, with "A scanned course file wasn't read for this question. Ask about it by name to read it." The saved notices are `["course_scan_unread"]`.
  - "What does page 2 of scanned-notes.pdf say?" goes to Claude Sonnet 5.5, with the source `[1] scanned-notes.pdf, p. 2` and no notice.
  - "and page 1?" goes to Grok with the notice (see bug 5).

  Reopening the chat after a reload shows the notices and sources again. This was checked on desktop (light) and on the phone (dark), and the phone line wraps cleanly.
  - Not checked in the browser: the "No AI can read scanned course files right now." variant, because demo mode always has Claude. It is unit-tested only.
- **Chat moved out of its course (bug 1):** checked on desktop (light) and on the phone (dark):
  - The first send is refused with "Only my course material needs a course. Turn it off in Tools, or open a chat in a course.", and the typed text is kept.
  - Pressing × sends `courseOnly: false` and gets a plain Orbit answer, with no error.
  - The database shows `course_only = false`. After a reload the chip is gone and Tools doesn't list the item.
- **Partial reading on course-only turns (fix 3):** I set the ASTR syllabus's `size_bytes` to 25 MB in the local database and asked "When is problem set 2 due?". The reply cites the syllabus and shows "Orbit read part of your files, not all of it." It is still there after a reload and reopening the chat. A later plain turn in the same chat (course-only off) doesn't add it. Turns on the normal-size syllabus show no partial note. Checked on desktop (light) and phone (dark), and the file size was restored afterwards.
- **Switching chats (bug 3):** I delayed the files preview by 2.5 s. Switching from the ASTR course-only chat to the SCAN course-only chat, and back, shows "Text from this course goes to the AIs that answer." until the preview answers. Then it shows the correct AI or AIs. A new draft in the SCAN course stays generic. At no point did the line name the previous chat's AI. Checked on desktop and phone.
- **Quiz chat with `course_only = true` (bug 4):** there is no chip, and the line is the generic "ASTR 1777 · Text from this course goes to the AIs that answer." Tools has no item. "Next question please" sends no `courseOnly` and takes the quiz path, with no error. Checked on desktop (light) and phone (dark).

### Regression pass

All of these passed, at both sizes unless noted:

- **Offered only in course chats:** in course and section drafts and chats, but not in the quiz chat. The phone menu item is 306×88, and the menu fits on screen (320×480 at x 33).
- **Search exclusivity:** both directions, with the notes "Search the web is off while Only my course material is on." The suggestion is hidden while it's on and comes back when it's off. Turning it off and sending sent `courseOnly: false` and took the plain path. A new chat in the course starts off.
- **`[S#]` sources:**
  - Course: `syllabus-astr1777.pdf, p. 1`.
  - Section: `lecture3-frost-moons.pdf, p. 1`, plus the parent syllabus for "When is the midterm?".
  - "How wide is Velmora?" in the course chat finds nothing, so the scope is right.
  - The empty course shows no sources.
- **Errors (stubbed), desktop and phone:** 402, 503 `orbit_tool_unavailable` and `orbit_files_unavailable`, 400 `course_only_web` and `course_only_no_course`, 409 `section_unavailable`, and 401 all show plain messages. The text and the chip are kept.
- **Other failure states:**
  - The timeout shows "This took too long and stopped. Try again." with "[Incomplete answer]".
  - Offline shows "You're offline or the connection dropped. Your message wasn't sent. Try again.", and Send after reconnecting worked on the phone.
  - Stop shows the "Stopped locally…" text, with the question and chip kept.
  - The image (D5) went to one AI, Grok. Create image works with the chip on, and the chip stays.
  - A 600-character message with emoji and accents, plus a file, keeps the message box on screen on the phone (486–686 of 812).
- **Signed out:** GET chat, GET preview and both POSTs return 401 `not_signed_in`.
- **Another student:** B with A's IDs gets 404 for:
  - A's chat, its preview, and POSTs to it with `courseOnly` true, false or missing (`not_found`).
  - A's course, section and scanned course, both preview and POST, including a question naming A's scan (`course_unavailable`).
  - Attaching A's syllabus or A's scan (`attachment_unavailable`).

  A's rows (15/92/0) and A's `course_only` were unchanged, and B had no new rows.
- **Contrast and layout:** the new notice and the longer course line measure 9.29 (light) and 9.98 (dark) on desktop and phone. There is no sideways scroll at 375 or 1280. The chip × is 44×44, and Enter on it returns focus to "Message Orbit".

### Not checked (round 2)

- Real answers, the AI's wording when it's told a scan wasn't read, and real cost all need live models, which #146 doesn't allow.
- The "No AI can read scanned course files right now." line: in demo mode Claude is always available.
- The page-cap and cut-passages branches of "Orbit read part of your files" weren't run in the browser (I used only the >20 MB case). They are unit-test evidence only.
- The timeout stub shows "undefined" above "[Incomplete answer]" on the reply. My stubbed stream left out a label field, so I don't count this as a bug.

### Tests added (round 2)

- `app/api/orbit/course-only-route.test.ts`: added the "tester round 2: a follow-up about a scanned course file that doesn't repeat its name" block. It fails today (bug 5). The round 1 tester tests and `components/orbit-course-only-tester.test.tsx` now pass.

## Round 3 (HEAD 6c8a512)

1 bug found (minor). The round 2 bug 5 fix works.

Setup: dev server from this worktree on port 3046 with local Supabase, `LIVE_MODELS` off (demo replies, no paid calls). Accounts student7b1@example.test and student7b2@example.test. Course SCAN 1010 with `scanned-notes.pdf` (2 pages, `needs_ocr`) and ASTR 1777 (text syllabus). Browser: headless Chrome at 375×812 (touch) and 1280×800, light and dark. Scripts and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr7b-r3/` (not committed).

### Bug 6 (minor): the scan drops out on the second follow-up in a row

- **Where:** `POST /api/orbit` with course-only on, phone and desktop. The cause is `referencedFiles` (`lib/chat/material.ts`), which only looks back one question; `choiceFiles` (`app/api/orbit/route.ts`) and `gatherMaterial` both use it.
- **Steps:**
  1. Sign in as student7b1@example.test and open SCAN 1010 scanned syllabus.
  2. Turn on Tools → Only my course material.
  3. Send "What does page 2 of scanned-notes.pdf say?". Claude Sonnet 5.5 answers with `[1] scanned-notes.pdf, p. 2`.
  4. Send "and page 1?". Claude answers with `[1] scanned-notes.pdf, p. 1`. This is correct.
  5. Send "and page 2 again?".
- **Expected:** Claude answers again from page 2 of the scan, the same file the whole thread is about.
- **Actual:** Grok 4.7 answers with "A scanned course file wasn't read for this question. Ask about it by name to read it." The saved row is `xai-default` with notices `["course_scan_unread"]`. The previous question ("and page 1?") names no file, so the scan isn't found. "what about page 1?" followed by "and page 3?" did the same. The notice is honest and tells the student what to do, so nothing is misleading or charged wrongly. It is still surprising in a normal phone back-and-forth.
- **Test:** the "tester round 3: a second follow-up in a row about the same scanned course file" block at the end of `app/api/orbit/course-only-route.test.ts`. It fails today: the provider is `xai` and the notices are `["course_scan_unread"]`. The other 39 tests in that file and `lib/chat/material-follow-up.test.ts` pass.

### Round 2 bug 5 re-checked: passed

- **Named question, then "and page 1?":** in a new course-only chat, "What does page 2 of scanned-notes.pdf say?" and then "and page 1?" both go to Claude Sonnet 5.5. The sources are p. 2 and then p. 1. Neither reply has "Ask about fewer pages" or the "wasn't read" notice. The saved rows are `anthropic-default` with `notices: []` and no `pagesRead`, and there are no ledger rows (demo). Reopening the chat from the sidebar shows the same thing. Checked on desktop (light) and phone (dark). "what about page 1?" behaves the same (phone, light).
- **Follow-up to an unnamed question:** "How long does Brightwake last?" and then "and why?" (desktop, dark), or "what about after that?" (phone, light). Both turns go to Grok 4.7 with only "A scanned course file wasn't read for this question. Ask about it by name to read it." The saved notices are `["course_scan_unread"]` on both, and reopening shows them again.
- **New chat:** an unnamed first question goes to Grok with the notice, and a named one goes to Claude, as above.

### Regression pass: all passed

- **Course line:** "SCAN 1010 scanned syllabus · One AI reads your course material: Grok 4.7 (xAI). A scanned file you ask about by name goes to Claude Sonnet 5.5 (Anthropic)." and "ASTR 1777 · One AI reads your course material: Grok 4.7 (xAI)." It wraps cleanly at 375.
- **Search exclusivity:** turning either item on turns the other off. The notes are "Only my course material is off while Search the web is on." and "Search the web is off while Only my course material is on." Checked on desktop (dark) and phone (light).
- **Text course `[S#]`:** in ASTR 1777, "When is problem set 2 due?" goes to Grok with `[1] syllabus-astr1777.pdf, p. 1`. Checked on desktop (light) and phone (dark).
- **Another student:** student7b2 using A's IDs gets 404 (`not_found`, `course_unavailable` or `attachment_unavailable`) for A's chat, course, section and scan course, and for attaching A's files. A's rows (20/120/0) are unchanged, and B's rows didn't change between checks.
- **Signed out:** GET chat, GET preview and both POSTs return 401 `not_signed_in`.
- **Plain Orbit question:** from the home page, sent with `courseOnly: false`, gets a normal Orbit answer.
- **Layout and contrast:** there is no sideways scroll at 375 or 1280. The notice and the course line measure 9.29 (light) and 9.98 (dark) at both sizes.

### Not checked (round 3)

- Real answers and real cost need live models, which #146 doesn't allow.
- The "no page reader" 503 on a follow-up: in demo mode Claude is always available. It is unit-tested only.

### Tests added (round 3)

- `app/api/orbit/course-only-route.test.ts`: added the "tester round 3: a second follow-up in a row about the same scanned course file" block. It fails today (bug 6).

## Round 4 (HEAD 197ec6e)

No bugs found.

Setup as in round 3: local Supabase, `LIVE_MODELS` off (demo replies, no paid calls), dev server on port 3046, student7b1 and student7b2@example.test, SCAN 1010 with `scanned-notes.pdf`. Checked with Playwright and Chrome at 375×812 (touch) and 1280×800, light and dark. Scripts and screenshots were kept outside the repo in the session scratchpad (`pr7b-r4/`).

### Round 3 bug 6 re-checked: passed

- **Named question with three follow-ups:** "What does page 2 of scanned-notes.pdf say?", then "and page 1?", "and page 2 again?" and "and why?". All four go to Claude Sonnet 5.5 with sources p. 2, p. 1, p. 2 and p. 2. No reply shows "wasn't read" or "Ask about fewer pages". The saved rows are all `anthropic-default`. Reopening the chat from the sidebar shows the same four answers and sources. Checked on desktop (light) and phone (dark).
- **Unnamed question then a follow-up:** "Explain osmosis", then "and page 2 again?". Both go to Grok 4.7 with "A scanned course file wasn't read for this question. Ask about it by name to read it." Reopening shows the same. Checked on desktop (dark).
- **A question that isn't a follow-up breaks the chain:** the named question, then "Explain osmosis", then "and page 2 again?". The first goes to Claude (p. 2) and the other two go to Grok. Checked on desktop (light).

### Chain longer than 3 follow-ups: works as expected

On phone (light), the named question was followed by "and page 1?", "and page 2 again?", "and why?", "and page 1 once more?" and "and page 2?".
- The first three follow-ups go to Claude with the right page cited.
- The 4th and 5th follow-ups go to Grok 4.7 with the "wasn't read ... Ask about it by name to read it." notice. By then the named question is more than 3 questions back.
- The notice tells the student what to do, and nothing is claimed that wasn't read. This is the intended limit, not a bug. A student in a long back-and-forth has to say the file name again.

### Regression pass: all passed

- **Text course `[S#]`:** in ASTR 1777, "When is problem set 2 due?" goes to Grok with `[1] syllabus-astr1777.pdf, p. 1`. Checked on phone (dark) and desktop (light).
- **Plain Orbit question:** from the home page, sent with `courseOnly: false`, gets a normal Orbit answer at both sizes.
- **Another student:** student7b2 sent POST `/api/orbit` with A's chat ID, both as a follow-up and as a named question. Both return 404 `not_found`. B sending to A's course ID returns 404 `course_unavailable`. GET of A's chat returns 404, and opening `/?c=<A's chat>` shows none of A's content. Before and after these checks, A's chat stayed at 8 messages and B's conversation count didn't change.
- **Signed out:** POST `/api/orbit` and GET of the chat both return 401 `not_signed_in`, and nothing is saved.
- **Layout:** there is no sideways scroll at 375 or 1280 on any screen checked.

### Four-AI chat with an attached PDF: passed

In ChatGPT (non-Orbit), I attached `lecture3-frost-moons.pdf` through Tools → Add files. Then I sent "What does lecture3-frost-moons.pdf say about the moons?", "and the second moon?" and "and why does that happen?".
- All three get normal complete GPT demo replies.
- Each reply reports matching passages from `lecture3-frost-moons.pdf, p. 1`.
- There are no alerts and no sideways scroll. Checked on desktop (light) and phone (dark).

### Not checked (round 4)

- Real answers and real cost need live models, which #146 doesn't allow.

### Tests added (round 4)

None. The round 3 test in `app/api/orbit/course-only-route.test.ts` now passes. `lib/chat/material-follow-up.test.ts` already covers the lookback limit and a chain broken by a non-follow-up. Both files pass (45 tests).
