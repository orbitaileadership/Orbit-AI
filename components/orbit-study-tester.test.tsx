// #146 PR 8c student-tester round 1: checks that show bugs found in the browser (docs/reviews/feature-146-orbit-only-8c-tester.md).
// Static render and source checks only, like components/orbit-study-retry.test.tsx (no DOM test environment). Synthetic data.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { STUDY_TEXT } from "./orbit-study-mode";
import { OrbitTools } from "./orbit-tools";

const noop = () => {};

describe("tester round 1", () => {
  it("bug 2: the reason Quiz me is unavailable is readable text, not dimmed inside the disabled button", () => {
    // In the browser the reason inherits the button's disabled:opacity-50 and measures 2.42:1 (light) and 3.15:1 (dark),
    // below Orbit's 4.5:1 rule. Disabled buttons are also skipped by the arrow keys, so a keyboard user never meets it.
    const html = renderToStaticMarkup(createElement(OrbitTools, {
      onAddFiles: noop, addFilesHint: "Up to 3 text documents", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, defaultOpen: true,
      study: { mode: "chat", onMode: noop, quizBlocked: STUDY_TEXT.quizPrivate },
    }));
    const disabledButton = html.match(/<button[^>]*disabled=""[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(disabledButton.some((b) => b.includes("available in chats with files"))).toBe(false);
  });

  it("bug 1: the open Edit box is not inside the hover-only (opacity-0) row under the question", () => {
    // components/orbit-chat.tsx renders <EditQuestion> inside the Copy row, which is opacity-0 until hover or focus on a
    // computer. Click anywhere else while editing and the half-typed edit box (with Cancel and Save and send) turns invisible
    // but keeps its space and still takes clicks.
    const source = readFileSync("components/orbit-chat.tsx", "utf8");
    const at = source.indexOf("<EditQuestion");
    expect(at).toBeGreaterThan(0);
    const row = source.lastIndexOf("<div", at);
    expect(source.slice(row, at)).not.toMatch(/\bopacity-0\b/);
  });
});
