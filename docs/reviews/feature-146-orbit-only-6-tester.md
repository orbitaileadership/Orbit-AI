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
