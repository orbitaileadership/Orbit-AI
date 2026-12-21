// #146 PR 7b: "Only my course material" on Orbit's screen. Static render and pure helpers (the repository has no DOM
// test environment). Synthetic names only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { COURSE_ONLY_TEXT, OrbitTools } from "./orbit-tools";
import {
  COURSE_LINE_TEXT, courseOnlyListed, courseOnlyOffered, courseOnlyPrivacyText, currentPreview, ERRORS_FOR_TEST, exclusiveTools, filesPreviewQuery, NO_COURSE_AI_TEXT, NO_COURSE_PAGE_AI_TEXT,
  orbitRequestBody, SearchChip, TOOL_TEXT, toolErrorText, DISCLOSURE, FILES_TOO_BIG_TEXT,
} from "./orbit-chat";

const noop = () => {};
const tools = (extra: Partial<Parameters<typeof OrbitTools>[0]> = {}) => renderToStaticMarkup(createElement(OrbitTools, {
  onAddFiles: noop, addFilesHint: "Up to 3 files", canAddFiles: true, course: { name: "Synthetic Biology 101" }, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, defaultOpen: true, ...extra,
}));

describe("A. the Tools item", () => {
  it("shows as a 44px checkbox item with a hint, off and on", () => {
    const off = tools({ courseOnly: false, onCourseOnly: noop });
    expect(off).toMatch(/role="menuitemcheckbox" aria-checked="false"[^>]*class="[^"]*min-h-11[^"]*"[^>]*>.*Only my course material/);
    expect(off).toContain(COURSE_ONLY_TEXT.hintOff);
    expect(COURSE_ONLY_TEXT.hintOff).toBe("Answers only from your course files, with sources");
    const on = tools({ courseOnly: true, onCourseOnly: noop });
    expect(on).toMatch(/role="menuitemcheckbox" aria-checked="true"[^>]*>.*Only my course material/);
    expect(on).toContain(COURSE_ONLY_TEXT.hintOn);
  });

  it("isn't shown where it isn't offered (no onCourseOnly)", () => {
    expect(tools()).not.toContain(COURSE_ONLY_TEXT.item);
  });

  it("D1/D2: listed with a course, or while saved on; never in a quiz chat", () => {
    expect(courseOnlyListed({ course: true, on: false, quiz: false })).toBe(true);
    expect(courseOnlyListed({ course: false, on: false, quiz: false })).toBe(false);
    expect(courseOnlyListed({ course: false, on: true, quiz: false })).toBe(true); // moved out of its course: can be turned off
    expect(courseOnlyListed({ course: true, on: false, quiz: true })).toBe(false);
    expect(courseOnlyListed({ course: true, on: true, quiz: true })).toBe(false);
  });

  it("review round 1, problem 2: every send but a quiz's says courseOnly, so turning it off is saved even without a course", () => {
    expect(courseOnlyOffered({ course: false, on: false, quiz: false })).toBe(true);
    expect(courseOnlyOffered({ course: true, on: true, quiz: false })).toBe(true);
    expect(courseOnlyOffered({ course: true, on: true, quiz: true })).toBe(false);
  });

  it("the chip has a 44px remove button with a label", () => {
    const html = renderToStaticMarkup(createElement(SearchChip, { label: COURSE_ONLY_TEXT.chip, removeLabel: COURSE_ONLY_TEXT.remove, onRemove: noop }));
    expect(html).toContain("My course material only");
    expect(html).toMatch(/<button[^>]*aria-label="Turn off Only my course material"[^>]*class="[^"]*h-11 w-11/);
  });
});

describe("A. exclusive with search (D3)", () => {
  it("turning it on turns Search the web and a one-message search off, and says so", () => {
    expect(exclusiveTools({ courseOnly: false, searchOn: true, searchOnce: false }, { courseOnly: true }))
      .toEqual({ courseOnly: true, searchOn: false, clearSearchOnce: true, note: COURSE_ONLY_TEXT.searchOff });
    expect(exclusiveTools({ courseOnly: false, searchOn: false, searchOnce: true }, { courseOnly: true }))
      .toMatchObject({ searchOn: false, clearSearchOnce: true, note: COURSE_ONLY_TEXT.searchOff });
    expect(exclusiveTools({ courseOnly: false, searchOn: false, searchOnce: false }, { courseOnly: true }).note).toBe("");
  });

  it("turning on Search the web turns it off, and says so; turning either off changes nothing else", () => {
    expect(exclusiveTools({ courseOnly: true, searchOn: false, searchOnce: false }, { searchOn: true }))
      .toEqual({ courseOnly: false, searchOn: true, clearSearchOnce: false, note: COURSE_ONLY_TEXT.courseOff });
    expect(exclusiveTools({ courseOnly: true, searchOn: false, searchOnce: false }, { searchOn: false })).toMatchObject({ courseOnly: true, note: "" });
    expect(exclusiveTools({ courseOnly: true, searchOn: false, searchOnce: false }, { courseOnly: false })).toMatchObject({ courseOnly: false, searchOn: false, note: "" });
  });
});

describe("A. saved with the chat", () => {
  it("the request carries courseOnly where offered (true or false), never on Continue", () => {
    const base = { content: "Explain osmosis", thinkingLevel: "auto" as const, startQuiz: false, attachmentIds: [], conversationId: "c1" };
    expect(orbitRequestBody({ ...base, courseOnly: true })).toMatchObject({ courseOnly: true, conversationId: "c1" });
    expect(orbitRequestBody({ ...base, courseOnly: false })).toMatchObject({ courseOnly: false });
    expect(orbitRequestBody(base)).not.toHaveProperty("courseOnly");
    expect(orbitRequestBody({ ...base, courseOnly: true, continueReply: true })).not.toHaveProperty("courseOnly");
  });

  it("the preview query counts the course files only with it on; a draft names its course", () => {
    expect(filesPreviewQuery({ fileKey: "", active: null, courseOnly: true, projectId: "p1" })).toBe("tools=files&courseOnly=1&projectId=p1");
    expect(filesPreviewQuery({ fileKey: "", active: "c1", courseOnly: true, projectId: "p1" })).toBe("tools=files&conversationId=c1&courseOnly=1");
    expect(filesPreviewQuery({ fileKey: "f1", active: "c1", courseOnly: false, projectId: "p1" })).toBe("tools=files&ids=f1&conversationId=c1");
  });
});

describe("B. the privacy line names one AI", () => {
  it("names the AI and company, or says none can read the course", () => {
    expect(courseOnlyPrivacyText({ label: "Grok 4.7", company: "xAI" }, false)).toBe("One AI reads your course material: Grok 4.7 (xAI).");
    expect(courseOnlyPrivacyText(null, false)).toBe(NO_COURSE_AI_TEXT);
    expect(courseOnlyPrivacyText(null, true)).toBe(NO_COURSE_PAGE_AI_TEXT);
    // D4 (review round 1): a course with scanned files also names the AI that reads one a question names.
    const grok = { label: "Grok 4.7", company: "xAI" }, claude = { label: "Claude Sonnet 5.5", company: "Anthropic" };
    expect(courseOnlyPrivacyText(grok, false, { ai: claude })).toBe("One AI reads your course material: Grok 4.7 (xAI). A scanned file you ask about by name goes to Claude Sonnet 5.5 (Anthropic).");
    expect(courseOnlyPrivacyText(grok, false, { ai: null })).toBe("One AI reads your course material: Grok 4.7 (xAI). No AI can read scanned course files right now.");
    expect(courseOnlyPrivacyText(claude, true, { ai: claude })).toBe("One AI reads your course material: Claude Sonnet 5.5 (Anthropic).");
    expect(COURSE_LINE_TEXT).toBe("Text from this course goes to the AIs that answer.");
    expect(DISCLOSURE).toBe("Orbit can make mistakes. Your message is shared with the AIs that answer it.");
  });
});

describe("review round 1, problem 4: no AI from the previous view", () => {
  it("a stored preview counts only for the query it answered; until the new one answers, none is named", () => {
    const stored = { files: { label: "Grok 4.7", company: "xAI" }, pages: false, readers: [], query: filesPreviewQuery({ fileKey: "", active: "c1", courseOnly: true }) };
    expect(currentPreview(stored, filesPreviewQuery({ fileKey: "", active: "c1", courseOnly: true }))).toBe(stored);
    for (const next of [{ active: "c2", courseOnly: true }, { active: null, courseOnly: true, projectId: "p2" }, { active: "c1", courseOnly: false }])
      expect(currentPreview(stored, filesPreviewQuery({ fileKey: "", ...next }))).toBeNull();
    expect(currentPreview(null, stored.query)).toBeNull();
  });
});

describe("D. refusals in plain words", () => {
  it.each(["course_only_web", "course_only_no_course", "course_only_quiz"])("%s has a short message, not a raw code", code => {
    const text = toolErrorText(code);
    expect(text).toBe(ERRORS_FOR_TEST[code]);
    expect(text).not.toContain(code);
    expect(text).toMatch(/Only my course material/);
  });

  it("signed out, out of allowance and a too-big course question read as on other tool turns", () => {
    expect(toolErrorText("not_signed_in", true)).toBe(TOOL_TEXT.signIn);
    expect(toolErrorText("budget", true)).toBe(TOOL_TEXT.allowance);
    expect(toolErrorText("orbit_turn_budget", true)).toBe(FILES_TOO_BIG_TEXT);
  });
});
