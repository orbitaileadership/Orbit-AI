Part of #146

## What students can now do

- **Use their plugins in Orbit, when they choose to.** In Orbit, Tools → Plugins picks plugins for the open chat. Typing @ picks one for a single message, as in the other chats. When a switched-on plugin clearly fits ("What's on my calendar?"), Orbit offers "Use <app> for this?". A plugin is never used without one of these. One AI answers and uses the plugin, inside the question's $0.15 and 8 calls. Anything that changes something in an app (sending an email, adding an event) still shows the card and waits for the student's OK.
- **Have their skills apply in Orbit**, with no extra cost. Skills don't apply in quiz chats.
- **Add files from their apps** (Drive, OneDrive, GitHub, mail, calendars, Notion, Zotero) from Orbit's Tools menu, using the same pickers as the other chats. YouTube isn't offered in Orbit, and nothing in Orbit says it watches videos.
- **Open the Plugins page without leaving Orbit.** This works from Tools, from the @ list and from Settings → Plugins & skills. On a phone the menu closes and focus lands on "Back to chat". Back returns to the same Orbit chat, and picking another chat or New chat leaves the page too. "Try asking" starts a new Orbit chat. Inside Orbit the page says Orbit is suggest-only, and YouTube offers no "Try asking" there.
- **See later what an app did.** A reopened Orbit reply still shows its steps ("Used GitHub · 1 step", a Python run, or an old Wolfram step as "Used tools"), read-only.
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

**Fix round 1** (reviewer findings 1–15 and the tester's bugs 1–8)
- `components/orbit-chat.tsx`: the plugin chooser and Add from apps list now render outside the composer `<form>` (a nested form in the GitHub and Zotero dialogs submitted natively and reloaded the page). Talk with Orbit gives the plugin reason in plugin and app chats. Picking a chat, New chat or a course closes the Plugins page. Opening the page closes the phone drawer and focuses "Back to chat" once the Settings or Tools dialog has closed (`focusAfterDialogClose` in `components/orbit-plugins.tsx`). "Using <app>…" follows the call that is running (`callPhase`). A reopened reply shows its saved steps (`savedActivity`). Tools → Plugins and the @ list are hidden while Only my course material is on, and turning it on clears chosen plugins with a short note.
- `app/api/orbit/route.ts`: `GET` selects `tool_log` and returns it as `toolLog` on each reply, as the four chats' `GET /api/conversations/[id]` does.
- `components/plugins-page.tsx`: an `orbit` prop (Orbit passes it; the four chats don't). With it, "Use in chats" says Orbit is suggest-only and YouTube's "Try asking" is hidden. The four chats' page is unchanged.

**Small changes the four chats get too (fix round 1)**
- `components/folder-activity.tsx`: Send, Don't send, Save draft, an action card's confirm and Cancel, and Not now are now 44px (`min-h-11`), and the email card's buttons wrap instead of overflowing at 375px. This also covers 8a's tester bug 2.
- `components/folder-activity.tsx` (from the first build): only folder tools count as "your folder". So a run that used only Python, or an old Wolfram step, now reads "Used tools" in the four chats instead of "Used your folder". This is a wording correction.
- `components/plugin-mentions.tsx` and `app/chat/chat-app.tsx`: the @mention list gets an `id` and option ids, and the message box gets `aria-controls`, `aria-autocomplete="list"` and `aria-activedescendant`, so a screen reader hears which plugin is highlighted. Keys work as before.

**Fix round 2** (tester round 2, bug R2-1)
- `components/orbit-chat.tsx`: on a phone the email card's Send and Don't send were cut off at the bottom until the student scrolled. The message box grew (its "One AI reads this" and memory lines) just after Orbit had scrolled to the card. Orbit's transcript now keeps its end in view when its box gets shorter, but only if the student was already at the end. Someone who scrolled up stays where they are. The four chats are unchanged.

**Fix round 3** (reviewer round 3 finding 1, tester round 3 bug R3-1)
- `app/api/orbit/route.ts` (`usedApps`): a chat counts as a plugin or app chat as soon as any saved reply's details list `plugin` or `app` in their tools, without the strict check that the reply's details still make sense today. Before, a reply that no longer passed that check (for example one that names a plugin since removed from the list, like Wolfram) counted as "not used", so voice, the one-AI rule and the no-memory rule switched off for that chat. Now they stay on. If the check can't be read, the turn is still refused.
- **The same change to 8a's folder check** (`usedFolder` in `app/api/orbit/route.ts`): a chat whose saved replies list the folder stays a folder chat even if a reply no longer passes the strict check. A failed read is still refused, as before.
- `components/orbit-chat.tsx` (`usedApps` on the screen): the same rule, so the screen agrees with the server.
- `components/folder-activity.tsx` (the email card): Send now says who it goes to, for example "Send to prof@example.test", and updates as the student edits To. On a short phone screen a long email card can push its heading and To line above the visible area; now the recipient is always on the button the student taps. A long address wraps inside the button. A reply with no address yet still says "Send", and Save draft is unchanged. **This card is shared, so the four chats show "Send to …" too.**

**Fix round 4** (second-model review)
- Plugin and app chats stay private through every tool round. Before, when a turn with files from Add from apps also ran Python, the second round saved the reply without its "app" mark, so the chat then counted as an ordinary one: voice worked, Orbit saved memories, and the chat could go back to voting. Now each round keeps the reply's privacy marks (app, plugin, folder) from the saved reply (`toolRound` in `app/api/orbit/route.ts` passes them as `keepKinds`; `lib/chat/turn.ts` adds them to the round's saved tools and keeps memory off). The screen also remembers that an accepted send used app files or plugins (`components/orbit-chat.tsx`), so it can't forget when a later round's details arrive.
- A question with files from Add from apps now carries the "app" mark itself (`APP_FILES_MARKER` in `lib/chat/turn.ts`), saved with the question. So a turn refused after its question was saved (for example out of allowance), when no reply exists yet, still makes the chat private, because the files stay in the chat and are read on later turns. `usedApps` now also counts the student's own questions for this mark (still this student's chat only, one row). The `files` table has no column saying where a file came from, so this was the smaller safe option (no migration). If a file disappears while the files are being added to the chat, the turn is refused and the app files are taken out of the chat again.
- Skills on the voting path: when a student's skills are so long that the question no longer fits Orbit's limit (but would without the skills), Orbit now refuses before saving or spending anything: "Your skills are too long for this question. Turn some off in Plugins & skills." (413 `skills_too_long`). Before, the question was saved and the turn then failed with a "too large" message that didn't mention skills. Adaptive Orbit is unchanged (it has a larger limit).

**Fix round 5** (reviewer round 6 R6-1, tester round 5 R5-1 and R5-2)
- The skills check no longer refuses questions that fit. It measured the prompt with the "earlier messages left out" notice even in a new chat, where that notice isn't sent, so at the skill limits questions of about 142–234 characters were refused although they would have been answered. It now uses the notice only when the history is already at Orbit's row limit, the same rule the real check uses (`app/api/orbit/route.ts`, `shortestNotice`).
- A refused first message no longer leaves an empty chat in the sidebar. When the request created the chat and is then refused before the question is saved (skills too long, a quiz that can't start, a section that went away, a database error), the chat is deleted again (`refuse` in `app/api/orbit/route.ts`; only the student's own chat, and only one this request created; nothing else points to it yet).
- After a send with files from Add from apps is refused once its question was saved (for example out of allowance), the screen now treats the chat as an app chat right away, so voice is off with the plugins-and-apps reason, as the server already does (`appsChatAfterRefusal` in `components/orbit-chat.tsx`). The one refusal before the question is saved (a file went away, `attachment_unavailable`) doesn't count, because the server unlinks the files there. If the server refuses voice in such a chat, the voice screen now names plugins and apps instead of Run Python and Folder.

**Fix round 6** (second-model re-check: two small gaps)
- If saving the turn fails after files from Add from apps were added to the chat (the server can't re-read the files, or can't save the question), the app files are now taken out of the chat again, as they already were when a file went away. Before, they stayed in the chat with no app mark, so a later question could save memories or allow voice. Only the files this request added are taken out; a file the chat already had stays. If taking them out fails too, the student still gets the error (`lib/chat/turn.ts`, `unlinkAppFiles`).
- A hand-made request with files from Add from apps in an existing quiz chat is now refused (400 `tools_quiz_chat`) before anything is reserved or saved, the same as plugins there. Before, it fell to the quiz chat's plain path, which ignores the app mark. The screen doesn't offer Add from apps in quiz chats, so students won't see this (`app/api/orbit/route.ts`).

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

Final checks, run on the PR head (December 22, 2026; `origin/main` at `6ad0dc6`, the merge base, so no merge was needed):

- `npm run lint`: clean (0 warnings), with no new `eslint-disable`.
- `npm run typecheck`: passes.
- `npm test`: 235 files and 2,902 tests pass.
- `npm run build`: passes (one existing warning: no fallback font for Google Sans).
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

Fix round 1 tests (new cases only):
- `components/orbit-plugins-tester.test.tsx` (the tester's, unedited): no form inside the composer form. It now passes.
- `components/orbit-plugins-r1.test.tsx`: the voice reason, closing and opening the Plugins page (drawer and Back focus), the suggest-only copy and no YouTube Try asking in Orbit (the four chats unchanged), "Using <app>…" in a two-plugin round, 44px write-card buttons, saved steps on a reopened reply (including an old Wolfram step), plugins hidden with course-only, and the @ list's ids for screen readers.
- `app/api/orbit/plugins-route.test.ts`: GET returns saved steps (and an old Wolfram step), another student's chat stays 404, an over-long plugin result saves `results_shortened`, and out of allowance a plugin turn or round is refused before any provider call.
- `app/api/chat/route.test.ts` (two new cases appended, none edited): a stale four-chat run carrying a `wolfram_query` step is refused with no reservation and no provider call, and a later question in a chat with an old Wolfram step offers no `wolfram_query`.

Fix round 2 test: `components/orbit-scroll-r2.test.tsx` (new): when the transcript gets shorter, it scrolls to the end only if the student was there, using the tester's 375×812 numbers.

Fix round 3 tests:
- `app/api/orbit/plugins-route.test.ts` (two new cases): a saved reply that names the removed `wolfram` plugin still makes a plugin chat (voice gets 409 `voice_tools`, the next question goes to one AI, no memory is saved, GET says `usedApps: true`); a folder reply saved without the `demo` field still makes a folder chat (one AI, no memory, voice refused, GET says `usedFolder: true`). Both fail on the round 2 code.
- `components/orbit-email-r3.test.tsx` (new): Send's text with the recipient, a long address wrapping, 44px buttons, and the reply and draft cases.
- `components/orbit-plugins.test.tsx`: new cases for the screen's raw check. `components/orbit-plugins-r1.test.tsx` (this PR's own file) now expects "Send to prof@example.test".
- Browser check by the updater (stubbed email step, demo replies): at 375×667 and at 375×812 with a 9-line body, light and dark, Send shows the full recipient and is fully visible, Don't send is 44px, the buttons don't overlap, and nothing scrolls sideways. A short address keeps Send a single 44px pill; at 1280×800 it is one line.

Fix round 4 tests:
- `app/api/orbit/plugins-route.test.ts` (five new cases): an app file with Run Python through rounds 2 and 3 keeps `app` on the reply and on the streamed details the screen uses, GET says `usedApps: true`, no memory is saved, the next question goes to one AI and voice gets 409; an app-file turn refused by the allowance after its question was saved still makes an app chat (same checks); a question without app files has no mark; the linking race takes the app file out of the chat again; and at the skill limits (12 skills, longest names and descriptions, 16,000 instruction characters) every question length is either refused with `skills_too_long` before anything is saved or charged, or answered, never `context_too_large`. The four cases that exercise the fixes fail on the fix round 3 code.
- `components/orbit-plugins-r4.test.tsx` (new): the skills message, the screen remembering an app or plugin send, and the screen relying on GET's `usedApps` for a question's mark.
- No browser check in fix round 4 (server rules and one screen flag; covered by route tests).

Fix round 5 tests:
- `app/api/orbit/plugins-route.test.ts` (two new cases): in a new chat at the skill limits, a 230-character question is answered (it was refused before), and a 2,000-character one is still refused with `skills_too_long` and leaves no chat; a quiz start that can't start in a new chat (`invalid_quiz`) leaves no chat. The tester's own case ("tester round 5 (R5-1)") passes unedited. With the fixes taken out, the new cases and the tester's case fail.
- `components/orbit-plugins-r5.test.tsx` (new): which refusals make the chat an app chat on the screen, and the voice reason in that chat.
- No browser check in fix round 5.

Fix round 6 tests:
- `app/api/orbit/plugins-route.test.ts` (four new cases): the files re-read fails after app files were added, so they are taken out and the turn is refused with `load_failed` (and, when taking them out fails too, the refusal still comes back); saving the question fails, so the new app files are taken out, a file the chat already had stays, and the turn is refused with `save_failed`; app files in an existing quiz chat get 400 `tools_quiz_chat` with no lease, reservation, saved message or linked file. With the fixes taken out, the three cases that check them fail.
- No browser check in fix round 6 (server-only change, covered by route tests).

Phone and desktop checks (`docs/reviews/feature-146-orbit-only-8b-tester.md`):
- Round 1: 8 bugs (1 blocker, 7 minor), all fixed in fix round 1. Nothing leaked between students, and no Wolfram call was possible.
- Round 2: bugs 1–8 confirmed fixed at 375×812 and 1280×800, light and dark. One minor bug, R2-1 (the write card cut off by 11px on a phone), fixed in fix round 2. The updater checked it in a browser with a stubbed email step: the whole card shows at 375×812, 375×667 and 1280×800, and a student who has scrolled up isn't moved. The tester still has to re-check it.
- Round 3: R2-1 confirmed fixed at 375×812 and 1280×800. One minor bug, R3-1 (at 375×667, or with a long email at 375×812, the card is taller than the space above the message box, so its heading and To line were off the top while Send showed), fixed in fix round 3 by naming the recipient on Send. The tester still has to re-check it.
- Rounds 4 and 5: covered in the tester report; their bugs were fixed in fix rounds 4 and 5.
- Round 6 (at `1046b73`): **no bugs found.** R5-1 (a refused long first message left an empty chat) and R5-2 (voice right after a refused app-file send) confirmed fixed at 375×812 and 1280×800, light and dark. The quick regression (a new chat, voice in a plain chat, another student's IDs, signed out, the four chats with long skills) passed. Seen in passing, not from this PR: at 375×812 Escape doesn't close the open sidebar drawer (the × does).
- Round 2 also noted a "hi" reply from Claude Haiku 5.5 in a seeded chat. Investigated: it was a voice turn sent during round 1's API checks. Haiku is first in Orbit's voice order. The hand-written seed reply lacked a field the server always writes, so the chat wasn't recognised as a plugin chat and voice wasn't refused. Reproduced and confirmed: with the field present, voice gets 409 `voice_tools`. This is not a provider swap and not an 8b bug.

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

## Merged with PR 8c

PR 8c (#174: study modes, Memory updated, the older-message lookup, Try again, Regenerate and Edit) merged into `main` first, so this branch now has `origin/main` `f54b7bd` merged in (merge commit `46dc127`, then one follow-up commit; no rebase or force-push).

What students get from the two together:
- Try again, Regenerate and Edit work in plugin, app and folder chats and keep those chats' rules: one AI, no voice, no automatic memories. A regenerated plugin answer uses the same plugin again, on the same AI. The student's skills still apply.
- Quiz me (which sends the chat to all four AIs) isn't offered in a chat that has used plugins or Add from apps, as in folder chats.

How the conflicts were resolved (both PRs' behaviour kept):
- `app/api/orbit/route.ts`: both PRs' imports; the chat load returns 8b's `usedApps` and 8c's study mode and quiz progress; on the plain path 8b's "remove a just-created chat on an early refusal" now also covers 8c's mode save, and the lead prompt carries both 8c's study-mode text and 8b's skills (so the skills-too-long check measures the real prompt); on the tool path 8c's quiz-mode rule and 8b's plugin/app rules sit side by side.
- `lib/chat/turn.ts`: imports only; 8c's retry (reserve before delete), history read and files-for-retry merged cleanly next to 8b's privacy marks, app-file unlinking and memory rule.
- `components/orbit-tools.tsx`: Plugins right after Folder, then Study mode.
- `components/orbit-chat.tsx`, `app/chat/chat-app.tsx`: both PRs' props, resets, chat load and send logic.
- `docs/ORBIT_MODE.md`, the handoff: both PRs' sections.

Where the two PRs met, and what was fixed:
- **Fixed:** a retry deleted the old reply and the new one didn't carry the "app" or "plugin" mark, so a chat whose only mark was that reply became a plain chat again (voice, memories, four AIs). The new reply now keeps every app, plugin and folder mark the replaced replies had (read without the strict check, so it fails closed). A plugin reply runs again with its saved plugins; one whose plugins can't run again is refused (503 `orbit_tool_unavailable`), never sent without them.
- **Fixed:** a retry takes no new plugins, @mentions or app files from the browser (400); it carries the student's skills.
- **Fixed:** Quiz me was allowed in plugin and app chats; it's now refused there (409 `orbit_quiz_private`), and with plugins, @mentions or app files on the message (400 `tools_quiz_chat`). The screen disables it with the plugins' quiz text.
- **Already held:** voice on a retry is refused (400); a retry in these chats stays on one AI and saves no memories; an edit keeps the question's app mark; the retry re-reads the chat's files.

New tests (appended to `app/api/orbit/plugins-route.test.ts`; no test from `main` edited, including 8c's): Regenerate in an app-files chat (still an apps chat, no memory, voice refused); Edit in an app-files chat; Regenerate of a plugin reply; a retry with new plugins, mentions or app files refused; an unrunnable plugin reply's retry refused; Quiz me refused in plugin and app chats.

Checks after the merge (local, live models off): `npm run lint` clean, `npm run typecheck` pass, `npm test` 241 files / 3,035 tests pass, `npm run build` pass. Not yet re-checked in a browser.

### Merge fix round

After the merge, reviewer round 9 found one problem (R9-1) and suggested one test, and the second-model merge check passed with three notes. This round fixes R9-1, notes 1 and 3, and adds the suggested test:
- **Quiz me's reason in plugin and app chats (R9-1):** a chat that has used plugins or Add from apps now says "Quiz me isn't available in chats that have used plugins or Add from apps." It used to tell the student to turn plugins off in Tools, which doesn't help because these chats stay private. That advice now shows only when plugins are chosen but not yet used. The message the server sends when it refuses Quiz me now mentions plugins and Add from apps too (`components/orbit-chat.tsx`, `components/orbit-plugins.tsx`, `components/orbit-study-mode.tsx`).
- **Try again without plugins (note 1):** Try again on a question that saved no reply can't run plugins (the server refuses them there). With plugins chosen, the screen now says "Trying again without plugins. Send your question again to use them." Before, it named only Run Python and the folder (`components/orbit-chat.tsx`, `components/orbit-plugins.tsx`).
- **A failed save no longer loses the old reply (note 3, from 8c's code):** a retry now saves its new reply first and only then removes the old one, still after the cost is reserved. If the save fails, the reservation is given back and the turn is refused (503 `save_failed`). The old reply, which in a plugin chat is what keeps the chat private, stays as it was (`lib/chat/turn.ts`).
- **Under-lease Quiz me check (reviewer suggestion):** a new route test covers it.
- Tests: new `components/orbit-plugins-r9.test.tsx`, plus two cases appended to `app/api/orbit/plugins-route.test.ts`. Each route case fails without its fix. No test from `main` edited.
- Checks (local, live models off): `npm run lint` clean, `npm run typecheck` pass, `npm test` 242 files / 3,044 tests pass, `npm run build` pass.

### Second-model fix round

Reviewer round 10 passed the merge fix round (HUMAN REVIEW REQUIRED kept). The second-model check of it also passed, with findings the feature session chose to fix now:
- **A refused turn keeps the chat's study mode (finding 1, reproduced):** the study mode a student picked (for example Hints) was saved before the new reply was. If saving the reply failed, the turn was refused but the chat's saved mode had already changed, which broke 8c's rule that a refused turn leaves the mode as it was. The mode is now saved only once the turn is committed: after the reply is saved and, for a retry, after the old reply is replaced. It is still saved only for that chat and that student. This also covers reviewer round 10's suggestion 1 (a first turn refused this way kept its new mode) (`lib/chat/turn.ts`).
- **No empty leftover reply (finding 2, not reproduced against a real database):** if saving the new reply reaches the database but still reports an error, that row is now removed again (for that chat and student), so no empty unfinished reply sits next to the old one. If removing it fails too, only the IDs and the error code are logged (`lib/chat/turn.ts`).
- Tests: four cases appended to `app/api/orbit/plugins-route.test.ts` (a Hints turn whose reply can't be saved: 503, saved mode unchanged, replies unchanged, reservation released, no provider call; the same turn saved normally does save Hints; a save that commits but reports an error: messages byte-for-byte unchanged, old reply's plugin mark kept, reservation released; and when the removal fails too, the log holds only IDs and the code). With the old `lib/chat/turn.ts`, the three refusal cases fail. No test from `main` edited.
- Checks (local, live models off): `npm run lint` clean (no new `eslint-disable`), `npm run typecheck` pass, `npm test` 242 files / 3,048 tests pass, `npm run build` pass (the existing Google Sans font warning). No timeouts.

## Merged with #175, and a CI failure explained

**Merge.** #175 (the fix that loads a whole chat past 1,000 messages) merged into `main` first, so `origin/main` `cf00627` is now merged in (merge commit `855e2b5`; no rebase or force-push). Git found no conflicts. In `lib/chat/turn.ts` both PRs' behaviour is kept:
- From #175: the four chats read their whole history page by page (`readAllMessages`, with the `user_id` column and rows from another student's ID dropped), Continue, Try again and saved web results read only the newest rows, a history read that fails is refused (503 `history_unavailable`) before anything is charged, and the chat is loaded only for its owner.
- From 8b: the privacy marks (`keepKinds`, `APP_FILES_MARKER`), unlinking app files (`unlinkAppFiles`/`justLinked`), Try again saving the new reply before removing the old one, the study mode saved only after the turn is committed, and the `save_failed` handling. The merge changed none of these lines.

**CI failure (job 157801781399).** One test from `main` failed once: `app/api/orbit/route.test.ts:524`, "preserves a retry budget rejection even if Google's deadline expires concurrently". It is a timing race in the test, already on `main`, not a bug in this PR's code:
- The test gives Google a 5 ms deadline and means for it to run out *during* Google's second try. On a busy machine it runs out *before* the second try is sent, while the 0 ms retry pause is still waiting (`app/api/orbit/route.ts:346`).
- Orbit then correctly carries on without Google (`:336`, `:355`), which another test protects, and the budget refusal comes from the other three AIs. Google is never asked a second time, so no budget refusal on the retry was hidden. A diagnostic run showed exactly that in every failure.
- When the second try *is* sent, a budget refusal always wins over the deadline (`lib/orbit/call.ts:55-58`, `route.ts:356`). A scratch test that holds the second try until the deadline fires (not committed) passed 10 of 10 times under CPU load.
- Running only that test 30 times: `main` failed 1 time idle and 12 times under CPU load; this branch before the merge failed 0 idle and 18 under load; after the merge it failed 0 idle and 11 under load. The rates are about the same, so this PR didn't cause it.
- Nothing changed in code. The test is from `main`, so it isn't edited here. Making its timing deterministic on `main` is left to the feature session. Until then a CI rerun clears it.

Checks after the merge (local, live models off): `npm run lint` clean, `npm run typecheck` pass, `npm test` 250 files / 3,119 tests pass (twice), `npm run build` pass (the existing Google Sans font warning). No browser check after the merge.

## Reviewer verdict

Round 1: CHANGES_REQUESTED, with HUMAN REVIEW REQUIRED. Findings 1–15 were addressed in fix round 1. Round 2 found no code defects and waited for the tester's round 2, whose one bug is fixed in fix round 2. Round 3: CHANGES_REQUESTED for one defect (the plugin and app check failed open on replies that no longer pass the strict check), fixed in fix round 3 together with 8a's folder check. Round 4 found no code defects and waited for the tester's round 4, which confirmed R3-1 fixed. Round 5: PASS, with HUMAN REVIEW REQUIRED, on `011e9d8`. The second-model review then found the three problems fixed in fix round 4. Round 6 found one defect (R6-1, the skills check refusing questions that fit in a new chat), fixed in fix round 5 with the tester's round 5 bugs. Round 7: PASS, with HUMAN REVIEW REQUIRED, on `1046b73`. The second-model re-check then passed, and flagged two small gaps (app files left in the chat when saving fails after they were added; app files in an existing quiz chat not refused), both fixed in fix round 6. Round 8 (on `b9f8c8c`, fix round 6 and tester round 6): PASS, with HUMAN REVIEW REQUIRED kept. Round 9 (the merge with PR 8c): one defect (R9-1, Quiz me's reason in plugin and app chats) and one suggested test, both handled in the merge fix round. Round 10 (on `0815a9e`, the merge fix round): PASS, with HUMAN REVIEW REQUIRED kept, and two non-blocking suggestions: suggestion 1 (a first turn refused at the reply save kept its new study mode) is fixed in the second-model fix round; suggestion 2 is a follow-up (below).

Second-model review: the first review found three problems (fixed in fix round 4). Its re-check at `1046b73` passed, with the two small gaps fixed in fix round 6; reviewer round 8 covered that delta. Its merge check passed, with three notes: notes 1 (Try again without plugins) and 3 (a failed save losing the old reply) are fixed in the merge fix round, and note 2 is a follow-up (below). Its check of the merge fix round passed, with two findings fixed in the second-model fix round and one follow-up (below).

The review file is `docs/reviews/feature-146-orbit-only-8b.md`.

## Kept as designed, and follow-ups

- Choices under Tools → Plugins are for the open chat only and are forgotten after a reload or another chat (screen state, like Run Python and Folder in 8a; no migration). The chat itself stays on one AI.
- Skills aren't sent on voice turns or on Continue; recorded in `docs/ORBIT_TOOLS_PLAN.md`.
- Follow-up: the Gmail suggestion rule misses natural wording such as "Email my prof asking for an extension".
- Follow-ups the reviewer recorded in round 5 (not blocking):
  1. Already on `main` from 8a (tester R4-1): a Gmail reply card with an empty To shows an enabled "Send" that then fails with "Who should it go to?" (`components/folder-activity.tsx:243`, `lib/connectors/mail-calendar.ts:176`). Either fill in the person being replied to, or keep Send disabled until there's an address.
  2. Send names only the To recipient (`components/folder-activity.tsx:210-212`); consider "Send to X (+N cc)" for short phones where the Cc row is off screen.
  3. A reply whose saved details no longer pass the strict check reaches the screen with no details on reopen (`app/api/orbit/route.ts:78`). The server's checks keep the privacy rules on, but that reply's saved details aren't shown.
  4. The four chats' history read failure isn't mentioned in the review, tester report or handoff, so no follow-up is recorded for it from this PR.
  5. Carried over: `components/orbit-scroll-r2.test.tsx:26-30` is a source-text test.
- Follow-up, already on `main` (tester round 6): at 375×812 Escape doesn't close the open sidebar drawer; the × button does. The drawer isn't changed in this PR.
- Follow-up (second-model merge note 2): a plugin retry runs the reply's saved plugins but drops the original @mentions, because they aren't saved with the reply.
- Follow-up (second-model check, predates this round): in an Orbit retry, if deleting the old replies reaches the database but still reports an error, the turn removes its new reply too and is refused, so the chat is left with no reply for that question (`lib/chat/turn.ts`, the retry-replace block). The student can retry, but the old answer is gone.
- Follow-up (reviewer round 10, suggestion 2): when a turn is refused before any answer is made, the `save_failed` message still says "The answer could not be fully saved. Refresh to check…" (`components/orbit-chat.tsx`). Wording it for "nothing was sent" would be clearer. It is existing text that 8c's retry refusal also uses.
- Possible follow-up from fix round 4: a column on `files` saying a file came from Add from apps (a migration, so needs-human) would let the server recognise app files without the question's mark.

## HUMAN REVIEW REQUIRED

- Paid tool rounds for plugins: `app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/details.ts`.
- `config/economics.ts`: `wolframRequestMicros` deleted, nothing else changed.
- Wolfram removed from a paid route: `lib/plugins/public.ts`, `lib/plugins/public-tools.ts`, `app/api/plugins/public/route.ts`.
- The test deletions and the audit-test edit listed above.
- Privacy of plugins and apps: the sticky path (including fix round 3's change to 8a's `usedFolder`, and fix round 4's privacy marks kept through rounds and saved on app-file questions), the memory rule (D5), the plain path's new `skills_too_long` refusal, fix round 5's deletion of a just-created chat on early refusals, and `lib/plugins/state.ts` and `lib/plugins/connect.ts` (Wolfram lines only).
- Fix round 6's unlinking of app files on the two failed saves, and the quiz-chat refusal of app files (`lib/chat/turn.ts`, `app/api/orbit/route.ts`).
- The second-model re-check passed; its two gaps are fixed in fix round 6, which the human reviewer should look at.
- The merge fix round's reordering in `lib/chat/turn.ts`: an Orbit retry saves its new reply before removing the old one (after the reservation), and gives the reservation back if either step fails. The second-model fix round then saves the study mode only after those steps, and removes a reply row whose save reported an error.
- The merge with PR 8c: retry and edit in plugin, app and folder chats (the kept privacy marks and the refused unrunnable plugin retry, `lib/orbit/retry-target.ts`, `app/api/orbit/route.ts`), and Quiz me refused in plugin and app chats.

## Not verified yet

- Fix rounds 4 and 5 in a browser (route and unit tests only so far): an app file with Run Python over several rounds, then voice and the no-memory line; a skills-too-long refusal on the screen, with no empty chat left; voice right after a refused app-file send.
- Real connector sign-ins (Google, Microsoft, Notion); these need test accounts.
- Live answer quality and costs with plugins; live tests aren't allowed on #146.
- No browser check after the merge. Local Supabase can't start in this session because Docker Hub's data limit is exhausted. Still to check at 375×812 and 1280×800: Regenerate, Try again and Edit in a plugin chat and an app-files chat, Quiz me disabled there with the new reason, and the Try again note with plugins chosen.
- Staging.

After merge, Noah removes `WOLFRAM_APP_ID` and `WOLFRAM_REQUEST_USD_MICROS` from production.

## Rollback

Revert the squash commit. There is no migration and no data change to undo. Old `wolfram` install and ledger rows were never touched.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
