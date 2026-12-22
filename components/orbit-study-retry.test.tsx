// #146 PR 8c: Study mode, quiz progress, "Memory updated", and Try again / Regenerate / Edit on the Orbit screen. The
// repository has no DOM test environment, so this checks the static render and the pure helpers. Synthetic data only.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { EditQuestion, isStudyMode, MemoryUpdated, practiseText, QuizProgress, quizRefusal, RetryButton, STUDY_TEXT, studyChipLabel, studyErrorText } from "./orbit-study-mode";
import { OrbitTools } from "./orbit-tools";
import { RETRY_TEXT } from "@/lib/orbit/retry";

const noop = () => {};
const tools = (extra: Partial<Parameters<typeof OrbitTools>[0]> = {}) => renderToStaticMarkup(createElement(OrbitTools, {
  onAddFiles: noop, addFilesHint: "Up to 3 text documents", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, defaultOpen: true, ...extra,
}));

describe("Tools → Study mode (items 34, 38, 42)", () => {
  it("offers Chat, Explain, Hints only and Quiz me as radio items after Folder and before Thinking level", () => {
    const html = tools({ onFolder: noop, study: { mode: "explain", onMode: noop, quizBlocked: null } });
    expect(html).toContain("Study mode: Explain");
    for (const label of ["Chat", "Explain", "Hints only", "Quiz me"]) expect(html).toContain(`>${label}</span>`);
    expect(html).toMatch(/aria-checked="true"[^>]*><span[^>]*><span[^>]*>Explain</);
    expect(html.indexOf("Folder")).toBeLessThan(html.indexOf("Study mode"));
    expect(html.indexOf("Study mode")).toBeLessThan(html.indexOf("Thinking level"));
    expect(html).toContain(STUDY_TEXT.note);
    // Four study modes beside the four thinking levels, each a 44px item.
    expect(html.match(/role="menuitemradio"/g)).toHaveLength(8);
    expect(html.match(/role="menuitemradio"[^>]*min-h-11/g)).toHaveLength(8);
  });
  it("Quiz me is unavailable with its reason where the server would refuse it, and stays reachable by keyboard", () => {
    const html = tools({ study: { mode: "chat", onMode: noop, quizBlocked: STUDY_TEXT.quizPrivate } });
    // Review round 1 (problem 3): aria-disabled (still focusable, so the arrow keys reach it), never disabled, and the
    // reason is the item's description, not dimmed with opacity.
    const quiz = html.match(/<button[^>]*role="menuitemradio"[^>]*>(?:(?!<\/button>)[\s\S])*?>Quiz me<[\s\S]*?<\/button>/)?.[0] ?? "";
    expect(quiz).toContain('aria-disabled="true"');
    expect(quiz).not.toContain('disabled=""');
    const why = quiz.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(why).toBeTruthy();
    expect(quiz).toMatch(new RegExp(`id="${why}"[^>]*class="[^"]*text-ink-muted[^"]*">Quiz me isn&#x27;t available`));
    expect(quiz).not.toMatch(/[\s"]opacity-\d|aria-disabled:opacity/); // only the unused disabled: variant mentions opacity
    expect(html).toContain("available in chats with files, your folder or Only my course material.");
    // Without a reason it is a plain radio item.
    expect(tools({ study: { mode: "chat", onMode: noop, quizBlocked: null } })).not.toContain(`aria-disabled="true"`);
    expect(quizRefusal({ files: true, folder: false, courseOnly: false })).toBe(STUDY_TEXT.quizPrivate);
    expect(quizRefusal({ files: false, folder: true, courseOnly: false })).toBe(STUDY_TEXT.quizPrivate);
    expect(quizRefusal({ files: false, folder: false, courseOnly: true })).toBe(STUDY_TEXT.quizPrivate);
    expect(quizRefusal({ files: false, folder: false, courseOnly: false })).toBeNull();
  });
  it("isn't shown where the mode can't change (a course quiz)", () => {
    expect(tools()).not.toContain("Study mode");
  });
  it("reads only the four modes", () => {
    expect(["chat", "explain", "quiz", "hints"].every(isStudyMode)).toBe(true);
    expect([undefined, "Quiz", 2].some(isStudyMode)).toBe(false);
  });
});

describe("quiz progress (item 35)", () => {
  it("shows the server's score and what to review, and Practise what I missed sends the four chats' wording", () => {
    const quiz = { asked: 4, correct: 2, concepts: { mitosis: { right: 0, wrong: 2 }, osmosis: { right: 2, wrong: 0 } } };
    const html = renderToStaticMarkup(createElement(QuizProgress, { quiz, busy: false, onPractise: noop }));
    expect(html).toContain("Score 2/4");
    expect(html).toContain("To review:");
    expect(html).toContain("mitosis");
    expect(html).toContain(STUDY_TEXT.practise);
    expect(html).toContain("min-h-11");
    expect(practiseText(["mitosis", "meiosis"])).toBe("Quiz me again on what I missed: mitosis, meiosis.");
  });
  it("on a phone the To review list takes its own full-width line (tester round 1, bug 3)", () => {
    const quiz = { asked: 3, correct: 1, concepts: { osmosis: { right: 0, wrong: 2 } } };
    const html = renderToStaticMarkup(createElement(QuizProgress, { quiz, busy: false, onPractise: noop }));
    expect(html).toMatch(/<span class="[^"]*\bbasis-full\b[^"]*\bsm:basis-auto\b[^"]*\bsm:flex-1\b[^"]*">To review:/);
  });
  it("with nothing missed it says so, and it is disabled while busy; nothing shows before a question", () => {
    const html = renderToStaticMarkup(createElement(QuizProgress, { quiz: { asked: 2, correct: 2, concepts: {} }, busy: true, onPractise: noop }));
    expect(html).toContain(STUDY_TEXT.nothing);
    expect(html).not.toContain(STUDY_TEXT.practise);
    expect(renderToStaticMarkup(createElement(QuizProgress, { quiz: { asked: 0, correct: 0, concepts: {} }, busy: false, onPractise: noop }))).toBe("");
    expect(renderToStaticMarkup(createElement(QuizProgress, { quiz: null, busy: false, onPractise: noop }))).toBe("");
    const busy = renderToStaticMarkup(createElement(QuizProgress, { quiz: { asked: 2, correct: 1, concepts: { mitosis: { right: 0, wrong: 1 } } }, busy: true, onPractise: noop }));
    expect(busy).toMatch(/disabled=""[^>]*>Practise what I missed/);
  });
});

describe("Memory updated (item 27)", () => {
  it("names what was saved, with Manage (a labelled 44px button) when Settings can open", () => {
    const html = renderToStaticMarkup(createElement(MemoryUpdated, { items: ["Prefers worked examples", "Studies biology"], onManage: noop }));
    expect(html).toContain(STUDY_TEXT.memory);
    expect(html).toContain("Prefers worked examples · Studies biology");
    expect(html).toContain(`aria-label="${STUDY_TEXT.manageLabel}"`);
    expect(html).toContain("min-h-11");
    expect(renderToStaticMarkup(createElement(MemoryUpdated, { items: [] }))).toBe("");
  });
});

describe("Try again, Regenerate and Edit (items 36, 41, 42)", () => {
  it("Regenerate for a finished answer, Try again for one that didn't finish, 44px", () => {
    expect(renderToStaticMarkup(createElement(RetryButton, { status: "complete", disabled: false, onRetry: noop }))).toContain("Regenerate");
    const html = renderToStaticMarkup(createElement(RetryButton, { status: "partial", disabled: true, onRetry: noop }));
    expect(html).toContain("Try again"); expect(html).toContain("min-h-11"); expect(html).toContain('disabled=""');
  });
  it("Edit is a labelled 44px button until opened", () => {
    const html = renderToStaticMarkup(createElement(EditQuestion, { text: "Synthetic question", maxChars: 15_000, disabled: false, onSave: noop }));
    expect(html).toContain(`aria-label="${RETRY_TEXT.editLabel}"`);
    expect(html).toContain("min-h-11");
    expect(html).toContain(">Edit</button>");
  });
  it("the open edit box isn't hidden by the hover-only reveal; only the closed Edit button takes it (tester round 1, bug 1)", () => {
    const closed = renderToStaticMarkup(createElement(EditQuestion, { text: "Synthetic question", maxChars: 15_000, disabled: false, onSave: noop, revealClass: "opacity-0 group-hover:opacity-100" }));
    expect(closed).toMatch(/<button[^>]*class="[^"]*opacity-0 group-hover:opacity-100"[^>]*>Edit<\/button>/);
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(source).toMatch(/<EditQuestion[^>]*revealClass=\{HOVER_REVEAL\}/);
    expect(source).toMatch(/const HOVER_REVEAL = "opacity-0 [^"]*group-focus-within:opacity-100[^"]*max-md:opacity-100"/);
  });
  it("names the study mode that is on, by the message box (tester round 1, bug 5)", () => {
    expect(studyChipLabel("explain")).toBe("Study mode: Explain");
    expect(studyChipLabel("quiz")).toBe("Study mode: Quiz me");
    expect(studyChipLabel("hints")).toBe("Study mode: Hints only");
    expect(readFileSync("components/orbit-chat.tsx", "utf8")).toMatch(/studyMode!=="chat"&&<div[^>]*><SearchChip label=\{studyChipLabel\(studyMode\)\} removeLabel=\{STUDY_TEXT\.chipRemove\}[^>]*onRemove=\{\(\)=>chooseMode\("chat"\)\}/);
  });
  it("a retry keeps the old reply on screen until the server replaces it (tester round 1, bug 4)", () => {
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    // The old reply is marked, not removed, at click time; the placeholder comes in only when the turn is accepted.
    expect(source).toContain('{...m,retryPending:true}');
    expect(source).toMatch(/const acceptTurn=\(\)=>\{accepted=true;keepMode\(\);if\(retrying\)\{swap\(\);return;\}/);
    expect(source).toContain("{m.retryPending&&<p role=\"status\"");
    expect(RETRY_TEXT.trying).toBe("Trying again…");
  });
  it("Try again on a turn that saved no reply says it goes without Run Python and the folder", () => {
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(source).toContain('setToolNote(retrying&&"questionId" in retrying.target&&(pythonOn||pythonOnce!==null||folderOn)?RETRY_TEXT.noTools:"");');
    expect(RETRY_TEXT.noTools).toMatch(/without Run Python or the folder/);
  });
  it("a refusal for allowance shows Open Usage on plain sends and retries too (tester round 1, bug 6)", () => {
    // Tester round 3 (R3-1): not on another chat's screen when the student has opened one since (kept for return).
    expect(readFileSync("components/orbit-chat.tsx", "utf8")).toContain('refusedUsage=d.error==="budget";if(refusedUsage&&!away())setUsageLink(true);');
  });
  it("a stream budget error shows Open Usage too: a retry before it's accepted, a plain send, a tool send (tester round 2, R2-3)", () => {
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    // Tester round 3 (R3-1): kept for the chat instead when the student has opened another chat since.
    expect(source).toMatch(/else if\(ev\.t==="error"&&retrying&&!accepted\)\{terminal=true;refused=true;refusedUsage=ev\.code==="budget";[^\n]*if\(away\(\)\)\{keepAway\(text\);return;\}setMessages\(before\);if\(ev\.code==="budget"\)setUsageLink\(true\);/);
    expect(source).toContain('else if(ev.t==="error"&&toolPath){terminal=true;if(ev.code==="budget")setUsageLink(true);');
    expect(source).toContain('else if(ev.t==="error"){terminal=true;if(ev.code==="budget")setUsageLink(true);');
  });
  it("the no-tools note is cleared when the send ends, and only that note (tester round 2, R2-2)", () => {
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(source).toContain("setToolNote(prev=>prev===RETRY_TEXT.noTools?\"\":prev);");
  });
  it("Search the web isn't offered in a quiz chat (tester round 1, bug 7)", () => {
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(source).toContain("onSearch={!quizHere?on=>chooseTool({searchOn:on}):undefined}");
    expect(tools({})).not.toContain("Search the web");
  });
  it("8c's refusals have plain words", () => {
    expect(studyErrorText("orbit_retry_stale")).toBe(RETRY_TEXT.stale);
    expect(studyErrorText("orbit_retry_quiz")).toBe(RETRY_TEXT.quiz);
    expect(studyErrorText("orbit_quiz_private")).toBe(STUDY_TEXT.quizPrivate);
    expect(studyErrorText("orbit_mode_locked")).toBe(STUDY_TEXT.locked);
    expect(studyErrorText("orbit_retry_folder")).toMatch(/folder/);
    expect(studyErrorText("budget")).toBeNull();
  });
  it("uses design tokens only: no raw colours in the new components", () => {
    const source = readFileSync("components/orbit-study-mode.tsx", "utf8");
    expect(source).not.toMatch(/["'`[]#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(|\b(?:bg|text|border)-(?:red|green|blue|gray|slate|zinc|white|black)\b/);
  });
});
