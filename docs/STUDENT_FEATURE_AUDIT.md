# Student feature audit

Feature [#145](https://github.com/orbitaileadership/Orbit-AI/issues/145), PR 1. Audit finished 2026-12-19 on app commit `eec22b8`. This PR changes no app code; the bugs below are fixed in later PRs.

## Summary

**53 unique bugs: 3 P0, 25 P1, 25 P2.** P0 blocks a journey or exposes another student's data, P1 is wrong or confusing, P2 is minor.

The three P0s:

1. **The first message in a blank chat does nothing** (CHAT-1, also reported as FILES-1, COURSE-1 and TOOLS-1). This affects every new student until they press New chat.
2. **A new account on a shared browser inherits the previous student's plugins and personal skills** (PLUGINS-1).
3. **Connector sign-ins survive sign-out on a shared browser** (PLUGINS-2).

No server route returned or changed another student's data in the checks below. The two privacy P0s are in browser storage, which those route checks don't cover.

| Area | P0 | P1 | P2 | Total |
|---|---|---|---|---|
| Chat and account | 1 | 7 | 3 | 11 |
| Files | 1 (same as CHAT-1) | 5 (FILES-2 same as CHAT-2) | 6 | 12 |
| Course | 1 (same as CHAT-1) | 4 | 5 | 10 |
| Plugins and web search | 2 | 2 | 7 | 11 |
| Memory and other tools | 1 (same as CHAT-1) | 8 | 4 | 13 |
| Reported | 6 | 26 | 25 | 57 |
| **Unique, duplicates counted once** | **3** | **25** | **25** | **53** |

The P1 count includes TOOLS-4, which is a missing feature rather than a defect. COURSE-7 and PLUGINS-7 describe the same Back-button behaviour on two screens and are counted separately.

## Environment and limits of the evidence

- **App:** local dev server, commit `eec22b8`, `LIVE_MODELS=off`, `SCHOOL_EMAILS_ONLY=off`, `WAITLIST_MODE=off`. Provider keys and production variables were stripped from its environment.
- **Database:** isolated local Supabase, project `orbit-ai-large-file-local`, with email confirmation off. The Windows firewall rule `Orbit AI local Supabase staging ports` was enabled. The app was pointed only at this local database.
- **Document worker:** not run. DOCX text is read without it, but Office previews need it.
- **Demo replies:** the audit checks whether features work, not answer quality. Demo replies never call tools, never search the web, never make quiz cards, and cite only `[S1]`.
- **Sizes:** phone 375×812 and desktop 1280×800, emulated. No real devices.
- **Scripted input:** many clicks were scripted, and files were placed on the file input by script, so the system file picker was not used.
- **Layout:** mostly measured from element positions, with few screenshots.
- **Failed network:** simulated by making `fetch` reject in the page. Real offline mode was not used.
- **Shared session:** testers briefly shared one browser session on `localhost:3045`. Some desktop chat results come from that period and are marked (shared). The plugins browser checks also used it, and that session changed account partway through. Cross-student checks used separate sessions for each student.
- **PLUGINS-1 and PLUGINS-2:** found in code and confirmed by reading it, with the stored browser data observed. They were not reproduced by switching between two accounts in a browser.

## Journey results

"Works" means a tester saw it work in this run, within the limits above. A bug id means that bug was found there. "Not checked" reasons are in the cell or under [Not checked](#not-checked); a bare "not checked" means the tester didn't get to it or didn't report it. "Signed-out" and "Another student's data" are API results unless a page is named.

### Account and access

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| Sign-up | works | error messages work; a successful sign-up not confirmed at this size | works: empty, short or mismatched password, bad email, existing email; CHAT-9 (fixed in PR 5d) | CHAT-7 (desktop; fixed in PR 5d) | n/a | n/a | Email code not checked (confirmation is off locally) |
| Eligibility message | works (shared) | works | works: "Use your Western University email (@uwo.ca), or pick a different school." | CHAT-7 (fixed in PR 5d) | n/a | n/a | School-only message not checked (flag off) |
| Waitlist message | not checked (flag off) | not checked (flag off) | n/a | n/a | /waitlist goes to /login | n/a | A student with access is sent from /waitlist to / |
| Sign-in | works | works | works: "Email or password is incorrect." (shared) | CHAT-7 (phone; fixed in PR 5d) | n/a | n/a | |
| Sign-out | works (scripted); PLUGINS-1, PLUGINS-2 | works (shared); PLUGINS-1, PLUGINS-2 | n/a | not checked | /chat goes to /login | PLUGINS-1, PLUGINS-2 | Signing out works, but browser data stays |

### Chat

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| First message in a blank chat | CHAT-1 (all four apps) | CHAT-1 (shared; ChatGPT, Claude and Grok seen) | n/a | CHAT-2 | 401 | 404 | |
| ChatGPT replies | works after New chat | works after New chat (shared) | works: empty not sent, emoji and accents kept, 150,000 characters refused | CHAT-2 | 401 | 404 | Demo replies only |
| Claude replies | works after New chat | works after New chat (shared) | as above | CHAT-2 | 401 | 404 | Demo replies only |
| Gemini replies | works after New chat | works after New chat (shared) | as above | CHAT-2 | 401 | 404 | Demo replies only |
| Grok replies | works after New chat | works after New chat | as above | CHAT-2 | 401 | 404 | Demo replies only |
| Model picker and same-chat switch | switch works (Claude); CHAT-10 | works (ChatGPT, shared) | n/a | works: clear message; CHAT-8 on a slow connection | 401 | 400, nothing changed | Switching between AI companies in one chat isn't offered, by design |
| History after reload | works | works (shared) | refresh mid-reply keeps it, marked "[Incomplete reply]" | works: clear message | 401 | 404 | |
| Rename | CHAT-3 | works (shared); CHAT-3 | empty keeps the old name; CHAT-11 | CHAT-5 | 401 | 404 | |
| Archive and restore | works when scripted; CHAT-3 by hand | works when scripted (shared); CHAT-3 by hand | double-click restore works | works: clear message, retry works | 401 | 404 | |
| Delete | CHAT-3 | CHAT-3, CHAT-4 | n/a | CHAT-5 | 401 | 404 | |
| Usage meter | works | works (shared) | n/a | not checked | 401 | n/a | Shows "Usage limits · Demo mode" |
| Limit messages | not checked (demo mode spends nothing) | not checked (same) | n/a | n/a | n/a | n/a | Needs live use or seeded usage |
| Feedback | not checked (the test host was refused; see Not checked) | works (shared) | empty blocked; double-click saves one | works: clear message, text kept (shared) | 401 | not in the other student's list | Answers have no thumbs buttons |
| Orbit screen and states | works | works (shared) | n/a | CHAT-6 | 401 | 404 (tested with an ordinary chat's id) | Orbit quality is out of scope |

### Files and PDFs

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| Upload text PDF, reach ready | works | works | FILES-6, FILES-9 (fixed in PR 2) | works: clear message | 401 | refused | 3 pages |
| Upload scanned PDF, reach ready | works | works | not checked separately | not checked separately (same code) | 401 | refused | "Scanned - 2 pages - read as page images" |
| Upload DOCX, TXT and image (PNG) | works | works | FILES-7, FILES-9 (fixed in PR 2) | works; wording FILES-8 (fixed in PR 2) | 401 | refused | Accents and emoji in names work |
| Size, page and photo limits | refusals work | works | works | not checked | not checked separately | not checked separately | 400 pages accepted, 401 refused; 21 and 25 MB refused |
| Upload 6–20 MB | FILES-11 (fixed in PR 2; a real upload awaits staging); worked only with the storage port rewritten | not checked (same code) | not checked | message after about 40 seconds of retries | not checked separately | not checked separately | Hosted address covered by a unit test only |
| More than 10 files | FILES-3 (fixed in PR 2) | FILES-3 (fixed in PR 2) | FILES-3 (fixed in PR 2) | not checked | not checked separately | not checked separately | |
| Ask about a file | CHAT-1; works after New chat | CHAT-1; works after New chat | failed files are still sent with the message | CHAT-2 | 401 | ids ignored, no data | Double-click sends once |
| `[S#]` citations and passage viewer | works | works | not checked | not checked | not checked separately | 404 | Passages from pages 1 and 2 opened the right text |
| Preview PDF and image | works | works | works | FILES-10 (fixed in PR 2) | 401 | 404 | Escape closes; focus returns |
| Preview DOCX and TXT | message and Download shown | message and Download shown | not checked | FILES-10 (fixed in PR 2) | 401 | refused | Office preview needs the worker |
| Add and remove folder files | works | remove works; add not reported | FILES-12 (fixed in PR 2) | FILES-4 (fixed in PR 2) | 401 | refused | FILES-5 |
| Remove an unsent attachment | FILES-5 | FILES-5 (size not recorded) | n/a | n/a (no request is made) | n/a | n/a | Chip goes away, file stays stored |
| Delete a chat that has a file | works | not checked | not checked | not checked | 401 on file routes | not checked separately | File returned 404 afterwards |
| Switch app or refresh mid-upload | FILES-5 | not checked | n/a | not checked | n/a | n/a | No stuck spinner, but draft and file are lost |

### Course mode

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| Empty state | works | works | n/a | COURSE-3 (fixed in #145 PR 4: "Courses couldn’t load" with Reload) | 401; page shows landing (COURSE-10, fixed in #145 PR 4) | empty list | |
| Create manually | works with valid input; COURSE-2 | works with valid input; COURSE-2 | COURSE-2 | COURSE-3 (fixed in #146 PR 4a); form kept, retry works | 401 | COURSE-6 (fixed in #145 PR 4) | Double-click makes one course (desktop) |
| Create from a syllabus | works up to the model call | works up to the model call | works: PNG and empty file (desktop) | not checked | 401 | 404 | Extraction needs a live model |
| Edit course, add section | works | not checked | not checked | not checked | 401 | 409, nothing changed | |
| Graded sections and progress | works | view works; progress not checked | n/a | COURSE-3 (fixed in #146 PR 4a and #145 PR 4) | 401 | 404 | |
| Resources | works: add, open, remove TXT | works: add TXT | works: .exe and 21 MB PDF refused (desktop) | COURSE-3 (fixed in #145 PR 4); retry works | not checked in this area (file routes 401) | empty list; file 404 | |
| Section chat, new | CHAT-1, COURSE-9 (fixed in #145 PR 4) | CHAT-1 | n/a | not checked | not checked in this area (chat API 401) | 404 | |
| Section chat, existing | works | not checked | n/a | not checked | not checked in this area (chat API 401) | 404 | Demo reply cites the section file |
| Quiz | launch works; quiz itself not checked | launch works; quiz itself not checked | n/a | COURSE-3 (fixed in #145 PR 4) | 401 | 404 | Every demo quiz ends in "The model couldn't create the interactive study set. Try again." |
| Calendar and events | works: create, edit, delete | create works; edit and delete not reported | works: end before start, blank title | COURSE-3 (fixed in #146 PR 4a); form kept, retry works | 401 | empty list; changes 409, nothing changed | |
| Archive | works | works | n/a | works: clear message, retry works (phone) | 401 | 404 | |
| Restore | works | works | n/a | works: clear message, retry works (desktop) | 401 | 404 | Section, file and chats were intact |
| Delete | works | works | COURSE-5 (fixed in #145 PR 4) | works: clear message, retry works (desktop) | 401 | 404 | Section file removed, chat kept |

### Plugins and connectors

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| Plugins page and catalog | works; PLUGINS-7, PLUGINS-10 | works | works: no-match search | not checked (static list) | landing page | n/a | |
| Install and uninstall | works | works | works: double-click installs once | PLUGINS-4 | 401 | server: no effect on the other student; browser: PLUGINS-1 | |
| Turn a plugin on or off | not checked (same component) | works | n/a | PLUGINS-4 by code | 401 | no effect on the other student | |
| Plugin details and Connections | PLUGINS-3 | PLUGINS-3 | n/a | n/a | n/a | n/a | |
| Create or upload a skill | PLUGINS-5; upload not reported | PLUGINS-5; upload not reported | works: blank name refused by the API | PLUGINS-4 by code | 401 | server: no effect; browser: PLUGINS-1 | |
| Public plugins (Wikipedia, arXiv, Semantic Scholar, Crossref) | install works | install works | works: unknown tool 400 | not checked (tools need a live model) | 401 | n/a | Running one not checked |
| Wolfram\|Alpha | works: "Coming soon" | works: "Coming soon" | works: 400 | n/a | 401 | n/a | No key set |
| GitHub connect and disconnect | "not set up" message works; hand-off not checked | same; PLUGINS-9 | works: forged sign-in refused | not checked (not configured) | 401 | PLUGINS-2 (browser) | |
| Notion connect and disconnect | "Coming soon" works; hand-off not checked | same | not checked (not configured) | not checked (not configured) | 401 | PLUGINS-2 (browser) | |
| Google (Gmail, Calendar, Drive) | "Coming soon" works; hand-off not checked | same | n/a | n/a | n/a | PLUGINS-2 (browser) | |
| Microsoft (Outlook, Calendar, OneDrive) | "Coming soon" works; hand-off not checked | same; PLUGINS-11 | n/a | n/a | n/a | PLUGINS-2 (browser) | |
| Zotero connect and disconnect | not checked (desktop only) | connect works with a stubbed Zotero reply; Disconnect shown | works: bad key message | works: clear message | n/a (browser only) | PLUGINS-2 | No real Zotero key used |
| YouTube | details text works | details text works | n/a | n/a | n/a | n/a | Use needs live Gemini |
| Read a connected file (API) | n/a | n/a | works: 415, 422, 413; PLUGINS-6 | n/a | 401 | n/a | |
| Plugin sources under answers | not checked (demo replies call no tools) | not checked (same) | n/a | n/a | n/a | n/a | |

### Web search

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| "Always search first" | not checked on screen (session was shared) | not checked on screen (same) | not checked | not checked | 401 | 404 (chat API) | PLUGINS-8, found through the API |
| Sources row, `[W#]` chips, Related questions | not checked (no search in demo mode) | not checked (same) | n/a | n/a | n/a | n/a | Existing component tests pass; that is not a browser check |

### Memory and profile

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| Profile and preferences | works; TOOLS-9 | works | works: emoji, accents, 1,500 characters | works: text kept, retry works | 401 | only own profile visible | |
| Memory consent | works; TOOLS-9 | works | not checked | works: clear message | 401 | not checked | Off by default |
| Add and view memories | single add works; TOOLS-3 | single add works; TOOLS-3 | works: blank blocked, cut at 300 | works: text kept, retry works | 401 | none visible | |
| Edit a memory | TOOLS-4 | TOOLS-4 | n/a | n/a | n/a | n/a | No such feature |
| Delete one memory | works | works | works: Cancel keeps it | works | 401 | TOOLS-6; nothing deleted | |
| Delete all memories | works | not checked (done on phone) | works: asks first | not checked | 401 | not checked | |

### Other tools

| Journey | Phone | Desktop | Wrong input | Failed network | Signed-out | Another student's data | Notes |
|---|---|---|---|---|---|---|---|
| Folders: create, rename, delete | works | works | works: blank blocked, 80 limit, double-click makes one | TOOLS-8; retry works | 401 | 404, unchanged | TOOLS-13 |
| Move a chat to a folder | menu fits; move not checked | works | not checked | not checked | not checked | refused; TOOLS-10 | |
| Export a chat | TOOLS-5 | works: .md and .docx created, .docx not opened; .txt not checked | not checked | n/a (made in the browser) | n/a | 404 | No "export all my data" exists |
| Import chats | works (Claude file) | works (ChatGPT file) | TOOLS-7; other messages clear | works: retry makes no duplicates | 401 | only into own account | |
| Import profile text | not checked (time) | not checked (time) | not checked | not checked | not checked | not checked | |
| Create image | works after New chat; CHAT-1 | works in an existing chat; CHAT-1 | works: empty blocked | TOOLS-2 | 401 | 404; TOOLS-10 | Demo image only. Claude says "Not available in this app" |
| Ask by voice | not checked (fake microphone, failure case only) | partly: blocked-microphone and "not turned on" messages work | not checked | works: clear message (phone) | 401 | n/a | No real transcription |
| Voice conversation | TOOLS-11, TOOLS-12 | TOOLS-12 | not checked | not checked | 401 | n/a | |
| Read aloud | partly: starts and stops | partly: starts | not checked | not checked | 401 | n/a | Browser speech was stubbed, no audio heard |
| Python tool | not checked (needs a live model) | not checked (same) | not checked | not checked | not checked | not checked | |

## Another student's data

B is signed in and uses A's real ids. The testers signed back in as A in chat, course and tools, and checked A's rows or list in files and plugins: nothing had changed. An unexpected status is noted even when nothing leaked.

| Method | Route | Attempt | Expected | Actual |
|---|---|---|---|---|
| GET, PATCH, DELETE | `/api/conversations/[id]` | Read, rename, archive, move, delete | 404 | 404 |
| PATCH | `/api/conversations/[id]` | Change the model | 404 | 400 `unknown_model`, nothing changed |
| PATCH | `/api/conversations/[id]` | Move B's chat into A's folder | 404 | 400 `save_failed` (TOOLS-10) |
| POST | `/api/chat` | New message or retry in A's chat | 404 | 404 |
| POST | `/api/chat` | Attach A's files | refused or ignored | 200, ids ignored, no sources |
| POST | `/api/chat` | Use A's folder | 404 | 500 `save_failed`, no data (same kind as TOOLS-10) |
| POST | `/api/orbit` | A's ordinary chat id | 404 | 404 |
| GET | `/api/feedback` | B's own list | no A reports | no A reports |
| GET, PATCH, DELETE | `/api/files/[id]` | Read, change, delete | 404 | 404 |
| GET | `/api/files/[id]/preview` | Text and scanned PDF | 404 | 404 |
| POST | `/api/files` | Register A's storage path | refused | 400 `bad_request` |
| POST | `/api/files` | B's path with A's file id | refused | 400 `save_failed`, A's row unchanged |
| GET | `/api/files?projectId=` | A's folder or course | empty or 404 | 200, empty list |
| POST, PATCH | `/api/files`, `/api/files/[id]` | Put B's file in A's folder | 404 | 400 `save_failed` |
| Read, info, sign, delete | Storage API | A's stored file | refused | refused, empty list |
| GET | Database REST `files`, `file_chunks` | A's file | empty | empty |
| GET, DELETE | `/api/courses/[id]` | Read, delete | 404 | 404 |
| PATCH | `/api/courses/[id]` | Edit | 404 | 409, nothing changed |
| not recorded | `/api/courses/[id]/archive` | Archive or restore | 404 | 404 |
| GET, POST | `/api/courses/[id]/assignments/[itemId]` | Open, change a section | 404 | 404 |
| not recorded | `/api/courses/[id]/quiz` | List, open, start | 404 | 404 |
| not recorded | `/api/courses/import`, `/confirm`, `/source` | A's file; into A's course; read the source | 404 | 404 |
| POST | `/api/courses` | B's course linked to A's folder | link dropped | link saved, no A data shown (COURSE-6) |
| GET | `/api/courses`, `/api/course-calendar` | List | only B's | 200, empty |
| POST | `/api/course-calendar` | New event on A's course | 404 | 404 |
| POST, PATCH, DELETE | `/api/course-calendar` | Reuse, edit, delete A's event | 404 | 409, nothing changed |
| GET | `/api/memories`, `/api/profile` | List | only B's | only B's |
| DELETE | `/api/memories/[id]` | Delete A's memory | 404 | 200 `{"ok":true}`, nothing deleted (TOOLS-6) |
| PATCH, DELETE | `/api/projects/[id]` | Rename, delete A's folder | 404 | 404 |
| POST | `/api/projects` | Folder in a course that isn't B's | 404 | 404 (tested with A's folder id, not a real course id) |
| POST | `/api/images` | A's chat | 404 | 404 |
| POST | `/api/images` | A's folder | 404 | 500 `save_failed` (TOOLS-10) |
| GET | `/api/extensions` | List | only B's | only B's |
| PUT | `/api/extensions` | Remove or overwrite A's skill; send A's user id | no effect on A | 200, no effect on A |
| n/a | `/api/github/*`, `/api/notion` | No ids to try: sign-ins are kept only in the browser | n/a | see PLUGINS-1 and PLUGINS-2 |

Opening another student's chat, folder or course by address doesn't apply, because they have no addresses. Moving a chat into A's folder and `POST /api/projects` were tried in an earlier separate session and not rerun with the other tools checks.

**Signed-out use:** the routes tried in each area returned 401 with no data. `/chat`, `/courses` and `/settings` go to `/login`, and `/` shows the landing page. Cells marked "not checked" above are the exceptions.

## Accessibility

| Area | Works | Problems and gaps |
|---|---|---|
| Account and chat | Tab reaches sidebar and chat controls with a visible ring (desktop). Form fields have labels. Escape closes settings, archived chats and the chat menu. | The message box shows focus by its caret only. The closed phone menu may still take Tab focus (seen in markup, not by tabbing). |
| Files | A file can be attached by keyboard (desktop). Escape closes the preview and focus returns. | FILES-9, FILES-12. Small targets: remove 24×24 px, source chips 26 px tall, preview buttons 34 px tall. Labels not reported. |
| Course | Escape closes create, upload and Course options. Focus starts inside dialogs. Inputs have labels. | COURSE-2, COURSE-4. Two back links are 18 px tall on phone. Full keyboard use and visible focus not checked. |
| Plugins and web search | Tabs, search, Connections, install and close buttons are labelled. | PLUGINS-3, PLUGINS-5, PLUGINS-10. Web search controls not checked. |
| Memory and tools | Escape closes Settings. Tab reaches Add with a visible outline. | TOOLS-12, TOOLS-13. Folder and chat row buttons are 28×28 px on phone. |

Screen readers and contrast were not checked. The small targets without a bug id are listed for #146.

## Bugs

"Fix" names the planned PR for #145. "Listed for #146" means it's on a screen that [#146](https://github.com/orbitaileadership/Orbit-AI/issues/146) replaces and isn't fixed here. "No test" reasons: **DOM** means it needs a browser or component test setup, which the repo doesn't have, so the fix PR must add the check.

### P0

**CHAT-1 = FILES-1 = COURSE-1 = TOOLS-1. The first message in a blank chat does nothing.** Phone and desktop. `app/chat/chat-app.tsx:790`.
1. Sign up, or open an app with no chats. A new course section chat does the same when that AI has no chats.
2. Type a question and press Send.
- Expected: it sends. Actual: no request and no message; the text stays in the box. The first image request is ignored the same way.
- Workaround: press New chat, then send. New chat also removes attached files.
- Cause, from code: with no quiz and no open chat, the quiz guard compares two undefined ids as equal and stops. It came in with #115.
- Test: none (DOM). Fix: hotfix branch `feature/145-student-audit-5a`.

**PLUGINS-1. A new account on a shared browser inherits the previous student's plugins and personal skills.** Every page, both sizes. `lib/plugins/state.ts:70-76`; sign-out in `app/login/actions.ts:64-68`.
1. As A, create a personal skill and install Wikipedia. Sign out.
2. Sign up as B in the same browser.
- Expected: B starts with none. Actual, from code: A's list stays in `orbit.extensions`. Because B's account is empty, it's copied into B's account, including the full text of A's skill. The stored data was observed; the account switch was not run.
- Test: none (DOM). Fix: PR 3.

**PLUGINS-2. Connector sign-ins survive sign-out.** Plugins page and chat tools, both sizes. `lib/connectors/zotero.ts:9`, `notion-client.ts:7`, `github.ts:125-145`, `google-drive.ts:38-52`, `onedrive.ts:24`.
1. As A, connect Zotero. Sign out.
2. Sign in as B in the same browser and open Plugins > Zotero.
- Expected: not connected. Actual, from code: sign-ins are stored without a user and never cleared, so B could use A's Zotero, GitHub, Notion, Google or Microsoft connection. When the shared test session changed account, Zotero still showed the first connection (a stubbed one). A deliberate sign-out and sign-in was not run.
- Also, from code only and not reproduced: the connected computer folder and its auto-approve setting ("Don't ask for edits") are kept in the browser the same way (`lib/folder/browser-fs.ts:59-101`). The browser itself may still ask before it allows folder access again.
- Test: none (DOM). Fix: PR 3.

### P1

**CHAT-2 = FILES-2. After a lost connection, "Try again" answers the wrong question or can't work.** Both sizes. `app/chat/chat-app.tsx:1781`, `app/api/chat/route.ts:106,162-166`.
1. In a chat with one answer, lose the connection and send a second question.
2. Reconnect and press Try again.
- Expected: the second question, with its files, is sent. Actual: the reply answers the first question. The second was never saved, although the message says "Your chat is saved". By code, the retry also replaces the first answer.
- In a new chat, Try again sends nothing useful and shows "GPT-6.1 Sol couldn't handle that request." After reload the question and file are gone.
- Test: none (DOM). Fix: PR 5.
- **Fixed in PR 5b.** Try again regenerates only a question the server saved (it sent `meta`). Otherwise it sends the question and its files again as a new turn; in an open chat it reloads the chat first, so nothing is saved twice. Offline says "Your message wasn’t sent", never "Your chat is saved" or "Failed to fetch" (`lib/chat/resend.ts`). Test: `lib/chat/resend.test.ts`.

**CHAT-3. A chat's "..." menu is cut off at the bottom of the list.** Sidebar, both sizes. `components/sidebar-section.tsx:40`.
1. Have one or two chats.
2. Open the last chat's "..." menu.
- Expected: Rename, Archive and Delete. Actual: desktop shows none of them for the last chat; phone shows only Rename on the second-last.
- Test: `components/sidebar-section.chat-audit.test.tsx`. Fix: PR 5.
- **Fixed in PR 5b.** An open section no longer clips its rows, and the menu opens upward when it doesn't fit below (`components/sidebar-section.tsx`, `components/chat-row-menu.tsx`). Tests: `components/sidebar-section.chat-audit.test.tsx` (now a plain `it`), `components/chat-row-menu.test.ts`.

**CHAT-4. Delete removes a chat at once.** Chat menu, desktop (same code on phone). `chat-app.tsx:590`.
1. Open a chat's "..." menu.
2. Press Delete.
- Expected: a confirmation or undo. Actual: permanently gone.
- Test: none (DOM). Fix: PR 5.
- **Fixed in PR 5b.** Delete asks first with `window.confirm`, naming the chat and saying it can't be undone.

**CHAT-5. Failed rename and delete say nothing.** Chat menu, desktop. `chat-app.tsx:590-604`.
1. Lose the connection.
2. Rename a chat, then delete one.
- Expected: an error. Actual: the new name shows but isn't saved, and delete does nothing. No message for either.
- Test: none (DOM). Fix: PR 5.
- **Fixed in PR 5b.** A failed rename puts the saved name back and says so; a failed delete or move says so (offline: "Check your connection"), and the chat stays. The move message no longer mentions migration 0002.

**CHAT-6. Orbit shows "Failed to fetch".** Orbit, phone. `components/orbit-chat.tsx:299`.
1. Open Orbit and lose the connection.
2. Send a question.
- Expected: a plain message. Actual: "Failed to fetch". The question is kept and sending again works.
- Test: none (DOM). Fix: PR 5.
- **Already fixed by #157** (`orbitFailureText`, tested in `components/orbit-chat-screen.test.ts`). Re-confirmed in PR 5b.

**CHAT-7. Losing the connection on sign-in or sign-up replaces the page.** `/login` (phone), `/signup` (desktop). Seen on the dev server only.
1. Fill in the form.
2. Lose the connection and submit.
- Expected: a message with the form kept. Actual: "This page couldn’t load. Reload to try again, or go back." After reloading /login the form is empty.
- Test: none (DOM). Fix: its own `needs-human` PR, because it touches login and sign-up.
- **Fixed in PR 5d.** A sign-in or sign-up request that gets no answer shows "Orbit couldn’t be reached. Check your connection, then try again." (offline: "You’re offline. Reconnect, then try again.") on the same step, including the code steps, and the form keeps what was typed (`keepFormOnFailure` and `submitWithoutReset` in `components/auth-action.ts`). A successful sign-in still redirects. Sign-up keeps both passwords; sign-in keeps the password after a lost connection and clears it after the server rejects it. Passwords are never put in state, storage, the URL or logs. Tests: `components/auth-action.test.ts`, `components/auth-forms.test.tsx`. Real server-action failures and real Supabase are awaiting staging.

**CHAT-10. The model menu runs off the left edge.** Phone, all four apps. `components/model-menu.tsx:86`.
1. Open a chat at 375 px.
2. Tap the model name.
- Expected: the menu fits. Actual: it starts 58–68 px off screen, hiding short model names. Measured, not seen in a screenshot.
- Test: none (needs real layout). Fix: PR 5.
- **Fixed in PR 5b.** #150 fixed the side edges. PR 5b's tester found "More models" opening off the top in a new chat, so the menu now opens up or down, whichever has more room, and scrolls inside that room (`menuPlacement` in `components/model-menu.tsx`). Test: `components/model-menu.test.ts`.

**FILES-3. Files after the 10th are dropped without a message.** Both sizes. `chat-app.tsx:671`, `app/api/chat/route.ts:58,91`.
1. Pick 12 files. Only 10 appear.
2. On desktop, add 2 more and send.
- Expected: a "10 files at most" message. Actual: all 12 show on the message but only 10 are used, and 10 remain after reload.
- Test: none (DOM). Fix: PR 2.
- **Fixed in PR 2.** The composer adds files up to the limit and says how many weren't added (`lib/files/attachments.ts`; the limit is `MAX_MESSAGE_ATTACHMENTS` in `config/files.ts`, also used by `/api/chat`). Test: `lib/files/attachments.test.ts`.

**FILES-4. Removing a folder file fails silently.** Both sizes. `chat-app.tsx:740`.
1. Open a folder > Manage files.
2. Lose the connection and press the file's x.
- Expected: an error. Actual: nothing. By code, the server's message about files used by a course is dropped the same way.
- Test: none (DOM). Fix: PR 2.
- **Fixed in PR 2.** Both Manage files dialogs (chat and sidebar) show a plain message or the server's course message inside the dialog, and the file stays (`removeFile` in `lib/files/messages.ts`). Test: `lib/files/messages.test.ts`.

**FILES-9. On a phone, the reason a file was refused is cut off.** Pending file chip, 375×812.
1. Attach an .exe, an old .doc, a broken PDF, or a 401-page or 25 MB PDF.
- Expected: a readable reason. Actual: 158 px of 247–573 px shows. The rest is in a hover tooltip, which touch doesn't have.
- Test: none (needs real layout). Fix: PR 2.
- **Fixed in PR 2.** A refused file's reason wraps and its chip can use the full row. Test: `components/file-chip.test.tsx`.

**FILES-10. Preview offline shows a raw error and a dead Download button.** Both sizes. `components/document-preview.tsx:25,62`.
1. Lose the connection and open a preview.
2. Or open it first, lose the connection, and press Download.
- Expected: a plain message and a retry. Actual: "Failed to fetch" under "Opening file...", or nothing visible after Download.
- Test: none (DOM). Fix: PR 2.
- **Fixed in PR 2.** The preview says "Couldn't open this file. Check your connection." with Try again; a failed Download shows a message in the dialog. Test: `lib/files/messages.test.ts`.

**COURSE-2. Confirm looks dead when an item has no title.** Both sizes. `components/course-workspace.tsx`, `lib/courses/parse.ts:16`.
1. Create a course and type a name.
2. Add an item, leave its title blank, and press Confirm course.
- Expected: the field is marked. Actual: "Please check the course fields and dates before saving." names no field and shows at the top, 385 px above the screen on phone.
- Test: `app/api/courses/course-audit-create.test.ts` (passes; covers the API refusal, not the screen). Fixed in #146 PR 4a: Confirm marks the field, names the item and moves focus to it (`lib/courses/draft-check.test.ts`, `components/course-workspace.test.tsx`).

**COURSE-3. Course screens show "Failed to fetch".** `components/course-workspace.tsx:14`, `components/course-calendar.tsx:16`, and the quiz and section screens. Screen size not recorded for each action.
1. Lose the connection.
2. Create or load courses, change progress, upload a resource, start a quiz, or save an event.
- Expected: plain wording, as archive and delete have. Actual: "Failed to fetch". Nothing was lost, and the retries tried (create, upload, event, quiz) worked.
- Test: none (DOM; helpers aren't exported). Fix: PR 4.
- **Partly fixed in #146 PR 4a.** Every request in `components/course-workspace.tsx` (`api()`: loading courses, create by hand, Edit course, add section, progress, syllabus import and confirm, removing a resource) and `components/course-calendar.tsx` (`localApi()`: loading, saving and deleting events) now goes through `lib/courses/network.ts`, which says "You’re offline, so nothing was saved. Reconnect, then try again." (or "Orbit couldn’t be reached…" when the browser thinks it is online). Archive and delete use the same wording. The form keeps what was typed. Test: `lib/courses/network.test.ts`. **Still open:** uploading a resource or syllabus (`lib/files/upload-client.ts`), starting or loading a quiz (`components/course-quiz.tsx`). Google and Outlook calendar requests already had their own plain wording. **Also open (found by the #146 PR 4a tester, already on `main`):** when the course list fails to load, for example offline, Courses → Dashboard shows the "Your semester starts here… add your first one" empty state under the offline alert (`components/course-hub.tsx`, `HubEmpty`), so a student with courses could think they are gone and make duplicates. Expected fix: while the list couldn’t load, show a "Courses couldn’t load" state with Reload, like the Quiz tab's, instead of the first-course invitation.
- **Fixed in #145 PR 4.** Quiz requests (`quizApi` in `components/course-quiz.tsx`: loading saved quizzes, Start in selected AI, opening a quiz, loading flashcards) and section workspace requests (`sectionApi` in `components/assignment-workspace.tsx`: loading, creating the section folder, removing a file) use `courseFetch`. A failed resource or syllabus upload says "Upload failed. Check your connection and try again." (`UPLOAD_FAILED`, `lib/files/upload-client.ts`), and when the section folder can't be created first the message names the files. When the course list never loaded, Dashboard, Calendar and All courses show "Courses couldn’t load. Your saved courses are still there." with Reload (one request per press) instead of "Your semester starts here", "No active courses" or "Room to breathe"; this has its own state, so a failed save never hides loaded courses. Tests: `components/course-requests.test.ts`, `components/course-hub.test.tsx`.

**COURSE-9. The menu still covers the screen after Start chat.** Phone. `chat-app.tsx:1481`.
1. Open menu > Courses > a section > Chats.
2. Press Start chat.
- Expected: the chat. Actual: the menu is still open over it. Seen in a screenshot.
- Test: none (DOM). **Fixed in #145 PR 4.** The Courses button in the provider and Orbit menus closes the phone menu before Courses opens, and applying a course launch closes it too (`app/chat/chat-app.tsx`, `components/orbit-chat.tsx`). The launch itself is unchanged. Checked in the browser harness, not by a unit test.

**COURSE-10. An expired session in Courses gives no way to sign in.** `components/course-workspace.tsx:14-17`. Screen size not recorded.
1. Let the session end (simulated with 401 replies).
2. Open Courses.
- Expected: sent to sign in, as chat does. Actual: "Could not complete that action. Please try again." with a Reload that can't help.
- **Fixed in #145 PR 4.** `courseFetch` (`lib/courses/network.ts`) treats 401, 403 (waitlisted) and a redirected response as signed out, the same rule as chat's `handleAuth`. It tells Courses, which goes to `/` once (`router.replace('/')`, then `router.refresh()`), and shows no error. Course list, details, save, delete, archive, calendar events, quiz and section requests all use it. Other errors (400, 404, 409, 500, offline) keep their messages. Test: `lib/courses/network.test.ts`, `components/course-requests.test.ts`. A real expired session is awaiting staging.

**PLUGINS-3. After closing a plugin sheet with Escape, no sheet opens until reload.** Plugins page, both sizes. `components/plugins-page.tsx:348-361`.
1. Open any plugin and press Escape.
2. Open any plugin, "Soon" or Connections.
- Expected: it opens. Actual: nothing happens; the closed dialog stays on the page. Closing with ✕ works. The tester expects the Android Back gesture to do the same.
- **Cause not settled.** The tester blamed state left set after Escape, but line 355 does handle the dialog's close event. Reproduce it in a visible browser before fixing.
- Test: none (needs a real browser dialog). Fix: PR 3.

**PLUGINS-4. A plugin change that isn't saved is lost, but the app says it worked.** Desktop (same code on phone). `lib/plugins/state.ts:32-34`.
1. With one plugin installed, lose the connection and install arXiv. It says "arXiv installed".
2. Reconnect and reload.
- Expected: an error. Actual: arXiv is gone with no message. By code, a new personal skill is lost the same way.
- Test: none (DOM). Fix: PR 3.

**TOOLS-2. An image stays on "Creating image..." when the request fails.** Both sizes. `chat-app.tsx:1150-1176`.
1. Open a chat > Create image.
2. Lose the connection and send a prompt.
- Expected: an error and a retry, with the prompt kept. Actual: still "Creating image..." after 12 seconds, with the box emptied.
- Test: none (DOM). Fix: PR 5.

**TOOLS-3. Double-clicking Add saves a memory twice.** Both sizes. `components/settings-dialog.tsx:169`.
1. Settings > Memory. Type a note.
2. Double-click Add.
- Expected: one. Actual: two.
- Test: none (DOM). Fix: PR 5.

**TOOLS-4. Memories can't be edited (missing feature).** Both sizes. Memory list in `settings-dialog.tsx`; `app/api/memories/[id]/route.ts` has no edit.
1. Settings > Memory.
2. Try to correct a note.
- Expected, per #145: edit. Actual: only Delete.
- Test: none (nothing to test yet). Fix: none planned. **Jake decides** whether delete and add again is enough.

**TOOLS-5. No whole-chat Export on phone.** `chat-app.tsx:1581`.
1. Open a chat at 375 px.
2. Look for Export.
- Expected: available. Actual: hidden; only Download on each answer.
- Test: none (DOM). Fix: PR 5.

**TOOLS-6. Deleting another student's memory answers "ok".** API. `app/api/memories/[id]/route.ts`.
1. As B, send DELETE for A's memory.
- Expected: 404. Actual: 200 `{"ok":true}`. P1 and not P0, because nothing is deleted or shown.
- Test: `app/api/memories/[id]/route.tools-audit.test.ts`. Fix: PR 5.

**TOOLS-9. Turning memory on or off discards unsaved Profile edits.** Seen on phone. `settings-dialog.tsx:445`.
1. Settings > Profile: change Program without saving.
2. Memory: toggle Use memory, then return to Profile.
- Expected: the edit is kept, or a warning. Actual: gone.
- Test: none (DOM). Fix: PR 5.

**TOOLS-11. Voice conversation can't recover once the microphone is allowed.** Seen on phone. `components/voice-mode.tsx`, `lib/voice/listener.ts`.
1. Open Voice conversation with the microphone blocked.
2. Allow it (simulated) and tap Resume.
- Expected: it listens. Actual: it stays on "Paused / Tap the circle to talk".
- Test: none (DOM and audio). Fix: PR 5.

**TOOLS-12. The voice screen ignores Escape and leaves focus behind it.** Both sizes. `components/voice-mode.tsx`.
1. Open Voice conversation by keyboard.
2. Press Escape.
- Expected: focus moves in and Escape closes it. Actual: neither.
- Test: none (DOM). Fix: PR 5.

### P2

**CHAT-8. A message sent while a model change is saving uses the old model.** `chat-app.tsx:545-553`. Screen size not recorded.
1. On a slow connection, pick Luna.
2. Send at once.
- Expected: Luna answers, or sending waits. Actual: Sol answers, then the picker changes. The reply is labelled Sol, so nothing is mislabelled.
- Test: none (DOM). Fix: PR 5.
- **Fixed in PR 5b.** While a chat's model change saves, Send, Enter and the model menu wait, so the message goes to the model the picker shows.

**CHAT-9. Sign-up keeps the old school's error.** `app/signup/signup-form.tsx`. Screen size not recorded.
1. Pick Western and submit another email.
2. Pick Other school.
- Expected: the error clears. Actual: it stays. Both password boxes are also cleared after every error.
- Test: none (DOM). Fix: with CHAT-7 in the `needs-human` PR.
- **Fixed in PR 5d.** Picking another school hides the error shown for the last one; what was typed stays (`app/signup/signup-form.tsx`). Both password boxes now keep their values after an error (see CHAT-7). Test: `components/auth-forms.test.tsx`.

**CHAT-11. Long chat names are cut to 120 characters without notice.** `chat-app.tsx:598`, `app/api/conversations/[id]/route.ts:77`. Screen size not recorded.
1. Rename a chat to more than 200 characters.
2. Reload.
- Expected: a limit while typing. Actual: the full name shows until reload.
- Test: none (DOM). Fix: PR 5.
- **Fixed in PR 5b.** Both rename boxes stop at `CHAT_TITLE_MAX_CHARS` (120, `config/context.ts`), which the server uses too. Test: `app/api/conversations/[id]/route.test.ts`.

**FILES-5. Removed attachments stay stored, and folder files delete without asking.**
1. Attach a file, then press x before sending. Or press New chat, switch app, or refresh during an upload.
2. Separately, in a folder, press x on a file.
- Expected: the unsent file is deleted or can be found; folder removal asks first. Actual: the file stays stored with nowhere to see or delete it. Leaving the chat also loses the typed draft. Folder x deletes at once, and also removes the file from its chat.
- Evidence: at the end, 29 of the test account's 48 files belonged to no chat or folder.
- Test: none (DOM). Fix: PR 2 once **Noah decides the severity**, because this is a privacy and retention question.

**FILES-6. A broken PDF is told to become a PDF.** `app/api/files/route.ts:127`. Server message, so any size.
1. Attach a fake PDF.
- Expected: advice that fits a PDF. Actual: "We couldn't read this file. Try saving it as PDF and uploading that."
- Test: `app/api/files/route.files-audit.test.ts`. Fix: PR 2.
- **Fixed in PR 2.** A PDF gets PDF advice; other documents still get "Try saving it as PDF".

**FILES-7. An empty file says "The upload has no valid size."** `app/api/files/route.ts:74`. Server message, so any size.
1. Attach an empty file.
- Expected: "This file is empty." Actual: the text above, and the stored file is left behind.
- Test: `app/api/files/route.files-audit.test.ts`. Fix: PR 2.
- **Fixed in PR 2.** The server says "This file is empty." and removes the stored object; the browser refuses an empty file before uploading it.

**FILES-8. "Upload finished, but registration failed."** `lib/files/upload-client.ts:98`. Screen size not recorded.
1. Make the save step fail after an upload.
- Expected: plain words. Actual: "Upload finished, but registration failed. Select the same file to retry." Retrying works, but the old red chip stays.
- Test: none (wording and DOM). Fix: PR 2.
- **Fixed in PR 2.** New wording, and picking the same file again replaces its red chip. Tests: `lib/files/upload-client.test.ts`, `lib/files/attachments.test.ts`.

**FILES-11. Files over 6 MB can't upload on a local Supabase.** `lib/files/upload-client.ts:114-115`.
1. On the local stack, attach a 9.5 MB file.
- Expected: it uploads. Actual: it fails, because the port is dropped. Hosted addresses have no port, so production should be unaffected; that is inferred, not tested.
- Test: `lib/files/upload-client.files-audit.test.ts`. Fix: PR 2.
- **Fixed in PR 2** (port kept). A real resumable upload is awaiting staging.

**FILES-12. Folder upload errors appear behind the dialog.** Phone.
1. Open a folder's files.
2. Add an old .doc file.
- Expected: the error is in the dialog. Actual: it shows under the dark backdrop and goes after 6 seconds.
- Test: none (DOM). Fix: PR 2.
- **Fixed in PR 2.** Folder errors show inside the dialog and stay until the next successful action or the dialog closes. Test: `components/course-hub.test.tsx`.

**COURSE-4. Course tabs run off the screen.** Phone.
1. Open a course at 375 px.
- Expected: it's clear there are more tabs. Actual: "Course details" is fully off screen until you scroll sideways.
- Test: none (needs real layout). Fixed in #146 PR 4a: four tabs (Overview, Assignments, Quiz, Details) share the row at 375 px (`components/course-hub.test.tsx` checks the labels; layout checked in the browser).

**COURSE-5. Delete confirmation refuses "-" for an en dash.** `components/course-hub.tsx:30`.
1. Name a course with "–".
2. Delete it, typing "-".
- Expected: accepted. Actual: Delete course stays disabled with no hint.
- Test: `components/course-audit-delete-confirm.test.ts`. **Fixed in #145 PR 4:** each dash (‐ ‑ ‒ – — ― −) counts as one hyphen, like curly quotes count as straight ones; "Chem -- Midterm" still doesn't match "Chem – Midterm".

**COURSE-6. Creating a course saves a folder link the student doesn't own.** API. `app/api/courses/route.ts`.
1. As B, create a course with A's folder id.
- Expected: the link is dropped, as editing does. Actual: it's saved. No A data was shown.
- Test: `app/api/courses/course-audit-create.test.ts`. **Fixed in #145 PR 4:** POST uses `keepOwnedFolders` as PATCH and syllabus confirm do. A course that doesn't exist yet can't contain folders, so every `folderId` is dropped on create, the student's own included (no screen sends one). The student's own section folder keeps its link through PATCH once it is inside the course (`app/api/courses/[id]/route.test.ts`). Real RLS with a second account is awaiting staging.

**COURSE-7. Browser Back leaves Orbit from inside a course.** Screen size not recorded.
1. Open a course.
2. Press Back.
- Expected: the previous course screen. Actual: the page before Orbit.
- Test: none (DOM). Fix: listed for #146, with PLUGINS-7.

**COURSE-8. Manual create and edit talk about extraction.** Screen size not recorded.
1. Create a course manually.
- Expected: wording for manual entry. Actual: "Review your course... Check every extracted field".
- Test: none (wording). Fixed in #146 PR 4a: manual create and edit have their own wording (`components/course-workspace.test.tsx`).

**PLUGINS-5. The Add menu doesn't close with Escape or a tap outside.** Both sizes. `components/plugins-page.tsx:118-127`.
1. Press Add.
2. Press Escape or tap elsewhere.
- Expected: it closes. Actual: it stays open.
- Test: none (DOM). Fix: listed for #146. It is functional, not cosmetic, but it waits because the Plugins page's Add menu is on a screen #146 replaces.
- **Fixed in #146 PR 4b:** Escape (focus back on Add), a tap or click outside, Tab out of the menu and choosing an item close it; arrow keys move between items. Test: `components/plugins-page.simplify.test.tsx`.

**PLUGINS-6. A malformed file name crashes `/api/plugins/read`.** API. `app/api/plugins/read/route.ts:13`.
1. Send `x-file-name: %E0%A4%A` with a text body.
- Expected: a 4xx with JSON. Actual: 500 with an empty body. The app encodes names, so students are unlikely to hit it.
- Test: `app/api/plugins/read/route.plugins-audit.test.ts`. Fix: PR 3.

**PLUGINS-7. Back leaves Orbit from Plugins, and refresh opens a new chat.** Seen on phone. `app/chat/chat-app.tsx`.
1. Open Plugins.
2. Press Back.
- Expected: back to chat. Actual: the page before Orbit.
- Test: none (DOM). Fix: listed for #146.

**PLUGINS-8. Nothing says "Always search first" didn't search.** Found through the API in demo mode. `components/tools-menu.tsx:182-190`, `app/api/chat/route.ts:269-272`.
1. Send a message with web search on while search isn't set up.
- Expected: a visible notice. Actual: an ordinary demo reply with no sources and no notice. In live mode only a note to the model covers this; not checked.
- Test: none (the notice doesn't exist yet). Fix: PR 5.
- **Fixed in PR 5b.** `meta` carries `webSkipped` when no search could run, and the reply shows "Web search isn't set up, so this answer didn't search the web." The live notice isn't saved, so it is gone after a reload. Test: `app/api/chat/route.test.ts`.

**PLUGINS-9. GitHub's sheet says "Public repositories already work" twice.** Desktop. `components/plugin-connect.tsx:62`, `components/plugins-page.tsx:394`.
1. Open GitHub when sign-in isn't set up.
- Expected: once. Actual: twice.
- Test: none (wording). Fix: listed for #146.
- **Fixed in #146 PR 4b:** the sheet says it once, with or without GitHub sign-in set up. Test: `components/plugins-page.simplify.test.tsx`.

**PLUGINS-10. The "Soon" button is small.** Phone. `components/plugins-page.tsx:305`.
1. Open Plugins at 375 px.
- Expected: about 44 px tall. Actual: 54×26 px. The row title opens the same sheet.
- Test: none (needs real layout). Fix: listed for #146.
- **Fixed in #146 PR 4b:** at least 44×44 px, 16px text, and a name that says the plugin isn't available yet. Test: `components/plugins-page.simplify.test.tsx` (classes and name; the size is measured in a browser).

**PLUGINS-11. Outlook's description mentions Western for every student.** `lib/plugins/catalog.ts:157`.
1. Sign up with Other school.
2. Open Plugins.
- Expected: wording for any school. Actual: "Outlook, Hotmail, Live or Western email".
- Test: none (wording). Fix: listed for #146.
- **Fixed in #146 PR 4b:** Outlook and OneDrive say "school or work" account; no plugin text names a school. Test: `components/plugins-page.simplify.test.tsx`.

**TOOLS-7. A damaged .zip shows a library error.** Seen on desktop. `lib/import/history.ts:121`.
1. Settings > Import AI data.
2. Choose a fake .zip.
- Expected: a plain sentence. Actual: "Can't find end of central directory : is this a zip file ?" and a link to the library's documentation.
- Test: `lib/import/history.tools-audit.test.ts`. Fix: PR 5.

**TOOLS-8. Folder errors show "Failed to fetch".** Seen on desktop. `components/folder-browser.tsx`.
1. Rename a folder.
2. Lose the connection and save.
- Expected: "Couldn't save the folder. Try again." Actual: "Failed to fetch". Retry works.
- Test: none (DOM). Fix: PR 5.

**TOOLS-10. Another student's folder id gives 500 or 400, not 404.** API: `POST /api/images` and `PATCH /api/conversations/[id]`.
1. As B, send either with A's folder id.
- Expected: 404. Actual: 500 and 400 `save_failed`. Both are blocked.
- Test: none added; the fix PR can add route tests. Fix: PR 5.

**TOOLS-13. Two folder dialogs share field ids.** `components/project-dialog.tsx:68-73`, used in `folder-browser.tsx:98` and `chat-app.tsx:1853`.
1. Open a chat in a folder.
2. Open its folder settings.
- Expected: every field has a label. Actual: the second dialog's Name and Instructions have none. Found by inspection, not with a screen reader.
- Test: none (DOM). Fix: PR 5.

### Suspected, not reproduced

These come from reading code and are not in the totals.

- Course materials upload has no control on screen: `CourseHub` takes `onUpload` (`components/course-hub.tsx`), and `CourseWorkspace` wires it to `uploadMaterials`, but no button or drop target calls it, since course files moved into sections (October 24). Found in #145 PR 4. Noah decides whether to remove the prop or add a control.

- The Notion window says "Notion connected." before the sign-in is verified (`app/auth/notion/page.tsx:15`).
- If a student closes the Notion window, the button may stay on "Waiting for sign-in…" for up to 5 minutes (`lib/connectors/notion-client.ts:37-58`).
- Plugin Disconnect and Uninstall don't handle a failed Microsoft sign-out (`components/plugins-page.tsx:407,431,528`).
- Moving a chat to a folder doesn't handle a lost connection, so nothing is shown. If the server refuses the move, the student sees "Couldn't move the chat. Make sure migration 0002 has been run." (`app/chat/chat-app.tsx:606-608`). Check and fix in PR 5.

## Tests added

| File | Passing | Known bugs (`it.fails`) |
|---|---|---|
| `app/api/courses/course-audit-create.test.ts` | 6 | none (COURSE-6 fixed in #145 PR 4) |
| `components/course-audit-delete-confirm.test.ts` | 5 | none (COURSE-5 fixed in #145 PR 4) |
| `app/api/files/route.files-audit.test.ts` | 5 | none (FILES-6 and FILES-7 fixed in PR 2) |
| `lib/files/upload-client.files-audit.test.ts` | 2 | none (FILES-11 fixed in PR 2) |
| `app/api/extensions/route.plugins-audit.test.ts` | 9 | none |
| `app/api/plugins/read/route.plugins-audit.test.ts` | 5 | none (fixed in PR 3) |
| `components/plugins-page.plugins-audit.test.tsx` | 3 | none |
| `components/sidebar-section.chat-audit.test.tsx` | 1 | none (CHAT-3 fixed in PR 5b) |
| `app/api/memories/[id]/route.tools-audit.test.ts` | 3 | TOOLS-6 |
| `lib/import/history.tools-audit.test.ts` | 3 | TOOLS-7 |
| **Total** | **34** | **4** |

When a bug is fixed, its `it.fails` test starts failing and must be changed to `it`. The CHAT-3 test checks a CSS class, so rewrite it if the fix moves the menu instead.

## Not checked

| What | Why | What it needs |
|---|---|---|
| Live answers, real usage numbers, limit and trial messages | No live calls allowed | Approved live tests, or seeded usage for the messages |
| Quiz questions, scoring and flashcard export; syllabus extraction; Orbit in course sections | Demo replies don't produce them; Orbit in sections was not tried | Approved live tests |
| Whether a model receives scanned pages as images; answers citing several passages | Demo replies don't show this | Approved live tests |
| Plugin tools, plugin sources, web sources, `[W#]` chips, Related, Python, AI-saved memories | Demo replies never use tools | Approved live tests and a search key |
| Real images, transcription and cloud voices | No provider calls | Approved live tests |
| Real microphone and sound | Blocked in the test browser | A real device |
| GitHub, Notion, Google and Microsoft hand-off | Client ids were removed | Test client ids, and test accounts to finish sign-in |
| Zotero with a real key | Would call Zotero | A test Zotero account |
| Switching accounts in one browser (PLUGINS-1, PLUGINS-2) | Testers shared the browser | A separate browser profile, in PR 3 |
| "Always search first" on screen | The session was shared | A separate session |
| Waitlist, school-only, email code and password reset | Flags and email confirmation were off; reset was not tried | A local run with them on |
| Feedback on phone | The test host was refused with 403. The tester believes the host name caused it, but didn't prove it | A run on plain `localhost` |
| Office previews | Worker not run. The tester found that files under 20 MB are never queued for it | The local worker |
| Password-protected PDF, HEIC, PPTX, XLSX, drag and drop, paste, camera, cloud file pickers | No sample file or not tried | Sample files and a manual run |
| Google and Outlook calendar; .ics export | Not configured; not tried | Test client ids; a manual run |
| Real offline mode, resuming a large upload, a really expired session, two tabs on one course | Simulated or not tried | A manual run |
| Import profile text, and other cells marked "not checked" | Time | A manual run |
| Study modes (Explain, Quiz me from chat, Hints only), "Only use my course material", and working in a folder on the student's computer | Not assigned to a tester, so there is no result at either size | A manual run in PR 5; the computer folder in PR 3 |
| Screen readers, contrast, real devices | Not tried | A manual run |

## "Done when" status

| Condition in #145 | Status |
|---|---|
| Results table covers every journey | **Done, with gaps.** Every journey named in #145 has a row; some cells are "not checked". Some other features a student can reach were not tested and are listed under [Not checked](#not-checked). |
| Every P0 and P1 fixed, or written up for Noah | **Not yet.** None is fixed in this PR. |
| Text and scanned PDFs upload, reach ready, can be asked about, and cite the right passage | **Partly.** Upload, ready, asking (after New chat) and demo `[S1]` citations work. CHAT-1 blocks the first message. |
| A plugin can be enabled and its connect flow reaches the provider | **Partly.** Enabling works. The hand-off was not checked because no client ids were set. |
| A course can be created, filled, quizzed, archived, restored and deleted | **Partly.** All but the quiz passed. The quiz needs a live model. |
| No stuck spinner, raw error text or dead button | **No.** For example TOOLS-2, COURSE-3 and CHAT-1. |
| No student can read or change another's data | **No.** Server routes held, but PLUGINS-1 and PLUGINS-2 carry data over on a shared browser. |
| Lint, typecheck, test and build pass | Results for this PR are in the [handoff](handoffs/2026-12-19-student-audit.md). Each fix PR must pass too. |

## Next

1. Hotfix CHAT-1 on `feature/145-student-audit-5a`.
2. PR 3 (plugins) next, because #146 waits for its privacy fix. Then PRs 2, 4 and 5. All four have bugs to fix.
3. A separate `needs-human` PR for CHAT-7 and CHAT-9.
4. Noah: decide the severity of FILES-5. Jake: decide on TOOLS-4.
