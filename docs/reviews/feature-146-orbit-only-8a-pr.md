Part of #146

## What students can now do

- **Run Python in Orbit.** Turn on Tools → Run Python for the chat, or tap "Run Python for this?" when they attach a data file or ask to calculate, plot or run code. Orbit can then run code to work things out and draw charts, and shows the code, output and charts under the answer with "Run again" (no AI call).
- **Use a folder on their computer.** Tools → Folder connects a folder (the browser's own picker). Orbit can read the files, and asks before it creates or changes anything (unless they chose "Don't ask for edits"); deleting always asks.
- Nothing runs unless the student chooses it. One AI answers, and the screen names it before sending.

## What changed

**Server (paid calls)**
- `app/api/orbit/route.ts`: a new `toolRound` check replaces the blanket refusal of tool results. A round is accepted only for the student's own newest waiting reply, with exactly the calls it asked for and the earlier rounds unchanged; anything else is refused before any lease, charge or write. The first turn's gate adds Run Python, the folder and "chats that have used the folder". Voice, course-only and quiz chats refuse them with clear codes. The files preview names the AI for the folder or Python.
- `lib/chat/turn.ts` (Orbit policy only): offers only Python and/or folder tools (never search or plugins), keeps room for a final answer before offering tools (else "There wasn't room to use tools on this question."), says `orbit_call_limit` on the ninth call, records the tools and waiting calls, and saves no automatic memory from folder chats.
- `lib/orbit/details.ts` (accepts Python and folder names, keeps old records readable), `lib/orbit/tool-budget.ts` (headroom), `lib/orbit/tool-route.ts` ("Run Python for this?" rule).

**Browser**
- `lib/chat/tool-loop.ts`: one shared step runner for Python, the folder and approvals.
- `components/orbit-chat.tsx`, `components/orbit-tools.tsx`: Tools items, chips, the suggestion, the folder dialog and permission step, status lines, activity under the reply, the privacy and memory lines, Talk disabled with a reason.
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

- `npm run lint` pass (no new `eslint-disable`), `npm run typecheck` pass, `npm test` 217 files / 2,660 tests pass, `npm run build` pass. Local, synthetic data, `LIVE_MODELS` off, mocked providers; no live or paid call.
- New: `app/api/orbit/python-folder-route.test.ts` (rounds, every refusal with no charge, lease, ledger IDs, AI gone, limits, folder chat, memory, voice, course-only, quiz, preview) and `components/orbit-python-folder.test.tsx`; added cases in the details, budget, route-rule, tool-loop and Tools tests. No existing test was edited.
- Phone (375×812) and desktop (1280×800) checks: _to be filled_ (student-tester).
- Tester findings and fixes: _to be filled_.

## Reviewer verdict

_to be filled_ (`docs/reviews/feature-146-orbit-only-8a.md`).

## Second-model review

_to be filled_.

## HUMAN REVIEW REQUIRED

- Paid calls and cost accounting: AI-requested rounds in Orbit (`app/api/orbit/route.ts`, `lib/chat/turn.ts`, `lib/orbit/tool-budget.ts`, `lib/orbit/tool-route.ts`, `lib/orbit/details.ts`).
- Folder privacy: the memory rule and the sticky one-AI path for folder chats. `lib/browser-data.ts` and `lib/folder/*` are not changed.
- Needs Noah or Jake's approval in Slack and a second-model review. Not auto-merged.

## Not verified yet

- Demo mode never asks for tools, so real rounds are proven only by tests. No live Python or folder run (live tests aren't allowed on #146). Not deployed or checked in staging.
- Next: Noah's production checklist after merge (CSV chart with Run again; folder read then write; sign-out).

## Rollback

Revert the PR. Saved replies stay readable; a reply left waiting shows "This answer didn't finish."

🤖 Generated with [Claude Code](https://claude.com/claude-code)
