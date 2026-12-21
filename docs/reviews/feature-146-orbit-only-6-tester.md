# Tester report: feature/146-orbit-only-6 (#146 PR 6, web search in Orbit)

**4 bugs found** (1 major touching cost, 3 minor). Tested at HEAD `a4921a6`, 2026-12-21.

Setup: dev server on port 3006 started through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`). `.env.local` points at local Supabase `http://127.0.0.1:54321`. Synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test`, made with the local Supabase admin API. Browser checks used headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. No live model or live search call was made; every answer was a demo reply. Harness scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr6/` (not committed). No sign-in link or redirect went to port 3000.

## Bugs

### 1. Ordinary study questions, and Orbit's own "Plan my week" starter, go down the paid search path (major, cost)

- **Where:** `lib/orbit/tool-route.ts` lines 12–14 (`ASK` matches a bare `search`; `RECENT` matches `current`, `this week`). Seen through `POST /api/orbit`, both sizes.
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test` and open Orbit.
  2. Tap the "Plan my week" starter (it sends "Using my course deadlines, help me plan this week."), or type "Explain binary search" or "What is electric current?".
  3. Before you send, the line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." appears. After you send, the reply comes from Grok 4.7 alone with `"orbit":true` in the meta event, not from the plain or voting path.
- **Expected:** checklist item 6 says plain questions stay on today's plain path with no search cost. A student asking about binary search trees, electric current or planning their own deadlines isn't asking for anything recent or on the web.
- **Actual:** these all become tool turns with search offered. Live, that means the estimated 2.6–3.2× cost per question in the PR description, a possible Tavily search carrying words from the student's question, and no voting. Orbit's own starter button sets this off on the empty screen.
- **Test:** `lib/orbit/tool-route-student.test.ts` (5 cases, all fail now). The checklist names "search" and "current" as triggers, so the rule is doing what it was written to do. The wording needs a decision: for example, require "search" to be followed by for/the web/online, and treat "current" as recent only next to news, events or a date.

### 2. While an answer streams, a tool-turn reply shows no "Demo reply from …" chip, and a stopped one says "[Incomplete answer]" until you reload (minor)

- **Where:** `components/orbit-chat.tsx`. The tool-path `meta` handler (around line 399) never sets `orbit_details` on the reply, so `LeadChip`/`ToolChip` (line 583) and the tool partial text (line 591) only show after a reload. Both sizes, both themes.
- **Steps:**
  1. Ask "What's in the news today?" in a new Orbit chat.
  2. Look at the answer: there is no chip, only the small "Grok 4.7" label under it.
  3. Reload and open the chat: "Demo reply from Grok 4.7" appears above the answer.
  4. Ask a long search question and press Stop partway. The answer shows "[Incomplete answer]" plus "Stopped locally. A dispatched answer may still finish…". After a reload it shows "This answer didn't finish." (the saved row is `partial` with `orbit-tools-v1` details, which is correct).
- **Expected:** the same chip and incomplete-answer wording live and after a reload.
- **Actual:** the live and reloaded screens differ. Demo labelling still holds because the reply text itself starts "(Grok 4.7 demo reply)".

### 3. An automatically routed search question in demo mode gets no note that search didn't run (minor)

- **Where:** `lib/chat/turn.ts` lines 289 and 354. `searchState` is only set when `web: true` or the AI asked for a search, so a question the free rule routed (no Tools choice) ends with no `search` field.
- **Steps:**
  1. Leave "Search the web" off and ask "What's in the news today?".
  2. The privacy line said search words go to Tavily. The answer is the demo reply and nothing says no search ran: `done` has no `search` field and the UI shows no notice.
  3. Compare: with "Search the web" on, the same question shows "This tool isn't available yet." under the answer.
- **Expected:** the brief for this round asks for a truthful note that search didn't run. Item 30 says that in demo mode "the reply says search isn't available".
- **Actual:** no note when the rule, not the student, picked the tool path. Live, the same happens whenever the AI chooses not to search. Nothing false is shown (no source cards and no `[W#]` chips appeared in any run), so this is minor.

### 4. New controls below 44px, and focus lost after turning search off (minor)

- **Where:** `components/orbit-chat.tsx` line 481 ("Turn off Search the web", `h-9 w-9` = 36×36) and line 472 ("Open Usage" text button, 91×24). Measured at 375×812 with touch on.
- **Steps:**
  1. Turn on Tools → Search the web. Measure the × on the chip: 36×36.
  2. Hit an out-of-allowance refusal (stubbed, see below). Measure "Open Usage": 24px tall.
  3. With the keyboard, Shift+Tab to the × and press Enter. The chip goes away and focus drops to `<body>` instead of the message box or Tools.
- **Expected:** item 44 asks for at least 44px touch targets. Focus should stay somewhere useful.
- **Actual:** as above. (The existing Send, Stop and Tools buttons are 36px too, but they came before this PR.)

## What passed

- **Plain question** ("Explain the chain rule"): request is still `{content, thinkingLevel, startQuiz}`. The response is the legacy voting stream (`path:"legacy"`, `decision` with `orbit-v2` ballots), with no tool fields and no privacy line.
- **Search question** ("What's in the news today?"): the privacy line names Tavily and Grok 4.7 (xAI) before sending, and the existing "Orbit can make mistakes…" line stays. One AI (Grok 4.7) answers with a demo reply. The `done` event has `sources: []`, and no cards, chips, `[W#]` or Related questions appear. The saved details are `orbit-tools-v1`, `demo: true`.
- **Tools → Search the web:** a `menuitemcheckbox` that flips `aria-checked` and its hint ("On: every question in this chat searches first"). It shows a "Search the web" chip and sends `web: true` on every later question in that chat. Its × removes it. It resets on New chat and when you open another chat (both sizes). Keyboard: Enter opens Tools, ArrowDown reaches the item, Space toggles it, Escape closes the menu. The menu stays on screen at 375 (33–353px).
- **Failures (browser responses stubbed, since demo mode never calls the budget):**
  - Out of allowance (402 `budget`, `tool:true`) shows "You've used your AI allowance for now. Open Usage". Open Usage opens Settings → Usage, and the typed message is kept.
  - A 401 shows "Please sign in again." with the message kept.
  - A 503 `orbit_tool_unavailable` shows "That tool isn't available right now."
  - Going offline shows "You're offline or the connection dropped. Your message wasn't sent. Try again." with the message kept. Sending again once back online works.
- **Low allowance:** seeding usage in local Supabase can't reach this, because `/api/usage` returns `live:false` whenever `LIVE_MODELS` is off. I stubbed `/api/usage` in the browser instead ($5 allowance, $0.05 left). The search question showed "Running low: about 4 more answers with Grok 4.7. A search answer can use more." and a plain question didn't. That checks the UI only.
- **Signed out:** `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `POST /api/orbit` (with `web:true`, and as a continuation) and `POST /api/chat` all returned 401 `not_signed_in`.
- **Isolation:** B used A's conversation and reply IDs for GET, a continuation with a valid `run`, `web:true` and a plain question. Every request got 404 `not_found`. A replaying a continuation on its own finished reply got 400.
- **Stop and reload:** the saved reply is `partial` and shows "This answer didn't finish." after a reload (1280 light, 375 dark). Reloaded tool chats show the saved reply and "Demo reply from Grok 4.7". An old Orbit chat with simulated votes still renders its "Simulated lead Claude · 1 of 4 simulated votes" chip at both sizes.
- **Four chats:** ChatGPT, Claude, Gemini and Grok each sent a message, regenerated it (`retry:true`) and edited it (`edit:true`). All returned demo replies at 1280 and 375. I regenerated while offline, then checked the database: the old reply was still saved. The screen hides it until you reload and says "ChatGPT returned an unexpected error. Your chat is saved…". That screen behaviour is the same on `main` (`chat-app.tsx` retry handling is unchanged), so it isn't counted here. `/api/chat` with `web:true` in demo returns the old shape with no Orbit fields.
- **Common mistakes:** double-clicking Send made one POST. A 24,000-character search question was refused with 413 and "This request is too large for Orbit's context limit…", with the text kept. Emoji and accents went through fine.
- **Layout:** there was no horizontal scrolling at 375 or 1280 in any run (`scrollWidth == clientWidth`). No new text was under 16px, and no text failed 4.5:1 in the Tools menu, composer, notices, chip or alert, in light or dark.
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat` passed 36 files and 603 tests. `lib/orbit/tool-route-student.test.ts` (added) fails 5 of 5, which is bug 1.

## Not checked

- Anything with real search results: source cards, `[W#]` chips and popover, Related questions, empty or failed search notices, AI-requested search rounds, the $0.15 and 8-call limits, retry/edit reserving before delete, settle on Stop. Demo mode makes no search and no reservation, so these are covered only by the PR's route and unit tests. Live tests are not allowed for this PR.
- The low-allowance and out-of-allowance states with a real seeded balance (they need `LIVE_MODELS=on`). Only the UI was checked, through stubbed responses.
- "Orbit is answering…" and "Searching the web…": the demo reply starts within about 15ms, so the status line couldn't be seen.
- Closing the tab mid-turn (Stop and reload were checked instead).

## Test files added

- `lib/orbit/tool-route-student.test.ts`

## Round 2

**2 bugs found** (1 major on cost and privacy, 1 minor). Tested at HEAD `8bc3e19`, 2026-12-21.

Setup: dev server on port 3046, started through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase `http://127.0.0.1:54321`. Same synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test`. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. Scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r2/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R2-1. Asking Orbit to search your own notes, or everyday "right now" / "latest" / "news", still goes down the web search path (major, cost and privacy)

- **Where:** `lib/orbit/tool-route.ts` lines 19–33 (`ASK` matches "can you search …" and "look up …" anywhere in the text, with no check for "my notes/slides"; `WORLD` matches a bare `right now`, `latest` after anything but a possessive, and any `news`). Seen in the composer's privacy line and `POST /api/orbit`, both sizes.
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test` and open Orbit.
  2. Type "Can you search my notes for the Krebs cycle?" (do not send yet).
  3. The line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." appears.
  4. Try the same with "look up the definition of entropy in my notes", "I'm so stressed right now, help me study for my midterm", "Explain the latest lecture slides", "Write a news article for my journalism assignment".
- **Expected:** the round 1 decision is "clear intent only" and the brief asks that "search my notes for X" stays plain. A student asking Orbit to look through their own notes or slides isn't asking for the web, and "right now" / "latest lecture" / a journalism assignment aren't about world news.
- **Actual:** all five show the Tavily privacy line and are sent as a one-AI tool turn (with search offered, so live it can cost the 2.6–3.2× tool-turn estimate and send words about the student's notes to Tavily, and it skips voting). The bare "search my notes for photosynthesis" does stay plain; only the polite "Can you / Could you search my …" form and "look up … in my notes" misfire.
- **Test:** `lib/orbit/tool-route-student.test.ts`, block "round 2": 7 cases fail now. The same block checks that real web asks ("Search the web for recent CRISPR studies", "What's in the news today?", a link, "What's happening right now?", "Who won the 2026 World Cup?", "Find sources for my essay…", "Can you look up when the add/drop deadline is?") still search; those pass.

### R2-2. "This answer reached its length limit." and its Continue button disappear after a reload or switching chats (minor)

- **Where:** `components/orbit-chat.tsx` line 154 (`ToolPartialNote` needs `m.finishReason`) and line 611; `app/api/orbit/route.ts` GET (around line 48) selects no finish reason, and the `orbit-tools-v1` details carry none, so a reloaded message never has `finishReason`.
- **Steps:**
  1. Get a tool answer cut off at the length limit (demo replies never are; I faked the stream's `done` event with `status:"partial"`, `finishReason:"length"` in the browser, on a chat whose saved last reply really was partial).
  2. The answer shows "This answer reached its length limit. Continue".
  3. Reload, or open another chat and come back.
- **Expected:** item 3 of this round: the live reply and the reloaded one look the same, so the student can still press Continue later (the server accepts Continue on any saved partial tool reply).
- **Actual:** after reload the note reads "This answer didn't finish." and there is no Continue button, so the only way to continue is to type it. Shown by code reading plus the stubbed stream, since demo mode can't hit the length limit.

### What passed

- **Search rule (item 1):** stay plain, with no privacy line and the legacy voting stream (`path:"legacy"`): the "Plan my week" starter (sent, at 1280 light and 375 dark), "Explain binary search", "What is electric current?", "What's my latest assignment?", "Summarize my latest assignment", "quiz me on my latest notes", "search my notes for photosynthesis", "What is the current in a 5 ohm resistor…". Offer search: "Search the web for …", "What's in the news today?", a link, "What's happening right now?", "What's going on in the world?", "Who won the 2026 World Cup?", "Find sources for my essay", "Check online whether …". Round 1's `tool-route-student.test.ts` cases (5) now pass.
- **Results once (item 2):** not visible in demo; `app/api/orbit/tools-route.test.ts` "an AI-requested search sends the numbered results to the AI exactly once" passes.
- **Live matches reload (item 3):** "What's in the news today?" shows "Demo reply from Grok 4.7" while streaming and after, and the text after the reply is identical before and after a reload (1280 light, 375 dark). Stop mid-answer shows the chip, "This answer didn't finish." and "This tool isn't available yet." live and after reload (1280 light and dark, 375 light), not "[Incomplete answer]". A connection that drops after the first event (stubbed) shows the same chip and "This answer didn't finish." plus "The connection ended before Orbit finished. Refresh to check the saved answer before continuing."
- **Notes (item 4):** demo mode shows "This tool isn't available yet." on an automatically routed search question (round 1 bug 3 is gone), and the `done` event says `search:"unavailable"`. "Orbit answered without searching the web." can't appear in demo (it needs a live AI that declines to search); `components/orbit-search.test.tsx` covers the text.
- **Targets and focus (item 5):** chip × 44×44, "Open Usage" 99×44, Continue 84×44 at both sizes. Turning search off with the keyboard (focus ×, Enter) leaves focus on the "Message Orbit" box (1280 light/dark, 375 light). Round 1 bug 4 is gone.
- **Continue (item 6):** with "Search the web" turned on, Continue sent `{content, thinkingLevel, startQuiz:false, conversationId, continueReply:true}` with no `web`, and the reply came from the same AI (`xai-default`, `orbit:true`, one-AI tool path, no `decision` or ballots). `done` had no `search` field, so no search was offered. Continue on a chat whose last reply is complete, or on a voting (legacy) chat, is refused with 400 `bad_request`. Tested at 1280 light/dark and 375 light.
- **Failures:** stubbed responses, message kept in the box each time: 402 budget, "You've used your AI allowance for now. Open Usage" (opens Settings → Usage); 401, "Please sign in again."; 503, "That tool isn't available right now."; 409, "Another Orbit turn is running on your account. Wait for it to finish."; 429, "Please wait a minute before starting another turn."; 500, "Orbit could not start this turn (orbit_failed). Your message was not sent; try again." Offline: "You're offline or the connection dropped. Your message wasn't sent. Try again.", and sending again once online worked (1280 light, 375 dark).
- **Mistakes:** double-clicking Send added one answer. Emoji and accents went through. A 24,000-character search question got "This request is too large for Orbit's context limit. Split it into smaller parts." and the text was kept.
- **Signed out:** `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `POST /api/orbit` (plain, continueReply, run), `GET` and `DELETE /api/conversations/<id>` all returned 401 `not_signed_in`. `/` and `/?chat=<A's id>` show the public landing page, with none of A's chat.
- **Second account:** B, using A's conversation and reply IDs: `GET /api/orbit?conversationId`, `POST` continueReply, a search question, a plain question, `web:true`, and `GET`/`PATCH`/`DELETE /api/conversations/<id>` all returned 404 `not_found`. A `run` with an empty step list got 400 before any lookup. Opening `/?chat=<A's id>` as B showed none of A's text.
- **Layout:** no horizontal scrolling at 375 or 1280. No text under 4.5:1 in the Orbit chat in light (1280) or dark (375) after the failure runs.
- **Four chats:** ChatGPT, Claude, Gemini and Grok each sent, regenerated (`retry:true`) and edited (`edit:true`) with 200 demo replies at 1280 and 375, as in round 1.
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 37 files, 657 passed, 7 failed (the round 2 cases above, bug R2-1).

### Note (not counted)

- Continue puts "Continue your previous reply from where it stopped, without repeating the completed parts." in the chat as if the student typed it. It reads oddly, but it's honest about what was sent.

### Not checked in round 2

- Anything with real search results (source cards, `[W#]` chips, Related questions, AI-requested search rounds, cost limits, "Orbit answered without searching the web." on screen): needs live models and Tavily, not allowed.
- A real length-limit cut: demo replies never hit it; Continue was reached through a stubbed stream.
- Real low or empty allowance: stubbed only, as in round 1.

### Test files changed

- `lib/orbit/tool-route-student.test.ts` (round 2 block added: 7 failing plain cases for R2-1, 7 passing search cases)

## Round 3

**1 bug found** (major, cost and privacy). Tested at HEAD `c3a0b79`, 2026-12-21.

Setup: dev server on port 3046, started through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase `http://127.0.0.1:54321`. Synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test`, plus synthetic folders and courses for each, made in local Supabase ("A synthetic folder r3", "A synthetic course r3", "B synthetic folder r3", "B synthetic course r3"). Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. Scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r3/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R3-1. Asking Orbit to search "the slides", "my essay", "my course outline" and similar still goes down the web search path (major, cost and privacy)

- **Where:** `lib/orbit/tool-route.ts`: `OWN_THING` (line 33) has no essay, PDF, outline, study guide, lab manual or midterm; `OWN_MATERIAL` (lines 34–38) needs "my/our" or "uploaded/attached", so "the slides", "the lecture notes", "the textbook" don't count; `RECENT_DATE` with `FACTUAL_QUESTION` (lines 59–60, 67) fires on any year or date, including the student's own midterm or lecture; the `latest … version` branch of `WORLD` (line 48) fires on "the latest version of the syllabus". Seen in the composer's privacy line and `POST /api/orbit`, both sizes.
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test` and open Orbit.
  2. Type "Can you search my essay for run-on sentences?" (do not send yet).
  3. The line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." appears.
  4. Send it. The meta event has `replyId` and `modelId:"xai-default"` (one-AI tool turn), not `path:"legacy"`.
  5. Try "Could you search the slides for the formula for kinetic energy?", "Can you look up the due date in my course outline?", "Could you search my PDF for the word osmosis?", "What was on my 2025 midterm?", "What's the latest version of the syllabus?".
- **Expected:** round 2's fix says a search or look-up aimed at the student's own material stays plain unless the message says web/online/internet. A first-year says "the slides" and "my essay" as often as "my slides" and "my notes", and none of these is a web ask.
- **Actual:** all six show the Tavily privacy line (1280 light, 375 dark, same result), and the sent one took the tool path. Live, words about the student's essay or course would go to Tavily and the turn would cost the 2.6–3.2× tool estimate and skip voting. The round 2 wording ("Can you search my notes…", "look up … in my notes", "latest lecture slides", "stressed right now", "news article", "news value") now stays plain.
- **Test:** `lib/orbit/tool-route-student.test.ts`, block "round 3": 11 plain cases fail now (also "Can you look up the Krebs cycle in the lecture notes?", "Can you search the textbook for Newton's third law?", "Can you look up the answer in my study guide?", "Can you search my lab manual for the titration steps?", "What did we learn in the March 3, 2026 lecture?"). The same block's 8 search cases pass.

### Notes (not counted)

- The rule misses some real web asks, which the code comment accepts ("Search the web" forces it): "search up the population of Canada", "google the population of Toronto", "what is the exchange rate today", "What's the weather in London Ontario today?", "Who won the game last night?" and "Search my notes online for more examples of the chain rule" stay plain. "can you search up …" does search.
- "Who's in my study group right now?" and "What's the latest on my assignment grades?" search. Orbit can't answer either from the web, so this is the same kind of misfire as R3-1, but less common.
- A folder deleted while it's open: Orbit says "This course is no longer available. Choose a current course and try again." and keeps the text in the box. ChatGPT and Claude say "That chat or folder isn't available anymore. Start a new chat and try again." with the message shown in the thread and Try again (the box is emptied). Both are 404 and no chat is made. The four chats' wording comes from #161, not this PR.

### What passed

- **Search rule (item 1):** all round 2 plain cases stay plain with no privacy line, and "I'm so stressed right now, help me study for my midterm" was sent and took `path:"legacy"` (1280 light, 375 dark). Still search: "Find sources for my essay on climate policy", "Can you search my notes and also online for more on mitosis?", "Who is the prime minister of Canada right now?", "What's in the news today?", "whats the news today", "any news on the TTC strike?", "What's the current price of bitcoin?", "Look online for practice problems on integrals", "What are the latest studies on caffeine and sleep?". New plain variants that work: "Look up mitosis in my bio notes", "Can you search through my lecture for the part about enzymes?", "Can you look up this word in my reading: hegemony", "Is it ok that I'm working on my essay right now?".
- **Length note after reload (item 2):** I marked a saved tool reply in local Supabase as `status:"partial"` with `orbit_details.finishReason:"length"` (demo replies can't hit the limit). Opening the chat, reloading, and opening another chat and coming back all showed "This answer reached its length limit." with Continue (84×44), never "This answer didn't finish." (1280 light, 375 dark). The other chat showed no note.
- **Continue (item 3):** pressing Continue sent `{content:"Continue", …, continueReply:true}`; the bubble read "Continue" during the stream, after it and after a reload, and the instruction text never showed. The reply came from `xai-default` on the one-AI tool path with no decision or ballots. The saved student message is "Continue". `continueReply:true` with "Please keep going", "continue" or "Continue please" got 400 `bad_request`; "Continue " with a trailing space is accepted and saved as "Continue". Continue on a voting chat got 400; on a non-Orbit chat, 404.
- **Folder ownership from #161 (item 4):** `POST /api/chat` for each of ChatGPT, Claude, Gemini and Grok with B's folder, B's course or a missing id: 404 `not_found` and no new conversation row. With A's own folder or course: 200 and one new row. `POST /api/orbit` (plain and `web:true`) with B's folder, B's course or a missing id: 404 `course_unavailable`, no new row; own folder or course: 200. In the UI, opening "A synthetic folder r3" and sending from Orbit, and from a new ChatGPT chat (1280 and 375), saved the chat with that folder's `project_id`.
- **Regression (item 5):** ChatGPT, Claude, Gemini and Grok each sent, regenerated and edited with 200 demo replies at 1280 and 375. Orbit plain questions take the legacy voting path. Signed out: `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `POST /api/orbit` (plain, continueReply, run), `GET` and `DELETE /api/conversations/<id>` all 401 `not_signed_in`; `/` shows the public landing page. B with A's Orbit chat and reply IDs: `GET /api/orbit`, Continue, a search question, a plain question, `web:true`, and `GET`/`PATCH`/`DELETE /api/conversations/<id>` all 404 `not_found` (`run` with no steps 400 before lookup); `/?chat=<A's id>` as B shows none of A's text. A connection drop after the first event shows "This answer didn't finish." and "The connection ended before Orbit finished. Refresh to check the saved answer before continuing." Offline at 1280 light/dark and 375 light/dark: "You're offline or the connection dropped. Your message wasn't sent. Try again." with the text kept; Send once back online worked. No horizontal scrolling and no text under 4.5:1 in the Orbit chat in any of the four.
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 38 files, 699 passed, 11 failed (the round 3 cases, bug R3-1).

### Not checked in round 3

- Anything with real search results, AI-requested search rounds, cost limits, or "Orbit answered without searching the web." on screen: needs live models and Tavily, not allowed.
- A real length-limit cut: demo replies never hit it. The saved reply was edited in local Supabase to look like one.
- "Searching the web…" status: demo replies start too fast to see it.

### Test files changed

- `lib/orbit/tool-route-student.test.ts` (round 3 block added: 11 failing plain cases for R3-1, 8 passing search cases)
