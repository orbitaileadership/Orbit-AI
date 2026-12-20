# Tester report: feature/146-orbit-only-1

**15 problems found** in `docs/ORBIT_TOOLS_PLAN.md`: 8 major, 7 minor. The PR is documentation only, so this round is a fact check against the code at commit `409eb96`. No app was run, no screen was opened and no live model was called. "Plan N" means line N of the plan. `chat`, `orbit`, `ui`, `orbit-ui` and `menu` are the plan's own short names.

## Wrong or misleading claims

### Major

| # | Claim in the plan | What the code shows |
|---|---|---|
| 1 | "Add from apps": text is "read once, not stored", through `app/api/plugins/read/route.ts` (plan 75) | Wrong. Every picker in that menu calls `attachFiles` (`ui:681-702`, `ui:1843-1852`), which calls `uploadFile` (`ui:674`). The file is saved like any upload. `plugins/read` belongs to a different feature: the plugin tool that reads OneDrive files (`lib/plugins/run.ts:252`). This is a privacy claim. YouTube in that menu only adds a link |
| 2 | Automatic web search ships in PR 6. The shared browser loop comes in PR 8 (plan 133, 185, 455) | When the AI decides to search, the engine sends `tool_calls` to the browser, which must send the turn back (`ui:975-980`, `ui:919-930`, `chat:249`, `chat:587`). The Orbit screen has no such loop (`orbit-ui:285-295`). PR 6 can only do forced search unless it also brings the loop. Section 4 (plan 168) also leaves search out of its list of multi-request tools |
| 3 | The only change from today is that a rule decides when to offer search (plan 205) | Two more. **Python:** today it is offered on every non-quiz question if the browser supports it (`ui:844`, `ui:851`, `chat:350`); the plan makes it "automatic for data files, otherwise chosen" (plan 190). **Plugins:** today switched-on plugins are offered on every question and "the AI uses switched-on plugins when they help" (`menu:107`, `ui:847`); the plan requires naming or @mentioning them (plan 191). "What's due this week?" would stop checking the calendar. Decision 3 (plan 526) asks Noah only about search |
| 4 | Everything else fits (plan 361). A reservation is "plus 4,000 output tokens" (plan 229) | The cited function takes any output size (`lib/chat/context.ts:60-62`). The chat engine passes 8,000 (`chat:458`, `maxOutputTokens` in `config/models.ts`). At 8,000, one 8,000-token call reserves $0.0664 on Grok and $0.1030 on Sonnet, so the tables in sections 6 and 8 fail. The plan never says the Orbit policy must lower the engine to 4,000, or that answers can be half as long as in the four chats. Thinking uses the same 4,000: #143's tester recorded a Grok answer of 4,166 output tokens, 3,443 of them thinking |
| 5 | "The server creates the reply ID in round 1. Every ledger row stores it" (plan 172). Only Wolfram still needs the ID added (plan 272) | The engine creates the reply row at `chat:477-488`, **after** it has reserved the search (`chat:281`), summary (`chat:390`), embedding (`chat:399`) and first answer (`chat:460`). None of them passes `parentRequestId` (`chat:281`, `chat:449`, `lib/chat/summary.ts:126`, `lib/chat/retrieval.ts:33`). Today only adaptive Orbit and evaluations set it (`lib/orbit/call.ts:116`). As written, round 1 would be missing from the $0.15 total. The ID must exist before the first reservation and reach all four calls |
| 6 | Summing first-reserved amounts "matches today's rule" (plan 289) | Half right. Today's rule never refunds, but it also adds any cost **above** the reservation (`lib/orbit/admission.ts:68`, `:74-79`). Real overruns happen: #143 measured 27,608 against 27,469 reserved. The new check should count the larger of reserved and actual |
| 7 | Skills are six built-in ones (plan 76, 510) | Incomplete. Students can also write a skill or upload a `SKILL.md` (`components/plugins-page.tsx:124-128`, `lib/plugins/state.ts:68`), up to 12 (`lib/plugins/skills.ts:7`). It is missing from the table, tests and Noah's checklist, so it could be lost silently |
| 8 | "Grok gets two tool rounds when each request stays near 8,000 tokens. If the results are long, it gets one" (plan 304) | Long **chats** have the same effect, and aren't mentioned. Offering any tool raises the engine's target to 16,000 tokens (`chat:373-374`), which older messages then fill. One such Grok call reserves $0.0608, so two plus the $0.0424 kept for the answer is $0.1640. A long chat gets one tool round. Section 9 item 1 tells Noah "about 2" |

### Minor

| # | Claim in the plan | What the code shows |
|---|---|---|
| 9 | A summary "reserves up to $0.018 more on Grok" (plan 304) | Slightly low. A full 16,000-character batch plus the prompt is $0.0174 with no earlier summary, and about $0.019 with one (`lib/chat/summary.ts`, `config/context.ts:16`) |
| 10 | Creating a file "still needs the student's yes (`ui:1065-1086`)" (plan 398) | Not always today. "Don't ask for edits" skips the prompt for everything except deletes (`ui:1071-1074`). Say whether that setting moves or goes |
| 11 | Orbit takes "24,000 characters or 5,000 tokens" (plan 352) | Both checks exist, but tokens are characters ÷ 3 (`lib/chat/context.ts:9-11`), so the real limit is about 15,000 characters. The box still lets a student type 24,000 (`orbit-ui:330`) |
| 12 | Voice: "No tools in voice" (plan 158) | In the four chats, "Always search first" also works in voice: `web` is sent with voice (`ui:851`) and `chat:252` doesn't exclude it. That is lost and isn't disclosed. Voice also uses the student's chosen AI today, not a fixed small one |
| 13 | YouTube is "chosen, by adding a video" (plan 194). A message with a link triggers search (plan 185) | In Gemini today, any YouTube link typed or pasted in the question works (`chat:426`). In Orbit a pasted link would match the search rule. Say which rule wins |
| 14 | Create image: OpenAI (plan 199) | True as a design, but three image models exist today: OpenAI, Gemini and Grok (`config/models.ts:319-327`). Say that two are dropped |
| 15 | Find older messages (plan 96) | It also searches saved memories when there are more than 12 (`chat:399-402`). Add that to the row |

### Missing from the tool table

- **Create or upload your own skill** (problem 7).
- **The Plugins and Skills page itself.** It is drawn only inside the four-chat screen (`ui:1543-1557`), and Settings → Plugins leaves Orbit to open it (`ui:1422`). PR 10 hides that screen, so the page needs a new home. No PR names this.
- **Paste a screenshot, or drag files in** (`ui:1368-1371`). Orbit has only the attach button. Pasting is how most students will send an image.
- **Send a file with no text** (`chat:92`). Orbit refuses an empty message (`orbit:59`, `orbit-ui:270`).
- **"Memory updated" line with Manage** (`ui:1747-1752`). Orbit saves memories but doesn't tell the student (`orbit:301`, `orbit:307`). The plan marks memory as "Works".
- **Low-allowance warning before sending** (`ui:1196-1219`). Orbit has none.

## Claims checked

### Tool table

| # | Claim | Code | Result |
|---|---|---|---|
| 1 | Orbit accepts text, thinking level, chat, course and up to 3 files | `orbit:59-62` | Right. It also accepts `startQuiz` (`orbit:107`) |
| 2 | Orbit's prompt says no browsing or execution | `orbit:142`, `orbit:162` | Right |
| 3 | Orbit's model call refuses non-text | `lib/orbit/call.ts:106` | Right for adaptive. The voting call has no such check, but only ever sends text |
| 4 | Automatic search, "Always search first" | `chat:349-351`, `chat:252`, `menu:182`, `lib/search/tools.ts:4` | Right, missing in Orbit |
| 5 | Sources, `[W#]`, Related | `ui:1729`, `ui:1772`, `orbit:38`, `orbit-ui:444` | Right, missing in Orbit |
| 6 | Images and scanned PDFs refused on attach | `orbit-ui:265`, `lib/orbit/attachments.ts:17` | Right, on screen and server |
| 7 | Documents: 3 files, 2,000 tokens, current message only | `lib/orbit/attachments.ts:14-40`, `config/orbit.ts:15-16` | Right |
| 8 | `[S#]` citations | `lib/chat/material.ts:372` | Right, missing in Orbit |
| 9 | Course details plus up to 5 excerpts | `lib/courses/context.ts:46` | Right |
| 10 | Course-only isn't read by Orbit | `orbit:97`, `chat:132-136`, `menu:193` | Right |
| 11 | YouTube is Gemini only | `chat:426`, `lib/providers/google.ts:32` | Right. See problem 13 |
| 12 | Create image | `app/api/images/route.ts:71-99`, `ui:1150-1178` | Right, missing in Orbit |
| 13 | Python, and run again | `lib/code/tools.ts:4`, `ui:981-1005`, `ui:1098` | Right, missing in Orbit. See problem 3 |
| 14 | Folder read and write | `lib/folder/tools.ts:19-68`, `ui:828-837`, `ui:1065-1086` | Right, missing in Orbit. See problem 10 |
| 15 | All 15 plugins listed, with the right lines | `lib/plugins/catalog.ts:45-316` | Right. All 15 IDs are in the plan |
| 16 | GitHub and Notion are read only. Google and Microsoft apps can change things after confirmation | `lib/plugins/catalog.ts:74-234`, `ui:1010-1030` | Right |
| 17 | Wolfram is a paid call | `lib/plugins/public.ts:129` | Right |
| 18 | @mention | `ui:782`, `ui:1240-1250` | Right |
| 19 | "Add from apps" isn't stored | `ui:681-702` | **Wrong**, problem 1 |
| 20 | Six built-in skills | `lib/plugins/skills.ts:11-36` | Right, but own skills are missing. Problem 7 |
| 21 | Dictation and voice missing. Read aloud works | `ui:1343`, `ui:1360`, `orbit-ui:322-357`, `orbit-ui:444` | Right |
| 22 | Study modes missing. Course quizzes work | `orbit:59-62`, `orbit:107-128` | Right |
| 23 | Quiz progress missing on the Orbit screen | `ui:1221-1237` | Right. The server does save the score (`orbit:297-300`) |
| 24 | Widgets work in Orbit | `components/markdown.tsx:70`, `orbit-ui:442` | Right |
| 25 | Memory works | `orbit:134-135`, `orbit:301` | Right, except for the missing "Memory updated" line |
| 26 | Finding older messages is missing | `lib/chat/retrieval.ts:55-59`; not called in `orbit` | Right |
| 27 | Long-chat summary works | `orbit:244-250`, `lib/orbit/direct.ts:93` | Right |
| 28 | Export, rename, move, search chats and save to course are missing on screen | `ui:1582`, `ui:598`, `ui:606`, `ui:1841`, `ui:728`, `orbit-ui:407-444` | Right |
| 29 | Import refuses Orbit | `app/api/import/route.ts:16` | Right |
| 30 | Archive, delete, Stop and Copy work | `orbit-ui:240`, `orbit-ui:250`, `orbit-ui:302`, `orbit-ui:353`, `orbit-ui:444` | Right |
| 31 | Retry, regenerate, edit and continue are missing | `chat:162-171`, `ui:1740`, `ui:1760`, `ui:1781` | Right |

### What each AI can read

| # | Claim | Code | Result |
|---|---|---|---|
| 32 | Grok reads images | `lib/providers/xai.ts:16-20` | Right |
| 33 | Grok can't read PDFs. The other three can | `config/models.ts:331`, `lib/providers/anthropic.ts:33`, `openai.ts:15`, `google.ts:30` | Right |
| 34 | Only Google gets video | `lib/providers/google.ts:32`, the only adapter that sends `videos` | Right |
| 35 | Grok 4.7, Sonnet 5.5, GPT-6.1 Sol and Gemini 3.6 Flash support thinking levels | `config/thinking.ts:8` | Right |
| 36 | Haiku 5.5 has no thinking level | `config/thinking.ts:8` | Right |
| 37 | Gemini 3.6 Flash has been failing since December 13 | `config/orbit.ts:45` | Right |

### Limits and paid calls

| # | Claim | Code | Result |
|---|---|---|---|
| 38 | $0.15, 8 calls, 240 seconds | `config/orbit.ts:29`, `config/orbit.ts:32` | Right |
| 39 | 8,000 / 16,000 / 48,000 tokens, 10,000 for tool results, 2,000 / 12,000 for documents | `config/context.ts:3-13` | Right |
| 40 | 4 images at 1,600. 8 pages at 2,000 | `lib/chat/material.ts:27-31` | Right |
| 41 | 12 tool rounds in the chats | `lib/folder/tools.ts:102` | Right |
| 42 | Chats take 10 files and 144,000 characters | `chat:58`, `config/context.ts:6` | Right |
| 43 | One search per question, not bought again on a resend | `chat:278-282` | Right |
| 44 | 401, 403, 404 and 429 are released. Others are uncertain | `lib/billing/outcome.ts:3-6` | Right |
| 45 | Stop drains and settles at real cost | `chat:531-540`, `chat:576-580` | Right |
| 46 | 12 a minute for images and dictation. Speech: 600 characters | `app/api/images/route.ts:68`, `app/api/transcribe/route.ts:22`, `config/voice.ts:20` | Right |
| 47 | The first-reserved amount stays in the ledger | `reserved_micros` in `supabase/migrations/0001_core.sql:64` | Right |
| 48 | The voting path needs all four AIs, and the choice can come before it | `orbit:67-77` | Right |
| 49 | No migration needed for sources and tool logs | migrations 0004, 0007, 0014 | Right |
| 50 | Cited files exist | all paths in the plan | Right. The only 6 missing are marked "new" |

### Costs, recomputed

Prices from `config/models.ts`, `config/search.ts:7` and `config/voice.ts`. `config/economics.ts` holds no price per model, only the Wolfram setting. All prices match the plan.

| # | Figure | Recomputed | Result |
|---|---|---|---|
| 51 | Plain question $0.0107 | 450 + 10,200 = 10,650 micros | Right |
| 52 | Search, chosen $0.0272. AI decides $0.0346 | 27,200. 34,560 | Right |
| 53 | Image $0.0134. Document $0.0142. Large document $0.0342 | 13,400. 14,200. 34,200 | Right |
| 54 | Scanned PDF $0.0450. Python $0.0220 | 45,000. 22,000 | Right |
| 55 | Plugin or folder $0.0469. YouTube $0.0386 | 46,920. 38,625 | Right |
| 56 | Voice $0.0111 to $0.0261 | 11,125. 26,125 | Right |
| 57 | Reading 3,000 characters $0.06 or $0.15. Image $0.04. Dictation $0.003 a minute | Same | Right |
| 58 | All "against a plain question" ratios | 1.3 to 4.4 | Right |
| 59 | Reservations at 8,000 in: $0.0424, $0.0630, $0.0219, $0.0032 | 42,400. 63,000. 21,900. 3,150 | Right **only** at 4,000 output. Problem 4 |
| 60 | Largest Sonnet or Sol request: 38,260 tokens | 110,000 ÷ 2.875 = 38,260 | Right, same condition |
| 61 | Calls under $0.15: 3, 2, 6, 8 | 3.5, 2.4, 6.8, 8 (call limit) | Right, same condition |
| 62 | Worst cases $0.1112, $0.1500, $0.1500, $0.1320 | 111,200. 149,970. 149,920. 132,000 | Right, same condition |
| 63 | $0.1504 for 38,400 tokens. $0.178 at 48,000 | 150,400. 178,000 | Right |
| 64 | Option B gives about 4 tool rounds on Grok | 4, if each round adds 3,000 tokens | Right |
| 65 | Summary up to $0.018 | $0.0174 to about $0.019 | Slightly low, problem 9 |

## As a student

- "Voice uses quick answers." doesn't say what I lose. Suggest: "Voice gives short, quick answers and can't search or use tools."
- "That tool isn't available right now. Try again later." is wrong if YouTube stays broken. Trying later won't help.
- A pasted screenshot is my normal way to ask about a problem. It isn't in the plan.
- I'd expect Orbit to check my calendar or run the maths without being told, because the chats do today (problem 3).
- The other messages in section 10 are clear.

## Not checked

- Live behaviour: answer quality, real costs, the Google key and the Wolfram price. Live tests aren't allowed for #146.
- Phone, desktop, signed-out and second-student checks. There is no app change to test.
- #143's and #145's unmerged branches.

No test files were added or changed.
