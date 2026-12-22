# Plan: every tool inside Orbit

Part of [#146](https://github.com/orbitaileadership/Orbit-AI/issues/146). Code checked at commit `eec22b8`. Written December 19, 2026.

Nothing here is built, and no live model was called. All costs are estimates from the prices in `config/`.

## 1. The plan in short

- **A plain question works as it does today.** Orbit's adaptive or voting path answers it.
- **A question that needs a tool becomes a "tool turn".** One AI uses the tool and writes the answer. There is no planner, no voting and no second AI.
- **Our server picks that AI** from Orbit's existing list before any paid call. It never swaps to another AI afterwards.
- **We reuse the chat engine.** The code that already runs search, files, plugins and folders moves into a shared module. `/api/orbit` calls it. We don't build a second tool loop.
- **The limits stay.** A tool turn is held to the same $0.15, 8 calls and 4,000-token answer as any Orbit turn. No price, allowance, limit or model ID changes.
- **No database migration is needed** for PRs 6–10.
- **Four things don't fully fit** today's limits. They are in [section 9](#9-doesnt-fit-todays-limits) for Noah.

Short names used for code references:

| Short name | File |
|---|---|
| `chat` | `app/api/chat/route.ts` |
| `orbit` | `app/api/orbit/route.ts` |
| `ui` | `app/chat/chat-app.tsx` |
| `orbit-ui` | `components/orbit-chat.tsx` |
| `menu` | `components/tools-menu.tsx` |

## 2. Every tool, and where it is today

Orbit's request accepts only text, a thinking level, a chat, a course and up to 3 files (`orbit:59-62`). Its prompt tells the AI it has no browsing or execution tools (`orbit:142`, `lib/orbit/direct-context.ts:36`). Orbit's model call also refuses anything that isn't text (`lib/orbit/call.ts:106`). "Request" below means that list doesn't include the tool.

"Added" means the tool wasn't in the issue's table.

### Search, files and images

| Tool | In the four chats | In Orbit today | PR |
|---|---|---|---|
| Automatic web search | `chat:349-351`, `lib/search/tools.ts:4` | Missing (request, `orbit:142`) | 6 |
| "Always search first" | `chat:252`, `menu:182` | Missing (request) | 6 |
| Web sources and `[W#]` citations | `ui:1729` | Missing: history returns no sources (`orbit:38`) | 6 |
| Related questions | `ui:1772` | Missing: the Orbit screen shows only Copy and Read aloud (`orbit-ui:444`) | 6 |
| Images | `chat:412-424` | Missing: refused on attach (`orbit-ui:265`) | 7 |
| Paste a screenshot, or drag files in (added) | `ui:1368-1371` | Missing: only the attach button | 7 |
| Send a file with no text (added) | `chat:92` | Missing: an empty message is refused (`orbit:59`, `orbit-ui:270`) | 7 |
| Scanned PDFs, read as pages | `lib/chat/material.ts:188-216` | Missing: refused on attach (`orbit-ui:265`) | 7 |
| PDFs and documents | `chat:203-231` | Partial: 3 text files, 2,000 tokens, current message only (`lib/orbit/attachments.ts:15-37`) | 7 |
| `[S#]` file citations | `lib/chat/material.ts:372` | Missing: file names in plain text (`orbit:142`) | 7 |
| Project and course file retrieval (added) | `chat:224-231` | Partial: course details plus up to 5 file excerpts, with no saved sources (`lib/courses/context.ts:46`) | 7 |
| "Only use my course material" | `chat:132-136`, `menu:193` | Missing: not read from the chat (`orbit:97`) | 7 |
| YouTube video, from a link in the question (added) | `chat:425-427`, Gemini only | Missing (request) | 8 |
| Create image | `app/api/images/route.ts:71-99`, `ui:1150-1178` | Missing: no button, and history doesn't return images (`orbit:38`) | 9 |

### Tools that run in the browser

| Tool | In the four chats | In Orbit today | PR |
|---|---|---|---|
| Python | `lib/code/tools.ts:4`, `ui:981-1005` | Missing (request, `orbit:142`) | 8 |
| Run Python again (added) | `ui:1098` | Missing: no Python results to rerun | 8 |
| Folder on the computer: read | `lib/folder/tools.ts:19-68`, `ui:828-837` | Missing (request) | 8 |
| Folder: create or change files, with approval and the "Don't ask for edits" setting (added) | `ui:1065-1086` | Missing (request) | 8 |

### Plugins and skills

Every plugin is missing in Orbit, because the request has no `plugins` or `skills` field (`orbit:59-62`). All move in PR 8.

| Plugin or skill | In the four chats | Notes |
|---|---|---|
| GitHub, Notion | `lib/plugins/catalog.ts:45`, `lib/plugins/catalog.ts:240` | Student's own sign-in. Read only |
| Google Drive, OneDrive | `lib/plugins/catalog.ts:117`, `lib/plugins/catalog.ts:206` | Own sign-in. Changes need confirmation |
| Gmail, Outlook mail | `lib/plugins/catalog.ts:64`, `lib/plugins/catalog.ts:157` | Own sign-in. Changes need confirmation |
| Google Calendar, Outlook Calendar | `lib/plugins/catalog.ts:93`, `lib/plugins/catalog.ts:184` | Own sign-in. Changes need confirmation |
| Zotero | `lib/plugins/catalog.ts:253` | Student's own key |
| Wikipedia, arXiv, Semantic Scholar, Crossref | `lib/plugins/catalog.ts:276`, `lib/plugins/catalog.ts:288`, `lib/plugins/catalog.ts:297`, `lib/plugins/catalog.ts:316` | Free, no sign-in |
| YouTube | `lib/plugins/catalog.ts:265` | See the YouTube row above |
| Plugin write actions (added) | `ui:1010-1030` | The student confirms each one |
| @mention a plugin (added) | `ui:782`, `ui:1240-1250` | |
| "Add from apps" | `menu:109`, `ui:681-702` | The picked file is uploaded and stored, like any attachment. YouTube only adds a link |
| Built-in skills: flashcards, exam planner, essay feedback, citations, lab report, math checker | `lib/plugins/skills.ts:11-36` | Extra instructions, not extra calls |
| Own skills: written by the student or uploaded as a file (added) | `components/plugins-page.tsx:124-128`, `lib/plugins/state.ts:66-70` | Up to 12 (`lib/plugins/skills.ts:7`) |
| The Plugins and Skills page (added) | `ui:1543-1557` | Opening it leaves Orbit (`ui:1422`). PR 8 gives it a place inside Orbit, before PR 10 hides the old screen |

### Voice

| Tool | In the four chats | In Orbit today | PR |
|---|---|---|---|
| Dictation | `app/api/transcribe/route.ts:34`, `ui:1343` | Missing: no button in the message box (`orbit-ui:322`) | 9 |
| Voice conversation | `ui:1360`, `ui:1824` | Missing (request has no `voice`) | 9 |
| Read aloud | `app/api/speak/route.ts:34`, `ui:1757` | **Works** (`orbit-ui:444`) | 9 checks it |

### Study, memory and chat controls

| Tool | In the four chats | In Orbit today | PR |
|---|---|---|---|
| Study modes: Explain, Hints only | `lib/chat/context.ts:77-87`, `menu:203` | Missing (request has no `mode`) | 8 |
| Quiz me, in an ordinary chat | `lib/chat/context.ts:77-87`, `chat:321-333` | Missing (request has no `mode`) | 8 |
| Course quizzes | `app/api/courses/[id]/quiz/route.ts:15` | **Works** (`orbit:107-128`) | 8 checks it |
| Quiz progress and "Practise what I missed" (added) | `ui:1221-1237` | Missing: not on the Orbit screen | 8 |
| Interactive widgets: calculator, chart, diagram, quizzes, flashcards (added) | `lib/widgets/schema.ts`, `config/quality.ts:13-19` | **Works**, same answer renderer (`components/markdown.tsx:70`) | None |
| Memory: save and use preferences | `chat:335-343`, `chat:569-572` | **Works** (`orbit:134-135`, `orbit:287-301`) | None |
| "Memory updated" line with Manage (added) | `ui:1747-1752` | Missing: memories are saved without telling the student (`orbit:301`) | 8 |
| Memory: find older messages in the same chat, and saved memories past the first 12 (added) | `lib/chat/retrieval.ts:55-59`, `chat:399-402` | Missing in Orbit | 8 |
| Long-chat summary (added) | `chat:377-396` | **Works** (`orbit:244-250`, `lib/orbit/direct.ts:93`) | 6 keeps it on tool turns |
| Export | `ui:1582`, `ui:1758` | Missing: no button (`orbit-ui:444`) | 8 |
| Import | `components/import-history.tsx:85-89` | Missing: the server refuses Orbit (`app/api/import/route.ts:16`) | 8 |
| Rename | `ui:598` | Missing on screen. The server already allows it (`app/api/conversations/[id]/route.ts:62-97`) | 8 |
| Move to a project, search chats, save to course (added) | `ui:606`, `ui:1841`, `ui:728` | Missing on the Orbit screen | 8 |
| Archive, delete | `app/api/conversations/[id]/route.ts:62-99` | **Works** (`orbit-ui:240`, `orbit-ui:250`) | None |
| Try again, regenerate, edit a sent message, continue (added except retry) | `chat:162-171`, `ui:1740`, `ui:1760`, `ui:1781` | Missing: the student can only send a new message (request has no `retry`) | 8 |
| Stop (added) | `chat:531-540` | **Works**. A call already sent may still finish and be charged (`orbit-ui:302`) | 6 keeps it |
| Copy (added) | `ui:1756` | **Works** (`orbit-ui:444`) | None |
| Low-allowance warning before sending (added) | `ui:1196-1219` | Missing: no warning on the Orbit screen | 6 |
| Feedback (added) | `app/feedback/page.tsx` | **Works**: its own page, not tied to an AI | None |

## 3. Which way to build it

| | A. Share the chat engine | B. Extend adaptive Orbit |
|---|---|---|
| What we do | Move the chat route's turn code to `lib/chat/turn.ts`. Both routes call it | Teach the planner, admission and call code about every tool |
| New logic | Choosing the AI, and the $0.15 check | Images, PDFs, tool rounds, citations, saved sources, continuing after the browser runs a tool |
| Risk to the four live chats | Moving the code changes nothing. Two small, tested changes follow it (below) | None |
| Risk to plain Orbit answers | Low: that path isn't touched | High: every stage changes |
| Turns that span requests | Already work (`chat:150-161`) | Don't exist. Admission lives in one process for one request (`lib/orbit/admission.ts:18`) |
| Removing the four AIs | A switch on `/api/chat`. The engine stays for Orbit | Two tool systems to maintain until the old one is deleted |

**Recommendation: A.** B would rebuild working code inside a path that refuses non-text content on purpose.

**PR 6 starts with separate commits, so the second reviewer can check each one:**

1. **The move.** The engine goes to its new file with no behaviour change. All existing chat tests pass unedited.
2. **Two tested behaviour changes.** (a) The server generates the reply ID before the first paid call and puts it on every reservation. Only the ID is early. The reply row is still added where it is today (`chat:477-488`), so a refused turn leaves no empty reply. (b) Retry and edit check the allowance and reserve the answer **before** deleting the old reply. Today they delete first (`chat:166`).
3. **The browser loop move**, with its search step and no behaviour change.

### Module boundaries

| Module | What it does | PR |
|---|---|---|
| `lib/chat/turn.ts` (new) | `runChatTurn({ user, supabase, request, input, policy })`. The body of `chat` after sign-in and request checks | 6 |
| `app/api/chat/route.ts` | Keeps sign-in, request checks, and the rule that a chat uses its own AI (`chat:71-72`, `chat:102`) | 6 |
| `app/api/orbit/route.ts` | Plain turns unchanged. Sends tool turns to `runChatTurn` with an Orbit policy | 6 |
| `lib/orbit/tool-route.ts` (new) | One pure function: does this message need a tool, and which AI answers it | 6, then one case per PR |
| `lib/orbit/tool-budget.ts` (new) | Adds up this turn's cost so far, and decides whether tools fit | 6 |
| `config/orbit.ts` | The order of AIs for each kind of tool, using IDs already there | 6 |
| `lib/chat/tool-loop.ts` (new, moved from `ui:860-1094`) | The browser side: send a turn back with tool results. Both screens use it | 6 moves the loop and the search step (`ui:975-980`). 8 adds the Python, plugin and folder steps |

The **policy** is the only new idea in the engine. It holds the chosen AI, the thinking level, the 4,000-token answer cap, the $0.15 check, one deadline, the memory rule, and how to save the Orbit reply. The four chats pass a policy that changes nothing.

No new dependency is needed.

### Where PR 6 differs from this plan (December 21, 2026)

- **The free rule only suggests search (fix round 6).** Section 4 step 2 and the Web search row in section 6 say the rule sends a question to a tool turn and the AI then decides. PR 6 doesn't: six tester rounds showed a word rule can't reliably tell the student's own work from a web question, and a wrong guess sent their words to Tavily and bought a tool turn. Now the rule only shows "Search the web for this?" under the message box; accepting it turns on "Search the web". The server takes the tool path only for "Search the web" (`web: true`) or a Continue on a tool reply, runs the one search itself before the answer, and offers the AI no tools. Everything else, rule match or not, is a plain Orbit turn.
- **The browser loop.** `lib/chat/tool-loop.ts` holds the reader, the search step and `runToolLoop`. The Orbit screen now reads one response with `readTurn` (no AI-requested rounds, fix round 6); the four chats' screen (`app/chat/chat-app.tsx`) uses the reader and search step but keeps its own outer loop. Moving that loop into the shared function made the React Compiler lint analyse the whole chat screen and fail on older code there, which is out of scope. PR 8 can finish the move when it adds the Python, plugin and folder steps.
- **Older-message lookup is off on tool turns** until PR 8, so no extra paid embedding call runs inside the $0.15. Long chats still get their summary.
- **The summary check is an estimate.** Before a due long-chat summary, the turn checks the most a summary can reserve (`summaryBoundMicros`) against the $0.15. If it doesn't fit, the summary is skipped for this answer and the student is told. The summary still reserves and settles through its own path and carries the reply ID, so its real cost counts afterwards.

### Where PR 8 differs from this plan (December 21, 2026)

- **Split, and what is left out.** PR 8 is split into 8a–8d (owner decision, #146 comment 7929468131). 8a is Python and the computer folder in Orbit, with AI-requested tool rounds. **YouTube is out of PR 8**: a YouTube link stays a plain Orbit turn, where the search suggestion may show. **Wolfram is to be removed from the app in 8b**; 8a adds no Wolfram path. The Wolfram text elsewhere in this plan was left for 8b to remove (done in 8b, below).
- **Python is suggest-only.** Like search since PR 6 fix round 6, no word rule starts Python. The free rule (`asksForPython` in `lib/orbit/tool-route.ts`, or a data file attached) only shows "Run Python for this?"; accepting it applies to that one message. The standing choice is Tools → Run Python, on for the open chat only (screen state, no migration; it resets on reload or another chat). Without either, a matching message is a plain Orbit turn and the AI is offered no Python.
- **The folder is only chosen.** Tools → Folder (the existing folder picker and settings) shows a "Folder: <name>" chip; folder tools are offered only while it shows, and only its name reaches the server.
- **Sticky tool path for folder chats.** A chat that has used the folder (a saved reply whose Orbit details name `folder`) stays on tool turns, so its later questions go to one AI and the composer names every company that has read it ("files or apps"). Orbit saves no memories automatically from such a chat. An image-only or search chat isn't a folder chat.
- **Search stays server-only.** In a Python or folder turn the AI is still offered no `web_search` tool; Search the web searches once before round 1, and a round carrying a browser web result is refused.
- **The four chats keep their own outer loop.** The Orbit screen runs its rounds with `runToolStep` in `lib/chat/tool-loop.ts` (Python, folder and approvals); `app/chat/chat-app.tsx` is unchanged.
- **Voice, course-only and quizzes.** Voice in a chat that has used the folder, or with Run Python or the folder on, is refused (409 `voice_tools`) and the Talk button says why. Course-only refuses both (400 `course_only_tools`), and the screen keeps them apart. Quiz chats don't offer them and the server refuses them (400 `tools_quiz_chat`).
- **8c: study modes, memory and retry (December 22, 2026).** D1: a study mode rides the path the question takes anyway (Explain and Hints only on plain or tool turns; Chat adds nothing). D2: Quiz me makes a legacy quiz chat on the plain quiz path, and is refused in chats with files, folder use or course-only (one-AI file quizzes are a follow-up). D4: the older-message lookup runs on tool turns only, round 1 only, at most once, never in folder chats, inside the turn's $0.15 and 8 calls; skipped (not refused) when it doesn't fit, and off with `SMART_MEMORY_ENABLED` off. D5: Try again and Edit aren't offered in quiz chats, so quiz results are never counted twice.
- **Stale lines corrected.** Section 10's folder rule and section 12's #145 row said PR 8 would store folder data under the student's ID and that #145's fix hadn't merged. #145's fix (#153) has merged: `lib/browser-data.ts` ties the folder, its helper link and "Don't ask for edits" to the student and clears them on sign-out, and the Orbit screen reads them only after `claimBrowserData`. Those lines now say so.

### Where PR 8b differs from this plan (December 22, 2026)

- **Plugins are suggest-only, and only chosen.** A switched-on plugin alone adds nothing to an Orbit question (the four chats still offer every switched-on plugin). The student chooses plugins under Tools → Plugins (the open chat; screen state), with an @mention (one message), or by accepting "Use <app> for this?" (one message; shown only when neither "Search the web for this?" nor "Run Python for this?" shows, the first matching switched-on plugin in Tools order). The server takes only plugin IDs with tools (`lib/orbit/plugins.ts`), never tool definitions from the browser, and refuses anything else (400), so `wolfram` and `youtube` can never be offered. Plugin steps run in the browser with the student's sign-in through the same step as the four chats (`lib/plugins/step.ts`, used by both screens), and join 8a's rounds: Orbit details record `tools: ["plugin"]` and `plugins`, a waiting call must be a tool of one of those plugins, and a round must carry exactly the saved plugins.
- **Sticky path and memory rule for plugin and app chats.** A chat with a saved reply whose Orbit details name `plugin` or `app` stays on tool turns (one AI), refuses voice, names every company that has read it, and saves no memories automatically. Files picked in Tools → Add from apps (the four chats' pickers, without YouTube) are saved as an app use (`app`, D5). A failed check refuses the turn (500).
- **Skills ride the plain path.** A skill alone is not a tool turn and never makes a chat sticky. On legacy voting its text goes to the lead only; on adaptive Orbit, to every call of the turn as one of its constraints; on a tool turn, to the one AI. No extra call. Skills don't apply in quiz chats. Skills are also not sent on voice turns or on Continue: the Orbit screen leaves them out of both (`components/orbit-chat.tsx`), and a voice tool turn ignores any it is sent (`app/api/orbit/route.ts`). A voice answer is short and spoken, and a Continue only finishes the saved answer. Recorded in fix round 1 so the drop isn't silent.
- **Refused combinations.** Plugins with voice (409 `voice_tools`), with course-only (400 `course_only_tools`), in quiz chats and quiz starts (400 `tools_quiz_chat`), and with Continue (Continue doesn't re-offer plugins).
- **The Plugins page opens inside Orbit**, from Tools → Plugins, the @mention list and Settings → Plugins & skills. Back returns to the same Orbit chat; "Try asking" starts a new Orbit chat.
- **YouTube is left out** (owner decision 2): no YouTube in Orbit's Add from apps, and nothing in Orbit says it watches videos.
- **Wolfram is removed from the app** (owner decision 3): the plugin, its tool, its reservation and price (`wolframRequestMicros`), its settings and its rows in this plan. Old chats that used it still open and read; an old Wolfram step keeps its saved label and isn't counted as "your folder".

## 4. How a tool turn works

1. The server checks sign-in, access and ownership, as today.
2. `tool-route.ts` decides: plain turn or tool turn. This is a free rule, not an AI call.
3. For a tool turn, it picks the first available AI that can read **everything** in the message.
4. It takes the student's turn lease, then checks that the tools **and** the final answer fit in $0.15 ([section 8](#8-paid-calls-and-the-015-limit)).
5. `runChatTurn` reserves the cost, calls the AI, and settles the cost.
6. If the AI asks for a tool, the browser sends the turn back with the result. Steps 4–5 repeat. For search, the browser only passes the request on, and our server runs it.
7. The answer is saved with its sources, activity and the AI that wrote it.

**Adaptive on or off makes no difference.** The choice in step 2 happens before the adaptive check and before voting's "all four AIs must be available" check (`orbit:67-77`). So tools work with `ORBIT_ADAPTIVE_ENABLED` on or off.

### Which AI answers

The first row that matches wins:

| Order | The turn includes | AI, in order | Why |
|---|---|---|---|
| 1 | A YouTube link in the question | Gemini 3.6 Flash only | Only Google's AI can watch the video. It also reads images and PDFs (`lib/providers/google.ts:30-32`) |
| 2 | Voice conversation | Claude Haiku 5.5, then GPT-6 Luna | Quick, short answers. Both read images and PDFs. The four chats use the student's chosen AI here |
| 3 | A PDF in the chat with scanned or picture pages | Claude Sonnet 5.5, then GPT-6.1 Sol | Grok can't read PDF pages (`config/models.ts:331`) |
| 4 | Anything else: search, images, text documents, Python, plugins, folders, study modes | Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol | Lowest priced of the three. All support thinking levels (`config/thinking.ts:8`) |

**Mixed turns follow the same order.** A scanned PDF plus a search goes to Claude. A video plus a file goes to Gemini. If no AI that can read everything is available, nothing is sent or charged. The student sees "No AI can read all of this right now: scanned pages. Remove it or try again later."

- "Available" means we have a key and the provider isn't paused. We use adaptive Orbit's stricter check (`lib/billing/budget.ts:78`), which refuses if the setting can't be read.
- If none is available, the student sees "That tool isn't available right now." Nothing is charged. For YouTube: "Orbit can't watch YouTube videos right now. You can paste the transcript instead."
- If the chosen AI fails after the call starts, the turn fails. We don't try another AI.
- A student's thinking level is always honoured. Voice has no thinking level. It also can't let the AI pick tools, as today, but "Search the web" still works in it (`chat:252`). Its screen says "Voice gives short, quick answers. Turn on Search the web if you need recent facts."
- Gemini 3.6 Flash is cheaper, but the config says it has been failing on our Google key since December 13 (`config/orbit.ts:45`). That is why it isn't first.
- **Answers are capped at 4,000 tokens**, Orbit's existing limit (`config/orbit.ts:12`). The Orbit policy must pass it, because the engine uses 8,000 today (`chat:458`). So answers can be shorter than in the old chats, and hidden thinking uses the same 4,000. An answer that is cut off shows as incomplete, with Continue.

### When a turn takes several requests

Python, folders and most plugins run in the student's browser. A search the AI asks for also goes through the browser. So one turn can take several requests.

| Question | Answer |
|---|---|
| How is the turn identified? | By the reply ID, which the server generates before the first paid call |
| What carries the ID? | Every reservation, as `parentRequestId` (`lib/billing/budget.ts:19`): search, summary, older-message lookup and answer (Wolfram removed in PR 8b). None sends it today |
| Which round is it? | The server counts this reply's answer calls in the ledger. The browser doesn't say. Each round's ledger ID is made from the reply ID and round number, so the ledger refuses a repeat (`supabase/migrations/0025_trial_usd_budget.sql:13`) |
| Turn lease | Each round takes the lease and gives it back. It isn't held while the student decides whether to approve something |
| Calls and cost | Read from the ledger each round, never from the browser. All rounds share one $0.15 and one 8-call limit |
| Time limit | **One 240-second deadline for each server request** (`config/orbit.ts:32`), shared by search, summary, lookup and answer. Each has its own timer today (`chat:284`, `chat:518`). The route allows 300 seconds (`orbit:27`), so 60 are left to save the reply, settle costs and give back the lease. Waiting for the student doesn't count |
| Saved reply | Saved as "partial" after each round. Its Orbit details also say "waiting", and list the tool calls the AI asked for |
| Tab closed | The reply stays "partial" and shows "This answer didn't finish." It never shows as complete |
| Whose result is it? | The chat must belong to the student, and the reply must be the newest one and from the same AI (`chat:150-161`). **New checks:** the reply must still be waiting, and the results must match the calls the AI asked for. A replayed round, a finished or stopped reply, or a call the AI never asked for is refused |
| What does Continue do? | It sends a new message, as today (`ui:1740`). That is a new turn, with a new reply ID and its own $0.15. It never reopens the old reply. A round that fails can't be resent: the student uses Try again |
| Can the browser fake a result? | Only for its own student's answer. Students can edit their own saved replies, so cost and rounds come from the ledger, which they can't change. Results are treated as data. Web results never come from the browser (`chat:312-318`) |

## 5. Design for each tool

| Tool | Who runs it | Files changed | Automatic or chosen |
|---|---|---|---|
| Web search | Our server, through Tavily | Section 3 modules, `orbit-ui` | Automatic when the free rule spots a need: a link, "look this up", or recent facts. The AI then decides. "Search the web" forces it |
| Sources, `[W#]`, Related | No extra call | `orbit-ui` reuses the chat's source cards. `orbit` GET returns sources | Automatic |
| Images, scanned PDFs, documents | Our server loads them | `orbit-ui` (attach, paste, drag, send without text), `orbit`, `lib/orbit/tool-route.ts` | Automatic when the chat has attached files, including follow-up questions |
| Course excerpts with `[S#]` | Our server | `lib/orbit/direct-context.ts`, `orbit`. Waits for #143 | Automatic. Text-only course questions stay on the plain path |
| Only my course material | Our server, strict rules at `lib/chat/context.ts:134-144` | `orbit`, `orbit-ui` | Chosen. Turns search off |
| Python | Student's browser, in a sandbox (`lib/code/runner.ts:28-33`) | Shared tool loop, `orbit-ui` | Automatic when a data file is attached, or the question clearly asks to calculate, plot or run code. Can be chosen |
| Plugins | Browser or our server (`lib/plugins/run.ts:52`) | Shared tool loop, `orbit-ui` | Automatic when a switched-on plugin is named or clearly matches the question, such as "What's due this week?" and a calendar. @mention forces it |
| Skills, Add from apps, Plugins page | Existing code | `orbit-ui` | Chosen. A question with a skill switched on, own ones included, is a tool turn. A picked app file becomes an attachment |
| Folder | Student's browser | Shared tool loop, `orbit-ui` | Chosen. On while the folder chip shows. "Don't ask for edits" moves too, and deletes still always ask. All three are tied to the student ([section 10](#10-privacy-and-safety)) |
| YouTube | Google's AI | `lib/orbit/tool-route.ts`, `orbit-ui` | Automatic for a YouTube link. This rule comes before the search rule, so the link isn't searched |
| Study modes | The answering AI | `orbit`, `orbit-ui` | Chosen |
| Find older messages | Our server | Already in the engine | Only if the student turned memory on, and the server's `SMART_MEMORY_ENABLED` is on (`lib/chat/retrieval.ts:55-59`) |
| Export, rename, move, search chats, save to course, import | Existing code | `orbit-ui`, `app/api/import/route.ts` | Chosen |
| Retry, regenerate, edit, continue | Same path as the first try | `orbit`, `orbit-ui` | Chosen. Each try is a new paid turn with its own $0.15 |
| Create image | OpenAI, through `app/api/images/route.ts` | That route (so it can start an Orbit chat), `orbit-ui` | Chosen. Gemini's and Grok's image makers (`config/models.ts:319-327`) aren't offered in Orbit |
| Dictation, read aloud | Existing routes | `orbit-ui` | Chosen |
| Voice conversation | Claude Haiku 5.5, plus dictation and read aloud | `orbit-ui` mounts the existing voice screen | Chosen |

**The one Tools button** holds: Add files, Search the web, Create image, Run Python, Plugins, Folder, Study mode, Only my course material, Thinking level. Dictation and voice stay beside the message box.

**What changes from today.** The four chats offer search, Python and every switched-on plugin on almost every question (`chat:349-351`, `ui:844-852`), and the AI decides. In Orbit, one free rule on our server decides first whether to offer them, so plain questions keep the cheaper path. The rule will miss some questions. Then the student can use the Tools button or @mention. Letting the planner spot them can come after #143.

## 6. Context limits

The existing chat limits in `config/context.ts` can apply to tool turns with **no config change**. The plain path keeps its 8,000 tokens (`config/orbit.ts:13`).

| Content | Limit that applies | Where |
|---|---|---|
| Whole request | 8,000, or 16,000 for complex work. Never over 48,000 | `config/context.ts:3-5` |
| Search, plugin, Python and folder results | 10,000 together | `config/context.ts:7` |
| Document text | 2,000, or 12,000 for large tasks | `config/context.ts:12-13` |
| Images | 4, at 1,600 tokens each | `lib/chat/material.ts:27-28` |
| Scanned pages | 8, at 2,000 tokens each | `lib/chat/material.ts:30-31` |
| Files per message | 3, unchanged | `config/orbit.ts:15` |

The $0.15 limit is often tighter. This is the most one call can take in:

| AI | One call at 8,000 tokens reserves | Largest single request under $0.15 | Calls at 8,000 tokens under $0.15 |
|---|---|---|---|
| Grok 4.7 | $0.0424 | 48,000 (the context limit) | 3 |
| Claude Sonnet 5.5, GPT-6.1 Sol | $0.0630 | 38,260 | 2 |
| Gemini 3.6 Flash | $0.0219 | 48,000 (the context limit) | 6 |
| Claude Haiku 5.5, GPT-6 Luna | $0.0032 | 48,000 (the context limit) | 8 (the call limit) |

How a reservation is worked out (`lib/chat/context.ts:60-62`): input tokens × 1.15 × the higher of the input and cache prices, plus output tokens × the output price. Every figure here and in section 8 uses Orbit's 4,000-token answer cap. At the engine's 8,000, one Grok call would reserve $0.0664, and these tables would not hold. Voice answers are capped at 1,200 (`chat:49`).

When tool results have to be shortened, the existing code does it and the AI is told (`lib/chat/tool-context.ts:23-57`). The student sees "Orbit read part of this, not all of it." Nothing is dropped silently.

## 7. What it costs

Estimates. A typical question is 3,000 tokens in and 700 out (`lib/billing/estimate.ts:6-7`). Hidden thinking tokens aren't included, so real costs can be higher. Prices per million tokens, in then out: Grok 4.7 $2 and $6, Sonnet 5.5 $2 and $10, Haiku 5.5 $0.10 and $0.50, Gemini 3.6 Flash $0.75 and $3.75 (`config/models.ts`).

| Question | How it's worked out (tokens in/out) | Estimate | Against a plain question |
|---|---|---|---|
| **Plain question** | Haiku plans 3,000/300, Grok answers 3,000/700 | **$0.0107** | 1× |
| Search, chosen | Search $0.008, Grok 7,500/700 | $0.0272 | 2.6× |
| Search, AI decides | As above, plus Grok 3,500/60 first | $0.0346 | 3.2× |
| Image | Grok 4,600/700 | $0.0134 | 1.3× |
| Ordinary document | Grok 5,000/700 | $0.0142 | 1.3× |
| Large document | Grok 15,000/700 | $0.0342 | 3.2× |
| Scanned PDF, 8 pages | Sonnet 19,000/700 | $0.0450 | 4.2× |
| Python | Grok 3,500/300, then 4,500/700 | $0.0220 | 2.1× |
| Plugin or folder, 2 tool rounds | Grok 4,000/60, 7,000/60, then 10,000/700 | $0.0469 | 4.4× |
| YouTube, longest allowed | Gemini 3.6 Flash 48,000/700. Google's price doubles on January 1, 2027 (`config/models.ts:215`) | $0.0386, then $0.0773 | 3.6×, then 7.3× |
| Create image | Flat price (`config/models.ts:319-327`) | $0.0400 | 3.8× |
| Dictation | $0.003 a minute (`config/voice.ts:7`) | $0.0030 a minute | Added to the question |
| Read aloud, 3,000 characters | OpenAI $0.02, or ElevenLabs $0.05, per 1,000 | $0.06 or $0.15 | Added to the question |
| Voice conversation, one exchange | 15 s dictation, Haiku 2,000/350, 500 characters spoken. Search adds about $0.0085 | $0.0111 to $0.0261 | 1.0× to 2.5× |
| Find older messages | Short OpenAI embedding | About $0.0001 | Added to the question |
| Study modes, skills, `[S#]`, Related | Same call, slightly longer prompt | About the same | 1× |
| Widgets, export, import, rename, move, archive, delete, copy, stop, chat search, feedback | No AI call | No added model cost | None |

A tool turn saves the planner call, about $0.0005.

## 8. Paid calls and the $0.15 limit

### Reserve, call, reconcile

Every paid call reserves first, then calls, then records the real cost (`lib/billing/budget.ts:25`, `lib/billing/budget.ts:45`).

| Paid call | Ledger operation | Counts toward $0.15? |
|---|---|---|
| Each AI round in a tool turn | `chat` | Yes |
| Web search | `search` | Yes |
| Long-chat summary | `summary` | Yes |
| Finding older messages | `embedding` | Yes |
| Create image | `image` | No. $0.04 flat, the allowance, and 12 requests a minute (`app/api/images/route.ts:68`) |
| Dictation | `transcription` | No. 5 minutes at most (`config/voice.ts:9`), the allowance, and 12 a minute (`app/api/transcribe/route.ts:22`) |
| Read aloud | `speech` | No. 600 characters a request (`config/voice.ts:20`) and the allowance |

**Wolfram** was removed from the app in PR 8b (owner decision 3, December 21, 2026): no Wolfram tool, route, reservation or price remains, and `POST /api/plugins/public` refuses `wolfram_query` before anything runs.

**Retries.** Each ledger request ID is unique, so the same call can't be reserved twice. A search reuses one ID per question (`chat:278-279`), so a resend can't buy it again. A student's "Try again" is a new turn with new IDs.

| What happened | What is recorded |
|---|---|
| Finished | Real cost. The rest of the reservation is returned to the allowance |
| Provider refused before starting (401, 403, 404, 429) | Released, no charge (`lib/billing/outcome.ts:3-6`) |
| Timed out, cut off, or we can't tell | "Uncertain": the full reservation is charged |
| Student pressed Stop | The call is drained and settled at its real cost if the provider reports it (`chat:531-540`). Otherwise uncertain |
| Out of allowance | Refused before the call. Nothing is charged |

### The limit across rounds

Before each paid call, `tool-budget.ts` adds up the ledger rows for this student, chat and reply ID. Each call counts at **the larger of its reserved and real cost**, so overruns count and nothing is handed back. A call still pending or uncertain counts at its reservation. This matches today's rule (`lib/orbit/admission.ts:68-79`). If the ledger can't be read, the call is refused.

**Tools are offered only if the final answer is sure to fit.** This is checked before round 1 and before every later round. The server adds up:

1. what the turn has already cost;
2. this call, at its real size;
3. any search it could ask for ($0.008);
4. a final answer on the chosen AI, at this call's real size **plus the most its tools can still return**. That is 10,000 tokens for the whole turn (`config/context.ts:7`), less any results already in this call. If search is the only tool, it is about 4,500 (`config/search.ts:8-9`).

If that is over $0.15, the server does these in order, until it fits:

1. Send fewer older messages. Tell the student and the AI.
2. Skip a summary that is due. Tell both that older messages were left out, so the AI doesn't claim to remember them.
3. Don't offer tools. The AI answers directly, and the student sees "There wasn't room to use tools on this question."

So no one pays for a first call whose answer can't finish. If even one answer doesn't fit, the question is refused before any charge. Search results must be sent once, not twice as today (`chat:312-317`, `chat:341`).

| AI | Biggest first request that can use other tools, without search | Biggest that can use search only |
|---|---|---|
| Grok 4.7 | 17,170 tokens | 18,180 tokens |
| Claude Sonnet 5.5, GPT-6.1 Sol | 7,170 tokens | 8,530 tokens |

With search offered alongside other tools, the sizes drop to 15,430 and 5,780 tokens.

Worst cases, with $0.15 to spend:

| Turn | Reservations | Total |
|---|---|---|
| AI-decided search, long chat (Grok, 16,000 in) | $0.0608 + $0.008 + $0.0712 (20,500 in) | $0.1400 |
| The same, with a summary due (Grok, cut to 14,000 in) | $0.019 + $0.0562 + $0.008 + $0.0666 (18,500 in) | $0.1498 |
| One tool round, long chat (Grok, 16,000 in) | $0.0608 + $0.0838 (26,000 in) | $0.1446 |
| Two tool rounds, short chat (Grok, 6,000 in) | $0.0378 + $0.0470 (10,000 in) + $0.0608 (16,000 in) | $0.1456 |
| AI-decided search (Claude, 8,500 in) | $0.0644 + $0.008 + $0.0774 (13,000 in) | $0.1498 |
| Scanned PDF, 8 pages and 12,000 tokens of text (Claude) | $0.1320 (32,000 in), no tools offered | $0.1320 |
| 30,000 tokens of files (Grok) | $0.0930, no tools offered | $0.0930 |

What this means:

- **Grok:** one tool round in most chats, long ones included. Two in a short chat, when the first request is under about 6,600 tokens.
- **Claude and GPT-6.1 Sol:** one tool round, only for a small request. Older messages are cut to make room.
- **Large files or scanned PDFs:** usually no tools. "Search the web" still works, because the search runs first and there is only one answer.

The 8-call limit (`config/orbit.ts:29`) also counts AI calls across all rounds. No limit is raised.

## 9. Doesn't fit today's limits

Each item needs Noah's answer on #146. **PR 10 waits for all four answers.** Until then we build the option that changes no limit.

### 1. Long folder and plugin jobs

- **Limit:** the four chats allow 12 tool rounds (`lib/folder/tools.ts:102`). Orbit's $0.15 (`config/orbit.ts:32`) allows 1, or 2 in a short chat, on Grok. Claude and GPT-6.1 Sol get 1 at most. A large file leaves no room for tools (section 8).
- **What students lose:** jobs such as "read every file in this folder and write a study guide" stop early, with a clear message.

| Option | Tool rounds | Most a question can cost |
|---|---|---|
| A. Count the larger of reserved and real cost (strict) | 1 or 2 in a short chat, 1 in a long chat | $0.15 |
| B. After each round, count its real cost instead of its reservation | 2 or 3 in a short chat, 1 in a long chat | $0.15 |
| C. Use Haiku for long jobs | 7, because of the 8-call limit | $0.15. Weaker answers, and no thinking level |
| D. Raise the $0.15 limit | As many as we choose | Higher |

**Recommendation: ship A, then approve B.** These are Grok's numbers. B keeps the same ceiling, and still checks that the final answer fits. It changes how the limit is counted, so it needs Noah's yes.

### 2. The largest file requests

- **Limit:** Claude and GPT-6.1 Sol can take 38,260 tokens under $0.15. The chats allow 48,000 (`config/context.ts:5`).
- **Why:** 8 scanned pages, 4 images, 12,000 tokens of text and 4,000 of chat add up to 38,400 tokens, or $0.1504.

| Option | Cost |
|---|---|
| A. Read fewer pages and say which were read | $0.15 at most |
| B. Raise the limit for these questions | Up to $0.178 at 48,000 tokens |

**Recommendation: A.** It affects only the largest requests.

### 3. YouTube videos

- **Limit:** only Google's AI can watch them. Our config says Gemini 3.6 Flash is failing on our Google key (`config/orbit.ts:45`). Long videos also pass 48,000 tokens and are refused (`chat:446-448`), as in the chats today.

| Option | Cost |
|---|---|
| A. Move it, with a clear message when Google is unavailable | Up to $0.0386 a question, or $0.0773 from January 1, 2027 |
| B. Fix the Google account before PR 8 | The same, and it should work |
| C. Drop YouTube from Orbit | None. Students lose a tool |

**Recommendation: A and B.** Noah has to check the Google account. We haven't tested it.

### 4. More than 3 files in a message, and very long messages

- **Limit:** chats take 10 files (`chat:58`) and 144,000 characters (`config/context.ts:6`). Orbit takes 3 files (`config/orbit.ts:15`) and 5,000 tokens of text, which is about 15,000 characters (`orbit:64`, `lib/chat/context.ts:9-11`). Its box still lets a student type 24,000 (`orbit-ui:330`), so PR 7 makes the box match.

| Option | Cost |
|---|---|
| A. Keep Orbit's limits. Students send files over several messages | No change |
| B. Allow 10 files and longer messages on tool turns only | Same $0.15 ceiling. More of each file is cut |

**Recommendation: A for now.** Choose B if Noah wants an exact match with the old chats. It changes a limit, so it isn't in this feature without a yes.

**Everything else fits, with answers capped at 4,000 tokens.** Search, ordinary images and documents, Python, short plugin and folder jobs, study modes, create image and voice all fit the limits in sections 6 and 8.

## 10. Privacy and safety

### Who sees what

| Path | Companies that get content |
|---|---|
| Plain question | Up to four AI companies, as today |
| Search | The AI that answers. Tavily gets only the search words |
| Images, PDFs, documents, folder files, Python results, connected apps | The one AI that answers. No planner |
| YouTube | Google |
| Add from apps | The picked file is uploaded and stored in Orbit like any attachment, until the student deletes it. Then the one AI that answers reads it |
| Wikipedia, arXiv, Semantic Scholar, Crossref | The AI that answers. The site gets the search words |
| Create image | OpenAI gets the prompt |
| Dictation | OpenAI gets the audio |
| Read aloud | ElevenLabs or OpenAI gets the text |
| Find older messages | OpenAI, only if the student turned memory on |
| Long-chat summary | The same company as the AI that answers |

**A later plain question is different.** It shares the text of earlier answers with every AI that answers it, and an earlier answer can describe a file or an email. So a chat with attached files, or with an earlier plugin or folder turn, stays on tool turns. If the first-choice AI becomes unavailable, the line below names the new one before the student sends.

### What students read

- **Always, by the message box:** "Orbit can make mistakes. Your message is shared with the AIs that answer it."
- **When a file, image, folder or app is added:** "One AI reads this: Grok (xAI)." The name is the AI the server will use.
- **Create image:** "Your description goes to OpenAI."
- **Voice:** "Your voice is sent to OpenAI to turn into text."

No tool in this plan sends a file, image or app content to more than one AI company in the same turn. Across a chat it can happen. For example, Grok reads a photo, and then a scanned PDF moves the chat to Claude. Then the line reads "More than one AI has read files in this chat: Grok (xAI), Claude (Anthropic)."

### Memory

Saved memories are used in plain questions in any chat (`orbit:134-135`), so they can reach all four AI companies.

- **Folder, plugin and app content:** once a chat has used a folder or a plugin, Orbit stops saving memories from it automatically. The student can still add one in Settings. The chat says "Orbit doesn't save memories from chats that use your folder or apps."
- **Uploaded files:** as today, Orbit may save a fact from them if memory is on. This includes files picked through Add from apps, because they become ordinary uploads. When memory is on and a file is added, the student sees "Orbit may remember facts from this file and use them in other chats."
- "Memory updated" shows what was saved, with Manage to remove it.

### Rules every tool PR keeps

- Provider keys stay on the server.
- App sign-ins stay in the student's browser, as today (`lib/plugins/connect.ts:2`). #153 (from #145) clears them on sign-out (`lib/browser-data.ts`).
- **Folder access belongs to one student.** Since #153 (merged), the saved folder, the helper link and "Don't ask for edits" are tied to the student by `lib/browser-data.ts`: `claimBrowserData(userId)` drops another student's (or untagged) data before anything reads it, and every Sign out button clears them. PR 8a reuses this: the Orbit screen reads the folder only after `claimBrowserData` (corrected December 21, 2026).
- Every chat, file and reply is checked against the signed-in student, with row-level security behind it. Another student's file, chat or tool round is refused.
- Web pages, files and app text are treated as data, never as instructions (`lib/plugins/catalog.ts:415`).
- App changes always need the student's yes (`ui:1010-1030`). Folder changes do too, unless the student chose "Don't ask for edits". Deletes always ask (`ui:1071-1074`).
- Student content, file names and tool results never go in logs.
- Made-up citations are removed (`lib/chat/material.ts:378`).

### What students see when something goes wrong

| Problem | Message |
|---|---|
| A tool failed | "That tool didn't work. Orbit answered without it." If it couldn't answer: "Orbit couldn't finish. Try again." |
| Took too long | "This took too long and stopped. Try again." |
| Not set up | "This tool isn't available yet." |
| App signed out | "Sign in to [app] again to use it." |
| Signed out of Orbit | "Please sign in again." The typed message is kept |
| Out of allowance | "You've used your AI allowance for now." with a link to Usage |

A failed turn always ends the loading state, and is never saved as complete.

## 11. Tests for each tool

All tests use fake AI replies. "Allowance" means the server refuses before any provider call. For free tools, that is the answer call.

| Tool | File | Success | Failure | Allowance |
|---|---|---|---|---|
| Engine move, early reply ID, retry | `app/api/chat/route.test.ts` | Existing tests pass unchanged after the move. Then every paid call carries the reply ID | A refused turn leaves no empty reply | Retry refused, old reply kept |
| Older messages cut, summary skipped (PR 6) | `lib/orbit/tool-budget.test.ts` (new), `app/api/orbit/tools-route.test.ts` (new) | The student sees a notice in each case, and the AI is told older messages are missing | Still no room: tools withheld, with a notice | Answer refused |
| $0.15 limit and answer cap | `lib/orbit/tool-budget.test.ts` (new), `app/api/orbit/tools-route.test.ts` (new) | Engine gets 4,000, or 1,200 for voice. Round 1 counts search, summary, lookup and answer. Rounds add up. Overruns and pending calls count | Ninth call refused. Ledger can't be read: refused. Large first request (Claude at 16,000, Grok at 30,000): no tools offered, and the answer finishes. Cut-off answer shows as incomplete | Over $0.15 refused |
| Rounds and browser loop | `lib/chat/tool-loop.test.ts` (new), `app/api/orbit/tools-route.test.ts` (new) | A search the AI asked for goes back and finishes. Continue starts a new turn | Refused: a replayed round, a finished or stopped reply, calls the AI never asked for. One deadline covers slow search, summary and answer, and the cost is still settled | Second round refused |
| The free rule and AI choice, YouTube included | `lib/orbit/tool-route.test.ts` (new), `app/api/orbit/tools-route.test.ts` (new) | Search, Python and plugins offered when they match. Each tool gets the right AI, adaptive on and off. Mixed turns follow the order. YouTube goes to Gemini only | Plain question stays plain. Switched-off plugin not offered. AI unavailable: refused, no other AI called | Answer refused |
| Search, sources, `[W#]`, Related | `app/api/orbit/tools-route.test.ts` (new) | Sources saved and cited | Tavily fails: answer says so. Resend doesn't buy again | Search refused |
| Images, scans, documents, `[S#]`, Add from apps | `app/api/orbit/tools-route.test.ts` (new) | One AI gets the file, with citations. Works with no text | Unreadable file. Another student's file | Answer refused |
| Course-only | `app/api/orbit/tools-route.test.ts` (new) | Uses course text only | No matching text: says so | Answer refused |
| Python | `lib/code/runner.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Result reaches the answer | Timeout. Wrong round refused | Second round refused |
| Plugins, built-in and own skills | `lib/plugins/plugins.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Read, a confirmed write, an own skill followed | App signed out. Write declined | Answer refused |
| Folder | `lib/folder/browser-fs.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Read, and an approved change | Permission lost. Change declined. Second student on the same browser gets no folder, helper link or setting | Answer refused |
| Study modes, quiz | `app/api/orbit/tools-route.test.ts` (new) | Mode kept in the chat | Bad quiz reply handled | Answer refused |
| Older messages, "Memory updated" | `lib/chat/retrieval.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Found when memory is on. Saved memory is shown | Memory off: no call. Nothing saved from a chat that used a folder or plugin | Search skipped, answer refused |
| Retry, edit, continue | `app/api/orbit/tools-route.test.ts` (new) | Replaces the right reply | Old reply can't be continued | Answer refused, old reply kept |
| Import, rename, move, export | `app/api/import/route.test.ts`, `app/api/conversations/[id]/route.test.ts`, `lib/export/export.test.ts` | Works on an Orbit chat | Another student's chat refused | Still works, no AI call |
| Create image | `app/api/images/route.test.ts` | Saved in an Orbit chat | Provider error: no image row | Refused |
| Dictation | `app/api/transcribe/route.test.ts` | Text returned | Too long, or provider error | Refused |
| Read aloud | `app/api/speak/route.test.ts` | Audio returned | Provider error | Refused |
| Voice conversation | `lib/voice/voice.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Short answer, with search if turned on | Microphone blocked | Answer refused |
| Removal switch | `app/api/chat/route.test.ts`, `app/api/images/route.test.ts` | Off: refused. On: works | Old chats still open | Not applicable |

**Screen checks in PRs 6–10.** For every new control and state above:

- phone at 375×812 and desktop at 1280×800, with no sideways scrolling;
- works by keyboard alone, with focus visible and returned when a menu or dialog closes;
- every button has a spoken label, and status changes are announced;
- signed out, network lost, Stop pressed, and tab closed partway through a tool.

## 12. Pull requests

All of PRs 6–10 are risky: **human review required**, plus the second-model review that `docs/DECISIONS.md:79-83` asks for.

| PR | What it does | Waits for | Migration |
|---|---|---|---|
| 6 | The three commits in section 3. Then AI choice, the free rule for search, $0.15 check, search, sources, `[W#]`, Related, low-allowance warning | PRs 1 and 3 | **No.** Columns exist for sources and Orbit details. Rounds are counted from the ledger |
| 7 | Images, paste and drag, files without text, scanned PDFs, full documents, `[S#]`, course-only | PR 6. The `[S#]` change waits for #143 | **No.** Sources are saved as in the chats today |
| 8 | Python, plugin and folder steps in the loop, and their part of the free rule. folder access tied to the student, the memory rule, skills, Plugins page inside Orbit, apps, YouTube, study modes, and the remaining gaps | PR 6, and #145's plugin fix | **No.** Import uses the existing `orbit_mode` column |
| 9 | Create image, dictation, voice conversation | PR 6 | **No.** Images already save as a message |
| 10 | Remove the four AIs, with one switch | PRs 6–9, answers to section 9, and Noah's checks | **No.** The switch is a server setting |

PR 8 is large. If it gets too big to review well, the feature session should ask Noah about splitting it into tools, then chat controls.

**Where Orbit's saved data goes.** The existing message columns hold web results, tool logs and Orbit details (`supabase/migrations`, files 0004, 0007 and 0014). Tool turns save a small new version of Orbit details naming the AI, the tools, and any calls it is waiting for. Older screens ignore versions they don't know (`lib/orbit/details.ts:10-20`).

### Shared with other features

| Feature | Files | Rule |
|---|---|---|
| #143 quality | `lib/orbit/direct-context.ts` | Don't edit it until #143's change merges. Then add `[S#]` on top |
| #145 audit | `ui`, `orbit-ui`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, `lib/folder/browser-fs.ts`, `lib/folder/helper-client.ts`, file and course screens | PR 8 uses the same sign-out clean-up for folders. #145's audit report (its PR 1) and its plugin privacy fix (#153, `lib/browser-data.ts`) have both merged (corrected December 21, 2026) |
| PRs 2–4 of this feature | `orbit-ui`, `menu` | Tools go into PR 3's Tools button. Don't build a second menu |

### The removal switch (PR 10)

One server setting in `config/orbit.ts`, proposed as `SINGLE_AI_CHATS_ENABLED`.

- **Off:** the AI switcher and all AI pickers are hidden (including `components/assignment-workspace.tsx:130`, `components/course-quiz.tsx:121` and `components/import-history.tsx:85-89`). `/api/chat`, `/api/images` and import refuse new separate-AI messages. The Plugins page must already open inside Orbit.
- **Still works when off:** opening, searching, exporting, renaming, archiving and deleting old chats.
- **On:** everything comes back as it was. Hidden code isn't deleted until Noah confirms the result in production.

**As built (December 22, 2026).** Two differences from the text above, each to keep a rule above true. The quiz route and a model change (`PATCH /api/conversations/[id]` with `modelId`) are refused too, because both start or change a separate-AI chat. And the four chats stay available when `ORBIT_MODE_ENABLED` is off, so a misconfigured deploy never leaves students with no AI. Old single-AI chats are read-only rather than continued in Orbit, because continuing would copy their history into Orbit, which the issue puts out of scope. See `docs/ORBIT_MODE.md` (December 22, 2026).

**The tools keep working in the four chats until PR 10.**

### Rollback for PRs 6–9

Revert the PR. No data needs undoing. Old Orbit screens ignore the new saved details. Reverting PR 6 also moves the engine back, so revert later tool PRs first.

## 13. Noah's production checklist

Agents will have tested these with fake replies only. These checks use **real allowance**: roughly $1 to $2 in total, going by section 7. Use made-up content. Check usage before and after.

| Do this in Orbit | What should happen | After PR |
|---|---|---|
| Ask "What's new with Western's library hours this week?" | An answer with web sources and numbered chips. Tap a Related question: it gets an answer | 6 |
| Press Stop partway through an answer | It stops and isn't marked complete | 6 |
| Choose Search the web, then keep asking in one long chat | It searches first each time, and still follows the chat | 6 |
| Paste a screenshot of a graph, and send it with no text. Then drag in a file | Orbit describes the graph, and names the one AI that read it. The file attaches | 7 |
| Attach a scanned PDF and ask about page 2 | A correct answer citing the page | 7 |
| Attach a text PDF, then ask a second question about it | Both answers cite the file | 7 |
| In a course, ask about a saved course file | An answer with `[S#]` sources | 7 |
| Turn on Only my course material, then ask something unrelated | It says your material doesn't cover it | 7 |
| Attach a CSV and ask for a chart. Then run the code again | Python runs and a chart appears, both times | 8 |
| Ask Wikipedia, arXiv, Semantic Scholar and Crossref for one thing each | Each gives a result | 8 |
| Connect GitHub, Google Drive, OneDrive, Notion and Zotero, one at a time | Each can read one item | 8 |
| Ask Gmail and Outlook to write an email to yourself | It shows the email and waits for your yes | 8 |
| Ask Google Calendar and Outlook Calendar to add an event, then Drive and OneDrive to create a file | Each asks first, then does it | 8 |
| Type @ and pick a plugin. Ask "What's due this week?" with a calendar on. Use Add from apps | Each is used in the answer | 8 |
| Turn on each of the six skills, then write one skill and upload one | The answer follows each skill | 8 |
| Connect a folder. Ask for a summary, then a new file | It reads, then asks before writing | 8 |
| Add a short YouTube video and ask about it | An answer, or a clear message that Google is unavailable | 8 |
| Try Explain, Quiz me and Hints only. Then a course quiz | Each follows its mode. The quiz shows progress, and Practise what I missed works | 8 |
| Turn memory on and say "Remember that I prefer short answers". In a long chat, ask about something from near the start | "Memory updated" shows. It finds the old message if `SMART_MEMORY_ENABLED` is on, or uses the summary | 8 |
| Retry, regenerate, edit and continue an answer | Each works, and old text isn't lost | 8 |
| Rename, move, search, export, save to course, archive, delete. Import one chat | Each works on an Orbit chat | 8 |
| Ask for a calculator widget. Copy an answer. Send feedback | Each works | 8 |
| Connect a folder and choose Don't ask for edits. Sign out, then sign in as a second test student | No plugins, folder, folder setting or chats carry over | 8 |
| Create an image | An image appears, and stays after a reload | 9 |
| Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud | Each works | 9 |

## 14. Decisions for Noah

Item 5 is needed before PR 6 is approved. Items 1 to 4 are needed before PR 10.

1. **Long jobs.** Can Orbit count each finished tool round at its real cost instead of its reserved cost? The $0.15 ceiling stays. In a short chat, a question gets 2 or 3 tool rounds instead of 1 or 2. Long chats stay at 1. Recommended: yes.
2. **Largest files.** When a file request is too big for $0.15, can Orbit read fewer pages and say which it read? Recommended: yes.
3. **YouTube.** Will you check the Google account before PR 8? If not, YouTube moves over but may only show a "can't watch videos right now" message. Recommended: check it.
4. **Files per message.** Can Orbit stay at 3 files and about 15,000 characters a message, instead of 10 files and 144,000? Recommended: yes, for now.
5. **When tools start by themselves.** Can one free rule decide when to offer search, Python and switched-on plugins, instead of offering them on almost every question as today? It keeps plain questions cheap but will miss some. Students can still use the Tools button or @mention. Recommended: yes.

Two smaller losses to know about: answers are capped at 4,000 tokens instead of 8,000, and only OpenAI makes images.

Not checked yet: real answer quality with tools, real costs, whether Google's AI works.
