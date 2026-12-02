3 bugs found

One scoped bug was fixed and its recovery checks pass. Two inherited limitations remain, reproduced against `origin/main`; neither is introduced by #113. No remaining scoped regression was found.

## Evidence

December 1, 2026. The main matrix used application commit `6ff71074a980002dc5c130e4837dd2d1b6306bb9`. Final recovery and representative Orbit success checks used `1e5c67bfcf1ce5f262bc054b9860b0865836e223`.

Actual `CourseQuiz`, `ChatApp`, `OrbitChat` and app styles ran in a temporary Next fixture on port **3013**, with React StrictMode enabled. Existing installed Playwright launched Chrome at **375×812** and **1280×800**. All API responses/accounts/course data were synthetic; external hosts were blocked. No shared database access, real account, provider call, paid evaluation or production setting change occurred.

| Check | Executed | Result |
| --- | ---: | --- |
| Five AI choices × three formats × two sizes | 30 | 30 passed |
| Provider/Orbit error and navigation matrix × two sizes | 40 | 38 passed; two inherited provider EOF-label failures below |
| Generic history load → New chat; manual Send racing quiz loading | 6 | 6 passed |
| New launch during an existing provider/Orbit run | 4 | 4 passed |
| Keyboard Tab to Start, then Enter | 4 | 4 passed |
| Rapid double-click on Start | 4 | 4 passed |
| Independent interrupted-stream automatic-replay checks | 4 | 4 passed |
| Final failed-second-Orbit-load recovery | 2 | 2 passed |
| Representative normal Orbit launch after recovery fix | 2 | 2 passed |

Total: **96 executed checks, 94 passed, two known baseline UI-label failures**. Earlier fixture selector/wording mistakes and overloaded-context hydration timeouts were corrected and rerun; they are not counted as app failures. The original EOF-label assertions remain failures rather than being weakened. Although the temporary collector prints an aggregate “PASS 40 scenarios” line, its JSON correctly records **38 true / 2 false**; the counts above use those per-case outcomes.

Normal launches made exactly **one** generation POST, with the intended conversation, provider, `startQuiz: true`, section, format and count. The composer cleared after completion. Effect/prop replay, Saved quizzes opening, refresh and revisiting produced **zero additional** automatic generation calls. Failure cases preserved explicit errors without replay; delayed creation/load followed by navigation and denied loads generated **zero** calls. Busy and rapid/manual race checks produced one existing attempt and no delayed second attempt. Keyboard activation reached Start and generated once. Phone/desktop screenshots were inspected; see inherited layout limits below.

## Fixed scoped bug — major: failed new Orbit quiz could target the previous chat

- Where: `components/orbit-chat.tsx:188`, initially reproduced on desktop.
- Steps: complete synthetic quiz A; start new quiz B; return 404 for B's load; press Send.
- Expected: no submission of B's request to A, with explicit recovery through Saved quizzes.
- Observed before fix: “Could not open this chat. Try again.” appeared, but B's prepared request remained while A stayed active. Manual Send posted to A with `startQuiz: false`.
- Fix: matching new-launch failure consumes its intent, clears the prepared prompt and displays “Could not open this quiz. Open it from Saved quizzes to try again.”
- Final phone and desktop checks: Enter after failure emitted **zero extra** generation calls; Saved quizzes reopening made **zero automatic** calls; explicit Send then targeted B with `startQuiz: true`. A normal Orbit launch still generated exactly once at both sizes.

## Inherited bug — minor: narrow provider composer controls

- Where: existing provider composer in `app/chat/chat-app.tsx:1296`, phone 375×812.
- Steps: open a course quiz with the Quiz me chip using Claude, Gemini or Grok; inspect the composer controls.
- Expected: controls fit within 375px and the message input retains usable visible width.
- Observed: Send's right edge was **391.734px Claude**, **383.094px Gemini**, **381.438px Grok**. Gemini's inline message field can collapse to zero visible width. Send remains clickable; the baseline manual-send comparisons used that button successfully.
- Baseline: the same temporary fixture importing `origin/main` ChatApp at `64e17f98a3c92610e14bf42d25abdc80a296b922` reproduced the exact geometry for each provider. No layout change was made in this feature. This report does not claim complete phone layout/accessibility quality.

## Inherited bug — major: provider clean EOF lacks a terminal incomplete label

- Where: existing provider stream reader in `app/chat/chat-app.tsx`, phone and desktop.
- Steps: send a request; emit NDJSON metadata and text delta; close the response without `done` or `error`.
- Expected: an explicit incomplete-response label and recovery guidance.
- Observed: partial text remains in streaming/aria-busy state without a terminal incomplete label; it is not marked complete. Identical behavior was reproduced through manual Send on `origin/main` at the baseline commit above. These are the two failed label assertions in the matrix.
- Independent checks confirmed **one dispatch and zero automatic replay** in provider and Orbit at both sizes. Orbit additionally shows its explicit interrupted-connection error. Reviewer/root classified the generic provider label defect as an inherited boundary outside this client-initiation change.

## Limits and artifacts

The 401/404 checks are mocked signed-out/other-student denial responses proving no client generation after denial; they are not live two-account RLS/authentication tests. Real signed-in staging, live model quality, server prompt assembly, accounting and deployment were not browser-tested here. File-upload edge cases are outside this quiz-initiation scope. Full lint/typecheck/unit/build results are recorded by updater/reviewer separately.

Fixture, scripts, screenshots and per-case JSON remain outside the repository at `C:/Users/noaht/AppData/Local/Temp/orbit-113-student-ui/`. Main commands: `node .../check.mjs`, `node .../final-errors.mjs`, and the focused `extras.mjs`, `busy.mjs`, `keyboard.mjs`, `double-click.mjs`, `uncertain-no-replay.mjs`, `recovery.mjs`. No harness or artifact is committed. Test files added/changed: **none**; this report is the tester's only repository edit.
