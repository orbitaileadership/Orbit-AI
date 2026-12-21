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

## Round 4

**2 bugs found** (1 major, 1 minor). Tested at HEAD `7207f79`, 2026-12-21.

Setup: dev server on port 3046 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase `http://127.0.0.1:54321`, synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test` and the round 3 synthetic folders and courses. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. The 116 phrasings were typed into the composer at all four size/theme pairs (identical results in all four) and also run through `orbitToolRoute` directly. Scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r4/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R4-1. A web word plus any of "find", "check", "look", "search" anywhere in the message offers search, including questions about the student's own essay, quiz or lecture (major, cost and privacy)

- **Where:** `lib/orbit/tool-route.ts` lines 34–36 and 70: `saysWeb` is `SAYS_WEB.test(text) && ASK_VERB.test(text)`, two separate tests over the whole message, and it runs before the study-context guard. So "internet" in "internet safety essay" and "check" in "check … for grammar" count as a web ask. Seen in the composer's privacy line and on send, both sizes, both themes.
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test` and open Orbit.
  2. Type "Check my internet safety essay for grammar" (do not send yet).
  3. The line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." appears.
  4. Send it. The reply comes from `xai-default` on the one-AI tool path, not the legacy voting path. The same happens for "My online quiz is due tonight, can you check my answers?" (sent at 375 light and dark).
  5. Try "Explain the web search problem in my CS lecture", "Help me find a good thesis for my essay on the internet", "I need to find a topic for my online class discussion post", "Write an essay about how Google changed search", "How do search engines like Google work?", "Explain binary search and how Google uses it", "How does the internet find a website's IP address?".
- **Expected:** the round 3 rule says a web word counts only together with an ask verb aimed at the web ("Search my notes online…", "google my professor's paper"), and that the student's own material stays plain. None of these asks Orbit to go online: the web word is the topic, or describes the student's own quiz or class.
- **Actual:** all 14 in the test block show the Tavily privacy line and send as tool turns. Live, the student's essay, quiz or lecture words would go to Tavily, the turn would cost the tool estimate and skip voting. This is the same class of misfire as R3-1, moved from "the slides" to any message that mentions the internet, online or Google and uses a common verb ("find", "check", "look", "search"). First-years type "check my … essay/answers" and "find …" constantly, and "online quiz/class" is everyday course wording.
- **Test:** `lib/orbit/tool-route-student.test.ts`, block "round 4", first `it.each`: 14 plain cases fail now.

### R4-2. "Find me scholarly sources …" and "find me 3 sources …" stay plain (minor)

- **Where:** `lib/orbit/tool-route.ts` line 28, `WEB_ASK`'s `\bfind (?:me )?(?:some )?(?:sources|articles|references|citations)\b`: any other word between "find me" and "sources" breaks it.
- **Steps:** in Orbit, type "Find me scholarly sources on sleep deprivation", "Find me peer reviewed sources on sleep deprivation" or "find me 3 sources on climate change".
- **Expected:** the find-sources group offers search, as "Find me some articles on climate change for my essay" and "Find sources for my essay on climate policy" do.
- **Actual:** no privacy line; it would go to plain voting. Minor because "Search the web" by hand works, but these are the commonest way a first-year asks for sources for a paper.
- **Test:** same file, block "round 4", last `it.each`: 3 cases fail now.

### Notes (not counted, by design per the round 3 rule)

Real web asks that stay plain and need "Search the web" by hand: "search up the population of Canada", "what's the weather in London Ontario today", "Who won the game last night?", "whats the exchange rate today", "can u look up the weather" ("u"), "what time does the bookstore close today". Arguable, now searching: "How do I find reliable sources online?", "How do I check if a website is credible online?", "I'm looking for a way to study better online", "Help me check my internet connection speed issue" (how-to questions; counted in the misroutes below but not in the R4-1 test).

### What passed

- **Item 1:** every round 2 and round 3 (R3-1) plain case stays plain with no privacy line at 1280 light/dark and 375 light/dark (24 cases), including "Who's in my study group right now?" and "What's the latest on my assignment grades?", which searched in round 3.
- **Item 2:** "Explain how the internet works", "What is web development?", "Is online learning effective?", "Is Google a good company?", "Compare online and in-person classes" stay plain; "Is Google a good company?" (1280 light, dark) and "Compare online and in-person classes" (375 light, dark) were sent and took `path:"legacy"` (voting demo reply).
- **Item 3:** "Search my notes online for more chain rule examples", "google my professor's research paper", "Summarize https://example.test/article for my class", "Find me some articles on climate change for my essay", "What's in the news today?", "whats the news today", "who is the prime minister right now" show the privacy line; "who is the prime minister right now" (1280) and the link question (375) were sent and answered by `xai-default` on the tool path.
- **New phrasings:** of 116 typed, 86 route as expected; 30 misroute: 21 plain→search (the 14 in the R4-1 test; "Explain how web search algorithms like PageRank work", "Write a paragraph on why students search the internet for answers", "Can you help me find the main idea of the article on internet privacy?", same class; the 4 how-to notes above) and 9 search→plain (the 3 in R4-2, the 6 in the notes). Plain variants that work: "Can you check my essay for grammar?", "Find the area of a circle with radius 5", "Look for patterns in this sequence: 2, 4, 8, 16", "Can you look over my lab report?", "How do I search for a job on campus?", "Is it ok to use Google Docs for my notes?", "What year did the internet start?", "Summarize the debate on online privacy for my essay". Search variants that work: "Can you google when Western's reading week is?", "check online if the library is open", "search the internet for scholarships for first-year students", "Can you check online for my course textbook price?", "Can you search for reviews of my prof online", "look it up: when did the Berlin wall fall", "what are the top headlines today".
- **Item 4:** "Is Google a good company?" (plain) with Tools → "Search the web" on: privacy line appears, the send carries `web:true` and the reply comes from `xai-default`; the chip stays on after sending; its × is 44×44; turning it off with the keyboard leaves focus on "Message Orbit" and the privacy line goes away again. All four size/theme pairs. No horizontal scrolling.
- **Item 5:** length note: a saved reply marked `status:"partial"`, `finishReason:"length"` in local Supabase shows "This answer reached its length limit." and Continue (84×44) on open, after reload and after switching chats and back (1280 light, 375 dark); the other chat shows no note. Continue sends `{content:"Continue", continueReply:true}`, the bubble reads "Continue" and the instruction never shows, before and after reload; "Please keep going", "continue", "Continue please" with `continueReply` get 400. #161 folders: `POST /api/chat` (all four providers) and `POST /api/orbit` (plain and `web:true`) with B's folder, B's course or a missing id: 404 and no new conversation; own folder/course: 200. Sending from a folder in Orbit (375 dark) and a new ChatGPT chat (1280) saves that folder's `project_id`. A folder deleted while open: Orbit 404 with "This course is no longer available…" and the text kept; ChatGPT 404 with "That chat or folder isn't available anymore…" and Try again (as in round 3). ChatGPT, Claude, Gemini and Grok each sent, regenerated and edited (with "ñ") with 200 demo replies at 1280 and 375. Signed out: `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `POST /api/orbit` (plain, `web:true`, Continue), `GET`/`DELETE /api/conversations/<id>` all 401 `not_signed_in`, and `/` shows none of A's text. B with A's Orbit chat id: `GET /api/orbit`, Continue, a search question, a plain question, `web:true`, `GET`/`PATCH`/`DELETE /api/conversations/<id>` all 404 `not_found`; A's chat is unchanged; `/?chat=<A's id>` as B shows none of it. Offline (1280 dark, 375 light and dark): "You’re offline or the connection dropped. Your message wasn’t sent. Try again." with the text kept; Send once online worked. No text under 4.5:1 in the chat (the dark empty-screen greeting is gradient text, which the sweep can't measure; it reads fine in the screenshot).
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 38 files, 744 passed, 17 failed (the round 4 cases above; all round 1–3 tester cases now pass). ESLint and `tsc --noEmit` clean.

### Not checked in round 4

- Anything with real search results, AI-requested search rounds or cost limits: needs live models and Tavily, not allowed.
- A real length-limit cut: demo replies never hit it; the saved reply was edited in local Supabase.

### Test files changed

- `lib/orbit/tool-route-student.test.ts` (round 4 block: 14 failing plain cases for R4-1, 3 failing search cases for R4-2, 13 passing plain and 10 passing search cases)

## Round 5

**3 bugs found** (1 major, 2 minor). Tested at HEAD `08cdb77`, 2026-12-21.

Setup: dev server on port 3046 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase `http://127.0.0.1:54321`, synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test` and the round 3 synthetic folders and courses. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. The round 4 list (117 lines in the file; round 4 said 116) and 50 new phrasings were typed into the composer at all four size/theme pairs (identical results in all four, and identical to `orbitToolRoute` run directly). Scripts, screenshots and logs are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r5/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R5-1. The student's own notes, reading or uploads still go to search when a web word is part of a title or noun, or when they ask to "find" their own papers (major, cost and privacy)

- **Where:** `lib/orbit/tool-route.ts`, all before the study guard at line 83:
  - line 34 (`WEB_ASK`, "search/look/check the web|the internet|online"): the "not followed by" list has course nouns only, so "the internet section", "the web of causation", "the web development notes", "the internet of things chapter" all match;
  - lines 28–31 (`WEB_PLACE`): "and" and ":" count as the end of the web phrase, so a reading or chapter title such as "the internet and society reading" or "The Internet: A History" matches;
  - line 39 (find-sources): "find papers I uploaded" and "Find three studies in my reading list" match, because the own-work check only looks at the words between "find" and "papers/studies", not after.
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test` and open Orbit.
  2. Type "Can you find papers I uploaded last week?" (do not send yet).
  3. The line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." appears (375 light, 1280 dark; screenshots `shots/r5-uploaded-*.png`).
  4. Send it: the reply comes from `xai-default` on the tool path, not `path:"legacy"` (1280 light). "Check the internet section of my notes for errors" (375 light) and "Look at the internet and society reading and summarize it" (1280 light) were also sent: both tool path.
  5. Also try "check the web of causation in my epidemiology notes", "search the web development notes for the CSS grid part", "search the internet of things chapter for sensor examples", "Look at the internet: a history, chapter 3", "Find three studies in my reading list about sleep".
- **Expected:** each is about the student's own notes, reading, chapter or uploads; the round 3–4 rule says those stay plain unless the student asks for the web as the place to search.
- **Actual:** all 8 offer search. Live, their own-notes wording would go to Tavily and the turn would cost a tool turn and skip voting. "Internet of things", "web development", "web of causation" and "The Internet and Society" are ordinary course and reading names.
- **Test:** `lib/orbit/tool-route-student.test.ts`, block "round 5", first `it.each` (8 failing).

### R5-2. Everyday questions about sources or the internet as a topic offer search (minor, cost)

- **Where:** `lib/orbit/tool-route.ts` line 40 ("cite sources", "online sources" anywhere), line 34 ("check online banking", "search the internet for answers" as a description), line 39 ("find reliable sources online" as a how-to).
- **Steps:** in Orbit, type "What does it mean to cite sources in APA?" (sent at 375 dark and 1280 dark: tool path, `xai-default`), "Explain why online sources can be unreliable", "How do I find reliable sources online?", "How do I check online banking safely?" (sent at 375 light: tool path), "Write a paragraph on why students search the internet for answers", "Write a story where a kid has to search the web for a lost dog".
- **Expected:** plain: none asks Orbit to look anything up. "What does it mean to cite sources in APA?" is one of the commonest first-year writing questions.
- **Actual:** all 6 show the Tavily privacy line and send as tool turns. Minor because no own material is in most of them, but each costs a tool turn and skips voting.
- **Test:** same block, second `it.each` (6 failing).

### R5-3. Web asks with a longer gap now stay plain; one that searched in round 4 no longer does (minor)

- **Where:** `lib/orbit/tool-route.ts` line 29–31 (at most 4 words between the verb and "online"), line 39 (at most 3 words before "articles"), then the study guard (line 83) catches "prof".
- **Steps:** type "Can you search for reviews of my prof online" (5 words between "search" and "online"; it offered search in round 4), "search up the latest iPhone price online", "Find me five peer reviewed journal articles about microplastics".
- **Expected:** search offered.
- **Actual:** no privacy line; plain voting. Minor: "Search the web" by hand works.
- **Test:** same block, last `it.each` (3 failing).

### Notes (not counted, by design: phrase shapes only)

Still plain, need "Search the web" by hand: "search up the population of Canada", "what's the weather in London Ontario today", "Who won the game last night?", "whats the exchange rate today", "can u look up the weather", "what time does the bookstore close today", "lookup on the web: who is the CEO of OpenAI" ("lookup" as one word). Arguable, now searching: "My TA said to check online for the answer key but I want you to explain it", "Google it is not an option for my take-home exam, explain osmosis" (a sentence starting with "Google it"), "Can you look online-style formatting up in APA?", "search for patterns in this data online retailers sell more in December" (contrived).

### What passed

- **Item 1, round 4 sweep:** 108 of 117 route as expected (round 4: 86). The 14 R4-1 plain cases and the 3 R4-2 find-sources cases now pass. Remaining misroutes: plain question offered search (cost/privacy): 2, "How do I find reliable sources online?", "Write a paragraph on why students search the internet for answers" (both in R5-2). Web ask stayed plain: 7, "search up the population of Canada", "what's the weather in London Ontario today", "Who won the game last night?", "whats the exchange rate today", "Can you search for reviews of my prof online" (R5-3, a regression), "can u look up the weather", "what time does the bookstore close today".
- **Item 2, 50 new adversarial phrasings (30 plain, 20 search):** 30 as expected. Plain that stay plain: "look at my notes on the internet chapter", "search for the meaning of 'online' in my reading", "google docs won't open my essay", "browse my slides then summarize", "Can you look at the web design rubric …", "Check online quiz 2 answers with me", "Look over the internet history timeline I wrote", "I searched online for hours …", "Look how online learning affects grades …", "Why do people google their symptoms …", "find me the sources section in my essay", "look at this: online vs offline shopping …", "browse through the internet chapter with me". Search that searches: 17 of 20, including "can you look online for cheap textbooks", "Search on Google for the best laptop …", "google the boiling point of ethanol", "find me recent articles about AI in education", "Please browse the web and tell me …", "go online and find the bus schedule …", "search google scholar for papers …", "search online for my prof's office hours", "could u search online for scholarships". Misses: 17 plain→search (R5-1, R5-2 and the 4 arguable notes) and 3 search→plain (R5-3 two, "lookup on the web").
- **Item 3, sends:** plain → `path:"legacy"`, no privacy line: "Is Google a good company?" (375 dark), "Explain how the internet works" (1280 dark). Search → `xai-default` tool path with the Tavily/Grok 4.7 (xAI) privacy line: "can you look online for cheap textbooks" (1280 dark), "google the boiling point of ethanol" and "Search on Google for the best laptop for engineering students" (375 dark). Misroutes sent as tool turns are listed under R5-1 and R5-2. Two parallel runs on one account got `409 orbit_busy` (the per-account lock working), so sends were rerun one at a time.
- **Item 4:** "Search the web" by hand at all four size/theme pairs: privacy line appears for "Is Google a good company?", the send carries `web:true` and the reply comes from `xai-default`; chip stays on after sending; × is 44×44; turning it off with the keyboard leaves focus on "Message Orbit" and the privacy line goes away. Length note on a reply marked `status:"partial"`, `finishReason:"length"` in local Supabase: shown on open, after reload and after switching chats and back (1280 light, 375 dark); the other chat shows no note; Continue 84×44 sends `{content:"Continue", continueReply:true}`, the bubble reads "Continue", the reply comes from the same `xai-default`, the instruction never shows before or after reload; "Please keep going", "continue", "Continue please" with `continueReply` get 400. #161: `POST /api/chat` (all four providers) and `POST /api/orbit` (plain and search) with B's folder, B's course or a missing id: 404 and no new conversation; own folder/course 200. Folder deleted while open: Orbit 404 "This course is no longer available…" with the text kept (1280, 375); ChatGPT 404 "That chat or folder isn't available anymore…" with Try again (1280). ChatGPT, Claude, Gemini and Grok each sent, regenerated and edited (with "ñ"), all 200 demo replies at 1280 and 375. Signed out: `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `POST /api/orbit` (plain, `web:true`, Continue), `GET`/`DELETE /api/conversations/<id>` all 401 `not_signed_in`; `/` shows none of A's text. B with A's Orbit chat id: `GET /api/orbit`, Continue, search, plain, `web:true`, `GET`/`PATCH`/`DELETE /api/conversations/<id>` all 404 `not_found`; A's title unchanged; `/?chat=<A's id>` shows none of it. Offline (375 light, 1280 dark): "You’re offline or the connection dropped. Your message wasn’t sent. Try again." with the text kept; Send once online worked. No horizontal scrolling at either size; no text under 4.5:1 except the dark gradient greeting (unmeasurable, as before).
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 38 files, 795 passed, 17 failed (the round 5 cases above; all round 1–4 tester cases pass). ESLint on the test file and `tsc --noEmit` clean.

### Not checked in round 5

- Real search results, AI-requested search rounds, cost limits: need live models and Tavily, not allowed.
- A real length-limit cut: demo replies never hit it; the saved reply was edited in local Supabase.

### Test files changed

- `lib/orbit/tool-route-student.test.ts` (round 5 block: 8 failing own-material plain cases for R5-1, 6 failing topic plain cases for R5-2, 3 failing search cases for R5-3, 11 passing plain and 13 passing search cases)

## Round 6

**2 bugs found** (1 major, 1 minor). Tested at HEAD `8b9b26d` (decision round 5 order), 2026-12-21.

Setup: dev server on port 3046 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase, synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test`. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. 89 phrasings typed into the composer at 1280 dark, 375 light and 375 dark (the 27 base cases also at 1280 light): the privacy line matched `orbitToolRoute` run directly for every line at every pair. Scripts, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r6/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R6-1. The student's own work named with a noun the study guard doesn't list still goes to search (major, cost and privacy)

- **Where:** `lib/orbit/tool-route.ts` lines 59–66 (`STUDY_CONTEXT`): the list has notes, slides, essay, paper, chapter and so on, but not draft, thesis, report, work, answers, project, proposal, presentation, outline, cover letter, resume, flashcards, timetable, deadlines, paragraph, or "the article I pasted" / "articles I saved" / "studies I bookmarked". Those messages then match `WEB_PLACE`/`WEB_ASK` (line 29–36), `GOOGLE_VERB` (line 50), `SEARCH_ASK` "look up" at the start (line 22) or find-sources (line 41, which only checks the words before "articles/studies", not "I saved" after).
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test` and open Orbit.
  2. Type "check my draft online for grammar" (do not send yet).
  3. The line "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." appears.
  4. Send it: the reply comes from `xai-default` on the tool path, not `path:"legacy"` (1280 light). Also sent: "Look up my deadlines for this week" (1280 dark), "Please find articles I saved last week" (375 dark): both tool path.
  5. Also type "check my work online for mistakes", "Can you check my cover letter online?", "Search my thesis online for plagiarism", "check my report online for plagiarism", "look online at my project proposal and give feedback", "look up my timetable", "search my presentation online for typos", "check my answers online", "Can you google my thesis topic and compare it to my outline?", "check my resume on the web", "search my flashcards online for the Krebs cycle", "Summarize the article I pasted about the latest research on sleep", "Check this paragraph I wrote about the news today", "Can you find studies I bookmarked on caffeine?".
- **Expected:** plain: each is about the student's own work, which decision round 5 says always stays plain.
- **Actual:** all 17 show the privacy line and send as tool turns. Live, the student's own draft, thesis, cover letter or deadlines would become Tavily search words and the turn would cost a tool turn and skip voting.
- **Test:** `lib/orbit/tool-route-student.test.ts`, "round 6: own work with other nouns stays plain (R6-1)" (17 failing).

### R6-2. Questions about searching, and editing tasks that quote a web phrase, offer search (minor, cost)

- **Where:** `lib/orbit/tool-route.ts` line 74 (`WRITING`) only covers write, explain, describe, define, compare, why, "what does … mean" and "how does/do/is", so "What happens…", "Tell me…", "Summarize why…", "How can I…", "Is it safe…", "Teach me…", "What's a good way…", "Give me tips…", "Rewrite…", "Translate…", "Proofread:" fall through to the web phrases.
- **Steps:** in Orbit, type "Rewrite this sentence: students search online for answers too often" (sent at 375 light: tool path, `xai-default`), "What happens when you search the web?", "Tell me why kids search online for answers", "Summarize why people search the internet for medical advice", "how can I search the web more effectively?", "Is it safe to check online banking on campus wifi?", "Teach me how to google effectively", "What's a good way to search online without getting distracted?", "Give me tips to look online for reliable info", "Translate to French: can you look it up online", "Proofread: I need you to find sources for the claim".
- **Expected:** plain: none asks Orbit to look anything up; the editing ones quote the student's own sentence.
- **Actual:** all 11 offer search. Minor: no own material in most, but each costs a tool turn and skips voting; the editing ones would send the student's sentence to Tavily.
- **Test:** same file, "round 6: questions about searching and editing tasks stay plain (R6-2)" (11 failing).

### Acceptable by design (web ask stays plain; "Search the web" by hand works)

The study guard matches words, not ownership, so clear web asks with an ordinary study word stay plain: "search online for exam tips", "google the final score of the Raptors game" ("final"), "look online for a used chemistry textbook" (singular, so the "for … textbooks" carve-out misses it), "search online for the cheapest printer paper", "Can you search the web for the best note-taking apps?" ("note"), "check online for first class stamp price" ("class"), "search the web for how to compress files", "search online for Western's exam schedule", "search online for free online courses on python", "search for a paper on sleep and memory online". The writing check runs before world signals, so world questions starting with why/how/explain/describe stay plain: "Explain the news today about interest rates", "Describe what's in the news today", "Why is the stock market down today?", "How is the Canadian dollar doing right now?". Also "What's the weather tomorrow in London Ontario?" ("tomorrow" isn't a signal). Arguable, now searching: "my friend said just google it, what's a derivative".

### What passed

- **Item 1:** all 8 R5-1 and 6 R5-2 cases stay plain with no privacy line at all four size/theme pairs. Sent, `path:"legacy"`: "Can you find papers I uploaded last week?", "What does it mean to cite sources in APA?" (1280 light), "Check the internet section of my notes for errors", "Write a story where a kid has to search the web for a lost dog" (1280 dark), "Look at the internet and society reading and summarize it", "How do I check online banking safely?" (375 light), "Find three studies in my reading list about sleep", "Explain why online sources can be unreliable" (375 dark).
- **Item 2:** control web asks still show the privacy line (11 base controls and 15 new controls, including "look up the latest Leafs score", "check online if the Weldon library is open on Sunday", "Search online for cheap flights home for reading week", "Can you look up when the drop deadline is?", "look online for papers about sleep and memory"). Sent, tool path with `xai-default`: "can you look online for cheap textbooks" (1280 light), "google the boiling point of ethanol" (1280 dark), "find me recent articles about AI in education" (375 light), "What's in the news today?" (375 dark).
- **Item 3:** flipped own-material cases show no privacy line; with Tools → "Search the web" on, the line reads "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." and the send carries `web:true` and is answered by `xai-default` (Grok 4.7), so the line is accurate: "Search my notes online for more chain rule examples" (1280 light, 375 dark), "google my professor's research paper" (1280 dark), "Find sources for my essay on climate change" (375 light), "Can you check online for my course textbook price?" (375 dark). The chip stays on after sending, its × is 44×44, and turning it off with the keyboard leaves focus on "Message Orbit".
- **Item 4:** 62 new phrasings (32 plain, 30 search): 18 as expected; misroutes are R6-1 (17), R6-2 (11), "my friend said just google it" (arguable) and the 15 accepted-by-design plain cases above.
- **Item 5:** length note on a reply marked `status:"partial"`, `finishReason:"length"` in local Supabase shows "This answer reached its length limit." and Continue (84×44) on open and after reload (1280 light, 375 dark); Continue sends `{content:"Continue", continueReply:true}`, answered by the same `xai-default`; after reload the instruction never shows. Signed out: `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `POST /api/orbit` (plain, Continue, run), `GET`/`DELETE /api/conversations/<id>` all 401 `not_signed_in`. Account B with A's ids: `GET /api/orbit`, Continue, search, plain, `web:true`, `GET`/`PATCH`/`DELETE /api/conversations/<id>` all 404 `not_found` (a malformed `run` body gets 400 before any lookup); A's title unchanged; B's screen shows none of A's text. ChatGPT at 375: send, regenerate and edit (with "ñ") all 200 demo replies. No horizontal scrolling and no text under 4.5:1 in the chat at any pair.
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 38 files, 829 passed, 28 failed (the round 6 R6-1 and R6-2 cases; all round 1–5 and decision round 5 cases pass). ESLint on the test file and `tsc --noEmit` clean.

### Not checked in round 6

- Real search results, AI-requested search rounds, cost limits: need live models and Tavily, not allowed.
- A real length-limit cut: demo replies never hit it; the saved reply was edited in local Supabase.
- Claude, Gemini and Grok chats, offline and stubbed API failures (not in this short round's scope; passed in round 5).

### Test files changed

- `lib/orbit/tool-route-student.test.ts` (round 6 block: 17 failing R6-1 cases, 11 failing R6-2 cases, 3 passing plain and 15 passing search controls; the decision round 5 block unchanged)

## Round 7

**2 bugs found** (1 major, 1 minor). Tested at HEAD `f21286c` (decision round 6: the free rule only suggests search), 2026-12-21.

Setup: dev server on port 3047 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase, synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test`. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark, plus 375×420 to stand in for a phone with the keyboard open. Demo replies only: no live model call, no Tavily call. Scripts, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r7/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R7-1. Accepting "Search the web for this?" leaves Search the web on for every later message (major, cost and privacy)

- **Where:** `components/orbit-chat.tsx`: `acceptSearchSuggestion` (around line 165) calls `setSearchOn(true)`, the same switch as Tools → Search the web, and nothing turns it off after the send (around line 479 only resets busy/phase). The button's words say "for this", so a student reads it as one question.
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test`, open Orbit (1280 dark or 375 light).
  2. Type "google the boiling point of ethanol"; tap "Search the web for this?"; send. The reply is a tool turn (`web:true`, Grok 4.7) as expected.
  3. Type a follow-up that isn't a web ask: "Explain that more simply". No suggestion shows (search is already on); the "Search the web" chip and the Tavily line are still there.
  4. Send it.
- **Expected:** the follow-up is a plain voting turn; accepting the suggestion applied to that one question.
- **Actual:** the request is `{"content":"Explain that more simply",…,"web":true}` and is answered on the tool path by `xai-default`. Live, every later message in that session ("thanks", "quiz me on this", a pasted paragraph of their essay) would be sent to Tavily as search words and cost a tool turn (about 2.6× a plain question) with no voting, until the student finds and taps the chip's ×. A reload turns it off, which hides the problem in short tests. On a phone the chip is the only cue.
- **Test:** none (needs a full `OrbitChat` render with a stubbed stream; no existing test renders it). Browser evidence: `pr6r7/stop.mjs` output at 1280 dark and 375 light.

### R7-2. A student who literally types "search the web for…" or "google the…" gets no offer when the topic has a study word (minor)

- **Where:** `lib/orbit/tool-route.ts`, the study guard (decision round 5 step 3) runs before the explicit web phrases. In round 6 this was accepted because a wrong guess bought a search; now a wrong guess only shows a button, while a miss means the student's explicit request is answered plainly with no offer.
- **Steps:** in Orbit, type "search online for exam tips", "search the web for the best free note taking app", "search the web for how to compress files", "search online for free online courses on python", "look online for a used chemistry textbook", "google the final score of the Raptors game".
- **Expected:** "Search the web for this?" shows (no "my"/"our", the message starts by asking for a web search).
- **Actual:** no suggestion; sending is a plain turn that can't search. Tools → Search the web by hand still works.
- **Test:** `lib/orbit/tool-route-student.test.ts`, "round 7: an explicit web-search request offers search even with a study word in the topic (R7-2)" (6 failing).

### Notes (not counted)

- Still no suggestion (phrase shapes, known since round 5): "whats the weather today in london ontario", "who won the leafs game last night".
- `POST /api/orbit` with both `content` and a `run` body is a plain legacy turn (the `run` is ignored), not a 400. No tool turn or search happens, so no harm; noted in case a 400 was intended.
- The suggestion is inside the composer, above the text. On the empty home screen the text box moves down 57px when it appears (at 375×812 and 375×420). The text box and the button both stay on screen at 375×420, nothing overlaps, and the caret stays in the box.

### What passed

- **Item 1, suggestion:** 21 cases typed at all four size/theme pairs, 0 misses: shows for 6 web asks ("can you look online for cheap textbooks", "google the boiling point of ethanol", "What's in the news today?", "find me recent articles about AI in education", "look up the latest Leafs score", "Can you look up when the drop deadline is?"); hidden for R6-1 own work ("check my draft online for grammar", "Look up my deadlines for this week", "Please find articles I saved last week", "Can you check my cover letter online?", "Search my thesis online for plagiarism", "look up my timetable", "Summarize the article I pasted…"), R6-2 writing ("Rewrite this sentence: students search online…", "What happens when you search the web?", "Teach me how to google effectively", "Proofread: I need you to find sources for the claim"), plain study ("Explain the chain rule", "What is mitosis?", "Help me study for my bio midterm", "Search my notes online for more chain rule examples"). No Tavily line in any of these while Search the web is off. Hidden when the box is empty or only spaces, while sending (Stop shown, box disabled), and while Search the web is on; it comes back when the chip's × turns search off. Keyboard: reachable with Shift+Tab from the box; Enter (1280 light, 375 dark) and Space (1280 dark, 375 light) accept it; focus returns to "Message Orbit" with the text kept; the visible focus outline is 2px solid (ink colour, 2px offset). Pointer tap does the same. 229×44. Contrast 17.37:1 light, 16.33:1 dark; Tavily line 9.29:1 light, 9.98:1 dark. No horizontal scrolling. The 89 round-6 phrasings run through the rule: only the 16 known accepted-by-design cases differ, as in round 6. Of 34 new phrasings, the 9 misses are R7-2 (6), one with "my stats class" (arguable, kept as a plain control) and the two notes above.
- **Item 2, web ask without accepting:** "google the boiling point of ethanol …" (1280 light, 375 dark): request has no `web`, meta `path:"legacy"`, no Tavily line before or after, saved reply `orbit-v2` with no search state. `ledger` rows in local Supabase: none before and none after (demo mode writes no ledger rows, so this can't show a charge either way; the path and saved details show no tool turn).
- **Item 3, accept then send:** request carries `web:true`, meta `orbit:true`, `xai-default`; the line read "Search words go to Tavily. The results and your question go to Grok 4.7 (xAI)." and the answer chip reads "Demo reply from Grok 4.7", so it's accurate; "This tool isn't available yet." shows; saved details `search:"unavailable"`, `status:"complete"` (1280 light, 375 dark).
- **Item 4, server:** `POST /api/orbit` with "google the boiling point of ethanol" and no `web` → `path:"legacy"`; `web:false` and `web:"true"` (a string) → legacy; `web:true` → tool path. Any `run` body (well-formed steps, empty steps, `{}`, with `web:true`) → 400 `bad_request`; account B with A's ids also gets 400 before any ownership read.
- **Item 5, regressions:** Length note on a reply marked `status:"partial"`, `finishReason:"length"` in local Supabase (after an accepted search): "This answer reached its length limit." and Continue (84×44) on open and after reload (1280 light, 375 dark); Continue sends `{content:"Continue", continueReply:true}` (no `web`), answered by the same `xai-default`; the bubble reads "Continue" and the instruction never shows after reload. Stop on a search turn (4 s network latency, 1280 dark and 375 light): the request is aborted, the text goes back in the box, "Stopped locally. A dispatched answer may still finish and use allowance. Reopen the chat to check the saved result." shows, and the saved chat has the demo reply. #161: `POST /api/chat` (openai, anthropic, google, xai) and `POST /api/orbit` (plain, `web:true`, rule-matching) with B's folder or a missing id → 404 and no new conversation; own folder → 200. ChatGPT, Claude, Gemini, Grok (1280) and ChatGPT, Grok (375): send, regenerate and edit with "ñ", all 200 demo replies; with "Always search first" on, ChatGPT shows main's "Web search isn't set up, so this answer didn't search the web." (#145 PR 5b) at both sizes. Signed out: `POST /api/orbit` (plain, `web:true`, Continue, run), `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `GET /api/conversations/<id>` all 401 `not_signed_in`. Account B with A's chat: `POST /api/orbit` plain, `web:true`, Continue, and `GET /api/orbit`, `GET`/`PATCH`/`DELETE /api/conversations/<id>` all 404 `not_found`; A still opens it. Stubbed failures (budget with Open Usage 99×44, sign-in, tool unavailable, busy, rate limit, 500) each show a plain message with the text kept (375 light, 1280 dark). Offline (accepted search, 375 dark and 1280 light; plain, 375 dark): "You’re offline or the connection dropped. Your message wasn’t sent. Try again." with the text and the chip kept; Send once online worked (`web:true` tool turn, then a plain legacy turn). Double-click Send adds one message; emoji and accents kept; a 24,000-character message gets "This request is too large for Orbit's context limit…" with the text kept. No text under 4.5:1 except the dark gradient greeting (unmeasurable, as before).
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 39 files, 892 passed, 6 failed (the R7-2 cases; all round 1–6 cases pass, including the R6-1 and R6-2 blocks). ESLint on the test file and `tsc --noEmit` clean.

### Not checked in round 7

- Real search results, cost limits and what a live AI says when asked to "search the web" on the plain path: need live models and Tavily, not allowed.
- A real ledger charge for a tool turn vs a plain turn: demo mode writes no ledger rows.
- A real length-limit cut: demo replies never hit it; the saved reply was edited in local Supabase.
- A real on-screen keyboard: a 375×420 viewport stood in for it.

### Test files changed

- `lib/orbit/tool-route-student.test.ts` (round 7 block: 6 failing R7-2 cases, 9 passing plain and 7 passing search controls)

## Round 8

**1 bug found** (minor). Tested at HEAD `3dd4d34` (fix round 7: one-message search, explicit web imperatives, `run` → 400, dead code removed), 2026-12-21.

Setup: dev server on port 3048 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase, synthetic accounts `orbitonly6-a@example.test` and `orbitonly6-b@example.test`. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. Scripts, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r8/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R8-1. The one-message search stays on after the student empties the box, so whatever they type next is searched (minor, privacy and cost)

- **Where:** `components/orbit-chat.tsx`: `searchOnce` is set by `acceptSearchSuggestion` and only cleared by a server-accepted send, the chip's ×, `openChat`, `newChat` and `openFolder`. Editing or emptying the text, or tapping a starter ("Explain a concept"), keeps it. The suggestion was offered for the text that was in the box ("Search the web for this?").
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test`, open Orbit (375 light or 1280 dark).
  2. Type "google the boiling point of ethanol"; tap "Search the web for this?". The "Search the web: this message" chip shows.
  3. Change your mind: select all and delete the text. The chip and the Tavily line stay on an empty box (`shots/edge-empty-1280-dark.png`).
  4. Type "Here is my essay intro, fix the grammar: Last summer I worked at my uncles store and learned alot." and send.
- **Expected:** emptying the box (or replacing the text it was offered for) drops the one-message search, as it would for a suggestion that no longer applies; the essay is a plain turn. (A smaller alternative: clear it when the box becomes empty.)
- **Actual:** the request is `{"content":"Here is my essay intro…","web":true}` and is answered on the tool path. Live, the student's essay text goes to Tavily as search words and costs a tool turn (about 2.6× a plain question) with no voting. The chip does stay visible, which is why this is minor; a student who deleted the text that triggered it is unlikely to read it as still on.
- **Test:** none (needs a full `OrbitChat` render; no existing test renders it). Browser evidence: `pr6r8/edge.mjs` at 375 light and 1280 dark.

### Notes (not counted)

- Still no suggestion for these explicit asks that don't start the message (the new rule needs the imperative first, optionally after "please" / "can/could you"): "hey can you search the web for exam tips", "i want you to search the web for exam tips", "google search best laptops for engineering students", "search up the best study apps". Tools → Search the web still works for them.
- "search the web for the slides we were given in lecture" offers search (own material without my/our/I). Only a suggestion, so a wrong guess costs a tap.
- Stop on an accepted-search turn before the reply arrives keeps the chip and the text (the send counts as failed), while the server may still finish and save a searched answer. Sending again searches and charges again. Same as any Stop-then-resend; the Stop notice already says a dispatched answer may finish.
- `POST /api/orbit` with `run: null` is also 400 (the check is `run !== undefined`). The screen never sends `run`, so no effect.
- Switching to ChatGPT and back to Orbit at 375 keeps both the text and the one-message chip; Send then searches once. Consistent with the text being kept.

### What passed

- **Item 1, one-message search (R7-1), all four size/theme pairs:** accepting shows "Search the web: this message" with a 44×44 × ("Don't search the web for this message"), the Tavily line, focus in "Message Orbit", and Tools → Search the web stays unchecked (`aria-checked="false"`). Send → `web:true`, tool path, `xai-default`; the chip and Tavily line go away; the follow-up "Explain that more simply" → no `web`, `path:"legacy"`. A new web ask then shows the suggestion again. Stubbed 503 after accepting: "Orbit could not start this turn. Your message was not sent; try again.", text and chip kept; Send → `web:true` tool turn, then "thanks" → plain legacy. Offline after accepting: "You’re offline or the connection dropped. Your message wasn’t sent. Try again.", text and chip kept; Send once online → `web:true` once, chip cleared. Accept then New chat, open another chat, or choose the folder "A synthetic folder r3": chip and Tavily line cleared; the folder chat's next send has no `web`. Continue on a length-cut reply while the chip is on: `{content:"Continue",continueReply:true}` with no `web`, chip kept, and the next Send carries `web:true` once (375 light, 1280 dark). Tools → Search the web on: "Search the web" chip, both sends `web:true` on the tool path, chip still on after each. Accept then turn Tools search on: one "Search the web" chip; its × turns both off (Tools unchecked) and the suggestion comes back. × on the one-message chip by pointer and by keyboard (Shift+Tab from the box, Enter; 2px solid outline): chip gone, focus back in "Message Orbit", text kept. Contrast: chip text 17.37:1 light, 16.33:1 dark; × 8.15:1 light, 8.59:1 dark; suggestion 17.37 / 16.33; Tavily line 9.29:1 light. No other text under 4.5:1 except the dark gradient greeting (unmeasurable, as before). No horizontal scrolling at any size, no page errors.
- **Demo status:** with 4 s network latency on an accepted search, the status reads "Preparing this turn…", never "Searching the web…" (1280 light, 375 dark). The live status needs live mode (not checked).
- **Item 2, suggestion (R7-2):** 35 typed cases at all four pairs, 0 misses: the six round-7 R7-2 asks plus "can you search online for exam tips", "please google a good study timetable app", "Search the web for study tips for finals", "Could you search the internet for scholarships for first year students?" and the round-7 web asks show it; own material ("search the web for the articles I saved on sleep", "google our group project topic", "search online for my lecture notes on mitosis", "search the web for the essay I wrote last week", "look online for the notes I uploaded", "google a cheap calculator for my stats class"), R5-1 ("Can you find papers I uploaded last week?", "Check the internet section of my notes…", "Look at the internet and society reading…", "Find three studies in my reading list…"), R6-1 ("check my draft online…", "Search my thesis online…", "Can you check my cover letter online?"…), R6-2 ("Rewrite this sentence: search the web for answers is lazy", "Proofread: search online for exam tips", "What happens when you search the web?", "Teach me how to google effectively") and plain study questions hide it. Also shown for "pls search online…", "Search Google for…", all caps, emoji and French text after "search the web for". Empty and spaces-only box: no suggestion. Suggestion 229×44.
- **Item 3, `run` bodies:** `POST /api/orbit` with `run` → 400 `{"error":"bad_request","tool":true}` for: a well-formed run, `run` + `web:true`, `run:{}`, `{content, run}`, `{content, web:true, run}`, Continue + `run`, a new chat `{content, run}` (no `conversationId`). The conversation's message count (8) and `updated_at` were the same before and after, and no `ledger` rows exist (demo writes none, so a charge can't be shown either way). Account B with A's ids also 400; signed out 401.
- **Item 4, regressions:** Length note and Continue (84×44) on open and after reload; Continue sends no `web`, answered by `xai-default`; after reload the bubble reads "Continue"; the next message is plain (1280 light, 375 dark). Stop on an accepted search (1280 light, 375 dark): request aborted, text and chip back, the Stop notice shows, and the saved chat has the demo reply. #161: `POST /api/chat` (openai, anthropic, google, xai) with B's folder or a missing id → 404 `not_found`, `POST /api/orbit` (plain, `web:true`, rule-matching) → 404 `course_unavailable`, no new conversation; own folder → 200. ChatGPT, Claude, Gemini, Grok (1280) and ChatGPT, Grok (375): send, regenerate and edit with "ñ", all 200 complete demo replies, no sideways scroll; "Always search first" on ChatGPT shows "Web search isn't set up…" at both sizes. Signed out: `POST /api/orbit` (plain, `web`, Continue, `run`), `GET /api/orbit?tools=search`, `GET /api/orbit?conversationId=…`, `GET /api/conversations/<id>` all 401 `not_signed_in`. Account B with A's chat: `POST /api/orbit` plain, `web:true`, Continue, `GET /api/orbit`, `GET`/`PATCH`/`DELETE /api/conversations/<id>` all 404 `not_found`; A still opens it. Stubbed failures (budget with Open Usage 99×44, sign-in, tool unavailable, busy, rate limit, 500) and offline each keep the text (375 light). Double-click Send adds one message; emoji kept; a 24,000-character message gets the context-limit message with the text kept.
- **Tests:** `safe-env.sh npx vitest run lib/orbit app/api/orbit lib/chat components/orbit-search.test.tsx app/api/chat`: 39 files, 907 passed, 0 failed (the round 7 R7-2 block now passes).

### Not checked in round 8

- "Searching the web…" during a live search, real search results and real cost: need live models and Tavily, not allowed.
- Related-question chips with an accepted one-message search: they only show on answers with web results, which demo mode never has.
- A real ledger charge: demo mode writes no ledger rows.
- Switching apps and back at 1280 (the harness couldn't find the desktop Orbit rail button; checked at 375 only).

### Test files changed

- None in round 8.

## Round 9

**1 bug found** (minor). Tested at HEAD `a04821d` (one-message search cleared when the box is emptied or its text is replaced by a starter, Prepare retry or a course launch), 2026-12-21.

Setup: dev server on port 3049 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase, synthetic account `orbitonly6-a@example.test`. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. Scripts, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r9/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### R9-1. Replacing the whole text without emptying the box first keeps the one-message search (minor, privacy and cost)

- **Where:** `components/orbit-chat.tsx`, the textarea `onChange` → `searchOnceAfterEdit(prev,{text,replaced:false})`. Selecting all and pasting or typing over it never leaves the box empty, so it counts as "typing more".
- **Steps:**
  1. Sign in as `orbitonly6-a@example.test`, open Orbit (any size or theme).
  2. Type "google the boiling point of ethanol"; tap "Search the web for this?". The "Search the web: this message" chip and the Tavily line show.
  3. Select all (Ctrl/Cmd+A, or long-press → Select all on a phone) and paste "Here is my essay intro, fix the grammar: Last summer I worked at my uncles store and learned alot." over it. (Same result typing over the selection.)
  4. Send.
- **Expected:** same as R8-1: the new text isn't the message the search was accepted for, so the turn is plain.
- **Actual:** chip and Tavily line stay; the request is `{"content":"Here is my essay intro…","web":true}`, answered on the tool path (`xai-default`). Live, the essay would go to Tavily and cost a tool turn. All four size/theme pairs. Minor because the chip stays visible, and paste-over-selection is less common than deleting first. A possible rule: also clear when the new text no longer starts with (or shares a prefix with) the text it was accepted for.
- **Test:** none (needs a full `OrbitChat` render). Browser evidence: `pr6r9/r9.mjs` step 7 / 7b, logs `r9-*.txt`.

### Notes (not counted)

- The starter path in item 2 can't happen exactly as written: starters only show while the box is empty, and emptying it already clears the search. Checked as accept → empty → tap "Explain a concept" → send: no `web`.
- "Prepare retry" and a course launch with an accepted search weren't reachable in demo mode (Prepare retry needs a `study_widget_invalid` reply); covered by the unit tests only.
- After any successful send, focus leaves "Message Orbit" (the box is disabled while busy and nothing refocuses it), so on desktop the student must click back in. Same on `main`; not from this change. After a failed send by clicking Send, focus is on Send.

### What passed (375 light, 375 dark, 1280 light, 1280 dark)

- **Item 1:** accept, then select all + Backspace: chip and Tavily line gone at once, focus in the box (`shots/1-empty-*.png`); the essay then sends with no `web`, `path:"legacy"`. Spaces only after accepting: chip gone; next send plain.
- **Item 2:** accept → empty → "Explain a concept": no chip, box holds the starter text, focus in the box with the cursor at the end (57/57); send has no `web`, `path:"legacy"`.
- **Item 3:** accept, type " at sea level please" at the end: chip and Tavily line stay; send → `web:true` once (tool path, `xai-default`), chip gone; "Explain that more simply" → no `web`, `path:"legacy"`.
- **Item 4:** stubbed 503 after accepting: "Orbit could not start this turn. Your message was not sent; try again.", text and chip kept; Send → `web:true` tool turn, chip gone; "thanks" → plain legacy. Offline after accepting: "You’re offline or the connection dropped. Your message wasn’t sent. Try again.", text and chip kept (`shots/4-offline-*.png`); Send once online → `web:true` once, chip gone.
- **Item 5:** focus stays in "Message Orbit" after accepting, emptying, spaces-only and tapping a starter; starter puts the cursor at the end.
- **Item 6 smoke (1280 dark, 375 light):** plain Orbit send → 200 `path:"legacy"`, done; Tools → Search the web → chip, send `web:true` on the tool path, chip still on; ChatGPT send with "ñ" → `/api/chat` 200 complete demo reply. No horizontal scrolling, no page errors at any size.
- **Tests:** `safe-env.sh npx vitest run components/orbit-search.test.tsx lib/orbit app/api/orbit`: 24 files, 686 passed, 0 failed (includes the new R8-1 block).

### Not checked in round 9

- Live search, real Tavily results and real cost: need live models and Tavily, not allowed.
- Prepare retry and course launch clearing in the browser (not reachable with demo replies); unit-tested only.
- A real phone keyboard and long-press Select all; Ctrl+A in a touch-emulated Chromium stood in for it.

### Test files changed

- None in round 9.

## Round 10 (HEAD 177446b: the one-message search is tied to the exact text it was accepted for)

No bugs found.

Setup: dev server on port 3046 through the safe-env wrapper (live keys, `TAVILY_API_KEY` and remote Supabase variables removed, `LIVE_MODELS=off`), local Supabase, synthetic account `orbitonly6-a@example.test`. Headless Playwright (Chromium) at 375×812 (touch) and 1280×800, light and dark. Demo replies only: no live model call, no Tavily call. Scripts, logs and screenshots are in `/tmp/claude-0/s/782726663303/scratchpad/pr6r10/` (not committed). No redirect went to port 3000. The server was stopped afterwards.

### What passed (375 light, 375 dark, 1280 light, 1280 dark)

- **Item 1 (select all + paste):** accept on "google the boiling point of ethanol", Ctrl/Cmd+A, paste the essay: "Search the web: this message" chip and the Tavily line are gone at once, no suggestion (essay isn't a search), focus stays in "Message Orbit" (`shots/1-pasted-*.png`). Send → request has no `web`, `path:"legacy"`.
- **Item 2 (type over):** accept, select all, first key "F": chip and Tavily line gone after that one key; send "Fix my essay r10" → no `web`, legacy.
- **Item 3 (type more):** accept, End, type " at sea level please r10": chip and Tavily line stay; send → `web:true` once on the tool path (`xai-default`), chip gone; "Explain that more simply" → no `web`, legacy. Also: accepting with a trailing space ("…ethanol ") then typing "in kelvin" keeps the chip (the stored text is trimmed).
- **Item 4 (cut short):** accept, Backspace: chip gone after the first Backspace (and still gone after 2 and 3); the suggestion button comes back because the shorter text still reads as a search. Retyping the same three letters doesn't bring the chip back (the student must accept again); send → no `web`, legacy. Typing at the start ("please google…") also clears it. Both are the conservative reading of the rule.
- **Item 5 (failed send):** stubbed 503 after accepting: "Orbit could not start this turn. Your message was not sent; try again.", text and chip kept; Send → exactly one more POST, `web:true` tool turn, chip gone; "thanks" → plain legacy. Offline after accepting: "You’re offline or the connection dropped. Your message wasn’t sent. Try again.", text and chip kept (`shots/5-offline-*.png`); Send once online → one POST with `web:true`, chip gone. Offline fail, then typing " for chem" at the end, then Send online → chip kept through the edit, `web:true` once.
- **Item 6:** focus stays in "Message Orbit" after accepting, pasting, typing over and each Backspace. No horizontal scrolling at any size, including a long unbroken string with accents and emoji under the chip (`shots/6-long-*.png`); the chip's remove button is 44×44. No page errors. Smoke (1280 dark, 375 light): plain Orbit send → 200 `path:"legacy"`, done; Tools → Search the web → chip, send `web:true` on the tool path, chip still on; ChatGPT send with "ñ" → `/api/chat` 200 complete demo reply.
- **Tests:** `safe-env.sh npx vitest run components/orbit-search.test.tsx lib/orbit app/api/orbit`: 24 files, 688 passed, 0 failed.

### Notes (not counted)

- As in round 9: after clicking Send, focus is not back in "Message Orbit" (on Send after an offline failure, nowhere after a success or a 503). Same on `main`.

### Not checked in round 10

- Live search, real Tavily results and real cost: need live models and Tavily, not allowed.
- A real phone keyboard, long-press Select all and the OS paste menu; Ctrl+A and `insertText` in touch-emulated Chromium stood in for them.
- Prepare retry and course launch clearing in the browser (not reachable with demo replies); unit-tested only.

### Test files changed

- None in round 10.
