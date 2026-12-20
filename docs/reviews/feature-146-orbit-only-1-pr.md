Part of #146

Nothing changes for students yet. This PR adds the written plan for moving every tool from the ChatGPT, Claude, Gemini and Grok chats into Orbit, so those four chats can be removed later without losing anything. The plan is `docs/ORBIT_TOOLS_PLAN.md`.

## What the plan says

- **Every tool is listed**, with where it works today, whether Orbit has it, and which PR moves it.
- **A question that needs a tool goes to one AI.** Our server picks it before any paid call, and that AI writes the answer. Plain questions work as they do now.
- **Orbit reuses the code the four chats already run on**, instead of a second copy.
- **The limits stay:** $0.15 and 8 AI calls a question, and answers up to 4,000 tokens. Orbit offers tools only when the final answer is sure to fit.
- **No price, allowance or model changes,** and no database migration for PRs 6–10.
- It also covers estimated costs, who sees each student's content, error messages, tests, and a checklist for Noah to try in production before the four AIs go.

A plain question costs about $0.011. A web search is about $0.027 to $0.035, a photo $0.013, and an 8-page scanned PDF $0.045. These are estimates from our configured prices.

## Decisions for Noah

Item 5 is needed before PR 6 is approved. Items 1 to 4 are needed before PR 10.

1. **Long jobs.** Can Orbit count each finished tool round at its real cost instead of its reserved cost? The $0.15 ceiling stays. Recommended: yes.
2. **Largest files.** When a file request is too big for $0.15, can Orbit read fewer pages and say which it read? Recommended: yes.
3. **YouTube.** Will you check the Google account before PR 8? Our config says its AI is failing on our key. Recommended: check it.
4. **Files per message.** Can Orbit stay at 3 files and about 15,000 characters a message, instead of 10 files and 144,000? Recommended: yes, for now.
5. **When tools start by themselves.** Can one free rule decide when to offer search, Python and switched-on plugins, instead of offering them on almost every question? Recommended: yes.

## What changed

Documents only: the plan, the feature handoff, and the review and tester reports.

## How it was tested

- `npm run lint`, `npm run typecheck` and `npm run build`: passed.
- `npm test`: 1,558 passed. 9 more are expected failures from #145's bug audit.
- Tester: checked 65 claims against the code and found 15 problems. All are fixed.
- Phone and desktop checks don't apply, because no screen changed.

**Reviewer verdict:** PASS in round 2, after 8 problems were fixed (`docs/reviews/feature-146-orbit-only-1.md`).

**Human review:** not needed for this PR. PRs 6–11 each need it.

## Not verified yet

Real answer quality, real costs, the Google key and the Wolfram price. No live AI calls were made.

**Next step:** PR 2, the new look.

**Rollback:** revert this PR.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
