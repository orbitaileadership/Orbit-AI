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

describe("tester round 2", () => {
  const source = () => readFileSync("components/orbit-chat.tsx", "utf8");

  it("bug R2-1: while an Edit waits for the server, the question on screen shows the new words", () => {
    // In the browser (held response), Save and send puts the OLD question back under the box, with the old reply marked
    // "Trying again…", for the whole wait. The edited words appear nowhere until the server replaces the reply, so it
    // looks as if the edit was thrown away and the same question is being asked again.
    const s = source();
    const line = s.split("\n").find((l) => l.includes("retryPending:true"));
    expect(line).toBeDefined();
    // The pending branch should also show the edited question (as the swap does with `{...prev[questionAt],content}`).
    expect(line).toMatch(/questionAt[^;]*content/);
  });

  it("bug R2-2: the 'Trying again without Run Python or the folder' note goes away once the retry has ended", () => {
    // In the browser the note stays above the message box after the new reply has finished (and after a refusal), still
    // saying "Trying again…", until the student sends something else.
    const s = source();
    const at = s.indexOf("RETRY_TEXT.noTools");
    expect(at).toBeGreaterThan(0);
    const fin = s.indexOf("finally{", at);
    expect(fin).toBeGreaterThan(at);
    const block = s.slice(fin, s.indexOf("\n  };", fin) > 0 ? s.indexOf("\n  };", fin) : fin + 1500);
    expect(block).toMatch(/setToolNote\(/);
  });
});

describe("tester round 3", () => {
  const source = () => readFileSync("components/orbit-chat.tsx", "utf8");

  it("bug R2-3 (re-check): every in-stream error branch offers Open Usage for a budget error", () => {
    // In the browser a stubbed `error: budget` now shows Open Usage on Regenerate and Edit (before and after `replaced`),
    // a plain send and a tool send. This keeps each stream-error branch from losing it again.
    const branches = source().split("\n").filter((l) => /else if\(ev\.t==="error"/.test(l));
    expect(branches.length).toBeGreaterThanOrEqual(3);
    for (const b of branches) expect(b).toMatch(/ev\.code==="budget"\)setUsageLink\(true\)/);
  });
});
