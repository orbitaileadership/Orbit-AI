// #146 PR 8c: Study mode, quiz progress, "Memory updated", and Try again / Regenerate / Edit on the Orbit screen. The
// repository has no DOM test environment, so this checks the static render and the pure helpers. Synthetic data only.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { EditQuestion, isStudyMode, MemoryUpdated, practiseText, QuizProgress, quizRefusal, RetryButton, STUDY_TEXT, studyErrorText } from "./orbit-study-mode";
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
  it("Quiz me is disabled with its reason where the server would refuse it", () => {
    const html = tools({ study: { mode: "chat", onMode: noop, quizBlocked: STUDY_TEXT.quizPrivate } });
    expect(html).toMatch(/disabled=""[^>]*>[\s\S]*?Quiz me/);
    expect(html).toContain("available in chats with files, your folder or Only my course material.");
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
