Part of #146

## What students can now do

- **Run Python in Orbit.** Turn on Tools → Run Python for the chat, or tap "Run Python for this?" when they attach a data file or ask to calculate, plot or run code. Orbit can then run code to work things out and draw charts, and shows the code, output and charts under the answer with "Run again" (no AI call).
- **Use a folder on their computer.** Tools → Folder connects a folder (the browser's own picker). Orbit can read the files, and asks before it creates or changes anything (unless they chose "Don't ask for edits"); deleting always asks.
- Nothing runs unless the student chooses it. One AI answers, and the screen names it before sending.

## What changed

**Server (paid calls)**
- `app/api/orbit/route.ts`: a new `toolRound` check replaces the blanket refusal of tool results. A round is accepted only for the student's own newest waiting reply, with exactly the calls it asked for, the earlier rounds unchanged, the AI's own words for the latest round (a saved hash, so the browser can't change or lengthen them), and the thinking level the turn started with; anything else is refused before any lease, charge or write. The first turn's gate adds Run Python, the folder and "chats that have used the folder". Voice, course-only and quiz chats refuse them with clear codes. The files preview names the AI for the folder or Python.
- `lib/chat/turn.ts` (Orbit policy only): offers only Python and/or folder tools (never search or plugins), keeps room for a final answer before offering tools, checked again on the finished request just before it is reserved (else "There wasn't room to use tools on this question." and the answer still finishes), says `orbit_call_limit` on the ninth call, records the tools and waiting calls, and saves no automatic memory from folder chats.
- `lib/orbit/details.ts` (accepts Python and folder names, the round's text hash and thinking level; keeps old records readable), `lib/orbit/tool-budget.ts` (headroom), `lib/orbit/tool-route.ts` ("Run Python for this?" rule).

**Browser**
- `lib/chat/tool-loop.ts`: one shared step runner for Python, the folder and approvals.
- `components/orbit-chat.tsx`, `components/orbit-tools.tsx`: Tools items, chips, the suggestion, the folder dialog and permission step (focus returns to Tools when it closes), status lines, activity under the reply, the privacy and memory lines, Talk with Orbit off with a reason that shows on screen when tapped. A reply that stopped says "Partly answered by …" and "This answer didn't finish."; the "no room" message names only the tools that were on.
- `components/folder-activity.tsx` (shared with the four chats): Apply, Skip, the steps toggle and Python's Edit & run / Run / Cancel are now 44px tall there too, and each step stays on one line (dot or logo, a cut-off label, its status) with a failed step's reason on its own wrapping line below it instead of being cut off (the four chats get both).
- `components/folder-activity.tsx` (shared with the four chats): when a step names a file in a long folder, only the folder part shortens and the file's own name stays whole while any of the folder still shows; the name is cut, from its start, only when it alone is wider than the row's space, so on a phone "Read …ript-cleaned.txt · Done" and "Read …enied-copy.txt · Failed" can be told apart.
- `lib/folder/browser-fs.ts` (shared with the four chats): the folder reconnect message says "Connect the folder again and retry." in both places.
- `app/chat/chat-app.tsx` (the four chats) is unchanged.

**Docs**: `docs/ORBIT_MODE.md` (dated note), `docs/ORBIT_TOOLS_PLAN.md` ("Where PR 8 differs", stale #153 lines corrected), the handoff.

## Cost per question (estimates, no live call; a plain question is about $0.0107)

| Question | Estimate | Against plain |
|---|---|---|
| Python, one run (Grok 3,500/300, then 4,500/700) | $0.022 | 2.1× |
| Folder, 2 tool rounds (Grok 4,000/60, 7,000/60, then 10,000/700) | $0.047 | 4.4× |
| Python on Sonnet 5.5 or GPT-6.1 Sol | $0.026 | 2.4× |
| Folder, 2 rounds on Sonnet 5.5 or GPT-6.1 Sol | $0.050 | 4.7× |

Every question stays under $0.15 and 8 calls; long folder jobs stop early with a plain message. Plain questions cost the same as today.

## How it was tested

- After merging `main` (PR 8d): `npm run lint` pass (no new `eslint-disable`), `npm run typecheck` pass, `npm test` 225 files / 2,774 tests pass, `npm run build` pass. In headless Chrome the Orbit header with a chat open has no sideways scroll at 300, 320 and 375 (light and dark), with Export, Archive and Delete 44×44, and folder steps are still one line. Local, synthetic data, `LIVE_MODELS` off, mocked providers; no live or paid call.
- New: `app/api/orbit/python-folder-route.test.ts` (rounds, every refusal with no charge including changed or over-long AI text, lease, ledger IDs, AI gone, a failed round resent, each round's own 240-second deadline, GET after round 1, a CSV and a scanned PDF with Run Python, limits including the last room check before a tools round (tools withheld and the answer finishes; a failed ledger read refuses with no charge), folder chat, memory, voice, course-only, quiz, preview) and `components/orbit-python-folder.test.tsx`; added cases in the details, budget, route-rule, tool-loop and Tools tests. No existing test was edited.
- Phone (375×812) and desktop (1280×800), light and dark, round 1 (`docs/reviews/feature-146-orbit-only-8a-tester.md`): Tools menu, chips, suggestion, folder connect and permission prompt, course-only, privacy lines, signed out, offline, two students on one browser, another student's chat, and stubbed rounds (Python, folder approve/skip by keyboard, Stop, network failure) passed, with no sideways scroll.
- Tester findings, all minor, all fixed in fix round 1: focus lost after the folder dialog; Apply / Skip and the steps toggle under 44px; Talk with Orbit's reason not visible on a phone; "Answering:" on a reply that stopped; the "no room" message mentioning search in Python or folder turns.
- Tester round 2 (same sizes and themes, at `bc525f1`): all five confirmed fixed (focus back on Tools after the folder dialog by keyboard and mouse; every activity button 44px in Orbit and in the ChatGPT chat; Talk with Orbit shows its reason on tap and by keyboard and doesn't open voice; "Partly answered by …" with "This answer didn't finish." on a reloaded waiting reply, Stop, a network failure and an error reply with text; the no-room message names only the tools that were on). The round-text seal held in the browser and by direct API (changed, dropped or over-long text, added provider data, no hash, another thinking level, another student: all 400 with nothing changed; the correct echo finished). One new minor bug, fixed in fix round 2: a refused Python or folder round said "Check the attached files (up to 3)"; it now says "Orbit couldn't finish. Try again." The tester's test for it passes unchanged.
- Tester round 3 (at `b79687d`): two new minor bugs, fixed in fix round 4. In a folder chat with more than 50 later questions the screen forgot it was a folder chat (Talk with Orbit looked available and was then refused, and the one-AI and no-memory lines were missing); the chat's load now says whether it used the folder. A failed folder step's reason was cut off on phones; it now wraps. The tester's test passes; its decision line calls the screen's new check.
- Tester round 4 (at `1c89f63`): no bugs in 8a. It noted the header scrolled 20px sideways at 320 with a chat open (older than 8a). PR 8d's header on `main`, now merged in, already fixes this.
- Fix round 5 in headless Chrome: an 80-character folder step stays one 24px line at 300, 320 and 375 (Done, Working…, Failed, and an app step with its logo), with a failed step's reason below it; the header with a chat open has no sideways scroll at 300, 320, 359, 360 and 375, light and dark.

- Tester round 5 (`66a3113`): one minor bug, fixed in fix round 6: two folder steps in the same long folder looked the same on a phone ("Read synthetic-notes/week-03/l… · Failed"). In headless Chrome after the fix, at 300, 320 and 375 (light and dark), the two files read differently ("…ript-cleaned.txt" and "…enied-copy.txt" at 300), each step is one 24px line with its status whole, and nothing scrolls sideways. The tester's test passes unchanged. Checks: `npm run lint` pass, `npm run typecheck` pass, `npm test` 226 files / 2,775 tests pass, `npm run build` pass. Reviewer round 6 found the file name could still lose its first characters while part of the folder showed ("Read synth… …c-defghijklmnop.txt" at 375); fixed in fix round 7: the file name no longer shrinks at all and is capped at the row's space. In headless Chrome at 300, 320, 375 and 1280 (light and dark) no file name is cut while any of the folder shows, "notes (1).txt" is always whole, every step is one line with its status whole and nothing scrolls sideways. Checks: `npm run lint` pass, `npm run typecheck` pass, `npm test` 226 files / 2,776 tests pass, `npm run build` pass.
- Tester round 6 (at `a5ed2a9`, with a short extra run at `9396329`; 300, 320, 375 and 1280, light and dark): bug 10 (a short file name cut at its start while part of the folder showed, the same as reviewer round 6's finding) is fixed in fix round 7 at `9396329`; the tester's new test fails on `a5ed2a9` and passes at `9396329`. At `9396329` all 45 rows are one 24px line with the status whole, the bug 9 pair still reads differently at 300, and nothing scrolls sideways. Bugs 11 and 12 (minor) are left as follow-ups (below).
- Final checks before opening this PR (at the tip of the branch, local, synthetic, `LIVE_MODELS` off, mocked providers, no live or paid call): `npm run lint` pass, `npm run typecheck` pass, `npm test` 226 files / 2,777 tests pass, `npm run build` pass.

## Reviewer verdict

Round 1: CHANGES_REQUESTED (the browser could write the AI's latest-round text; three missing route and component proofs). All fixed in fix round 1. Round 2: CHANGES_REQUESTED (no code defect; the new room check before a tools round had no test). Fixed in fix round 2 with two route tests, plus the suggested chip wording for an error reply with no text. Round 3: PASS, HUMAN REVIEW REQUIRED (`docs/reviews/feature-146-orbit-only-8a.md`). Its optional suggestion (a test that tells the room check's ledger read from the reservation's) was added in fix round 3. Round 4: PASS, HUMAN REVIEW REQUIRED; its nits (this note on shared changes, an unreachable thinking-level comparison removed) are done in fix round 4. Round 5: PASS, HUMAN REVIEW REQUIRED. Its non-blocking suggestion is left for the human reviewer: the "More than one AI has read…" preview could name a company even when every sampled row of it is unreadable (today that company stays out, as before this PR). Round 6: CHANGES_REQUESTED (a short file name could still lose its first characters while part of the folder showed); fixed in fix round 7. Round 7 (at `9396329`): PASS, HUMAN REVIEW REQUIRED, with its own browser probe at 300, 320, 375 and 1280 (light and dark: every row one line, no file name cut while the folder shows, no sideways scroll) and its own lint, typecheck, test and build runs passing. Its two cosmetic suggestions are left as follow-ups (below).

## Second-model review

Review of `ebed7c7`: CHANGES_REQUESTED, five findings, all fixed in fix round 3 (the tests for findings 1–4 fail on the old code):

- **High: a replayed round could be charged and run twice.** A second copy of the same round could pass its checks while the first was running, then take the lease after it and buy another round. The reply is now checked again once the lease is held; a stale copy is refused with the lease given back and nothing charged, called or written (`app/api/orbit/route.ts`). Test: the two copies interleaved.
- **Medium: a later round with no room for tools sent no tool definitions** while its history held tool calls (Claude refuses that). Orbit now sends the same definitions with tool choice "none" (Grok, GPT-6.1 Sol, Claude Sonnet 5.5, Gemini), counts them in the estimate and reservation, and a tool call made anyway is never run: the answer ends as "didn't finish" (`lib/chat/turn.ts`, `lib/providers/*`; the four chats never set it). Tests per provider.
- **Low: one large tool result took tools away** although the shortened request fit. It is now measured after shortening (`lib/chat/turn.ts`).
- **Low: the folder-chat check could miss the folder reply in a very long chat** (the database's 1,000-row cap) and send the chat to voting with memory on. It now asks only for replies that used the folder (`app/api/orbit/route.ts`; the test database helper gains `contains`).
- **Nit:** the folder access message no longer says "the + menu" (Orbit has it under Tools).

Re-check by the second model of fix round 3: PASS. Its two suggestions are done in fix round 4: the files preview's list of AIs that read the chat now uses bounded, filtered queries (it could miss folder replies past 1,000 rows), and tool definitions sent with tool choice "none" carry the same 400-token safety allowance in the reservation as offered tools.

Check of fix round 4: CHANGES_REQUESTED, all fixed in fix round 5:

- **Medium: long folder step labels broke onto several lines** (the dot alone, the label below, "· Done" on a third line) in the activity shared with the four chats. Each step is now one non-wrapping row with only the error reason below it (`components/folder-activity.tsx`; the test checks the structure).
- **Low: one unreadable early reply could leave a company out of "More than one AI has read…"**. The preview now reads a few of each company's earliest and latest tool replies and names it if any is valid, labelled with its latest AI (`app/api/orbit/route.ts`, `config/orbit.ts` `readerRows`).
- **Low: the usage record of a withheld round** counted the 400-token allowance in `toolTokens` but recorded 0 as the allowance; it now records 400 (`lib/chat/turn.ts`). No cost change.

Check of the merge with `main` (`ba80d32`): PASS. The rounds after it (fix rounds 6 and 7) change only the folder step label's layout classes in `components/folder-activity.tsx`, its tests and docs.

## HUMAN REVIEW REQUIRED

- Paid calls and cost accounting: AI-requested rounds in Orbit (`app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts`, `lib/orbit/details.ts`).
- Folder privacy: the memory rule and the sticky one-AI path for folder chats. `lib/browser-data.ts` and `lib/folder/*` are not changed.
- Non-blocking, for the human reviewer (reviewer round 5): whether the files preview should name a company even when every sampled row of it is unreadable.
- Needs Noah or Jake's approval in Slack (the second-model review has passed, at `ba80d32`). Not auto-merged.

## Not verified yet

- Demo mode never asks for tools, so real rounds are proven only by tests. Python and folder activity shows only while the page is open; after a reload it isn't shown under the reply yet (known limit, follow-up). No live Python or folder run (live tests aren't allowed on #146). Not deployed or checked in staging.
- `main` (PR 8d) is merged into this branch; the Orbit header is 8d's, unchanged.

## Follow-ups (not fixed in this PR)

- Tester bug 11 (minor): when a folder part is squeezed to a few pixels it shows a stray letter, so at 320 "Read s.[final] denied (2).txt · Failed" looks as if the file were called "s.[final] denied (2).txt".
- Tester bug 12 (minor): a long file name at the top of the folder (no "/") is still cut at its end, so two such names that differ only near the end look the same. Labels like this were already cut that way on `main`.
- Move rows show only the destination name on a phone (the source name sits in the folder part).
- The steps summary strips everything before the first "·", so a file named with a "·" (for example `week 3 · summary.md`) loses its start. Older than this PR.
- The chat history load in `lib/chat/turn.ts` reads ascending with no limit, so a chat over 1,000 messages sends only the oldest 1,000. Older than this PR and affects all chats; a separate task has been suggested.
- Under 44px (older than this PR): Orbit's Tools and Send buttons, each reply's Copy and Read aloud buttons, and on a phone the header's Open menu button and the app icons.
- Restore saved Python and folder activity under Orbit replies after a reload; load course data files into Python's `/data`.

## Next action

Waiting for Noah or Jake to approve in Slack; then PRs 8b and 8c. After merge, Noah's production checklist (CSV chart with Run again; folder read then write; sign-out).

## Rollback

Revert the PR. Saved replies stay readable; a reply left waiting shows "This answer didn't finish."

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01FCUyNGHFTXWuWS5F67wavg
