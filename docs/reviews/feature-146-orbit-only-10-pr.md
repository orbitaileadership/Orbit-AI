Part of #146

## Summary

With this PR, students get one chat: Orbit. The four separate chats (ChatGPT, Claude, Gemini and Grok) are removed behind one server setting, along with every place where a student picked an AI. Old chats from those four apps stay readable inside Orbit but can't be continued.

What students can do now, with the switch off:

- **New chats.** Start every new chat in Orbit. Course quizzes, assignment chats and Settings, Import all go there too, with no AI picker.
- **Finding old chats.** Find old ChatGPT, Claude, Gemini and Grok chats in Orbit under **Older chats**, in Search chats and in Archived chats. Older chats loads 200 at a time with "Load more".
- **Reading an old chat.** Open one and read all of it, including files, sources, images and saved Python or Wolfram steps. A line says which AI wrote it and that it is read-only now.
- **Managing old chats.** Old chats can still be renamed, moved, exported, saved to a course, archived, restored and deleted.
- **Getting back.** "Back to Orbit" returns to Orbit exactly as it was: the same chat, draft and attached files. On a computer, Orbit's sidebar stays beside an old chat, with Settings and Sign out. On a phone, the old chat fills the screen and Back to Orbit is the way back.

## The switch, and deploy timing

- **The setting.** `SINGLE_AI_CHATS_ENABLED`, read on the server only, in `config/orbit.ts`. Only `on` keeps the four chats.
  - Unset, or any other value, removes them.
  - If `ORBIT_MODE_ENABLED` is off, the four chats stay.
  - The browser only gets a true/false value from the page; there is no `NEXT_PUBLIC_` variable.
- **⚠️ Deploy timing.** The switch is off when unset. Merging with `SINGLE_AI_CHATS_ENABLED` unset in Vercel removes the four chats in production as soon as main deploys. If that isn't wanted yet, set it to `on` in Vercel before merging.
- **Rollback.** Set `SINGLE_AI_CHATS_ENABLED=on` in Vercel and redeploy, and everything is back as on main. Or revert this PR. Neither changes any data.

## What changed

**Server**
- `config/orbit.ts`: `SINGLE_AI_CHATS` and `singleAIChatsAvailable()`. No other setting changed.
- `.env.example` documents the variable.
- `lib/single-ai.ts` returns a 403 `single_ai_chats_off` refusal.
  - It runs right after sign-in, before any database read or write, rate-limit count, budget reservation or AI call.
  - It logs nothing, and it doesn't reveal whether another student's chat exists.
  - Routes that use it:
    - `POST /api/chat`, for every kind of body;
    - `POST /api/images` without `orbit: true`;
    - `POST /api/import` to anything but Orbit;
    - `POST /api/courses/[id]/quiz` with an AI other than Orbit;
    - `PATCH /api/conversations/[id]` with `modelId`.
- `GET /api/conversations` accepts `provider=older` (every non-Orbit chat) and `provider=all` (every chat).
  - The owner filter, archived flag and paging work as before, and each row says which app it belongs to.
  - The per-app lists are unchanged.

**Screens**
- `app/page.tsx` and `components/student-app.tsx` pass the switch down to the screens.
- `app/chat/chat-app.tsx` is the old-chat screen. With the switch off:
  - **Layout.** It shows read-only in Orbit's neutral colours. There is no app rail, chat list, composer, model menu, voice or Tools.
  - **Removed controls.** No Edit, Continue, Regenerate, Try again, Switch model, Related questions or Python "Run again", and no long-chat notice.
  - **Back to Orbit.** One 44px "Back to Orbit" button.
  - **Errors.** If the chat fails to load, a lasting alert with Try again replaces the toast. A refusal from a stale tab shows its own text instead of signing out.
  - **Focus.** Focus moves to the chat's title when it opens.
- `app/chat/single-ai.ts`:
  - `launchFor`: a course launch for a separate AI opens in Orbit, or reopens the old chat read-only without auto-sending a quiz.
  - `olderLayout`: the old-chat layer sits above Orbit's sidebar and covers only Orbit's chat area on a computer.
  - `patchConvs`: renames and moves made in Orbit's sidebar show up straight away on the old-chat screen.
- `components/orbit-chat.tsx`:
  - **Older chats list.** Each row is 44px, shows the AI's name and has the usual row menu. "Load more" loads the next 200. If the first load fails, a lasting message with Try again shows.
  - **Search and Archived chats** include old chats.
  - **Removed.** No app rail or switcher.
  - **Account menu.** It shows at every size.
  - **Behind an old chat.** On a phone, the closed sidebar can't be tabbed to. The message box gets focus after Back to Orbit, after a new chat, and after archiving or deleting the open old chat.
- Courses, import and settings (`components/course-workspace.tsx`, `course-hub.tsx`, `course-quiz.tsx`, `assignment-workspace.tsx`, `import-history.tsx`, `settings-dialog.tsx`):
  - no AI picker, and new chats start in Orbit;
  - import goes to Orbit;
  - the syllabus, import and plan text is truthful;
  - Archived chats says "Restore a chat to see it in your chat list again."
- With the switch on, every screen is the same as on main.

**Tests and docs**
- New test files:
  - `app/api/single-ai-chats.test.ts` (29)
  - `components/single-ai-off.test.tsx` (42)
  - `app/page.single-ai.test.tsx` (4)
  - `app/chat/single-ai.test.ts` (4)
  - `config/orbit-single-ai.test.ts` (2)
- The student-tester added `components/single-ai-off.tester.test.tsx` (2).
- `vitest.config.mts` gets one line, `test.env: { SINGLE_AI_CHATS_ENABLED: "on" }`, so main's tests run unedited with the switch on. No test from main was edited.
- Docs:
  - `docs/PRODUCT_SPEC.md`, `docs/ORBIT_MODE.md` and `docs/ARCHITECTURE.md` get dated sections, with the earlier text kept.
  - `docs/ORBIT_TOOLS_PLAN.md` gets an "As built" note.
  - The PR 10 section of `docs/handoffs/2026-12-19-orbit-only.md` is updated.
- No dependency, migration, `eslint-disable` or Wolfram variable was added.

## How it was tested

Every check ran through a wrapper script that unsets all AI provider keys and sets `LIVE_MODELS=off`. There were no paid calls and all data was synthetic `@example.test` data.

- `npm run lint`: clean.
- `npm run typecheck`: pass.
- `npm test`: 256 files, 3,202 tests pass.
- `npm run build`: pass, 43/43 pages.

**Student-tester, rounds 1 to 4.** The tester used a scratch harness outside the repo: the real screens with synthetic data, in headless Chrome at 375×812, 768×800 and 1280×800, in light and dark, with the switch off and on. Nothing from the harness is committed.
- Round 1 found 6 bugs:
  - no Settings or Sign out on a computer;
  - leaving an old chat dropped the Orbit chat;
  - only the first 200 old chats could be reached;
  - a failed load looked empty;
  - focus was lost on open;
  - Search doesn't name an old chat's AI. This one is a follow-up.
- Rounds 2 and 3 checked the fixes and found new minor bugs (4, then 2). All were fixed. Rounds 4 and 5 found no bugs; round 5 checked fix round 4 in the test harness.

**Reviewer.**
- Rounds 1 to 3 were CHANGES_REQUESTED. Every item was fixed, including:
  - phone Tab stops behind an old chat;
  - stale titles after a rename;
  - Ctrl+K closing an old chat;
  - focus after archive or delete;
  - folder chips.
- Round 4: **PASS**, HUMAN REVIEW REQUIRED.

**Second-model review** (`a5793d8`): CHANGES_REQUESTED.
- One layering bug was observed: Orbit's sidebar painted over the file preview opened from an old chat.
- Three low items: a long-chat notice that suggested replying, Archived chats promising "continue", and a silent failure when Older chats doesn't load.
- All four are fixed in fix round 4.

Review file: `docs/reviews/feature-146-orbit-only-10.md`. Tester report: `docs/reviews/feature-146-orbit-only-10-tester.md`.

## HUMAN REVIEW REQUIRED

- [ ] **The whole PR.** It removes student-facing features: the four separate chats and every AI picker. It carries `needs-human` and has no auto-merge.
- [ ] **`docs/PRODUCT_SPEC.md`.** A change to the product promise that Jake owns: switching AI models inside one chat no longer applies with the switch off.
- [ ] **`vitest.config.mts`.** The `test.env: { SINGLE_AI_CHATS_ENABLED: "on" }` line that keeps main's tests unedited and running with the switch on.
- [ ] **Production checks.** The approver ticks `docs/ORBIT_TOOLS_PLAN.md` section 13 (below) in production. After merge, Noah confirms the switch-off result in production before any hidden code is deleted.
- [ ] **Deploy timing.** The switch is off when unset (see above). Rollback: set it to `on` and redeploy, or revert. No data changes either way.

## Production checks (`docs/ORBIT_TOOLS_PLAN.md` section 13)

These use real allowance, roughly $1 to $2 in total. Use made-up content and check usage before and after.

- [ ] Ask "What's new with Western's library hours this week?" Expect an answer with web sources and numbered chips. Tap a Related question and expect an answer.
- [ ] Press Stop partway through an answer. It stops and isn't marked complete.
- [ ] Choose Search the web, then keep asking in one long chat. It searches first each time and still follows the chat.
- [ ] Paste a screenshot of a graph and send it with no text, then drag in a file. Orbit describes the graph and names the one AI that read it, and the file attaches.
- [ ] Attach a scanned PDF and ask about page 2. Expect a correct answer that cites the page.
- [ ] Attach a text PDF, then ask a second question about it. Both answers cite the file.
- [ ] In a course, ask about a saved course file. Expect an answer with `[S#]` sources.
- [ ] Turn on Only my course material, then ask something unrelated. It says your material doesn't cover it.
- [ ] Attach a CSV and ask for a chart, then run the code again. Python runs and a chart appears both times.
- [ ] Ask Wikipedia, arXiv, Semantic Scholar and Crossref for one thing each. Each gives a result.
- [ ] Connect GitHub, Google Drive, OneDrive, Notion and Zotero, one at a time. Each can read one item.
- [ ] Ask Gmail and Outlook to write an email to yourself. It shows the email and waits for your yes.
- [ ] Ask Google Calendar and Outlook Calendar to add an event, then Drive and OneDrive to create a file. Each asks first, then does it.
- [ ] Type @ and pick a plugin. Ask "What's due this week?" with a calendar on. Use Add from apps. Each is used in the answer.
- [ ] Turn on each of the six skills, then write one skill and upload one. The answer follows each skill.
- [ ] Connect a folder. Ask for a summary, then a new file. It reads, then asks before writing.
- [ ] Add a short YouTube video and ask about it. Expect an answer, or a clear message that Google is unavailable.
- [ ] Try Explain, Quiz me and Hints only, then a course quiz. Each follows its mode. The quiz shows progress, and Practise what I missed works.
- [ ] Turn memory on and say "Remember that I prefer short answers". In a long chat, ask about something from near the start. "Memory updated" shows. It finds the old message if `SMART_MEMORY_ENABLED` is on, or uses the summary.
- [ ] Retry, regenerate, edit and continue an answer. Each works and old text isn't lost.
- [ ] Rename, move, search, export, save to course, archive and delete an Orbit chat, and import one chat. Each works.
- [ ] Ask for a calculator widget, copy an answer and send feedback. Each works.
- [ ] Connect a folder and choose Don't ask for edits. Sign out, then sign in as a second test student. No plugins, folder, folder setting or chats carry over.
- [ ] Create an image. It appears and stays after a reload.
- [ ] Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud. Each works.

## Not verified yet

- **Real database.** Not checked against a real database, RLS, or signed-out pages in a browser. Local Supabase couldn't start: the network proxy refused its image downloads, and Docker's disk use went past the limit. The route tests cover signed-out access (401), refusal before any lookup with another student's chat id, and the owner filters on `older`/`all`.
- **Course screens.** Course quiz and assignment screens were not checked in a browser. Static render tests cover them.
- **Live models.** No live model test was run; #146 doesn't allow them.
- **Recent fixes in a browser.** Fix round 4 was checked only in the tester's headless-browser harness with stubbed network calls, not in the running app with a real database.
- **Staging and production.** Neither has been checked. Nothing is deployed.

## Follow-ups (not in this PR)

- Search chats and Archived chats don't name the AI an old chat came from. That needs the shared row shapes in `components/search-chats.tsx` and `ArchivedChats` (tester bug 6).
- While an old chat is shown, archiving or deleting Orbit's own open chat from the sidebar closes the old chat being read (`components/orbit-chat.tsx` archiveChat and deleteChat).
- A tab still running main's code treats the 403 as signed out and reloads `/`. The typed message is lost, and the course quiz does the same.
- `app/layout.tsx` metadata still says "GPT, Claude, Gemini and Grok in one place for students."
- With the switch off, the hidden four-chat screen still loads the four apps' lists on every app load. These are wasted reads with no leak.
- On Orbit's own phone home screen, the closed sidebar is still in the tab order. This is older than this PR.
- Read aloud in an old chat uses `/api/speak`, which is metered as before.
- The "Indexing…" file-chip label.
- After Noah confirms the switch-off result in production, delete the hidden code: the rail, pickers, four-chat composer, per-AI themes and `components/model-menu.tsx`, but not `lib/providers`.
- `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` were deleted from Vercel production by the owner, as relayed by the dispatcher session. This PR adds neither.

## Decisions

- Owner's production check that unblocks this PR, relayed by the dispatcher session: https://github.com/orbitaileadership/Orbit-AI/issues/146#issuecomment-7960669448
- Feature-session decisions, which Noah or Jake can overrule (https://github.com/orbitaileadership/Orbit-AI/issues/146#issuecomment-7960865673):
  - the switch's name, place, and default off when unset;
  - turning Orbit off keeps the four chats;
  - old chats are read-only and never continued in Orbit;
  - old chats use Orbit's neutral colours;
  - main's tests run unedited with the switch on.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
