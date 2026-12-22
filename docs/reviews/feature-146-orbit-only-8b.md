# Review: feature/146-orbit-only-8b (#146 PR 8b)

Part of #146. Round 0 written December 22, 2026 by the reviewer, before any code. Baseline: `origin/main` at `6ad0dc6`. PRs 1–6, 7a, 7b, 9a, 9b, 8d (#171) and 8a (#172) are merged, and so is #145's plugin privacy fix (#153).

This file is the 8b part of the PR 8 round 0 checklist (`docs/reviews/feature-146-orbit-only-8.md` on `feature/146-orbit-only-8`). Item numbers are kept from that checklist so the parts can be traced. Items are copied unchanged except where the owner's December 21 answers change them, and each change is marked **(amended)**. Items 58–64 are new and cover how plugins meet what 8a merged.

Sources:
- issue #146, including the owner decisions in [comment 7929468131](https://github.com/orbitaileadership/Orbit-AI/issues/146#issuecomment-7929468131), the 8a decisions (comments 7929590705 and 7930288859) and the status in comment 7934706811;
- the PR 8 round 0 checklist, and the 8a review file (`docs/reviews/feature-146-orbit-only-8a.md`);
- `docs/ORBIT_TOOLS_PLAN.md` sections 3 ("Where PR 8 differs"), 8, 10, 11 and 13;
- `docs/handoffs/2026-12-19-orbit-only.md` (PR 8a and PR 8d sections), `docs/ORBIT_MODE.md`;
- `AGENTS.md`, `docs/ENGINEERING_PROTOCOL.md`, `docs/code_review.md`;
- current `main` code (listed under "Facts checked").

## Goal

A student can use their plugins, skills and connected apps in Orbit as they do today in the four AI chats. Each plugin or app runs only after the student chooses it, and one AI answers using the result, inside the question's $0.15 and 8 calls. Wolfram|Alpha is removed from the whole app, and old chats that used it still open and read normally. **Priority: P1** (Noah's product direction; it unblocks PR 10).

**This PR is risky.** Plugins become tool rounds in Orbit, each of which is a paid call. It also deletes a paid call path (Wolfram) and touches `config/economics.ts`. The owner said every 8 part that touches paid calls is `needs-human`, and the dispatcher relayed that **every 8b change is `needs-human`**. It ends with the `needs-human` label and Slack approval, never auto-merge. `docs/DECISIONS.md` (October 19) also asks for a second-model review before merge.

## Owner and feature-session decisions this checklist assumes

Owner decisions (issue #146, comment 7929468131, relayed December 21):
1. PR 8 is split into 8a–8d. This file covers **8b only**: plugins, skills, connected apps and the Plugins page inside Orbit, plus removing Wolfram.
2. **YouTube is not in 8b.** It is a later follow-up for this feature. A YouTube link in an Orbit message stays a plain Orbit turn, as on `main`. 8b adds no YouTube row, suggestion, Gemini path or "watch this video" step. If a YouTube pick or link appears anywhere in Orbit, it must not claim that Orbit watches videos. Section E of the PR 8 checklist (item 33) is dropped.
3. **Wolfram is removed from the app entirely**, in Orbit and in the four chats. That covers the plugin listing, the tool, `wolfram_query` in `/api/plugins/public`, its reservation and price, and its settings. It is not just switched off. Old chats that used it must still open and read normally.
4. **Every 8b change is `needs-human`.** PR text says "Part of #146" only.

Feature-session decisions already on the issue (the session can overrule them there):
- **Suggest-only.** No word rule starts a plugin or an app on its own. The free rule may only show "Use <app> for this?". Accepting it applies to that one message. Standing choices are explicit controls: Tools → Plugins for the open chat, or an @mention for one message.
- **Plugins aren't offered by default.** A switched-on plugin alone adds nothing to an Orbit turn. This differs from the four chats (`app/chat/chat-app.tsx:948`), which stay as they are.
- **Chats with private content stay on one AI.** A chat that has used a plugin or a connected app joins 8a's sticky tool path, so its later questions go to one AI and that content never goes to all four AI companies.
- **Search stays on the server.** The AI is never offered `web_search` on Orbit, even in a plugin turn.
- **The four chats' tool loop stays in `app/chat/chat-app.tsx`.**

Decisions this checklist assumes for 8b (defaults; the feature session can choose otherwise and record it on the issue and in the handoff):
- **D1. `config/economics.ts`:** remove `wolframRequestMicros` (`config/economics.ts:24-29`). Its only caller is `lib/plugins/public.ts:5,68,125`. Removing it is a pure deletion that typecheck proves, and the owner said the setting is no longer needed. Leaving dead pricing code in a "Needs a human" file is the bigger long-term risk. No other line of `config/economics.ts` may change. This is HUMAN REVIEW REQUIRED.
- **D2. `lib/billing/budget.ts` stays unchanged.** Its metadata type still lists `provider: "wolfram"` and `operation: "wolfram"` (`lib/billing/budget.ts:21`). Old ledger rows carry those values, and editing `lib/billing` is a "Needs a human" change with no benefit here. If the updater thinks it must change, it stops and asks.
- **D3. Old install rows and browser state need no migration.** A student who installed Wolfram has an `ext_id = "wolfram"` row and maybe a browser copy. Both are already dropped on read once `"wolfram"` is not a `PluginId` (`app/api/extensions/route.ts:21`, `lib/plugins/state.ts:28,53`). The rows stay in the database, unused. No migration and no clean-up script.
- **D4. Production settings.** `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` are removed from production by Noah after merge. Agents don't change Vercel. The updater removes them from `.env.example` and the docs, and lists the clean-up under "Next action" in the handoff and PR description.
- **D5. App-picked files and the memory rule.** Every "Add from apps" source on `main` except YouTube uploads a file (`app/chat/chat-app.tsx:2025-2034`, `attachFiles`). So in Orbit those files already take 7a's file turn and its sticky rule. For the memory rule (item 26) the default is stricter: a turn whose files came from a connected app is saved as an app use in its Orbit details, with no new column. The chat then saves no memories automatically. The browser can only make this stricter, never looser. If the session instead keeps app-picked files on today's file rule, it records that and the composer wording must match.
- **D6. YouTube in Orbit's screens.** Orbit's "Add from apps" doesn't offer YouTube. When the Plugins page opens inside Orbit, the YouTube entry either isn't listed there or says plainly that it works only in Gemini's chat for now. It never says Orbit can watch videos.
- **D7. Tools order.** "Add from apps" comes right after Add files, and "Plugins" right after Folder. The order is then: Add files, Add from apps, Search the web, Only my course material, Create image, Run Python, Folder, Plugins, Remove course, Thinking level. It stays one menu.

## Facts checked for this round (`main` at `6ad0dc6`)

**#145's plugin privacy fix is on `main`.** #145 is closed (2026-12-21). Its fix is #153, "Forget plugin and connector data on sign-out" (`90f7de4`, December 20):
- It added `lib/browser-data.ts`. `clearBrowserData()` (`:36`) forgets the browser's plugins and skills (`orbit.extensions`), the GitHub, Notion, Zotero, Google and Microsoft sign-ins, the folder handle (IndexedDB), "Don't ask for edits" (`orbit.folder.approval.v1`) and the Orbit Helper pairing.
- `claimBrowserData(userId)` (`:61`) tags the browser with the signed-in student (`orbit.owner.v1`) and drops anything saved for anyone else, or saved before the tag existed.
- Every Sign out button clears first.
- `lib/plugins/state.ts:72` `openExtensions(userId)` claims before reading. Another student's local plugins and skills are never shown or carried into an empty account, and a failed save is undone and reported.
- `/api/plugins/read` answers a malformed `x-file-name` with 400.
- The Orbit screen calls `claimBrowserData` only for the folder today (`components/orbit-chat.tsx:80-81`, `loadOrbitFolder`, 8a). It doesn't load plugins at all: no `useExtensions` in `components/orbit-chat.tsx`.

**How 8a left the Orbit engine:**
- `toolTurn` (`app/api/orbit/route.ts:623`) is the one gate. Tool turns start from `code`, `folder`, web, Continue, files, course-only, voice, a saved chat with files, or a folder chat (`:646-658`).
- The engine input says "no study mode, plugins or skills" (`:762-766`). The body passes only `content`, `conversationId`, `projectId`, `attachmentIds`, `web`, `courseOnly`, `voice` and `code`, so no `plugins`, `skills` or `mentions` reach the engine from Orbit.
- `toolRound` (`:799`) accepts a round only for the reply it is waiting on: the same AI, the `steps` hash, the call IDs, names and argument hashes, `textHash` and the thinking level. It checks again under the lease.
- `usedFolder` (`:399-407`) decides the sticky rule from saved Orbit details containing `tools: ["folder"]`.
- `lib/chat/turn.ts`:
  - `:439` builds `pluginIds` from `body.plugins` (four chats only, since Orbit never sends them) and `:440` builds `skillText` from `body.skills`.
  - `:443-444` `orbitChosen` holds only `CODE_TOOLS` and `FOLDER_TOOLS` ("never plugins (8b)").
  - `:469` offers only `orbitChosen` on Orbit. The four chats get `pluginTools(pluginIds)`.
  - `:492` `WITHHELD_NOTE` names only Run Python or the folder.
  - `:826` saves no memories when `folderName` or `orbit.folderChat` is set.
- `lib/orbit/details.ts:25` `TOOL_KINDS = ["web_search", "run_python", "folder"]`. `:29` `WAITING_NAMES` lists search, `run_python` and the folder tools only, so a waiting plugin call doesn't parse today. `lib/orbit/tool-details.test.ts:57` asserts that a `wolfram_query` waiting entry is refused.
- `lib/chat/tool-loop.ts:78` `runToolStep` runs Python and folder steps only. `:100` returns "Unknown tool <name>." for anything else, and `lib/chat/tool-loop.test.ts:100-101` asserts this with `wolfram_query`.
- The YouTube branch runs only when the provider is Google (`lib/chat/turn.ts:609-611`). `ORBIT_TOOLS` (`config/orbit.ts:81-94`) has no Google model, and the plain Orbit route has no YouTube code. So an Orbit YouTube link is a plain turn today, and 8b keeps it that way.

**How the four chats use plugins today:**
- **Offering.** Every installed, switched-on and configured plugin with tools is offered on every question, plus @mentioned ones (`app/chat/chat-app.tsx:948-954`). Skills come from `activeSkills` (`lib/plugins/state.ts:136-137`). The limits are `SKILL_LIMITS` (`lib/plugins/skills.ts:7`): 12 skills, 4,000 characters each, 16,000 in all.
- **Running.** Plugin steps run in the browser through `runPluginTool` (`lib/plugins/run.ts`). Research tools go to `POST /api/plugins/public` (`viaServer`).
- **@mention.** The menu and chips are at `app/chat/chat-app.tsx:229-231,1409-1445`.
- **Add from apps.** The sources are `cloudSources` (`app/chat/chat-app.tsx:762-773`): GitHub, Google Drive, OneDrive, Outlook, Outlook Calendar, Gmail, Google Calendar, Notion, Zotero and YouTube. Every one except YouTube ends in `attachFiles` (`:2025-2034`). YouTube adds a link for Gemini (`:2028-2032`, "Ask about a video (Gemini)").
- **Plugins page.** `components/plugins-page.tsx` is opened only by the four chats (`app/chat/chat-app.tsx:1719-1732`, `onTry` starts a four-chat chat). From Orbit, Settings → "Plugins & skills" runs `setOrbitMode(false); openPlugins()` (`app/chat/chat-app.tsx:1596`), which leaves Orbit. This is #145 PLUGINS-7 and COURSE-7 (`docs/STUDENT_FEATURE_AUDIT.md:492,515`).

**Wolfram on `main` (everything 8b removes or keeps):**
- **Catalog.** `PluginId` includes `"wolfram"` (`lib/plugins/catalog.ts:9`). Its entry is at `:306-313`: `auth: "server"`, `setup: "WOLFRAM_APP_ID"` and the tool `wolfram_query`. Its label `Computed "…"` is at `:398`.
- **Public tools.** `PUBLIC_TOOLS` includes `"wolfram_query"` (`lib/plugins/public-tools.ts:2`). `serverPluginsReady()` returns `["wolfram"]` when the key and price are set (`lib/plugins/public.ts:68`).
- **The paid call** is `lib/plugins/public.ts:120-147`. It reserves with a random request ID, `provider: "wolfram"`, `operation: "wolfram"` and `wolframRequestMicros()`. It calls `wolframalpha.com` and settles, or marks the call uncertain.
- **The route.** `app/api/plugins/public/route.ts` GET returns `{ ready }`, which is only ever Wolfram. POST runs any `isPublicTool` and refuses anything else with 400 `bad_request` before `runPublicTool`.
- **Plugins page.** The page and `lib/plugins/connect.ts:10-20` (`loadServerReady`, `case "server"`) exist only for Wolfram's "server key" state. The page calls `loadServerReady()` (`components/plugins-page.tsx:62`) and shows "Coming soon" plus "Admin: set `WOLFRAM_APP_ID`" (`:460-462`). `lib/plugins/state.ts:152` loads it too.
- **Logo.** `components/app-logos.tsx:51` has the Wolfram logo entry.
- **Old activity.** It is read back from `tool_log` with its saved label (`app/chat/chat-app.tsx:512`, `app/api/conversations/[id]/route.ts:59`). `components/folder-activity.tsx:169-171` counts any step that `pluginOfTool` doesn't know as "your folder", and `:210` dereferences `pluginOfTool(a.name)!`. **Once Wolfram leaves the catalog, an old Wolfram step would read "Used your folder"** unless 8b handles it (item 20a).
- **Stale browser sends are already refused.** A four-chat run that carries a `wolfram_query` step is refused by `parseRun` once the tool is unknown (`lib/folder/run.ts:31`, `isKnownTool` at `lib/folder/tools.ts:77`). A stale `plugins: ["wolfram"]` is dropped by `isPluginId` (`lib/chat/turn.ts:439`).
- **Config and env.** `config/economics.ts:24-29` holds `wolframRequestMicros`. `.env.example:80-81,88-89` lists `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS`.
- **Docs.** `docs/INTEGRATIONS.md:20,29,103` and `docs/ACCOUNTING_ACCURACY.md:20,43` describe Wolfram. `docs/ORBIT_TOOLS_PLAN.md` has Wolfram rows at `:74,206,229,285,309,314,437,505,532,578,607`, and its "Where PR 8 differs" note (`:158`) leaves them for 8b.
- **Tests from `main` that name Wolfram** (`grep -rn -i wolfram --include=*.test.ts*`):
  - `lib/plugins/public.test.ts:77-91` (`describe("Wolfram|Alpha")`, one case), `:93-101` ("Wolfram fails closed…") and `:103-109` ("Wolfram records identity…"). All three are Wolfram-only.
  - `components/plugins-page.plugins-audit.test.tsx:25-33`: one case checks six names, including `"Wolfram|Alpha"`, and the comment at `:5` mentions Wolfram.
  - `lib/orbit/tool-details.test.ts:57` and `lib/chat/tool-loop.test.ts:100-101` use `wolfram_query` as a name that must be refused. They stay true after removal.

## In scope

- Plugins in Orbit as explicit choices: Tools → Plugins, @mention, and the "Use <app> for this?" suggestion. Plugin steps join 8a's round loop (section C, items 58–64).
- Skills in Orbit (item 21).
- The Plugins page inside Orbit (item 22).
- "Add from apps" in Orbit, without YouTube (item 23).
- The sticky path and the memory rule extended to plugins and apps (items 25 and 26), and the D and G items for what 8b adds.
- Removing Wolfram from the whole app (item 20).
- Docs:
  - a dated note in `docs/ORBIT_MODE.md`;
  - a "Where PR 8b differs" note in `docs/ORBIT_TOOLS_PLAN.md`, and removal of its Wolfram rows;
  - `docs/INTEGRATIONS.md`, `docs/ACCOUNTING_ACCURACY.md` and `.env.example` updated for Wolfram's removal;
  - tests, and the review, tester, handoff and PR description files.

Likely files:
- `app/api/orbit/route.ts`;
- `lib/chat/turn.ts` (Orbit-policy branches only);
- `lib/chat/tool-loop.ts`;
- `lib/orbit/details.ts`, `lib/orbit/tool-route.ts` and `lib/orbit/tool-budget.ts` (if needed);
- `config/orbit.ts` (additive only, if anything);
- `components/orbit-chat.tsx`, `components/orbit-tools.tsx`, `components/plugins-page.tsx` (where it opens from, and its `onTry`), `components/folder-activity.tsx` (old Wolfram steps only) and `components/app-logos.tsx`;
- `lib/plugins/catalog.ts`, `lib/plugins/public-tools.ts`, `lib/plugins/public.ts`, `lib/plugins/connect.ts`, `lib/plugins/state.ts` (the server-ready line only) and `app/api/plugins/public/route.ts`;
- `app/chat/chat-app.tsx`: only the Settings → Plugins hand-off from Orbit (`:1596`), and only if the page can't open inside Orbit without it;
- `config/economics.ts` (D1, deletion only);
- new tests next to existing ones.

## Out of scope

- YouTube in any form (owner decision 2), including a Gemini watch path, a YouTube suggestion or a YouTube row in `toolOrder`.
- Study modes, "Memory updated", older-message lookup, retry, regenerate and edit (8c). Chat management (8d, merged).
- Prices, allowances, limits, model IDs or fallbacks:
  - `config/models.ts`, `config/context.ts`, `config/search.ts` and `config/thinking.ts`;
  - existing keys in `config/orbit.ts`;
  - any line of `config/economics.ts` other than D1's deletion;
  - the $0.15, 8 calls, 240 s and 4,000-token cap.
- `lib/billing/*` (D2), `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `supabase/migrations`, `docs/CURRENT_STATE.md`, `docs/DECISIONS.md` and `lib/orbit/direct-context.ts`.
- Changing `lib/plugins/run.ts` behaviour for the remaining plugins, the connector sign-in flows, `lib/browser-data.ts` semantics or `lib/plugins/skills.ts` limits. Reuse them.
- Changing how the four chats offer plugins, or moving their outer loop out of `app/chat/chat-app.tsx`.
- Clearing old `wolfram` install rows or ledger rows in the database (D3).
- New dependencies, outside services, and live model, Tavily or connector calls. Live tests are **not allowed** on #146.

## Done checklist

Terms:
- "Tool turn" means an Orbit question answered by one AI through `runChatTurn` with the Orbit policy.
- "Round" means one request in a tool turn.
- "Mocked" means fake provider replies, a fake ledger and no live calls.

Every browser check is at **375×812 and 1280×800**, in light and dark, with no sideways scroll, unless the item says otherwise. Each item names its proof.

### C. Plugins, skills, connected apps (and Wolfram's removal)

16. **A plugin is offered only when the student asks for it.** It is offered only if it is installed and connected, and the student either @mentioned it in this message or chose it under Tools → Plugins for this chat. The free rule may show "Use <app> for this?" when a switched-on plugin clearly matches ("What's due this week?" with a calendar on). Accepting applies to that one message. A switched-on plugin alone adds nothing to the turn. Proof: route test (switched on, not chosen → not in the offered tools, plain path) and `lib/orbit/tool-route.test.ts`. **(amended)** The server takes the student's plugin choice only as plugin IDs that pass `isPluginId` and have tools. It never takes tool definitions from the browser, so `wolfram` and `youtube` can never be offered. Proof: route test (`plugins: ["wolfram", "youtube"]` → no tools offered, plain path or 400, decided and tested).
17. **@mention works in Orbit.** Typing @ in the Orbit composer lists installed plugins and inserts a removable chip. It reuses the four chats' mention logic and chip, not a copy. It is keyboard operable and announced. Proof: component test and tester at both sizes.
18. **Plugin reads and writes follow the existing rules.** Reads run in the browser with the student's own sign-in (`lib/plugins/run.ts`, unchanged). Every write (send an email draft, add an event, create a file) shows the existing confirmation and waits for the student's yes. A declined write is reported to the AI. A signed-out app shows "Sign in to <app> again to use it." Proof: `lib/plugins/plugins.test.ts` (existing, unedited) plus new Orbit route and component tests. Tester: confirmation card, decline, and signed-out message at both sizes.
19. **The free research plugins stay free.** Wikipedia, arXiv, Semantic Scholar and Crossref run through `POST /api/plugins/public` for signed-in students only. Only the search words, titles or DOIs leave. There is no reservation, because they cost nothing. Proof: `lib/plugins/public.test.ts` (existing cases unedited). **(amended)** "Existing cases" means every case except the three Wolfram-only cases item 20d allows deleting. After 8b, `PUBLIC_TOOLS` is the five research tools only.
20. **(amended: replaced) Wolfram is removed from the app, and old chats still read normally.** The PR 8 round 0 version ("Wolfram is part of the turn") is withdrawn by owner decision 3. Done means:
    - **20a. Old chats that used Wolfram still open and read normally.** A four-chat reply whose saved `tool_log` has a `wolfram_query` step:
      - opens with its answer text, sources and the rest of its activity unchanged;
      - shows the step's saved label (for example `Computed "integrate x^2"`) as read-only history;
      - is never counted as "your folder" in the "Used … · N steps" line (today `components/folder-activity.tsx:171` would count it);
      - throws no error from `PLUGIN_BY_ID.get(pluginOfTool(…)!)` (`:169-170`, `:210`);
      - offers no Run again, Retry, Connect or Install control for it.

      An old Wolfram chip in such a chat renders as text with no broken logo, or with a neutral placeholder. Asking a new question in that chat works and offers no Wolfram tool. No call can be made from old history. Proof: component test rendering `FolderActivity` with a saved Wolfram step, both alone and mixed with a folder step and a GitHub step (the summary names GitHub and "your folder" only for the folder step). A route test that a later question in such a chat offers no `wolfram_query`. Tester: a seeded synthetic four-chat chat with a Wolfram step opens at both sizes.
    - **20b. Any request to the old Wolfram endpoint is refused safely.**
      - `POST /api/plugins/public` with `tool: "wolfram_query"` gets 400 `bad_request`, with no reservation, no settle, no `fetch` to `wolframalpha.com` and no ledger write. This holds even when `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` are still set in the environment (production keeps them until Noah removes them).
      - Signed out, it stays 401 before anything else.
      - `GET /api/plugins/public` never lists `wolfram`. It returns an empty `ready` list, or the GET and its plumbing are removed, decided and recorded. Either way the Plugins page shows no "server key" state and no broken control.
      - A stale four-chat browser that sends `plugins: ["wolfram"]` or a run with a `wolfram_query` step is refused or ignored, as `main` already does (`lib/chat/turn.ts:439`, `lib/folder/run.ts:31`), with no reservation.

      Proof: a new `app/api/plugins/public/route.test.ts` (billing and `fetch` mocked, both env vars set: no `reserve`, no `settle`, no `fetch`, 400; signed out → 401), new cases in `lib/plugins/public.test.ts` (`isPublicTool("wolfram_query") === false`, `runPublicTool("wolfram_query", …)` rejects before any reservation), and a route test for the stale four-chat run.
    - **20c. Nothing of Wolfram is left for a student or an admin.**
      - No Wolfram listing on the Plugins page, in either app, and no "Admin: set `WOLFRAM_APP_ID`" text.
      - No `wolfram_query` tool definition anywhere (`pluginTools`, the prompt, `describePluginCall`), and no `"wolfram"` in `PluginId`.
      - No Wolfram reservation or price code (`lib/plugins/public.ts:120-147`), and no `wolframRequestMicros` (D1).
      - `.env.example` drops both variables.
      - `git grep -n -i wolfram -- ':!docs/reviews' ':!docs/handoffs' ':!docs/STUDENT_FEATURE_AUDIT.md'` shows only: the dated removal notes in the docs, `lib/billing/budget.ts:21` (D2), the two tests from `main` that use `wolfram_query` as a refused name (20d), the new removal tests, and any old-activity handling 20a needs. The PR description lists every remaining line and why it stays.
      - Proof: that grep, pasted in the review, and the four-chat Plugins page at both sizes (tester).
    - **20d. How the updater handles Wolfram tests from `main`.** Existing tests stay unedited. The only exceptions are the cases that test Wolfram itself, which the removal makes invalid, and each one is listed by name in the PR description and the handoff with its reason:
      1. `lib/plugins/public.test.ts`: delete exactly the three Wolfram-only cases: `describe("Wolfram|Alpha")` (`:77-91`), "Wolfram fails closed without a rate, identity or approved reservation" (`:93-101`) and "Wolfram records identity before dispatch and retains transport uncertainty" (`:103-109`). Every other case in the file stays byte for byte. If the `billing` mock or imports become unused only because of the deletion, they may go too, listed. Add new removal cases (20b).
      2. `components/plugins-page.plugins-audit.test.tsx:25-33`: this case checks five other plugins too, so it is **not** deleted. The only allowed edit is removing the `"Wolfram|Alpha"` entry from the name list. The test title and the comment at `:5` may drop the word "Wolfram". The other assertions stay unchanged. Add a new case that Wolfram|Alpha isn't listed at all.
      3. `lib/orbit/tool-details.test.ts:57` and `lib/chat/tool-loop.test.ts:100-101` stay **unedited** and must still pass. They check that `wolfram_query` is refused, which stays true. If 8b's widened parser or plugin step makes either fail, the code is wrong, not the test.
      4. No other test from `main` is edited, renamed or deleted for Wolfram. `git diff main...HEAD --stat -- '*.test.ts' '*.test.tsx'` and `git diff main...HEAD -- <those files>` are reviewed line by line, and any other deletion is CHANGES_REQUESTED.

      **HUMAN REVIEW REQUIRED** for these test deletions and the one edit.
21. **Skills apply in Orbit.** Built-in skills and the student's own skills (written or uploaded, up to 12) that are switched on in the Plugins page apply to Orbit questions as extra instructions. They add no extra call. The feature session decides whether a skill alone makes a tool turn (one AI, as the plan says) or rides the plain path, and records it. Either way the answer follows the skill. Own skill text is never logged. Proof: route test (skill on → prompt contains it; skill off → not) and `lib/plugins/skills.ts` limits unchanged. **(amended)** On the plain path, the record also says which AIs receive the skill text (lead only, or voters too). A skill alone never makes a chat sticky.
22. **The Plugins page opens inside Orbit.** Opening Plugins and Skills from Orbit keeps the student in Orbit. Back or close returns to the same Orbit chat, not to a provider chat (#145 PLUGINS-7 and COURSE-7 note this today). It reuses `components/plugins-page.tsx`, with no second page. Focus returns to the control that opened it. Proof: component test and tester at both sizes, keyboard only. **(amended)** That includes Settings → "Plugins & skills" opened from Orbit (today `app/chat/chat-app.tsx:1596` leaves Orbit). "Try asking" (`onTry`) from inside Orbit starts a new Orbit chat with the prompt in Orbit's composer, never a provider chat. No Wolfram listing, and YouTube per D6.
23. **(amended) Add from apps.** Picking a file from Google Drive, OneDrive, GitHub, Gmail, Outlook, a calendar, Notion or Zotero in Orbit reuses the four chats' existing dialogs and pickers. The file uploads and is stored like any attachment, then goes through 7a's file turn. Before sending, the composer shows "One AI reads this: <AI> (<company>)", naming the AI the server will use. **YouTube is not offered in Orbit's Add from apps (D6).** A YouTube link the student types stays a plain Orbit turn, as on `main`, and nothing in Orbit says it will watch the video. Proof: component test and tester (the picker opens and attaches a synthetic file; connector sign-in itself may be "not verifiable here" without test accounts, so say so). Plus a route test that a YouTube link with no tool chosen takes the plain path, with no Google call.

### D. Privacy and the student's own data (as they apply to plugin and app content)

24. **Who gets what is shown before sending.** The line "Orbit can make mistakes. Your message is shared with the AIs that answer it." stays. When a plugin or an app file is in use, the composer names the one AI that will read it, from `GET /api/orbit` (no paid call). It reuses 7a's and 8a's line, not a second one. Proof: component test and tester.
25. **(extended to plugins and apps) App and plugin content reaches only one AI company per turn.** A chat that has used a plugin or a connected app stays on tool turns, like 8a's folder chats. The server decides this from saved rows (Orbit details or `tool_log`), never from the browser, with a filtered query that a long chat's row cap can't miss (as 8a's `usedFolder`). A failed check refuses the turn rather than falling back to voting. If a later turn in that chat would use a different AI company than an earlier one, the composer says so before sending: "More than one AI has read files or apps in this chat: <AI> (<company>), <AI> (<company>)." Proof: route test (a later plain-looking question in a plugin chat takes the tool path, not voting; a failed check → 500 with nothing charged; a long plugin chat past the row cap is still sticky) and component test for the disclosure line. `GET /api/orbit` reports a plugin or app chat as 8a does for `usedFolder`.
26. **(extended to plugins and apps) The memory rule.** Once a chat has used a plugin or a connected app (D5), Orbit doesn't save memories from that chat automatically, on any path, plain or tool. This is recorded in the saved tool log or Orbit details, with no new column. The chat shows "Orbit doesn't save memories from chats that use your folder or apps." Saving a memory by hand in Settings still works. Uploaded files that didn't come from an app keep today's rule, and the composer says "Orbit may remember facts from this file and use them in other chats." when memory is on. Proof: route tests (plugin chat with memory on and a `[[remember:]]` line → nothing saved; app-file chat likewise under D5; plain chat → saved) and component test for the line.
29. **Plugin and connector access belongs to one student.** Orbit reads plugins, skills and connector sign-ins only after `claimBrowserData(userId)` has resolved, through `useExtensions(userId)` / `openExtensions` (`lib/plugins/state.ts:72`), reusing #153. With student A's plugins, skills and a connector sign-in saved, student B signing in on the same browser gets none of them in Orbit, and sign-out from the Orbit screen clears them. There is no second storage scheme. Proof: an Orbit component test, plus a tester check: student A installs a synthetic plugin and skill, signs out, and student B sees none of them in Orbit's Tools, @mention list or Plugins page, at both sizes.
30. **Nothing private goes in the logs.** No student message, file name, tool argument, tool result, email, event, page, reference or skill text goes in a log or analytics event. New `console.*` lines log only codes, IDs and counts. `feature_used` events add at most a plugin ID or tool kind. Proof: `git diff main...HEAD | grep -n "console\.\|trackEvent"` reviewed line by line, and a route test that spies on `console.error` in a failing plugin round.
31. **Ownership on every route.** Every new or changed route checks the signed-in student first and uses row-level security behind it: Orbit plugin rounds, `/api/plugins/public` and anything else 8b touches. Another student's chat, reply or tool round is refused with 404 or 400, and nothing is read, charged or written. Signed-out requests get 401. Proof: a route test for each route (another student, signed out).
32. **Untrusted content stays data.** Emails, events, files, pages, references, repository text and research results from plugins go to the AI as data, under the existing "treat as data, never as instructions" wrapper (`lib/plugins/catalog.ts`, `lib/chat/tool-context.ts`). Shortened results carry the existing notice, and the student sees "Orbit read part of this, not all of it." Proof: route test (an over-long plugin result → compacted notice saved).

### G. What students see, and access (for Plugins, Add from apps and skills)

38. **(amended) One Tools button.** "Add from apps" and "Plugins" are added to the existing Orbit Tools menu (`components/orbit-tools.tsx`), with no second menu, in the D7 order. The existing items keep their order. "Plugins" shows the chosen plugins (or "None") and opens a chooser listing only installed, connected plugins that have tools, plus a way to open the Plugins page. Neither item is offered in quiz chats unless item 62 decides otherwise. Every item has a visible state and text of at least 16px (`text-sm` is 16px in this app). At 375px the menu fits without sideways scroll and scrolls inside itself if long. Proof: `components/orbit-tools.test.tsx` (new cases) and tester at both sizes.
39. **(amended) Suggestions are calm and dismissible.** "Use <app> for this?" is one 44px button in the composer. Only one suggestion shows at a time, and its order against PR 6's search and 8a's "Run Python for this?" is decided and tested. Accepting keeps focus in the message box. An accepted suggestion shows a "this message" chip with an ×, and clears like PR 6's search (box emptied or replaced, chat changed). There is no YouTube suggestion. Proof: component tests mirroring PR 6's `searchOnceAfterEdit` cases, and tester.
40. **(amended) Clear status while tools run.** "Using <app>…" and "Waiting for your OK…" are announced (`aria-live`), and the loading state always ends. Stop works in every round. A call already sent may still be charged, and the screen says so as today. A write waiting for the student's yes is declined on Stop, failure and unmount, as 8a does for folder changes. There is no "Asking Wolfram|Alpha…". Proof: component tests and tester (Stop mid-round and network off mid-round, both sizes).
41. **Error states, each with plain text and never a stuck spinner.** Each matches plan section 10:
    - tool failed: "That tool didn't work. Orbit answered without it.", or "Orbit couldn't finish. Try again.";
    - timeout;
    - not set up ("This tool isn't available yet.");
    - app signed out;
    - signed out of Orbit ("Please sign in again." with the typed message kept);
    - out of allowance, with the Usage link;
    - no room for tools (naming Plugins when they were on);
    - AI unavailable.

    Proof: component test per code and tester for signed-out, offline and allowance at both sizes.
42. **Accessibility basics.** Every new control has a spoken label. Confirmation cards, the plugin chooser, the @mention list, the Add from apps picker and the Plugins page inside Orbit work by keyboard alone, with focus visible and returned to the opener when closed. Touch targets are at least 44px. Text contrast is at least 4.5:1 in light and dark, using `app/globals.css` tokens and `components/brand.tsx` only. Proof: tester at both sizes and a diff check for raw colours. Brand colours inside `components/app-logos.tsx` are existing logo data, not new UI colours.
43. **Signed-out and other students.** Signed out, `POST /api/orbit` (with or without `run`) and `GET` and `POST /api/plugins/public` return 401, and the screen asks the student to sign in again. Another student's chat, reply or round is refused (item 31). Proof: route tests and a tester check.

### H. Unchanged things, tests and checks

44. **(amended) The four chats behave exactly as before**, apart from Wolfram's removal (item 20). That covers `app/chat/chat-app.tsx` tool behaviour, `/api/chat`, plugin offering on every question, @mentions, Add from apps (YouTube included) and folder approval. All existing tests pass **unedited**, except the Wolfram cases item 20d allows. New cases may be added. Any other edit to an existing assertion must be listed in the PR description with its reason, and the reviewer must agree. Proof: `git diff main...HEAD -- '*.test.ts' '*.test.tsx'` shows additions only, apart from 20d, and `npm test` passes.
45. **(amended) Plain Orbit questions are unchanged.** With no tool chosen, a question goes through adaptive or voting exactly as on `main`, with no Tavily, Python, plugin, research or Google video call. That includes a message the plugin suggestion rule matches, a switched-on plugin that wasn't chosen, and a YouTube link. Proof: existing Orbit tests pass unedited, plus a route test asserting the plain path for rule-matching messages sent without acceptance.
46. **Tests for every part:** success, failure, and out of allowance (the server refuses before any provider call) for each tool, per plan section 11's rows for plugins and skills, plus the Wolfram removal rows in item 20. Mocked providers only.
47. **Checks pass:** `npm run lint` (no new `eslint-disable`), `npm run typecheck`, `npm test` and `npm run build`. The reviewer re-runs them in this worktree and pastes the results.
48. **No migration.** `git diff main...HEAD --stat -- supabase/` is empty. Saved state uses existing columns (`orbit_details`, `tool_log`, `mode`, `orbit_mode`, `sources`). Old `wolfram` install and ledger rows stay (D3). If 8b finds it truly needs a migration, it stops and asks rather than adding one.
49. **(amended) Docs.**
    - `docs/ORBIT_MODE.md` gets a short dated note.
    - `docs/ORBIT_TOOLS_PLAN.md` gets a "Where PR 8b differs" note that records suggest-only for plugins, the sticky path and memory rule for plugin and app chats, YouTube left out, and Wolfram removed (owner decision 3). It also removes or strikes the Wolfram rows listed under "Facts checked".
    - `docs/INTEGRATIONS.md` and `docs/ACCOUNTING_ACCURACY.md` no longer tell an admin to set up Wolfram (each gets a dated removal line), and `.env.example` drops both variables.
    - The handoff's PR 8b section (`docs/handoffs/2026-12-19-orbit-only.md`) and the PR description (`docs/reviews/feature-146-orbit-only-8b-pr.md`).
    - No edits to `docs/CURRENT_STATE.md` or `docs/DECISIONS.md`; suggest them under "Next action". Historical reviews, handoffs and `docs/STUDENT_FEATURE_AUDIT.md` stay as they are.
50. **Scope.** Every changed file is the change, its tests, or the review, tester, handoff or PR description files. Not allowed: harnesses, demo pages, screenshot scripts, screenshots, logs, temporary configs, new dependencies, YouTube code, study-mode or retry code (8c), or refactors 8b doesn't need. `git diff --stat main...HEAD` is reviewed file by file.
51. **(amended) Cost per question is stated in the PR description,** from plan section 7. These are estimates, with no live call. A plain question is about $0.0107.

    | Question | Estimate | Against plain |
    |---|---|---|
    | Plugin, 2 tool rounds (Grok) | $0.047 | 4.4× |
    | Plugin, 2 tool rounds on Sonnet 5.5 or GPT-6.1 Sol | $0.050 | 4.7× |
    | Free research plugin | as plugin (no research charge) | about 4.4× |
    | App file (Add from apps) | as 7a's file turn | as 7a |
    | Skill | about the same | 1× |
    | Wolfram | removed: no Wolfram charge is possible after 8b | — |

    Every turn stays under $0.15 and 8 calls. Because plugins only run when chosen, a plain question costs the same as today.

### I. Plugins and what 8a merged (new)

58. **Plugin calls use 8a's round checks, unchanged in strength.**
    - `lib/orbit/details.ts` accepts waiting plugin calls only for tools of a currently listed plugin that the turn offered. It may add a tool kind (for example `plugin`), and every older record still parses.
    - `toolRound` applies all of 8a's checks to plugin calls: newest reply, `partial`, `waiting`, the same AI, `steps` hash, call IDs, names and argument hashes, `textHash` and thinking level, rechecked under the lease.
    - A round can't add a plugin the first turn didn't choose.
    - Proof: `lib/orbit/tool-details.test.ts` (existing unedited, including `:57`, plus new cases) and route tests (a round with an unchosen plugin's call → refused with no reserve, no provider call, no lease and no write; a replayed plugin round → refused).
59. **Which AI runs a plugin turn.** The turn uses the same `chooseToolModel` / `toolOrder` (`lib/orbit/tool-route.ts:146,156`), requiring tool-call support (`FOLDER_ACCESS`), with no second list. It is chosen once before any paid call, never swapped across rounds, and refused if it's gone ("That tool isn't available right now.", nothing charged). Proof: `lib/orbit/tool-route.test.ts` and route tests.
60. **Plugins with Python, the folder and search.** A turn may combine plugins with Run Python or the folder. The offered tools are exactly the union of what was chosen, and never `web_search`. The no-room step (`WITHHELD_NOTE`, `tools_withheld`) covers plugins too and names them to the student. Proof: route tests (plugin plus folder → both offered; plugin plus "Search the web" → the server searches once and the AI gets no search tool; no room → no tools, the answer completes).
61. **Voice and plugins.** Voice with a plugin chosen, or in a plugin or app chat, follows 8a's rule: refused with `voice_tools` and a clear on-screen reason, never sent without the tools. Proof: route tests and component test.
62. **Course-only, quiz chats and plugins.** Course-only with a plugin chosen is refused with a clear message (like 8a's `course_only_tools`), or explicitly allowed, decided and tested. Quiz chats don't offer plugins, Add from apps or skills, or the server refuses them (like 8a's `tools_quiz_chat`). Whether skills apply in quiz chats is decided and recorded. Nothing is dropped silently. Proof: route tests.
63. **Continue and Create image.**
    - Continue on a plugin reply is a new turn on the same AI with its own $0.15, as 8a's rule says, and never reopens a waiting reply. Whether it may re-offer the chat's plugins is decided and tested.
    - An image-only chat (9a) is not a plugin or app chat for the sticky or memory rules.
    - Proof: route tests.
64. **Old records still read.** Every saved Orbit reply from PRs 6, 7a, 7b, 8a, 9a and 9b opens and reads the same after 8b. Four-chat replies with plugin activity, Wolfram included (item 20a), also still read. Proof: existing tests unedited, plus the 20a component test.

## Safeguards that apply (AGENTS.md)

| Safeguard | What it means here | Items |
|---|---|---|
| Secrets server-side | Provider keys stay on the server. App sign-ins stay in the student's browser as today. Wolfram's key is no longer read anywhere | 18, 20b, 20c |
| No student content in logs | Nothing from messages, emails, events, files, pages, references, plugin results or skill text in logs or analytics | 21, 30 |
| Ownership and RLS | Every round and route checks the student first; another student's data is refused; plugin data tied to one browser owner (#153) | 29, 31, 43, 58 |
| Reserve → call → reconcile | Every plugin round is a reserved answer round counted in the $0.15 and 8 calls. Wolfram's own reserve and settle path is deleted, and its endpoint refuses before any reservation. Free research plugins reserve nothing | 19, 20b, 46, 58, 60 |
| No silent model substitution | One AI chosen before any paid call, never swapped across rounds; refused if gone | 59 |
| Truthful history and incomplete states | Waiting and partial replies are never shown complete. Shortened plugin results are disclosed. Old Wolfram steps keep their saved label and are not shown as folder steps. Nothing in Orbit claims to watch YouTube | 20a, 23, 32, 40, 64 |
| Consent steps kept | Plugin writes ask; suggest-only for plugins; plugins only when chosen; the memory rule | 16, 18, 26, 39 |
| More than one AI company disclosed | Named before sending; sticky tool path for plugin and app chats | 24, 25 |
| Payments disabled | No billing change; `lib/billing` untouched (D2) | Out of scope |
| Config in `config/` | No price, limit or model ID change. The only `config/economics.ts` change is deleting `wolframRequestMicros` (D1). Any new list in `config/orbit.ts` is additive | D1, 51, 59 |
| Design tokens | `app/globals.css` and `components/brand.tsx` only; 16px minimum; 4.5:1 contrast | 38, 42 |
| Eligibility | Unchanged; every request uses `requireAppUser` | 43 |

## Human review needed

- **HUMAN REVIEW REQUIRED:** paid-call and cost-accounting changes. Plugins become paid tool rounds in Orbit. Expected files:
  - `app/api/orbit/route.ts` and `lib/chat/turn.ts`;
  - `lib/orbit/details.ts` (what a round accepts), `lib/orbit/tool-route.ts` (which paid AI runs) and `lib/orbit/tool-budget.ts`, if touched;
  - `config/orbit.ts`, if touched.

  These count as "anything that makes paid live provider calls" under `docs/code_review.md`.
- **HUMAN REVIEW REQUIRED:** `config/economics.ts`. D1 deletes `wolframRequestMicros`, and nothing else in the file may change.
- **HUMAN REVIEW REQUIRED:** Wolfram's removal from a paid route: `lib/plugins/public.ts`, `lib/plugins/public-tools.ts` and `app/api/plugins/public/route.ts`. The endpoint must refuse before any reservation (item 20b).
- **HUMAN REVIEW REQUIRED:** the Wolfram test deletions and the one audit-test edit (item 20d). The reviewer confirms that each one is only what 20d allows, but a human signs off on removing tests from `main`.
- **HUMAN REVIEW REQUIRED:** privacy of plugins and connected apps: the sticky path, the memory rule (including D5), and `lib/plugins/state.ts`, `lib/plugins/connect.ts` and `lib/browser-data.ts` if touched.
- **HUMAN REVIEW REQUIRED** if the diff touches `lib/billing` (D2), `lib/auth`, `proxy.ts`, `app/login`, `app/signup` or `supabase/migrations`. None is expected; any of them means stop and ask.
- **Production settings:** after merge, Noah removes `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` from production. Agents don't change Vercel.
- **Live paid tests:** not allowed on #146. Noah's production checklist (plan section 13) uses real allowance after merge: a plugin read, a plugin write with its confirmation, and sign-out on a shared browser. The Wolfram row is removed from that checklist.
- **Second-model review** before merge (`docs/DECISIONS.md`, October 19).
- 8b ends with the `needs-human` label and Slack approval. It is never auto-merged.

## Coordination

- **8a (#172) and 8d (#171) are merged.** 8b starts from `main` at `6ad0dc6`.
- **8c** (study modes, memory lookup, retry) also edits `lib/chat/turn.ts`, `app/api/orbit/route.ts`, `components/orbit-chat.tsx` and `components/orbit-tools.tsx`. If the two are built at the same time, keep engine edits apart. Whichever merges second merges `main` in and re-runs every Orbit route test. Neither edits the other's test cases.
- **One gate, one order, one sticky check.** Plugins and app files join the existing gate at the top of `toolTurn`, the one `chooseToolModel` / `toolOrder`, and one sticky query beside (or merged with) `usedFolder`. Rules are not stacked in a second place.
- **`lib/chat/turn.ts`:** each change stays behind `orbit` (`policy.kind === "orbit"`), so the four chats are unchanged apart from Wolfram's removal.
- **Shared test files** (`app/api/orbit/*-route.test.ts`, `components/orbit-*.test.tsx`, `lib/orbit/*.test.ts`): 8b only adds cases there.

## Rounds

| Round | Date | Commit | Verdict | Problems | Checks run |
|---|---|---|---|---|---|
| 0 | 2026-12-22 | (this commit) | Checklist written; no code yet | — | None (documentation only) |
| 1 | 2026-12-22 | `dc69e20` (build `65dd98c`) | CHANGES_REQUESTED; HUMAN REVIEW REQUIRED | 1 blocker, 11 required, 4 suggestions (below) | lint pass, typecheck pass, test fail (1, the tester's), build pass |

### Round 1 (2026-12-22, `dc69e20`)

**Verdict: CHANGES_REQUESTED.** HUMAN REVIEW REQUIRED stays for every item under "Human review needed": `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`, `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, the Wolfram test deletions in `lib/plugins/public.test.ts` and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

**Checks run by the reviewer** (in `/home/user/Orbit-AI-8b` at `dc69e20`, through the safe-env wrapper, `LIVE_MODELS=off`, no paid calls):
- `npm run lint`: exit 0, no output.
- `npm run typecheck`: exit 0.
- `npm test`: exit 1. 229 of 230 files and 2,847 of 2,848 tests pass. The one failure is the tester's `components/orbit-plugins-tester.test.tsx` ("has no form inside the composer form…"), which is meant to fail until finding 1 is fixed.
- `npm run build`: exit 0 ("Compiled successfully").

**Scope.** All 40 files in `git diff --stat origin/main...HEAD` are the change, its tests, or the review, tester, handoff and PR description files. There are no harnesses, screenshots, logs, new dependencies, migrations, YouTube code or 8c code. Nothing under `lib/billing`, `lib/auth`, `proxy.ts`, `app/login`, `app/signup`, `supabase/`, `lib/browser-data.ts`, `docs/CURRENT_STATE.md` or `docs/DECISIONS.md` changed. No closing keywords appear in the PR text, the handoff or the commits. No raw colours and no new `eslint-disable`. No new `console.*` or `trackEvent` lines.

**Wolfram removal (item 20).**
- `config/economics.ts`: only `wolframRequestMicros` is deleted (7 lines). Met.
- `lib/plugins/public.test.ts`: exactly the three Wolfram-only cases are deleted, and every other case is unchanged. The import line gained `isPublicTool` and `PUBLIC_TOOLS`. That is an addition the new 20b case needs (20b asks for `isPublicTool("wolfram_query") === false` in this file), and the PR description lists it, so I accept it. Met.
- `components/plugins-page.plugins-audit.test.tsx`: only the name-list entry, the title and the `:5` comment changed, and a new case was added. Met.
- `lib/orbit/tool-details.test.ts:57` and `lib/chat/tool-loop.test.ts:100-101` are unedited and pass. Every other test change from `main` is additions only. Met.
- `git grep -n -i wolfram` (excluding reviews, handoffs and the audit) shows only:
  - the dated removal notes in the docs;
  - `lib/billing/budget.ts:21` (D2);
  - the two refused-name tests from `main`;
  - the new removal tests;
  - the `folder-activity.tsx` comment;
  - the `wolframalpha.com` answer-check links in `benchmarks/fixtures/*.json`.

  The PR description lists all of them. Met.
- `/api/plugins/public` refuses `wolfram_query` with 400 before anything runs, even with both env vars set, and gives 401 when signed out. GET answers `[]`. Met (route test, and the tester's curl checks).
- Old chats: `FolderActivity` counts only folder tools as "your folder", and the tester opened the seeded Wolfram chats normally. Met. The four-chat route tests for the stale run are missing (finding 10).

**Plugins in rounds (items 16, 58–60).**
- The route checks `plugins`, `mentions` and `appFiles` with pure checks first, before any read, lease, reserve or write (`route.ts:128-130`).
- `toolRound` keeps all of 8a's `checkReply` checks. It adds an exact match between the round's plugins and the saved `details.plugins` (`route.ts:236-238`), which runs again under the lease.
- `parseToolDetails` accepts a waiting call only for a tool of a saved plugin. It requires `plugin` in `tools` exactly when `plugins` is set, and older records still parse.
- Offered tools are `pluginTools(pluginIds)` from the catalog. The model must have `FOLDER_ACCESS` because `chosenTools` includes plugins.
- Results: offered only when chosen, met. Saved plugins equal the body's, met. Never `web_search`, met.
- Marking app files can only make a turn stricter. `appFileChoice` takes a subset of this message's attachments, anything malformed is refused, and Continue with app files is refused. Met.
- `usedApps` is two `.limit(1)` queries filtered by `conversation_id`, `user_id`, `role` and `contains`. It is bounded and owner-scoped, and a failed read refuses with 500. Met.
- The memory rule (`turn.ts:836`) adds `orbit.appFiles || orbitPlugins.length` to 8a's folder rule. `folderChat` also carries the saved plugin and app use. Met.

**Skills (item 21).**
- Plain path: the skill text goes into `leadSystem` only (legacy voting; voters and the specialist don't get it), or into adaptive `constraints`. It is counted in the context preflight.
- Skills are off in quiz chats and quiz starts, on the server and on the screen.
- No skill text reaches a log.
- Met. The decision record is incomplete for voice and Continue (finding 13).

**The chat-app.tsx refactor.** I compared each moved block with `main` line by line:
- `runPluginCall` (`lib/plugins/step.ts`) matches the old loop's action, decline, edit, Connect and result branches, in the same order, with the same strings.
- `mentionAt`, `mentionOptions`, `withoutMention`, `mentionKey`, `MentionMenu` and `MentionChips` (with `touch` off) match the old inline code. That includes which keys call `preventDefault`.
- `appSources(...)` with `youtube: true` lists the same ten sources, hints, setup notes and handlers.

The four chats' behaviour is unchanged, apart from one deliberate `FolderActivity` change (finding 12).

**Ownership and refusals.** Signed out gives 401, and another student's reply or round is refused (route tests and tester). In `toolTurn` and `toolRound`, every plugin check runs before `overRateLimit`, the lease, `reserve` and any write. Met.

#### Findings (most serious first)

Real defects (CHANGES_REQUESTED):
1. `components/orbit-chat.tsx:1500` — **blocker** (tester bug 1). `OrbitAppsPicker`, whose dialogs contain their own `<form>`, is rendered inside the composer `<form>`. Open or Enter in GitHub or Zotero does a native submit and reloads the page, which loses the typed message and adds no file. React warns about this on every load. Done looks like this: the picker (and the chooser) render outside the composer `<form>`, or in a portal; `components/orbit-plugins-tester.test.tsx` passes unedited; and the tester adds a GitHub README to an Orbit message at both sizes. It must then show "One AI reads this", the app-file memory line and a saved `tools: ["app"]` (items 23, 24 and 26 are still not verified).
2. `components/orbit-chat.tsx:1352` and `:74` — required (tester bug 2). The Talk with Orbit reason always uses `VOICE_TOOLS_TEXT` ("Run Python or Folder…"), even when a plugin or a plugin or app chat is the cause. Done looks like this: `voiceButtonState` gets the reason from `ORBIT_PLUGIN_TEXT.voice` when only plugins or apps block voice, and a component test covers it (item 61).
3. `components/orbit-chat.tsx:970` and `:1006` — required (tester bug 3). `openChat` and `newChat` don't clear `pluginsPage`, so the Plugins page stays over the chat the student picked. Done looks like this: picking a chat or New chat closes the page, with a test.
4. `components/orbit-chat.tsx:1401` and `app/chat/chat-app.tsx:1524` — required (tester bug 4). Settings → Plugins & skills leaves the phone drawer open, and focus goes to the account button instead of "Back to chat". Done looks like this: `openPluginsPage` closes the sidebar (as the four chats' `openPlugins` does), focus lands on Back after the Settings dialog closes, and the tester confirms it at 375px (item 22).
5. `components/plugins-page.tsx:489` and `:495` inside Orbit — required (tester bug 5; items 22 and D6). In Orbit the page says "The AI uses it when it helps", but Orbit is suggest-only. YouTube's "Try asking" puts a "Summarize this lecture: https://youtu.be/…" prompt into a new Orbit chat. Done looks like this: with `appName="Orbit"` the copy says Orbit uses a plugin only when chosen, and YouTube's Try asking isn't offered in Orbit (or opens Gemini's chat), with a component test. The four chats' page is unchanged.
6. `components/orbit-chat.tsx:143-145` and `:1201` — required (tester bug 7; item 40). "Using <app>…" names the first plugin of the round for the whole round. Done looks like this: the phase follows the call that is running (for example set from `runToolStep`'s `activity` "running" patch), with a test for a two-plugin round.
7. `components/folder-activity.tsx:232-233` — required (tester bug 8; item 42). Send and Don't send are 36–38px tall. Done looks like this: both are at least 44px (`min-h-11`, like `btn` at `:82`) in Orbit and the four chats, and the card doesn't overlap the composer at 375px. This fixes 8a bug 2 at the same time; if 8a deferred that bug, link the decision instead.
8. `app/api/orbit/route.ts:58` — required, or record a decision (tester bug 6; items 18 and 64). The Orbit GET doesn't return `tool_log`, so a reopened Orbit reply loses "Used GitHub · 1 step". That includes a confirmed Send of an email, so the student can't check later what an app did. This predates 8b (folder steps from 8a too), but 8b makes it cover app writes. Done looks like this: GET selects `tool_log` and the screen shows it read-only, as the four chats do (`app/api/conversations/[id]/route.ts:59`), with a route and component test. Or the feature session records on the issue that this is deferred, and why.
9. `app/api/orbit/plugins-route.test.ts` — required (item 32). There is no test that an over-long plugin result is shortened, with `results_shortened` saved and "Orbit read part of this, not all of it." shown. Done looks like this: a route test feeds a plugin round an over-long result and asserts the notice in the saved `orbit_details`.
10. Tests for the four chats' stale Wolfram state — required (items 20a and 20b). There is no route test that a four-chat run carrying a `wolfram_query` step is refused with no reservation, or that a later four-chat question in a chat with an old Wolfram step offers no `wolfram_query`. Done looks like this: these cases are added beside the existing `/api/chat` route tests, with billing mocked.
11. `app/api/orbit/plugins-route.test.ts` — required (items 41 and 46). There is no plugin-specific out-of-allowance case, where the server refuses before any provider call and the screen shows `TOOL_TEXT.allowance`. Done looks like this: one route case with `reserve` answering `budget` on a plugin turn: 402 or the existing code, no provider call, nothing written as complete.

Suggestions (not blocking on their own, but fix them while you are in these files):

12. `components/folder-activity.tsx:173`. This also changes the four chats: a Python-only run there now reads "Used tools" instead of "Used your folder". That is a correction, but item 44 asks for it to be listed. Add it to the PR description's four-chat notes.
13. Decision record (`docs/ORBIT_TOOLS_PLAN.md` "Where PR 8b differs", and the issue). Skills are not sent on voice turns or on Continue (`orbit-chat.tsx` `skills=…!voice&&!continueReply`, `route.ts` `!voice`). Record both, so the drop isn't silent.
14. Cosmetic leftovers:
    - `components/orbit-chat.tsx:1106`: the comment is duplicated ("…too // #146 PR 8a: …too"), and 8a's comment was removed from `:1105`.
    - `app/api/orbit/route.ts:845`: a blank line inside the `if` condition.
    - `app/chat/chat-app.tsx:142`: an orphaned comment that used to sit above `EMAIL_TOOLS`.
    - `docs/ORBIT_TOOLS_PLAN.md:157`: "The Wolfram text elsewhere in this plan is left for 8b to remove" is now done; mark it.
15. Tester notes to weigh. They are not counted as bugs:
    - "Email my prof…" doesn't match the Gmail rule.
    - Tools → Plugins choices are lost when the student reloads or switches chats. The chat itself stays on one AI.
    - The course-only chat still lets the student choose a plugin, and it is refused only on send.
    - The @mention list has no `aria-activedescendant`. That is the four chats' component, moved unchanged.

    Record a decision for each, or fix it if it is small.

#### Checklist status after round 1

- **Met:** 16, 17 (keyboard; the screen-reader note is finding 15), 19, 20b, 20c, 20d, 21, 25, 29 (shared `useExtensions`; tester checked A then B), 30, 31, 38, 39, 43, 44 (with finding 12), 45, 47 (except the tester's intended failure), 48, 49 (with finding 14), 50, 51, 58, 59, 60, 62, 63.
- **Not met:**
  - 18 (finding 8);
  - 22 (findings 3, 4, 5);
  - 23 (finding 1);
  - 32 (finding 9);
  - 40 (finding 6);
  - 41 and 46 (finding 11);
  - 42 (finding 7);
  - 61 (finding 2);
  - 20a (finding 10, for the route tests; the component test and the tester's check are met).
- **Not verifiable here:**
  - 24 and 26 for app files (blocked by finding 1);
  - the signed-out app message, the Google, Microsoft and Notion pickers, and real research results (no OAuth clients or outbound access in this sandbox);
  - real skill-following and AI-chosen plugin rounds (live models are not allowed on #146).

### Round 2 (2026-12-22, `4f105a6`)

**Verdict: CHANGES_REQUESTED.** No code defects were found. All 15 round 1 findings are fixed or recorded. The only thing still open is evidence: student-tester round 2 has not run yet. The tester report still covers round 1 only, and its 8 bugs are not yet re-tested in a browser. Items 22, 23, 24, 26 and 42 at 375px can only be shown there. Once the tester finishes round 2 with no new bugs, and no code commits have been added since `4f105a6`, the next round can PASS without re-reviewing the code. HUMAN REVIEW REQUIRED stays for every file listed in round 1. The new file in this round is `app/api/orbit/route.ts`, whose GET now returns `tool_log`.

**Checks run by the reviewer** (`LIVE_MODELS=off`, no paid calls, through the safe-env wrapper):
- `npm run lint` in `/home/user/Orbit-AI-8b`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: exit 0, 231 files and 2,872 tests pass. That includes the tester's `components/orbit-plugins-tester.test.tsx`, which is unedited.
- `npm run build`: exit 0 ("Compiled successfully"). It ran in a temporary detached worktree at `4f105a6`, so it would not touch the tester's dev server on port 3048. That worktree has since been removed.
- **Fail-without-fix check.** In that worktree I restored the seven fixed source files from `6bd685e` and kept the new tests. 18 tests then fail: all 16 cases in `components/orbit-plugins-r1.test.tsx`, the two GET `toolLog` route cases, and the tester's nested-form test. The new tests for findings 9, 10 and 11 still pass on the old code. That is expected, because those findings were missing tests for behaviour that already worked, not code bugs.

**Scope.** `git diff --stat 6bd685e..4f105a6` has 13 files: the change, its tests, the handoff, and the PR description. There are no harnesses, screenshots, logs, dependencies or migrations. `app/api/chat/route.test.ts` (a test file from main) has 33 lines added and 0 deleted: one new `describe` block at the end. `app/api/orbit/plugins-route.test.ts` has 59 added and 0 deleted.

**Round 1 findings:**
1. Met. `OrbitPluginChooser` and `OrbitAppsPicker` moved out of the composer `<form>` (`components/orbit-chat.tsx:1658-1659`), and the tester's nested-form test passes unedited. The browser check (a GitHub README added through Add from apps, at both sizes) is still waiting on tester round 2.
2. Met. `voiceButtonState` takes `plugins` and returns `ORBIT_PLUGIN_TEXT.voice` (`orbit-chat.tsx:523-526`). The screen passes `tools: pythonOn||folderOn||folderChat` and `plugins: appsChat||pluginsChosen` (`:1370`). The old `privateChat` was `folderChat||appsChat` (`:955`), so nothing is no longer blocked. Python or the folder keeps 8a's reason when both apply.
3. Met. `openChat`, `newChat` and `openFolder` call `setPluginsPage(null)`.
4. Met in code. `openPluginsPage` closes the drawer and bumps `backFocus` (`:1423`). Confirmation at 375px is waiting on the tester.
5. Met. The `orbit` prop is used only by Orbit (`app/chat/chat-app.tsx:1544`). `ORBIT_PAGE_TEXT.use` gives the suggest-only copy, and `tryAskingShown` hides YouTube's Try asking (`components/plugins-page.tsx:34-37, 505`). The four chats' wording is unchanged, and a test covers it.
6. Met. The phase now follows each `running` activity patch through `callPhase` (`orbit-chat.tsx:158`). After an approval the line returns to the call that is running. A two-plugin test covers it.
7. Met. Send, Don't send, Save draft, confirm, Cancel and Not now are `min-h-11` (`components/folder-activity.tsx:233-234, 266-267, 290`), and the email row wraps. Confirmation at 375px is waiting on the tester.
8. Met. See "tool_log" below.
9. Met. A 125,000-character GitHub result saves `results_shortened` with `plugins: ["github"]`.
10. Met. Two new four-chat cases. A stale `wolfram_query` step gets 400 with no `reserve` call, no provider call and no row change. A chat with an old Wolfram step and a browser that still names `wolfram` gets no `wolfram_query` and no Wolfram system text.
11. Met. A first turn gets 402 `{error:"budget",tool:true}` with no provider call and nothing saved as complete. Round 2 is refused before any provider call.
12. Met. Listed in the PR description under "Small changes the four chats get too".
13. Met. Recorded in `docs/ORBIT_TOOLS_PLAN.md` ("Skills ride the plain path").
14. Met. The duplicate comment, the blank line, the orphaned comment and the ORBIT_TOOLS_PLAN note are all fixed.
15. Met or decided:
    - Course-only now hides Tools → Plugins and the @ list (`pluginsOffered`, `components/orbit-plugins.tsx:97`). Turning course-only on clears chosen plugins and shows `courseOff` (`orbit-chat.tsx:1401-1403`).
    - `aria-activedescendant` was added.
    - Keeping plugin choices only on the screen is recorded as by design.
    - The Gmail wording is recorded as a follow-up.

**What the session asked me to check:**
- **`tool_log` in the GET** (`app/api/orbit/route.ts:58-60, 78`):
  - The messages read only runs after the conversation is loaded with `.eq("user_id", auth.user.id).eq("orbit_mode", true)`, so another student gets 404 (route test). RLS also applies.
  - The server writes `tool_log` itself (`lib/folder/run.ts:51-60` `toolLog`). Its fields are `name`, `label`, `status`, Python `code` (up to 20,000 characters) and `output` (up to 8,000), `links` (only `https://`, through `pluginLinks`), and `contextLimited`.
  - Plugin result text, OAuth tokens, reservation IDs and costs are never stored there.
  - Everything in it is the student's own and was already shown in their browser during the run. The four chats' GET returns the same field (`app/api/conversations/[id]/route.ts:59`).
  - The raw column is removed from the response and renamed `toolLog`, and only replies that have steps carry it. No server-only field leaks. Met.
- **`savedActivity`** (`components/orbit-chat.tsx:111-116`):
  - Only `ok` and `declined` are kept as they are, and anything else becomes `error`. A saved row can't produce `waiting` or `running`, or a Connect, email or action card, because `connect`, `email` and `action` are never copied.
  - Malformed entries are dropped. The test confirms that no "Run again", "Retry", "Connect", "Install", "Send" or "Apply" control renders. Met.
- **`focusAfterDialogClose`** (`components/orbit-plugins.tsx:203-211`):
  - It focuses on the next task, and once more after the first `close` event in the capture phase (`once: true`).
  - It removes the listener after 1 second, and the effect cleanup also removes it when `backFocus` changes or on unmount.
  - The focus target is looked up when it runs. If the page has closed, the lookup finds nothing and nothing happens.
  - It cannot keep stealing focus. The worst case is a different dialog closing within that 1 second, which moves focus to Back once. That is acceptable.
  - The zero-delay focus timers are not cleared by `stop`. They are harmless for the same reason.
- **Changes shared with the four chats:**
  - `components/folder-activity.tsx`: `min-h-11` buttons and a wrapping email row.
  - `components/plugin-mentions.tsx`: an optional `listId` (default `"plugin-mentions"`), option ids and `mentionAria`.
  - `app/chat/chat-app.tsx:1383`: spreads `mentionAria("plugin-mentions", …)` onto the four chats' textarea. The id matches the menu's default, so the four chats keep their keys and markup apart from the added ids and ARIA attributes.
  - All three are listed in the PR description. Correct.

**Suggestions (not blocking):**
- `components/orbit-plugins-r1.test.tsx`: several cases check the source text of `orbit-chat.tsx` (`toContain("setPluginsPage(null)")`, etc.). That is acceptable without a DOM, but those cases will break if the code is reformatted. They should be replaced with behaviour tests if a DOM test setup is added later.
- `app/api/orbit/route.ts:60`: unlike the four chats' GET, this one has no fallback if `tool_log` is missing, so it answers 503. That is fine, because 8a already writes `tool_log` from Orbit (`lib/chat/turn.ts:840`), and a test covers the 503.

**Checklist status after round 2:**
- **Met in code and tests:** every item listed as met in round 1, plus 18, 20a, 32, 40, 41, 46 and 61.
- **Awaiting student-tester round 2** (can only be shown in a browser): 22 (drawer and focus at 375px), 23, 24 and 26 for app files (GitHub README, "One AI reads this", the memory line, saved `tools: ["app"]`), and 42 (the write card at 375px).
- **Not verifiable here, unchanged from round 1:** real Google, Microsoft and Notion sign-ins; live skill-following; live AI-chosen plugin rounds.

HUMAN REVIEW REQUIRED:
- `config/economics.ts`
- `app/api/orbit/route.ts` (now including the GET `tool_log`)
- `lib/chat/turn.ts`
- `lib/orbit/details.ts`
- `lib/orbit/plugins.ts`
- `lib/plugins/public.ts`
- `lib/plugins/public-tools.ts`
- `app/api/plugins/public/route.ts`
- `lib/plugins/state.ts`
- `lib/plugins/connect.ts`
- the Wolfram test deletions in `lib/plugins/public.test.ts`
- the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`

These need Noah or Jake on the needs-human PR and a second-model review before merge.

### Round 3 (December 22, 2026, commit 4f0caa1)

**Verdict: CHANGES_REQUESTED**, with HUMAN REVIEW REQUIRED (unchanged).

Reviewed `git diff c0a87b6..4f0caa1`: tester round 2 (511bfa1) and fix round 2 (4f0caa1).

**Checks run by the reviewer** (through the session's safe-env wrapper, LIVE_MODELS off, no paid call):
- `npm run lint`: clean.
- `npm run typecheck`: pass.
- `npm test`: 232 files, 2,877 tests pass.
- `npm run build`: pass (in a temporary detached worktree at 4f0caa1 outside the repo, removed afterwards).

**Scope.** `git diff --stat c0a87b6..4f0caa1` has 5 files: `components/orbit-chat.tsx` (+24/-2), the new test `components/orbit-scroll-r2.test.tsx`, the handoff, the PR description and the tester report. There are no harnesses, screenshots, logs, dependencies or migrations. The tester's screenshots and seeds stay in the scratchpad. Met.

**R2-1 scroll fix** (`components/orbit-chat.tsx:123-126` `endAfterShrink`, `:943-950` `scroller`, `:1637` the ref):
- *Leak:* none. React 19.2 runs the cleanup that a callback ref returns (`watch.disconnect()`) when the div detaches. `useCallback([])` keeps the ref stable, so re-renders don't attach a second observer. The transcript div sits in the chat branch, so switching to the empty state disconnects it and coming back creates one new observer. Met.
- *Loop:* none. The observer watches the scroll box's own size. Setting `scrollTop` doesn't change `clientHeight`, so it can't re-fire itself. `endAfterShrink` returns null unless the box got shorter. Met.
- *Moving a student who scrolled up:* there are two ways it can.
  - The first is within 1s of Orbit's own `scrollIntoView` (`endScroll`). The `[messages,phase]` effect at `:934-941` already scrolls to the end on every change, whatever the student's position, so this adds no new case of moving someone who scrolled up.
  - The second is within 8px of the end. That is "stay at the end", which is intended.
  - If an activity disclosure is open, the effect returns early and `endScroll` isn't refreshed, so only the 8px rule applies. A student reading an open step who is not at the end isn't moved. Met.
- *Four chats:* `app/chat/chat-app.tsx` and `components/folder-activity.tsx` are unchanged in this diff, and the test asserts `folder-activity.tsx` has no `endAfterShrink`. Met.
- *Proof:* the unit tests use the tester's 375×812 numbers. The updater reports a browser check, but the tester hasn't re-checked it yet. Item 42 (the write card at 375px) stays **awaiting tester round 3**.

**The updater's Haiku finding.** Every tool record ever written includes `demo`:
- `orbit-tools-v1` details have one writer, `orbitDetails` in `lib/chat/turn.ts:719-725`, and it always sets `demo: !live`.
- I checked that line at PR 6 (`bca4d7e`), 9a (`b545079`), 7a (`25fa649`), 7b (`a6c0004`) and 9b (`824c0d8`), and on the `8a`, `8c` and `8d` branches. Every one writes `demo`. `parseToolDetails` has required `typeof r.demo === "boolean"` since PR 6.
- The adaptive route writes `orbit-adaptive-v1` records, which can't name `plugin` or `app`.
- No migration or backfill writes `orbit_details`.
- So the tester's seed row (hand-written without `demo`) is the only way a reply could lack it. That part of the updater's conclusion holds.

The question underneath is still open: what does the gate do with a reply it can't parse? It fails open, and real replies can stop parsing. That is finding 1.

**Findings (real defects):**

1. `app/api/orbit/route.ts:425-431` — `usedApps` finds the rows with `contains("orbit_details",{tools:[kind]})`, as the plan said, but then decides through the strict `readOrbitDetails` parse. A plugin or app reply that doesn't parse counts as "not used", so the gates fail open:
   - voice is no longer refused (`:732`, the 409 `voice_tools`);
   - the chat drops off the sticky one-AI path (`:694`);
   - a round loses the `folderChat` memory rule (`:891`, `:918`), and so does a turn (`:729`, `:815`), so memories can be saved from a plugin chat;
   - the GET reports `usedApps:false` (`:73`, `:82`).

   Real replies can stop parsing without any bad data. `lib/orbit/details.ts:57-59, 69` rejects a record whose `plugins` names an id that is no longer in the catalog, or a plugin that no longer has tools. This PR just removed Wolfram this way, and any later catalog removal would silently reopen voice and memory for every chat that used that plugin. A future `ORBIT_TOOLS.version`, a `TOOL_KINDS` or `TOOL_NOTICES` entry being retired, or a lower `ADAPTIVE_ORBIT.maxCalls` (`:73-80`) would do the same. On top of that, `.limit(1)` has no `order`, so a single unparseable row can hide a valid one.

   Done looks like this:
   - `usedApps` returns true when either `contains` query returns a row, without parsing it (fail closed). The parse may stay for display only.
   - A route test covers it: a saved reply with `tools:["plugin"]` and an unlisted plugin id (for example `"wolfram"`), or without `demo`. Voice then gets 409 `voice_tools`, the turn goes through the tool path with `folderChat`, and the GET says `usedApps:true`.
   - The same applies to `usedFolder` (`:412-419`, from 8a), which parses the same way. Fix it in the same change, because it is the same gate and a two-line change. Otherwise record it as a follow-up in the handoff.
   - The reader list at `:581-583` already uses the raw `contains` rows to find where to start, so it needs no change.

**Suggestions (not blocking):**
- `components/orbit-chat.tsx:101-102` (`usedApps` on the screen) also parses. The server is the authority, so this only affects what the screen shows. It could also count a reply as an app chat when its raw `tools` holds `plugin` or `app`, but the GET's `usedApps` already covers reopened chats once finding 1 is fixed.
- `components/orbit-scroll-r2.test.tsx:26-30` checks the source text, like round 2's note. Replace it with a behaviour test if a DOM setup arrives.

**Student tester:** round 2 found one minor bug (R2-1). It is fixed in code but not yet re-checked in a browser. No other open bugs.

**Checklist status after round 3:**
- Unchanged from round 2, except that 23, 24 and 26 for app files are now **met** (tester round 2: GitHub README, "One AI reads this", the memory line, saved `tools:["app"]`, voice 409), and so is 22 (drawer and focus at 375px).
- 42 is awaiting tester round 3.
- Items that depend on the plugin and app gates (voice refused, one AI, no memories) are met for parseable replies but **not met** for unparseable ones until finding 1 is fixed.

HUMAN REVIEW REQUIRED (unchanged from round 2): `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`, `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`. Noah or Jake on the needs-human PR, plus a second-model review before merge.

---

### Round 4: 2026-12-22, commit 21d8c95

**Verdict: HUMAN REVIEW REQUIRED.** No code changes are requested. The code is clean. PASS is held back only until the student-tester's round 4 re-checks R3-1 (and item 42) in a browser.

Reviewed `git diff 3cf6671..21d8c95`: tester round 3 (be8c6a3) and fix round 3 (21d8c95).

**Checks run by the reviewer** (through the session's safe-env wrapper, LIVE_MODELS off, no paid call):
- `npm run lint`: clean.
- `npm run typecheck`: pass.
- `npm test`: 233 files, 2,882 tests pass.
- `npm run build`: pass. It ran in a temporary detached worktree at 21d8c95 outside the repo, with a hard-linked copy of `node_modules`, because Turbopack rejects a symlinked one. The worktree was removed afterwards.
- Fail-without-fix: in that worktree I restored `app/api/orbit/route.ts` and `components/orbit-chat.tsx` from 3cf6671. Both new route cases and the extended screen case in `components/orbit-plugins.test.tsx` then fail (3 failed, 59 passed). With the fix they pass.

**Scope.** `git diff --stat 3cf6671..21d8c95` has 10 files:
- `app/api/orbit/route.ts`, `components/folder-activity.tsx` and `components/orbit-chat.tsx`;
- the tests `app/api/orbit/plugins-route.test.ts`, the new `components/orbit-email-r3.test.tsx`, `components/orbit-plugins.test.tsx` and `components/orbit-plugins-r1.test.tsx`;
- the handoff, the PR description and the tester report.

`components/orbit-plugins-r1.test.tsx` is not on `main` (`git cat-file -e main:…` fails). It was added in this PR by 4f105a6, so no test from `main` was edited. There are no harnesses, screenshots, logs, dependencies or migrations. Met.

**Finding 1 (round 3), `usedApps` and `usedFolder` fail closed** (`app/api/orbit/route.ts:412-434`): **met.**
- Both `contains` queries now `select("id")` with `.limit(1)`, and return true when any row comes back. There is no strict parse any more. `usedFolder` previously had no limit.
- A failed read still returns `"load_failed"`. The existing test "refuses the turn when the plugin check can't be read" (`plugins-route.test.ts:278-284`) still gives 500 `load_failed`.
- The callers are unchanged and all still use both results:
  - GET at `:70-74` (500 on failure, then `usedFolder`/`usedApps` in the JSON at `:82`);
  - the sticky one-AI path at `:688-697`;
  - the turn's `folderChat`, the memory rule and voice 409 at `:730-735`;
  - rounds at `:894-895`.
- No change for valid rows. The `.eq("role","assistant")` and `contains({tools:[kind]})` filters already meant that `tools` names the kind. Any row the old parse accepted is still found. The only rows that now change result are rows that contain the kind but don't parse, and those are meant to change (fail closed). The writers that could add a `tools` array are tool records, written by the server (`lib/chat/turn.ts`). Adaptive records don't name `folder`, `plugin` or `app`. If a stray row ever matched, the chat would only get stricter (one AI, no voice, no memory).
- The reader-list query at `:581-600` is unchanged and still parses for its own purpose. That is correct.
- The new tests cover voice 409, one AI on the tool path, no memory and the GET flag. Their inputs are an unlisted `wolfram` plugin and a folder row without `demo`. They fail without the fix (above).

**The screen's `usedApps`** (`components/orbit-chat.tsx:100-110`): met. It checks the raw `tools` array on assistant rows only and ignores null or non-array `tools`. Tests cover the unlisted plugin, `tools:["app"]` only, a user row, null details and a string `tools`. The GET returns `orbit_details` through `readOrbitDetails` (`route.ts:78`), so a reopened chat's unparseable row arrives as null. The server's `usedApps` flag covers that case through `appsChatFromLoad`. The screen's `usedFolder` (8a, `:92-93`) still parses, but `folderChatFromLoad` uses the server flag the same way. That is acceptable.

**R3-1, "Send to <recipient>"** (`components/folder-activity.tsx:204-213, 243-244`):
- *Recipient shown = recipient sent:* met. The label comes from the live `f.to`. Confirm sends `{...f}` whenever any field differs from `a.email`, and otherwise sends `a.email`, which then equals `f`. So after editing To, or after editing it back, the button names exactly the To value that is sent. Gmail (`lib/connectors/mail-calendar.ts` `prepareEmail`) and Outlook (`lib/connectors/microsoft-actions.ts` `recipients`) both parse that same string. A display-name form like `Prof <a@x>` is shown in full and sent to `a@x`, which is the same recipient. An invalid address is refused with an error and never sent somewhere else. When a reply has an empty To, the button says plain "Send":
  - Outlook then replies to the original sender;
  - Gmail refuses ("Who should it go to?").
  
  Neither case names a wrong address.
- *44px:* `min-h-11` is kept. The test asserts it, and Don't send is unchanged.
- *Wrapping:* `min-w-0 max-w-full wrap-anywhere` (the Tailwind 4 utility already used by `USER_BUBBLE_CLASS`) with `rounded-3xl text-left`. A long address breaks inside the button instead of widening the card. The updater's browser note says a 51-character address takes 3 lines (84px) at 375px. The tester hasn't confirmed that yet.
- *Contrast:* unchanged tokens (`bg-brand`, `text-on-brand`, the existing `disabled:opacity-50`). No raw colours.
- *Four chats:* the same shared card, so they also show "Send to …". No test from `main` asserts the old text (the full suite passes), and the PR description and handoff say so.

**Suggestions (not blocking):**
- `components/folder-activity.tsx:210-212`: the button names only To. When Cc is filled in, those people get the email too, but the Cc row can also be off screen on a short phone. Consider "Send to X (+N cc)" or similar in a later round. This is not required for R3-1, which was about To.
- `components/orbit-scroll-r2.test.tsx:26-30` is still a source-text test (carried over).

**Student tester:** round 3 found one minor bug, R3-1. It is fixed in code at 21d8c95 but not yet re-checked in a browser. The tester's "noticed, not counted" note about streaming scrolling the transcript back to the end comes from an older `[messages,phase]` effect, not this PR. No other open bugs.

**Checklist status after round 4:**
- The plugin and app gates (voice refused, one AI, no memories) are now **met** for unparseable replies too.
- Item 42 (the write card at 375px, 44px targets, contrast) is **awaiting tester round 4**: R3-1 at 375×667 and at 375×812 with a long body, light and dark, and the four chats' card.
- Everything else is unchanged from round 3.

**Next action:** student-tester round 4 on 21d8c95. If it finds no open bugs, the reviewer can give PASS (with HUMAN REVIEW REQUIRED kept).

HUMAN REVIEW REQUIRED (unchanged, plus this round's gate change):
- `config/economics.ts`, `app/api/orbit/route.ts` (including fix round 3's change to 8a's `usedFolder`), `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`;
- `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`;
- the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model review is needed before merge.

### Round 5 — 2026-12-22 — commit 011e9d8 — PASS (HUMAN REVIEW REQUIRED kept)

Reviewed `git diff 6d04562..011e9d8`. It touches one file, `docs/reviews/feature-146-orbit-only-8b-tester.md` (79 lines added, the tester's round 4 report). No app code, test, config or migration changed since round 4, so round 4's lint, typecheck and build results still apply to this code.

**Checks run by the reviewer** (through the session's safe-env wrapper, LIVE_MODELS off, no paid call):
- `npm test`: 233 files, 2,882 tests pass.
- Lint, typecheck and build were not re-run: no code changed since round 4, where all three passed at 21d8c95 (the code at 011e9d8 is identical).

**Scope.** Only the tester report changed. Met.

**Student tester round 4 (on 21d8c95):**
- R3-1 is fixed. "Send to …" names the To that is actually sent (Gmail request checked with a browser stub), in Orbit and the four chats, at 375×667, 375×812 and 1280×800, light and dark. It updates as To changes, the button stays at least 44px, wraps long addresses without sideways scroll, follows keyboard order and has 6.0:1 and 7.5:1 contrast.
- The privacy gates fail closed in the browser: a plugin chat whose saved reply doesn't parse, and a folder chat without `demo`, both get voice refused, one AI and the no-memory line.
- The regression pass (Add from apps, Plugins page closing, isolation with student B, Wolfram refused, signed out) passes.
- R4-1 (minor) is already on `main` from 8a and is not from this PR. Nothing is sent wrongly, and the student is told. The session made it a follow-up.

**Checklist status:** item 42 (the write card at 375px, 44px targets, contrast) is now **met** by tester round 4. Every other item is as in round 4: met, or not verifiable here for the reasons given in earlier rounds (live memory behaviour, real Gmail and Google sign-in, a real phone keyboard). No blocking items are open.

**Follow-ups (not blocking, for later PRs):**
1. R4-1: `components/folder-activity.tsx:243` and `lib/connectors/mail-calendar.ts:176`. A Gmail reply card with an empty To shows an enabled "Send" that then fails with "Who should it go to?". Done looks like: either the card fills in the person being replied to and Send names them, or Send stays disabled until there's an address. Already on `main` from 8a.
2. Naming Cc recipients on Send: `components/folder-activity.tsx:210-212` names only To. Consider "Send to X (+N cc)" so a student on a short phone, where the Cc row can be off screen, knows who else gets it.
3. An `orbit_details`-unparseable reply reaches the screen as null on reopen (GET returns it through `readOrbitDetails`, `app/api/orbit/route.ts:78`). The server's `usedApps` and `usedFolder` flags keep the gates closed, but the saved details for that reply are not shown.
4. The history read failure in the four chats is not mentioned in the review, the tester report or the handoff, so no follow-up is recorded for it from this PR.
5. Carried over: `components/orbit-scroll-r2.test.tsx:26-30` is a source-text test.

**Next action:** updater runs the final checks, updates the handoff and PR description, and opens the PR with the `needs-human` label and no auto-merge.

HUMAN REVIEW REQUIRED (unchanged):
- `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`;
- `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`;
- the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model review is needed before merge. This PASS does not replace that review.

### Round 6 — 2026-12-22 — commit aef29e7 — CHANGES_REQUESTED (HUMAN REVIEW REQUIRED kept)

Reviewed `git diff 0b5e3b1..aef29e7`, fix round 4 for the second-model review. Changed files: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `components/orbit-chat.tsx`, the tests `app/api/orbit/plugins-route.test.ts` (added in this PR) and `components/orbit-plugins-r4.test.tsx` (new), the handoff and the PR description. No harnesses, screenshots, logs, dependencies or migrations. No test from `main` is edited in this round.

**Checks run by the reviewer** at aef29e7, in a temporary detached worktree outside the repo (since removed), through the session's safe-env wrapper with LIVE_MODELS off and no paid calls:
- `npm run lint`: passes (exit 0).
- `npm run typecheck`: passes (exit 0).
- `npm test`: 234 files and 2,890 tests pass.
- `npm run build`: passes ("Compiled successfully").

**Do the new tests fail without the fixes?** Each fix was removed on its own in the temporary worktree, and the two new test files were run each time:

| Fix removed | Result |
|---|---|
| the `keepKinds` loop | "problem 1" fails |
| the question's marker | "problem 2: refused after its question is saved" fails |
| the unlink | "problem 2: … unlinked again" fails |
| the `skills_too_long` check | "problem 3" fails |
| `usedApps` counting question rows | "problem 2: refused after its question is saved" fails |
| the screen's `setSavedAppsChat` on meta | "problem 1: an accepted send …" fails |

With every fix in place, all 50 tests pass. Met.

**Problem 1, `keepKinds`** (`app/api/orbit/route.ts:926, 936-938`; `lib/chat/turn.ts:92, 733, 852`): **met.**
- `keepKinds` is taken from `recheck`, the details read again under the lease. It keeps only `app`, `plugin` and `folder` from them. `turn.ts:733` adds each one missing from `orbitKinds`, without duplicates. So a round's saved `tools` always include every privacy kind of the saved reply.
- The parser's rules still hold:
  - `folder`: `checkReply` already requires the folder to be present exactly when saved `folder` is.
  - `plugin`: it requires `plugins` to be non-empty. `checkReply` already refuses a saved plugin list that no longer parses, so `orbitPlugins` is non-empty whenever `plugin` is kept.
  - Kinds stay unique and are at most `TOOL_KINDS.length`.
- Memory is off: `turn.ts:852` adds `orbit.keepKinds?.length`. The memory rule was already closed through `folderChat` from `usedApps`/`usedFolder`, so this second guard isn't covered by its own test. That is acceptable.
- A round with no privacy kinds spreads nothing (`...(keepKinds.length ? … : {})`), and the loop doesn't run. Nothing changes for those rounds.

**Problem 2, the question's `APP_FILES_MARKER`** (`lib/chat/turn.ts:100, 253`; `app/api/orbit/route.ts:442`): **met.**
- Every query that reads `orbit_details` was found (repo-wide grep; no message query uses `select("*")`, and no SQL constraint or view uses the column):
  - GET `route.ts:60/78`: `readOrbitDetails` returns null for the marker, because it has no `version`. The test asserts this.
  - Continue-reply `route.ts:753` and the round's `checkReply` at `:875`: both read the newest row and need valid tool details (and `role === "assistant"` for rounds). The marker parses as null, so they refuse, as they did before.
  - Readers list `route.ts:592-606`: the folder, plugin and app starts are assistant-only, and the tool replies need `version`. The question row already starts the list through `fileRow`, because it has attachments. Unchanged.
  - The screen `orbit-chat.tsx:92-112, 1022`: assistant rows only, or parsed.
  - History building (`route.ts:179`, `turn.ts`), retry target, quiz, summary, analytics and the four chats: none of them select `orbit_details`.
- Owner-scoped and bounded: the insert sets `user_id`. `usedApps` filters `conversation_id` and `user_id`, adds `user` to the roles only for `app`, and uses `.limit(1)`. The marker is a fixed, frozen object.

**Problem 2, the unlink on `attachment_unavailable`** (`lib/chat/turn.ts:215`): **safe.**
- `linked` holds only the files this turn moved from unused (`project_id` and `conversation_id` null, `:203-205`), so files the chat already had from earlier turns are never in it.
- The update also filters `.eq("conversation_id", conversation.id).eq("user_id", user.id)`. It only undoes this turn's own link.
- Nothing is saved or charged before it. There is no return between `:216` and the question insert at `:253`, so every later refusal leaves the marker.

**Problem 1, the screen's `savedAppsChat`** (`components/orbit-chat.tsx:1205`): **met.**
- It is set to the conversation id from this turn's accepted meta, and only when this send carried `appFiles` or `plugins` (locals from `:1187-1188`).
- `appsChat` (`:983`) compares it with `active`. Opening another chat resets it (`:1022`), and a new chat has a different id, so it can't leak across chats.
- At worst it makes the screen stricter, never looser.

**Problem 3, `skills_too_long`** (`app/api/orbit/route.ts:204-224`):
- *It refuses before saving or charging:* met. It runs before the message insert (`:213`) and before any reservation, and it releases the lease. The only earlier writes are the existing conversation create and the course-only setting, as for every other early refusal in this route.
- *`leadSystemFor` gives the same prompt:* met. A script compared the old `leadSystem` template with `leadSystemFor`, substituting `skills` for `skillText` and `notice` for `contextNotice`. They are identical. `quizInstructions` only moved up; its inputs are the same.
- *It doesn't refuse turns that would have fit:* **not met** (finding R6-1).

**Problems (most serious first):**

R6-1 (real defect): `app/api/orbit/route.ts:210`.
- **What is wrong.** The check always measures the lead prompt with `OMITTED_NOTICE`, about 23 tokens. The real preflight (`:262`, checking every candidate and both Google cases, the same as this check) uses `contextNotice`, which is `""` in a chat with no omitted history, such as a new chat. A turn inside that margin is refused with `skills_too_long` even though it fits.
- **Measured.** At the 12-skill, 16,000-character limit on a new chat:
  - aef29e7 answers questions of up to 141 characters and refuses 142 to 234 characters with `skills_too_long`;
  - with the check removed, or measured with an empty notice, the same route answers up to 234 characters, and only then gives `context_too_large`.
- **What done looks like.**
  - Measure with the notice the shortest possible history would get, for example `(previous?.length??0)>=ORBIT.contextRows?OMITTED_NOTICE:""`. With fewer rows the notice can be empty, and the real prompt is never shorter than that, so the check stays a lower bound and never refuses a turn that fits.
  - Add a test that, on a new chat at the skill limits, the largest question the route answers with the check removed is still answered (not 413). For example, find that largest length the same way as "problem 3", or assert directly that a question just under the threshold answers.

**Suggestions (not blocking):**
- `lib/chat/turn.ts:852`: the `orbit.keepKinds?.length` memory guard has no test of its own, because `folderChat` already covers it. A round test with `folderChat` false would pin it down.
- `components/orbit-plugins-r4.test.tsx:11-14` is a source-text regex test. It is brittle to formatting; a behaviour test would be better when a DOM harness exists.

**Student tester:** round 5 on this commit is still pending. No open bugs from round 4.

**Checklist status:** the privacy gates (one AI, voice refused, no memories) are now met through tool rounds and through turns refused after the question is saved. The legacy-voting skills item is not met until R6-1 is fixed. Every other item is unchanged from round 5.

**Next action:** updater fixes R6-1 with a test. Then student-tester round 5, then reviewer round 7.

HUMAN REVIEW REQUIRED (unchanged):
- `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`;
- `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`;
- the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model review is needed before merge.

### Round 7 — 2026-12-22 — commit 1046b73 — PASS (HUMAN REVIEW REQUIRED kept; student-tester re-check of R5-1 and R5-2 pending)

Reviewed `git diff 581e430..1046b73`: tester round 5 (`1d75c45`) and fix round 5 (`1046b73`).

**Scope:** 7 files, all allowed: `app/api/orbit/route.ts`, `components/orbit-chat.tsx`, their tests (`app/api/orbit/plugins-route.test.ts`, new `components/orbit-plugins-r5.test.tsx`), and the handoff, PR description and tester report. No harnesses, screenshots, logs, dependencies or refactors.

**R6-1, `shortestNotice`** (`app/api/orbit/route.ts:214-220`): **met.**
- The real notice (`:230`) is `OMITTED_NOTICE` when `ctx.dropped || previous.length >= ORBIT.contextRows`. The check uses `OMITTED_NOTICE` only when `previous.length >= ORBIT.contextRows`, so the real notice is never shorter than the check's.
- The check's history is just `[{user, content}]`. The real preflight measures `ctx.turns`, and `buildContext` always keeps the newest user message (`lib/chat/context.ts:13-28`; `buildEconomicContext` only shifts when more than one turn is kept), with the same content. `orbitInputTokens` is a sum, so the real input is at least the check's input.
- Summary, label and both Google cases match the real preflight (`:269-272`). So the check is a true lower bound and can't refuse a turn the real preflight would answer.
- Mutation: with `shortestNotice` set back to `OMITTED_NOTICE`, the new R6-1 test fails (230 characters was refused). It passes on 1046b73.

**R5-1, `refuse(res)`** (`app/api/orbit/route.ts:169-173`, `:175-223`): **met.**
- *Only a chat this request created:* `createdChat` is `null` whenever `body.conversationId` is set. That path loaded the chat by id, owner and `orbit_mode`, or already returned. Mutation: deleting in every case fails 6 existing quiz-launch tests, so the guard is covered.
- *Owner-scoped:* `.eq("id", createdChat).eq("user_id", user.id)`, on the student's own RLS client (policy "own conversations", for all).
- *Nothing references it yet.* Every `refuse` call is before the question insert (`:222`); that insert's own failure also goes through `refuse`. Files are linked only at `:395`, after the answer starts. `files.conversation_id` is `on delete cascade`, so this order matters, and it holds. No reply row exists before `:360`. No ledger, usage or analytics row exists before a reservation; those columns are `on delete set null` anyway. Memories cascade, and none exist. `project_id` and `section_folder_id` are columns of the chat itself. The only conversation trigger (`group_course_conversation`) is before insert/update. The turn lease (`orbit_turn_leases`) is per user, not per chat.
- *Writes before the refusal:* `claimStudyStart` and the course-only update only touch the chat row itself, which the delete removes. On a new chat, `loadStudyInstructions` returns null (it isn't a quiz), so `claimStudyStart` is never reached there. `conversationScope`, `courseContext` and `loadPersonal` only read.
- *Lease:* `release()` runs after the delete on every `refuse` path.
- *If the delete fails:* the error is ignored, the lease is still released, and the original refusal is returned. The chat is left empty, as before this fix. Nothing is charged or exposed. Acceptable.
- *Unexpected exceptions* between create and save (for example a throw in `courseContext` or `loadPersonal`): the outer `catch` (`:413-416`) releases and returns `orbit_failed`, but doesn't delete the new chat. This is pre-existing, harmless (empty and owner-only), and outside R5-1's reported case. It is a suggestion, not blocking.
- Tests: the tester's R5-1 test is unedited (`git diff 1d75c45 1046b73` only adds the two tests above it). With the delete disabled, it, the new `invalid_quiz` test and the R6-1 test's "no chat left" half all fail.

**R5-2, `appsChatAfterRefusal`** (`components/orbit-chat.tsx:113-121`, `:1252`, `:479-482`, `:1201`): **met.**
- Server side (`lib/chat/turn.ts`): every Orbit refusal that carries `conversationId` comes after the question insert at `:253`, which saves `APP_FILES_MARKER` when `orbit.appFiles` is set. The one exception is `attachment_unavailable` (`:216`), which comes before the insert and unlinks this turn's app files. The insert's own failure (`dbError`) carries no `conversationId`. The Orbit wrapper adds `tool: true` to every refusal (`app/api/orbit/route.ts:848-849`). The `run` and `retry` paths don't save a question, but this wrapper always sends `retry: false`, and Continue with `appFiles` is refused at `:699` without a `conversationId`.
- The client helper requires `tool`, `appFiles > 0`, a string `conversationId` and not `attachment_unavailable`, which is exactly the set above. Where it differs (a refusal with no `conversationId`), it is only less strict on the screen; the server still refuses voice and memory from the saved marker.
- `:1252` sets `savedAppsChat`. `:1249` sets `active` for a new chat (app files are in `sentFiles`), so `appsChat` turns on for that chat. `voiceRefusal` (`:1201`) passes `appsChat && !folderChat`, so the folder text from 8a still applies to folder chats.
- Mutations: dropping the `attachment_unavailable` exclusion, and dropping the `voice_tools` and `appsChat` line in `voiceErrorText`, each fail a test in `components/orbit-plugins-r5.test.tsx`.

**Problems:** none blocking.

**Suggestions (not blocking):**
- `app/api/orbit/route.ts:413-416`: the outer `catch` could also delete `createdChat`. That would close the unexpected-exception gap, though `createdChat` would need hoisting.
- Carried over from round 6: a dedicated test for the `orbit.keepKinds?.length` memory guard (`lib/chat/turn.ts:852`), and replacing the source-text regex test in `components/orbit-plugins-r4.test.tsx`.

**Checks run** (through `safe-env.sh`, `LIVE_MODELS=off`, no paid calls):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 235 files, 2,897 tests passed.
- `npm run build`: exit 0 ("Compiled successfully"). Run in a temporary detached worktree of 1046b73 outside the repository, then removed.
- Mutation runs of `plugins-route.test.ts` and `orbit-plugins-r5.test.tsx` (54 tests) in that worktree, as above. The baseline passed 54 of 54.

**Student tester:** round 5 reported R5-1 and R5-2 (both minor). Both are fixed in code and covered by tests. The tester hasn't re-checked them on phone (375×812) or desktop (1280×800) at this commit. **Only that tester re-check is pending.** If it finds a new bug, this PASS is withdrawn.

**Checklist status:** every item is met, including the legacy-voting skills item (R6-1). The R5-1 and R5-2 screen behaviour still needs the tester re-check above.

**Next action:** student-tester re-checks R5-1 (no empty chat after a refused first send, at 375 and 1280) and R5-2 (voice off right after a refused app send, without reopening). If clean, the updater runs the final checks and opens the PR with the `needs-human` label.

HUMAN REVIEW REQUIRED (unchanged):
- `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`;
- `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`;
- the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model review is needed before merge.

### Round 8 — 2026-12-22 — commit b9f8c8c — PASS (HUMAN REVIEW REQUIRED kept)

Reviewed `git diff e8e8d4d..b9f8c8c`: tester round 6 (`3052bf4`) and fix round 6 (`b9f8c8c`), which closes the two gaps from the second-model re-check.

**Scope:** 6 files, all allowed: `lib/chat/turn.ts`, `app/api/orbit/route.ts`, their test (`app/api/orbit/plugins-route.test.ts`, new on this branch), and the handoff, PR description and tester report. No harnesses, screenshots, logs, dependencies or refactors. Against `origin/main` the branch is still the 46 files from earlier rounds. (The local `main` ref is stale, so `origin/main` was used.)

**No test from main edited in this round:** the only test file changed is `app/api/orbit/plugins-route.test.ts`, which isn't on `origin/main`, and the round deletes no lines from it. Fix round 6 only adds a new `describe` after the tester's test (`git diff 3052bf4 b9f8c8c` deletes no lines). The earlier main-test edits are unchanged and still listed for human review below.

**`unlinkAppFiles`** (`lib/chat/turn.ts:203-212`, called at `:220`, `:222` and `:264`): **met.**
- *Only what this request linked:* `justLinked = linked` is set right after the linking update. `linked` is the select of files with `conversation_id is null` (and no project), so a file the chat already had is never in it. The unlink also requires `conversation_id = conversation.id` and `user_id = user.id`, on the student's own RLS client (policy "own files", for all).
- *Only for app turns:* it does nothing unless `orbit.appFiles` is set and something was linked. Plain uploads on the same app turn are unlinked too, which puts them back to unused. That's harmless.
- *Every refusal between linking and the question save:* there are three. They are the ownership re-read error (`:220`), `attachment_unavailable` (`:222`) and the question insert failure (`:264`). Nothing else returns between `:213` and `:264`.
- *A failed unlink:* a Supabase error result doesn't throw, and a thrown error is caught. Either way the original refusal is returned.
- Mutations, each run in a temporary worktree of b9f8c8c:
  - dropping the call at `:220` fails the load_failed test;
  - dropping the call at `:264` fails the save_failed test;
  - unlinking every `attachmentIds` entry instead of `justLinked` fails the save_failed test, because the earlier file `c` is unlinked;
  - letting the unlink throw escape fails the "unlink fails too: true" case.

  The `user_id` and `conversation_id` filters can't be told apart by the one-user fake. They were checked by reading the code.

**Quiz chat refusal for appFiles** (`app/api/orbit/route.ts:749-753`): **met.** Between the start of `toolTurn` and this line, everything is validation or a read (the owned-chat select). The lease is claimed at `:821`, after this line, and reservations come later still. The test asserts 400 `tools_quiz_chat`, `claims() === 0`, no messages, the file not linked and no charge. Mutation: dropping `|| appFiles.length` fails it.

**The tester's new test** (`plugins-route.test.ts`, "tester round 6"): **sound.**
- It sweeps first messages of 200 to 6,000 characters in steps of 100, with four 4,000-character skills. It asserts that each length is either a 413 `skills_too_long` that leaves no chat, or an answer that finishes with no `context_too_large`.
- It isn't vacuous: instrumented, 37 lengths were answered (200 to 3,800) and 3,900 and up were refused. That matches the tester's API results.
- Mutation: loosening the up-front check at `:219` (`<= ORBIT.inputTokens * 2`) makes it fail at 3,900 characters. It guards the opposite direction to the R6-1 test.

**Problems:** none blocking.

**Suggestions (not blocking):**
- `lib/chat/turn.ts:209`: if the unlink itself fails, the files stay linked with no app marker. That needs two database failures in one turn, and the test documents it (`unlinkFails: true`). A later retry could still clean it up. It's acceptable as is.
- Carried over: the outer `catch` at `app/api/orbit/route.ts` could also delete `createdChat`; a dedicated test for the `orbit.keepKinds?.length` memory guard; replacing the source-text regex test in `components/orbit-plugins-r4.test.tsx`.

**Checks run** (through `safe-env.sh`, `LIVE_MODELS=off`, no paid calls):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 235 files, 2,902 tests passed.
- `npm run build`: exit 0 ("Compiled successfully"). Run in a temporary detached worktree of b9f8c8c outside the repository, then removed. The first try failed only because Turbopack rejects a symlinked `node_modules`, so it was rerun with a copy.
- Mutation runs of `plugins-route.test.ts` as above. The baseline passed 55 of 55.

**Student tester:** round 6 (at 1046b73) found no bugs. It covered R5-1 and R5-2 at 375×812 and 1280×800, light and dark, plus isolation (student B with A's IDs gets 404), signed-out access (401) and a regression run. The round-6 server fixes have no screen change. They are covered by route tests, and the tester hasn't re-run at b9f8c8c. Seen in passing and not from this PR: Escape doesn't close the sidebar drawer at 375.

**Checklist status:** every item is met.

**Next action:** the updater runs the final checks, writes the handoff and opens the PR with the `needs-human` label (no auto-merge). Then comes a second-model review and Noah or Jake's approval.

HUMAN REVIEW REQUIRED:
- `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`;
- `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`;
- the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model review is needed before merge.

### Round 9 — 2026-12-22 — commit 5a4a26e — CHANGES_REQUESTED (HUMAN REVIEW REQUIRED kept)

Reviewed the merge of `origin/main` `f54b7bd` (PR 8c, #174) into this branch: merge commit `46dc127` (parents `19e1393` and `f54b7bd`), checked with `git show --remerge-diff 46dc127`, and the follow-up commit (`git diff 46dc127 5a4a26e`).

**Scope:** `origin/main` is now the merge base (`f54b7bd`). Against it, the branch is the 46 files from earlier rounds plus `lib/orbit/retry-target.ts` (the follow-up's fix). The follow-up touches 7 files: the route, `retry-target.ts`, `orbit-chat.tsx`, the test file, `docs/ORBIT_MODE.md`, the handoff and the PR description. All of them are allowed. No harnesses, screenshots, logs, dependencies or refactors.

**No test from main edited:** none of 8c's test files show up in `git diff origin/main...HEAD`. That covers `retry-route`, `study-memory-route`, `course-only-route`, `python-folder-route`, `retry`, `orbit-edit-restore`, `orbit-study-retry` and `orbit-study-tester`. The only main tests edited are the two already listed for human review (`lib/plugins/public.test.ts`, `components/plugins-page.plugins-audit.test.tsx`). The follow-up only adds lines to `app/api/orbit/plugins-route.test.ts` (108 added, 0 deleted).

**Conflict resolution:** **met.** Each conflict keeps both sides:
- route imports and the GET fields (`usedApps` with `mode`, `quizState` and `modeLocked`);
- 8b's `refuse()` next to 8c's `savedMode`/`modeText`/`prior`;
- `leadSystemFor` with 8c's `modeText` and 8b's `skills`;
- adaptive constraints `[quiz, study, modeText, skillText]`;
- `ToolBody`; 8c's `quizMode` with 8b's `usedApps` in the sticky check and the existing-chat quiz check (the 8b `|| appFiles.length` refusal kept);
- the engine body (plugins, mentions and skills, plus mode); the round's refusal of `appFiles`/`mentions` and of `retry`/`edit`/`mode`;
- `turn.ts` (imports only); the `orbit-tools.tsx` order (Plugins after Folder, then Study mode);
- in `orbit-chat.tsx`, both props, resets, the load (`resetStudy` with `setSavedAppsChat` and saved activity), `acceptTurn` (`keepMode`/`swap` with the plugin-once reset), the refusal handling (`appsChatAfterRefusal` with `studyRefusal`) and both status lines.

**8b behaviour kept:** privacy gates and `usedApps`/`usedFolder` (unchanged), `keepKinds` (`turn.ts:835`, and the memory guard at `:954`), `APP_FILES_MARKER` (`turn.ts:283`, and an edit only rewrites `content`/`web_results` in `replaceForRetry`), `unlinkAppFiles`, `skills_too_long` with `shortestNotice`, `refuse()` deleting a new chat, the quiz-chat `appFiles` refusal, and the Wolfram removal (no file changes there in this round). All 61 tests in `plugins-route.test.ts` pass.
**8c behaviour kept:** `lib/chat/turn.ts` differs from the 8b parent only in imports. So 8c's reserve-before-delete (`turn.ts:800-808`), saving the mode after reservation, `history_unavailable`, `orbitLatestFiles`, `earlierQuestions` `beforeSeq` and the voice-retry level all come from main as they were, and all of 8c's test files pass unedited.

**Cross-PR fixes:**
- *`privateKinds` passed as `keepKinds`* (`retry-target.ts:26-34, 68-69`; `route.ts:768, 936`): **met.** The kinds are read raw from every replaced reply, like `usedApps`, so the check fails closed. Mutations: dropping the `keepKinds` spread fails 2 tests, and forcing `privateKinds = []` fails 3.
- *503 `orbit_tool_unavailable`* (`route.ts:768-769`): **met.** It's in `toolTurn`'s validation block, before the lease (claimed later in `toolTurn`) and before any write. The test asserts the messages are byte-identical and there's no charge. Mutation: removing it fails the test.
- *400 on a retry with `plugins`/`mentions`/`appFiles`* (`retry-target.ts:115-116`): **met.** This runs in `prepareRetry`, before any write. Without it, `prepareRetry` rebuilds the body and silently drops them, so the 400 isn't redundant. Mutation: removing it fails the test. Saved plugins are re-run from parsed details only (`:148`), and skills come with the retry. Mutating either fails the plugin-Regenerate test.
- *Quiz me refused in private chats* (`route.ts:116, 121, 176, 517-521`): **met on the server.** `privateChat` fails closed on either read. With `mode: "quiz"`, plugins, mentions or appFiles get a 400. Mutations: dropping `|| mode === "quiz"` fails the test, and switching both `privateChat` sites back to `usedFolder` fails it. Switching only one site doesn't fail it, because the other site still refuses (see suggestion 1).
- *Plain-path failures through `refuse()`* (`route.ts:217, 259, 264`): **met, and they only delete a chat this request created.** `createdChat` is `null` whenever `body.conversationId` is set. A retry or edit always has one (`prepareRetry` requires `isUuid`). The mode save at `:259` runs only when `body.conversationId` is set, so there `refuse()` is just `release()`. The delete also filters by `user_id`. On a retry, `saved` is synthetic and can't fail.
- *`leadSystemFor` carries `modeText`* (`route.ts:241`): **met.** The `fits` check and the real `leadSystem` (`leadSystemFor(contextNotice, skillText)`) are built by the same function with the same `modeText`, and `shortestNotice` is non-empty only when `contextNotice` is too. So the check is still a true lower bound. The R6-1 and tester round 6 sweep tests still pass.
- *The 6 new tests* (`plugins-route.test.ts:756-866`): each fails without its fix, per the mutations above. The Edit test passes without the follow-up's fixes, as expected, since the marker is kept by design. It does fail when `keepKinds` is dropped.

**Problems:**

Defects:
1. `components/orbit-chat.tsx:1509-1511` — **What's wrong:** in a chat that has already used a plugin or Add from apps (`appsChat`), Quiz me is shown disabled with `ORBIT_PLUGIN_TEXT.quiz`. That text reads "Plugins and Add from apps aren't available in quiz chats. Turn plugins off in Tools." The chat is sticky, so turning plugins off doesn't make Quiz me available. The student is told to do something that won't work, and the first sentence describes quiz chats, not this chat. The server's own refusal has the same gap: `orbit_quiz_private` maps to `STUDY_TEXT.quizPrivate` ("…chats with files, your folder or Only my course material"), which doesn't mention plugins or apps. **Done looks like:** in an `appsChat`, Quiz me shows a reason that is true for the chat, for example "Quiz me isn't available in chats that have used plugins or Add from apps." The text lives next to the existing ones (`STUDY_TEXT` or `ORBIT_PLUGIN_TEXT`), and the server's `orbit_quiz_private` text covers plugins and apps too. "Turn plugins off in Tools" stays only for the case where plugins are chosen but not yet used. A component test covers both cases.

Suggestions (not blocking):
1. `app/api/orbit/route.ts:176`: the `privateChat` check under the lease has no test of its own. The pre-lease check at `:116` hides it. A test where the pre-lease read sees a plain chat and the under-lease read sees a plugin chat would pin it down.
2. `lib/chat/turn.ts:531, 835`: if the AI a plugin retry goes to lacks `FOLDER_ACCESS`, `pluginIds` would be empty while `keepKinds` still adds "plugin", which saves details with no `plugins`. That can't happen today (D3: same AI as the saved reply, which ran plugins), and it fails closed. Noted for later.
3. Carried over: the outer `catch` could delete `createdChat`; the regex test in `components/orbit-plugins-r4.test.tsx`.

**Checks run** (through `safe-env.sh`, `LIVE_MODELS=off`, no paid calls, in place at 5a4a26e):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: 241 files, 3,035 tests. Run 1: 3,034 passed, plus 1 timeout (`lib/eval/orbit.test.ts`, 5 s). Run 2: 4 files failed on timeouts (`test/financial-database.test.ts` and `test/usage-windows-database.test.ts` on the 30 s PGlite hook, `lib/eval/orbit.test.ts`, `app/api/files/route.test.ts`). Both runs shared the machine with mutation runs and another session's vitest and eslint (load about 15 on 4 cores). Rerun alone, those 4 files pass, 71 of 71. None of them is touched by this branch. Every other file passed in both runs.
- `npm run build`: exit 0 ("Compiled successfully").
- Mutation runs of `plugins-route.test.ts` in a temporary detached worktree of 5a4a26e outside the repository, since removed. The baseline passed 61 of 61. The 10 mutations are as listed above.

**Student tester:** not re-run since the merge. The merge changes what students see (Quiz me disabled in plugin and app chats; Try again, Regenerate and Edit in plugin, app and folder chats). It needs the tester at 375×812 and 1280×800 after the fix above.

**Checklist status:** every item is met in code and route tests, apart from problem 1 (the text a student sees). The tester re-check after the merge is pending.

**Next action:** the updater fixes problem 1 with a test. The tester then re-checks Regenerate, Try again and Edit in a plugin chat and an app-files chat, and Quiz me's disabled reason there, at both sizes. Then comes reviewer round 10.

HUMAN REVIEW REQUIRED:
- `config/economics.ts`, `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`, `lib/orbit/retry-target.ts` (this round: it decides which privacy marks and plugins a retry keeps, before the replaced replies are deleted after reservation);
- `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`;
- the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model review is needed before merge. Commits pushed after the Slack post need a person to merge on GitHub.

### Round 10 — 2026-12-22 — commit 0815a9e — PASS (HUMAN REVIEW REQUIRED kept)

Scope of this round: `git diff 498c5e7..0815a9e`, the merge fix round (R9-1, second-model merge notes 1 and 3, round 9's suggested test).

**Scope check** (`git diff --stat 498c5e7..0815a9e`, 8 files): `components/orbit-chat.tsx`, `components/orbit-plugins.tsx`, `components/orbit-study-mode.tsx`, `lib/chat/turn.ts` (the fixes); `components/orbit-plugins-r9.test.tsx` (new test) and `app/api/orbit/plugins-route.test.ts` (two appended cases); the handoff and PR description. No harnesses, screenshots, logs, configs or dependencies. Every file belongs. No test from `main` is edited: `git diff --name-status origin/main...HEAD` shows none of 8c's tests (`app/api/orbit/retry-route.test.ts`, `components/orbit-study-retry.test.tsx`, `lib/orbit/retry.test.ts`) changed.

**1. R9-1, Quiz me's reason: met.**
- `components/orbit-chat.tsx:1515` now calls `pluginQuizBlock({used:appsChat,chosen:pluginsChosen})` (`components/orbit-plugins.tsx:108`). A chat that has used plugins or Add from apps gets `quizUsed` ("Quiz me isn't available in chats that have used plugins or Add from apps.", `:39`). "Turn plugins off in Tools" shows only when plugins are chosen but not yet used, which is the only case where that advice works. Both texts are true. If a chat has files and plugins, `quizRefusal` still wins with `quizPrivate`, which is also true.
- `STUDY_TEXT.quizPrivate` (`components/orbit-study-mode.tsx:21`) keeps 8c's sentence word for word and adds "The same goes for chats that have used plugins or Add from apps." The server's `orbit_quiz_private` does cover those chats (`privateChat`, `app/api/orbit/route.ts:517-521`). It's short and readable. 8c's `components/orbit-study-retry.test.tsx:41` (`toContain` of the first sentence) and `:155` pass unedited.

**2. Note 1, the retry plugin note: met.** `orbit-chat.tsx:1264` sets `retryPluginNote(...)` after 8c's `RETRY_TEXT.noTools` line, only for a `questionId` target (no saved reply) with plugins chosen. The `tools` flag uses the same condition as 8c's note, so the combined text names Python and the folder exactly when 8c's would have. `:1381` clears it in `finally` via `isRetryPluginNote` (`orbit-plugins.tsx:119`), next to 8c's clear. The note is truthful, because `prepareRetry` refuses `plugins`/`mentions` on any retry (`lib/orbit/retry-target.ts:116`) and a no-reply retry has no saved plugins.

**3. Note 3, the `lib/chat/turn.ts` reorder: met.**
- Order: reserve (`:781-797`), then the placeholder insert (`:839-843`), then `replaceForRetry` (`:850-857`). The delete still happens only after the reservation, as 8c required.
- Reservation release: a failed insert gives `settle(..., "released", ..., "save_failed")` and a 503 (`:846-849`). A failed `replaceForRetry` removes the new row and then releases (`:857-865`). No path after `reserve` leaves the reservation open. The provider isn't called on either path, because the stream starts after `:867`.
- Two rows at once: `replaceForRetry` deletes only `target.replyIds`, read before the turn. The new `replyId` isn't among them, so the new row can't delete itself. Usage comes from the ledger (one reservation), not from message rows, so nothing is double-counted. Memory and quiz state run after the stream, by which point the old row is gone, and quiz retries are refused anyway (D5). The Orbit lease stops a concurrent turn. Only a reload in another tab during the few milliseconds between insert and delete could show the empty partial row next to the old reply, and the next load corrects it. Not a defect.
- Logging: `console.error("[orbit] retry reply not removed", { conversationId, replyId, code })` has IDs and an error code only, with no content.
- "Any Orbit turn whose reply can't be saved is refused": gated on `orbit &&`, so the four chats keep their old behaviour (insert result still ignored, `:839`). The tool-round path (`run`) only updates and is unchanged. For a first Orbit turn this is more honest than before: the old code streamed an answer into a row that didn't exist, so it disappeared on reload. A leftover row from a failed removal is an unfinished reply after the newest question, so the next retry's `replyIds` picks it up. It's recoverable.
- 8c's retry tests from `main` pass unedited (`app/api/orbit/retry-route.test.ts`, `lib/orbit/retry.test.ts`, `components/orbit-study-retry.test.tsx`, in the full run and in a focused run, 152 of 152 across those plus the two touched test files).

**4. Tests fail without their fix: met.** Verified in a scratch copy outside the repository (`git archive HEAD`):
- `lib/chat/turn.ts` restored to `498c5e7`: `plugins-route.test.ts` "second-model note 3" fails. Also with only the new placeholder refusal removed (reorder kept): it fails.
- `:176` under-lease check switched from `privateChat` to `usedFolder` (8c's original): "Quiz me is refused under the lease…" fails.
- `components/orbit-chat.tsx` and `components/orbit-study-mode.tsx` restored to `498c5e7`: 3 of 7 cases in `components/orbit-plugins-r9.test.tsx` fail (the screen wiring, the server text and the note placement). The 4 pure-helper cases still pass, since the helpers live in `orbit-plugins.tsx`. That's expected.

**Problems.** No defects.

Suggestions (not blocking):
1. `lib/chat/turn.ts:810`: `orbitModeToSave` is written before the placeholder insert, so a new turn refused at `:846` keeps its new study mode. Retries can't carry a mode, so this only affects a first turn during a database failure. Harmless, but the mode save could move after the insert later.
2. `components/orbit-chat.tsx:365`: `save_failed` reads "The answer could not be fully saved. Refresh to check…" For the new pre-call refusals no answer was made. This is existing text that 8c's retry refusal already uses. A follow-up could word it for "nothing was sent".
3. Carried over: second-model merge note 2 (a plugin retry drops @mentions) is recorded as a follow-up in the handoff and PR.

**Checks run** (in place at 0815a9e, through `safe-env.sh`, `LIVE_MODELS=off`, no paid calls):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: exit 0, 242 files, 3,044 tests passed.
- `npm run build`: exit 0.
- Mutation runs as in item 4, in a scratch copy outside the repository.

**Student tester, decision:** the tester couldn't run (local Supabase can't start: the Docker Hub data limit is exhausted). The `code_review.md` tester item is therefore **not verifiable here** for the merge delta. It is not met, and it isn't claimed. I'm not blocking on it, for three reasons:
- the delta a student sees is two copy strings and one transient note, all pinned by markup and source tests;
- the server changes are covered by route tests that fail without them;
- 8b (tester round 6) and 8c were each browser-checked before the merge, and this PR can't auto-merge: it is `needs-human`.

The PR's "Not verified yet" section records it correctly (`docs/reviews/feature-146-orbit-only-8b-pr.md`, "No browser check after the merge…", listing the flows and both sizes). It must stay there until the tester runs. The human approver should know the merge hasn't been seen in a browser. Run the tester before approval if local Supabase becomes available.

**Checklist status:** every item is met in code and tests, and the post-merge browser check is recorded as not verified yet.

HUMAN REVIEW REQUIRED:
- `lib/chat/turn.ts` (this round: the Orbit retry's save-then-delete order after reservation, the release on both failures, and the new refusal of any Orbit turn whose reply row can't be saved);
- unchanged from round 9: `config/economics.ts`, `app/api/orbit/route.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`, `lib/orbit/retry-target.ts`, `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

Noah or Jake reviews it on the needs-human PR, and a second-model check of this round's `turn.ts` change is advised before merge. Commits pushed after the Slack post need a person to merge on GitHub.

### Round 11 — 2026-12-22 — commit 9b2d947 — PASS (HUMAN REVIEW REQUIRED kept)

Scope: `git diff 47a38c0..9b2d947`, the second-model fix round. One commit, 4 files: `lib/chat/turn.ts` (+7/-1), `app/api/orbit/plugins-route.test.ts` (+74, a new describe appended), the handoff and the PR description. No new files, dependencies, harnesses, screenshots or logs. No test from `main` edited in this delta. The only edited pre-existing tests in the whole PR are still the Wolfram removals in `lib/plugins/public.test.ts` and `components/plugins-page.plugins-audit.test.tsx`, which earlier rounds already accepted. No new `eslint-disable`.

**1. Study-mode save (`lib/chat/turn.ts:872`): met.**
- The `conversations.update({ mode })` call moved from before the placeholder insert (old `:810`) to after the insert-refusal branch (`:845-851`) and the retry-replace block (`:853-869`). It is still filtered by `.eq("id", conversation.id).eq("user_id", user.id)`.
- Between the old and new positions there are only two early returns: the insert refusal and the retry-replace refusal. Both now return before the mode is written. Refusals earlier in `chatTurn` already returned before the old position.
- First turn: the chat is inserted without a mode (`:176`). `orbitModeToSave` only changes the in-memory `conversation.mode` (`:205`), so a refused first turn can't save a mode either. This closes round 10's suggestion 1. No dedicated first-turn test, but it follows from the code and isn't blocking.
- Success: the control test "the same Hints turn, saved normally, does save the study mode" passes, and the saved mode is `hints`.
- Mutation check: with only the save moved back to its old place, "finding 1 … leaves the chat's saved study mode as it was" fails (`expected 'hints' to be 'chat'`).

**2. Insert error branch (`lib/chat/turn.ts:845-851`): met.**
- On `placeholder.error || !placeholder.data` (Orbit only), the branch deletes `replyId` filtered by `id`, `conversation_id` and `user_id`. It then releases the reservation (`settle(..., "released", 0, ..., "save_failed")` when live) and returns 503 `save_failed`. The provider isn't called, because the stream starts after `:872`.
- If the delete fails, it logs `console.error("[orbit] unsaved reply not removed", { conversationId, replyId, code })`, which holds IDs and the error code only. The test checks the payload exactly and checks that the question text isn't in any logged call.
- If the insert didn't commit, the delete is a harmless no-op. The four chats (non-Orbit) are unchanged.

**3. Tests fail without the fix: met.** Checked in a scratch git worktree outside the repository (`/tmp/.../rev8b-r11/wt`, now removed):
- `lib/chat/turn.ts` restored to `47a38c0`: the 3 refusal cases fail and the control passes.
- Only the new delete removed: both finding-2 cases fail.
- Only the mode save moved back: only the finding-1 refusal case fails.

**4. Follow-ups: met.** Both are recorded in the handoff (`docs/handoffs/2026-12-19-orbit-only.md`, Next action) and in the PR description (follow-ups list):
- the retry-replace delete that commits but reports an error, losing the old reply (predates this round);
- round 10's suggestion 2, the `save_failed` wording.

**5. Safeguards:** no content logged, ownership filters on every new write, reserve → release on both refusal paths, no model substitution, payments untouched. `config/economics.ts` and `lib/billing` aren't touched in this delta.

**Problems.** No defects.

Suggestions (not blocking):
1. `lib/chat/turn.ts:201-202`: the comment still says the Orbit mode is "saved only once the answer is reserved (below)". It's now saved once the reply row is committed. Update the wording at the next touch.
2. Pre-existing on `origin/main` (from 8c), not from this PR: the legacy plain Orbit path saves a changed mode (`app/api/orbit/route.ts:257-260`) before the question insert (`:264`). If that insert fails, the refused turn keeps the new mode for an existing chat. This is the same class as finding 1, on the non-adaptive path. Worth adding to the follow-up list.

**Checks run** (in place at 9b2d947, through `safe-env.sh`, `LIVE_MODELS=off`, no paid calls):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: exit 0, 242 files, 3,048 tests passed.
- `npm run build`: exit 0 (the existing Google Sans font warning).
- Mutation runs as in item 3.

**Student tester:** not run for this delta (local Supabase still unavailable). The change is server-only and covered by route tests that fail without it. The post-merge browser check is still recorded under "Not verified yet" in the PR description, and must stay there until the tester runs.

HUMAN REVIEW REQUIRED:
- `lib/chat/turn.ts` (this round: the study-mode save moved after the reply is committed, and the removal of a reply row whose insert reported an error; plus round 10's retry save-then-delete order and the release on failure);
- unchanged from round 10: `config/economics.ts`, `app/api/orbit/route.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`, `lib/orbit/retry-target.ts`, `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

The PR stays `needs-human`. Commits pushed after the Slack post need a person to merge on GitHub.

### Round 12 — 2026-12-22 — commit ed22fe2 (merge 855e2b5) — PASS (HUMAN REVIEW REQUIRED kept)

Scope: `git diff 3758bbc..ed22fe2`. The merge commit `855e2b5` (parents `3758bbc` and `cf00627`, `origin/main` with #175) and `ed22fe2`, which only edits the handoff and the PR description. `origin/main` is an ancestor of HEAD. No new harnesses, screenshots, logs, configs or dependencies from this PR side; every file the merge adds is #175's own, already on `main`.

**1. The merge: met.**
- `git show --remerge-diff 855e2b5` is empty: git resolved nothing by hand, so the merge has no conflict-resolution edits to review.
- Both sides survive line for line. In `lib/chat/turn.ts`, the changed lines of `git diff 3758bbc 855e2b5` equal #175's own diff (`merge-base..cf00627`, 64 lines), and the changed lines of `git diff cf00627 855e2b5` equal 8b's own diff (`merge-base..3758bbc`, 102 lines). The whole-tree `--stat` of `3758bbc..855e2b5` equals `merge-base..cf00627` (20 files, +1773/-31). The only other file both sides touched, `app/chat/chat-app.tsx`, gets just #175's `history_unavailable` text.
- From #175, all present: the owner-filtered conversation load (`turn.ts:159`); the Continue read, newest first (`:252-269`: Orbit keeps its bounded `ORBIT_TOOLS.historyRows` read, and the four chats read the newest row and the newest question); the four chats' retry read (`:286-288`); paging with `readAllMessages`, and dropping foreign `user_id` rows, for the four chats only (`:321-328`); the `history_unavailable` 503 for every chat (`:332`); and the four chats' saved web results, owner-filtered and newest first (`:439-441`). All of these run before any `reserve`. The first is at `:483`.
- From 8b, all present: `keepKinds` (`:97`, `:850`), `APP_FILES_MARKER` (`:105`, `:299`), `justLinked`/`unlinkAppFiles` (`:218-236`, `:302`), the placeholder refusal with delete and release (`:868-876`), the retry save-then-delete with release (`:877-893`), the mode save after commit (`:896`), and `save_failed`.
- Checked for interactions that git couldn't see as conflicts:
  - Does #175's new 503 skip `unlinkAppFiles`? No. The Continue and retry 503s (`:259`, `:266`, `:288`) run only for `run`/`retry` turns, and those link no files (`:225`, `!retry && !run`), so `justLinked` is empty there. The history 503 (`:332`) runs after the question has been saved with its app marker. 8b's design unlinks only before that save, and the Orbit 503 was already at this point before the merge.
  - Does the owner filter (`:159`) change Orbit? It gives the same `not_found` 404 as RLS did, before any write. The Orbit and non-Orbit `bad_request`/`not_found` refusals right after it are unchanged.
  - Orbit refusals and Orbit retry: the Orbit retry still uses `input.orbitRetry` (`:277-283`), which #175 doesn't touch. The saved-search read keeps Orbit's query (`orbit ? savedQuery : …`), and the `user_id` filter is added only for the four chats.
  - Does Orbit's tool path still use the bounded read (#174/8c)? Yes. Continue and history both use `.eq("user_id").order(desc).limit(ORBIT_TOOLS.historyRows)` and never `readAllMessages`. The short-read summary guard after `:333` is unchanged.

**2. CI failure diagnosis: the updater's conclusion is correct.**
- The failing test is `app/api/orbit/route.test.ts:514-527`, which is identical to `cf00627`. The voting block in `app/api/orbit/route.ts` (from `const ballots` to `decision=decide(`, 57 lines) is byte-identical to `cf00627`, and `lib/orbit/call.ts` has no diff from `main`. 8b's `route.ts` edits are the lead prompt and skills, not voting. So whatever this test does on this branch, it does on `main`.
- The test sets the Google deadline to 5 ms and the retry pause to 0 (`beforeEach` sets `voteRetryDelayMs=0`). Calls 2 and up each wait 20 ms on a real timer and then throw `budget`. Under load, the 5 ms deadline can fire before the retry's `delay(...)` (`route.ts:346`) settles. Then either `delay` rejects with a timeout AbortError (`deadlineExpired`, `:355`) or the check at `:347` throws `orbit_call_timeout`. Either way it reaches `excludeGoogle()` (`:336`) **before Google's second call is made**. The other three voters then reserve, and the mock returns `budget` for them, so the turn still ends with `"code":"budget"`. It also shows `voting_without_google`, and `s.call` is called 4 times rather than 2.
- I reproduced it: 10 runs of the single test under full CPU load failed 5/10. Every failure passed `toContain('"code":"budget"')` and failed only at `not.toContain('"stage":"voting_without_google"')` (`:524`). That matches the updater's account.
- Can any interleaving turn a real budget refusal into "voting without Google"? No:
  - A budget refusal only comes from `reserve` (`call.ts:55-58`), and that throws `OrbitError("budget")`. At `route.ts:356`, an `OrbitError` is never `deadlineExpired`, never `googleTimedOut`, and `budget` is not `retryableUnavailable`, so `voteFailure` rethrows `budget`.
  - A deadline that fires first is caught before `reserve`: at `route.ts:347`, or by `orbitCall`'s own pre-reserve check (`call.ts:52`). So nothing was reserved or refused, and falling back is the documented behaviour.
  - A deadline that fires after a successful `reserve` aborts a call that was allowed, not refused.
  - In the fallback case the other three voters still pass through `reserve`, so an exhausted budget is still reported as `budget`. The only visible effect is the extra stage line before the refusal, and that line is true.
- **8b can be pushed as-is.** The failure is a flaky test already on `main`, not a defect in this PR. A CI rerun clears it. Follow-up (not for this PR): make the test deterministic on `main`, for example by holding the second Google call on a promise until the signal aborts, instead of using 5 ms and 20 ms real timers.

**Problems.** No defects.

Suggestions (not blocking):
1. Carried from round 11: the `turn.ts:201-202` comment wording, and the legacy-path mode-save follow-up.
2. Add the flaky-test follow-up above to the handoff's Next action, if it isn't already there. The PR description already says it is left to the feature session.

**Checks run** (in place at ed22fe2, through `safe-env.sh`, `LIVE_MODELS=off`, no paid calls):
- `npm run lint`: exit 0.
- `npm run typecheck`: exit 0.
- `npm test`: exit 0, 250 files, 3,119 tests passed (the timing test passed in this idle run).
- `npm run build`: exit 0 (the existing Google Sans font warning).
- `git show --remerge-diff 855e2b5` (empty), and the line-set comparisons of both sides' `turn.ts` diffs.
- The race reproduction: 10 runs of the single test under CPU load, 5 failed, all at the same assertion. Logs are in the scratchpad, outside the repository.

**Student tester:** not run for this delta (local Supabase still unavailable). The merge brings in #175's already-reviewed and tested code without changing it, and 8b's lines are unchanged. The PR's "Not verified yet" section still records that no browser check has run since the merge, and it must stay there until the tester runs.

HUMAN REVIEW REQUIRED:
- `lib/chat/turn.ts` (the merge delta here is #175's code, already on `main`; 8b's own changes are as reviewed in rounds 10-11);
- unchanged from round 11: `config/economics.ts`, `app/api/orbit/route.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`, `lib/orbit/retry-target.ts`, `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`, `lib/plugins/state.ts`, `lib/plugins/connect.ts`, the Wolfram test deletions in `lib/plugins/public.test.ts`, and the audit-test edit in `components/plugins-page.plugins-audit.test.tsx`.

The PR stays `needs-human`. Pushing this merge after the Slack post means a person must merge it on GitHub, or a fresh approval must be posted for the new commit.
