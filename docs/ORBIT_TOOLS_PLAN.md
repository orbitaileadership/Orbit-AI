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
| Wolfram (added) | `lib/plugins/catalog.ts:306` | Paid call (`lib/plugins/public.ts:129`) |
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
| Risk to the four live chats | A large move, but the code stays the same. The chat route's own tests guard it | None |
| Risk to plain Orbit answers | Low: that path isn't touched | High: every stage changes |
| Turns that span requests | Already work (`chat:150-161`) | Don't exist. Admission lives in one process for one request (`lib/orbit/admission.ts:18`) |
| Removing the four AIs | A switch on `/api/chat`. The engine stays for Orbit | Two tool systems to maintain until the old one is deleted |

**Recommendation: A.** B would rebuild working code inside a path that refuses non-text content on purpose.

Each move must be its own commit, with no behaviour change, so the second reviewer can check it alone.

### Module boundaries

| Module | What it does | PR |
|---|---|---|
| `lib/chat/turn.ts` (new) | `runChatTurn({ user, supabase, request, input, policy })`. The body of `chat` after sign-in and request checks, moved as it is | 6 |
| `app/api/chat/route.ts` | Keeps sign-in, request checks, and the rule that a chat uses its own AI (`chat:71-72`, `chat:102`) | 6 |
| `app/api/orbit/route.ts` | Plain turns unchanged. Sends tool turns to `runChatTurn` with an Orbit policy | 6 |
| `lib/orbit/tool-route.ts` (new) | One pure function: does this message need a tool, and which AI answers it | 6, then one case per PR |
| `lib/orbit/tool-budget.ts` (new) | Adds up this turn's cost so far, from the ledger | 6 |
| `config/orbit.ts` | The order of AIs for each kind of tool, using IDs already there | 6 |
| `lib/chat/tool-loop.ts` (new, moved from `ui:860-1094`) | The browser side: send a turn back with tool results. Both screens use it | 6 moves the loop and the search step (`ui:975-980`). 8 adds the Python, plugin and folder steps |

The **policy** is the only new idea in the engine. It holds the chosen AI, the thinking level, the 4,000-token answer cap, the $0.15 check, and how to save the Orbit reply. The four chats pass a policy that changes nothing.

No new dependency is needed.

## 4. How a tool turn works

1. The server checks sign-in, access and ownership, as today.
2. `tool-route.ts` decides: plain turn or tool turn. This is a free rule, not an AI call.
3. For a tool turn, it picks the first available AI that can read the content.
4. It takes the student's turn lease, then checks the $0.15 limit.
5. `runChatTurn` reserves the cost, calls the AI, and settles the cost.
6. If the AI asks for a tool, the browser sends the turn back with the result. Steps 4–5 repeat. For search, the browser only passes the request on, and our server runs it.
7. The answer is saved with its sources, activity and the AI that wrote it.

**Adaptive on or off makes no difference.** The choice in step 2 happens before the adaptive check and before voting's "all four AIs must be available" check (`orbit:67-77`). So tools work with `ORBIT_ADAPTIVE_ENABLED` on or off.

### Which AI answers

| Tool turn | AI, in order | Why |
|---|---|---|
| Search, images, text documents, Python, plugins, folders, study modes | Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol | Lowest priced of the three. All support thinking levels (`config/thinking.ts:8`) |
| Scanned PDF pages | Claude Sonnet 5.5, then GPT-6.1 Sol | Grok can't read PDFs (`config/models.ts:331`) |
| YouTube | Gemini 3.6 Flash only | Only Google's AI can watch the video (`lib/providers/google.ts:30-32`) |
| Voice conversation | Claude Haiku 5.5, then GPT-6 Luna | Quick, short answers. The four chats use the student's chosen AI here |

- "Available" means we have a key and the provider isn't paused. It is checked before the call.
- If none is available, the student sees "That tool isn't available right now." Nothing is charged. For YouTube: "Orbit can't watch YouTube videos right now. You can paste the transcript instead."
- If the chosen AI fails after the call starts, the turn fails. We don't try another AI.
- A student's thinking level is always honoured. Voice has no thinking level. It also can't let the AI pick tools, as today, but "Search the web" still works in it (`chat:252`). Its screen says "Voice gives short, quick answers. Turn on Search the web if you need recent facts."
- Gemini 3.6 Flash is cheaper, but the config says it has been failing on our Google key since December 13 (`config/orbit.ts:45`). That is why it isn't first.
- **Answers are capped at 4,000 tokens**, Orbit's existing limit (`config/orbit.ts:12`). The Orbit policy must pass it, because the engine uses 8,000 today (`chat:458`). So answers can be shorter than in the old chats, and hidden thinking uses the same 4,000. An answer that is cut off shows as incomplete, with Continue.

### When a turn takes several requests

Python, folders and most plugins run in the student's browser. A search the AI asks for also goes through the browser. So one turn can take several requests.

| Question | Answer |
|---|---|
| How is the turn identified? | By the reply ID. The engine must create it **before the first paid call**. Today it comes later (`chat:477-488`) |
| What carries the ID? | Every reservation, as `parentRequestId` (`lib/billing/budget.ts:19`): search, summary, older-message lookup, answer and Wolfram. None of these sends it today, so PR 6 adds it. Wolfram follows in PR 8 |
| Turn lease | Each round takes the lease and gives it back. It isn't held while the student decides whether to approve something |
| Calls and cost | Read from the ledger each round, never from the browser. All rounds share one $0.15 and one 8-call limit |
| Time limit | 240 seconds for each server request (`config/orbit.ts:32`). Waiting for the student doesn't count |
| Saved reply | Saved as "partial" after each round, with its activity log (`chat:574`) |
| Tab closed | The reply stays "partial" and shows "This answer didn't finish." It never shows as complete |
| Whose result is it? | The chat must belong to the student, and the reply must be the newest one and from the same AI (`chat:150-161`). **New check:** the browser must send exactly one more round than we have saved, or it is refused |
| Can the browser fake a result? | Only for its own student's answer. Results are treated as data. Web results never come from the browser (`chat:312-318`) |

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
| Wolfram | Our server | As above, plus the reply ID on its ledger row | Same as other plugins |
| Folder | Student's browser | Shared tool loop, `orbit-ui` | Chosen. On while the folder chip shows. "Don't ask for edits" moves too, and deletes still always ask |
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
| Wolfram | As a plugin, plus the price in `WOLFRAM_REQUEST_USD_MICROS` | $0.0469 + that price | 4.4× or more |
| YouTube, longest allowed | Gemini 3.6 Flash 48,000/700 | $0.0386 | 3.6× |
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
| Wolfram | `wolfram` | Yes, from PR 8. The browser sends the reply ID, and our server checks it belongs to the student |
| Create image | `image` | No. $0.04 flat, the allowance, and 12 requests a minute (`app/api/images/route.ts:68`) |
| Dictation | `transcription` | No. 5 minutes at most (`config/voice.ts:9`), the allowance, and 12 a minute (`app/api/transcribe/route.ts:22`) |
| Read aloud | `speech` | No. 600 characters a request (`config/voice.ts:20`) and the allowance |

**Retries.** Each ledger request ID is unique, so the same call can't be reserved twice. A search reuses one ID per question (`chat:278-279`), so a resend can't buy it again. A student's "Try again" is a new turn with new IDs.

| What happened | What is recorded |
|---|---|
| Finished | Real cost. The rest of the reservation is returned to the allowance |
| Provider refused before starting (401, 403, 404, 429) | Released, no charge (`lib/billing/outcome.ts:3-6`) |
| Timed out, cut off, or we can't tell | "Uncertain": the full reservation is charged |
| Student pressed Stop | The call is drained and settled at its real cost if the provider reports it (`chat:531-540`). Otherwise uncertain |
| Out of allowance | Refused before the call. Nothing is charged |

### The limit across rounds

Before each paid call, `tool-budget.ts` adds up every ledger row with this reply ID. Each call counts at **the larger of its reserved and real cost**, so overruns count and nothing is handed back. A call still pending or uncertain counts at its reservation. This matches today's rule (`lib/orbit/admission.ts:68-79`). Then:

- If there is room for this call **and** a final answer ($0.0424 on Grok), the AI gets its tools.
- If there is room only for a final answer, the tools are taken away. The AI answers with what it has, and the student sees "Orbit reached this question's limit, so it answered with what it had."
- If there is no room even for that, the reply ends as incomplete.

Worst case, with $0.15 to spend:

| Turn | Reservations | Total |
|---|---|---|
| Search, AI decides (Grok) | $0.0424 + $0.008 + $0.0608 (16,000 in) | $0.1112 |
| The same in a long chat (Grok) | $0.0608 + $0.008 + $0.0608, plus $0.019 if it needs a summary | $0.1296 to $0.1486 |
| Two tool rounds, short chat (Grok) | $0.0424 + $0.0424 + up to $0.0652 (17,900 in) | $0.1500 |
| One tool round, long chat (Grok) | $0.0608 + up to $0.0892 | $0.1500 |
| Scanned PDF, 8 pages and 12,000 tokens of text (Sonnet) | $0.1320 (32,000 in) | $0.1320 |

So Grok gets **two tool rounds in a short chat and one in a long chat**. Offering a tool raises the engine's input target to 16,000 tokens (`chat:373-374`), and older messages fill it. Two such calls plus a final answer would need $0.1640. Long tool results have the same effect. A long-chat summary reserves up to about $0.019 more on Grok. Claude and GPT-6.1 Sol get one tool round at most.

The 8-call limit (`config/orbit.ts:29`) also counts AI calls across all rounds. No limit is raised.

## 9. Doesn't fit today's limits

Each item needs Noah's answer on #146. **PR 10 waits for all four answers.** Until then we build the option that changes no limit.

### 1. Long folder and plugin jobs

- **Limit:** the four chats allow 12 tool rounds (`lib/folder/tools.ts:102`). Orbit's $0.15 (`config/orbit.ts:32`) allows 2 on Grok in a short chat and 1 in a long chat.
- **What students lose:** jobs such as "read every file in this folder and write a study guide" stop early, with a clear message.

| Option | Tool rounds | Most a question can cost |
|---|---|---|
| A. Count the larger of reserved and real cost (strict) | 2 in a short chat, 1 in a long chat | $0.15 |
| B. After each round, count its real cost instead of its reservation | 3 or 4 in a short chat, 2 in a long chat | $0.15 |
| C. Use Haiku for long jobs | 7, because of the 8-call limit | $0.15. Weaker answers, and no thinking level |
| D. Raise the $0.15 limit | As many as we choose | Higher |

**Recommendation: ship A, then approve B.** B keeps the same real ceiling. It changes how the limit is counted, so it needs Noah's yes.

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
| A. Move it, with a clear message when Google is unavailable | Up to $0.0386 a question |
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
| Wolfram | The AI that answers. Wolfram gets the maths question |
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

No tool in this plan sends a file, image or app content to more than one AI company in the same turn. Across a chat it can happen, for example a scanned PDF (Claude) and then a search (Grok). Then the line reads "More than one AI has read files in this chat: Claude (Anthropic), Grok (xAI)."

### Rules every tool PR keeps

- Provider keys stay on the server.
- App sign-ins stay in the student's browser, as today (`lib/plugins/connect.ts:2`). #145 plans to clear them on sign-out.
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
| Engine move | `app/api/chat/route.test.ts` | Existing tests pass unchanged | Same | Same |
| $0.15 limit and answer cap | `lib/orbit/tool-budget.test.ts` (new), `app/api/orbit/tools-route.test.ts` (new) | Engine gets 4,000, or 1,200 for voice. Round 1 counts search, summary, lookup and answer. Rounds add up. Overruns and pending calls count | Ninth call refused. Long chat gets one tool round. Cut-off answer shows as incomplete | Over $0.15 refused |
| Browser loop | `lib/chat/tool-loop.test.ts` (new) | A search the AI asked for goes back and finishes | Connection lost: reply stays partial | Second round refused |
| The free rule and AI choice, YouTube included | `lib/orbit/tool-route.test.ts` (new), `app/api/orbit/tools-route.test.ts` (new) | Search, Python and plugins offered when they match. Each tool gets the right AI, adaptive on and off. YouTube goes to Gemini only | Plain question stays plain. Switched-off plugin not offered. AI unavailable: refused, no other AI called | Answer refused |
| Search, sources, `[W#]`, Related | `app/api/orbit/tools-route.test.ts` (new) | Sources saved and cited | Tavily fails: answer says so. Resend doesn't buy again | Search refused |
| Images, scans, documents, `[S#]`, Add from apps | `app/api/orbit/tools-route.test.ts` (new) | One AI gets the file, with citations. Works with no text | Unreadable file. Another student's file | Answer refused |
| Course-only | `app/api/orbit/tools-route.test.ts` (new) | Uses course text only | No matching text: says so | Answer refused |
| Python | `lib/code/runner.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Result reaches the answer | Timeout. Wrong round refused | Second round refused |
| Plugins, built-in and own skills | `lib/plugins/plugins.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Read, a confirmed write, an own skill followed | App signed out. Write declined | Answer refused |
| Wolfram | `lib/plugins/public.test.ts` | Cost counts in the turn | Uncertain result is charged | Wolfram refused |
| Folder | `lib/folder/browser-fs.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Read, and an approved change | Permission lost. Change declined | Answer refused |
| Study modes, quiz | `app/api/orbit/tools-route.test.ts` (new) | Mode kept in the chat | Bad quiz reply handled | Answer refused |
| Older messages, "Memory updated" | `lib/chat/retrieval.test.ts`, `app/api/orbit/tools-route.test.ts` (new) | Found when memory is on. Saved memory is shown | Memory off: no call | Search skipped, answer refused |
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
| 6 | Commit 1: move the engine. Commit 2: move the browser loop with its search step. Then AI choice, the free rule for search, $0.15 check, search, sources, `[W#]`, Related, low-allowance warning | PRs 1 and 3 | **No.** `web_results` and `tool_log` columns exist |
| 7 | Images, paste and drag, files without text, scanned PDFs, full documents, `[S#]`, course-only | PR 6. The `[S#]` change waits for #143 | **No.** Sources are saved as in the chats today |
| 8 | Python, plugin and folder steps in the loop, and their part of the free rule. Skills, Plugins page inside Orbit, apps, YouTube, study modes, and the remaining gaps | PR 6, and #145's plugin fix | **No.** Import uses the existing `orbit_mode` column |
| 9 | Create image, dictation, voice conversation | PR 6 | **No.** Images already save as a message |
| 10 | Remove the four AIs, with one switch | PRs 6–9, answers to section 9, and Noah's checks | **No.** The switch is a server setting |

PR 8 is large. If it gets too big to review well, the feature session should ask Noah about splitting it into tools, then chat controls.

**Where Orbit's saved data goes.** The existing message columns hold web results, tool logs and Orbit details (`supabase/migrations`, files 0004, 0007 and 0014). Tool turns save a small new version of Orbit details naming the AI and the tools. Older screens ignore versions they don't know (`lib/orbit/details.ts:10-20`).

### Shared with other features

| Feature | Files | Rule |
|---|---|---|
| #143 quality | `lib/orbit/direct-context.ts` | Don't edit it until #143's change merges. Then add `[S#]` on top |
| #145 audit | `ui`, `orbit-ui`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, file and course screens | PR 8 starts after its plugin privacy fix merges. Today plugin choices can carry over between students on a shared computer (`lib/plugins/state.ts:71-77`) |
| PRs 2–4 of this feature | `orbit-ui`, `menu` | Tools go into PR 3's Tools button. Don't build a second menu |

### The removal switch (PR 10)

One server setting in `config/orbit.ts`, proposed as `SINGLE_AI_CHATS_ENABLED`.

- **Off:** the AI switcher and all AI pickers are hidden (including `components/assignment-workspace.tsx:130`, `components/course-quiz.tsx:121` and `components/import-history.tsx:85-89`). `/api/chat`, `/api/images` and import refuse new separate-AI messages. The Plugins page must already open inside Orbit.
- **Still works when off:** opening, searching, exporting, renaming, archiving and deleting old chats.
- **On:** everything comes back as it was. Hidden code isn't deleted until Noah confirms the result in production.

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
| Ask Wolfram to solve an integral | A result, and the cost shows in usage | 8 |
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
| Sign out, then sign in as a second test student | No plugins, folders or chats carry over | 8 |
| Create an image | An image appears, and stays after a reload | 9 |
| Dictate a message. Have one voice conversation, then one with search on. Read an answer aloud | Each works | 9 |

## 14. Decisions for Noah

Item 5 is needed before PR 6 is approved. Items 1 to 4 are needed before PR 10.

1. **Long jobs.** Can Orbit count each tool round at its real cost instead of its reserved cost? The $0.15 ceiling stays. A question gets 3 or 4 tool rounds instead of 2, or 2 instead of 1 in a long chat. Recommended: yes.
2. **Largest files.** When a file request is too big for $0.15, can Orbit read fewer pages and say which it read? Recommended: yes.
3. **YouTube.** Will you check the Google account before PR 8? If not, YouTube moves over but may only show a "can't watch videos right now" message. Recommended: check it.
4. **Files per message.** Can Orbit stay at 3 files and about 15,000 characters a message, instead of 10 files and 144,000? Recommended: yes, for now.
5. **When tools start by themselves.** Can one free rule decide when to offer search, Python and switched-on plugins, instead of offering them on almost every question as today? It keeps plain questions cheap but will miss some. Students can still use the Tools button or @mention. Recommended: yes.

Two smaller losses to know about: answers are capped at 4,000 tokens instead of 8,000, and only OpenAI makes images.

Not checked yet: real answer quality with tools, real costs, whether Google's AI works, and the Wolfram price in production.
