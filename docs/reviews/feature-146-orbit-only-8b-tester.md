# Student-tester report: feature/146-orbit-only-8b (#146 PR 8b), round 1

Part of #146. Tested December 22, 2026 on `feature/146-orbit-only-8b` at `65dd98c`, in the worktree `/home/user/Orbit-AI-8b`, with `next dev -p 3048` (stopped afterwards). Local Supabase. Two synthetic accounts: `student8b1@example.test` (A) and `student8b2@example.test` (B). `LIVE_MODELS` off, demo replies only, no paid or live model call. Browser: headless Chrome through Playwright at 375×812 and 1280×800, light and dark.

**8 bugs found:** 1 blocker, 7 minor. Nothing leaked between students, no Wolfram call was possible, and nothing was sent or written without the student's choice.

## What was faked or stubbed

- **Tool rounds (stubbed).** Demo replies never ask for tools, so a Playwright route answered `POST /api/orbit`. Round 1 went to the real server (a real demo tool turn, so the conversation and reply IDs are real) and its answer was replaced with `meta` plus `tool_calls`. Later rounds got `done`, a never-ending response (for Stop), or a network abort. The route recorded every round body the screen sent.
- **Plugin calls (real, from the browser).** GitHub ran for real against `api.github.com` (public repo `octocat/Hello-World`). Wikipedia and arXiv went through the real `POST /api/plugins/public`, but the server can't reach them from here, so they returned 502 "The service didn't respond. Try again." That shows the failure path, not a real lookup.
- **Gmail write card.** Gmail can only be chosen when Google is set up, so the second dev run used a fake `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (set in the environment of that one process only; `.env.local` unchanged). The AI's `gmail_send` call was stubbed. Accepting it opened Google's sign-in pop-up, which fails here (invalid client).
- **Seeded rows (direct database inserts, user A only):** two four-chat chats with a saved `wolfram_query` step in `tool_log` (one alone, one mixed with a folder step and a GitHub step), an Orbit chat with a Wolfram `tool_log` step, an Orbit chat whose newest reply is `partial` and waiting on `wolfram_query`, an Orbit chat with a saved GitHub plugin step, the course "CHEM 1301 Synthetic" with a course-only chat and a quiz chat, and `memory_enabled = true` on A's profile.

The harness scripts, screenshots and dev logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr8b-r1/` (screenshots in `shots/`). None of them is in the repository.

## Bugs

### 1. Add from apps → GitHub or Zotero reloads the whole page and loses the typed message (blocker)

- **Where:** Orbit composer, Tools → Add from apps, at both sizes. `OrbitAppsPicker` is rendered inside the composer `<form>` (`components/orbit-chat.tsx:1500`, just before `</form>` at `:1501`), and its dialogs contain their own `<form>` (`components/github-dialog.tsx:131`, `components/connector-dialogs.tsx:148,250,257`, `components/mail-dialog.tsx:107`, `components/onedrive-dialog.tsx:83`). The browser console shows React's "In HTML, `<form>` cannot be a descendant of `<form>`. This will cause a hydration error." on every Orbit load, and the Next dev overlay shows "2 Issues". `main` has no nested form here (FolderDialog has none).
- **Steps:**
  1. Sign in as a new student. Orbit opens.
  2. Type "Explain this repo to me" in the message box.
  3. Tools → Add from apps → GitHub.
  4. Type `octocat/Hello-World` and press Enter, or tap Open. (Same with Zotero: paste any key and press Enter or Connect.)
- **Expected:** the GitHub dialog lists the repository's files so the student can add README (it does in the ChatGPT chat).
- **Actual:** the browser does a native GET submit to `/?` and reloads the app. The dialog is gone, the typed message is gone, and no file is added. Seen 4 of 4 times (GitHub and Zotero, Enter and button, 375 and 1280). So no Add from apps source that works locally can add a file in Orbit, and item 23 can't pass. Google Drive (a picker, no form) wasn't reachable here.
- **Test (fails now):** `components/orbit-plugins-tester.test.tsx` ("has no form inside the composer form…").
- **Screenshots:** `shots/apps-github-1280.png` (after the reload), `shots/nested-GitHub-click-1280.png`, `shots/nested-Zotero-enter-1280.png`.

### 2. Talk with Orbit gives the folder reason in a plugin chat (minor)

- **Where:** `voiceButtonState` in `components/orbit-chat.tsx:512` always uses `VOICE_TOOLS_TEXT` (`:74`). 8b passes plugins and plugin chats into it as `tools` (`talk=voiceButtonState({…tools:pythonOn||folderOn||privateChat||pluginsChosen})`), but `ORBIT_PLUGIN_TEXT.voice` is never shown there.
- **Steps:**
  1. In Orbit, type `@wiki`, press Enter to add the Wikipedia chip. Or open a chat that has used a plugin.
  2. Tap the greyed-out Talk with Orbit button.
- **Expected:** "Voice isn't available while a plugin is chosen, or in a chat that has used plugins or apps."
- **Actual:** "Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder." The student never turned on Python or a folder. Seen at both sizes. The server refusal is correct (409 `voice_tools`).
- **Screenshots:** `shots/voice-mention-375-dark.png`, `shots/voice-pluginchat-1280.png`.

### 3. The Plugins page stays on screen after picking another chat or New chat (minor)

- **Where:** `pluginsPage` in `components/orbit-chat.tsx`. `openChat`, `newChat` and the sidebar never clear it (only Back and "Try asking" do).
- **Steps:**
  1. Tools → Plugins → Open Plugins page.
  2. Pick any chat in the sidebar, or press New chat.
- **Expected:** the chosen chat (or a new chat) shows.
- **Actual:** the Plugins page stays. The chat loads behind it, and the student only sees it after pressing "Back to chat". To a student it looks like the sidebar is broken.
- **Screenshots:** `shots/plugins-page-then-sidebar-chat.png`, `shots/plugins-page-then-newchat.png`.

### 4. Settings → Plugins & skills on a phone leaves the sidebar drawer open over the page, and focus lands on the account button (minor)

- **Where:** `openPluginsPage` in `components/orbit-chat.tsx` (near `:1400`) doesn't close the Orbit sidebar (`setSidebar(false)`), unlike the four chats' `openPlugins` (`app/chat/chat-app.tsx:226`). The Settings dialog then returns focus to its opener, so the Back button's `autoFocus` is lost.
- **Steps:**
  1. At 375×812, open the menu (☰), tap the account button, then Settings → Plugins & skills.
- **Expected:** the Plugins page is in view, with focus on "Back to chat".
- **Actual:** the drawer still covers most of the page, and the student has to close it first. At both sizes `document.activeElement` is the account ("S") button, not Back. Back itself works: it returns to the same chat with focus on Tools.
- **Screenshot:** `shots/settings-plugins-375.png`.

### 5. Orbit's Plugins page promises what Orbit doesn't do (minor)

- **Where:** the shared plugin details on `components/plugins-page.tsx`, shown inside Orbit.
- **Steps and actual:**
  1. Open the Plugins page from Orbit and open Wikipedia (installed). It says "Use in chats: The AI uses it when it helps. Type @ to pick it for a message." In Orbit a switched-on plugin is never used on its own (suggest-only).
  2. Open YouTube. Its "Try asking" is "Summarize this lecture: https://youtu.be/…". Tapping it puts that prompt in a new **Orbit** chat, even though Orbit can't watch videos (D6: "never says Orbit can watch videos"). The page does say "Works in Gemini chats".
- **Expected:** in Orbit the copy says Orbit uses a plugin only when chosen, and YouTube's Try asking isn't offered (or opens Gemini).
- **Screenshots:** `shots/plugins-youtube-detail.png`, `shots/yt-try-asking-orbit.png`, `shots/wiki-dialog-1280.png`.

### 6. Orbit chats lose their tool activity when reopened (minor; predates 8b, now covers plugins)

- **Where:** `GET /api/orbit` selects `id,role,kind,image_path,content,status,model_id,orbit_details,seq,attachment_ids,sources` (`app/api/orbit/route.ts:58`). There is no `tool_log`, although `lib/chat/turn.ts:840` saves it for every round.
- **Steps:**
  1. Open the seeded Orbit chat "Orbit GitHub saved activity" (its reply has `tool_log` "Opened octocat/Hello-World"). Or open the seeded "Old Orbit Wolfram chat".
- **Expected:** the reply shows "Used GitHub · 1 step" (or "Used tools" with `Computed "integrate x^2"`), as the four chats do.
- **Actual:** no activity line at all, only the answer. During a live turn "Used GitHub and Wikipedia · 2 steps" shows, then it's gone after a reload. A student can't check later which apps Orbit used, or that an email was sent after they confirmed it. Nothing breaks: both Wolfram chats open and read normally.
- **Screenshots:** `shots/seed-Orbit_GitHub_saved_activity-1280.png`, `shots/seed-Old_Orbit_Wolfram_chat-375-dark.png`.

### 7. "Using GitHub…" stays on while another plugin runs (minor)

- **Where:** `toolStepPhase` in `components/orbit-chat.tsx:143-145` names the first plugin in the round, and the phase is set once per round.
- **Steps (stubbed round):** choose GitHub and Wikipedia in Tools → Plugins. The AI asks for `github_repo_overview` and then `wikipedia_search` in one round (Wikipedia slowed to 2.5 s).
- **Expected:** "Using Wikipedia…" while Wikipedia runs.
- **Actual:** "Using GitHub…" for the whole round.

### 8. The Send and Don't send buttons on a plugin write are under 44px (minor; same component as 8a bug 2)

- **Where:** the confirmation card from `components/folder-activity.tsx`, reused for Orbit plugin writes.
- **Steps (stubbed `gmail_send`):** choose Gmail in Tools → Plugins and ask "Email my prof asking for an extension".
- **Actual:** Send is 71×36 and Don't send is 38 tall, at both sizes. On a phone the bottom of the card also slightly overlaps the composer's top edge, but the buttons can still be tapped. Everything else on the card is right: "Waiting for your OK…" is announced, To, Subject and body are editable (emoji and accents kept), Don't send sends the declined result to the AI, and Stop while waiting ends the reply with no second round.
- **Screenshots:** `shots/write-card-accept-375-dark.png`, `shots/write-card-decline-1280.png`.

## Small things noticed (not counted as bugs)

- "Email my prof asking for an extension" doesn't suggest Gmail: the rule needs "my email", "gmail" or "email to/from/about". Natural student wording often misses it.
- Plugins chosen under Tools → Plugins ("for this chat") are forgotten after a reload or after switching chats. The chat stays sticky on one AI, but a follow-up is sent with no plugin.
- In a course-only chat, Tools still lets you choose a plugin. It is refused only after sending, with a clear message and the text kept.
- The @mention list doesn't tell a screen reader which option is highlighted: the message box has no `aria-activedescendant`, `aria-controls` or `aria-expanded`, and the options aren't focusable. This is the four chats' component, moved unchanged. Arrow keys, Enter, Tab and Escape all work.

## What passed

Both sizes, light and dark, with no sideways scroll on any screen checked (`scrollWidth - clientWidth = 0`).

- **Tools order (D7):** Add files, Add from apps, Search the web, (Only my course material), Create image, Run Python, Folder, Plugins, then Thinking level. Plugins shows "None", or "On: GitHub, Wikipedia" with a tick. A quiz chat offers neither Add from apps nor Plugins, shows no @ list and no suggestion.
- **Plugin chooser:** it lists only installed, set-up plugins with tools (GitHub, Wikipedia, arXiv; Gmail only with Google set up), as 44px checkboxes with `aria-checked`. Done and Escape return focus to Tools. "Open Plugins page" opens the page inside Orbit. The chips "Plugin: GitHub" are 44px, with "Stop using GitHub in this chat" as their label.
- **@mention:** `@` lists the installed plugins, and typing narrows them ("ar" → arXiv). ArrowDown and Enter pick one, Escape closes the list, and focus stays in the box. The 44px chip "Wikipedia ✕" appears. With no plugins it says "No plugins installed yet. Browse plugins". The send carries `plugins` and `mentions`.
- **"Use Wikipedia for this?":** it shows for "What does Wikipedia say about osmosis?" (44px), never together with the search suggestion. Accepting it keeps focus in the box and shows "Wikipedia: this message ×". The send carries `plugins:["wikipedia"]` once. Without accepting, nothing is sent with plugins. Double-clicking it gives one chip, and double-clicking Send sends one request.
- **Plugin turns:** GitHub read the real public repo, and "Using GitHub…" was announced. Wikipedia and arXiv failures showed "Used Wikipedia · 1 step · 1 failed" and the answer still finished. Round 2 carried exactly the turn's plugins. "One AI reads this: Grok 4.7 (xAI)." and, with memory on, "Orbit doesn't save memories from chats that use your folder or apps." showed before sending and in the plugin chat.
- **Stop and network failures:** Stop mid-round gave "This answer didn't finish." and "Stopped locally. A dispatched answer may still finish and use allowance…". A network drop on round 2 gave "The connection dropped before Orbit finished…". Offline on round 1 gave "You're offline or the connection dropped. Your message wasn't sent. Try again.", kept the text and the chip, and the retry worked. No spinner was left running.
- **Plugins page inside Orbit:** Back returns to the same chat with focus on Tools (at both sizes, keyboard only). "Try asking" (Wikipedia) starts a new Orbit chat with the prompt in the box and focus there. There is no Wolfram listing, and no "Admin: set WOLFRAM_APP_ID", in Orbit or in the ChatGPT chat.
- **Add from apps list:** no YouTube. GitHub and Zotero are enabled. Google Drive, OneDrive, Outlook, Outlook Calendar, Gmail, Google Calendar and Notion say "Coming soon". Escape returns focus to Tools. (Picking a file fails: bug 1.)
- **Skills:** Citation formatter and an own skill ("Pirate tutor ⚓ éèà", with a marker phrase and an emoji) were sent as `skills` with an Orbit question. The marker phrase never appeared in the dev log. A demo reply can't show the answer following a skill, and the prompt isn't visible from the browser.
- **Course-only:** a plugin in a course-only chat is refused with "Plugins can't be used with Only my course material. Turn one of them off and send again.", and the text is kept.
- **Old Wolfram chats:** the four-chat chats open normally. The Wolfram-only one shows "Used tools · 1 step" with `Computed "2+2"`. The mixed one shows "Used GitHub and your folder · 3 steps", listing the Wolfram step with its label. There is no Run again, Retry, Connect or Install control. The Orbit chat waiting on `wolfram_query` opens as "[Incomplete answer]", and a follow-up works. A round naming `wolfram_query` gets 400.
- **API checks (curl, ledger rows 0 before and after):**
  - `POST /api/plugins/public` with `wolfram_query`: 400 when signed in, 401 when signed out.
  - `GET /api/plugins/public`: `{"ready":[]}` when signed in, 401 when signed out.
  - `PUT /api/extensions` with `wolfram`: 400.
  - `POST /api/orbit` with `plugins:["wolfram"]`, `["youtube"]`, duplicate plugins, a mention that isn't chosen, an unknown `appFiles` ID, or Continue with plugins: 400.
  - `startQuiz` with plugins: 400 `tools_quiz_chat`. Voice with plugins, or voice in a plugin chat: 409 `voice_tools`. Course-only with plugins: 400 `course_only_tools`.
  - `GET /api/orbit` reports `usedApps:true` for a real plugin chat.
- **Signed out:** `/api/orbit` (GET and POST), `/api/orbit?tools=files`, `/api/extensions`, `/api/plugins/public` and `/api/conversations/<id>` all return 401. `/chat` redirects to `/login`.
- **Another student:** B gets 404 for A's Orbit chat (GET, POST with plugins, voice, `?tools=files`) and for A's four-chat chat, and 400 for a round on A's reply. On a shared browser, after A signs out, `orbit.extensions` is cleared. B then sees "Plugins: None", no @ options, no suggestion, no skills sent and none of A's chats.
- **Four chats regression:** @GitHub picks a 32px chip as before, and every installed plugin is still sent on every question with `mentions:["github"]`. Add from apps still lists YouTube, and GitHub's Open works with no reload.

## Not checked, and why

- **Real answers following a skill, and real plugin rounds chosen by an AI:** need live models (not allowed on #146).
- **Wikipedia, arXiv, Semantic Scholar and Crossref results:** the server can't reach them from this sandbox (502). Only the failure path was seen.
- **Signed-out app ("Sign in to <app> again to use it."), Google, Microsoft and Notion pickers, Google Drive in Add from apps:** need real OAuth clients and test accounts. With a fake Google client, accepting a Gmail write opened Google's error pop-up and returned "The student closed Google's permission window, so nothing was changed."
- **The app-file memory rule (D5) and "One AI reads this" for an app file:** blocked by bug 1 (no app file could be attached).
- **Out of allowance and the no-room message for plugins:** demo replies can't reach the limits.

## Test files

- Added `components/orbit-plugins-tester.test.tsx`. It fails now (bug 1).

---

# Round 2

Tested December 22, 2026 on `feature/146-orbit-only-8b` at `4f105a6`, same worktree, accounts and seeds as round 1, with `next dev -p 3048` (stopped afterwards). `LIVE_MODELS` off, demo replies only, no paid or live model call. Headless Chrome through Playwright at 375×812 and 1280×800, light and dark. For the write card only, the dev process got a fake `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in its own environment (`.env.local` unchanged). Tool rounds and the `gmail_send` call were stubbed as in round 1.

**1 bug found (minor).** Round 1's bugs 1 to 7 are fixed. Bug 8 is fixed for button size, but on a phone the card still sits partly under the composer when it first appears.

## Bug

### R2-1. On a phone, the Orbit write card stops short of the bottom, so Send and Don't send are cut off until the student scrolls (minor; what's left of round 1 bug 8)

- **Where:** the Orbit transcript at 375×812 (also 375×667), light and dark. The auto-scroll effect in `components/orbit-chat.tsx:924-930` (`bottom.current?.scrollIntoView` on `[messages,phase]`) doesn't bring the card fully into view. When the card appears, focus is on `<body>` and no activity disclosure is open, so the effect's early return isn't the cause. The four chats (ChatGPT) and Orbit at 1280×800 show the whole card.
- **Steps (stubbed `gmail_send`, as in round 1):**
  1. Sign in at 375×812. Orbit opens.
  2. Tools → Plugins, tick Gmail, then Done.
  3. Type "Email my prof asking for an extension" and send. The AI asks for `gmail_send`.
- **Expected:** the whole card is visible above the composer, with Send and Don't send clear of it.
- **Actual:** the transcript stays at `scrollTop` 138 of 216. The buttons are at y 462–506 and the transcript ends at y 495, so the bottom 11px of both buttons and the bottom of the card are hidden. The composer, which carries "Plugin: Gmail", "One AI reads this…" and the memory line, starts at y 499. The buttons can still be tapped (their centres hit-test), and scrolling the transcript shows the whole card clear of the composer. Button sizes are right: Send 71×44, Don't send 114×44, with no overlap between them.
- **Screenshots:** `shots/write-card-orbit-375-dark.png` (on arrival), `shots/write-card-scrolled-375x812.png` (after scrolling).
- **Test:** none. It's scroll position in a real layout, which jsdom can't show.

## Round 1 bugs re-checked

1. **Add from apps (was a blocker): fixed.** GitHub with `octocat/Hello-World` and Enter, at both sizes in light and dark: no page reload (0 `load` events), the typed "Explain this repo to me 🙂 é" is kept, and README is listed and added (chip "octocat-Hello-W… Ready"). No nested-form console error.
   - The composer shows "One AI reads this: Grok 4.7 (xAI)." and "Orbit doesn't save memories from chats that use your folder or apps." Removing the chip removes both lines.
   - The send carries `appFiles` equal to `attachmentIds`, and it goes as one file turn to one AI: one POST, meta `modelId: xai-default`, no tool rounds. The saved reply's `orbit_details.tools` is `["app"]`.
   - Afterwards the chat counts as an app chat, in the live chat and after reopening it from the sidebar. Voice gives "Voice isn't available while a plugin is chosen, or in a chat that has used plugins or apps." (`POST` with `voice` gets 409 `voice_tools`), the memory line shows, and follow-ups stay on `xai-default`.
   - Memory: `memories` has 0 rows for those chats, with `memory_enabled = true`. But Orbit's demo replies never save memories (`lib/chat/turn.ts:836` needs `live`), so this check can't tell the app rule apart from demo mode. Confirming it needs live models.
   - Zotero with Enter (fake key): no reload, the message is kept, and the dialog says "A Zotero key is 24 letters and numbers."
   - GitHub unreachable: the dialog says "Couldn't reach GitHub. Check your connection.", and Open works once back online. Sending with an app file while offline gives "You're offline or the connection dropped. Your message wasn't sent. Try again." and keeps the text and the file. The retry sends `appFiles`.
2. **Voice reason: fixed.** The plugin reason shows with an @mention chip, in the seeded plugin chat and in app chats.
3. **Plugins page closes: fixed.** Picking a chat in the sidebar, New chat (focus on New chat), and opening the course "CHEM 1301 Synthetic" all close it, at both sizes.
4. **Settings → Plugins & skills: fixed.** At 375 the drawer is closed. At both sizes focus lands on "‹ Back to chat".
5. **Orbit copy: fixed.** In Orbit, Wikipedia and GitHub say "Orbit is suggest-only: it uses this plugin only when you choose it in Tools → Plugins, @mention it, or accept a suggestion." YouTube has no Try asking (its "Works in Gemini chats" note stays). In the ChatGPT chat the wording is unchanged ("The AI uses it when it helps…"), and YouTube keeps Try asking.
6. **Step label: fixed.** With GitHub and Wikipedia in one round (each call slowed to 2.5 s), the label follows the running call in both orders: "Using GitHub…" changes to "Using Wikipedia…" when Wikipedia's request starts, and the other way round.
7. **Write card: size fixed.** The buttons are 44px tall with no overlap, at both sizes, light and dark, in Orbit and in a ChatGPT chat. The phone scroll issue is R2-1 above.
8. **Reopened chats: fixed.** "Orbit GitHub saved activity" shows "Used GitHub · 1 step", "Opened octocat/Hello-World · Done". "Old Orbit Wolfram chat" shows "Used tools", `Computed "integrate x^2"`. There's no Run again, Retry, Connect, Send or Allow control, and no "Waiting for your OK". "Old Orbit waiting Wolfram" opens as incomplete, with no card waiting.

## Other checks

- **Course-only:** in a course-only chat, Tools has no Plugins, `@` opens no list, and the "Use Wikipedia for this?" suggestion doesn't show. In a course chat with an @Wikipedia chip and GitHub chosen, turning on Only my course material removes both chips and shows "Plugins are off while Only my course material is on." The send then carries no `plugins` or `mentions`. Add from apps is still offered in course-only. The server accepts app files there as attachments, which matches decision 5, since that decision covers plugins only.
- **@ list:** `aria-activedescendant` moves GitHub → Wikipedia → arXiv → Wikipedia with ArrowDown, ArrowDown, ArrowUp. It points at a `role=option` with `aria-selected=true`, `aria-controls` names the list, and Escape clears all of it. Same in Orbit and ChatGPT. The box still has no `aria-expanded` (noted in round 1, not counted).
- **Isolation (curl as B with A's IDs):** GET, POST with plugins, voice preview, `?tools=files` and DELETE on A's app chat give 404. A's app file as B's `attachmentIds`/`appFiles` gives 404 `attachment_unavailable`, and `GET /api/files/<A's file>` gives 404. A round on A's reply gives 400.
- **Wolfram:** `POST /api/plugins/public` with `wolfram_query` gives 400, or 401 when signed out. `PUT /api/extensions` with wolfram gives 400. `POST /api/orbit` with `plugins:["wolfram"]` or `["youtube"]` gives 400, and a round with `wolfram_query` gives 400.
- **Signed out:** GET and POST on `/api/orbit`, `?tools=files`, `/api/extensions`, `GET /api/plugins/public` and `/api/conversations/<id>` give 401. `/chat` returns 307 to `/login`.
- **Other bad requests:** `appFiles` not in `attachmentIds`, and Continue with `appFiles`, give 400.
- **Four chats:** @GitHub sends every installed plugin with `mentions:["github"]`. Add from apps lists YouTube, and GitHub's Open lists the files with no reload.
- No sideways scroll on any screen checked.
- Unit tests: `components/orbit-plugins-tester.test.tsx` (it failed in round 1), `components/orbit-plugins-r1.test.tsx`, `components/orbit-plugins.test.tsx` and `app/api/orbit/plugins-route.test.ts` pass (77 tests).

## Noticed, not counted

- The seeded chat "Orbit GitHub saved activity" has a "hi" reply from Claude Haiku 5.5 after its GitHub reply. It was written at 05:42 during round 1, and its source isn't known. Now every follow-up in that chat and in new app chats goes to Grok 4.7, and the composer honestly says "More than one AI has read files or apps in this chat: Grok 4.7 (xAI), Claude Haiku 5.5 (Anthropic)."

## Not checked, and why

- **That app chats save no memories in a live reply:** needs live models (demo Orbit never saves memories).
- **Real Zotero, Google Drive, OneDrive, Notion and mail pickers:** need real accounts or OAuth clients.

Harness scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr8b-r2/` (not in the repository).

## Test files

None added or changed in round 2.

---

# Round 3

Tested December 22, 2026 on `feature/146-orbit-only-8b` at `4f0caa1`, same worktree, accounts and seeds as rounds 1 and 2, with `next dev -p 3048` (stopped afterwards). `LIVE_MODELS` off, demo replies only, no paid or live model call. Headless Chrome through Playwright at 375×812, 375×667 and 1280×800, light and dark. For the write card only, the dev process got a fake `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in its own environment (`.env.local` unchanged). Tool rounds and the `gmail_send` call were stubbed as in rounds 1 and 2.

**1 bug found (minor).** R2-1 is fixed for the case round 2 measured (375×812, short email). When the card is taller than the space above the message box, its top (the heading, To and Subject) is off screen.

## Bug

### R3-1. When the email card is taller than the space above the message box, its heading, To and Subject are scrolled off the top (minor)

- **Where:** the Orbit transcript at 375×667, light and dark, and at 375×812 when the email body is long. `EmailDraftCard` in `components/folder-activity.tsx:205-238`. The text box has at least 4 rows and grows to 14 (line 228), so the card is 337px tall with a short body. At 375×667 the transcript only shows 286px (y 64 to 350) once the message box has grown to hold "Plugin: Gmail", "One AI reads this…" and the memory line. The R2-1 fix keeps the end of the transcript in view, so the buttons stay visible and the top of the card is cut off.
- **Steps (stubbed `gmail_send`, as in round 2):**
  1. Sign in at 375×667. Orbit opens.
  2. Tools → Plugins, tick Gmail, then Done.
  3. Type "Email my prof asking for an extension" and send. The AI asks for `gmail_send` with a 2-line body.
- **Expected:** the whole card is visible above the message box as soon as it appears, including who the email goes to.
- **Actual:** the card's top is at y −43 and the transcript starts at y 64, so the top 107px are hidden: "Send this email?", "Nothing is sent until you click Send" and the To line (`prof.synthetic@example.test`). The Subject line, body, Send and Don't send are visible (buttons end at y 283, transcript ends at y 350). A student can press Send without seeing who the email goes to, unless they scroll up. The same happens at 375×812 with a 9-line body: the card's top is at y −54 and 118px are hidden (heading, To and Subject). In a long chat the result is the same.
- **Note:** a 337px card can't fit in 286px, so this needs a smaller card or a different scroll target (for example the card's top), not another scroll fix. The case the brief describes (375×812, short body) passes.
- **Screenshots:** `shots/card-settled-375x667.png`, `shots/longbody-settled-375x812.png`.
- **Test:** none. It's scroll position in a real layout, which jsdom can't show.

## R2-1 re-checked

- **375×812, light and dark, new chat and after three demo replies:** fixed. On arrival and at every sample up to 3 s, the card runs from y 102 to 439, Send and Don't send end at y 428, the transcript ends at y 495 and the message box starts at y 499. The transcript is at its end (`scrollTop` 216 of 216, or 1500 of 1500 in the longer chat). In dark mode the smooth scroll was still running at the first sample (card bottom 563, buttons 552, transcript end 573), so the whole card was already visible, and it settled within 150ms. Focus stays on `<body>`. No sideways scroll.
- **375×667, light and dark:** Send and Don't send are fully visible, but the top of the card isn't (R3-1).
- **1280×800, light and dark:** the whole card is visible at every sample (settled: card from y 162 to 475, transcript end 531, message box 535).
- **Long chat, scrolled up, typing several lines:** at 375×812, 375×667 dark and 1280×800, after five demo replies I scrolled to 40% and typed seven lines with Shift+Enter (with accents and emoji). The message box grew, the transcript got 120px shorter, and `scrollTop` stayed put (1034, 1092 and 552). The top visible element didn't move. Clearing the box didn't move it either.
- **At the end while a reply streams in:** I checked every animation frame through three demo replies at 375×812 and 1280×800. After each content jump the gap to the end opens for at most about 330ms while the smooth scroll runs, then returns to 0. Every reply finished with the gap at 0. Typing six lines at the end also kept the gap at 0.
- `components/orbit-scroll-r2.test.tsx` passes.

## Regression pass

- **Add from apps → GitHub `octocat/Hello-World`, Enter, README (375×812 dark, 1280×800 light):** 0 page reloads. "Explain this repo to me 🙂 é" is kept, README (1 KB) is listed and added, and "One AI reads this: Grok 4.7 (xAI)." and the memory line show. The send carries `appFiles` equal to `attachmentIds`, with one POST and no tool rounds. Meta has `modelId: xai-default`.
- **Voice refusal:** after the GitHub app turn, with an @Wikipedia mention and in the seeded plugin chat, the message is "Voice isn't available while a plugin is chosen, or in a chat that has used plugins or apps."
- **Plugins page closing:** picking a chat, New chat (focus on New chat) and opening "CHEM 1301 Synthetic" each close it, at both sizes. Settings → Plugins & skills puts focus on "‹ Back to chat". At 375 the drawer is closed.
- **Isolation, curl as B with A's IDs:** GET conversation, `GET /api/orbit?conversationId`, POST with plugins, voice, `?tools=files` and DELETE give 404. A's app file as B's `attachmentIds`/`appFiles` gives 404 `attachment_unavailable`, and `GET /api/files/<id>` gives 404. A round on A's reply gives 400. A's chat still exists afterwards, and B's chat list doesn't include it. In the browser, B sees none of A's chat titles, even with A's ID in the URL, and the plugin chooser says "No plugins with tools are installed and connected yet."
- **Wolfram:** `POST /api/plugins/public` with `wolfram_query` gives 400, or 401 when signed out. `PUT /api/extensions` with wolfram gives 400. `POST /api/orbit` with `plugins:["wolfram"]`, `mentions:["wolfram"]` or `plugins:["youtube"]` gives 400. A round with a `wolfram_query` result gives 400.
- **Signed out:** GET and POST `/api/orbit`, `/api/extensions` and `/api/conversations/<id>` give 401. `/chat` returns 307 to `/login`.
- No sideways scroll on any screen checked.
- Unit tests: `components/orbit-scroll-r2.test.tsx`, `components/orbit-plugins-tester.test.tsx`, `components/orbit-plugins-r1.test.tsx`, `components/orbit-plugins.test.tsx` and `app/api/orbit/plugins-route.test.ts` pass (82 tests).

## Noticed, not counted

- If the student scrolls up while a reply is streaming, every new chunk still scrolls the transcript back to the end. This comes from the existing `[messages,phase]` effect (`components/orbit-chat.tsx:934-941`) and was there before this fix. The new resize watcher doesn't change it.

## Not checked, and why

- **That app chats save no memories in a live reply:** needs live models.
- **Real Gmail send, real OAuth pickers:** need real OAuth clients and test accounts.
- **A real phone keyboard:** a headless browser has no on-screen keyboard, so how the card fares when the keyboard shrinks the viewport wasn't seen.

Harness scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr8b-r3/` (not in the repository).

## Test files

None added or changed in round 3.

---

# Round 4

Tested December 22, 2026 on `feature/146-orbit-only-8b` at `21d8c95`, same worktree, accounts (`student8b1@example.test`, `student8b2@example.test`) and seeds as rounds 1 to 3, with `next dev -p 3048` (stopped afterwards). `LIVE_MODELS` off, demo replies only, no paid or live model call. Headless Chrome through Playwright at 375×667, 375×812 and 1280×800, light and dark. The dev process got a fake `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in its own environment (`.env.local` unchanged). Tool rounds and the `gmail_send` call were stubbed as before. New this round: Google's sign-in script and the Gmail API were stubbed in the browser too, so the click on Send reaches the Gmail request and I could read the address it actually sends to.

**1 bug found (minor, already on `main`, not from this PR).** R3-1 is fixed. The privacy checks fail closed as the review asked.

## Bug

### R4-1. A reply card with an empty To shows a plain "Send" that is enabled, and pressing it fails (minor, already on `main`)

- **Where:** `EmailDraftCard`, `components/folder-activity.tsx:243` (Send is enabled for a reply with an empty To) and `lib/connectors/mail-calendar.ts:176` (sending needs an address). The rule came in with PR 8a (#172) and is on `main`. Seen in Orbit at 375×667.
- **Steps (stubbed tool round):**
  1. Sign in at 375×667. Tools → Plugins, tick Gmail, then Done.
  2. Send "Email my prof asking for an extension". The AI asks for `gmail_send` with `reply_to` set and an empty `to` (`{to:"", subject:"", body:"Thanks, I will be there — Étudiant", reply_to:"synthetic-msg-0"}`).
  3. Press Send.
- **Expected:** either the card fills in the person being replied to and Send names them, or Send stays disabled until there's an address.
- **Actual:** the To box is empty with the placeholder "The person you're replying to", and the button reads just "Send", with no recipient, and it's enabled. Pressing it closes the card. The step fails with "Error: Who should it go to? Add an email address." Nothing is sent, so no email goes to anyone the student didn't see. But the placeholder suggests Orbit knows who to reply to, and the student only learns otherwise after pressing Send.
- **Test:** none added (it was already on `main`). Screenshot: `shots/reply-orbit-375x667-reply.png`. The script is `t1r.mjs` in the scratch folder.

## R3-1 re-checked: fixed

Measured once the card arrived, after editing To, and after Send, in Orbit and ChatGPT:

| Case | Send reads | Send box | Don't send | Send fully visible | Sideways scroll |
|---|---|---|---|---|---|
| Orbit 375×667 light / dark, short email | Send to prof.synthetic@example.test | 308×44 | 114×44 | yes (y 187–231; transcript 64–350) | 0 |
| Orbit 375×812 light / dark, 10-line body, 130-character address | Send to maximilienne…example.test (wraps to 4 lines) | 317×132 | 114×44 | yes (y 244–376; transcript 64–495) | 0 |
| Orbit 1280×800 light, short | Send to prof.synthetic@example.test | 308×44 | 114×44, beside it | yes | 0 |
| Orbit 1280×800 dark, long | Send to maximilienne…example.test (2 lines) | 710×60 | 114×44, below | yes | 0 |
| ChatGPT 375×812 light, short | Send to prof.synthetic@example.test | 315×44 | 117×44 | yes, whole card visible | 0 |
| ChatGPT 375×667 dark, long | Send to maximilienne…example.test | 317×132 | 117×44 | yes | 0 |
| ChatGPT 1280×800 light, short | Send to prof.synthetic@example.test | 315×44 | 117×44 | yes, whole card visible | 0 |

- Send and Don't send never overlap. The card never scrolls sideways (`scrollWidth` equals `clientWidth`) and the button text is never clipped. As round 3 found, the heading and To line are still above the visible area at 375×667 and with a long body at 375×812, but Send now names the recipient there.
- **It updates as To changes** (every case above): clearing To gives "Send", disabled. Typing `tä.synthétique+r4@example.test, second.ta@example.test` gives "Send to tä.synthétique+r4@example.test, second.ta@example.test" right away (317×84 at 375, one line at 1280). Spaces only give "Send", disabled. The button's accessible name matches the text.
- **What is actually sent matches the label:** with Google sign-in and the Gmail API stubbed, I changed To to `new.prof@example.test` and pressed "Send to new.prof@example.test". The Gmail request had `To: new.prof@example.test`, and the tool result said "Sent to new.prof@example.test … The student edited the draft before confirming." I saw the same in Orbit at 375×667 and 1280×800, and in ChatGPT at 375×812 and 1280×800. Double-clicking Send sent one email and one round.
- **Keyboard:** Tab from To goes Cc → Subject → Email text → "Send to …" → Don't send.
- **Contrast:** white text on `rgb(21,87,224)` is 6.0:1 (light). `rgb(10,10,10)` on `rgb(77,163,255)` is 7.5:1 (dark).

## Privacy checks fail closed

**Plugin chat with an unparseable reply.** I took student A's Orbit Wikipedia chat (`47e7bd3c-…`), renamed it "R4 wolfram rewritten chat" and set its saved reply's `orbit_details.plugins` to `["wolfram"]` in the local database.
- `GET /api/orbit?conversationId=…` gives `usedApps: true`.
- `POST /api/orbit` with `voice:true` gives 409 `{"error":"voice_tools","tool":true}`.
- A follow-up through curl and from the screen (375×812 light, 1280×800 dark) goes to the tool path with one AI: meta has `orbit: true`, `modelId: xai-default` and `details.version: orbit-tools-v1`. A plain new Orbit chat gives `path: "legacy"`, for comparison.
- On screen, after opening the chat from the sidebar: "One AI reads this: Grok 4.7 (xAI)." and "Orbit doesn't save memories from chats that use your folder or apps." show, before and after typing and after the follow-up. Talk with Orbit shows "Voice isn't available while a plugin is chosen, or in a chat that has used plugins or apps." and sends no request. The chat loads with no page error, and nothing scrolls sideways.

**Folder chat without `demo`.** I made a folder chat with a demo POST (`folder: {name: "Synthetic notes R4"}`, saved `tools: ["folder"]`), renamed it "R4 folder no-demo chat" and removed `demo` from the saved reply's details.
- `GET` gives `usedFolder: true`. Voice POST gives 409 `voice_tools`. A follow-up goes to the tool path with one AI (`orbit-tools-v1`, xai-default).
- On screen at both sizes: the one-AI line, the memory line and "Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder." show.

## Regression pass

- **Add from apps → GitHub `octocat/Hello-World`, README (375×812 dark, 1280×800 light):** same as round 3. No page reload, "Explain this repo to me 🙂 é" is kept, README (1 KB) is added, the one-AI and memory lines show, the send carries `appFiles` equal to `attachmentIds` in one POST, and meta has `modelId: xai-default`. Voice is refused afterwards.
- **Plugins page closing (375×812 dark, 1280×800):** picking a chat, New chat (focus on New chat) and opening "CHEM 1301 Synthetic" each close it. Settings → Plugins & skills puts focus on "‹ Back to chat". At 375 the drawer is closed. Voice with an @Wikipedia mention and in the seeded plugin chat is refused with the plugin reason.
- **Isolation, student B with A's IDs (both new test chats):** `GET /api/conversations/<id>`, `GET /api/orbit?conversationId`, the follow-up POST, the voice POST, PATCH title and DELETE all give 404 `not_found`. A round on A's reply gives 400. Both chats are unchanged for A afterwards. In the browser at 375 and 1280, B sees none of A's titles, even with A's ID in the URL, and B's plugin chooser says "No plugins with tools are installed and connected yet."
- **Wolfram:** `POST /api/plugins/public` with `wolfram_query` gives 400, or 401 when signed out. `PUT /api/extensions` with wolfram gives 400. `POST /api/orbit` with `plugins:["wolfram"]` or `mentions:["wolfram"]` gives 400, including in the rewritten chat.
- **Signed out:** `GET /api/orbit?conversationId`, `GET /api/extensions`, `GET /api/conversations/<id>` and `POST /api/orbit` give 401. `/chat` gives 307 to `/login`.
- No sideways scroll on any screen I checked.
- Unit tests: `components/orbit-email-r3.test.tsx`, `app/api/orbit/plugins-route.test.ts`, `components/orbit-plugins.test.tsx`, `components/orbit-plugins-r1.test.tsx`, `components/orbit-plugins-tester.test.tsx` and `components/orbit-scroll-r2.test.tsx` pass (87 tests).

## Noticed, not counted

- An earlier attempt opened the test chats with `/?c=<id>`. That URL doesn't open a chat: it shows a new chat, and sending from there made four new demo chats in student A's list ("Follow-up R4 …"). This is test data. I'm not counting it as a bug because nothing in the app links to `?c=`.

## Not checked, and why

- **That plugin, app and folder chats save no memories in a live reply:** needs live models (demo Orbit never saves memories). The screen line and the tool path were checked.
- **Real Gmail send and real Google sign-in:** need a real OAuth client and a test Google account. The browser stub stands in for both.
- **A real phone keyboard:** a headless browser has none.

Harness scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr8b-r4/` (not in the repository).

## Test files

None added or changed in round 4.
