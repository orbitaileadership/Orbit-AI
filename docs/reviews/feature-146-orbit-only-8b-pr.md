Part of #146

## What students can now do

- **Use their plugins in Orbit, when they choose to.** In Orbit, Tools → Plugins picks plugins for the open chat. Typing @ picks one for a single message, as in the other chats. When a switched-on plugin clearly fits ("What's on my calendar?"), Orbit offers "Use <app> for this?". A plugin is never used without one of these. One AI answers and uses the plugin, inside the question's $0.15 and 8 calls. Anything that changes something in an app (sending an email, adding an event) still shows the card and waits for the student's OK.
- **Have their skills apply in Orbit**, with no extra cost. Skills don't apply in quiz chats.
- **Add files from their apps** (Drive, OneDrive, GitHub, mail, calendars, Notion, Zotero) from Orbit's Tools menu, using the same pickers as the other chats. YouTube isn't offered in Orbit, and nothing in Orbit says it watches videos.
- **Open the Plugins page without leaving Orbit.** This works from Tools, from the @ list and from Settings → Plugins & skills. Back returns to the same Orbit chat, and "Try asking" starts a new Orbit chat.
- **Keep app content private to one AI.** A chat that has used a plugin or app files stays with one AI (like folder chats). It doesn't offer voice, and Orbit doesn't save memories from it automatically.
- **Wolfram|Alpha is gone from the whole app.** Old chats that used it still open, and their old Wolfram steps still show their saved labels.

## What changed

**Orbit server** (`app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`, `lib/orbit/plugins.ts`)
- `toolTurn` accepts `plugins` (listed plugins that have tools; anything else is 400), `mentions` (only chosen plugins), `skills` and `appFiles` (some of this message's files). Plugins make it a tool turn on the same `chooseToolModel` order, which requires tool-call support.
- The following are refused: voice with plugins (409 `voice_tools`), course-only with plugins (400 `course_only_tools`), plugins or app files in quiz chats or quiz starts (400 `tools_quiz_chat`), and Continue with plugins (400).
- The engine offers only the chosen plugins' catalog tool definitions, never `web_search`. Orbit details record `tools: ["plugin"]` with `plugins`, or `["app"]` for app files.
- The no-room note names the plugins.
- No memory is saved for a plugin or app turn, or for any later turn in that chat.
- `toolRound` keeps every 8a check. It adds one more: a round must carry exactly the turn's saved plugins, with no @mentions and no app files. A waiting call parses only if it is a tool of a saved plugin, so the removed `wolfram_query` stays refused.
- `usedApps` decides from saved Orbit details whether a chat is sticky, with a filtered query that a long chat's row cap can't miss. If the check can't be read, the turn is refused (500). `GET /api/orbit` returns `usedApps`, and the "who has read this" line also starts from the first plugin or app reply.
- Plain path: skill text goes to the legacy lead (voters and the specialist don't get it), or to every adaptive call as one of the turn's constraints. A skill alone stays on the plain path and never makes a chat sticky.

**Shared with the other four chats, same behaviour**
- `lib/plugins/step.ts`: the plugin step, moved unchanged out of `app/chat/chat-app.tsx`. Both screens now use it (confirmation, edits, Connect, decline text).
- `components/plugin-mentions.tsx`: @mention logic, menu and chips, moved unchanged. Orbit's chips are 44px.
- `components/app-sources.tsx`: the Add from apps list, moved unchanged. Orbit passes `youtube: false`.
- `components/connector-dialogs.tsx`: `Shell` is exported, so Orbit's chooser and apps list reuse it.

**Orbit screen** (`components/orbit-chat.tsx`, `components/orbit-plugins.tsx`, `components/orbit-tools.tsx`)
- The Tools order is now Add files, Add from apps, Search the web, Only my course material, Create image, Run Python, Folder, Plugins, Remove course, Thinking level. Plugins shows "None" or the chosen names.
- Only one suggestion shows at a time. Python and search keep 8a's order, and "Use <app> for this?" shows only when neither does.
- Chips: "Plugin: X" for the chat, "X: this message" for an accepted suggestion, and @mention chips. While a plugin runs, the status reads "Using X…". "Waiting for your OK…" is announced. Stop, a failure or closing the screen declines a write that is still waiting.
- The composer's AI line and memory line also cover plugins and app files.

**Wolfram removal**
- `lib/plugins/catalog.ts`: removed the entry, the `"wolfram"` PluginId, the `"server"` auth kind and the label.
- `lib/plugins/public.ts` and `public-tools.ts`: removed the paid call, its reservation and settle, `serverPluginsReady`, and `wolfram_query` from `PUBLIC_TOOLS`. `runPublicTool` also refuses any tool that isn't listed.
- `app/api/plugins/public/route.ts`: GET always returns `{ ready: [] }`.
- Removed `loadServerReady` and the "server key" state from `lib/plugins/connect.ts`, `lib/plugins/state.ts` and `components/plugins-page.tsx`.
- Also removed: the logo entry, `wolframRequestMicros` (`config/economics.ts`; no other line changed) and both `.env.example` variables.
- Docs: `INTEGRATIONS.md`, `ACCOUNTING_ACCURACY.md`, `ORBIT_TOOLS_PLAN.md` (Wolfram rows removed, plus a "Where PR 8b differs" note) and `ORBIT_MODE.md`.
- `components/folder-activity.tsx`: only folder tools count as "your folder". An old Wolfram step reads "Used tools", with its saved label.

Wolfram lines that remain (`git grep -n -i wolfram`):
- `lib/billing/budget.ts:21` (D2: old ledger rows);
- `lib/orbit/tool-details.test.ts:57` and `lib/chat/tool-loop.test.ts:100-101` (from main, unedited; they check that it is refused);
- the new removal tests and comments;
- the dated removal notes in the docs;
- the wolframalpha.com check links in `benchmarks/fixtures/*.json`, which are answer-checking sources, not the plugin.

## How it was tested

- `npm run lint`: clean, with no new `eslint-disable`.
- `npm run typecheck`: passes.
- `npm test`: 229 files and 2,847 tests pass.
- `npm run build`: passes.
- All of this ran locally with mocked providers and synthetic data, with LIVE_MODELS off and no live calls.

New tests:
- `app/api/orbit/plugins-route.test.ts` covers:
  - choosing a plugin, and the refusals;
  - tools offered with the folder or with search;
  - an unchosen call;
  - no room for tools;
  - rounds: success, plus forged, replayed, mismatched and another student's;
  - Continue;
  - sticky, long-chat and failed checks;
  - the memory rule for plugin and app chats;
  - voice, course-only and quiz;
  - skills on the plain path, on tool rounds and in quiz chats;
  - signed out;
  - no student content in logs.
- `app/api/plugins/public/route.test.ts`: `wolfram_query` gets 400 with no reserve, settle or fetch, with both Wolfram variables set. Signed out gets 401, GET returns an empty list, and research tools still run free.
- New cases in `lib/orbit/tool-details.test.ts`, `lib/chat/tool-loop.test.ts`, `lib/plugins/public.test.ts` and `components/plugins-page.plugins-audit.test.tsx`.
- `components/orbit-plugins.test.tsx` covers the Tools order, YouTube left out, the suggestion rule and its order, the send payload, @mention, 44px chips, sticky detection, error text, old Wolfram steps, and the Plugins page inside Orbit.

Tests from main deleted or edited (item 20d, **HUMAN REVIEW REQUIRED**):
- `lib/plugins/public.test.ts`: deleted three Wolfram-only cases, because the tool no longer exists:
  - `describe("Wolfram|Alpha")`;
  - "Wolfram fails closed without a rate, identity or approved reservation";
  - "Wolfram records identity before dispatch and retains transport uncertainty".

  The import line gained `isPublicTool` and `PUBLIC_TOOLS` for the new case.
- `components/plugins-page.plugins-audit.test.tsx`: removed `"Wolfram|Alpha"` from the name list, and the word "Wolfram" from the title and the `:5` comment.

Phone and desktop checks: not run yet; the student-tester round is next.

## Cost per question (estimates from plan section 7, no live call)

| Question | Estimate | Against plain ($0.0107) |
|---|---|---|
| Plugin, 2 tool rounds (Grok) | $0.047 | 4.4× |
| Plugin, 2 tool rounds on Sonnet 5.5 or GPT-6.1 Sol | $0.050 | 4.7× |
| Free research plugin | as plugin (no research charge) | about 4.4× |
| App file (Add from apps) | as 7a's file turn | as 7a |
| Skill | about the same | 1× |
| Wolfram | removed: no Wolfram charge is possible | — |

Every turn stays under $0.15 and 8 calls. Plugins run only when chosen, so a plain question costs the same as today.

## Reviewer verdict

Pending. The review file is `docs/reviews/feature-146-orbit-only-8b.md`.

## HUMAN REVIEW REQUIRED

- Paid tool rounds for plugins: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`.
- `config/economics.ts`: `wolframRequestMicros` deleted, nothing else changed.
- Wolfram removed from a paid route: `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`.
- The test deletions and the audit-test edit listed above.
- Privacy of plugins and apps: the sticky path, the memory rule (D5), and `lib/plugins/state.ts` and `lib/plugins/connect.ts` (Wolfram lines only).
- A second-model review is needed before merge.

## Not verified yet

- Phone and desktop browser checks (student-tester).
- Real connector sign-ins (Google, Microsoft, Notion); these need test accounts.
- Live answer quality and costs with plugins; live tests aren't allowed on #146.
- Staging.

After merge, Noah removes `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` from production.

## Rollback

Revert the squash commit. There is no migration and no data change to undo. Old `wolfram` install and ledger rows were never touched.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
